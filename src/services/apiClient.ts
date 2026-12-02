import { getAccessToken } from './authService.ts';
import type {
  EmailAiSummary,
  EmailDetail,
  EmailSummaryItem,
  ImportanceAnalysis,
  MailboxFolder,
  MailboxStats,
  SmartReplyResult,
  SmartReplyTone,
} from '../types/mail.ts';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function authedFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getAccessToken();
  if (!token) {
    throw new ApiError('Please connect your Gmail account to continue.', 401, 'AUTH_REQUIRED');
  }

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options?.headers ?? {}),
    },
  });

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // non-json response
  }

  if (!response.ok) {
    const errObj = data as { error?: string; code?: string } | null;
    throw new ApiError(
      errObj?.error || `Request failed with status ${response.status}`,
      response.status,
      errObj?.code || (response.status === 401 ? 'TOKEN_EXPIRED' : 'API_ERROR')
    );
  }

  return data as T;
}

export async function fetchInboxMessages(params: {
  folder: MailboxFolder;
  query?: string;
  pageToken?: string | null;
  maxResults?: number;
}): Promise<{
  messages: EmailSummaryItem[];
  nextPageToken: string | null;
  stats: MailboxStats;
}> {
  const searchParams = new URLSearchParams();
  searchParams.set('folder', params.folder);
  if (params.query?.trim()) {
    searchParams.set('q', params.query.trim());
  }
  if (params.pageToken) {
    searchParams.set('pageToken', params.pageToken);
  }
  if (params.maxResults) {
    searchParams.set('maxResults', String(params.maxResults));
  }

  return authedFetch(`/api/gmail/messages?${searchParams.toString()}`);
}

export async function fetchMessageDetail(id: string): Promise<EmailDetail> {
  const res = await authedFetch<{ message: EmailDetail }>(
    `/api/gmail/messages/${encodeURIComponent(id)}`
  );
  return res.message;
}

export async function sendGmailMessage(params: {
  to: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
  references?: string;
  confirmed: boolean;
}): Promise<{ id: string; threadId: string }> {
  return authedFetch('/api/gmail/send', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function requestEmailSummary(email: EmailDetail): Promise<EmailAiSummary> {
  return authedFetch('/api/ai/summarize', {
    method: 'POST',
    body: JSON.stringify({
      subject: email.subject,
      from: `${email.from.name} <${email.from.email}>`,
      date: email.dateIso,
      textBody: email.textBody,
      htmlBody: email.htmlBody,
      snippet: email.snippet,
    }),
  });
}

export async function requestSmartReply(params: {
  email: EmailDetail;
  tone: SmartReplyTone;
  instruction?: string;
  senderName?: string;
}): Promise<SmartReplyResult> {
  return authedFetch('/api/ai/smart-reply', {
    method: 'POST',
    body: JSON.stringify({
      subject: params.email.subject,
      from: `${params.email.from.name} <${params.email.from.email}>`,
      textBody: params.email.textBody,
      htmlBody: params.email.htmlBody,
      snippet: params.email.snippet,
      tone: params.tone,
      instruction: params.instruction,
      senderName: params.senderName,
    }),
  });
}

export async function requestImportantDetection(
  emails: EmailSummaryItem[]
): Promise<ImportanceAnalysis[]> {
  if (emails.length === 0) return [];
  const res = await authedFetch<{ results: ImportanceAnalysis[] }>(
    '/api/ai/detect-important',
    {
      method: 'POST',
      body: JSON.stringify({
        emails: emails.slice(0, 20).map((e) => ({
          id: e.id,
          from: `${e.from.name} <${e.from.email}>`,
          subject: e.subject,
          snippet: e.snippet,
          dateIso: e.dateIso,
        })),
      }),
    }
  );
  return res.results;
}
