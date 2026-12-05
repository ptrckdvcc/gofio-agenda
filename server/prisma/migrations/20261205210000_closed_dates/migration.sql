-- Owner holiday / closed days for customer booking.
-- Preview and Production share Neon: additive-only, preserves existing rows.

ALTER TABLE "Business"
  ADD COLUMN IF NOT EXISTS "closedDates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
