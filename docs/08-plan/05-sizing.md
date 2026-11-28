# Step 5 — Keep every ticket small

**Status:** 🟡 draft, awaiting review
**Date:** 2026-10-30

## First, define a "day"

The note says "one to two days of human work". For a student building part-time, a _calendar_ day is
two or three hours, not eight — so "2 days" could mean anything from 4 to 16 hours.

**A day in this plan means four focused hours.** Not eight, not "a good day". That makes an estimate
comparable across weeks, and it makes the calendar conversion honest: **2 days ≈ 2–4 calendar evenings.**

### What is actually scarce here

An agent writes the code faster than a human does, but it does not reduce the two things that
dominate a ticket: **decisions and review**. Reading a diff carefully, checking it against an invariant,
deciding what to cut — that is human attention, and it is the budget this plan is really sizing.

So estimates stay in human-days, because they are estimates of attention, not keystrokes.

---

## The sizes as planned

| Ticket                   | Size (4-hour days) | Status                                           |
| ------------------------ | ------------------ | ------------------------------------------------ |
| V1 sign in               | 2                  | at the limit                                     |
| V2 add by hand           | 1–2                | fine                                             |
| V3 forward → application | ~~3–4~~ → **2**    | **split once already** — reliability moved to V4 |
| V4 automatic             | 1                  | fine                                             |
| V5 Review                | 1–2                | fine                                             |
| V6 due list              | 1–2                | fine                                             |
| V7 complete / snooze     | 1                  | fine                                             |
| V8 update, not duplicate | 1–2                | fine                                             |
| V9 digest                | 1–2                | fine                                             |

After the V3/V4 split, **no ticket exceeds two days.** That is the point of the rule: the split happened
because of the size, and it happened before code, not during.

---

## The split rules

A ticket must be split when **any** of these is true:

1. **More than one user-visible result.** Two outcomes = two tickets, even if they share a table.
2. **More than one new table or one destructive change.** Schema work compounds when it goes wrong.
3. **It cannot be demonstrated in one sitting** — one screen, one flow, one email.
4. **More than one invariant that live in different layers.** A database invariant and a UI rule are
   two pieces of work.

And one rule that is not about size:

> **Never split by layer.** "The database half" and "the UI half" produce two tickets, neither of which
> can be demonstrated, deployed, or judged. That is exactly what vertical slicing exists to prevent.

## How to split, when the rules fire

Three ways that keep every piece vertical:

| Split by                | Example                                                         | What each half can demonstrate            |
| ----------------------- | --------------------------------------------------------------- | ----------------------------------------- |
| **Sub-result**          | "forward an email → recorded" vs "…→ dated and on the due list" | two different visible outcomes            |
| **Reliability staging** | V3 (works when triggered) → V4 (works by itself, retries)       | the mechanism, then the operation         |
| **Breadth**             | one sender template, then a second                              | "some mail works", then "more mail works" |

Breadth is the weakest of the three: a template nobody's emails match adds no visible outcome. Use it
only when real mail has already failed — which is the parser's whole strategy (D4.4 A2).

## When a ticket genuinely cannot be split

This will happen. V3 was 3–4 days before the split worked, and the split only worked because
reliability was separable.

The rule then:

1. **Write the reason on the ticket** — "cannot split further because X".
2. **Add an intermediate checkpoint** — a demonstration that must work before the ticket continues.
3. **Record the known limitation** until the next ticket closes it. V3's: between V3 and V4, a parse
   failure leaves a row stuck in `processing`; the email is safe in Gmail but not retried.

An unsplit ticket is acceptable. An unsplit ticket with an unstated limitation is not.

## Unknowns are not tickets

If a ticket is large because of an **unknown** rather than a quantity of work, the answer is a spike,
not a bigger ticket: throwaway code, one question, a number for an answer, then delete it. That is the
rule that produced Spikes 1–5, and it applies again whenever something is uncertain rather than merely
large.

## What this protects

- **Small pull requests**, which get read properly — and a PR that is not read is a merge with extra
  steps.
- **Honest progress**: a two-day ticket that takes six days is visible in week one, not discovered at
  the milestone.
- **Cheap reversals**: a wrong small ticket costs a day; a wrong large one costs a rewrite.
