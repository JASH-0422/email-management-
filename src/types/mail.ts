export interface EmailAddress {
  name: string;
  email: string;
}

export interface EmailAttachment {
  filename: string;
  mimeType: string;
  size: number;
}

export interface EmailSummaryItem {
  id: string;
  threadId: string;
  from: EmailAddress;
  to: string;
  subject: string;
  snippet: string;
  dateIso: string;
  isUnread: boolean;
  isStarred: boolean;
  labelIds: string[];
}

export interface EmailDetail extends EmailSummaryItem {
  cc?: string;
  replyTo?: string;
  messageIdHeader?: string;
  referencesHeader?: string;
  htmlBody: string | null;
  textBody: string | null;
  attachments: EmailAttachment[];
}

export type ImportanceCategory = 'deadline' | 'meeting' | 'task' | 'urgent' | 'normal';

export interface ImportanceAnalysis {
  id: string;
  isImportant: boolean;
  category: ImportanceCategory;
  reason: string;
}

export interface EmailAiSummary {
  summaryPoints: string[];
  actionItems: string[];
  category: string;
}

export type SmartReplyTone = 'professional' | 'concise' | 'warm';

export interface SmartReplyResult {
  subject: string;
  body: string;
}

export interface MailboxStats {
  inboxTotal: number;
  inboxUnread: number;
}

export type MailboxFolder = 'inbox' | 'unread' | 'important' | 'sent';
