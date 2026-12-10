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

async function findOrCreateProduct(stripe: Stripe, eur: number) {
  const byMeta = await stripe.products.search({
    query: `metadata["lookup"]:"${STRIPE_PRICE_LOOKUP_KEY}"`,
    limit: 1,
  }).catch(() => null)
  if (byMeta?.data[0]) return byMeta.data[0]

  const listed = await stripe.products.list({ active: true, limit: 100 })
  const named = listed.data.find(
    (p) =>
      p.metadata?.lookup === STRIPE_PRICE_LOOKUP_KEY ||
      p.name?.toLowerCase() === 'agenda',
  )
  if (named) return named

  return stripe.products.create({
    name: 'agenda',
    description: `Agenda — hasta 5 profesionales · ${eur} €/mes (IGIC no incluido)`,
    metadata: { app: 'gofio-agenda', lookup: STRIPE_PRICE_LOOKUP_KEY },
  })
}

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

  const product = await findOrCreateProduct(stripe, eur)

  let price: Stripe.Price
  try {
    price = await stripe.prices.create({
      product: product.id,
      currency: 'eur',
      unit_amount: unitAmount,
      recurring: { interval: 'month' },
      lookup_key: STRIPE_PRICE_LOOKUP_KEY,
      metadata: { app: 'gofio-agenda' },
    })
  } catch (err) {
    console.error('price create failed; reusing product and looking up price', err)
    const retry = await stripe.prices.list({
      product: product.id,
      active: true,
      limit: 10,
    })
    const match =
      retry.data.find((p) => p.lookup_key === STRIPE_PRICE_LOOKUP_KEY) ||
      retry.data.find(
        (p) =>
          p.currency === 'eur' &&
          p.unit_amount === unitAmount &&
          p.recurring?.interval === 'month',
      )
    if (!match) throw err
    price = match
    console.log('Reused existing price on product after create failure:')
  }

  console.log('Product + price ready:')
  console.log(`  product=${product.id}`)
  console.log(`  STRIPE_PRICE_ID_MONTHLY=${price.id}`)
  console.log(`  amount=${unitAmount} eur / month (from company.json ${eur} EUR)`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
