import { randomUUID } from 'node:crypto';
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

    await sql`
      insert into public.profiles (id, timezone)
      values (${userId}::uuid, 'Africa/Nairobi')
      on conflict (id) do nothing
    `;

    console.log(`Seeded user ${userId} with profile.`);
  } finally {
    await sql.end();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Seed failed.');
  process.exit(1);
});
