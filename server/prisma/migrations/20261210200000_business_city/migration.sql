-- Additive: city for registro signup (empty string on existing rows).
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "city" TEXT NOT NULL DEFAULT '';
