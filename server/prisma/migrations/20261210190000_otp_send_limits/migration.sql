-- Persistent OTP send audit for phone rate limits (3/15min, 10/day).
-- Resends append rows; they do not reset counters.
CREATE TABLE IF NOT EXISTS "OtpSendLog" (
    "id" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtpSendLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "OtpSendLog_purpose_destination_createdAt_idx"
  ON "OtpSendLog"("purpose", "destination", "createdAt");
