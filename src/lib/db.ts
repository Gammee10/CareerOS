/**
 * One Postgres client for the whole server process.
 *
 * Created lazily: `next build` imports this module, and it must not need a connection string at
 * build time. The first request that actually uses the database creates the client.
 */

import net from 'node:net';

import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { z } from 'zod';

import * as schema from '@/db/schema';

import { databaseUrl } from './env';
import { AppError } from './errors';

export type Sql = ReturnType<typeof postgres>;
export type Db = PostgresJsDatabase<typeof schema>;

const ownerIdSchema = z.string().uuid('withOwner requires a valid owner UUID');

let client: Sql | undefined;
let dbInstance: Db | undefined;

export function getSql(): Sql {
  if (!client) {
    // Node 22's default 250 ms Happy Eyeballs attempt timeout can trip ETIMEDOUT on high-RTT paths.
    net.setDefaultAutoSelectFamilyAttemptTimeout(5000);
    client = postgres(databaseUrl(), {
      ssl: 'require',
      // Serverless: one short-lived connection per instance is plenty. A pool of ten would exhaust
      // the pooler's limits and buy nothing at this traffic.
      max: 1,
      idle_timeout: 20,
      connect_timeout: 20,
    });
  }
  return client;
}

export function getDb(): Db {
  if (!dbInstance) {
    dbInstance = drizzle(getSql(), { schema });
  }
  return dbInstance;
}

/**
 * Run a user-facing unit of work under the non-BYPASSRLS `careeros_app` role with
 * `app.owner_id` bound to the current transaction (ADR 0010, D4.3).
 */
export async function withOwner<T>(ownerId: string, fn: (tx: Sql) => Promise<T>): Promise<T> {
  const parsed = ownerIdSchema.safeParse(ownerId);
  if (!parsed.success) {
    throw new AppError('invalid_input', 'Invalid owner id.');
  }

  const sql = getSql();
  const result = await sql.begin(async (rawTx) => {
    const tx = rawTx as unknown as Sql;
    await tx`set local statement_timeout = '5s'`;
    await tx`set local role careeros_app`;
    await tx`select set_config('app.owner_id', ${parsed.data}, true)`;
    return fn(tx);
  });

  return result as T;
}

/**
 * Run a system-level scheduled transaction (e.g. `mailbox_cursors`, `job_runs`, plus-code lookup)
 * bounded by the same 5 s statement timeout (D6, ADR 0010).
 */
export async function withSystem<T>(fn: (tx: Sql) => Promise<T>): Promise<T> {
  const sql = getSql();
  const result = await sql.begin(async (rawTx) => {
    const tx = rawTx as unknown as Sql;
    await tx`set local statement_timeout = '5s'`;
    return fn(tx);
  });

  return result as T;
}
