BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '20s';
ALTER TABLE "PatientProfile" ADD COLUMN "dateOfBirth" DATE;
COMMIT;
