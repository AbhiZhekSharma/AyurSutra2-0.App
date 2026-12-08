CREATE TABLE "MoodCheckIn" (
    "patientId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "day" DATE NOT NULL,
    "mood" TEXT NOT NULL CHECK ("mood" IN ('GREAT', 'GOOD', 'OKAY', 'TIRED', 'STRESSED')),
    CONSTRAINT "MoodCheckIn_pkey" PRIMARY KEY ("patientId", "day")
);

CREATE TABLE "HydrationEntry" (
    "patientId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "requestId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "amountMl" INTEGER NOT NULL CHECK ("amountMl" BETWEEN 1 AND 5000),
    CONSTRAINT "HydrationEntry_pkey" PRIMARY KEY ("patientId", "requestId")
);

CREATE INDEX "HydrationEntry_patientId_day_idx" ON "HydrationEntry"("patientId", "day");
