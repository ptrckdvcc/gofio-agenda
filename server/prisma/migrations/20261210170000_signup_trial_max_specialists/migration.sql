-- Fase 3: signup/trial fields + maxSpecialists + specialist active flag
-- Safe on empty DB and already-migrated DB (IF NOT EXISTS / defaults).

ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "maxSpecialists" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "ownerName" TEXT;
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "nif" TEXT;
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3);
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "phoneVerifiedAt" TIMESTAMP(3);
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "trialDay23EmailedAt" TIMESTAMP(3);
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "trialExpiredEmailedAt" TIMESTAMP(3);
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "pausedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "Business_nif_key" ON "Business"("nif");
CREATE UNIQUE INDEX IF NOT EXISTS "Business_email_key" ON "Business"("email");

ALTER TABLE "Specialist" ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT true;
