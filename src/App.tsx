import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Menu, PenSquare, X } from 'lucide-react';
import {
  clearAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/authService.ts';
import {
  ApiError,
  fetchInboxMessages,
  fetchMessageDetail,
  requestEmailSummary,
  requestImportantDetection,
} from './services/apiClient.ts';
import type {
  EmailAiSummary,
  EmailDetail,
  EmailSummaryItem,
  ImportanceAnalysis,
  MailboxFolder,
  MailboxStats,
} from './types/mail.ts';
import { ConnectLandingView } from './components/ConnectLandingView.tsx';
import { SidebarNav } from './components/SidebarNav.tsx';
import { StatsStrip } from './components/StatsStrip.tsx';
import { EmailListPane } from './components/EmailListPane.tsx';
import { EmailReaderPane } from './components/EmailReaderPane.tsx';
import { ComposerModal, type ComposerInitialState } from './components/ComposerModal.tsx';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  const [folder, setFolder] = useState<MailboxFolder>('inbox');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');

  const [messages, setMessages] = useState<EmailSummaryItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [stats, setStats] = useState<MailboxStats>({ inboxTotal: 0, inboxUnread: 0 });
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<EmailDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [mobileShowReader, setMobileShowReader] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [summariesById, setSummariesById] = useState<Record<string, EmailAiSummary>>({});
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [importantMap, setImportantMap] = useState<Record<string, ImportanceAnalysis>>({});
  const [hasScannedImportant, setHasScannedImportant] = useState(false);
  const [isScanningImportant, setIsScanningImportant] = useState(false);

  const [composerState, setComposerState] = useState<ComposerInitialState | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const autoScannedRef = useRef(false);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const resetWorkspaceData = useCallback(() => {
    setMessages([]);
    setNextPageToken(null);
    setStats({ inboxTotal: 0, inboxUnread: 0 });
    setSelectedId(null);
    setSelectedEmail(null);
    setSummariesById({});
    setImportantMap({});
    setHasScannedImportant(false);
    setListError(null);
    setDetailError(null);
    setSummaryError(null);
    setSearchInput('');
    setActiveQuery('');
    setFolder('inbox');
    setMobileShowReader(false);
    autoScannedRef.current = false;
  }, []);

  const handleAuthExpired = useCallback(() => {
    clearAccessToken();
    setSessionExpired(true);
    setNeedsAuth(true);
  }, []);

  const runImportantScan = useCallback(
    async (targetMessages: EmailSummaryItem[], silent = false) => {
      if (targetMessages.length === 0) return;
      const toAnalyze = targetMessages.slice(0, 20);
      setIsScanningImportant(true);
      try {
        const results = await requestImportantDetection(toAnalyze);
        setImportantMap((prev) => {
          const next = { ...prev };
          for (const item of results) {
            next[item.id] = item;
          }
          return next;
        });
        setHasScannedImportant(true);
        if (!silent) {
          const flaggedCount = results.filter((r) => r.isImportant).length;
          showToast(
            'success',
            `Gemini scanned ${results.length} emails and flagged ${flaggedCount} important.`
          );
        }
      } catch (err: unknown) {
        if (err instanceof ApiError && (err.code === 'TOKEN_EXPIRED' || err.code === 'AUTH_REQUIRED')) {
          handleAuthExpired();
          return;
        }
        if (!silent) {
          showToast(
            'error',
            err instanceof Error ? err.message : 'Unable to scan emails with Gemini.'
          );
        }
      } finally {
        setIsScanningImportant(false);
      }
    },
    [handleAuthExpired, showToast]
  );

  const loadMessages = useCallback(
    async (opts: {
      targetFolder: MailboxFolder;
      query: string;
      pageToken?: string | null;
      append?: boolean;
    }) => {
      const apiFolder: MailboxFolder =
        opts.targetFolder === 'important' ? 'inbox' : opts.targetFolder;

      if (opts.append) {
        setIsLoadingMore(true);
      } else {
        setIsLoadingList(true);
        setListError(null);
      }

      try {
        const res = await fetchInboxMessages({
          folder: apiFolder,
          query: opts.query,
          pageToken: opts.pageToken,
          maxResults: 25,
        });

        setMessages((prev) => (opts.append ? [...prev, ...res.messages] : res.messages));
        setNextPageToken(res.nextPageToken);
        setStats(res.stats);

        if (!opts.append && !autoScannedRef.current && apiFolder === 'inbox' && res.messages.length > 0) {
          autoScannedRef.current = true;
          void runImportantScan(res.messages.slice(0, 15), true);
        }
      } catch (err: unknown) {
        if (err instanceof ApiError && (err.code === 'TOKEN_EXPIRED' || err.code === 'AUTH_REQUIRED')) {
          handleAuthExpired();
          return;
        }
        const msg = err instanceof Error ? err.message : 'Failed to load Gmail messages.';
        setListError(msg);
      } finally {
        setIsLoadingList(false);
        setIsLoadingMore(false);
      }
    },
    [handleAuthExpired, runImportantScan]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
        setSessionExpired(false);
        setAuthReady(true);
      },
      () => {
        setNeedsAuth(true);
        setAuthReady(true);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!needsAuth && authReady) {
      void loadMessages({ targetFolder: folder, query: activeQuery });
    }
  }, [needsAuth, authReady, folder, activeQuery, loadMessages]);

  const handleConnect = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setSessionExpired(false);
    try {
      const result = await googleSignIn();
      resetWorkspaceData();
      setUser(result.user);
      setNeedsAuth(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Google sign-in was cancelled or could not complete.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    resetWorkspaceData();
    setUser(null);
    setNeedsAuth(true);
  };

  const handleSelectFolder = (nextFolder: MailboxFolder) => {
    setFolder(nextFolder);
    setSelectedId(null);
    setSelectedEmail(null);
    setMobileShowReader(false);
    if (nextFolder === 'important' && !hasScannedImportant && messages.length > 0) {
      void runImportantScan(messages, false);
    }
  };

  const handleSelectMessage = async (id: string) => {
    setSelectedId(id);
    setMobileShowReader(true);
    setIsLoadingDetail(true);
    setDetailError(null);
    setSummaryError(null);

    try {
      const detail = await fetchMessageDetail(id);
      setSelectedEmail(detail);
    } catch (err: unknown) {
      if (err instanceof ApiError && (err.code === 'TOKEN_EXPIRED' || err.code === 'AUTH_REQUIRED')) {
        handleAuthExpired();
        return;
      }
      setDetailError(
        err instanceof Error ? err.message : 'Unable to load the selected message.'
      );
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleSummarize = async (email: EmailDetail) => {
    setIsSummarizing(true);
    setSummaryError(null);
    try {
      const summary = await requestEmailSummary(email);
      setSummariesById((prev) => ({ ...prev, [email.id]: summary }));
    } catch (err: unknown) {
      if (err instanceof ApiError && (err.code === 'TOKEN_EXPIRED' || err.code === 'AUTH_REQUIRED')) {
        handleAuthExpired();
        return;
      }
      setSummaryError(
        err instanceof Error ? err.message : 'Gemini could not summarize this email.'
      );
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleOpenCompose = () => {
    setComposerState({
      mode: 'compose',
      to: '',
      subject: '',
      body: '',
    });
  };

  const handleOpenReply = (email: EmailDetail, useAi: boolean) => {
    const recipient = email.replyTo || email.from.email;
    const replySubject = email.subject.toLowerCase().startsWith('re:')
      ? email.subject
      : `Re: ${email.subject}`;

    setComposerState({
      mode: useAi ? 'smart-reply' : 'reply',
      to: recipient,
      subject: replySubject,
      body: '',
      replyToEmail: email,
    });
  };

  const visibleMessages = useMemo(() => {
    if (folder !== 'important') return messages;
    if (!hasScannedImportant) return [];
    return messages.filter((m) => importantMap[m.id]?.isImportant);
  }, [folder, messages, hasScannedImportant, importantMap]);

  const importantCount = useMemo(
    () => Object.values(importantMap).filter((item) => item.isImportant).length,
    [importantMap]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading MailMate AI...</div>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <ConnectLandingView
        onConnect={handleConnect}
        isSigningIn={isSigningIn}
        errorMessage={authError}
        sessionExpired={sessionExpired}
      />
    );
  }

  return (
    <div className="h-screen w-full overflow-hidden flex bg-white text-slate-900">
      <SidebarNav
        activeFolder={folder}
        onSelectFolder={handleSelectFolder}
        onCompose={handleOpenCompose}
        onScanImportant={() => void runImportantScan(messages, false)}
        isScanningImportant={isScanningImportant}
        inboxTotal={stats.inboxTotal}
        inboxUnread={stats.inboxUnread}
        importantCount={importantCount}
        hasScannedImportant={hasScannedImportant}
        userName={user?.displayName || ''}
        userEmail={user?.email || ''}
        userPhotoUrl={user?.photoURL || null}
        onSwitchAccount={() => void handleConnect()}
        onSignOut={() => void handleSignOut()}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Mobile Top Bar */}
        <header className="lg:hidden h-14 px-4 border-b border-slate-200 bg-white flex items-center justify-between gap-4 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-sm font-bold text-[#0B1F3A] whitespace-nowrap">
            MailMate AI
          </span>
          <button
            type="button"
            onClick={handleOpenCompose}
            aria-label="Compose new email"
            className="p-2 -mr-2 rounded-lg text-[#0B1F3A] hover:bg-slate-100"
          >
            <PenSquare className="w-5 h-5" />
          </button>
        </header>

        {/* Dashboard Statistics Strip */}
        <StatsStrip
          inboxTotal={stats.inboxTotal}
          inboxUnread={stats.inboxUnread}
          importantMap={importantMap}
          hasScannedImportant={hasScannedImportant}
          isScanningImportant={isScanningImportant}
          onScanImportant={() => void runImportantScan(messages, false)}
          onSelectImportantFolder={() => handleSelectFolder('important')}
        />

        {/* Error Banner for Inbox Fetch */}
        {listError && (
          <div
            role="alert"
            className="px-5 py-2.5 bg-red-50 border-b border-red-200 text-xs text-red-800 flex items-center justify-between gap-4 shrink-0"
          >
            <span>{listError}</span>
            <button
              type="button"
              onClick={() =>
                void loadMessages({ targetFolder: folder, query: activeQuery })
              }
              className="font-semibold underline shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Master-Detail Inbox & Reader */}
        <main className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          <div
            className={`md:col-span-5 xl:col-span-4 min-h-0 h-full overflow-hidden ${
              mobileShowReader ? 'hidden md:block' : 'block'
            }`}
          >
            <EmailListPane
              messages={visibleMessages}
              selectedId={selectedId}
              onSelectMessage={(id) => void handleSelectMessage(id)}
              folder={folder}
              searchInput={searchInput}
              activeQuery={activeQuery}
              onSearchInputChange={setSearchInput}
              onSearchSubmit={(e) => {
                e.preventDefault();
                setActiveQuery(searchInput.trim());
              }}
              onClearSearch={() => {
                setSearchInput('');
                setActiveQuery('');
              }}
              onRefresh={() =>
                void loadMessages({ targetFolder: folder, query: activeQuery })
              }
              isLoading={isLoadingList}
              isLoadingMore={isLoadingMore}
              hasMore={Boolean(nextPageToken) && folder !== 'important'}
              onLoadMore={() =>
                void loadMessages({
                  targetFolder: folder,
                  query: activeQuery,
                  pageToken: nextPageToken,
                  append: true,
                })
              }
              importantMap={importantMap}
              hasScannedImportant={hasScannedImportant}
              onScanImportant={() => void runImportantScan(messages, false)}
              isScanningImportant={isScanningImportant}
            />
          </div>

          <div
            className={`md:col-span-7 xl:col-span-8 min-h-0 h-full overflow-hidden ${
              mobileShowReader ? 'block' : 'hidden md:block'
            }`}
          >
            <EmailReaderPane
              email={selectedEmail}
              isLoading={isLoadingDetail}
              errorMessage={detailError}
              summary={selectedEmail ? summariesById[selectedEmail.id] ?? null : null}
              isSummarizing={isSummarizing}
              summaryError={summaryError}
              importance={selectedEmail ? importantMap[selectedEmail.id] : undefined}
              onSummarize={(email) => void handleSummarize(email)}
              onSmartReply={(email) => handleOpenReply(email, true)}
              onManualReply={(email) => handleOpenReply(email, false)}
              onBackMobile={() => setMobileShowReader(false)}
            />
          </div>
        </main>
      </div>

      {/* Email Composer & Review Confirmation Modal */}
      <ComposerModal
        initialState={composerState}
        userDisplayName={user?.displayName || ''}
        userEmail={user?.email || ''}
        onClose={() => setComposerState(null)}
        onSentSuccess={(recipient) => {
          setComposerState(null);
          showToast('success', `Email sent to ${recipient}.`);
          if (folder === 'sent') {
            void loadMessages({ targetFolder: 'sent', query: activeQuery });
          }
        }}
        onAuthExpired={() => {
          setComposerState(null);
          handleAuthExpired();
        }}
      />

      {/* Non-blocking Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-lg border shadow-lg text-xs font-medium flex items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'bg-[#0B1F3A] text-white border-[#132E54]'
              : 'bg-red-50 text-red-900 border-red-200'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="opacity-75 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
