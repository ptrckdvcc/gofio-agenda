-- Owner walk-ins may omit phone and have no Customer row.
-- Preview and Production share Neon: additive-only, preserves existing rows.

ALTER TABLE "Appointment" ALTER COLUMN "customerId" DROP NOT NULL;
ALTER TABLE "Appointment" ALTER COLUMN "customerPhone" SET DEFAULT '';
