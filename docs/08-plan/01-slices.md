# Step 1 — Slice the work vertically

**Status:** 🟡 draft, awaiting review
**Date:** 2026-10-30

## What counts as a slice here

A slice is a **thin cut through every layer** that ends in something you can look at: a page, a form,
an email. Not "the database layer", not "the parser module".

Two consequences:

- **Tables arrive with the slice that needs them.** No schema-first phase. The first slice creates
  `profiles`; the second `applications` and `events`; the ingest slice `inbound`; and so on.
- **Enabling work rides along.** Drizzle's migration runner arrives with V1, the IMAP client with V3,
  the scheduler with V4. None of them gets a slice of its own, because none of them is visible.

## The nine slices

| #      | What you can do afterwards                                                           | New tables               | Spec story            | Size    |
| ------ | ------------------------------------------------------------------------------------ | ------------------------ | --------------------- | ------- |
| **V1** | Sign in, see your due list — empty but real                                          | `profiles`               | — (auth)              | 2 d     |
| **V2** | Add an application by hand and see it listed                                         | `applications`, `events` | S6                    | 1–2 d   |
| **V3** | Forward an application email; it becomes an application                              | `inbound`                | S1                    | 3–4 d   |
| **V4** | The same happens by itself, every 5 minutes                                          | —                        | S1 (operational half) | 0.5–1 d |
| **V5** | Emails the parser cannot read wait in Review; confirm or discard                     | —                        | S2                    | 1–2 d   |
| **V6** | See what is due in the next 7 days                                                   | `due_items`              | S4                    | 1–2 d   |
| **V7** | Complete or snooze an item in one action                                             | —                        | S5                    | 1 d     |
| **V8** | A second email about the same role updates the application instead of duplicating it | —                        | S3                    | 1–2 d   |
| **V9** | A Monday email lists what is due                                                     | `digests`                | S7                    | 1–2 d   |

**Nine slices, roughly twelve to eighteen days of focused work** — which, part-time, is weeks of
calendar time. That is the honest number, and step 6 is where we record whether it was right.

### Why these cuts, and not others

- **V1 exists because of `owner_id`.** Every later slice writes user-owned rows, and RLS is only real
  once there is a session. It is also the smallest possible end-to-end path: page → server → database
  → page, with a real user.
- **V2 before V3.** The ingest slice needs something to create. Manual add builds the ledger, the
  event write, and the list screen — all of which V3 then reuses. It is also the first _mutation_,
  which is where the event invariant gets tested.
- **V3 before V6.** An application without a due date is still useful; a due list without applications
  is not. The order is forced by dependency, not preference.
- **V5 (Review) immediately after V3** because the parser will be narrow on purpose. Without Review,
  every unrecognised email silently disappears — the worst possible behaviour for a tool whose whole
  promise is "nothing slips".
- **V8 late, deliberately.** Updating instead of duplicating is a refinement of V3. Shipping it late
  means a few duplicate applications are possible in the meantime — acceptable for one user, and
  visible.
- **V9 last** because the digest is a _summary_ of things that must already exist and be correct.

## What is deliberately not a slice

| Not a slice                        | Rides along with                           |
| ---------------------------------- | ------------------------------------------ |
| Drizzle, migrations, RLS policies  | V1                                         |
| Tailwind / any styling system      | V1 (a readable page is enough)             |
| The parser's rules                 | V3, one template only                      |
| Queue retries, leases, dead-letter | V4 (see the challenge below)               |
| Kill switches                      | V4                                         |
| Freshness banner / `job_runs`      | V4                                         |
| Retention purge (7/30-day ladder)  | V5 or later — nothing to purge before then |
| Backup export                      | after V2, when there is data worth losing  |

## Challenge to the note — two places it does not survive contact

### 1. "Riskiest slice second" is impossible as written

The riskiest work is ingestion (V3). It **cannot** come second: it needs a signed-in owner (V1) and a
ledger to write into (V2). So the honest rule is:

> **Riskiest slice first among those that are reachable.**

The consequence for step 2 is that the risk order starts at V1, and the real risk test arrives at V3 —
week three or four, not week one. That is a genuine cost of the dependency, and I would rather name it
than pretend the note can be followed literally.

### 2. The tracer bullet is too big for a two-day ticket

V3 as designed is 3–4 days: endpoint, queue row, IMAP read, plus-code routing, narrow parser, dedupe.
The note says split anything over two days. Splitting it _by layer_ would produce a non-vertical
intermediate — exactly what the note forbids.

The split that works is **by reliability, not by layer**:

|              | Contains                                                                                                                  | Leaves out                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| **V3** (2 d) | Endpoint stores the raw email, parses one known template, creates the application, marks the row done. Triggered by hand. | Retries, lease, dead-letter, scheduler |
| **V4** (1 d) | The scheduler calls it every 5 minutes; failed rows are retried; a heartbeat makes staleness visible                      | —                                      |

**The trade-off, stated:** between V3 and V4, a parse failure leaves a row stuck in `processing` with
no retry. The email is not lost — it is still in Gmail — but the app will not pick it up until V4 ships.
For a single-user product two days behind a known limitation, that is acceptable; for a product with
users it would not be, and the order would change.

## Open for step 2

Ordering by risk and value, given the dependency constraint above.
