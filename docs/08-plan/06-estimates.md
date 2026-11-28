# Step 6 — Estimates in ranges, actuals recorded

**Status:** 🟡 draft, awaiting review
**Date:** 2026-10-30

## Why ranges

A single number looks precise and is always wrong. A range states what is actually known: the low end
is _"if nothing surprising happens"_, the high end is _"if one thing does"_. If two surprises happen,
the range is wrong — which is information, not failure.

**Definition used here:**

> **Low** = the work in front of you. **High** = the work plus one surprise.
> Anything beyond the high means the ticket was mis-scoped, not mis-estimated.

That matters because the response differs: a blown range means **split or cut**, not "try harder".

## The unit

Focused hours, where a "day" is four of them (step 5). Recorded as a range: `1–2 d` means 4–8 focused
hours.

## The ledger

Every ticket gets one row, written **after** it is merged — while the memory is accurate. The ledger is
the only thing that makes the next estimate better.

| Ticket                                     | Estimate | Actual (focused h) | Elapsed (days) | Surprise                                                                    | Lesson                                                                  |
| ------------------------------------------ | -------- | ------------------ | -------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| _seed: foundation work, not pre-estimated_ |          |                    |                |                                                                             |                                                                         |
| Repo + README                              | —        | 0.5                | 0              | none                                                                        | —                                                                       |
| Tooling (TS, ESLint, Prettier, Vitest)     | —        | 3.0                | 1              | pnpm's junction layout broke Node resolution; sandbox blocked the cache dir | **Install friction is a real class of work** — budget for it separately |
| Rules file                                 | —        | 0.5                | 0              | none                                                                        | —                                                                       |
| Git flow                                   | —        | 0.5                | 0              | token lacked Administration permission                                      | Scope tokens to the task before starting                                |
| CI                                         | —        | 0.5                | 0              | none                                                                        | —                                                                       |
| Secrets / env validation                   | —        | 1.0                | 0              | none                                                                        | —                                                                       |
| Walking skeleton                           | —        | 2.5                | 1              | Vercel token expired; GitHub app needed a human                             | **Manual platform steps are hour-class, not minute-class**              |
| Observability baseline                     | —        | 1.5                | 0              | test revealed a credential leak into logs                                   | Writing the test found the bug — tests are not overhead                 |
| Runbooks                                   | —        | 1.0                | 0              | none                                                                        | —                                                                       |

**Reading the seed honestly:** these were not estimated in advance, so they measure _how long this
class of work takes_, not how good the estimates are. Two patterns already show:

- **Environment and platform friction ≈ 40% of elapsed time.** The code itself is the smaller half.
- **Every slice with an external service (Vercel, Supabase, GitHub) contained at least one manual or
  credential surprise.**

Both are now inputs to the estimates for V1–V9, which were sized _before_ seeing this.

## How to record

- **After merge, same day.** An actual estimated from memory a week later is fiction.
- **Actual = focused hours spent**, agent time plus the human's review and decisions. Count the
  debugging, not just the happy path.
- **Elapsed = start to deployed**, because that is what the calendar feels like. A one-day ticket
  merged in a week reveals a review bottleneck or an interruption pattern, and both are worth knowing.
- **Always write the surprise**, even when it was trivial. The surprises are the calibration signal;
  the totals are just arithmetic.

## What to do with the numbers

At each milestone (step 7), compute one ratio:

```
actual ÷ high estimate
```

| Ratio         | Reading                                              | Action                                                                                     |
| ------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **≤ 1.0**     | Ranges are honest, possibly pessimistic              | Keep them; consider tightening the high end                                                |
| **1.0 – 1.5** | The range is right; the _high_ is the realistic case | Plan using the high end, not the low                                                       |
| **> 1.5**     | A whole class of work is underestimated              | Find the class (usually external services or migrations), and add a fixed allowance for it |

**Do not silently re-estimate.** A ticket that overruns keeps its original estimate and gets a bigger
actual. Changing the estimate after the fact destroys the only signal the ledger produces.

## When the range is blown mid-ticket

The rule: **if the high end is reached and the acceptance criteria are not met, stop and split or cut.**
Do not extend the estimate and continue — that is how a two-day ticket becomes a two-week one.

The exception is a spike-shaped unknown: if the work is blocked on a question, stop and spike it
(step 5), because no amount of extra hours answers an unknown.

## What this step does not do

No story points, no velocity charts, no burndown. There is one person and nine tickets; a ratio and a
table are enough, and a chart would be a way to feel organised rather than be organised.
