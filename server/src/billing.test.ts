/**
 * Stripe Billing regressions — mock Stripe; no real keys / network.
 * Run via `npm test` (API on DEMO_TEST_BASE for HTTP gate + webhook signature).
 */
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { signToken } from './auth.js'
import {
  checkoutOpensAt,
  createCheckoutSessionForBusiness,
  createPortalSessionForBusiness,
  handleStripeWebhook,
  isBillingReadOnly,
  isCheckoutWindowOpen,
  mapSubscriptionStatus,
  processStripeEvent,
  setBillingTestFailNextHandler,
  stripeTaxIdTypeForNif,
  stripeTrialEndUnix,
  TRIAL_CHECKOUT_LEAD_DAYS,
} from './billing.js'
import { priceMonthlyEur } from './companyPrice.js'
import {
  isPaymentsFlagOpen,
  isPaymentsOpen,
  isStripeTaxEnabled,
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

function snapshotEnv(keys: string[]) {
  const snap: Record<string, string | undefined> = {}
  for (const k of keys) snap[k] = process.env[k]
  return snap
}

function restoreEnv(snap: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(snap)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
}

function setEnvKeys(opts: {
  flag?: boolean
  key?: boolean
  webhook?: boolean
  price?: boolean
}) {
  process.env.PAYMENTS_OPEN = opts.flag ? 'true' : 'false'
  if (opts.key) process.env.STRIPE_SECRET_KEY = 'sk_test_matrix'
  else delete process.env.STRIPE_SECRET_KEY
  if (opts.webhook) process.env.STRIPE_WEBHOOK_SECRET = 'whsec_matrix'
  else delete process.env.STRIPE_WEBHOOK_SECRET
  if (opts.price) process.env.STRIPE_PRICE_ID_MONTHLY = 'price_matrix'
  else delete process.env.STRIPE_PRICE_ID_MONTHLY
}

async function main() {
  assert(priceMonthlyEur() === 29, 'landing price must stay 29 EUR')
  assert(mapSubscriptionStatus('active') === 'active', 'active map')
  assert(mapSubscriptionStatus('trialing') === 'active', 'trialing→active')
  assert(mapSubscriptionStatus('past_due') === 'past_due', 'past_due map')
  assert(mapSubscriptionStatus('canceled') === 'canceled', 'canceled map')
  assert(isBillingReadOnly('paused') && isBillingReadOnly('canceled'), 'ro')
  assert(!isBillingReadOnly('past_due'), 'past_due writable')
  assert(stripeTaxIdTypeForNif('12345678Z') === 'es_cif', 'personal NIF→es_cif')
  assert(stripeTaxIdTypeForNif('B12345678') === 'es_cif', 'CIF→es_cif')
  assert(
    PAYMENTS_SOON_ES === 'Los pagos estarán disponibles muy pronto.',
    'PAYMENTS_SOON_ES copy',
  )
  assert(paymentsClosedPayload().message === PAYMENTS_SOON_ES, 'closed copy')

  // S1 trial_end floor: max(trialEnd, now+48h+10s)
  const nowSec = 1_700_000_000
  const soon = new Date((nowSec + 2 * 3600) * 1000) // +2h
  const far = new Date((nowSec + 10 * 24 * 3600) * 1000)
  assert(
    stripeTrialEndUnix(soon, nowSec) === nowSec + 48 * 3600 + 10,
    'short trial bumped to 48h+10s',
  )
  assert(
    stripeTrialEndUnix(far, nowSec) === Math.floor(far.getTime() / 1000),
    'long trial kept',
  )
  assert(stripeTrialEndUnix(null, nowSec) === null, 'no trial → null')

  assert(TRIAL_CHECKOUT_LEAD_DAYS === 5, 'checkout lead is 5 days')
  const trialEnd = new Date('2026-12-31T12:00:00.000Z')
  const opens = checkoutOpensAt(trialEnd)
  assert(
    opens?.toISOString() === '2026-12-26T12:00:00.000Z',
    'checkout opens 5 days before trial end',
  )
  assert(
    !isCheckoutWindowOpen(
      { status: 'trial', trialEndsAt: trialEnd, isDemo: false },
      new Date('2026-12-25T12:00:00.000Z'),
    ),
    'day 24 of 30 still closed',
  )
  assert(
    isCheckoutWindowOpen(
      { status: 'trial', trialEndsAt: trialEnd, isDemo: false },
      new Date('2026-12-26T12:00:00.000Z'),
    ),
    'day 25 of 30 checkout open',
  )
  assert(
    isCheckoutWindowOpen(
      { status: 'paused', trialEndsAt: trialEnd, isDemo: false },
      new Date('2027-01-02T12:00:00.000Z'),
    ),
    'paused after trial can still checkout',
  )
  assert(
    !isCheckoutWindowOpen(
      { status: 'trial', trialEndsAt: trialEnd, isDemo: true },
      new Date('2026-12-28T12:00:00.000Z'),
    ),
    'demo never checkouts',
  )

  // B1: full matrix flag × key × webhook × price under VERCEL_ENV=production
  const envSnap = snapshotEnv([
    'VERCEL_ENV',
    'PAYMENTS_OPEN',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'STRIPE_PRICE_ID_MONTHLY',
    'STRIPE_TAX_ENABLED',
  ])
  process.env.VERCEL_ENV = 'production'
  delete process.env.STRIPE_TAX_ENABLED
  assert(!isStripeTaxEnabled(), 'tax off by default')

  let openCount = 0
  for (const flag of [false, true]) {
    for (const key of [false, true]) {
      for (const webhook of [false, true]) {
        for (const price of [false, true]) {
          setEnvKeys({ flag, key, webhook, price })
          const expected = flag && key && webhook && price
          assert(
            isPaymentsOpen() === expected,
            `matrix flag=${flag} key=${key} wh=${webhook} price=${price} → ${expected}`,
          )
          if (expected) openCount += 1
          if (!flag) assert(!isPaymentsFlagOpen(), 'flag closed')
        }
      }
    }
  }
  assert(openCount === 1, 'exactly one open cell in 16-matrix')

  process.env.STRIPE_TAX_ENABLED = 'true'
  assert(isStripeTaxEnabled(), 'tax flag on')
  delete process.env.STRIPE_TAX_ENABLED

  // Leave payments closed for HTTP gate tests (CI-like).
  setEnvKeys({ flag: false, key: false, webhook: true, price: false })
  // Keep CI webhook secret for HTTP signature tests against the running server.
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET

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
      // Unique per run — NIF column is unique when set.
      nif: `B${suffix.replace(/[^a-z0-9]/gi, '').slice(0, 7).toUpperCase().padEnd(7, '0')}`,
      ownerName: 'Billing Owner',
    },
  })
  const token = signToken({
    role: 'business',
    businessId: business.id,
    phone: business.phone,
    name: business.name,
  })

  const closedCheckout = await json('/api/billing/checkout', {
    method: 'POST',
    token,
    body: '{}',
  })
  assert(closedCheckout.status === 403, `checkout closed ${closedCheckout.status}`)
  assert(closedCheckout.body.code === 'PAYMENTS_CLOSED', 'PAYMENTS_CLOSED')

  const statusRes = await json('/api/billing/status', { token })
  assert(statusRes.status === 200, `billing status ${statusRes.status}`)
  assert(statusRes.body.paymentsOpen === false, 'status reports paymentsOpen false')
  assert(statusRes.body.priceMonthlyEur === 29, 'status price')

  const openFlag = await json('/api/billing/payments-open')
  assert(openFlag.body.paymentsOpen === false, 'payments-open false without keys')
  assert(
    openFlag.body.message === PAYMENTS_SOON_ES,
    'payments-open soon copy',
  )

  // Missing signature → 400
  const noSig = await fetch(base + '/api/stripe/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'evt_nosig' }),
  })
  assert(noSig.status === 400, `missing sig ${noSig.status}`)

  // Invalid signature → 400
  const badSig = await fetch(base + '/api/stripe/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'stripe-signature': 't=1,v1=deadbeef',
    },
    body: JSON.stringify({ id: 'evt_bad' }),
  })
  assert(badSig.status === 400, `bad sig ${badSig.status}`)

  // In-process signed webhook
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET
  const eventId = `evt_test_${suffix}`
  const payload = JSON.stringify({
    id: eventId,
    object: 'event',
    type: 'checkout.session.completed',
    created: 2_000,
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
  const first = await handleStripeWebhook(Buffer.from(payload), header)
  assert(first.ok, 'webhook accept')
  let row = await prisma.business.findUniqueOrThrow({ where: { id: business.id } })
  assert(row.status === 'active', `active got ${row.status}`)
  assert(row.stripeLastEventCreated === 2_000, 'last event created stored')

  const second = await handleStripeWebhook(Buffer.from(payload), header)
  assert(second.ok && second.duplicate === true, 'duplicate ok')

  // B2: failing handler rolls back StripeEvent; retry succeeds
  setBillingTestFailNextHandler(true)
  let failed = false
  try {
    await processStripeEvent({
      id: `evt_fail_${suffix}`,
      object: 'event',
      type: 'customer.subscription.updated',
      created: 2_100,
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
  } catch {
    failed = true
  }
  assert(failed, 'handler failure throws')
  const orphan = await prisma.stripeEvent.findUnique({
    where: { id: `evt_fail_${suffix}` },
  })
  assert(!orphan, 'StripeEvent rolled back after failure')
  await processStripeEvent({
    id: `evt_fail_${suffix}`,
    object: 'event',
    type: 'customer.subscription.updated',
    created: 2_100,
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
  row = await prisma.business.findUniqueOrThrow({ where: { id: business.id } })
  assert(row.status === 'past_due', `past_due after retry got ${row.status}`)
  assert(row.stripeLastEventCreated === 2_100, 'created advanced')

  // Cancel
  await processStripeEvent({
    id: `evt_cancel_${suffix}`,
    object: 'event',
    type: 'customer.subscription.deleted',
    created: 3_000,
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
  row = await prisma.business.findUniqueOrThrow({ where: { id: business.id } })
  assert(row.status === 'canceled', `canceled got ${row.status}`)

  // B3: older subscription.updated must not revive
  setStripeMock({
    subscriptions: {
      retrieve: async () => ({ id: `sub_test_${suffix}`, status: 'canceled' }),
    },
  } as unknown as Stripe)
  await processStripeEvent({
    id: `evt_stale_upd_${suffix}`,
    object: 'event',
    type: 'customer.subscription.updated',
    created: 2_500, // older than 3000
    data: {
      object: {
        id: `sub_test_${suffix}`,
        object: 'subscription',
        status: 'active',
        customer: `cus_test_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  } as unknown as Stripe.Event)
  row = await prisma.business.findUniqueOrThrow({ where: { id: business.id } })
  assert(row.status === 'canceled', 'stale updated did not revive')

  // B3: older invoice.paid must not revive
  await processStripeEvent({
    id: `evt_stale_paid_${suffix}`,
    object: 'event',
    type: 'invoice.paid',
    created: 2_800,
    data: {
      object: {
        id: `in_stale_${suffix}`,
        object: 'invoice',
        customer: `cus_test_${suffix}`,
        subscription: `sub_test_${suffix}`,
      },
    },
  } as unknown as Stripe.Event)
  row = await prisma.business.findUniqueOrThrow({ where: { id: business.id } })
  assert(row.status === 'canceled', 'stale invoice.paid did not revive')

  // Newer invoice.paid but live sub still canceled → stay canceled
  await processStripeEvent({
    id: `evt_new_paid_${suffix}`,
    object: 'event',
    type: 'invoice.paid',
    created: 4_000,
    data: {
      object: {
        id: `in_new_${suffix}`,
        object: 'invoice',
        customer: `cus_test_${suffix}`,
        subscription: `sub_test_${suffix}`,
      },
    },
  } as unknown as Stripe.Event)
  row = await prisma.business.findUniqueOrThrow({ where: { id: business.id } })
  assert(row.status === 'canceled', 'live canceled blocks invoice.paid revive')

  // Mock checkout path — need all keys for isPaymentsOpen
  setEnvKeys({ flag: true, key: true, webhook: true, price: true })
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET
  let taxIdCalls = 0
  let lastCheckoutTrialEnd: number | undefined
  const expiredSessions: string[] = []
  let checkoutCreateCount = 0
  setStripeMock({
    customers: {
      create: async () => ({ id: `cus_mock_${suffix}` }),
      listTaxIds: async () => ({ data: [] }),
      deleteTaxId: async () => ({}),
      createTaxId: async () => {
        taxIdCalls += 1
        return { id: 'txi_mock' }
      },
    },
    checkout: {
      sessions: {
        expire: async (id: string) => {
          expiredSessions.push(id)
          return { id, status: 'expired' }
        },
        create: async (params: {
          subscription_data?: { trial_end?: number }
          automatic_tax?: { enabled?: boolean }
        }) => {
          checkoutCreateCount += 1
          lastCheckoutTrialEnd = params.subscription_data?.trial_end
          assert(
            params.automatic_tax?.enabled === false,
            'automatic_tax off unless STRIPE_TAX_ENABLED',
          )
          return {
            id: `cs_mock_${checkoutCreateCount}_${suffix}`,
            url: `https://checkout.stripe.com/c/pay/cs_mock_${checkoutCreateCount}`,
          }
        },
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
    subscriptions: {
      retrieve: async () => ({ id: 'sub_x', status: 'active' }),
      cancel: async () => ({ id: 'sub_canceled', status: 'canceled' }),
    },
  } as unknown as Stripe)

  await prisma.business.update({
    where: { id: business.id },
    data: {
      status: 'trial',
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      stripeCheckoutSessionId: null,
      stripeLastEventCreated: null,
      pausedAt: null,
      trialEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  })
  const tooEarly = await createCheckoutSessionForBusiness(business.id)
  assert(tooEarly.ok === false, 'checkout closed before day 25')
  if (!tooEarly.ok) {
    assert(tooEarly.status === 403, 'too early status 403')
    assert(
      tooEarly.body.code === 'BILLING_CHECKOUT_WINDOW',
      'BILLING_CHECKOUT_WINDOW',
    )
  }

  await prisma.business.update({
    where: { id: business.id },
    data: {
      status: 'trial',
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      stripeCheckoutSessionId: null,
      stripeLastEventCreated: null,
      pausedAt: null,
      trialEndsAt: new Date(Date.now() + 2 * 60 * 60 * 1000), // +2h → bump trial_end
    },
  })
  const checkout = await createCheckoutSessionForBusiness(business.id)
  assert(checkout.ok === true, 'mock checkout ok')
  assert(taxIdCalls >= 1, 'createTaxId called (NIF sync)')
  assert(
    typeof lastCheckoutTrialEnd === 'number' &&
      lastCheckoutTrialEnd >= Math.floor(Date.now() / 1000) + 48 * 3600,
    'trial_end respects 48h+10s floor',
  )
  const afterFirst = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(
    afterFirst.stripeCheckoutSessionId === `cs_mock_1_${suffix}`,
    'open checkout session id stored',
  )

  // Double-click: second Checkout expires the previous open session.
  const checkout2 = await createCheckoutSessionForBusiness(business.id)
  assert(checkout2.ok === true, 'second checkout ok')
  assert(
    expiredSessions.includes(`cs_mock_1_${suffix}`),
    'previous open session expired',
  )
  const afterSecond = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(
    afterSecond.stripeCheckoutSessionId === `cs_mock_2_${suffix}`,
    'new open session id stored',
  )

  // Out-of-order completed: C@200 then D@100 → cancel D, no business mutation.
  const canceledSubs: string[] = []
  setStripeMock({
    subscriptions: {
      retrieve: async () => ({ id: 'sub_keep', status: 'active' }),
      cancel: async (id: string) => {
        canceledSubs.push(id)
        return { id, status: 'canceled' }
      },
    },
  } as unknown as Stripe)
  await prisma.business.update({
    where: { id: business.id },
    data: {
      status: 'trial',
      stripeCustomerId: `cus_mock_${suffix}`,
      stripeSubscriptionId: null,
      stripeCheckoutSessionId: `cs_keep_${suffix}`,
      stripeLastEventCreated: null,
      pausedAt: null,
    },
  })
  await processStripeEvent({
    id: `evt_cs_c_${suffix}`,
    object: 'event',
    type: 'checkout.session.completed',
    created: 200,
    data: {
      object: {
        id: `cs_c_${suffix}`,
        object: 'checkout.session',
        mode: 'subscription',
        client_reference_id: business.id,
        customer: `cus_mock_${suffix}`,
        subscription: `sub_c_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  } as unknown as Stripe.Event)
  const afterC = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(afterC.stripeSubscriptionId === `sub_c_${suffix}`, 'C linked')
  assert(afterC.stripeLastEventCreated === 200, 'C created stored')
  assert(afterC.stripeCheckoutSessionId == null, 'C cleared open session')

  const snapBeforeD = {
    status: afterC.status,
    stripeSubscriptionId: afterC.stripeSubscriptionId,
    stripeLastEventCreated: afterC.stripeLastEventCreated,
    stripeCheckoutSessionId: afterC.stripeCheckoutSessionId,
    pausedAt: afterC.pausedAt?.getTime() ?? null,
  }
  const dupOlder = await processStripeEvent({
    id: `evt_cs_d_${suffix}`,
    object: 'event',
    type: 'checkout.session.completed',
    created: 100,
    data: {
      object: {
        id: `cs_d_${suffix}`,
        object: 'checkout.session',
        mode: 'subscription',
        client_reference_id: business.id,
        customer: `cus_mock_${suffix}`,
        subscription: `sub_d_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  } as unknown as Stripe.Event)
  assert(dupOlder.canceledDuplicate === true, 'D canceled as duplicate')
  assert(canceledSubs.includes(`sub_d_${suffix}`), 'D sub canceled')
  const afterD = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(afterD.status === snapBeforeD.status, 'D did not mutate status')
  assert(
    afterD.stripeSubscriptionId === snapBeforeD.stripeSubscriptionId,
    'D did not mutate stripeSubscriptionId',
  )
  assert(
    afterD.stripeLastEventCreated === snapBeforeD.stripeLastEventCreated,
    'D did not mutate stripeLastEventCreated',
  )
  assert(
    afterD.stripeCheckoutSessionId === snapBeforeD.stripeCheckoutSessionId,
    'D did not mutate stripeCheckoutSessionId',
  )

  // K@100 then N@200 (canceled); updated/deleted(N) must not touch K.
  canceledSubs.length = 0
  await prisma.stripeEvent.deleteMany({
    where: {
      id: {
        in: [`evt_cs_c_${suffix}`, `evt_cs_d_${suffix}`],
      },
    },
  })
  await prisma.business.update({
    where: { id: business.id },
    data: {
      status: 'trial',
      stripeCustomerId: `cus_mock_${suffix}`,
      stripeSubscriptionId: null,
      stripeCheckoutSessionId: null,
      stripeLastEventCreated: null,
      pausedAt: null,
    },
  })
  await processStripeEvent({
    id: `evt_cs_k_${suffix}`,
    object: 'event',
    type: 'checkout.session.completed',
    created: 100,
    data: {
      object: {
        id: `cs_k_${suffix}`,
        object: 'checkout.session',
        mode: 'subscription',
        client_reference_id: business.id,
        customer: `cus_mock_${suffix}`,
        subscription: `sub_k_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  } as unknown as Stripe.Event)
  const afterK = await processStripeEvent({
    id: `evt_cs_n_${suffix}`,
    object: 'event',
    type: 'checkout.session.completed',
    created: 200,
    data: {
      object: {
        id: `cs_n_${suffix}`,
        object: 'checkout.session',
        mode: 'subscription',
        client_reference_id: business.id,
        customer: `cus_mock_${suffix}`,
        subscription: `sub_n_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  } as unknown as Stripe.Event)
  assert(afterK.canceledDuplicate === true, 'N canceled as duplicate')
  assert(canceledSubs.includes(`sub_n_${suffix}`), 'N sub canceled')
  const midKN = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(midKN.stripeSubscriptionId === `sub_k_${suffix}`, 'still K after N')
  assert(midKN.status === 'active', 'still active after N')
  assert(midKN.stripeLastEventCreated === 100, 'N did not bump lastEvent')

  const updN = await processStripeEvent({
    id: `evt_upd_n_${suffix}`,
    object: 'event',
    type: 'customer.subscription.updated',
    created: 202,
    data: {
      object: {
        id: `sub_n_${suffix}`,
        object: 'subscription',
        status: 'canceled',
        customer: `cus_mock_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  } as unknown as Stripe.Event)
  assert(updN.ignored === true, 'updated(N) ignored')
  const delN = await processStripeEvent({
    id: `evt_del_n_${suffix}`,
    object: 'event',
    type: 'customer.subscription.deleted',
    created: 203,
    data: {
      object: {
        id: `sub_n_${suffix}`,
        object: 'subscription',
        status: 'canceled',
        customer: `cus_mock_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  } as unknown as Stripe.Event)
  assert(delN.ignored === true, 'deleted(N) ignored')
  const afterKN = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(afterKN.status === 'active', 'stays active after N lifecycle')
  assert(
    afterKN.stripeSubscriptionId === `sub_k_${suffix}`,
    'stays on K after N lifecycle',
  )
  assert(afterKN.stripeLastEventCreated === 100, 'lastEvent still from K')

  // Foreign invoice.paid / payment_failed for N must not touch K.
  const invPaidN = await processStripeEvent({
    id: `evt_inv_paid_n_${suffix}`,
    object: 'event',
    type: 'invoice.paid',
    created: 210,
    data: {
      object: {
        id: `in_n_paid_${suffix}`,
        object: 'invoice',
        customer: `cus_mock_${suffix}`,
        subscription: `sub_n_${suffix}`,
      },
    },
  } as unknown as Stripe.Event)
  assert(invPaidN.ignored === true, 'invoice.paid(N) ignored')
  const invFailN = await processStripeEvent({
    id: `evt_inv_fail_n_${suffix}`,
    object: 'event',
    type: 'invoice.payment_failed',
    created: 211,
    data: {
      object: {
        id: `in_n_fail_${suffix}`,
        object: 'invoice',
        customer: `cus_mock_${suffix}`,
        subscription: `sub_n_${suffix}`,
      },
    },
  } as unknown as Stripe.Event)
  assert(invFailN.ignored === true, 'invoice.payment_failed(N) ignored')
  const afterInvN = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(afterInvN.status === 'active', 'still active after foreign invoices')
  assert(
    afterInvN.stripeSubscriptionId === `sub_k_${suffix}`,
    'still K after foreign invoices',
  )
  assert(afterInvN.stripeLastEventCreated === 100, 'lastEvent untouched by N invoices')

  // Cancel fails after StripeEvent commit → delete event + 500; retry cancels.
  canceledSubs.length = 0
  let cancelAttempts = 0
  setStripeMock({
    subscriptions: {
      cancel: async (id: string) => {
        cancelAttempts += 1
        if (cancelAttempts === 1) throw new Error('cancel boom')
        canceledSubs.push(id)
        return { id, status: 'canceled' }
      },
    },
  } as unknown as Stripe)
  await prisma.business.update({
    where: { id: business.id },
    data: {
      status: 'active',
      stripeCustomerId: `cus_mock_${suffix}`,
      stripeSubscriptionId: `sub_keep_${suffix}`,
      stripeCheckoutSessionId: `cs_retry_${suffix}`,
      stripeLastEventCreated: 5_000,
    },
  })
  const cancelFailPayload = JSON.stringify({
    id: `evt_cancel_fail_${suffix}`,
    object: 'event',
    type: 'checkout.session.completed',
    created: 6_000,
    data: {
      object: {
        id: `cs_retry_${suffix}`,
        object: 'checkout.session',
        mode: 'subscription',
        client_reference_id: business.id,
        customer: `cus_mock_${suffix}`,
        subscription: `sub_retry_new_${suffix}`,
        metadata: { businessId: business.id },
      },
    },
  })
  const cancelFailHeader = generateTestWebhookHeader(
    cancelFailPayload,
    WEBHOOK_SECRET,
  )
  const failWh = await handleStripeWebhook(
    Buffer.from(cancelFailPayload),
    cancelFailHeader,
  )
  assert(failWh.ok === false && failWh.status === 500, 'cancel fail → 500')
  const orphanCancel = await prisma.stripeEvent.findUnique({
    where: { id: `evt_cancel_fail_${suffix}` },
  })
  assert(!orphanCancel, 'StripeEvent deleted after cancel failure')
  const afterFailBiz = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(
    afterFailBiz.stripeSubscriptionId === `sub_keep_${suffix}`,
    'business untouched on cancel fail',
  )
  const retryWh = await handleStripeWebhook(
    Buffer.from(cancelFailPayload),
    cancelFailHeader,
  )
  assert(retryWh.ok === true, 'cancel retry ok')
  assert(
    canceledSubs.includes(`sub_retry_new_${suffix}`),
    'retry canceled duplicate sub',
  )

  // Concurrent Checkout: Promise.all → one open session + one customer linked.
  await prisma.business.update({
    where: { id: business.id },
    data: {
      status: 'trial',
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      stripeCheckoutSessionId: null,
      stripeLastEventCreated: null,
      pausedAt: null,
      trialEndsAt: new Date(Date.now() + 4 * 24 * 3600 * 1000),
    },
  })
  expiredSessions.length = 0
  checkoutCreateCount = 0
  const createdCustomers: string[] = []
  const deletedCustomers: string[] = []
  setStripeMock({
    customers: {
      create: async () => {
        const id = `cus_conc_${createdCustomers.length + 1}_${suffix}`
        createdCustomers.push(id)
        // Stagger creates so both pass the null-customer read.
        await new Promise((r) => setTimeout(r, 15))
        return { id }
      },
      del: async (id: string) => {
        deletedCustomers.push(id)
        return { id, deleted: true }
      },
      listTaxIds: async () => ({ data: [] }),
      createTaxId: async () => ({ id: 'txi' }),
      deleteTaxId: async () => ({}),
    },
    checkout: {
      sessions: {
        expire: async (id: string) => {
          expiredSessions.push(id)
          return { id, status: 'expired' }
        },
        retrieve: async (id: string) => ({
          id,
          url: `https://checkout.stripe.com/c/pay/${id}`,
        }),
        create: async () => {
          checkoutCreateCount += 1
          const id = `cs_conc_${checkoutCreateCount}_${suffix}`
          await new Promise((r) => setTimeout(r, 15))
          return {
            id,
            url: `https://checkout.stripe.com/c/pay/${id}`,
          }
        },
      },
    },
  } as unknown as Stripe)
  const [raceA, raceB] = await Promise.all([
    createCheckoutSessionForBusiness(business.id),
    createCheckoutSessionForBusiness(business.id),
  ])
  assert(raceA.ok === true, 'concurrent A ok')
  assert(raceB.ok === true, 'concurrent B ok')
  const afterRace = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
  })
  assert(afterRace.stripeCustomerId != null, 'one customer linked')
  assert(afterRace.stripeCheckoutSessionId != null, 'one open session')
  assert(
    createdCustomers.includes(afterRace.stripeCustomerId!),
    'linked customer was created',
  )
  if (createdCustomers.length > 1) {
    assert(
      deletedCustomers.length === createdCustomers.length - 1,
      'extra Stripe customers deleted',
    )
    assert(
      !deletedCustomers.includes(afterRace.stripeCustomerId!),
      'winner customer not deleted',
    )
  }
  if (checkoutCreateCount > 1) {
    assert(expiredSessions.length >= 1, 'losing Checkout session expired')
  }

  // S2: already active + subscription → portal / 409, not second checkout
  await prisma.business.update({
    where: { id: business.id },
    data: {
      status: 'active',
      stripeCustomerId: `cus_mock_${suffix}`,
      stripeSubscriptionId: `sub_mock_${suffix}`,
    },
  })
  let checkoutCreates = 0
  setStripeMock({
    customers: {
      listTaxIds: async () => ({ data: [] }),
      createTaxId: async () => ({ id: 'txi' }),
      deleteTaxId: async () => ({}),
    },
    checkout: {
      sessions: {
        create: async () => {
          checkoutCreates += 1
          return { id: 'cs', url: 'https://checkout.stripe.com/c/pay/x' }
        },
      },
    },
    billingPortal: {
      sessions: {
        create: async () => ({
          id: 'bps',
          url: 'https://billing.stripe.com/p/session/x',
        }),
      },
    },
  } as unknown as Stripe)
  const already = await createCheckoutSessionForBusiness(business.id)
  assert(already.ok === true, 'already subscribed → portal url')
  if (already.ok) {
    assert(already.url.includes('billing.stripe.com'), 'portal not checkout')
  }
  assert(checkoutCreates === 0, 'no second Checkout session')

  // Portal create failure → 503 Spanish
  setStripeMock({
    billingPortal: {
      sessions: {
        create: async () => {
          throw new Error('boom')
        },
      },
    },
  } as unknown as Stripe)
  const portalFail = await createPortalSessionForBusiness(business.id)
  assert(portalFail.ok === false && portalFail.status === 503, 'portal 503')
  if (!portalFail.ok) {
    assert(portalFail.body.code === 'BILLING_UNAVAILABLE', 'portal unavailable')
    assert(
      String(portalFail.body.error).includes('facturación'),
      'Spanish unavailable',
    )
  }

  setStripeMock(null)
  restoreEnv(envSnap)

  await prisma.stripeEvent.deleteMany({
    where: {
      id: {
        in: [
          eventId,
          `evt_fail_${suffix}`,
          `evt_cancel_${suffix}`,
          `evt_stale_upd_${suffix}`,
          `evt_stale_paid_${suffix}`,
          `evt_new_paid_${suffix}`,
          `evt_cs_c_${suffix}`,
          `evt_cs_d_${suffix}`,
          `evt_cs_k_${suffix}`,
          `evt_cs_n_${suffix}`,
          `evt_upd_n_${suffix}`,
          `evt_del_n_${suffix}`,
          `evt_inv_paid_n_${suffix}`,
          `evt_inv_fail_n_${suffix}`,
          `evt_cancel_fail_${suffix}`,
        ],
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
