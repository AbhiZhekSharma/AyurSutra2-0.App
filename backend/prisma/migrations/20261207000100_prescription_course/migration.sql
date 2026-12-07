ALTER TABLE "Prescription"
  ADD COLUMN "courseStart" TIMESTAMPTZ(3),
  ADD COLUMN "courseEnd" TIMESTAMPTZ(3),
  ADD CONSTRAINT "Prescription_course_interval" CHECK (
    ("courseStart" IS NULL AND "courseEnd" IS NULL) OR
    ("courseStart" IS NOT NULL AND "courseEnd" IS NOT NULL AND "courseStart" < "courseEnd")
  );
