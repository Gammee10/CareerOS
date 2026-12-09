import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MailboxAdapter } from './types';

interface FakeInboundRow {
  id: string;
  ownerId: string;
  messageId: string;
  status: string;
  attempts: number;
  applicationId: string | null;
  lastError: string | null;
  parsed: unknown;
}

const state = vi.hoisted(() => ({
  profiles: new Map<string, string>(),
  cursor: null as { mailbox: string; uidValidity: number; lastUid: number } | null,
  inbound: new Map<string, FakeInboundRow>(),
  jobRuns: [] as Array<{
    id: number;
    outcome: string | null;
    counts: unknown;
    error: string | null;
  }>,
  ingestPaused: false,
  mailboxUser: 'careeros.inbox@gmail.com',
  createFromEmailMock: vi.fn(),
  logEventMock: vi.fn(),
  logErrorMock: vi.fn(),
  failCursorOnUid: null as number | null,
}));

vi.mock('@/lib/env', () => ({
  ingestEnv: () => ({
    imapUser: state.mailboxUser,
    imapPassword: 'secret-password',
    imapHost: 'imap.gmail.com',
    imapPort: 993,
    cronSecret: 'c'.repeat(32),
    ingestPaused: state.ingestPaused,
  }),
}));

vi.mock('@/lib/log', () => ({
  logEvent: state.logEventMock,
  logError: state.logErrorMock,
}));

vi.mock('@/modules/ledger', () => ({
  createFromEmail: state.createFromEmailMock,
}));

vi.mock('@/lib/db', () => {
  function runQuery(sqlText: string, values: unknown[]): Promise<unknown[]> {
    const sql = sqlText.replace(/\s+/g, ' ').trim().toLowerCase();

    if (sql.startsWith('insert into public.job_runs')) {
      const id = state.jobRuns.length + 1;
      state.jobRuns.push({ id, outcome: null, counts: {}, error: null });
      return Promise.resolve([{ id }]);
    }

    if (sql.startsWith('update public.job_runs')) {
      const id = Number(values[values.length - 1]);
      const run = state.jobRuns.find((r) => r.id === id);
      if (run) {
        run.outcome = values[0] as string;
        run.counts = JSON.parse(values[1] as string);
        run.error = values[2] as string | null;
      }
      return Promise.resolve([]);
    }

    if (sql.includes('from public.mailbox_cursors')) {
      return Promise.resolve(state.cursor ? [{ ...state.cursor }] : []);
    }

    if (sql.includes('into public.mailbox_cursors')) {
      const uidValidity = Number(values[0]);
      const lastUid = Number(values[1]);
      if (state.failCursorOnUid !== null && lastUid === state.failCursorOnUid) {
        return Promise.reject(new Error('Simulated failure at UID ' + lastUid));
      }
      if (!state.cursor || state.cursor.uidValidity !== uidValidity) {
        state.cursor = { mailbox: 'INBOX', uidValidity, lastUid };
      } else {
        state.cursor = {
          mailbox: 'INBOX',
          uidValidity,
          lastUid: Math.max(state.cursor.lastUid, lastUid),
        };
      }
      return Promise.resolve([state.cursor]);
    }

    if (sql.includes('from public.profiles') && sql.includes('plus_code')) {
      const code = String(values[0]).toLowerCase();
      const ownerId = state.profiles.get(code);
      return Promise.resolve(ownerId ? [{ id: ownerId }] : []);
    }

    if (sql.startsWith('insert into public.inbound')) {
      const ownerId = String(values[0]);
      const messageId = String(values[1]);
      if (state.inbound.has(messageId)) {
        return Promise.resolve([]);
      }
      const id = `inb-${state.inbound.size + 1}`;
      state.inbound.set(messageId, {
        id,
        ownerId,
        messageId,
        status: 'pending',
        attempts: 0,
        applicationId: null,
        lastError: null,
        parsed: null,
      });
      return Promise.resolve([{ id }]);
    }

    if (sql.startsWith('update public.inbound') && sql.includes("status = 'processing'")) {
      const id = String(values[0]);
      const row = [...state.inbound.values()].find((r) => r.id === id);
      if (!row || row.status !== 'pending') return Promise.resolve([]);
      row.status = 'processing';
      row.attempts += 1;
      return Promise.resolve([{ id: row.id }]);
    }

    if (sql.startsWith('update public.inbound')) {
      const id = String(values[values.length - 1]);
      const row = [...state.inbound.values()].find((r) => r.id === id);
      if (row) {
        row.status = String(values[0]);
        row.applicationId = (values[1] as string | null) ?? null;
        row.parsed = values[2] ? JSON.parse(String(values[2])) : null;
        row.lastError = (values[3] as string | null) ?? null;
      }
      return Promise.resolve([{ id }]);
    }

    return Promise.resolve([]);
  }

  function makeTx() {
    return (strings: TemplateStringsArray, ...values: unknown[]) =>
      runQuery(strings.join(' ? '), values);
  }

  return {
    withSystem: async <T>(fn: (tx: unknown) => Promise<T>) => {
      const inboundSnapshot = new Map([...state.inbound.entries()].map(([k, v]) => [k, { ...v }]));
      const cursorSnapshot = state.cursor ? { ...state.cursor } : null;
      try {
        return await fn(makeTx());
      } catch (err) {
        state.inbound = inboundSnapshot;
        state.cursor = cursorSnapshot;
        throw err;
      }
    },
    withOwner: async <T>(_ownerId: string, fn: (tx: unknown) => Promise<T>) => fn(makeTx()),
  };
});

