/**
 * paymentsOpen gate — flag ∧ Stripe secret ∧ webhook secret ∧ monthly price id.
 * Closed by default. Missing any key → paymentsOpen false (status + payments-open).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  getStripePriceIdMonthly,
  getStripeSecretKey,
  getStripeWebhookSecret,
} from './stripeClient.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

type Indexation = {
  paymentsOpen?: boolean
}

/** Closed-copy for UI / 403 — keep «Escríbenos» (contact, not auto-open). */
export const PAYMENTS_SOON_ES =
  'Muy pronto. ¿Quieres seguir? Escríbenos'

function readIndexation(): Indexation | null {
  const candidates = [
    path.resolve(process.cwd(), 'landing/indexation.json'),
    path.resolve(process.cwd(), '../landing/indexation.json'),
    path.resolve(__dirname, '../../../landing/indexation.json'),
    path.resolve(__dirname, '../../landing/indexation.json'),
  ]
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue
      return JSON.parse(fs.readFileSync(file, 'utf8')) as Indexation
    } catch {
      /* try next */
    }
  }
  return null
}

/** Raw flag from env or indexation (ignores Stripe keys). */
export function isPaymentsFlagOpen(): boolean {
  const env = process.env.PAYMENTS_OPEN?.trim().toLowerCase()
  if (env === 'true' || env === '1') return true
  if (env === 'false' || env === '0') return false
  const json = readIndexation()
  return json?.paymentsOpen === true
}

export function stripeBillingKeysReady(): boolean {
  return Boolean(
    getStripeSecretKey() &&
      getStripeWebhookSecret() &&
      getStripePriceIdMonthly(),
  )
}

/**
 * Self-service Stripe Checkout / Portal allowed only when the flag is on
 * AND secret key + webhook secret + monthly price id are all present.
 */
export function isPaymentsOpen(): boolean {
  return isPaymentsFlagOpen() && stripeBillingKeysReady()
}

export function paymentsClosedPayload() {
  return {
    error: 'Payments closed',
    code: 'PAYMENTS_CLOSED' as const,
    message: PAYMENTS_SOON_ES,
  }
}

export function isStripeTaxEnabled(): boolean {
  const env = process.env.STRIPE_TAX_ENABLED?.trim().toLowerCase()
  return env === 'true' || env === '1'
}
