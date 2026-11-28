# Step 8 — The weekly plan

**Status:** 🟡 draft, awaiting review
**Date:** 2026-10-30

## Capacity, defined before anything is promised

|                   |                                                      |
| ----------------- | ---------------------------------------------------- |
| **A block**       | ~4 focused hours (a real evening, not an ideal one)  |
| **A normal week** | **3 blocks = 12 hours**                              |
| **Planned work**  | **2.4 blocks = ~10 hours**                           |
| **Buffer**        | **0.6 blocks = ~2.4 hours** — 20%, held deliberately |

The buffer is not laziness. Our own ledger (step 6) shows **environment and platform friction was
roughly 40% of elapsed time**; the buffer is where that lands. A plan without it fails every week and
teaches you to distrust plans generally.

**One slice in flight at a time.** Starting a second before the first is demonstrable is how two
half-finished features become a week of context switching.

## The schedule

| Week       | Dates        | Planned                                                   | Buffer use      |
| ---------- | ------------ | --------------------------------------------------------- | --------------- |
| **W1**     | 2–6 Nov      | **V1** sign in (2 d)                                      | 0.4 left        |
| **W2**     | 9–13 Nov     | **V2** add by hand (1.5 d) + prep the parser corpus       | 0.9 left        |
| **W3**     | 16–20 Nov    | **V3** forward → application _(the risky one)_            | 0.4 left        |
| **W4**     | 23–27 Nov    | **V4** automatic (1 d) + **V5** Review (1.5 d)            | –0.1            |
| **W5**     | 30 Nov–4 Dec | **V6** due list (2 d)                                     | 0.4 left        |
| **W6**     | 7–11 Dec     | **V7** complete/snooze (1 d) + first real use             | 1.4 left        |
| **W7**     | 14–18 Dec    | **real use, no new slices** — M2 measured here            | 2.4 left        |
| **W8–9**   | 21 Dec–1 Jan | **V8** update-not-duplicate (1.5 d), **V9** digest (2 d)  | exams allowance |
| **W10**    | 4–8 Jan      | onboarding the three beta users (manual, per ADR 0001 L5) | 1.4 left        |
| **W11–14** | 11 Jan–5 Feb | beta runs; nothing planned                                | —               |

### This forces one re-baseline, and that is the point of planning

Step 7 put **M2 at 2026-12-04**. The weekly plan lands V7 on **11 December**, and M2 requires a week of
_real use_ after that — so M2 moves to **2026-12-18**.

That is the plan working: the dates came from capacity, not from optimism. Step 7's own rule applies —
**dates move, criteria do not.**

## What the buffer may be spent on

| Allowed                                                  | Not allowed                                  |
| -------------------------------------------------------- | -------------------------------------------- |
| A bug in what was just built                             | A new feature "while I'm here"               |
| An environment surprise (token, permission, install)     | Scope taken from a later slice               |
| Learning something the ticket needed and did not specify | Refactoring untouched code                   |
| A slack Friday after a hard week                         | Starting the next slice early "to get ahead" |

The last row on the right is the dangerous one: eating the buffer to get ahead feels productive and
guarantees the next surprise breaks the week.

## The weekly ritual

**Monday (5 minutes).** Pick the week's slices. Confirm each is _Ready_ (step 4) — if not, the week's
work is making it ready, not building it.

**Friday (10 minutes).** Write the actuals into the ledger (step 6): focused hours, elapsed days, and
the surprise. Update the ratio at each milestone.

**At any block.** If a slice hits its high estimate and the acceptance criteria are not met: stop and
split or cut (step 6). Do not extend it quietly.

## Interruptions are planned for, not discovered

Exams, illness, and ordinary life will remove weeks. The plan absorbs **one lost week** between W1 and
W7 without moving a milestone, because W7 is measurement, not building. A second lost week moves M2 —
and that is the correct response, not a crisis.

**What does not happen:** compressing the milestones by cutting the buffer, or skipping M2's week of
real use to reach a date. Both convert the plan into fiction, and M2 is the only checkpoint that
measures whether the product works for its actual user.

## What this schedule deliberately does not contain

No daily plans, no hour tracking, no capacity for "nice to have" slices, and no parallel work. Nine
slices, one at a time, with a buffer — that is the entire plan.
