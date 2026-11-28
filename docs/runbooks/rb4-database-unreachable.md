# RB4 — Database unreachable

**Symptom.** `/api/health` returns **503** with `dependency_unavailable`. UptimeRobot alerts. Every
page that needs data fails; the app itself is fine.

**Check.**

1. Neon console → project/branch status and compute/storage quotas. (Neon scales compute to zero when
   idle and wakes automatically on the next query — there is no 7-day inactivity pause.)
2. Connection string check: verify `DATABASE_URL` in Vercel still matches the Neon **pooled**
   connection string (`-pooler`) for the target branch.

**Action.**

- **Cold wake timeout / transient glitch:** retry `/api/health`; Neon wakes idle compute automatically.
- **String changed:** update `DATABASE_URL` in Vercel and redeploy.
- **Quota exceeded:** Neon's free storage limit is 500 MB; we are at a few megabytes. If this is the
  cause, something is wrong elsewhere — investigate before upgrading.

**Escalate.** Neon support / status page if the branch endpoint will not wake.

**Never** drop and recreate the database as a first move: the backup export is the only copy of
anything the user typed.
