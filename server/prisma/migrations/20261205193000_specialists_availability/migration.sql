-- Specialists + biweekly availability + specialist-scoped appointment slots.
-- Preview and Production share Neon: additive-only, preserves existing rows.

-- Business-level biweekly template (null → derived from openingHours at runtime).
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "availability" JSONB;

-- Specialists (name only + optional availability template).
CREATE TABLE IF NOT EXISTS "Specialist" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "availability" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Specialist_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Specialist_businessId_sortOrder_idx"
  ON "Specialist"("businessId", "sortOrder");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Specialist_businessId_fkey'
  ) THEN
    ALTER TABLE "Specialist"
      ADD CONSTRAINT "Specialist_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "Business"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Appointments may target a specialist.
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "specialistId" TEXT;

CREATE INDEX IF NOT EXISTS "Appointment_specialistId_date_idx"
  ON "Appointment"("specialistId", "date");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Appointment_specialistId_fkey'
  ) THEN
    ALTER TABLE "Appointment"
      ADD CONSTRAINT "Appointment_specialistId_fkey"
      FOREIGN KEY ("specialistId") REFERENCES "Specialist"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Replace single business-wide unique slot with partial uniques:
-- business-level (no specialist) and per-specialist.
ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "Appointment_businessId_date_time_key";
DROP INDEX IF EXISTS "Appointment_businessId_date_time_key";

CREATE UNIQUE INDEX IF NOT EXISTS "Appointment_business_slot_key"
  ON "Appointment"("businessId", "date", "time")
  WHERE "specialistId" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "Appointment_specialist_slot_key"
  ON "Appointment"("businessId", "specialistId", "date", "time")
  WHERE "specialistId" IS NOT NULL;
