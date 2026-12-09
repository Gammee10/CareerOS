import { describe, expect, it } from 'vitest';

import { MAX_RAW_EMAIL_BYTES, parseRawEmail } from './mime';

describe('parseRawEmail', () => {
  it('extracts headers, forwarding addresses, text body, and capped snippet from raw RFC 822 mail', async () => {
    const raw = Buffer.from(
      [
        'From: Greenhouse <no-reply@us.greenhouse-mail.io>',
        'To: applicant@personal.com',
        'X-Forwarded-To: careeros.inbox+owner123@gmail.com',
        'Message-ID: <msg-001@greenhouse-mail.io>',
        'Subject: Thank you for applying to Northbeam',
        'Date: Wed, 09 Dec 2026 10:00:00 +0000',
        'Content-Type: text/plain; charset="utf-8"',
        '',
        'Hi there,',
        '',
        'Thank you for applying to the Backend Engineer role at Northbeam.',
      ].join('\r\n'),
    );

    const parsed = await parseRawEmail(raw, new Date('2026-12-09T10:00:05.000Z'));

    expect(parsed.tooLarge).toBe(false);
    expect(parsed.messageId).toBe('<msg-001@greenhouse-mail.io>');
    expect(parsed.fromAddress).toBe('no-reply@us.greenhouse-mail.io');
    expect(parsed.subject).toBe('Thank you for applying to Northbeam');
    expect(parsed.recipients.xForwardedTo).toContain('careeros.inbox+owner123@gmail.com');
    expect(parsed.text).toContain('Backend Engineer');
    expect(parsed.snippet.length).toBeLessThanOrEqual(500);
    expect(parsed.receivedAt).toEqual(new Date('2026-12-09T10:00:00.000Z'));
  });

  it('strips HTML safely to plain text when only an HTML part exists', async () => {
    const raw = Buffer.from(
      [
        'From: Lever <no-reply@hire.lever.co>',
        'To: careeros.inbox+owner123@gmail.com',
        'Message-ID: <msg-html@hire.lever.co>',
        'Subject: Thank you for applying to Acme',
        'Content-Type: text/html; charset="utf-8"',
        '',
        '<html><body><script>alert(1)</script><p>Your application was sent to Acme</p><p>Staff Engineer</p></body></html>',
      ].join('\r\n'),
    );

    const parsed = await parseRawEmail(raw, new Date('2026-12-09T11:00:00.000Z'));

    expect(parsed.text).toMatch(/Your application was sent to Acme[\r\n]+Staff Engineer/);
    expect(parsed.text).not.toContain('alert(1)');
    expect(parsed.text).not.toContain('<script>');
  });

  it('marks oversized raw messages without executing MIME parsing', async () => {
    const huge = Buffer.alloc(MAX_RAW_EMAIL_BYTES + 1, 'a');
    const parsed = await parseRawEmail(huge, new Date('2026-12-09T11:00:00.000Z'));

    expect(parsed.tooLarge).toBe(true);
    expect(parsed.rawBody).toBeNull();
  });
});
