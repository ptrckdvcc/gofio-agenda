-- Split owner login onto GofioUser (name + WhatsApp phone + password).
-- Safe on empty DB and already-migrated DB. Preview and Production.

CREATE TABLE IF NOT EXISTS "GofioUser" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "phoneVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GofioUser_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GofioUser_phone_key" ON "GofioUser"("phone");

ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "ownerUserId" TEXT;

-- Backfill one GofioUser per existing business phone. Skip phones already present.
INSERT INTO "GofioUser" ("id", "name", "phone", "passwordHash", "phoneVerifiedAt", "createdAt", "updatedAt")
SELECT
    'usr_' || b."id",
    COALESCE(NULLIF(BTRIM(b."ownerName"), ''), b."name"),
    b."phone",
    b."passwordHash",
    b."phoneVerifiedAt",
    b."createdAt",
    CURRENT_TIMESTAMP
FROM "Business" b
WHERE NOT EXISTS (
    SELECT 1 FROM "GofioUser" u WHERE u."phone" = b."phone"
);

UPDATE "Business" b
SET "ownerUserId" = u."id"
FROM "GofioUser" u
WHERE b."ownerUserId" IS NULL
  AND u."phone" = b."phone";

CREATE INDEX IF NOT EXISTS "Business_ownerUserId_idx" ON "Business"("ownerUserId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Business_ownerUserId_fkey'
  ) THEN
    ALTER TABLE "Business"
      ADD CONSTRAINT "Business_ownerUserId_fkey"
      FOREIGN KEY ("ownerUserId") REFERENCES "GofioUser"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
