/**
 * paymentsOpen gate — landing/indexation.json `paymentsOpen` + env override.
 * Closed by default (like signup). Does not require Stripe keys to report open;
 * checkout/portal still need keys when the flag is true.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

type Indexation = {
  paymentsOpen?: boolean
}

export const PAYMENTS_SOON_ES =
  'Los pagos estarán disponibles muy pronto. ¿Quieres seguir? Escríbenos'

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

/** Self-service Stripe Checkout / Portal allowed. */
export function isPaymentsOpen(): boolean {
  const env = process.env.PAYMENTS_OPEN?.trim().toLowerCase()
  if (env === 'true' || env === '1') return true
  if (env === 'false' || env === '0') return false
  const json = readIndexation()
  return json?.paymentsOpen === true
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
