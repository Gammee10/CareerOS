import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { magicLink } from 'better-auth/plugins';

import * as schema from '@/db/schema';

import { getDb, getSql } from './db';
import { authEnv } from './env';
import { sendMagicLinkEmail } from './mailer';

function createAuth() {
  const { secret, url } = authEnv();

  return betterAuth({
    secret,
    baseURL: url,
    database: drizzleAdapter(getDb(), {
      provider: 'pg',
      schema,
    }),
    advanced: {
      database: {
        generateId: 'uuid',
      },
    },
    plugins: [
      magicLink({
        disableSignUp: true,
        async sendMagicLink({ email, url: magicUrl }) {
          const normalized = email.trim().toLowerCase();
          const sql = getSql();
          const existing = await sql<{ id: string }[]>`
            select id from public."user" where lower(email) = ${normalized} limit 1
          `;
          // Return silently for unknown emails so sign-in never leaks account existence or spams strangers.
          if (!existing[0]) {
            return;
          }
          await sendMagicLinkEmail({ email: normalized, url: magicUrl });
        },
      }),
      nextCookies(),
    ],
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;

let authInstance: AuthInstance | undefined;

/** Lazily create the Better Auth instance so `next build` requires no runtime secrets. */
export function getAuth(): AuthInstance {
  if (!authInstance) {
    authInstance = createAuth();
  }
  return authInstance;
}
