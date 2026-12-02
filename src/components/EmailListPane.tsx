import React from 'react';
import { RefreshCw, Search, Sparkles, X } from 'lucide-react';
import type {
  EmailSummaryItem,
  ImportanceAnalysis,
  ImportanceCategory,
  MailboxFolder,
} from '../types/mail.ts';

interface EmailListPaneProps {
  messages: EmailSummaryItem[];
  selectedId: string | null;
  onSelectMessage: (id: string) => void;
  folder: MailboxFolder;
  searchInput: string;
  activeQuery: string;
  onSearchInputChange: (val: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void;
  onClearSearch: () => void;
  onRefresh: () => void;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  importantMap: Record<string, ImportanceAnalysis>;
  hasScannedImportant: boolean;
  onScanImportant: () => void;
  isScanningImportant: boolean;
}

function formatMessageDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

const CATEGORY_LABELS: Record<ImportanceCategory, { label: string; className: string }> = {
  deadline: {
    label: 'Deadline',
    className: 'text-amber-800 bg-amber-50 border-amber-200',
  },
  meeting: {
    label: 'Meeting',
    className: 'text-blue-800 bg-blue-50 border-blue-200',
  },
  task: {
    label: 'Action',
    className: 'text-[#0B1F3A] bg-slate-100 border-slate-200',
  },
  urgent: {
    label: 'Urgent',
    className: 'text-red-800 bg-red-50 border-red-200',
  },
  normal: {
    label: '',
    className: '',
  },
};

export const EmailListPane: React.FC<EmailListPaneProps> = ({
  messages,
  selectedId,
  onSelectMessage,
  folder,
  searchInput,
  activeQuery,
  onSearchInputChange,
  onSearchSubmit,
  onClearSearch,
  onRefresh,
  isLoading,
  isLoadingMore,
  hasMore,
  onLoadMore,
  importantMap,
  hasScannedImportant,
  onScanImportant,
  isScanningImportant,
}) => {
  const folderTitle: Record<MailboxFolder, string> = {
    inbox: 'Inbox',
    unread: 'Unread Messages',
    important: 'Important Messages',
    sent: 'Sent Mail',
  };

  return (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Search Header */}
      <div className="p-3.5 border-b border-slate-200 space-y-2.5 bg-white">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#0B1F3A]">{folderTitle[folder]}</h2>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            aria-label="Refresh messages"
            className="p-1.5 rounded-md text-slate-500 hover:text-[#0B1F3A] hover:bg-slate-100 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <form onSubmit={onSearchSubmit} className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            placeholder="Search Gmail (sender, subject, keyword)..."
            aria-label="Search Gmail messages"
            className="w-full h-9 pl-9 pr-8 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 transition-colors"
          />
          {(searchInput || activeQuery) && (
            <button
              type="button"
              onClick={onClearSearch}
              aria-label="Clear search"
              className="absolute right-2 p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        {activeQuery && (
          <div className="flex items-center justify-between text-xs text-slate-600 pt-0.5">
            <span className="truncate">
              Results for <strong className="text-slate-900">{activeQuery}</strong>
            </span>
            <button
              type="button"
              onClick={onClearSearch}
              className="text-blue-700 hover:underline font-medium shrink-0 ml-2"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {/* Important Folder Prompt if Not Scanned */}
      {folder === 'important' && !hasScannedImportant && !isLoading && (
        <div className="p-6 text-center border-b border-slate-200 bg-slate-50/70 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 mx-auto flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900">
              Scan Inbox for Important Emails
            </h3>
            <p className="text-xs text-slate-600 max-w-xs mx-auto leading-relaxed">
              Use Gemini AI to detect messages with deadlines, meeting requests, tasks, or
              urgent information.
            </p>
          </div>
          <button
            type="button"
            onClick={onScanImportant}
            disabled={isScanningImportant}
            className="px-4 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#132E54] text-white text-xs font-semibold transition-colors disabled:opacity-60"
          >
            {isScanningImportant ? 'Scanning Messages...' : 'Scan Inbox Now'}
          </button>
        </div>
      )}

      {/* Email Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {isLoading ? (
          <div className="divide-y divide-slate-100" aria-label="Loading emails">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div key={idx} className="px-4 py-3.5 space-y-2 animate-pulse">
                <div className="flex items-center justify-between gap-4">
                  <div className="h-3.5 w-32 bg-slate-200 rounded" />
                  <div className="h-3 w-12 bg-slate-100 rounded" />
                </div>
                <div className="h-3.5 w-3/4 bg-slate-200 rounded" />
                <div className="h-3 w-full bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              {activeQuery
                ? 'No emails matched your search'
                : folder === 'important' && hasScannedImportant
                  ? 'No urgent deadlines, meetings, or tasks flagged'
                  : 'No messages found in this view'}
            </p>
            <p className="text-xs text-slate-500">
              {activeQuery
                ? 'Try different keywords or clear your search filter.'
                : 'Refresh to check for newly arrived Gmail messages.'}
            </p>
            <button
              type="button"
              onClick={activeQuery ? onClearSearch : onRefresh}
              className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {activeQuery ? 'Clear Search' : 'Refresh Inbox'}
            </button>
          </div>
        ) : (
          messages.map((msg) => {
            const isSelected = msg.id === selectedId;
            const importance = importantMap[msg.id];
            const catMeta =
              importance && importance.isImportant
                ? CATEGORY_LABELS[importance.category]
                : null;

            return (
              <button
                key={msg.id}
                type="button"
                onClick={() => onSelectMessage(msg.id)}
                className={`w-full text-left px-4 py-3.5 transition-colors block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                  isSelected
                    ? 'bg-blue-50/80'
                    : msg.isUnread
                      ? 'bg-white hover:bg-slate-50'
                      : 'bg-white hover:bg-slate-50/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {msg.isUnread && (
                      <span
                        className="w-2 h-2 rounded-full bg-blue-600 shrink-0"
                        title="Unread"
                      />
                    )}
                    <span
                      className={`text-xs sm:text-sm truncate ${
                        msg.isUnread
                          ? 'font-bold text-[#0B1F3A]'
                          : 'font-medium text-slate-700'
                      }`}
                    >
                      {msg.from.name || msg.from.email}
                    </span>
                  </div>

                  <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                    {formatMessageDate(msg.dateIso)}
                  </span>
                </div>

                <div
                  className={`mt-1 text-xs sm:text-[13px] truncate ${
                    msg.isUnread
                      ? 'font-semibold text-slate-900'
                      : 'font-medium text-slate-700'
                  }`}
                >
                  {msg.subject}
                </div>

                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 truncate flex-1">
                    {msg.snippet || 'No preview available'}
                  </p>
                  {catMeta && catMeta.label && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border shrink-0 ${catMeta.className}`}
                    >
                      {catMeta.label}
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}

        {hasMore && !isLoading && (
          <div className="p-3 text-center bg-slate-50/60">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={isLoadingMore}
              className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {isLoadingMore ? 'Loading more...' : 'Load More Messages'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
