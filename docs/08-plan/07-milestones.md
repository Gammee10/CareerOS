# Step 7 — Milestones

**Status:** 🟡 draft, awaiting review
**Date:** 2026-10-30

## Why milestones and not a deadline

There is no external deadline on this project, which is exactly why it needs internal checkpoints.
A milestone is not a celebration — it is a **moment where a decision becomes possible**: continue,
change, or stop.

Dates below are targets, and they will be re-baselined at each milestone using the ledger from step 6.
A target that is never revisited is a wish.

---

## M1 — Walking skeleton live ✅

**Reached 2026-10-30.**

| Evidence              |                                                                 |
| --------------------- | --------------------------------------------------------------- |
| Live URL              | `https://career-os-green-two.vercel.app`                        |
| Page → API → database | verified: the page renders Postgres's own clock                 |
| CI gate               | 6 pull requests, all merged with `verify` green                 |
| Deploy                | automatic from `main`; `/api/health` reports the running commit |
| Monitoring            | external 5-minute check, alert proven by a deliberate failure   |

**Decision taken:** continue. The architecture survived contact with reality.

---

## M2 — The owner's real search runs through it for a week

**Target: 2026-12-04** (five weeks from M1, the length of V1–V7 at the planned sizes, part-time)

The note says "first slice used by a real person". In this project the first real person is the owner —
which is a weaker test, and worth stating rather than dressing up.

**Exit criteria — all measurable, none self-reported:**

1. At least **5 applications arrived by forwarding** and were recorded without manual entry.
2. The due list was opened on **at least 3 separate days** — the product's core claim is that checking
   is cheap, and that is measured by whether it actually gets checked.
3. **Zero missed deadlines** among items that appeared on the due list (one miss means the reminder
   loop is not working, regardless of what else is true).
4. The Review queue holds **fewer than 10%** of ingested mail (the Stage 4 guardrail, measured for the
   first time on real data).

**Decision at M2:** continue, change, or stop — against those four numbers, not against enthusiasm.

**Known risk at M2:** the parser has only ever been measured on acknowledgements (Spike 3). If
criterion 4 fails badly, the next step is not another feature — it is narrowing the supported formats
and widening Review (ADR 0004's revisit trigger).

---

## M3 — Closed beta with real other people

**Target: 2027-01-15**

Three invited people, onboarded by hand. This is small on purpose: the onboarding cost is real and
cannot be automated yet.

**Exit criteria:**

1. **3 people invited, 3 onboarded** — including the manual forwarding-verification click that
   currently requires the owner (ADR 0001, L5).
2. At least **2 of the 3 still active in week 4** — the Stage 2 success metric, scaled down.
3. Onboarding took **under 15 minutes per person**, measured, because that number is the real ceiling
   on growth.
4. No cross-user data exposure — Postgres RLS enforced via the non-`BYPASSRLS` app role and
   `SET LOCAL app.owner_id` inside `withOwner()` ([ADR 0010](../adr/0010-neon-postgres-and-better-auth.md),
   [D4.3](../06-design/d4-3-invariants.md)), verified across the real users.

**Decision at M3:** is this worth other people's time? If 2 of 3 churn in week one, the answer is not
"more features" — it is that the pain is not strong enough outside the owner.

**Honest constraint:** three users on Vercel Hobby is still personal use. A beta this size is
defensible; twenty users is not, and that decision belongs at M4.

---

## M4 — Release — and the finding that it must be split

The note says "launch". **Launch is not currently achievable**, and this is the milestone where the
$0 decisions come due:

| What launch requires          | Current state                               | Blocked by                  |
| ----------------------------- | ------------------------------------------- | --------------------------- |
| Self-serve onboarding         | Manual forwarding verification by the owner | ADR 0001 (Gmail, no domain) |
| A trustworthy sending address | A personal Gmail via SMTP                   | Same                        |
| Commercial hosting terms      | Vercel Hobby is personal, non-commercial    | ADR 0002                    |
| A domain                      | None, by decision                           | Stage 5                     |

So M4 splits in two:

### M4a — Portfolio release (target 2027-01-29)

Public repository, README with the live URL, a demo account with seeded data, the design pack visible,
and a short write-up of what was measured. **No domain, no self-serve, no commercial claim.**
This is achievable with what exists, and it is the actual goal of the project.

### M4b — Public launch — **undated, conditional**

Blocked until the exit criteria in ADR 0001 and ADR 0002 are met: a domain, an inbound provider, and
paid hosting (~$21/month at 100 users, from the cost model). **Until then, "launch" is a plan, not a
date** — and pretending otherwise would set up a milestone that silently never happens.

---

## The metrics amendment this forces

Stage 2 set the success measure as _"60% of the first 20 onboarded users active in week 4"_. That
assumed self-serve onboarding, which does not exist and cannot exist under the current constraints.

**Amended:** _"2 of the first 3 invited users active in week 4"_ at M3, reverting to the original
number when onboarding becomes self-serve. The number is smaller; the question it asks is identical.

---

## The timeline, as one table

| Milestone | Target        | Content                                  | Decision                             |
| --------- | ------------- | ---------------------------------------- | ------------------------------------ |
| **M1**    | 2026-10-30 ✅ | skeleton live, monitored, deploying      | continue                             |
| **M2**    | 2026-12-04    | V1–V7; the owner's own search for a week | continue / change / stop             |
| **M3**    | 2027-01-15    | V8–V9 + 3 invited users                  | worth other people's time?           |
| **M4a**   | 2027-01-29    | portfolio release                        | ship it                              |
| **M4b**   | undated       | public launch                            | requires leaving the $0 architecture |

**Re-baselining rule:** if a milestone is missed by more than two weeks, the _dates_ move and the
_criteria_ do not. Moving criteria to meet a date is how a plan becomes a fiction.
