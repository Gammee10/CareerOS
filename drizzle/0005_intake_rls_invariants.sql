ALTER TABLE "public"."inbound"
  ADD CONSTRAINT "inbound_application_owner_fk"
  FOREIGN KEY ("application_id", "owner_id")
  REFERENCES "public"."applications" ("id", "owner_id")
  ON DELETE SET NULL ("application_id")
  ON UPDATE NO ACTION;
--> statement-breakpoint
ALTER TABLE "public"."inbound"
  ADD CONSTRAINT "inbound_status_check"
  CHECK ("status" IN ('pending', 'processing', 'done', 'needs_review', 'dead', 'ignored'));
--> statement-breakpoint
ALTER TABLE "public"."inbound"
  ADD CONSTRAINT "inbound_attempts_check"
  CHECK ("attempts" >= 0 AND "attempts" <= 3);
--> statement-breakpoint
ALTER TABLE "public"."job_runs"
  ADD CONSTRAINT "job_runs_job_check"
  CHECK ("job" IN ('ingest', 'digest', 'export'));
--> statement-breakpoint
ALTER TABLE "public"."job_runs"
  ADD CONSTRAINT "job_runs_outcome_check"
  CHECK ("outcome" IS NULL OR "outcome" IN ('ok', 'partial', 'failed'));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "public"."inbound" TO careeros_app;
--> statement-breakpoint
ALTER TABLE "public"."inbound" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "inbound_owner_isolation" ON "public"."inbound";
--> statement-breakpoint
CREATE POLICY "inbound_owner_isolation"
  ON "public"."inbound"
  FOR ALL
  TO careeros_app
  USING ("owner_id" = current_setting('app.owner_id', true)::uuid)
  WITH CHECK ("owner_id" = current_setting('app.owner_id', true)::uuid);
