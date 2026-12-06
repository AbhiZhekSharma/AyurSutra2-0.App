CREATE TABLE "DailyActivity" (
  "id" TEXT PRIMARY KEY,
  "planId" TEXT NOT NULL REFERENCES "TreatmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "localDate" DATE NOT NULL,
  "completedAt" TIMESTAMPTZ(3)
);
CREATE INDEX "DailyActivity_planId_localDate_idx" ON "DailyActivity" ("planId", "localDate");
