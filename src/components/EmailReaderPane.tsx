import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckSquare,
  FileText,
  Mail,
  Paperclip,
  Reply,
  Sparkles,
} from 'lucide-react';
import type { EmailAiSummary, EmailDetail, ImportanceAnalysis } from '../types/mail.ts';
import { SafeEmailHtmlFrame } from './SafeEmailHtmlFrame.tsx';

interface EmailReaderPaneProps {
  email: EmailDetail | null;
  isLoading: boolean;
  errorMessage: string | null;
  summary: EmailAiSummary | null;
  isSummarizing: boolean;
  summaryError: string | null;
  importance?: ImportanceAnalysis;
  onSummarize: (email: EmailDetail) => void;
  onSmartReply: (email: EmailDetail) => void;
  onManualReply: (email: EmailDetail) => void;
  onBackMobile: () => void;
}

function formatFullDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const EmailReaderPane: React.FC<EmailReaderPaneProps> = ({
  email,
  isLoading,
  errorMessage,
  summary,
  isSummarizing,
  summaryError,
  importance,
  onSummarize,
  onSmartReply,
  onManualReply,
  onBackMobile,
}) => {
  const [preferPlainText, setPreferPlainText] = useState(false);

  if (isLoading) {
    return (
      <div className="h-full bg-white p-6 space-y-5 animate-pulse">
        <div className="h-6 w-2/3 bg-slate-200 rounded" />
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="space-y-2">
            <div className="h-4 w-48 bg-slate-200 rounded" />
            <div className="h-3 w-64 bg-slate-100 rounded" />
          </div>
          <div className="h-3 w-28 bg-slate-100 rounded" />
        </div>
        <div className="space-y-3 pt-2">
          <div className="h-3.5 w-full bg-slate-100 rounded" />
          <div className="h-3.5 w-11/12 bg-slate-100 rounded" />
          <div className="h-3.5 w-4/5 bg-slate-100 rounded" />
        </div>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="h-full bg-white p-8 flex flex-col items-center justify-center text-center space-y-3">
        <p className="text-sm font-semibold text-red-700">{errorMessage}</p>
        <button
          type="button"
          onClick={onBackMobile}
          className="md:hidden px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
        >
          Back to list
        </button>
      </div>
    );
  }

  if (!email) {
    return (
      <div className="h-full bg-slate-50/40 flex flex-col items-center justify-center p-8 text-center">
        <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-[#0B1F3A] mb-3 shadow-xs">
          <Mail className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-slate-900">Select an email to read</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-xs leading-relaxed">
          Choose any message from your inbox to read it cleanly, summarize it with Gemini AI,
          or draft a smart reply.
        </p>
      </div>
    );
  }

  const hasHtml = Boolean(email.htmlBody);
  const hasText = Boolean(email.textBody);
  const showHtml = hasHtml && (!preferPlainText || !hasText);

  return (
    <div className="h-full flex flex-col bg-white overflow-hidden">
      {/* Reader Header + Actions */}
      <div className="px-5 sm:px-6 py-4 border-b border-slate-200 space-y-4 shrink-0">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={onBackMobile}
            className="md:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1F3A]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          <div className="flex items-center gap-2 flex-wrap ml-auto">
            <button
              type="button"
              onClick={() => onSummarize(email)}
              disabled={isSummarizing}
              className="px-3.5 py-2 rounded-lg border border-blue-200 bg-blue-50/80 hover:bg-blue-100/80 text-[#0B1F3A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
              {isSummarizing ? 'Summarizing...' : summary ? 'Refresh Summary' : 'AI Summarize'}
            </button>

            <button
              type="button"
              onClick={() => onSmartReply(email)}
              className="px-3.5 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#132E54] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-200" />
              AI Smart Reply
            </button>

            <button
              type="button"
              onClick={() => onManualReply(email)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Reply className="w-3.5 h-3.5" />
              Reply
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="text-lg sm:text-xl font-bold text-[#0B1F3A] leading-snug [text-wrap:balance]">
            {email.subject}
          </h1>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-slate-600">
            <div className="min-w-0">
              <span className="font-semibold text-slate-900">{email.from.name}</span>
              {email.from.email && (
                <span className="text-slate-500 ml-1.5 font-mono">
                  &lt;{email.from.email}&gt;
                </span>
              )}
              {email.to && (
                <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                  To: {email.to}
                  {email.cc ? ` · Cc: ${email.cc}` : ''}
                </div>
              )}
            </div>

            <div className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
              {formatFullDate(email.dateIso)}
            </div>
          </div>
        </div>

        {importance?.isImportant && (
          <div className="px-3.5 py-2.5 rounded-lg border border-amber-200 bg-amber-50/80 flex items-center gap-2 text-xs text-amber-950">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong className="capitalize">{importance.category}:</strong>{' '}
              {importance.reason}
            </span>
          </div>
        )}
      </div>

      {/* Scrollable Reader Body */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
        {/* AI Summary Card */}
        {summaryError && (
          <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
            {summaryError}
          </div>
        )}

        {summary && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-700" />
                <h2 className="text-xs font-bold text-[#0B1F3A]">
                  Gemini AI Summary
                </h2>
              </div>
              <span className="text-[11px] font-medium text-blue-700">
                {summary.category}
              </span>
            </div>

            <ul className="space-y-1.5 text-xs sm:text-[13px] text-slate-800 leading-relaxed">
              {summary.summaryPoints.map((point, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono text-[11px] text-blue-700 font-semibold mt-0.5 tabular-nums">
                    {i + 1}.
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            {summary.actionItems.length > 0 && (
              <div className="pt-2.5 border-t border-blue-200/70 space-y-1.5">
                <div className="text-[11px] font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                  <CheckSquare className="w-3.5 h-3.5 text-blue-700" />
                  Action Items
                </div>
                <ul className="space-y-1 text-xs text-slate-700">
                  {summary.actionItems.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-blue-600">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Attachments */}
        {email.attachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {email.attachments.map((att, idx) => (
              <div
                key={`${att.filename}-${idx}`}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 inline-flex items-center gap-2"
              >
                <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                <span className="font-medium truncate max-w-[200px]">{att.filename}</span>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {formatBytes(att.size)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* View Toggle when both HTML and Plain Text exist */}
        {hasHtml && hasText && (
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setPreferPlainText((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0B1F3A]"
            >
              <FileText className="w-3.5 h-3.5" />
              {preferPlainText ? 'Show formatted email' : 'Show plain text'}
            </button>
          </div>
        )}

        {/* Message Body */}
        {showHtml && email.htmlBody ? (
          <SafeEmailHtmlFrame html={email.htmlBody} subject={email.subject} />
        ) : email.textBody ? (
          <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 leading-relaxed bg-white">
            {email.textBody}
          </pre>
        ) : (
          <p className="text-sm text-slate-700 leading-relaxed">{email.snippet}</p>
        )}
      </div>
    </div>
  );
};
