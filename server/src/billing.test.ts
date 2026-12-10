/**
 * Stripe Billing regressions — mock Stripe client; no real keys / network.
 * Run via `npm test` (API on DEMO_TEST_BASE for HTTP gate + webhook signature).
 */
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { signToken } from './auth.js'
import {
  createCheckoutSessionForBusiness,
  createPortalSessionForBusiness,
  handleStripeWebhook,
  isBillingReadOnly,
  mapSubscriptionStatus,
  processStripeEvent,
  stripeTaxIdTypeForNif,
} from './billing.js'
import { priceMonthlyEur } from './companyPrice.js'
import {
  isPaymentsOpen,
  PAYMENTS_SOON_ES,
  paymentsClosedPayload,
} from './paymentsOpen.js'
import { prisma } from './prisma.js'
import {
  generateTestWebhookHeader,
  setStripeMock,
  Stripe,
} from './stripeClient.js'

const base = process.env.DEMO_TEST_BASE || 'http://127.0.0.1:3001'
const WEBHOOK_SECRET =
  process.env.STRIPE_WEBHOOK_SECRET?.trim() || 'whsec_ci_test_secret'

async function json(
  path: string,
  init: RequestInit & { token?: string } = {},
) {
  const headers = new Headers(init.headers)
  if (!(init.body instanceof Buffer) && init.method !== 'GET') {
    headers.set('content-type', 'application/json')
  }
  if (init.token) headers.set('authorization', `Bearer ${init.token}`)
  const res = await fetch(base + path, { ...init, headers })
  const body = await res.json().catch(() => ({}))
  return { status: res.status, body }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

async function main() {
  assert(priceMonthlyEur() === 29, 'landing price must stay 29 EUR')
  assert(mapSubscriptionStatus('active') === 'active', 'active map')
  assert(mapSubscriptionStatus('trialing') === 'active', 'trialing→active')
  assert(mapSubscriptionStatus('past_due') === 'past_due', 'past_due map')
  assert(mapSubscriptionStatus('canceled') === 'canceled', 'canceled map')
  assert(mapSubscriptionStatus('unpaid') === 'canceled', 'unpaid→canceled')
  assert(isBillingReadOnly('paused'), 'paused read-only')
  assert(isBillingReadOnly('canceled'), 'canceled read-only')
  assert(!isBillingReadOnly('active'), 'active writable')
  assert(!isBillingReadOnly('past_due'), 'past_due still writable')
  assert(stripeTaxIdTypeForNif('12345678Z') === 'es_cif', 'NIF→es_cif')
  assert(stripeTaxIdTypeForNif('B12345678') === 'es_cif', 'CIF type')
  assert(paymentsClosedPayload().message === PAYMENTS_SOON_ES, 'closed copy')

  // Default: payments closed (CI leaves PAYMENTS_OPEN unset / false).
  const prevPay = process.env.PAYMENTS_OPEN
  process.env.PAYMENTS_OPEN = 'false'
  assert(!isPaymentsOpen(), 'payments closed by default in this assert')
  process.env.PAYMENTS_OPEN = 'true'
  assert(isPaymentsOpen(), 'PAYMENTS_OPEN=true opens')
  process.env.PAYMENTS_OPEN = prevPay

  const suffix = uniqueSuffix()
  const phone = `34900${suffix.slice(0, 8)}`.slice(0, 12)
  const business = await prisma.business.create({
    data: {
      name: `Billing Test ${suffix}`,
      slug: `billing-${suffix}`,
      category: 'test',
      services: [],
      phone,
      passwordHash: await bcrypt.hash('test-pass-billing', 10),
      status: 'trial',
      trialEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      email: `billing-${suffix}@example.com`,
      nif: `X${suffix.slice(0, 7)}Z`.slice(0, 9).toUpperCase(),
      ownerName: 'Billing Owner',
    },
  })
  const token = signToken({
    role: 'business',
    businessId: business.id,
    phone: business.phone,
    name: business.name,
  })

  // HTTP: payments closed → 403 (server env typically closed).
  const closedCheckout = await json('/api/billing/checkout', {
    method: 'POST',
    token,
    body: '{}',
  })
  if (!isPaymentsOpen()) {
    assert(closedCheckout.status === 403, `checkout closed ${closedCheckout.status}`)
    assert(
      closedCheckout.body.code === 'PAYMENTS_CLOSED',
      'expected PAYMENTS_CLOSED',
    )
  }

  const statusRes = await json('/api/billing/status', { token })
  assert(statusRes.status === 200, `billing status ${statusRes.status}`)
  assert(statusRes.body.priceMonthlyEur === 29, 'status price from company.json')
  assert(typeof statusRes.body.paymentsOpen === 'boolean', 'paymentsOpen flag')

  // Webhook: invalid signature → 400.
  const badSig = await fetch(base + '/api/stripe/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'stripe-signature': 't=1,v1=deadbeef',
    },
    body: JSON.stringify({ id: 'evt_bad' }),
  })
  assert(badSig.status === 400, `bad sig ${badSig.status}`)

  // In-process webhook with valid signature + mock-free constructEvent.
  const eventId = `evt_test_${suffix}`
  const payload = JSON.stringify({
    id: eventId,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_test_${suffix}`,
        object: 'checkout.session',
        mode: 'subscription',
        client_reference_id: business.id,
        customer: `cus_test_${suffix}`,
        subscription: `sub_test_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  })
  const header = generateTestWebhookHeader(payload, WEBHOOK_SECRET)
  // Temporarily point construct at our secret via env — handleStripeWebhook reads env.
  const prevSecret = process.env.STRIPE_WEBHOOK_SECRET
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET
  const first = await handleStripeWebhook(Buffer.from(payload), header)
  assert(first.ok, 'webhook should accept signed payload')
  const updated = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(updated.status === 'active', `expected active got ${updated.status}`)
  assert(
    updated.stripeCustomerId === `cus_test_${suffix}`,
    'customer id stored',
  )
  assert(
    updated.stripeSubscriptionId === `sub_test_${suffix}`,
    'subscription id stored',
  )

  // Idempotent replay.
  const second = await handleStripeWebhook(Buffer.from(payload), header)
  assert(second.ok && second.duplicate === true, 'duplicate event ok')

  // past_due via subscription.updated
  await processStripeEvent({
    id: `evt_past_${suffix}`,
    object: 'event',
    type: 'customer.subscription.updated',
    data: {
      object: {
        id: `sub_test_${suffix}`,
        object: 'subscription',
        status: 'past_due',
        customer: `cus_test_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  } as unknown as Stripe.Event)
  const pastDue = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(pastDue.status === 'past_due', `expected past_due got ${pastDue.status}`)

  // canceled
  await processStripeEvent({
    id: `evt_cancel_${suffix}`,
    object: 'event',
    type: 'customer.subscription.deleted',
    data: {
      object: {
        id: `sub_test_${suffix}`,
        object: 'subscription',
        status: 'canceled',
        customer: `cus_test_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  } as unknown as Stripe.Event)
  const canceled = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(canceled.status === 'canceled', `expected canceled got ${canceled.status}`)
  assert(isBillingReadOnly(canceled.status), 'canceled read-only')

  // Mock Checkout path (no network).
  process.env.PAYMENTS_OPEN = 'true'
  process.env.STRIPE_PRICE_ID_MONTHLY = 'price_test_monthly'
  setStripeMock({
    customers: {
      create: async () => ({ id: `cus_mock_${suffix}` }),
      createTaxId: async () => ({ id: 'txi_mock' }),
    },
    checkout: {
      sessions: {
        create: async () => ({
          id: 'cs_mock',
          url: 'https://checkout.stripe.com/c/pay/cs_mock',
        }),
      },
    },
    billingPortal: {
      sessions: {
        create: async () => ({
          id: 'bps_mock',
          url: 'https://billing.stripe.com/p/session/bps_mock',
        }),
      },
    },
  } as unknown as Stripe)

  // Fresh trial business for mock checkout.
  await prisma.business.update({
    where: { id: business.id },
    data: {
      status: 'trial',
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      pausedAt: null,
    },
  })
  const checkout = await createCheckoutSessionForBusiness(business.id)
  assert(checkout.ok === true, 'mock checkout ok')
  if (checkout.ok) {
    assert(
      checkout.url.includes('checkout.stripe.com'),
      'checkout url present',
    )
  }
  const withCustomer = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(
    withCustomer.stripeCustomerId === `cus_mock_${suffix}`,
    'mock customer saved',
  )
  const portal = await createPortalSessionForBusiness(business.id)
  assert(portal.ok === true, 'mock portal ok')

  setStripeMock(null)
  process.env.STRIPE_WEBHOOK_SECRET = prevSecret
  process.env.PAYMENTS_OPEN = prevPay
  delete process.env.STRIPE_PRICE_ID_MONTHLY

  await prisma.stripeEvent.deleteMany({
    where: {
      id: {
        in: [eventId, `evt_past_${suffix}`, `evt_cancel_${suffix}`],
      },
    },
  })
  await prisma.business.delete({ where: { id: business.id } })

  console.log('billing.test.ts: OK')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
