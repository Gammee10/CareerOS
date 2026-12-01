/**
 * The shape the health endpoint returns, built by a pure function so it can be tested without a
 * database. The route stays a thin wire: query, map, respond.
 */

export interface HealthRow {
  /** The database's own clock (`Date` or Postgres `timestamptz` string). */
  now: Date | string;
  /** The database name, as Postgres reports it. */
  database: string;
}

export interface HealthPayload {
  ok: true;
  /** Proof the value came from the database, not from the web server. */
  database: string;
  databaseTime: string;
  checkedAt: string;
  /**
   * The commit this deployment was built from, when the platform tells us (Vercel sets
   * VERCEL_GIT_COMMIT_SHA). Null locally and in tests. This is how you answer "what is actually
   * running?" without opening a dashboard.
   */
  commit: string | null;
}

export function buildHealthPayload(
  row: HealthRow,
  checkedAt: Date,
  commit: string | null = null,
): HealthPayload {
  const now = row.now instanceof Date ? row.now : new Date(row.now);
  if (Number.isNaN(now.getTime())) {
    throw new TypeError('health: database returned an invalid timestamp');
  }
  if (typeof row.database !== 'string' || row.database.length === 0) {
    throw new TypeError('health: database name is missing');
  }

  return {
    ok: true,
    database: row.database,
    databaseTime: now.toISOString(),
    checkedAt: checkedAt.toISOString(),
    commit,
  };
}
