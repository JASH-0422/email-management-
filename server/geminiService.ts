import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  EmailAiSummary,
  ImportanceAnalysis,
  ImportanceCategory,
  SmartReplyResult,
  SmartReplyTone,
} from '../src/types/mail.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable AI features.'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number; statusCode?: number })?.status ??
        (err as { statusCode?: number })?.statusCode;
      if (status && status < 500 && status !== 429) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

export function stripHtmlForAi(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function summarizeEmail(params: {
  subject: string;
  from: string;
  date: string;
  body: string;
}): Promise<EmailAiSummary> {
  const ai = getGeminiClient();
  const truncatedBody = params.body.slice(0, 12000);

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        `Analyze and summarize the following email into 3 to 5 clear, concise bullet points.`,
        `From: ${params.from}`,
        `Date: ${params.date}`,
        `Subject: ${params.subject}`,
        `Body:\n${truncatedBody}`,
      ].join('\n\n'),
      config: {
        systemInstruction:
          'You are MailMate AI, an executive email assistant. Distill emails into 3 to 5 simple, factual bullet points in plain English. Extract any explicit action items or deadlines. Keep every point short and scannable.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summaryPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Between 3 and 5 concise summary points.',
            },
            actionItems: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Specific tasks, requests, or deadlines mentioned in the email (empty if none).',
            },
            category: {
              type: Type.STRING,
              description: 'Short label like Meeting, Deadline, Billing, Project Update, Newsletter, or Inquiry.',
            },
          },
          required: ['summaryPoints', 'actionItems', 'category'],
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  const parsed = JSON.parse(rawText) as EmailAiSummary;
  return {
    summaryPoints: Array.isArray(parsed.summaryPoints) ? parsed.summaryPoints.slice(0, 5) : [],
    actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems.slice(0, 5) : [],
    category: typeof parsed.category === 'string' && parsed.category ? parsed.category : 'General',
  };
}

export async function generateSmartReply(params: {
  subject: string;
  from: string;
  body: string;
  tone: SmartReplyTone;
  instruction?: string;
  senderName?: string;
}): Promise<SmartReplyResult> {
  const ai = getGeminiClient();
  const truncatedBody = params.body.slice(0, 10000);

  const toneGuide: Record<SmartReplyTone, string> = {
    professional: 'Polite, clear, well-structured business tone.',
    concise: 'Brief, direct, and efficient while remaining courteous (2-4 sentences).',
    warm: 'Friendly, appreciative, and approachable while remaining professional.',
  };

  const replySubject = params.subject.toLowerCase().startsWith('re:')
    ? params.subject
    : `Re: ${params.subject}`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        `Draft an email reply to the message below.`,
        `Requested Tone: ${params.tone} (${toneGuide[params.tone]})`,
        params.instruction ? `User Guidance: ${params.instruction}` : '',
        params.senderName ? `Sign off as: ${params.senderName}` : 'Use a clean sign-off.',
        `Original Sender: ${params.from}`,
        `Original Subject: ${params.subject}`,
        `Original Message:\n${truncatedBody}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
      config: {
        systemInstruction:
          'You are MailMate AI, drafting a ready-to-edit email reply on behalf of the user. Do not invent facts, commitments, or dates not supported by the original email or user guidance. Return clean plain text in the body without markdown formatting.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subject: {
              type: Type.STRING,
              description: 'The reply subject line.',
            },
            body: {
              type: Type.STRING,
              description: 'The plain-text email reply body ready for the user to review and edit.',
            },
          },
          required: ['subject', 'body'],
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  const parsed = JSON.parse(rawText) as SmartReplyResult;
  return {
    subject: parsed.subject || replySubject,
    body: parsed.body || '',
  };
}

export async function detectImportantEmails(
  emails: Array<{
    id: string;
    from: string;
    subject: string;
    snippet: string;
    dateIso: string;
  }>
): Promise<ImportanceAnalysis[]> {
  if (emails.length === 0) return [];

  const ai = getGeminiClient();
  const batch = emails.slice(0, 20);

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: JSON.stringify(batch),
      config: {
        systemInstruction: [
          'You are MailMate AI priority triage.',
          'Evaluate each email JSON item and classify whether it is important.',
          'Mark isImportant = true ONLY when the email contains:',
          '- deadline: explicit due dates, submission deadlines, expiring offers, or payment due dates',
          '- meeting: meeting invitations, scheduling requests, calendar invites, or call confirmations',
          '- task: direct action items, deliverables, approvals, or questions waiting on a response',
          '- urgent: time-sensitive security alerts, urgent escalations, travel changes, or critical updates',
          'Mark isImportant = false and category = "normal" for marketing newsletters, automated receipts without action needed, social notifications, or routine promotions.',
          'Return one entry per input email id with a concise 4-10 word reason.',
        ].join('\n'),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            results: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  isImportant: { type: Type.BOOLEAN },
                  category: {
                    type: Type.STRING,
                    description: 'One of: deadline, meeting, task, urgent, normal',
                  },
                  reason: {
                    type: Type.STRING,
                    description: 'Short 4-10 word explanation of why it matters.',
                  },
                },
                required: ['id', 'isImportant', 'category', 'reason'],
              },
            },
          },
          required: ['results'],
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  const parsed = JSON.parse(rawText) as { results?: ImportanceAnalysis[] };
  const validCategories = new Set<ImportanceCategory>([
    'deadline',
    'meeting',
    'task',
    'urgent',
    'normal',
  ]);

  return (parsed.results ?? []).map((item) => ({
    id: item.id,
    isImportant: Boolean(item.isImportant),
    category: validCategories.has(item.category) ? item.category : 'normal',
    reason: typeof item.reason === 'string' ? item.reason : '',
  }));
}
