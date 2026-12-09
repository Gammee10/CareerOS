import { randomBytes, randomUUID } from 'node:crypto';
import net from 'node:net';
import postgres from 'postgres';

async function main(): Promise<void> {
  const rawArg = process.argv.slice(2).find((arg) => arg !== '--');
  const email = rawArg?.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('Usage: pnpm db:seed -- <email>');
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to seed a user.');
  }

  net.setDefaultAutoSelectFamilyAttemptTimeout(5000);
  const sql = postgres(databaseUrl, {
    ssl: 'require',
    max: 1,
    connect_timeout: 20,
  });

  try {
    const existing = await sql<{ id: string }[]>`
      select id from public."user" where lower(email) = ${email} limit 1
    `;

    const userId = existing[0]?.id ?? randomUUID();
    const now = new Date();
    const name = email.split('@')[0] ?? 'Owner';

    if (!existing[0]) {
      await sql`
        insert into public."user" (id, name, email, email_verified, created_at, updated_at)
        values (${userId}::uuid, ${name}, ${email}, true, ${now}, ${now})
      `;
    }

    const plusCode = randomBytes(16).toString('hex');

    await sql`
      insert into public.profiles (id, timezone, plus_code)
      values (${userId}::uuid, 'Africa/Nairobi', ${plusCode})
      on conflict (id) do nothing
    `;

    const profileRows = await sql<{ plusCode: string }[]>`
      select plus_code as "plusCode" from public.profiles where id = ${userId}::uuid limit 1
    `;
    const activeCode = profileRows[0]?.plusCode ?? plusCode;
    const imapUser = process.env.MAIL_IMAP_USER;
    const atIndex = imapUser?.indexOf('@') ?? -1;
    const forwardingAddress =
      imapUser && atIndex > 0
        ? `${imapUser.slice(0, atIndex)}+${activeCode}${imapUser.slice(atIndex)}`
        : null;

    console.log(
      forwardingAddress
        ? `Seeded user ${userId} with profile (forwarding: ${forwardingAddress}).`
        : `Seeded user ${userId} with profile (plus_code: ${activeCode}).`,
    );
  } finally {
    await sql.end();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Seed failed.');
  process.exit(1);
});
