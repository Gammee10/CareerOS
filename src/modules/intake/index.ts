import { withOwner, withSystem, type Sql } from '@/lib/db';
import { ingestEnv } from '@/lib/env';
import { logError, logEvent } from '@/lib/log';
import { createFromEmail } from '@/modules/ledger';

import { ImapFlowMailboxAdapter } from './imap';
import { parseRawEmail } from './mime';
import { CONFIDENCE_THRESHOLD, parseApplicationEmail } from './parser';
import { extractPlusCode } from './plus-code';
import type { IngestCounts, IngestSummary, MailboxAdapter } from './types';

export const MAX_BATCH_SIZE = 10;
export const DEFAULT_TIME_BUDGET_MS = 40_000;

export interface IngestOptions {
  mailbox?: MailboxAdapter;
  now?: () => Date;
  timeBudgetMs?: number;
}

async function advanceMailboxCursor(
  uidValidity: number,
  lastUid: number,
  now: Date,
): Promise<void> {
  await withSystem(async (tx) => {
    await tx`
      insert into public.mailbox_cursors (mailbox, uid_validity, last_uid, updated_at)
      values ('INBOX', ${uidValidity}, ${lastUid}, ${now})
      on conflict (mailbox) do update
      set
        uid_validity = excluded.uid_validity,
        last_uid = case
          when public.mailbox_cursors.uid_validity = excluded.uid_validity
          then greatest(public.mailbox_cursors.last_uid, excluded.last_uid)
          else excluded.last_uid
        end,
        updated_at = excluded.updated_at
    `;
  });
}

async function markInboundStatus(
  tx: Sql,
  inboundId: string,
  status: 'done' | 'needs_review',
  applicationId: string | null,
  parsed: unknown,
  lastError: string | null,
): Promise<void> {
  await tx`
    update public.inbound
    set
      status = ${status},
      application_id = ${applicationId}::uuid,
      parsed = ${JSON.stringify(parsed)}::jsonb,
      last_error = ${lastError},
      lease_until = null,
      updated_at = now()
    where id = ${inboundId}::uuid
  `;
}

async function updateInboundState(
  ownerId: string,
  inboundId: string,
  status: 'done' | 'needs_review',
  applicationId: string | null,
  parsed: unknown,
  lastError: string | null,
): Promise<void> {
  await withOwner(ownerId, (tx) =>
    markInboundStatus(tx, inboundId, status, applicationId, parsed, lastError),
  );
}

async function finishJobRun(
  jobRunId: number,
  outcome: IngestSummary['outcome'],
  counts: IngestCounts,
  error: string | null,
  finishedAt: Date,
): Promise<void> {
  await withSystem(async (tx) => {
    await tx`
      update public.job_runs
      set outcome = ${outcome}, counts = ${JSON.stringify(counts)}::jsonb, error = ${error}, finished_at = ${finishedAt}
      where id = ${jobRunId}
    `;
  });
}

/**
 * Poll Gmail over IMAP, store each raw email before parsing, and file confident matches into
 * `ledger` using per-message commits bounded to `MAX_BATCH_SIZE` and the function time budget.
 */
