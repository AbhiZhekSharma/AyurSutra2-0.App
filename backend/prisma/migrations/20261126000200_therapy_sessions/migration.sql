CREATE TABLE "TherapySession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL REFERENCES "TreatmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "therapyTypeId" TEXT NOT NULL REFERENCES "TherapyType"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "reservationId" TEXT NOT NULL REFERENCES "Appointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "phase" "PanchakarmaPhase" NOT NULL,
    "therapyName" TEXT NOT NULL,
    "minimumGapMinutes" INTEGER NOT NULL DEFAULT 0 CHECK ("minimumGapMinutes" BETWEEN 0 AND 43200),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "TherapySession_reservationId_key" ON "TherapySession"("reservationId");
CREATE INDEX "TherapySession_planId_idx" ON "TherapySession"("planId");
