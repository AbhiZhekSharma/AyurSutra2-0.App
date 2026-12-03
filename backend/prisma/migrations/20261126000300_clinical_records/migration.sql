BEGIN;

CREATE TABLE "ClinicalObservation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL REFERENCES "TreatmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "title" TEXT NOT NULL,
    "narrative" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Prescription" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL REFERENCES "TreatmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "medication" TEXT NOT NULL,
    "dose" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "ClinicalObservation_planId_createdAt_idx" ON "ClinicalObservation"("planId", "createdAt");
CREATE INDEX "Prescription_planId_createdAt_idx" ON "Prescription"("planId", "createdAt");

COMMIT;
