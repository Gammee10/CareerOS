# Step 3 — Tickets

**Status:** 🟡 draft, awaiting review
**Date:** 2026-10-30

Nine tickets, one per slice. Each names the **story**, its **acceptance criteria**, what is **out of
scope**, the **invariant** it must keep, the **driver or ADR** it relies on, and how it is **tested**.

The invariant and dependency lines are not decoration: they are what stops an agent (or me at 11 p.m.)
from "simplifying" something the design spent a week deciding.

---

## V1 — Sign in and see your (empty) due list

**Story.** As the owner, I sign in with a magic link and land on my due list, so the app knows who I am
before it holds any of my data.

**Acceptance criteria**

- Given I am signed out, when I open `/`, then I see a sign-in form and no application data.
- Given I submit any email, when it is accepted, then I see "check your email" — **the same message
  whether or not an account exists**, so the form cannot be used to discover accounts.
- Given I follow a valid link, when the session is created, then I land on `/due` and see
  "Nothing due yet" — an explicit empty state, not a blank page.
- Given I am signed out, when I request `/due`, then I am redirected to sign in.
- Given I am signed in, when a row is written, then its `owner_id` is my user id and no other user can
  read it.

**Out of scope:** passwords, sign-up flow, password reset, profile editing, timezone UI (defaults to
`Africa/Nairobi`).

**Invariants:** #1 every row has an owner · #2 RLS `owner_id = current_setting('app.owner_id', true)::uuid`.
**Relies on:** [ADR 0010](../adr/0010-neon-postgres-and-better-auth.md) (Neon Postgres + Better Auth), `profiles` (D4.1), RLS (D4.3).
**Tests:** unit test for the session helper; integration test creating two users and asserting cross-read
returns 0 rows. Manual: sign in, sign out, deep-link while signed out.

---

## V2 — Add an application by hand

**Story.** As the owner, I can record an application that never sent me an email, so the list is
complete from day one.

**Acceptance criteria**

- Given I submit a company and a role, when I save, then the application appears in my list with stage
  `applied` and **no date** (dates are optional by design).
- Given I submit with a field empty, then save is disabled and nothing is written.
- Given I save, then **exactly one** `created` event exists for that application.
- Given an application with the same company and role already exists, when I save another, then I see
  a warning and **may proceed** — a genuine second application is allowed; only email-created rows are
  constrained (D4.5).
- Given my list grows past 100 rows, then it paginates rather than rendering everything.

**Out of scope:** editing, deleting, filtering, search, bulk import.
**Invariants:** #14 stage enum · #17 mutation + event in one transaction · #1 owner.
**Relies on:** ADR 0007 (events), the partial unique index (D4.5).
**Tests:** create-with-event (assert one row in each table); duplicate warning; validation rejects empty.
Manual: add three applications, refresh, confirm they persist.

---

## V3 — Forward an email, get an application ⚠️ the riskiest slice

**Story.** As the owner, I forward an application email and the application appears, so I never type
one in by hand.

**Acceptance criteria**

- Given a forwarded message arrives at the project mailbox with a valid plus-code, when ingest runs,
  then the raw message is stored **before** parsing, and an application exists with company, role and
  stage inferred.
- Given the same `Message-ID` arrives twice, then **one** inbound row and **one** application exist.
- Given a message addressed to an unknown plus-code, then nothing is written and the rejection is
  logged — it is never assigned to "the only user in the system".
- Given a message the parser cannot read confidently, then it is stored with status `needs_review`
  and no application is created.
- Given a burst of messages, then one run fetches and processes at most a bounded batch (max **10**
  messages, stopping early if approaching the function time budget), committing each message and
  advancing `mailbox_cursors.last_uid` individually, and records a `job_runs` row.
