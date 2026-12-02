import React from 'react';
import {
  AlertCircle,
  Inbox,
  LogOut,
  Mail,
  MailOpen,
  PenSquare,
  Send,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import type { MailboxFolder } from '../types/mail.ts';

interface SidebarNavProps {
  activeFolder: MailboxFolder;
  onSelectFolder: (folder: MailboxFolder) => void;
  onCompose: () => void;
  onScanImportant: () => void;
  isScanningImportant: boolean;
  inboxTotal: number;
  inboxUnread: number;
  importantCount: number;
  hasScannedImportant: boolean;
  userName: string;
  userEmail: string;
  userPhotoUrl: string | null;
  onSwitchAccount: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeFolder,
  onSelectFolder,
  onCompose,
  onScanImportant,
  isScanningImportant,
  inboxTotal,
  inboxUnread,
  importantCount,
  hasScannedImportant,
  userName,
  userEmail,
  userPhotoUrl,
  onSwitchAccount,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}) => {
  const navItems: Array<{
    id: MailboxFolder;
    label: string;
    icon: React.ReactNode;
    count?: number | string;
  }> = [
    {
      id: 'inbox',
      label: 'Inbox',
      icon: <Inbox className="w-4 h-4" />,
      count: inboxTotal,
    },
    {
      id: 'unread',
      label: 'Unread',
      icon: <MailOpen className="w-4 h-4" />,
      count: inboxUnread,
    },
    {
      id: 'important',
      label: 'Important',
      icon: <AlertCircle className="w-4 h-4" />,
      count: hasScannedImportant ? importantCount : 'Scan',
    },
    {
      id: 'sent',
      label: 'Sent',
      icon: <Send className="w-4 h-4" />,
    },
  ];

  const initials = (userName || userEmail || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const content = (
    <div className="h-full flex flex-col bg-slate-50 border-r border-slate-200 w-[256px]">
      {/* Brand Row */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 bg-white">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[#0B1F3A] flex items-center justify-center text-white">
            <Mail className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-[#0B1F3A]">
            MailMate AI
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Compose Action */}
      <div className="p-4">
        <button
          type="button"
          onClick={() => {
            onCompose();
            onCloseMobile();
          }}
          className="w-full h-11 px-4 rounded-lg bg-[#0B1F3A] hover:bg-[#132E54] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors whitespace-nowrap"
        >
          <PenSquare className="w-4 h-4" />
          Compose Email
        </button>
      </div>

      {/* Folder Links */}
      <nav aria-label="Mailbox folders" className="px-3 space-y-1 flex-1">
        {navItems.map((item) => {
          const isActive = activeFolder === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectFolder(item.id);
                onCloseMobile();
              }}
              className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center justify-between transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-50 text-[#0B1F3A] font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span className={isActive ? 'text-blue-700' : 'text-slate-500'}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </span>
              {item.count !== undefined && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    isActive ? 'text-blue-700 font-semibold' : 'text-slate-500'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-slate-200 px-1">
          <div className="text-xs font-semibold text-slate-500 mb-2 px-2">
            AI Priority Triage
          </div>
          <button
            type="button"
            onClick={() => {
              onScanImportant();
              onCloseMobile();
            }}
            disabled={isScanningImportant}
            className="w-full px-3 py-2.5 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-[#0B1F3A] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <Sparkles className={`w-3.5 h-3.5 text-blue-600 ${isScanningImportant ? 'animate-spin' : ''}`} />
            {isScanningImportant ? 'Scanning Inbox...' : 'Detect Important Emails'}
          </button>
          <p className="text-[11px] text-slate-500 mt-2 px-2 leading-relaxed">
            Flags deadlines, meeting requests, tasks, and urgent updates via Gemini.
          </p>
        </div>
      </nav>

      {/* Connected Account Footer */}
      <div className="p-3 border-t border-slate-200 bg-white space-y-2.5">
        <div className="flex items-center gap-2.5">
          {userPhotoUrl ? (
            <img
              src={userPhotoUrl}
              alt={userName || 'Connected user'}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#0B1F3A] font-semibold text-xs flex items-center justify-center border border-blue-100 shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {userName || 'Google User'}
            </div>
            <div className="text-[11px] text-slate-500 truncate font-mono">
              {userEmail}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onSwitchAccount}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <UserCheck className="w-3 h-3 text-blue-600" />
            Switch
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
          >
            <LogOut className="w-3 h-3" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 h-full">{content}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
