-- Run as the staging migration owner after deploying the AyurGyan migration.
BEGIN;

REVOKE ALL ON public."LearningArticle", public."LearningState"
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public."LearningArticle", public."LearningState" TO ayursutra_api;

ALTER TABLE public."LearningArticle" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."LearningState" ENABLE ROW LEVEL SECURITY;

DO $setup$
DECLARE learning_table text;
BEGIN
  FOREACH learning_table IN ARRAY ARRAY['LearningArticle', 'LearningState']
  LOOP
    IF NOT EXISTS (
      SELECT FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = learning_table
        AND policyname = 'staging_api_access'
    ) THEN
      EXECUTE format(
        'CREATE POLICY staging_api_access ON public.%I TO ayursutra_api USING (true) WITH CHECK (true)',
        learning_table
      );
    END IF;
  END LOOP;
END
$setup$;

COMMIT;
