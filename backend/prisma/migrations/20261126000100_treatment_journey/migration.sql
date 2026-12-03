BEGIN;

ALTER TYPE "AuditAction" ADD VALUE 'TREATMENT_PLAN_ACCESSED';
ALTER TYPE "AuditAction" ADD VALUE 'TREATMENT_PLAN_CHANGED';

CREATE TABLE "TreatmentPlan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "appointmentId" TEXT NOT NULL REFERENCES "Appointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "TreatmentPlan_appointmentId_key" ON "TreatmentPlan"("appointmentId");

CREATE TABLE "TreatmentMilestone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL REFERENCES "TreatmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "phase" "PanchakarmaPhase" NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3)
);
CREATE INDEX "TreatmentMilestone_planId_idx" ON "TreatmentMilestone"("planId");

CREATE TABLE "SymptomReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL REFERENCES "TreatmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SymptomReport_planId_idx" ON "SymptomReport"("planId");

COMMIT;
