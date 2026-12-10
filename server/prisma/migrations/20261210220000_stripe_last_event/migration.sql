-- Track last applied Stripe event.created so older out-of-order webhooks cannot revive billing.
ALTER TABLE "Business" ADD COLUMN IF NOT EXISTS "stripeLastEventCreated" INTEGER;
