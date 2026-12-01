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
});
