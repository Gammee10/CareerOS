import { describe, expect, it, vi } from 'vitest';

import { AppError } from './errors';
import { buildMagicLinkMessage, sendMagicLinkEmail, type MailTransport } from './mailer';

describe('buildMagicLinkMessage', () => {
  it('includes the sign-in URL in both text and html bodies', () => {
    const url = 'https://careeros.example.com/api/auth/magic-link/verify?token=secret-token-123';
    const message = buildMagicLinkMessage('owner@example.com', url);

    expect(message.to).toBe('owner@example.com');
    expect(message.subject).toMatch(/CareerOS/i);
    expect(message.text).toContain(url);
    expect(message.html).toContain(url);
  });
});

describe('sendMagicLinkEmail', () => {
  it('sends the composed email through the provided transport', async () => {
    const sendMail = vi.fn().mockResolvedValue(undefined);
    const transport: MailTransport = { sendMail };
    const url = 'https://careeros.example.com/api/auth/magic-link/verify?token=abc';

    await sendMagicLinkEmail(
      { email: 'owner@example.com', url, fromAddress: 'bot@example.com' },
      transport,
    );

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'bot@example.com',
        to: 'owner@example.com',
        text: expect.stringContaining(url) as unknown as string,
      }),
    );
  });

  it('wraps SMTP failures in AppError(dependency_unavailable) and never logs the email or URL', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const secretUrl = 'https://careeros.example.com/api/auth/magic-link/verify?token=topsecret999';
    const transport: MailTransport = {
      sendMail: vi
        .fn()
        .mockRejectedValue(
          new Error(`535 Authentication failed for owner@example.com url=${secretUrl}`),
        ),
    };

    await expect(
      sendMagicLinkEmail(
        { email: 'owner@example.com', url: secretUrl, fromAddress: 'bot@example.com' },
        transport,
      ),
    ).rejects.toMatchObject({
      code: 'dependency_unavailable',
      status: 503,
    });

    await expect(
      sendMagicLinkEmail(
        { email: 'owner@example.com', url: secretUrl, fromAddress: 'bot@example.com' },
        transport,
      ),
    ).rejects.toBeInstanceOf(AppError);

    const logged = errorSpy.mock.calls.map((c) => String(c[0])).join('\n');
    expect(logged).toContain('magic_link_send_failed');
    expect(logged).not.toContain('owner@example.com');
    expect(logged).not.toContain('topsecret999');

    errorSpy.mockRestore();
  });
});
