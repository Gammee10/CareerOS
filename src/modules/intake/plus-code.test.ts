import { describe, expect, it } from 'vitest';

import { extractPlusCode, formatForwardingAddress } from './plus-code';

describe('extractPlusCode', () => {
  const mailbox = 'careeros.inbox@gmail.com';

  it('prefers X-Forwarded-To for auto-forwarded Gmail messages and normalizes case', () => {
    const code = extractPlusCode(
      {
        xForwardedTo: 'CareerOS <careeros.inbox+AbCd1234@gmail.com>',
        deliveredTo: 'careeros.inbox@gmail.com',
        to: 'applicant@personal.com',
      },
      mailbox,
    );

    expect(code).toBe('abcd1234');
  });

  it('falls back to Delivered-To and To for manually forwarded messages', () => {
    expect(
      extractPlusCode(
        {
          xForwardedTo: null,
          deliveredTo: 'careeros.inbox+manual99@gmail.com',
          to: 'other@example.com',
        },
        mailbox,
      ),
    ).toBe('manual99');

    expect(
      extractPlusCode(
        {
          xForwardedTo: null,
          deliveredTo: null,
          to: '"CareerOS" <careeros.inbox+fwd42@gmail.com>',
        },
        mailbox,
      ),
    ).toBe('fwd42');
  });

  it('ignores unrelated recipients and returns null when no valid plus-code matches the mailbox', () => {
    expect(
      extractPlusCode(
        {
          xForwardedTo: 'attacker+abcd1234@evil.com',
          deliveredTo: 'careeros.inbox@gmail.com',
          to: 'nobody@example.com',
        },
        mailbox,
      ),
    ).toBeNull();

    expect(
      extractPlusCode(
        {
          xForwardedTo: 'careeros.inbox+@gmail.com',
          deliveredTo: null,
          to: null,
        },
        mailbox,
      ),
    ).toBeNull();
  });

  it('formats a full forwarding address from mailbox user and plus_code', () => {
    expect(formatForwardingAddress(mailbox, 'code123')).toBe('careeros.inbox+code123@gmail.com');
    expect(formatForwardingAddress(null, 'code123')).toBeNull();
    expect(formatForwardingAddress(mailbox, null)).toBeNull();
  });
});
