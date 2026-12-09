import { createHash } from 'node:crypto';

import { simpleParser, type AddressObject, type HeaderValue } from 'mailparser';

import type { RecipientHeaders } from './plus-code';

export const MAX_RAW_EMAIL_BYTES = 5 * 1024 * 1024;
const MAX_SNIPPET_CHARS = 500;

export interface ParsedRawEmail {
  tooLarge: boolean;
  messageId: string;
  fromAddress: string | null;
  subject: string | null;
  receivedAt: Date;
  recipients: RecipientHeaders;
  text: string;
  rawBody: string | null;
  snippet: string;
}

function readHeaderString(value: HeaderValue | undefined): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const first = value[0];
    return typeof first === 'string' ? first : null;
  }
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text;
    if ('value' in value && typeof value.value === 'string') return value.value;
  }
  return null;
}

function readAddressListText(value: AddressObject | AddressObject[] | undefined): string | null {
  if (!value) return null;
  const list = Array.isArray(value) ? value : [value];
  const texts = list
    .map((item) => item.text?.trim())
    .filter((item): item is string => Boolean(item));
  return texts.length > 0 ? texts.join(', ') : null;
}

function readFirstFromAddress(value: AddressObject | undefined): string | null {
  const address = value?.value[0]?.address?.trim();
  return address || null;
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(?:br\s*\/?|\/(?:p|div|li|tr|h[1-6]))>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[^\S\r\n]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .trim();
}

function fallbackMessageId(raw: Buffer): string {
  const digest = createHash('sha256').update(raw).digest('hex');
  return `<synthetic-${digest}@careeros.local>`;
}

/** Parse RFC 822 email bytes safely outside any transaction, enforcing the raw size cap. */
export async function parseRawEmail(raw: Buffer, fallbackDate: Date): Promise<ParsedRawEmail> {
  if (raw.byteLength > MAX_RAW_EMAIL_BYTES) {
    return {
      tooLarge: true,
      messageId: fallbackMessageId(raw),
      fromAddress: null,
      subject: null,
      receivedAt: fallbackDate,
      recipients: { xForwardedTo: null, deliveredTo: null, to: null },
      text: '',
      rawBody: null,
      snippet: '',
    };
  }

  const parsed = await simpleParser(raw);
  const rawMessageId =
    parsed.messageId?.trim() || readHeaderString(parsed.headers.get('message-id'));
  const messageId = rawMessageId && rawMessageId.length > 0 ? rawMessageId : fallbackMessageId(raw);

  const plainText = parsed.text?.trim() ?? '';
  const htmlText = typeof parsed.html === 'string' ? stripHtmlToText(parsed.html) : '';
  const text = plainText.length > 0 ? plainText : htmlText;
  const rawBody = text.length > 0 ? text : null;
  const snippet = text.replace(/\s+/g, ' ').trim().slice(0, MAX_SNIPPET_CHARS);

  return {
    tooLarge: false,
    messageId,
    fromAddress: readFirstFromAddress(parsed.from),
    subject: parsed.subject?.trim() || null,
    receivedAt:
      parsed.date instanceof Date && !Number.isNaN(parsed.date.getTime())
        ? parsed.date
        : fallbackDate,
    recipients: {
      xForwardedTo: readHeaderString(parsed.headers.get('x-forwarded-to')),
      deliveredTo: readHeaderString(parsed.headers.get('delivered-to')),
      to: readAddressListText(parsed.to) ?? readHeaderString(parsed.headers.get('to')),
    },
    text,
    rawBody,
    snippet,
  };
}
