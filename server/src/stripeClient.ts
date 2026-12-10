/**
 * Thin Stripe SDK wrapper. Real client when STRIPE_SECRET_KEY is set;
 * injectable mock for tests (no network, no real keys).
 */
import Stripe from 'stripe'

export type StripeClient = Stripe

let mockClient: StripeClient | null = null
let cached: StripeClient | null | undefined

/** Test helper — inject a mock Stripe instance (or null to clear). */
export function setStripeMock(client: StripeClient | null) {
  mockClient = client
  cached = undefined
}

export function getStripeSecretKey(): string | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim()
  return key || null
}

export function getStripeWebhookSecret(): string | null {
  const key = process.env.STRIPE_WEBHOOK_SECRET?.trim()
  return key || null
}

export function getStripePriceIdMonthly(): string | null {
  const id = process.env.STRIPE_PRICE_ID_MONTHLY?.trim()
  return id || null
}

/** Returns null when no secret key and no mock (billing unavailable). */
export function getStripe(): StripeClient | null {
  if (mockClient) return mockClient
  if (cached !== undefined) return cached
  const key = getStripeSecretKey()
  if (!key) {
    cached = null
    return null
  }
  cached = new Stripe(key, {
    apiVersion: '2025-02-24.acacia',
    typescript: true,
  })
  return cached
}

export function constructStripeEvent(
  rawBody: string | Buffer,
  signature: string,
  webhookSecret: string,
): Stripe.Event {
  return Stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
}

/** Build a signed Stripe-Signature header for tests (no network). */
export function generateTestWebhookHeader(
  payload: string,
  secret: string,
): string {
  return Stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
  })
}

export { Stripe }
