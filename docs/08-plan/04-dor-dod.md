# Step 4 — Definition of Ready, Definition of Done

**Status:** 🟡 draft, awaiting review
**Date:** 2026-10-30

## Why keep these short

A checklist with thirty items is a checklist nobody reads, and one that gets ticked without reading is
worse than none — it manufactures evidence of rigour. Both lists below are under ten items, and every
item is **checkable by someone else** from the pull request alone.

---

## Definition of Ready — before a ticket starts

A ticket does not begin until all eight are true. The first five stop unclear work; the last three stop
_expensive_ work.

- [ ] **1. Story and acceptance criteria are written and agreed.** If a criterion cannot be phrased as
      Given/When/Then, the requirement is not understood yet.
- [ ] **2. The invariant it must keep is named**, by ID from D4.3 (`#17`), or explicitly "none".
- [ ] **3. The driver or ADR it relies on is named**, by ID (`D1.3`, `ADR 0005`), or explicitly "none".
- [ ] **4. The test that will prove it is named before any code is written.** A criterion with no test
      is an opinion.
- [ ] **5. Out of scope is written down**, even when it feels obvious. "Obvious" is where scope creep
      enters.
- [ ] **6. Dependencies have shipped.** No ticket starts against a slice that is still in review.
- [ ] **7. The data change is known**: which table, which column, and whether the migration is
      additive. If a migration is destructive, the ticket is wrong — split it (D4.7).
- [ ] **8. The failure behaviour is known**: what the user sees when the dependency is down, and what
      the log line says. "It just works" is not a failure plan.

**Why items 6–8 and not just the first five:** they are the ones that turn a ticket into a day of
rework. A missing dependency, a destructive migration, or an unconsidered failure path are all
discovered at the worst moment — after the code exists.

**Design runway (from the note's v2 thread):** while V*n* is being built, half a page of shape exists
for V*n+1*. Not a full design — the table, the door, and the failure line. This is what stops "design
by accident" at the moment code is being written fastest.

---

## Definition of Done — before a ticket is called done

**Enforced by the machine, so not on the list:** `pnpm verify` green and a successful deploy build.
Branch protection refuses the merge without them, so a checklist item would only teach you to tick
without looking.

- [ ] **1. Every acceptance criterion is demonstrated** — by an automated test where possible,
      otherwise by the steps and screenshots recorded in the PR body.
- [ ] **2. New behaviour has a test; every fixed bug has a regression test using the real input.**
      The real input matters: a test built from the bug's summary proves the summary, not the bug.
- [ ] **3. Each named invariant is enforced at the strongest layer that can express it** — database,
      then transaction, then code, then screen — and the PR states which layer was used and why.
- [ ] **4. Failure paths return the standard error payload and write exactly one structured log line**
      with no secrets and no email content.
- [ ] **5. Migrations are additive.** Expand → migrate → contract. A rename or drop in one step is a
      rejected PR, not a comment.
- [ ] **6. No new dependency without a stated reason** in the PR body (AGENTS.md rule 1).
- [ ] **7. Documentation moved with the code**: an ADR if a decision changed, a runbook if a new
      failure mode now exists, the design pack if a driver changed.
- [ ] **8. Deployed and verified live**: merged, deployed, and `/api/health` reports the merged commit.
      "Merged" is not "running" — the commit field exists precisely so this is checkable.
- [ ] **9. Nothing from the out-of-scope list shipped.**

---

## Two deliberate omissions, and why

**"Code reviewed" is not on the list.** With one developer, reviewing your own PR is a ritual. What
replaces it: a PR body that answers _what changed, which constraint it touches, and what proves it_ —
which is a review of the reasoning, written down, and it survives longer than a verbal approval.

**"CI is green" is not on the list either** — branch protection enforces it. A checklist item that the
machine already enforces trains you to tick boxes without looking.

---

## How these lists stay honest

| Risk                       | Countermeasure                                                                    |
| -------------------------- | --------------------------------------------------------------------------------- |
| They become rubber stamps  | Every item is observable in the PR; none requires trust in the author             |
| They grow over time        | The "under ten items" rule is itself a rule; additions require removing something |
| They contradict the CI     | Anything the machine enforces is removed from the list and left to the machine    |
| They drift from the design | Item 2 and 3 point at IDs, so a stale checklist shows up as a missing reference   |

**Review of these definitions:** at the design's revisit date (launch + 1 month), against real tickets —
the same discipline as the ADRs.
