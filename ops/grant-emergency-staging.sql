BEGIN;
REVOKE ALL ON public."EmergencyContactList" FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public."EmergencyContactList" TO ayursutra_api;
ALTER TABLE public."EmergencyContactList" ENABLE ROW LEVEL SECURITY;
DO $setup$
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'EmergencyContactList'
      AND policyname = 'staging_api_access'
  ) THEN
    CREATE POLICY staging_api_access ON public."EmergencyContactList"
      TO ayursutra_api USING (true) WITH CHECK (true);
  END IF;
END
$setup$;
COMMIT;
