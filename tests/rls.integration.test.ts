import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getSql, withOwner } from '@/lib/db';

describe('Postgres RLS isolation (Invariant #2)', () => {
  const userA = randomUUID();
  const userB = randomUUID();

  beforeAll(async () => {
    const sql = getSql();
    const now = new Date();

    await sql`
      insert into public."user" (id, name, email, email_verified, created_at, updated_at)
      values
        (${userA}::uuid, 'Test A', ${`rls-a-${userA}@example.com`}, true, ${now}, ${now}),
        (${userB}::uuid, 'Test B', ${`rls-b-${userB}@example.com`}, true, ${now}, ${now})
    `;

    await sql`
      insert into public.profiles (id, timezone)
      values
        (${userA}::uuid, 'Africa/Nairobi'),
        (${userB}::uuid, 'Africa/Nairobi')
    `;
  });

  afterAll(async () => {
    const sql = getSql();
    await sql`delete from public."user" where id in (${userA}::uuid, ${userB}::uuid)`;
  });

  it('allows a user to read only their own profile and blocks cross-user reads and updates', async () => {
    const seenByA = await withOwner(userA, async (tx) => {
      const ownRows = await tx<{ id: string }[]>`select id from public.profiles`;
      const crossRead = await tx<{ id: string }[]>`
        select id from public.profiles where id = ${userB}::uuid
      `;
      const crossUpdate = await tx<{ id: string }[]>`
        update public.profiles set timezone = 'UTC' where id = ${userB}::uuid returning id
      `;
      return { ownRows, crossRead, crossUpdate };
    });

    expect(seenByA.ownRows).toEqual([{ id: userA }]);
    expect(seenByA.crossRead).toEqual([]);
    expect(seenByA.crossUpdate).toEqual([]);

    const seenByB = await withOwner(userB, async (tx) => {
      return tx<{ id: string; timezone: string }[]>`
        select id, timezone from public.profiles
      `;
    });

    expect(seenByB).toEqual([{ id: userB, timezone: 'Africa/Nairobi' }]);
  });

  it('rejects a non-UUID ownerId before opening a transaction', async () => {
    await expect(withOwner('not-a-uuid', async () => 'nope')).rejects.toThrow(/owner/i);
  });

  it('isolates applications and events across users under RLS', async () => {
    const appId = randomUUID();

    await withOwner(userA, async (tx) => {
      await tx`
        insert into public.applications (id, owner_id, company, role, stage, source, dedupe_key)
        values (${appId}::uuid, ${userA}::uuid, 'Acme', 'Engineer', 'applied', 'manual', 'acme|engineer')
      `;
      await tx`
        insert into public.events (owner_id, application_id, type, payload)
        values (${userA}::uuid, ${appId}::uuid, 'created', '{"source":"manual"}'::jsonb)
      `;
    });

    const seenByB = await withOwner(userB, async (tx) => {
      const apps = await tx<{ id: string }[]>`select id from public.applications`;
      const evts = await tx<{ id: string }[]>`select id from public.events`;
      const crossUpdate = await tx<{ id: string }[]>`
        update public.applications set company = 'Hijacked' where id = ${appId}::uuid returning id
      `;
      return { apps, evts, crossUpdate };
    });

    expect(seenByB.apps).toEqual([]);
    expect(seenByB.evts).toEqual([]);
    expect(seenByB.crossUpdate).toEqual([]);
  });

  it('enforces append-only events (Invariant #18) and composite ownership FK (Invariant #3)', async () => {
    const appA = randomUUID();
    const sql = getSql();

    await withOwner(userA, async (tx) => {
      await tx`
        insert into public.applications (id, owner_id, company, role, stage, source, dedupe_key)
        values (${appA}::uuid, ${userA}::uuid, 'Beta', 'Designer', 'applied', 'manual', 'beta|designer')
      `;
      await tx`
        insert into public.events (owner_id, application_id, type, payload)
        values (${userA}::uuid, ${appA}::uuid, 'created', '{}'::jsonb)
      `;
    });

    await expect(
      withOwner(userA, async (tx) => {
        await tx`update public.events set type = 'tampered' where application_id = ${appA}::uuid`;
      }),
    ).rejects.toThrow(/permission denied/i);

    await expect(
      withOwner(userA, async (tx) => {
        await tx`delete from public.events where application_id = ${appA}::uuid`;
      }),
    ).rejects.toThrow(/permission denied/i);

    // Mismatched (application_id, owner_id) must fail composite FK even from privileged owner role
    await expect(
      sql`
        insert into public.events (owner_id, application_id, type, payload)
        values (${userB}::uuid, ${appA}::uuid, 'created', '{}'::jsonb)
      `,
    ).rejects.toThrow();
  });

  it('allows duplicate manual applications while blocking duplicate email-sourced applications', async () => {
    await withOwner(userA, async (tx) => {
      await tx`
        insert into public.applications (owner_id, company, role, stage, source, dedupe_key)
        values
          (${userA}::uuid, 'Gamma', 'SWE', 'applied', 'manual', 'gamma|swe'),
          (${userA}::uuid, 'Gamma', 'SWE', 'applied', 'manual', 'gamma|swe')
      `;
    });

    await withOwner(userA, async (tx) => {
      await tx`
        insert into public.applications (owner_id, company, role, stage, source, dedupe_key)
        values (${userA}::uuid, 'Delta', 'PM', 'applied', 'email', 'delta|pm')
      `;
    });

    await expect(
      withOwner(userA, async (tx) => {
        await tx`
          insert into public.applications (owner_id, company, role, stage, source, dedupe_key)
          values (${userA}::uuid, 'Delta', 'PM', 'applied', 'email', 'delta|pm')
        `;
      }),
    ).rejects.toThrow(/unique|duplicate/i);
  });

  it('enforces inbound RLS, unique message_id (#6), status/attempts checks (#8/#13), and composite FK (#3)', async () => {
    const appA = randomUUID();
    const inboundId = randomUUID();
    const msgId = `<rls-test-${inboundId}@example.com>`;
    const sql = getSql();

    await withOwner(userA, async (tx) => {
      await tx`
        insert into public.applications (id, owner_id, company, role, stage, source, dedupe_key)
        values (${appA}::uuid, ${userA}::uuid, 'InbCo', 'SWE', 'applied', 'email', ${`inbco|${appA}`})
      `;
      await tx`
        insert into public.inbound (id, owner_id, message_id, received_at, status, application_id)
        values (${inboundId}::uuid, ${userA}::uuid, ${msgId}, now(), 'done', ${appA}::uuid)
      `;
    });

    const seenByB = await withOwner(userB, async (tx) => {
      return tx<{ id: string }[]>`select id from public.inbound`;
    });
    expect(seenByB).toEqual([]);

    await expect(
      sql`
        insert into public.inbound (owner_id, message_id, received_at, status)
        values (${userA}::uuid, ${msgId}, now(), 'pending')
      `,
    ).rejects.toThrow(/unique|duplicate/i);

    await expect(
      sql`
        insert into public.inbound (owner_id, message_id, received_at, status)
        values (${userA}::uuid, ${`<bad-status-${randomUUID()}@example.com>`}, now(), 'banana')
      `,
    ).rejects.toThrow(/check|constraint/i);

    await expect(
      sql`
        insert into public.inbound (owner_id, message_id, received_at, status, attempts)
        values (${userA}::uuid, ${`<bad-attempts-${randomUUID()}@example.com>`}, now(), 'dead', 4)
      `,
    ).rejects.toThrow(/check|constraint/i);

    await expect(
      sql`
        insert into public.inbound (owner_id, message_id, received_at, status, application_id)
        values (${userB}::uuid, ${`<bad-fk-${randomUUID()}@example.com>`}, now(), 'done', ${appA}::uuid)
      `,
    ).rejects.toThrow();
  });
});