- Given a failure or timeout mid-batch (e.g., message #3 fails), then messages #1–#2 remain
  committed with the UID watermark at #2, and the next run resumes from #3 with zero duplicates.

**Out of scope:** retries and leases (V4), the Review screen (V5), stage transitions from follow-up
email (V8), attachments, HTML rendering.
**Invariants:** #6 unique `message_id` · #7 one application per email · #8 status enum.
**Relies on:** ADR 0001 (IMAP ingestion), ADR 0005 (queue table), D4.1 (`mailbox_cursors`), D4.6
(per-message commits), Spike 3's parser (rules only — the spike code is not reused).
**Tests:** parser unit tests over a small corpus per template; ingest integration against a fake
mailbox adapter; replay test (same message 10× → one application); partial-batch failure test
(fail on #3 of 5 → #1–#2 stay committed, next run finishes #3–#5 with 0 duplicates); `UIDVALIDITY`
reset test. The real IMAP path is a nightly test.

**Notes.** Two or three sender templates only. Everything else goes to `needs_review` — that is the
design working, not failing.

---

## V4 — It happens by itself

**Story.** As the owner, I do nothing and email still becomes applications, so the product works while
I am asleep.

**Acceptance criteria**

- Given the scheduler calls `/api/ingest` with the bearer token, then a `job_runs` row records start,
  finish, outcome and counts.
- Given a malformed or unauthorised call, then **401 and no mailbox is read**.
- Given `INGEST_PAUSED=true`, then the endpoint returns 200 immediately and reads nothing.
- Given a message that fails to parse, then it is retried with backoff, up to three attempts, then
  marked `dead` — never retried forever.
- Given no successful run for 30 minutes, then the app reports itself stale (health field now, banner
  in a later slice).
- Given a run is still in flight when the next trigger arrives, then the second run claims only what
  is free — no message is processed twice.
- Given a burst exceeding the per-run batch cap or time budget, then the run commits completed
  messages up to the limit and exits cleanly so the next scheduled trigger resumes from the
  persisted `mailbox_cursors.last_uid` watermark.

**Out of scope:** the `/status` page, digest scheduling, alerting.
**Invariants:** #13 attempts ≤ 3 · the lease semantics (D4.2).
**Relies on:** ADR 0002 (serverless trigger), D4.6 (bounded batch + per-message commits), D6 (`job_runs`, kill switches).
**Tests:** 401 without token; kill switch reads nothing; retry/dead-letter; lease reclaim; time-budget
cutoff leaves remaining messages for next run; freshness calculation with a clock shift.

---

## V5 — Review queue

**Story.** As the owner, I see the emails the parser could not read and decide what they are, so
nothing disappears silently.

**Acceptance criteria**

- Given an inbound row in `needs_review`, when I open `/review`, then I see sender, subject, received
  time and the parser's proposal.
- Given I edit the proposal and confirm, then an application is created or updated and the inbound row
  becomes `done`, with an event recorded.
- Given I discard, then the row becomes `ignored` and no application exists.
- Given I confirm twice, then exactly one application exists and one event is written.
- Given the raw body has already expired (7-day purge), then the page still renders the metadata
  without an error.
- Given more than 50 items, then the list is paginated oldest-first.

**Out of scope:** rules editing from the UI, bulk confirm, re-parsing.
**Invariants:** #9 `done`/`ignored` terminal · #17 event on mutation.
**Relies on:** D4.2 state machine, D5 route surface.
**Tests:** confirm creates one application + one event; discard creates none; double-confirm idempotent;
expired body renders; pagination.

---

## V6 — What is due

**Story.** As the owner, I open the app and see what I owe in the next seven days, so nothing slips.

**Acceptance criteria**

- Given applications with dates within 7 days, when I open `/due`, then they are listed by date with
  one line saying what is owed.
- Given overdue items, then they are pinned above the upcoming ones.
- Given nothing is due, then I see "Nothing due this week" — explicit, not blank.
- Given an application whose last email was an acknowledgement and which has been quiet for 10 days,
  then **one** follow-up item appears, and it is dismissible permanently.
- Given my timezone, when I look at "today", then it is my local day, not UTC's.
- Given the same day passes twice (a retried run), then no duplicate item is created.

**Out of scope:** editing dates, calendar integration, drag-and-drop, bulk actions.
**Invariants:** #20 unique `(owner_id, key)` · #22 `snoozed` implies `snoozed_until`.
**Relies on:** D4.8 (dates vs instants), Spike 4's local-time findings.
**Tests:** due computation across a DST boundary; silence-rule boundary at 9/10/11 days; timezone
"today"; regeneration is idempotent.

---

## V7 — Complete and snooze

**Story.** As the owner, I close or postpone an item in one gesture, so the list stays trustworthy.

**Acceptance criteria**

- Given an open item, when I complete it, then it leaves the list immediately and an event is written.
- Given I snooze to a date, then it reappears on that date and nowhere before it.
- Given I click twice, then one state change and one event.
- Given the server rejects the change, then the item stays and I see a message — no silent loss.
- Given an item is already done, when a stale tab completes it again, then nothing changes.

**Out of scope:** undo, bulk complete, recurring items.
**Invariants:** #21 state enum · #23 terminal states · #17 event.
**Relies on:** D4.5 conditional updates.
**Tests:** double-submit; stale-tab conflict; snooze boundary (the moment it becomes open again).

---

## V8 — Later emails update, not duplicate

**Story.** As the owner, when a company emails again about the same role, my application moves forward
instead of a second row appearing.

**Acceptance criteria**

- Given an existing application for that company and role, when a later email arrives, then the stage
  advances and an event records the change — no new application.
- Given two different roles at the same company, then two applications.
- Given an ambiguous match, then it goes to Review rather than being merged silently.
- Given an application marked `rejected`, when an older email arrives, then the stage does **not**
  move and the conflict is logged.
- Given an email that would move a stage backwards, then it is refused by the state machine.

**Out of scope:** manual merge/split of applications, threads, attachments.
**Invariants:** #15 forward-only transitions from email · #16 only a user may correct a stage.
**Relies on:** D4.2 state machine, D4.5 concurrency rules.
**Tests:** the full transition matrix (allowed and refused); out-of-order email; ambiguous match →
Review.

---

## V9 — Monday digest

**Story.** As the owner, I get one email on Monday listing what is due, so I do not have to remember to
check.

**Acceptance criteria**

- Given Monday 08:00 in my timezone and items due this week, then **exactly one** digest email arrives.
- Given nothing due and nothing quiet, then **no email is sent**.
- Given the trigger fires twice, then one email — enforced by the database, not by a flag in memory.
- Given the process crashes mid-send, then at most one duplicate arrives, inside the catch-up window.
- Given a send failure, then one retry within six hours, then give up for the week.

**Out of scope:** digest preferences, custom times, unsubscribe flow (single user), rich HTML.
**Invariants:** #24 one row per `(owner, iso_year, iso_week)` · #25 `sent` implies `sent_at` ·
#26 only inside the catch-up window.
**Relies on:** ADR 0006 (idempotency), ADR 0009 (at-least-once), Spike 4.
**Tests:** clock tests at −1 h, +1 h, +7 h; double trigger; crash-between-phases; empty week sends
nothing.

---

## Definition of Ready (applies before a ticket starts)

- [ ] The story and its acceptance criteria are written and agreed
- [ ] The invariant it must keep is named
- [ ] The driver or ADR it relies on is named
- [ ] The out-of-scope list is written
- [ ] The test that will prove it is named before the code is written
- [ ] Nothing in it depends on a slice that has not shipped
