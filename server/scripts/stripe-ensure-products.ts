#!/usr/bin/env npx tsx
/**
 * Idempotent Stripe sandbox catalog setup for Patrick.
 * Creates Product "agenda" + monthly Price matching landing/company.json
 * `priceMonthlyEur` (lookup_key agenda_monthly). Prints STRIPE_PRICE_ID_MONTHLY.
 *
 * Usage (local, with sandbox secret — never commit keys):
 *   STRIPE_SECRET_KEY=sk_test_… npx tsx scripts/stripe-ensure-products.ts
 *
 * Agent CI does not run this against Stripe.
 */
import 'dotenv/config'
import Stripe from 'stripe'
import {
  priceMonthlyCents,
  priceMonthlyEur,
  STRIPE_PRICE_LOOKUP_KEY,
} from '../src/companyPrice.js'

async function main() {
  const key = process.env.STRIPE_SECRET_KEY?.trim()
  if (!key) {
    console.error('Set STRIPE_SECRET_KEY (sandbox) before running.')
    process.exit(1)
  }
  if (!key.startsWith('sk_test_')) {
    console.error('Refusing non-test key. Use a sandbox sk_test_… key only.')
    process.exit(1)
  }

  const stripe = new Stripe(key, { apiVersion: '2025-02-24.acacia' })
  const unitAmount = priceMonthlyCents()
  const eur = priceMonthlyEur()

  const existing = await stripe.prices.list({
    lookup_keys: [STRIPE_PRICE_LOOKUP_KEY],
    active: true,
    limit: 1,
  })
  if (existing.data[0]) {
    const price = existing.data[0]
    console.log('Found existing price:')
    console.log(`  STRIPE_PRICE_ID_MONTHLY=${price.id}`)
    console.log(
      `  amount=${price.unit_amount} ${price.currency} / ${price.recurring?.interval}`,
    )
    if (price.unit_amount !== unitAmount) {
      console.warn(
        `Warning: existing price is ${price.unit_amount} cents; company.json wants ${unitAmount} (${eur} EUR). Create a new price manually if you need to change amount.`,
      )
    }
    return
  }

  const product = await stripe.products.create({
    name: 'agenda',
    description: `Agenda — hasta 5 profesionales · ${eur} €/mes (IGIC no incluido)`,
    metadata: { app: 'gofio-agenda', lookup: STRIPE_PRICE_LOOKUP_KEY },
  })

  const price = await stripe.prices.create({
    product: product.id,
    currency: 'eur',
    unit_amount: unitAmount,
    recurring: { interval: 'month' },
    lookup_key: STRIPE_PRICE_LOOKUP_KEY,
    metadata: { app: 'gofio-agenda' },
  })

  console.log('Created product + price:')
  console.log(`  product=${product.id}`)
  console.log(`  STRIPE_PRICE_ID_MONTHLY=${price.id}`)
  console.log(`  amount=${unitAmount} eur / month (from company.json ${eur} EUR)`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
