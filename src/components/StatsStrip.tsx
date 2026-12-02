import React from 'react';
import type { ImportanceAnalysis } from '../types/mail.ts';

interface StatsStripProps {
  inboxTotal: number;
  inboxUnread: number;
  importantMap: Record<string, ImportanceAnalysis>;
  hasScannedImportant: boolean;
  isScanningImportant: boolean;
  onScanImportant: () => void;
  onSelectImportantFolder: () => void;
}

export const StatsStrip: React.FC<StatsStripProps> = ({
  inboxTotal,
  inboxUnread,
  importantMap,
  hasScannedImportant,
  isScanningImportant,
  onScanImportant,
  onSelectImportantFolder,
}) => {
  const importantItems = Object.values(importantMap).filter((item) => item.isImportant);
  const deadlines = importantItems.filter((i) => i.category === 'deadline').length;
  const meetings = importantItems.filter((i) => i.category === 'meeting').length;
  const urgentOrTasks = importantItems.filter(
    (i) => i.category === 'urgent' || i.category === 'task'
  ).length;

  return (
    <section
      aria-label="Mailbox statistics"
      className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200 bg-white"
    >
      <div className="px-4 sm:px-6 py-3">
        <div className="text-xs font-medium text-slate-500">Total Emails</div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="text-lg sm:text-xl font-bold text-[#0B1F3A] tabular-nums">
            {inboxTotal.toLocaleString()}
          </span>
          <span className="hidden sm:inline text-xs text-slate-400">in inbox</span>
        </div>
      </div>

      <div className="px-4 sm:px-6 py-3">
        <div className="text-xs font-medium text-slate-500">Unread</div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span
            className={`text-lg sm:text-xl font-bold tabular-nums ${
              inboxUnread > 0 ? 'text-blue-700' : 'text-slate-900'
            }`}
          >
            {inboxUnread.toLocaleString()}
          </span>
          <span className="hidden sm:inline text-xs text-slate-400">
            {inboxUnread === 0 ? 'all caught up' : 'awaiting review'}
          </span>
        </div>
      </div>

      <div className="px-4 sm:px-6 py-3">
        <div className="text-xs font-medium text-slate-500">Important Emails</div>
        {hasScannedImportant ? (
          <div className="mt-0.5 flex items-baseline gap-2 flex-wrap">
            <button
              type="button"
              onClick={onSelectImportantFolder}
              className="text-lg sm:text-xl font-bold text-[#0B1F3A] hover:text-blue-700 tabular-nums transition-colors"
            >
              {importantItems.length}
            </button>
            <span className="hidden md:inline text-xs text-slate-500 truncate">
              {deadlines} deadlines · {meetings} meetings · {urgentOrTasks} tasks
            </span>
          </div>
        ) : (
          <div className="mt-1">
            <button
              type="button"
              onClick={onScanImportant}
              disabled={isScanningImportant}
              className="text-xs font-semibold text-blue-700 hover:text-[#0B1F3A] transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {isScanningImportant ? 'Analyzing...' : 'Scan with Gemini'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
