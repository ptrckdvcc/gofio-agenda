-- Specialist profile photo URL (Vercel Blob public URL, or data URL fallback without token).
-- Safe on empty DB and already-migrated DB.

ALTER TABLE "Specialist" ADD COLUMN IF NOT EXISTS "photoUrl" TEXT;
