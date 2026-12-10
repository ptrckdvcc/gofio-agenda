-- Store open Checkout Session so a double-click can expire the previous one.
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "stripeCheckoutSessionId" TEXT;
