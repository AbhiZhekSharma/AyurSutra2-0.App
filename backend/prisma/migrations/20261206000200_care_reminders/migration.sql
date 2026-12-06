-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'CARE_REMINDER';

-- AlterTable
ALTER TABLE "TreatmentPlan" ADD COLUMN     "restrictions" TEXT;

-- AlterTable
ALTER TABLE "DailyActivity" ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'ACTIVITY',
ADD COLUMN     "skippedAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "reminderId" TEXT;

-- CreateTable
CREATE TABLE "CarePreferences" (
    "userId" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "zone" TEXT NOT NULL,
    "quietStart" TEXT NOT NULL,
    "quietEnd" TEXT NOT NULL,
    "categories" TEXT[],

    CONSTRAINT "CarePreferences_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "CareReminder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT,
    "source" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "scheduledAt" TIMESTAMPTZ(3) NOT NULL,
    "dueAt" TIMESTAMPTZ(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CareReminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CareReminder_status_dueAt_idx" ON "CareReminder"("status", "dueAt");

-- CreateIndex
CREATE INDEX "CareReminder_planId_idx" ON "CareReminder"("planId");

-- CreateIndex
CREATE UNIQUE INDEX "CareReminder_userId_category_source_scheduledAt_key" ON "CareReminder"("userId", "category", "source", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_reminderId_key" ON "Notification"("reminderId");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_reminderId_fkey" FOREIGN KEY ("reminderId") REFERENCES "CareReminder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarePreferences" ADD CONSTRAINT "CarePreferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareReminder" ADD CONSTRAINT "CareReminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareReminder" ADD CONSTRAINT "CareReminder_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TreatmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