export async function ingest(options: IngestOptions = {}): Promise<IngestSummary> {
  const config = ingestEnv();
  const now = options.now ?? (() => new Date());
  const counts: IngestCounts = {
    fetched: 0,
    stored: 0,
    duplicateMessageId: 0,
    unknownRecipient: 0,
    filed: 0,
    reviewed: 0,
  };

  if (config.ingestPaused) {
    return { ok: true, paused: true, outcome: 'ok', counts };
  }

  const runStartMs = Date.now();
  const timeBudgetMs = options.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS;

  const jobRunId = await withSystem(async (tx) => {
    const rows = await tx<{ id: number | string }[]>`
      insert into public.job_runs (job, started_at)
      values ('ingest', ${now()})
      returning id
    `;
    return Number(rows[0]?.id ?? 0);
  });

  const mailbox =
    options.mailbox ??
    new ImapFlowMailboxAdapter({
      host: config.imapHost,
      port: config.imapPort,
      user: config.imapUser,
      password: config.imapPassword,
    });

  let outcome: IngestSummary['outcome'] = 'ok';
  let runError: string | null = null;

  try {
    const cursorRows = await withSystem(async (tx) => {
      return tx<{ uidValidity: number; lastUid: number }[]>`
        select uid_validity as "uidValidity", last_uid as "lastUid"
        from public.mailbox_cursors
        where mailbox = 'INBOX'
        limit 1
      `;
    });

    const cursor = cursorRows[0] ?? null;
    const batch = await mailbox.fetchBatch(
      {
        uidValidity: cursor ? Number(cursor.uidValidity) : null,
        lastUid: cursor ? Number(cursor.lastUid) : 0,
      },
      MAX_BATCH_SIZE,
    );

    if (cursor && Number(cursor.uidValidity) !== batch.uidValidity) {
      await advanceMailboxCursor(batch.uidValidity, 0, now());
    }

    counts.fetched = batch.messages.length;

    for (const msg of batch.messages) {
      if (Date.now() - runStartMs >= timeBudgetMs) {
        outcome = 'partial';
        break;
      }

      const email = await parseRawEmail(msg.raw, msg.internalDate);
      const plusCode = extractPlusCode(email.recipients, config.imapUser);

      const ownerId = plusCode
        ? await withSystem(async (tx) => {
            const owners = await tx<{ id: string }[]>`
              select id
              from public.profiles
              where lower(plus_code) = ${plusCode}
              limit 1
            `;
            return owners[0]?.id ?? null;
          })
        : null;

      if (!ownerId) {
        counts.unknownRecipient += 1;
        logEvent('ingest_unknown_recipient', { uid: msg.uid });
        await advanceMailboxCursor(batch.uidValidity, msg.uid, now());
        continue;
      }

      // Store raw message first and advance the UID watermark atomically per message (D4.6, D7 §7).
      const inboundId = await withSystem(async (tx) => {
        const inserted = await tx<{ id: string }[]>`
          insert into public.inbound (
            owner_id,
            message_id,
            from_address,
            subject,
            received_at,
            raw_body,
            snippet,
            status
          )
          values (
            ${ownerId}::uuid,
            ${email.messageId},
            ${email.fromAddress},
            ${email.subject},
            ${email.receivedAt},
            ${email.rawBody},
            ${email.snippet},
            'pending'
          )
          on conflict (message_id) do nothing
          returning id
        `;

        await tx`
          insert into public.mailbox_cursors (mailbox, uid_validity, last_uid, updated_at)
          values ('INBOX', ${batch.uidValidity}, ${msg.uid}, ${now()})
          on conflict (mailbox) do update
          set
            uid_validity = excluded.uid_validity,
            last_uid = case
              when public.mailbox_cursors.uid_validity = excluded.uid_validity
              then greatest(public.mailbox_cursors.last_uid, excluded.last_uid)
              else excluded.last_uid
            end,
            updated_at = excluded.updated_at
        `;

        return inserted[0]?.id ?? null;
      });

      if (!inboundId) {
        counts.duplicateMessageId += 1;
        continue;
      }

      counts.stored += 1;

      if (email.tooLarge) {
        counts.reviewed += 1;
        await updateInboundState(
          ownerId,
          inboundId,
          'needs_review',
          null,
          { template: 'unknown', confidence: 0, reason: 'message_too_large' },
          'message_too_large',
        );
        continue;
      }

      // Phase 1: Claim in scoped transaction.
      const claimed = await withOwner(ownerId, async (tx) => {
        const rows = await tx<{ id: string }[]>`
          update public.inbound
          set
            status = 'processing',
            attempts = attempts + 1,
            lease_until = now() + interval '60 seconds',
            updated_at = now()
          where id = ${inboundId}::uuid and status = 'pending'
          returning id
        `;
        return Boolean(rows[0]);
      });

      if (!claimed) continue;

      // Phase 2: Deterministic parse outside database transaction.
      const parsedApp = parseApplicationEmail({
        fromAddress: email.fromAddress,
        subject: email.subject,
        text: email.text,
      });

      const { company, role, stage } = parsedApp;
      if (parsedApp.confidence < CONFIDENCE_THRESHOLD || !company || !stage) {
        counts.reviewed += 1;
        await updateInboundState(ownerId, inboundId, 'needs_review', null, parsedApp, null);
        continue;
      }

      // Phase 3: Create application + event + mark inbound in one scoped transaction.
      const phase3Outcome = await withOwner(ownerId, async (tx) => {
        const ledgerResult = await createFromEmail(
          ownerId,
          {
            company,
            role,
            stage,
            appliedAt: email.receivedAt,
            inboundId,
          },
          tx,
        );

        const nextStatus = ledgerResult.status === 'created' ? 'done' : 'needs_review';
        const applicationId =
          ledgerResult.status === 'created' ? ledgerResult.application.id : null;
        const lastError = ledgerResult.status === 'duplicate' ? 'duplicate_application' : null;

        await markInboundStatus(tx, inboundId, nextStatus, applicationId, parsedApp, lastError);

        return nextStatus;
      });

      if (phase3Outcome === 'done') {
        counts.filed += 1;
      } else {
        counts.reviewed += 1;
      }
    }
  } catch (cause) {
    outcome = counts.stored > 0 || counts.unknownRecipient > 0 ? 'partial' : 'failed';
    runError = cause instanceof Error ? cause.message.slice(0, 200) : 'ingest_failed';
    logError('ingest_run_failed', cause, { outcome, ...counts });
    if (outcome === 'failed') {
      await finishJobRun(jobRunId, outcome, counts, runError, now()).catch(() => {});
      throw cause;
    }
  }

  await finishJobRun(jobRunId, outcome, counts, runError, now());

  return { ok: true, outcome, counts };
}
