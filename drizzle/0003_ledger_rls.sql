ALTER TABLE "public"."applications"
  ADD CONSTRAINT "applications_stage_check"
  CHECK ("stage" IN ('applied', 'interviewing', 'offer', 'rejected', 'withdrawn'));
--> statement-breakpoint
ALTER TABLE "public"."applications"
  ADD CONSTRAINT "applications_source_check"
  CHECK ("source" IN ('manual', 'email'));
--> statement-breakpoint
CREATE UNIQUE INDEX "applications_email_unique"
  ON "public"."applications" ("owner_id", "dedupe_key")
  WHERE "source" = 'email';
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "public"."applications" TO careeros_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "public"."events" TO careeros_app;
--> statement-breakpoint
GRANT USAGE, SELECT ON SEQUENCE "public"."events_id_seq" TO careeros_app;
--> statement-breakpoint
ALTER TABLE "public"."applications" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "public"."events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "applications_owner_isolation" ON "public"."applications";
--> statement-breakpoint
CREATE POLICY "applications_owner_isolation"
  ON "public"."applications"
  FOR ALL
  TO careeros_app
  USING ("owner_id" = current_setting('app.owner_id', true)::uuid)
  WITH CHECK ("owner_id" = current_setting('app.owner_id', true)::uuid);
--> statement-breakpoint
DROP POLICY IF EXISTS "events_owner_isolation" ON "public"."events";
--> statement-breakpoint
CREATE POLICY "events_owner_isolation"
  ON "public"."events"
  FOR ALL
  TO careeros_app
  USING ("owner_id" = current_setting('app.owner_id', true)::uuid)
  WITH CHECK ("owner_id" = current_setting('app.owner_id', true)::uuid);
