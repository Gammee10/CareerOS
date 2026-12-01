# ADR 0010 — Neon Postgres and self-hosted Better Auth

**Status:** Accepted — 2026-11-28
**Related:** [ADR 0003](0003-stack-typescript-nextjs.md) (TypeScript + Next.js stack), [ADR 0007](0007-ownership-and-events.md) (ownership), [Step 3](../05-step-3-build-buy-borrow.md), [Step 4](../05-step-4-stack.md), [D4.3](../06-design/d4-3-invariants.md)
**Supersedes:** The Supabase Postgres, Supabase Auth, and Supabase Storage choices in Step 3, Step 4, and ADR 0003.

## Context

Stages 5 and 6 originally chose Supabase (free tier) for Postgres, magic-link Auth (`auth.users` / `@supabase/ssr`), and nightly JSON backup storage. Before building Slice V1 (auth + `profiles`), two constraints of Supabase's free tier and our runtime model motivated re-evaluating the database and auth provider:

1. **Free-tier project limit:** Supabase Free limits an account to two active projects, which crowds out disposable test/experiment projects alongside production.
2. **7-day inactivity pause:** Supabase Free pauses a project after seven days with no database activity, requiring manual recovery in the dashboard (RB4).
3. **Database coupling:** Our database client ([`src/lib/db.ts`](../../src/lib/db.ts)) already speaks standard Postgres via `postgres.js` + `DATABASE_URL`; only Auth and Storage were Supabase-specific.

## Decision

1. **Database: Neon Serverless Postgres (`eu-west-1` / AWS Ireland)** accessed via Neon's pooled `DATABASE_URL` with Drizzle ORM and `postgres.js`.
2. **Authentication: Self-hosted Better Auth (`better-auth`)** running inside the Next.js App Router, backed by Neon Postgres through Better Auth's Drizzle adapter (`better-auth/adapters/drizzle`), with magic links sent via `nodemailer` + Gmail SMTP.
3. **Row-level security (Invariant #2):** User-facing queries run inside a transaction under a non-superuser Postgres role with `SET LOCAL app.owner_id = '<userId>'`, enforced by Postgres RLS policies (`owner_id = current_setting('app.owner_id', true)::uuid`). Scheduled ingest and migrations use the privileged owner connection and filter explicitly by `owner_id`.
4. **Backups (D4.7 / R4):** Rely on Neon's built-in point-in-time history/branching on the free tier plus an on-demand JSON export endpoint/script, rather than Supabase Storage.

## Why Neon over Supabase

- **Many projects and branches on the free tier:** Neon allows multiple projects (and instant copy-on-write database branches) on the free tier without squeezing a personal/portfolio account into a two-project cap.
- **No 7-day inactivity pause:** Neon scales compute to zero when idle and wakes automatically on the next query — the database never pauses for 7 days of inactivity and never needs manual dashboard unpausing.
- **Same region as Vercel `dub1`:** Neon's AWS `eu-west-1` (Ireland) region sits beside Vercel `dub1`, preserving the low query latency established in Stage 5.
- **Standard Postgres tooling:** `postgres.js` and `drizzle-kit` work directly against `DATABASE_URL` with zero vendor SDK lock-in.

## Why self-hosted Better Auth over Neon Auth and Auth.js

- **No hosted auth proxy or vendor lock-in:** Auth tables (`user`, `session`, `account`, `verification`) live in our own Neon Postgres schema and migrate with Drizzle. Moving Postgres hosts later requires only changing `DATABASE_URL`.
- **Magic links work with Gmail SMTP out of the box:** Better Auth's `magicLink` plugin calls our own `sendMagicLink` function using `nodemailer` and the project's Gmail SMTP credentials — no custom domain required, no extra email SaaS, and fully mockable in unit tests.
- **Active maintenance and TypeScript DX:** Better Auth is actively maintained and Drizzle-native.

### Rejected auth alternatives

- **Neon Auth (`@neon/auth`, Managed Better Auth):** Writes to a `neon_auth` schema and supports database branching, but couples runtime auth to Neon's hosted auth proxy (`NEON_AUTH_BASE_URL`), rate-limits shared dev SMTP (still requiring custom SMTP or a webhook for production magic links), and scopes its `auth.uid()` RLS helpers around Neon's Data API/JWT flow rather than direct `postgres.js` queries.
- **Auth.js (NextAuth v5):** Effectively in maintenance mode (the Better Auth team assumed maintenance in Sept 2025), with heavier adapter boilerplate and weaker TypeScript DX for new projects.

## Consequences

- **Simpler operations:** No Supabase keys (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`), no `@supabase/ssr` / `@supabase/supabase-js`, and no 7-day pause failure mode.
- **Auth lives in our schema:** Better Auth adds `user`, `session`, `account`, and `verification` tables to Drizzle migrations; `profiles.id` references `user.id` with `ON DELETE CASCADE` (with UUID IDs enabled in Better Auth so all existing `uuid` foreign keys in D4.1 remain unchanged).
- **RLS discipline moves to our `db` helper:** Because there is no Supabase `auth.uid()` JWT layer, user-facing routes must go through the transaction helper that sets `app.owner_id` on a non-`BYPASSRLS` role; F7 in D8 verifies cross-user isolation directly against Postgres.
- **Dependency addition:** Adds `better-auth` (plus `nodemailer` / `@types/nodemailer`, already scheduled for V9) when Slice V1 begins.

## Revisit when

- Free-tier limits on Neon (storage, compute hours, or project count) or Better Auth maintenance change materially.
- Multi-user growth or a custom domain makes transactional email (e.g. Resend) and dedicated object storage (e.g. R2/S3) worthwhile — both swap behind existing module/adapter boundaries.

## Implementation note — Slice V1 (2026-12-02)

- **Role switching inside `withOwner()`:** Rather than managing a separate login password/connection string in Vercel, migration `drizzle/0001_rls_policies.sql` creates a `NOLOGIN NOBYPASSRLS` role `careeros_app` granted to `current_user`. `withOwner()` (`src/lib/db.ts`) executes `SET LOCAL ROLE careeros_app`, `SET LOCAL statement_timeout = '5s'`, and `set_config('app.owner_id', ownerId, true)` inside the transaction.
- **No open sign-up:** Better Auth's `magicLink` plugin runs with `disableSignUp: true`, and `sendMagicLink` (`src/lib/auth.ts`) silently no-ops for unregistered addresses while `/` still shows `"Check your email"` — preventing both account enumeration and unsolicited SMTP sends. Allowed users are seeded via `pnpm db:seed -- <email>` (`scripts/seed-user.ts`).
