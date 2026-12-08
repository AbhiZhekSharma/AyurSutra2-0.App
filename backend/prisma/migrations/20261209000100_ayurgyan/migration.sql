-- CreateEnum
CREATE TYPE "LearningCategory" AS ENUM ('FUNDAMENTALS', 'DOSHAS', 'PANCHAKARMA', 'HERBS', 'DAILY_ROUTINE', 'SEASONS', 'YOGA', 'MYTHS');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'LEARNING_DRAFT_SAVED';
ALTER TYPE "AuditAction" ADD VALUE 'LEARNING_ARTICLE_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE 'LEARNING_ARTICLE_WITHDRAWN';

-- CreateTable
CREATE TABLE "LearningArticle" (
    "id" UUID NOT NULL,
    "category" "LearningCategory" NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleHi" TEXT NOT NULL,
    "summaryEn" TEXT NOT NULL,
    "summaryHi" TEXT NOT NULL,
    "traditionEn" TEXT NOT NULL,
    "traditionHi" TEXT NOT NULL,
    "evidenceEn" TEXT NOT NULL,
    "evidenceHi" TEXT NOT NULL,
    "sources" TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "approvedAt" TIMESTAMPTZ(3),

    CONSTRAINT "LearningArticle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningState" (
    "patientId" TEXT NOT NULL,
    "articleId" UUID NOT NULL,
    "bookmarked" BOOLEAN NOT NULL DEFAULT false,
    "progress" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "LearningState_pkey" PRIMARY KEY ("patientId","articleId")
);

-- CreateIndex
CREATE INDEX "LearningArticle_approvedAt_category_idx" ON "LearningArticle"("approvedAt", "category");

-- CreateIndex
CREATE INDEX "LearningState_articleId_idx" ON "LearningState"("articleId");

-- AddForeignKey
ALTER TABLE "LearningState" ADD CONSTRAINT "LearningState_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningState" ADD CONSTRAINT "LearningState_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "LearningArticle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LearningState" ADD CONSTRAINT "LearningState_progress_check" CHECK ("progress" IN (0, 50, 100));
