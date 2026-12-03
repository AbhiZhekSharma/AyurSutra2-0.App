BEGIN;

CREATE TYPE "AppointmentClosure" AS ENUM ('CANCELLED', 'REJECTED');
ALTER TYPE "AuditAction" ADD VALUE 'APPOINTMENT_RESCHEDULED';

ALTER TABLE "Availability"
    ADD COLUMN "timeZone" TEXT NOT NULL DEFAULT 'UTC',
    ADD COLUMN "roomId" TEXT REFERENCES "ClinicRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD COLUMN "resourceId" TEXT REFERENCES "ClinicResource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Appointment"
    ADD COLUMN "closureKind" "AppointmentClosure",
    ADD COLUMN "closureReason" TEXT,
    ADD COLUMN "roomId" TEXT REFERENCES "ClinicRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD COLUMN "resourceId" TEXT REFERENCES "ClinicResource"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Appointment_closure_consistent" CHECK (
        ("closureKind" IS NULL AND "closureReason" IS NULL) OR
        ("status" = 'CANCELLED' AND "closureKind" IS NOT NULL AND
         ("closureKind" <> 'REJECTED' OR ("closureReason" IS NOT NULL AND length(btrim("closureReason")) > 0)))
    ),
    ADD CONSTRAINT "Appointment_no_room_overlap" EXCLUDE USING gist (
        "roomId" WITH =, tstzrange("startsAt", "endsAt", '[)') WITH &&
    ) WHERE ("roomId" IS NOT NULL AND "status" <> 'CANCELLED'),
    ADD CONSTRAINT "Appointment_no_resource_overlap" EXCLUDE USING gist (
        "resourceId" WITH =, tstzrange("startsAt", "endsAt", '[)') WITH &&
    ) WHERE ("resourceId" IS NOT NULL AND "status" <> 'CANCELLED');

CREATE INDEX "Appointment_roomId_startsAt_idx" ON "Appointment"("roomId", "startsAt");
CREATE INDEX "Appointment_resourceId_startsAt_idx" ON "Appointment"("resourceId", "startsAt");

COMMIT;
