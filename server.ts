import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  buildRawMimeMessage,
  parseMessageDetail,
  parseMessageSummary,
  type GmailRawMessage,
} from './server/gmailParser.ts';
import {
  detectImportantEmails,
  generateSmartReply,
  stripHtmlForAi,
  summarizeEmail,
} from './server/geminiService.ts';
import type { EmailSummaryItem, SmartReplyTone } from './src/types/mail.ts';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const TOKEN_CACHE_TTL_MS = 60_000;
const verifiedTokenCache = new Map<string, { email?: string; expiresAt: number }>();

interface AuthedRequest extends Request {
  gmailAccessToken?: string;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function verifyGoogleAccessToken(token: string): Promise<boolean> {
  const key = hashToken(token);
  const now = Date.now();
  const cached = verifiedTokenCache.get(key);
  if (cached && cached.expiresAt > now) {
    return true;
  }

  const res = await fetch(
    `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(token)}`
  );
  if (!res.ok) {
    verifiedTokenCache.delete(key);
    return false;
  }

  const info = (await res.json()) as { email?: string; expires_in?: string };
  const ttl = Math.min(TOKEN_CACHE_TTL_MS, Math.max(5_000, Number(info.expires_in ?? 60) * 1000));
  verifiedTokenCache.set(key, {
    email: info.email,
    expiresAt: now + ttl,
  });

  if (verifiedTokenCache.size > 500) {
    const firstKey = verifiedTokenCache.keys().next().value;
    if (firstKey) verifiedTokenCache.delete(firstKey);
  }
  return true;
}

async function requireGoogleAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Google authentication required. Please connect your Gmail account.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length < 16) {
    res.status(401).json({
      error: 'Invalid authentication token. Please sign in again.',
      code: 'TOKEN_INVALID',
    });
    return;
  }

  try {
    const valid = await verifyGoogleAccessToken(token);
    if (!valid) {
      res.status(401).json({
        error: 'Your Gmail session has expired. Please reconnect your Google account.',
        code: 'TOKEN_EXPIRED',
      });
      return;
    }
    req.gmailAccessToken = token;
    next();
  } catch {
    res.status(502).json({
      error: 'Unable to verify Google credentials at this time.',
      code: 'TOKEN_VERIFY_FAILED',
    });
  }
}

async function fetchGmailJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `Gmail API error (${response.status})`;
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // ignore json parse failure
    }
    const err = new Error(message) as Error & { statusCode?: number };
    err.statusCode = response.status;
    throw err;
  }

  return (await response.json()) as T;
}

async function mapInChunks<T, R>(
  items: T[],
  chunkSize: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    const slice = items.slice(i, i + chunkSize);
    const chunkResults = await Promise.all(slice.map(worker));
    results.push(...chunkResults);
  }
  return results;
}

