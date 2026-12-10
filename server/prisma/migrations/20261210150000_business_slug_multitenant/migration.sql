-- AlterTable: additive multi-tenant fields (empty DB + already-migrated DB safe)
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "slug" TEXT;
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "isDemo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'active';
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "trialEndsAt" TIMESTAMP(3);
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "email" TEXT;

-- Studio Teal production/demo row → reserved slug
UPDATE "Business"
SET "slug" = 'studio-teal'
WHERE "slug" IS NULL AND (name = 'Studio Teal' OR phone = '34624995407');

-- Remaining rows: slugify name (ASCII-ish), fall back to id fragment
UPDATE "Business"
SET "slug" = trim(both '-' from lower(regexp_replace(coalesce(nullif(trim(name), ''), 'business'), '[^a-zA-Z0-9]+', '-', 'g')))
WHERE "slug" IS NULL OR "slug" = '';

UPDATE "Business"
SET "slug" = 'biz-' || substr(id, 1, 8)
WHERE "slug" IS NULL OR "slug" = '';

-- Disambiguate collisions (keep one row per slug; suffix others)
WITH ranked AS (
  SELECT id, "slug",
    ROW_NUMBER() OVER (PARTITION BY "slug" ORDER BY "createdAt" ASC, id ASC) AS rn
  FROM "Business"
)
UPDATE "Business" b
SET "slug" = b."slug" || '-' || substr(b.id, 1, 6)
FROM ranked r
WHERE b.id = r.id AND r.rn > 1;

ALTER TABLE "Business" ALTER COLUMN "slug" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "Business_slug_key" ON "Business"("slug");
