# RB7 — Backup failing

**Symptom.** No `export` run for more than 24 hours. `job_runs` shows nothing, or `outcome = 'failed'`.

**Check.** The export job's error, Neon branch/point-in-time history in the Neon console, and
whether the scheduler still calls `/api/export`.

**Action.** Fix the cause, then run the export manually. **Then restore from the latest snapshot or
export once**, into a scratch Neon branch — the only proof that a backup works.

**Escalate.** None.

**Why this matters more than it looks.** Neon's free tier includes a limited point-in-time restore
window (ADR 0010, R4), and the export is the durable copy of anything the user _typed_ — statuses,
snoozes, corrections. The email-derived records are rebuildable from Gmail; manual edits are not.

**Rotation.** Seven files. A failure that lasts longer than seven days means the oldest good backup
has already been deleted — treat that as data loss, not a delay.
