export interface RecipientHeaders {
  xForwardedTo: string | null;
  deliveredTo: string | null;
  to: string | null;
}

function splitMailboxParts(address: string): { local: string; domain: string } | null {
  const cleaned = address.trim().toLowerCase();
  const atIndex = cleaned.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === cleaned.length - 1) return null;
  return {
    local: cleaned.slice(0, atIndex),
    domain: cleaned.slice(atIndex + 1),
  };
}

function extractAddressesFromHeader(raw: string): string[] {
  const matches = raw.match(/[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g);
  return matches ?? [];
}

/**
 * Resolve a lowercase `+code` targeting `mailboxAddress` from forwarding/recipient headers
 * in priority order: `X-Forwarded-To` → `Delivered-To` → `To`.
 */
export function extractPlusCode(headers: RecipientHeaders, mailboxAddress: string): string | null {
  const expected = splitMailboxParts(mailboxAddress);
  if (!expected) return null;

  const candidates = [headers.xForwardedTo, headers.deliveredTo, headers.to];
  for (const header of candidates) {
    if (!header) continue;
    for (const addr of extractAddressesFromHeader(header)) {
      const parts = splitMailboxParts(addr);
      if (!parts || parts.domain !== expected.domain) continue;
      const plusIndex = parts.local.indexOf('+');
      if (plusIndex <= 0) continue;
      const baseLocal = parts.local.slice(0, plusIndex);
      const code = parts.local.slice(plusIndex + 1).trim();
      if (baseLocal === expected.local && code.length > 0) {
        return code;
      }
    }
  }

  return null;
}

/** Build the owner's full forwarding email address from the shared IMAP user and profile code. */
export function formatForwardingAddress(
  mailboxUser: string | null,
  plusCode: string | null,
): string | null {
  if (!mailboxUser || !plusCode) return null;
  const atIndex = mailboxUser.indexOf('@');
  if (atIndex <= 0) return null;
  return `${mailboxUser.slice(0, atIndex)}+${plusCode}${mailboxUser.slice(atIndex)}`;
}
