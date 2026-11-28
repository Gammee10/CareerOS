# Step 2 — Order the slices

**Status:** 🟡 draft, awaiting review
**Date:** 2026-10-30

## The rule actually applied

The note says: walking skeleton, then **riskiest**, then **most valuable**, then the rest.

Taken literally that is impossible here — the riskiest slice (V3) needs an owner and a ledger first.
So the rule becomes four passes, in this order:

1. **Reachability** — the smallest set of slices that makes the risky work startable.
2. **Risk** — retire the assumptions that would invalidate the design.
3. **Value** — deliver the promise of the product.
4. **Correctness refinements** — protect the value that already exists.

That ordering is a deliberate deviation, and the cost is explicit: **the real risk test lands at
position 3, not position 2.** If ingestion turns out to be unworkable, we will know after roughly
five to six days of work, not on day one.

## The order

| Pos   | Slice                                     | Why here                                                                                                   | Risk retired                             | Value                            |
| ----- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------- |
| **1** | **V1** Sign in, empty due list            | Nothing else can exist without an owner and a session; RLS is untestable without one                       | Auth and RLS assumptions                 | You can reach the app            |
| **2** | **V2** Add an application by hand         | The ledger, the event write and the list screen that V3 reuses; the first mutation                         | The event invariant, the schema shape    | A usable list on day two         |
| **3** | **V3** Forward an email → application     | **The riskiest thing in the product.** Waiting longer only makes the fallback more expensive               | IMAP, plus-code routing, parsing, dedupe | The wedge: no typing             |
| **4** | **V4** It happens by itself               | _Possible is not operable._ Without the scheduler and retries, V3 proves the mechanism but not the product | Silent staleness, queue recovery         | It works while you sleep         |
| **5** | **V5** Review queue                       | The parser ships narrow on purpose; without Review, unrecognised mail vanishes silently                    | Parser trust                             | Wrong data cannot enter silently |
| **6** | **V6** Due list                           | The product's actual promise. Needs applications (V2) and dates (V3)                                       | The due model, the silence rule          | "What do I owe next?"            |
| **7** | **V7** Complete and snooze                | A list you cannot act on is a report, not a tool                                                           | User-state durability                    | One gesture to close an item     |
| **8** | **V8** Later emails update, not duplicate | Protects the ledger's correctness before it is summarised                                                  | Matching rules, forward-only transitions | Stages stop being stale          |
| **9** | **V9** Monday digest                      | A summary of data that must already be right                                                               | Digest idempotency, catch-up, SMTP       | It comes to you                  |

## Dependencies this order respects

```
V1 → V2 → V3 → V4
              V3 → V5
        V2 ─┐
        V3 ─┴→ V6 → V7
                     V7 → V8
              V6 ────┴→ V9
```

Every arrow means "cannot start before". The order never violates one.

## Why V8 sits before V9, not after

The digest is the more _valuable_ slice — it is the only channel that brings you back — but it is a
**summary**, and a summary of a ledger with duplicates reads as a broken product. Shipping the digest
first would produce a weekly email listing the same job three times, which is worse than not sending
it.

This is the D1 conflict rule in action: **correctness beats completeness**.

## Why V5 comes before V6

The honest temptation is to build the due list the moment applications exist. But the parser is
deliberately narrow at V3, which means unrecognised mail is the _normal_ case for the first weeks.
Without Review, those emails disappear with no trace — and the product's promise is precisely that
nothing slips. Review is cheaper than the trust repair.

## What would change this order

| Trigger                                                                  | Change                                                                                           |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| V3's parser proves far worse than Spike 3 suggested (< 50% of real mail) | Stop; re-run the parser spike against a real corpus with V5 built first                          |
| V2 reveals the schema is wrong                                           | Fix before V3 — schema mistakes compound                                                         |
| The scheduler turns out to be unreliable (missed runs)                   | V4 grows into its own hardening slice before V5                                                  |
| You stop using the app after V2                                          | A warning, not a task order problem: the digest may matter more than the due list. Revisit at V7 |

## What this order deliberately delays

- **The digest**, three positions later than its value suggests — for correctness.
- **Stage progression** (V8) — stages stay at `applied` for several slices. The due list still works,
  because it is driven by dates, not stage.
- **Retention, backups, freshness banner** — no data worth protecting until V2/V3; the backup export
  joins V4.
