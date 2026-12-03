\set ON_ERROR_STOP on
SET ROLE ayursutra_api;
DO $$
BEGIN
  IF has_table_privilege(current_user, '"AuditLog"', 'UPDATE,DELETE,TRUNCATE')
    OR has_table_privilege(current_user, '_prisma_migrations', 'SELECT')
    OR has_schema_privilege(current_user, 'public', 'CREATE') THEN
    RAISE EXCEPTION 'Unexpected grant to API role';
  END IF;
  BEGIN
    ALTER TABLE "User" ADD COLUMN rehearsal_probe boolean;
    RAISE EXCEPTION 'Runtime schema change was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE "AuditLog" SET action = action WHERE false;
    RAISE EXCEPTION 'Runtime audit update was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SET ROLE ayursutra_owner;
DO $$
BEGIN
  BEGIN
    DELETE FROM "AuditLog" WHERE false;
    RAISE EXCEPTION 'Audit mutation trigger missing';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM = 'Audit mutation trigger missing' THEN RAISE; END IF;
  END;
END $$;
