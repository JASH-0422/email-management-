import React, { useMemo } from 'react';
import DOMPurify from 'dompurify';

interface SafeEmailHtmlFrameProps {
  html: string;
  subject: string;
}

function isSafeUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  if (!trimmed) return false;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('mailto:')) {
    return true;
  }
  return false;
}

export const SafeEmailHtmlFrame: React.FC<SafeEmailHtmlFrameProps> = ({ html, subject }) => {
  const srcDoc = useMemo(() => {
    const clean = DOMPurify.sanitize(html, {
      FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'base', 'meta', 'link'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
      ALLOW_DATA_ATTR: false,
    });

    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'text/html');

    doc.querySelectorAll('a').forEach((anchor) => {
      const href = anchor.getAttribute('href') || '';
      if (!isSafeUrl(href)) {
        anchor.removeAttribute('href');
      } else {
        anchor.setAttribute('target', '_blank');
        anchor.setAttribute('rel', 'noopener noreferrer');
      }
    });

    doc.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') || '';
      if (!isSafeUrl(src)) {
        img.removeAttribute('src');
      }
      img.setAttribute('referrerpolicy', 'no-referrer');
    });

    const sanitizedBody = doc.body.innerHTML;

    return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <base target="_blank" />
    <style>
      body {
        margin: 0;
        padding: 16px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 14px;
        line-height: 1.6;
        color: #1e293b;
        background: #ffffff;
        overflow-wrap: anywhere;
      }
      img {
        max-width: 100%;
        height: auto;
      }
      a {
        color: #1d4ed8;
      }
      pre, code {
        white-space: pre-wrap;
        word-break: break-word;
      }
      blockquote {
        margin: 12px 0;
        padding-left: 12px;
        border-left: 2px solid #cbd5e1;
        color: #475569;
      }
    </style>
  </head>
  <body>${sanitizedBody}</body>
</html>`;
  }, [html]);

  return (
    <iframe
      title={`Email content: ${subject}`}
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      srcDoc={srcDoc}
      className="w-full min-h-[420px] h-[520px] border border-slate-200 rounded-lg bg-white"
    />
  );
};
