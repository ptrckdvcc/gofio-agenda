/**
 * Monthly plan price from landing/company.json (single marketing source).
 * Do not invent amounts — keep in sync with landing copy.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

type Company = {
  priceMonthlyEur?: number
  maxProfessionals?: number
}

const FALLBACK_EUR = 29
const FALLBACK_MAX_PROS = 5

function readCompany(): Company | null {
  const candidates = [
    path.resolve(process.cwd(), 'landing/company.json'),
    path.resolve(process.cwd(), '../landing/company.json'),
    path.resolve(process.cwd(), 'public/landing/company.json'),
    path.resolve(__dirname, '../../../landing/company.json'),
    path.resolve(__dirname, '../../landing/company.json'),
  ]
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue
      return JSON.parse(fs.readFileSync(file, 'utf8')) as Company
    } catch {
      /* try next */
    }
  }
  return null
}

export function priceMonthlyEur(): number {
  const n = readCompany()?.priceMonthlyEur
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : FALLBACK_EUR
}

export function priceMonthlyCents(): number {
  return Math.round(priceMonthlyEur() * 100)
}

export function maxProfessionalsFromCompany(): number {
  const n = readCompany()?.maxProfessionals
  return typeof n === 'number' && Number.isFinite(n) && n > 0
    ? Math.trunc(n)
    : FALLBACK_MAX_PROS
}

/** Stripe product lookup_key — used by ensure-products script. */
export const STRIPE_PRICE_LOOKUP_KEY = 'agenda_monthly'
