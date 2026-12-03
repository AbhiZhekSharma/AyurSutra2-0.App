BEGIN;

CREATE TYPE "NotificationKind" AS ENUM (
    'APPOINTMENT_REQUESTED', 'APPOINTMENT_CHANGED', 'THERAPY_CHANGED', 'PRESCRIPTION_AVAILABLE', 'MEDICATION_REMINDER'
);
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "kind" "NotificationKind" NOT NULL,
    "prescriptionId" TEXT REFERENCES "Prescription"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMPTZ(3),
    CONSTRAINT "Notification_reminder_prescription_check" CHECK (("kind" = 'MEDICATION_REMINDER') = ("prescriptionId" IS NOT NULL))
);
CREATE INDEX "Notification_userId_availableAt_idx" ON "Notification"("userId", "availableAt");
CREATE UNIQUE INDEX "Notification_medication_reminder_key" ON "Notification"("userId", "prescriptionId", "availableAt");

COMMIT;
