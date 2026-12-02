import type {
  EmailAddress,
  EmailAttachment,
  EmailDetail,
  EmailSummaryItem,
} from '../src/types/mail.ts';

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailMessagePart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: {
    attachmentId?: string;
    size?: number;
    data?: string;
  };
  parts?: GmailMessagePart[];
}

export interface GmailRawMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailMessagePart;
}

export function decodeBase64Url(input?: string): string {
  if (!input) return '';
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

export function getHeaderValue(headers: GmailHeader[] | undefined, name: string): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  const found = headers.find((h) => h.name?.toLowerCase() === target);
  return found?.value ?? '';
}

export function parseEmailAddress(raw: string): EmailAddress {
  const cleaned = raw.trim();
  if (!cleaned) {
    return { name: 'Unknown Sender', email: '' };
  }
  const angleMatch = cleaned.match(/^(.*?)\s*<([^>]+)>$/);
  if (angleMatch) {
    const rawName = angleMatch[1].trim().replace(/^["']|["']$/g, '');
    const email = angleMatch[2].trim();
    return {
      name: rawName || email.split('@')[0] || email,
      email,
    };
  }
  if (cleaned.includes('@')) {
    return {
      name: cleaned.split('@')[0],
      email: cleaned,
    };
  }
  return { name: cleaned, email: '' };
}

function parseDateIso(dateHeader: string, internalDate?: string): string {
  if (dateHeader) {
    const parsed = Date.parse(dateHeader);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  if (internalDate) {
    const ms = Number(internalDate);
    if (!Number.isNaN(ms)) {
      return new Date(ms).toISOString();
    }
  }
  return new Date().toISOString();
}

export function parseMessageSummary(msg: GmailRawMessage): EmailSummaryItem {
  const headers = msg.payload?.headers;
  const fromRaw = getHeaderValue(headers, 'From');
  const toRaw = getHeaderValue(headers, 'To');
  const subjectRaw = getHeaderValue(headers, 'Subject');
  const dateRaw = getHeaderValue(headers, 'Date');
  const labelIds = msg.labelIds ?? [];

  return {
    id: msg.id,
    threadId: msg.threadId,
    from: parseEmailAddress(fromRaw),
    to: toRaw,
    subject: subjectRaw.trim() || '(No Subject)',
    snippet: decodeHtmlEntities(msg.snippet ?? '').trim(),
    dateIso: parseDateIso(dateRaw, msg.internalDate),
    isUnread: labelIds.includes('UNREAD'),
    isStarred: labelIds.includes('STARRED'),
    labelIds,
  };
}

function extractBodyParts(
  part: GmailMessagePart | undefined,
  acc: { htmlParts: string[]; textParts: string[]; attachments: EmailAttachment[] }
): void {
  if (!part) return;

  const mime = (part.mimeType ?? '').toLowerCase();
  const filename = (part.filename ?? '').trim();

  if (filename && part.body) {
    acc.attachments.push({
      filename,
      mimeType: part.mimeType || 'application/octet-stream',
      size: part.body.size ?? 0,
    });
  }

  if (part.body?.data && !filename) {
    const decoded = decodeBase64Url(part.body.data);
    if (mime === 'text/html') {
      acc.htmlParts.push(decoded);
    } else if (mime === 'text/plain') {
      acc.textParts.push(decoded);
    }
  }

  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      extractBodyParts(child, acc);
    }
  }
}

export function parseMessageDetail(msg: GmailRawMessage): EmailDetail {
  const summary = parseMessageSummary(msg);
  const headers = msg.payload?.headers;

  const acc = {
    htmlParts: [] as string[],
    textParts: [] as string[],
    attachments: [] as EmailAttachment[],
  };
  extractBodyParts(msg.payload, acc);

  return {
    ...summary,
    cc: getHeaderValue(headers, 'Cc') || undefined,
    replyTo: getHeaderValue(headers, 'Reply-To') || undefined,
    messageIdHeader: getHeaderValue(headers, 'Message-ID') || undefined,
    referencesHeader: getHeaderValue(headers, 'References') || undefined,
    htmlBody: acc.htmlParts.length > 0 ? acc.htmlParts.join('\n') : null,
    textBody: acc.textParts.length > 0 ? acc.textParts.join('\n') : null,
    attachments: acc.attachments,
  };
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function encodeRfc2047(value: string): string {
  const safe = sanitizeHeaderValue(value);
  if (/^[\x20-\x7E]*$/.test(safe)) {
    return safe;
  }
  return `=?UTF-8?B?${Buffer.from(safe, 'utf8').toString('base64')}?=`;
}

export function buildRawMimeMessage(params: {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string;
  references?: string;
}): string {
  const lines: string[] = [
    `To: ${sanitizeHeaderValue(params.to)}`,
    `Subject: ${encodeRfc2047(params.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];

  if (params.inReplyTo) {
    lines.push(`In-Reply-To: ${sanitizeHeaderValue(params.inReplyTo)}`);
  }
  if (params.references) {
    lines.push(`References: ${sanitizeHeaderValue(params.references)}`);
  }

  lines.push('', params.body);

  const raw = lines.join('\r\n');
  return Buffer.from(raw, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
