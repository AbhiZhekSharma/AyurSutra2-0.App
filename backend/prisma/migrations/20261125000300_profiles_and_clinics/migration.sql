BEGIN;

ALTER TYPE "AuditAction" ADD VALUE 'CLINIC_CONFIGURED';
ALTER TYPE "AuditAction" ADD VALUE 'THERAPY_TYPE_CONFIGURED';
ALTER TYPE "AuditAction" ADD VALUE 'DOCTOR_CLINIC_CHANGED';

CREATE TYPE "PanchakarmaPhase" AS ENUM ('PURVAKARMA', 'PRADHANAKARMA', 'PASCHATKARMA');

CREATE TABLE "PatientProfile" (
    "userId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL,
    "phone" TEXT,
    CONSTRAINT "PatientProfile_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "PatientProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Clinic" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL,
    CONSTRAINT "Clinic_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DoctorProfile" (
    "userId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "credentialReference" TEXT,
    "specializations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "bio" TEXT,
    "clinicId" TEXT,
    "consultationMinutes" INTEGER NOT NULL DEFAULT 30,
    "consultationFeeMinor" INTEGER,
    "consultationFeeCurrency" TEXT,
    CONSTRAINT "DoctorProfile_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "DoctorProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DoctorProfile_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "DoctorProfile_duration_valid" CHECK ("consultationMinutes" BETWEEN 15 AND 240),
    CONSTRAINT "DoctorProfile_fee_valid" CHECK (
        ("consultationFeeMinor" IS NULL AND "consultationFeeCurrency" IS NULL) OR
        ("consultationFeeMinor" IS NOT NULL AND "consultationFeeMinor" >= 0 AND
         "consultationFeeCurrency" IS NOT NULL AND "consultationFeeCurrency" ~ '^[A-Z]{3}$')
    )
);

CREATE TABLE "ClinicRoom" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "ClinicRoom_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClinicRoom_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ClinicResource" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "ClinicResource_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClinicResource_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "TherapyType" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phase" "PanchakarmaPhase" NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    CONSTRAINT "TherapyType_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TherapyType_duration_valid" CHECK ("durationMinutes" BETWEEN 1 AND 720)
);

CREATE INDEX "DoctorProfile_clinicId_idx" ON "DoctorProfile"("clinicId");
CREATE UNIQUE INDEX "ClinicRoom_clinicId_name_key" ON "ClinicRoom"("clinicId", "name");
CREATE UNIQUE INDEX "ClinicResource_clinicId_name_key" ON "ClinicResource"("clinicId", "name");
CREATE UNIQUE INDEX "TherapyType_phase_name_key" ON "TherapyType"("phase", "name");

COMMIT;
