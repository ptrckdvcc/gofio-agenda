-- Always-closed weekdays (JS getDay 0=Sun … 6=Sat) plus per-date open exceptions.
-- Preview and Production share Neon: additive-only, preserves existing rows.

ALTER TABLE "Business"
  ADD COLUMN IF NOT EXISTS "closedWeekdays" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];

ALTER TABLE "Business"
  ADD COLUMN IF NOT EXISTS "openDates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
