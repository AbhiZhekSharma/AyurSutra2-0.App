BEGIN;

CREATE TYPE "AuditAction" AS ENUM (
    'PATIENT_REGISTERED', 'LOGIN_SUCCEEDED', 'LOGIN_FAILED', 'SESSIONS_REVOKED', 'ADMIN_BOOTSTRAPPED',
    'INVITATION_ISSUED', 'INVITATION_ACCEPTED', 'DOCTOR_VERIFIED', 'ACCOUNT_SUSPENDED',
    'ACCOUNT_REACTIVATED', 'APPOINTMENT_STATUS_CHANGED'
);

CREATE TABLE "AccountInvitation" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3),
    CONSTRAINT "AccountInvitation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccountInvitation_elevated_role" CHECK ("role" IN ('DOCTOR', 'ADMIN'))
);
CREATE UNIQUE INDEX "AccountInvitation_email_key" ON "AccountInvitation"("email");
CREATE UNIQUE INDEX "AccountInvitation_tokenHash_key" ON "AccountInvitation"("tokenHash");

CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "actorId" TEXT,
    "subjectId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

CREATE FUNCTION ayursutra_reject_audit_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'AuditLog is append-only';
END;
$$;

CREATE TRIGGER "AuditLog_append_only"
    BEFORE UPDATE OR DELETE OR TRUNCATE ON "AuditLog"
    FOR EACH STATEMENT EXECUTE FUNCTION ayursutra_reject_audit_mutation();

COMMIT;