function handleRouteError(res: Response, err: unknown, fallbackMessage: string): void {
  const status =
    (err as { statusCode?: number; status?: number })?.statusCode ??
    (err as { status?: number })?.status ??
    500;
  const safeStatus = status >= 400 && status < 600 ? status : 500;
  const message = err instanceof Error && err.message ? err.message : fallbackMessage;
  res.status(safeStatus).json({
    error: message,
    code: safeStatus === 401 ? 'TOKEN_EXPIRED' : 'API_ERROR',
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/gmail/messages', requireGoogleAuth, async (req: AuthedRequest, res) => {
    try {
      const token = req.gmailAccessToken!;
      const folder = typeof req.query.folder === 'string' ? req.query.folder : 'inbox';
      const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const pageToken = typeof req.query.pageToken === 'string' ? req.query.pageToken.trim() : '';
      const maxResults = Math.min(40, Math.max(5, Number(req.query.maxResults) || 25));

      const params = new URLSearchParams({
        maxResults: String(maxResults),
      });

      const queryParts: string[] = [];
      if (folder === 'inbox') {
        params.append('labelIds', 'INBOX');
      } else if (folder === 'unread') {
        params.append('labelIds', 'INBOX');
        params.append('labelIds', 'UNREAD');
      } else if (folder === 'sent') {
        params.append('labelIds', 'SENT');
      } else if (folder === 'important') {
        params.append('labelIds', 'INBOX');
      }

      if (query) {
        queryParts.push(query);
      }
      if (queryParts.length > 0) {
        params.set('q', queryParts.join(' '));
      }
      if (pageToken) {
        params.set('pageToken', pageToken);
      }

      const [listData, inboxLabel] = await Promise.all([
        fetchGmailJson<{
          messages?: Array<{ id: string; threadId: string }>;
          nextPageToken?: string;
          resultSizeEstimate?: number;
        }>(`${GMAIL_API_BASE}/messages?${params.toString()}`, token),
        fetchGmailJson<{
          messagesTotal?: number;
          messagesUnread?: number;
          threadsTotal?: number;
          threadsUnread?: number;
        }>(`${GMAIL_API_BASE}/labels/INBOX`, token).catch(() => null),
      ]);

      const refs = listData.messages ?? [];
      const metadataFields = [
        'format=metadata',
        'metadataHeaders=From',
        'metadataHeaders=To',
        'metadataHeaders=Subject',
        'metadataHeaders=Date',
      ].join('&');

      const messages: EmailSummaryItem[] = await mapInChunks(refs, 8, async (ref) => {
        const rawMsg = await fetchGmailJson<GmailRawMessage>(
          `${GMAIL_API_BASE}/messages/${encodeURIComponent(ref.id)}?${metadataFields}`,
          token
        );
        return parseMessageSummary(rawMsg);
      });

      res.json({
        messages,
        nextPageToken: listData.nextPageToken ?? null,
        stats: {
          inboxTotal: inboxLabel?.messagesTotal ?? messages.length,
          inboxUnread:
            inboxLabel?.messagesUnread ?? messages.filter((m) => m.isUnread).length,
        },
      });
    } catch (err) {
      handleRouteError(res, err, 'Failed to load Gmail messages.');
    }
  });

  app.get('/api/gmail/messages/:id', requireGoogleAuth, async (req: AuthedRequest, res) => {
    try {
      const token = req.gmailAccessToken!;
      const messageId = req.params.id;
      if (!messageId || !/^[a-zA-Z0-9_-]+$/.test(messageId)) {
        res.status(400).json({ error: 'Invalid message ID.' });
        return;
      }

      const rawMsg = await fetchGmailJson<GmailRawMessage>(
        `${GMAIL_API_BASE}/messages/${encodeURIComponent(messageId)}?format=full`,
        token
      );
      res.json({ message: parseMessageDetail(rawMsg) });
    } catch (err) {
      handleRouteError(res, err, 'Failed to load email details.');
    }
  });

  app.post('/api/gmail/send', requireGoogleAuth, async (req: AuthedRequest, res) => {
    try {
      const token = req.gmailAccessToken!;
      const { to, subject, body, threadId, inReplyTo, references, confirmed } = req.body ?? {};

      if (confirmed !== true) {
        res.status(400).json({
          error: 'Explicit user confirmation is required before sending an email.',
        });
        return;
      }

      if (typeof to !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) {
        res.status(400).json({ error: 'Please provide a valid recipient email address.' });
        return;
      }

      if (typeof subject !== 'string' || !subject.trim()) {
        res.status(400).json({ error: 'Please provide an email subject.' });
        return;
      }

      if (typeof body !== 'string' || !body.trim()) {
        res.status(400).json({ error: 'Email message body cannot be empty.' });
        return;
      }

      const raw = buildRawMimeMessage({
        to: to.trim(),
        subject: subject.trim(),
        body: body.trim(),
        inReplyTo: typeof inReplyTo === 'string' ? inReplyTo : undefined,
        references: typeof references === 'string' ? references : undefined,
      });

      const payload: { raw: string; threadId?: string } = { raw };
      if (typeof threadId === 'string' && threadId.trim()) {
        payload.threadId = threadId.trim();
      }

      const sent = await fetchGmailJson<{ id: string; threadId: string }>(
        `${GMAIL_API_BASE}/messages/send`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      res.json({ id: sent.id, threadId: sent.threadId });
    } catch (err) {
      handleRouteError(res, err, 'Failed to send email via Gmail.');
    }
  });

  app.post('/api/ai/summarize', requireGoogleAuth, async (req: AuthedRequest, res) => {
    try {
      const { subject, from, date, textBody, htmlBody, snippet } = req.body ?? {};
      const cleanBody =
        typeof textBody === 'string' && textBody.trim()
          ? textBody.trim()
          : typeof htmlBody === 'string' && htmlBody.trim()
            ? stripHtmlForAi(htmlBody)
            : typeof snippet === 'string'
              ? snippet
              : '';

      if (!cleanBody) {
        res.status(400).json({ error: 'No email content available to summarize.' });
        return;
      }

      const summary = await summarizeEmail({
        subject: typeof subject === 'string' ? subject : '(No Subject)',
        from: typeof from === 'string' ? from : 'Unknown',
        date: typeof date === 'string' ? date : '',
        body: cleanBody,
      });

      res.json(summary);
    } catch (err) {
      handleRouteError(res, err, 'Gemini could not summarize this email.');
    }
  });

  app.post('/api/ai/smart-reply', requireGoogleAuth, async (req: AuthedRequest, res) => {
    try {
      const { subject, from, textBody, htmlBody, snippet, tone, instruction, senderName } =
        req.body ?? {};
      const cleanBody =
        typeof textBody === 'string' && textBody.trim()
          ? textBody.trim()
          : typeof htmlBody === 'string' && htmlBody.trim()
            ? stripHtmlForAi(htmlBody)
            : typeof snippet === 'string'
              ? snippet
              : '';

      if (!cleanBody) {
        res.status(400).json({ error: 'No email content available to draft a reply.' });
        return;
      }

      const allowedTones: SmartReplyTone[] = ['professional', 'concise', 'warm'];
      const chosenTone: SmartReplyTone = allowedTones.includes(tone) ? tone : 'professional';

      const reply = await generateSmartReply({
        subject: typeof subject === 'string' ? subject : '(No Subject)',
        from: typeof from === 'string' ? from : 'Sender',
        body: cleanBody,
        tone: chosenTone,
        instruction: typeof instruction === 'string' ? instruction.slice(0, 400) : undefined,
        senderName: typeof senderName === 'string' ? senderName.slice(0, 100) : undefined,
      });

      res.json(reply);
    } catch (err) {
      handleRouteError(res, err, 'Gemini could not generate a smart reply.');
    }
  });

  app.post('/api/ai/detect-important', requireGoogleAuth, async (req: AuthedRequest, res) => {
    try {
      const { emails } = req.body ?? {};
      if (!Array.isArray(emails)) {
        res.status(400).json({ error: 'Expected an array of emails to analyze.' });
        return;
      }

      const sanitized = emails.slice(0, 20).map((e) => ({
        id: String(e?.id ?? ''),
        from: String(e?.from ?? ''),
        subject: String(e?.subject ?? ''),
        snippet: String(e?.snippet ?? '').slice(0, 400),
        dateIso: String(e?.dateIso ?? ''),
      }));

      const results = await detectImportantEmails(sanitized);
      res.json({ results });
    } catch (err) {
      handleRouteError(res, err, 'Gemini could not analyze email importance.');
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`MailMate AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MailMate AI server:', err);
  process.exit(1);
});
