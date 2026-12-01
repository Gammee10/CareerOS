DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'careeros_app') THEN
    CREATE ROLE careeros_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;
--> statement-breakpoint
DO $$
BEGIN
  EXECUTE format('GRANT careeros_app TO %I', current_user);
END
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO careeros_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.profiles TO careeros_app;
--> statement-breakpoint
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "profiles_owner_isolation" ON public.profiles;
--> statement-breakpoint
CREATE POLICY "profiles_owner_isolation"
  ON public.profiles
  FOR ALL
  TO careeros_app
  USING ("id" = current_setting('app.owner_id', true)::uuid)
  WITH CHECK ("id" = current_setting('app.owner_id', true)::uuid);