import { ingest, MAX_BATCH_SIZE } from './index';

function buildRawEmail(opts: {
  messageId: string;
  toHeader: string;
  from: string;
  subject: string;
  body: string;
}): Buffer {
  return Buffer.from(
    [
      `From: ${opts.from}`,
      'To: applicant@personal.com',
      `X-Forwarded-To: ${opts.toHeader}`,
      `Message-ID: ${opts.messageId}`,
      `Subject: ${opts.subject}`,
      'Date: Wed, 09 Dec 2026 10:00:00 +0000',
      'Content-Type: text/plain; charset="utf-8"',
      '',
      opts.body,
    ].join('\r\n'),
  );
}

describe('intake ingest()', () => {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const plusCode = 'ownerplus123';

  beforeEach(() => {
    vi.clearAllMocks();
    state.profiles.clear();
    state.profiles.set(plusCode, ownerId);
    state.cursor = null;
    state.inbound.clear();
    state.jobRuns.length = 0;
    state.ingestPaused = false;
    state.failCursorOnUid = null;

    let appSeq = 0;
    state.createFromEmailMock.mockImplementation(async () => ({
      status: 'created',
      application: { id: `app-${++appSeq}` },
    }));
  });

  it('stores raw email first, creates application for valid plus-code, and records job_runs', async () => {
    const adapter: MailboxAdapter = {
      fetchBatch: async () => ({
        uidValidity: 100,
        hasMore: false,
        messages: [
          {
            uid: 1,
            internalDate: new Date('2026-12-09T10:00:00.000Z'),
            raw: buildRawEmail({
              messageId: '<msg-1@greenhouse-mail.io>',
              toHeader: `careeros.inbox+${plusCode}@gmail.com`,
              from: 'no-reply@us.greenhouse-mail.io',
              subject: 'Thank you for applying to Northbeam',
              body: 'Thank you for applying to the Backend Engineer role at Northbeam.',
            }),
          },
        ],
      }),
    };

    const summary = await ingest({ mailbox: adapter });

    expect(summary.ok).toBe(true);
    expect(summary.outcome).toBe('ok');
    expect(summary.counts.filed).toBe(1);
    expect(state.createFromEmailMock).toHaveBeenCalledTimes(1);
    expect(state.inbound.get('<msg-1@greenhouse-mail.io>')?.status).toBe('done');
    expect(state.cursor).toEqual({ mailbox: 'INBOX', uidValidity: 100, lastUid: 1 });
    expect(state.jobRuns[0]?.outcome).toBe('ok');
  });

  it('deduplicates repeated Message-ID replays across runs (10x replay -> 1 inbound, 1 application)', async () => {
    const raw = buildRawEmail({
      messageId: '<replay-1@greenhouse-mail.io>',
      toHeader: `careeros.inbox+${plusCode}@gmail.com`,
      from: 'no-reply@us.greenhouse-mail.io',
      subject: 'Thank you for applying to Acme',
      body: 'Thank you for applying to the Platform Engineer role at Acme.',
    });

    for (let i = 1; i <= 10; i++) {
      await ingest({
        mailbox: {
          fetchBatch: async () => ({
            uidValidity: 100,
            hasMore: false,
            messages: [{ uid: i, internalDate: new Date(), raw }],
          }),
        },
      });
    }

    expect(state.inbound.size).toBe(1);
    expect(state.createFromEmailMock).toHaveBeenCalledTimes(1);
  });

  it('rejects unknown plus-code without writing inbound or guessing owner, and advances lastUid', async () => {
    const adapter: MailboxAdapter = {
      fetchBatch: async () => ({
        uidValidity: 100,
        hasMore: false,
        messages: [
          {
            uid: 5,
            internalDate: new Date(),
            raw: buildRawEmail({
              messageId: '<unknown@greenhouse-mail.io>',
              toHeader: 'careeros.inbox+wrongcode@gmail.com',
              from: 'no-reply@us.greenhouse-mail.io',
              subject: 'Thank you for applying to Acme',
              body: 'Thank you for applying to the SWE role at Acme.',
            }),
          },
        ],
      }),
    };

    const summary = await ingest({ mailbox: adapter });

    expect(summary.counts.unknownRecipient).toBe(1);
    expect(state.inbound.size).toBe(0);
    expect(state.createFromEmailMock).not.toHaveBeenCalled();
    expect(state.cursor?.lastUid).toBe(5);
    expect(state.logEventMock).toHaveBeenCalledWith('ingest_unknown_recipient', { uid: 5 });
  });

  it('routes low-confidence or unrecognized emails to needs_review with no application created', async () => {
    const adapter: MailboxAdapter = {
      fetchBatch: async () => ({
        uidValidity: 100,
        hasMore: false,
        messages: [
          {
            uid: 7,
            internalDate: new Date(),
            raw: buildRawEmail({
              messageId: '<unclear@unknown.example>',
              toHeader: `careeros.inbox+${plusCode}@gmail.com`,
              from: 'recruiter@unknown.example',
              subject: 'Hello!',
              body: 'Just reaching out about opportunities.',
            }),
          },
        ],
      }),
    };

    const summary = await ingest({ mailbox: adapter });

    expect(summary.counts.reviewed).toBe(1);
    expect(state.createFromEmailMock).not.toHaveBeenCalled();
    expect(state.inbound.get('<unclear@unknown.example>')?.status).toBe('needs_review');
  });

  it('bounds each run to MAX_BATCH_SIZE (10) messages', async () => {
    let seenLimit = 0;
    const adapter: MailboxAdapter = {
      fetchBatch: async (_cursor, limit) => {
        seenLimit = limit;
        return { uidValidity: 100, hasMore: true, messages: [] };
      },
    };

    await ingest({ mailbox: adapter });
    expect(seenLimit).toBe(MAX_BATCH_SIZE);
    expect(MAX_BATCH_SIZE).toBe(10);
  });

  it('commits per message so a failure at #3 leaves #1-#2 at last_uid=2 and resumes at #3 with 0 duplicates', async () => {
    const queue = Array.from({ length: 5 }, (_, idx) => ({
      uid: idx + 1,
      internalDate: new Date('2026-12-09T10:00:00.000Z'),
      raw: buildRawEmail({
        messageId: `<burst-${idx + 1}@greenhouse-mail.io>`,
        toHeader: `careeros.inbox+${plusCode}@gmail.com`,
        from: 'no-reply@us.greenhouse-mail.io',
        subject: `Thank you for applying to Company ${idx + 1}`,
        body: `Thank you for applying to the Engineer ${idx + 1} role at Company ${idx + 1}.`,
      }),
    }));

    const adapter: MailboxAdapter = {
      fetchBatch: async (cursor, limit) => ({
        uidValidity: 100,
        hasMore: false,
        messages: queue.filter((m) => m.uid > cursor.lastUid).slice(0, limit),
      }),
    };

    state.failCursorOnUid = 3;
    const run1 = await ingest({ mailbox: adapter });

    expect(run1.outcome).toBe('partial');
    expect(state.cursor?.lastUid).toBe(2);
    expect(state.createFromEmailMock).toHaveBeenCalledTimes(2);

    state.failCursorOnUid = null;
    const run2 = await ingest({ mailbox: adapter });

    expect(run2.outcome).toBe('ok');
    expect(state.cursor?.lastUid).toBe(5);
    expect(state.createFromEmailMock).toHaveBeenCalledTimes(5);
    expect(state.inbound.size).toBe(5);
  });

  it('resets last_uid when IMAP UIDVALIDITY changes', async () => {
    state.cursor = { mailbox: 'INBOX', uidValidity: 100, lastUid: 500 };

    const adapter: MailboxAdapter = {
      fetchBatch: async (cursor) => {
        const currentValidity = 200;
        const effectiveLastUid = cursor.uidValidity === currentValidity ? cursor.lastUid : 0;
        expect(effectiveLastUid).toBe(0);
        return {
          uidValidity: currentValidity,
          hasMore: false,
          messages: [
            {
              uid: 1,
              internalDate: new Date(),
              raw: buildRawEmail({
                messageId: '<new-val-1@greenhouse-mail.io>',
                toHeader: `careeros.inbox+${plusCode}@gmail.com`,
                from: 'no-reply@us.greenhouse-mail.io',
                subject: 'Thank you for applying to ResetCorp',
                body: 'Thank you for applying to the SWE role at ResetCorp.',
              }),
            },
          ],
        };
      },
    };

    await ingest({ mailbox: adapter });
    expect(state.cursor).toEqual({ mailbox: 'INBOX', uidValidity: 200, lastUid: 1 });
  });

  it('short-circuits without reading mailbox when INGEST_PAUSED is true', async () => {
    state.ingestPaused = true;
    const fetchSpy = vi.fn();

    const summary = await ingest({ mailbox: { fetchBatch: fetchSpy } });

    expect(summary.paused).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('routes a second distinct email with duplicate company+role to needs_review before V8', async () => {
    state.createFromEmailMock.mockResolvedValueOnce({ status: 'duplicate' });

    const adapter: MailboxAdapter = {
      fetchBatch: async () => ({
        uidValidity: 100,
        hasMore: false,
        messages: [
          {
            uid: 9,
            internalDate: new Date(),
            raw: buildRawEmail({
              messageId: '<dup-role@greenhouse-mail.io>',
              toHeader: `careeros.inbox+${plusCode}@gmail.com`,
              from: 'no-reply@us.greenhouse-mail.io',
              subject: 'Thank you for applying to Northbeam',
              body: 'Thank you for applying to the Backend Engineer role at Northbeam.',
            }),
          },
        ],
      }),
    };

    const summary = await ingest({ mailbox: adapter });

    expect(summary.counts.reviewed).toBe(1);
    expect(state.inbound.get('<dup-role@greenhouse-mail.io>')?.status).toBe('needs_review');
    expect(state.inbound.get('<dup-role@greenhouse-mail.io>')?.lastError).toBe(
      'duplicate_application',
    );
  });
});
