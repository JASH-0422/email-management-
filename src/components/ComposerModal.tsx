import React, { useEffect, useState } from 'react';
import { CheckCircle2, Send, Sparkles, X } from 'lucide-react';
import type { EmailDetail, SmartReplyTone } from '../types/mail.ts';
import { requestSmartReply, sendGmailMessage } from '../services/apiClient.ts';

export interface ComposerInitialState {
  mode: 'compose' | 'reply' | 'smart-reply';
  to: string;
  subject: string;
  body: string;
  replyToEmail?: EmailDetail;
}

interface ComposerModalProps {
  initialState: ComposerInitialState | null;
  userDisplayName: string;
  userEmail: string;
  onClose: () => void;
  onSentSuccess: (recipient: string) => void;
  onAuthExpired: () => void;
}

export const ComposerModal: React.FC<ComposerModalProps> = ({
  initialState,
  userDisplayName,
  userEmail,
  onClose,
  onSentSuccess,
  onAuthExpired,
}) => {
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [tone, setTone] = useState<SmartReplyTone>('professional');
  const [instruction, setInstruction] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialState) return;
    setTo(initialState.to);
    setSubject(initialState.subject);
    setBody(initialState.body);
    setInstruction('');
    setIsReviewing(false);
    setIsSending(false);
    setError(null);

    if (initialState.mode === 'smart-reply' && initialState.replyToEmail) {
      void handleGenerateAiReply(initialState.replyToEmail, 'professional', '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialState]);

  if (!initialState) return null;

  const handleGenerateAiReply = async (
    targetEmail: EmailDetail,
    chosenTone: SmartReplyTone,
    guidance: string
  ) => {
    setIsGenerating(true);
    setError(null);
    try {
      const res = await requestSmartReply({
        email: targetEmail,
        tone: chosenTone,
        instruction: guidance.trim() || undefined,
        senderName: userDisplayName || undefined,
      });
      setSubject(res.subject);
      setBody(res.body);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'TOKEN_EXPIRED' || code === 'AUTH_REQUIRED') {
        onAuthExpired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to generate AI reply.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleOpenReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) {
      setError('Please enter a valid recipient email address.');
      return;
    }
    if (!subject.trim()) {
      setError('Please enter an email subject.');
      return;
    }
    if (!body.trim()) {
      setError('Please enter an email message before reviewing.');
      return;
    }

    setIsReviewing(true);
  };

  const handleConfirmSend = async () => {
    setIsSending(true);
    setError(null);
    try {
      const replyEmail = initialState.replyToEmail;
      await sendGmailMessage({
        to: to.trim(),
        subject: subject.trim(),
        body: body.trim(),
        threadId: replyEmail?.threadId,
        inReplyTo: replyEmail?.messageIdHeader,
        references: replyEmail?.referencesHeader || replyEmail?.messageIdHeader,
        confirmed: true,
      });
      onSentSuccess(to.trim());
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'TOKEN_EXPIRED' || code === 'AUTH_REQUIRED') {
        onAuthExpired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to send email.');
      setIsReviewing(false);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="composer-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0B1F3A] text-white flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="composer-dialog-title" className="text-sm font-bold truncate">
              {isReviewing
                ? 'Review & Confirm Email'
                : initialState.replyToEmail
                  ? 'Reply to Message'
                  : 'Compose New Email'}
            </h2>
            <p className="text-[11px] text-blue-200 truncate font-mono">
              From: {userEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close composer"
            className="p-1.5 rounded-md text-blue-100 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isReviewing ? (
          <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
            <div className="p-3.5 rounded-lg border border-blue-200 bg-blue-50/70 text-xs text-[#0B1F3A] flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <span>
                Please review the recipient, subject, and message carefully. Emails are only
                sent after you click <strong>Confirm &amp; Send</strong>.
              </span>
            </div>

            {error && (
              <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                {error}
              </div>
            )}

            <div className="rounded-lg border border-slate-200 divide-y divide-slate-200 text-sm">
              <div className="px-4 py-2.5 flex gap-3">
                <span className="text-xs font-semibold text-slate-500 w-16 shrink-0">
                  To
                </span>
                <span className="text-xs sm:text-sm font-mono text-slate-900 break-all">
                  {to}
                </span>
              </div>
              <div className="px-4 py-2.5 flex gap-3">
                <span className="text-xs font-semibold text-slate-500 w-16 shrink-0">
                  Subject
                </span>
                <span className="text-xs sm:text-sm font-semibold text-slate-900">
                  {subject}
                </span>
              </div>
              <div className="p-4 bg-slate-50/50">
                <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 leading-relaxed max-h-64 overflow-y-auto">
                  {body}
                </pre>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsReviewing(false)}
                disabled={isSending}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Back to Edit
              </button>
              <button
                type="button"
                onClick={handleConfirmSend}
                disabled={isSending}
                className="px-5 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#132E54] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {isSending ? 'Sending...' : 'Confirm & Send'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleOpenReview} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
            {initialState.replyToEmail && (
              <div className="p-3.5 rounded-lg border border-blue-200 bg-blue-50/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-[#0B1F3A] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                    Gemini AI Smart Reply Assistant
                  </span>

                  <div className="flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded-md">
                    {(['professional', 'concise', 'warm'] as SmartReplyTone[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTone(t)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded capitalize transition-colors ${
                          tone === t
                            ? 'bg-[#0B1F3A] text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    placeholder="Optional instruction (e.g., Confirm Thursday at 2 PM)..."
                    className="flex-1 h-8 px-3 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() =>
                      initialState.replyToEmail &&
                      handleGenerateAiReply(initialState.replyToEmail, tone, instruction)
                    }
                    className="h-8 px-3.5 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                  >
                    <Sparkles className="w-3 h-3" />
                    {isGenerating ? 'Drafting...' : 'Generate Draft'}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                {error}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label htmlFor="compose-to" className="block text-xs font-semibold text-slate-700 mb-1">
                  To
                </label>
                <input
                  id="compose-to"
                  type="email"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="recipient@example.com"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="compose-subject" className="block text-xs font-semibold text-slate-700 mb-1">
                  Subject
                </label>
                <input
                  id="compose-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject line"
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="compose-body" className="block text-xs font-semibold text-slate-700 mb-1">
                  Message (editable before sending)
                </label>
                <textarea
                  id="compose-body"
                  required
                  rows={9}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={isGenerating ? 'Generating AI draft...' : 'Write your message...'}
                  className="w-full p-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 leading-relaxed focus:outline-none focus:border-blue-600 resize-y"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <span className="text-[11px] text-slate-500">
                Next step lets you review before sending.
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isGenerating}
                  className="px-4 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#132E54] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  Review &amp; Send
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
