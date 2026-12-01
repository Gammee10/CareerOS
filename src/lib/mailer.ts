import nodemailer from 'nodemailer';

import { smtpEnv } from './env';
import { dependencyUnavailable } from './errors';
import { logError } from './log';

export interface MailMessage {
  from?: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface MailTransport {
  sendMail(message: MailMessage): Promise<unknown>;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeSmtpCause(cause: unknown): Error {
  const raw = cause instanceof Error ? cause.message : 'SMTP error';
  const cleaned = raw
    .replace(/https?:\/\/\S+/gi, '[redacted-url]')
    .replace(/[^\s@]+@[^\s@]+/g, '[redacted-email]');
  return new Error(cleaned);
}

/** Build the CareerOS magic-link email payload without touching any external service. */
export function buildMagicLinkMessage(
  to: string,
  url: string,
): Omit<MailMessage, 'from'> & { to: string } {
  const safeUrl = escapeHtml(url);
  return {
    to,
    subject: 'Your CareerOS sign-in link',
    text: `Sign in to CareerOS by opening this link:\n\n${url}\n\nIf you did not request this link, you can ignore this email.`,
    html: `<p>Sign in to <strong>CareerOS</strong> by opening this link:</p><p><a href="${safeUrl}">Sign in to CareerOS</a></p><p>If you did not request this link, you can ignore this email.</p>`,
  };
}

function createGmailTransport(user: string, pass: string): MailTransport {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

/**
 * Send a magic-link email over Gmail SMTP.
 * Never logs the recipient email address or the magic-link URL (AGENTS.md Rule 3).
 */
export async function sendMagicLinkEmail(
  input: { email: string; url: string; fromAddress?: string },
  transportOverride?: MailTransport,
): Promise<void> {
  let from = input.fromAddress;
  let transport = transportOverride;
  if (!from || !transport) {
    const smtp = smtpEnv();
    from ??= smtp.user;
    transport ??= createGmailTransport(smtp.user, smtp.password);
  }

  const message: MailMessage = {
    ...buildMagicLinkMessage(input.email, input.url),
    ...(from ? { from } : {}),
  };

  try {
    await transport.sendMail(message);
  } catch (cause) {
    const error = dependencyUnavailable('Email delivery');
    logError('magic_link_send_failed', sanitizeSmtpCause(cause), { code: error.code });
    throw error;
  }
}
