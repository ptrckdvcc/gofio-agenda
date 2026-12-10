/**
 * Stripe Billing: Checkout subscription, Customer Portal, webhook provisioning.
 * App trial stays card-free; Checkout starts (or resumes) paid subscription.
 */
import type Stripe from 'stripe'
import { prisma } from './prisma.js'
import {
  isPaymentsOpen,
  isStripeTaxEnabled,
  paymentsClosedPayload,
} from './paymentsOpen.js'
import { priceMonthlyEur } from './companyPrice.js'
import {
  constructStripeEvent,
  getStripe,
  getStripePriceIdMonthly,
  getStripeWebhookSecret,
} from './stripeClient.js'

export const BILLING_UNAVAILABLE_ES =
  'La facturación no está configurada. Inténtalo más tarde.'
export const BILLING_DEMO_ES = 'La demo no admite pagos reales.'
export const BILLING_NO_CUSTOMER_ES =
  'Aún no hay una suscripción. Activa el plan primero.'

const READ_ONLY_STATUSES = new Set(['paused', 'canceled'])

/** True when owner mutations + public booking should be blocked. */
export function isBillingReadOnly(status: string | null | undefined): boolean {
  return READ_ONLY_STATUSES.has(status || '')
}

/** Map Stripe subscription.status → Business.status. */
export function mapSubscriptionStatus(
  stripeStatus: string | null | undefined,
): 'active' | 'past_due' | 'canceled' | null {
  switch (stripeStatus) {
    case 'active':
    case 'trialing':
      return 'active'
    case 'past_due':
      return 'past_due'
    case 'canceled':
    case 'unpaid':
    case 'incomplete_expired':
      return 'canceled'
    case 'incomplete':
    case 'paused':
      // Keep prior app status until Checkout completes / payment method added.
      return null
    default:
      return null
  }
}

function appBaseUrl(): string {
  const fromEnv =
    process.env.APP_BASE_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (fromEnv) {
    const withProto = fromEnv.startsWith('http')
      ? fromEnv
      : `https://${fromEnv}`
    return withProto.replace(/\/$/, '')
  }
  if (process.env.VERCEL_URL?.trim()) {
    return `https://${process.env.VERCEL_URL.trim().replace(/\/$/, '')}`
  }
  return 'http://127.0.0.1:5173'
}

function checkoutUrls() {
  const base = appBaseUrl()
  return {
    successUrl: `${base}/app/?billing=success`,
    cancelUrl: `${base}/app/?billing=cancel`,
    portalReturnUrl: `${base}/app/?billing=portal`,
  }
}

/**
 * Stripe Tax ID type for Spanish NIF/CIF.
 * Stripe only exposes `es_cif` (covers NIF and CIF); there is no `es_nif`.
 */
export function stripeTaxIdTypeForNif(_nif: string): 'es_cif' {
  return 'es_cif'
}

export function billingStatusPayload(business: {
  status: string
  trialEndsAt: Date | null
  stripeCustomerId: string | null
  stripeSubscriptionId: string | null
  isDemo: boolean
}) {
  return {
    paymentsOpen: isPaymentsOpen(),
    status: business.status,
    trialEndsAt: business.trialEndsAt
      ? business.trialEndsAt.toISOString()
      : null,
    hasStripeCustomer: Boolean(business.stripeCustomerId),
    hasSubscription: Boolean(business.stripeSubscriptionId),
    priceMonthlyEur: priceMonthlyEur(),
    taxEnabled: isStripeTaxEnabled(),
    isDemo: business.isDemo,
  }
}

async function ensureStripeCustomer(business: {
  id: string
  email: string | null
  name: string
  nif: string | null
  stripeCustomerId: string | null
}): Promise<string> {
  const stripe = getStripe()
  if (!stripe) throw new Error('STRIPE_UNAVAILABLE')

  if (business.stripeCustomerId) {
    return business.stripeCustomerId
  }

  const customer = await stripe.customers.create({
    email: business.email || undefined,
    name: business.name,
    metadata: { businessId: business.id },
  })

  if (business.nif?.trim()) {
    try {
      await stripe.customers.createTaxId(customer.id, {
        type: stripeTaxIdTypeForNif(business.nif),
        value: business.nif.trim().toUpperCase(),
      })
    } catch {
      // Invalid / unverified NIF must not block Checkout — invoices still show name.
    }
  }

  await prisma.business.update({
    where: { id: business.id },
    data: { stripeCustomerId: customer.id },
  })
  return customer.id
}

export async function createCheckoutSessionForBusiness(businessId: string): Promise<
  | { ok: true; url: string }
  | { ok: false; status: number; body: Record<string, unknown> }
> {
  if (!isPaymentsOpen()) {
    return { ok: false, status: 403, body: paymentsClosedPayload() }
  }

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: {
      id: true,
      email: true,
      name: true,
      nif: true,
      isDemo: true,
      stripeCustomerId: true,
      trialEndsAt: true,
      status: true,
    },
  })
  if (!business) {
    return { ok: false, status: 404, body: { error: 'Business not found' } }
  }
  if (business.isDemo) {
    return {
      ok: false,
      status: 403,
      body: { error: BILLING_DEMO_ES, code: 'BILLING_DEMO' },
    }
  }

  const stripe = getStripe()
  const priceId = getStripePriceIdMonthly()
  if (!stripe || !priceId) {
    return {
      ok: false,
      status: 503,
      body: {
        error: BILLING_UNAVAILABLE_ES,
        code: 'BILLING_UNAVAILABLE',
      },
    }
  }

  let customerId: string
  try {
    customerId = await ensureStripeCustomer(business)
  } catch {
    return {
      ok: false,
      status: 503,
      body: {
        error: BILLING_UNAVAILABLE_ES,
        code: 'BILLING_UNAVAILABLE',
      },
    }
  }

  const urls = checkoutUrls()
  const taxEnabled = isStripeTaxEnabled()
  const nowSec = Math.floor(Date.now() / 1000)
  const trialEndSec =
    business.trialEndsAt && business.trialEndsAt.getTime() > Date.now()
      ? Math.floor(business.trialEndsAt.getTime() / 1000)
      : null

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    client_reference_id: business.id,
    success_url: urls.successUrl,
    cancel_url: urls.cancelUrl,
    line_items: [{ price: priceId, quantity: 1 }],
    tax_id_collection: { enabled: true },
    customer_update: { name: 'auto', address: 'auto' },
    automatic_tax: { enabled: taxEnabled },
    metadata: { businessId: business.id },
    subscription_data: {
      metadata: { businessId: business.id },
      ...(trialEndSec && trialEndSec > nowSec + 60
        ? { trial_end: trialEndSec }
        : {}),
    },
  })

  if (!session.url) {
    return {
      ok: false,
      status: 502,
      body: { error: BILLING_UNAVAILABLE_ES, code: 'BILLING_UNAVAILABLE' },
    }
  }
  return { ok: true, url: session.url }
}

export async function createPortalSessionForBusiness(businessId: string): Promise<
  | { ok: true; url: string }
  | { ok: false; status: number; body: Record<string, unknown> }
> {
  if (!isPaymentsOpen()) {
    return { ok: false, status: 403, body: paymentsClosedPayload() }
  }

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: {
      id: true,
      isDemo: true,
      stripeCustomerId: true,
    },
  })
  if (!business) {
    return { ok: false, status: 404, body: { error: 'Business not found' } }
  }
  if (business.isDemo) {
    return {
      ok: false,
      status: 403,
      body: { error: BILLING_DEMO_ES, code: 'BILLING_DEMO' },
    }
  }
  if (!business.stripeCustomerId) {
    return {
      ok: false,
      status: 409,
      body: { error: BILLING_NO_CUSTOMER_ES, code: 'BILLING_NO_CUSTOMER' },
    }
  }

  const stripe = getStripe()
  if (!stripe) {
    return {
      ok: false,
      status: 503,
      body: {
        error: BILLING_UNAVAILABLE_ES,
        code: 'BILLING_UNAVAILABLE',
      },
    }
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: business.stripeCustomerId,
    return_url: checkoutUrls().portalReturnUrl,
  })
  return { ok: true, url: session.url }
}

async function resolveBusinessIdFromStripe(args: {
  businessId?: string | null
  customerId?: string | null
  subscriptionId?: string | null
}): Promise<string | null> {
  if (args.businessId) {
    const row = await prisma.business.findUnique({
      where: { id: args.businessId },
      select: { id: true },
    })
    if (row) return row.id
  }
  if (args.subscriptionId) {
    const bySub = await prisma.business.findFirst({
      where: { stripeSubscriptionId: args.subscriptionId },
      select: { id: true },
    })
    if (bySub) return bySub.id
  }
  if (args.customerId) {
    const byCust = await prisma.business.findFirst({
      where: { stripeCustomerId: args.customerId },
      select: { id: true },
    })
    if (byCust) return byCust.id
  }
  return null
}

async function applySubscriptionToBusiness(
  businessId: string,
  sub: {
    id: string
    status: string
    customer: string | Stripe.Customer | Stripe.DeletedCustomer | null
  },
) {
  const customerId =
    typeof sub.customer === 'string'
      ? sub.customer
      : sub.customer && !('deleted' in sub.customer && sub.customer.deleted)
        ? sub.customer.id
        : null
  const mapped = mapSubscriptionStatus(sub.status)
  const data: {
    stripeSubscriptionId: string
    stripeCustomerId?: string
    status?: string
    pausedAt?: Date | null
  } = {
    stripeSubscriptionId: sub.id,
  }
  if (customerId) data.stripeCustomerId = customerId
  if (mapped) {
    data.status = mapped
    if (mapped === 'active' || mapped === 'past_due') {
      data.pausedAt = null
    } else if (mapped === 'canceled') {
      data.pausedAt = new Date()
    }
  }
  await prisma.business.update({
    where: { id: businessId },
    data,
  })
}

export async function processStripeEvent(event: Stripe.Event): Promise<{
  handled: boolean
  duplicate?: boolean
}> {
  try {
    await prisma.stripeEvent.create({
      data: { id: event.id, type: event.type },
    })
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: string }).code)
        : ''
    if (code === 'P2002') {
      return { handled: true, duplicate: true }
    }
    throw err
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      if (session.mode !== 'subscription') break
      const businessId =
        session.client_reference_id ||
        session.metadata?.businessId ||
        null
      const customerId =
        typeof session.customer === 'string'
          ? session.customer
          : session.customer?.id || null
      const subscriptionId =
        typeof session.subscription === 'string'
          ? session.subscription
          : session.subscription?.id || null
      const id = await resolveBusinessIdFromStripe({
        businessId,
        customerId,
        subscriptionId,
      })
      if (!id) break
      const data: {
        status: string
        pausedAt: null
        stripeCustomerId?: string
        stripeSubscriptionId?: string
      } = {
        status: 'active',
        pausedAt: null,
      }
      if (customerId) data.stripeCustomerId = customerId
      if (subscriptionId) data.stripeSubscriptionId = subscriptionId
      await prisma.business.update({ where: { id }, data })
      break
    }
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription
      const businessId = sub.metadata?.businessId || null
      const customerId =
        typeof sub.customer === 'string' ? sub.customer : sub.customer?.id
      const id = await resolveBusinessIdFromStripe({
        businessId,
        customerId,
        subscriptionId: sub.id,
      })
      if (!id) break
      if (event.type === 'customer.subscription.deleted') {
        await prisma.business.update({
          where: { id },
          data: {
            status: 'canceled',
            pausedAt: new Date(),
            stripeSubscriptionId: sub.id,
            ...(customerId ? { stripeCustomerId: customerId } : {}),
          },
        })
      } else {
        await applySubscriptionToBusiness(id, sub)
      }
      break
    }
    case 'invoice.paid':
    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice
      const customerId =
        typeof invoice.customer === 'string'
          ? invoice.customer
          : invoice.customer?.id || null
      const subscriptionId =
        typeof invoice.subscription === 'string'
          ? invoice.subscription
          : invoice.subscription?.id || null
      const id = await resolveBusinessIdFromStripe({
        customerId,
        subscriptionId,
      })
      if (!id) break
      if (event.type === 'invoice.paid' && subscriptionId) {
        const current = await prisma.business.findUnique({
          where: { id },
          select: { status: true },
        })
        if (
          current &&
          (current.status === 'past_due' ||
            current.status === 'paused' ||
            current.status === 'canceled' ||
            current.status === 'trial')
        ) {
          await prisma.business.update({
            where: { id },
            data: {
              status: 'active',
              pausedAt: null,
              stripeSubscriptionId: subscriptionId,
              ...(customerId ? { stripeCustomerId: customerId } : {}),
            },
          })
        }
      }
      if (event.type === 'invoice.payment_failed') {
        await prisma.business.update({
          where: { id },
          data: {
            status: 'past_due',
            ...(subscriptionId
              ? { stripeSubscriptionId: subscriptionId }
              : {}),
            ...(customerId ? { stripeCustomerId: customerId } : {}),
          },
        })
      }
      break
    }
    default:
      break
  }

  return { handled: true }
}

export async function handleStripeWebhook(
  rawBody: Buffer | string,
  signature: string | undefined,
): Promise<
  | { ok: true; duplicate?: boolean }
  | { ok: false; status: number; body: Record<string, unknown> }
> {
  const secret = getStripeWebhookSecret()
  if (!secret) {
    return {
      ok: false,
      status: 503,
      body: {
        error: BILLING_UNAVAILABLE_ES,
        code: 'BILLING_UNAVAILABLE',
      },
    }
  }
  if (!signature) {
    return {
      ok: false,
      status: 400,
      body: { error: 'Missing Stripe-Signature', code: 'STRIPE_SIG_MISSING' },
    }
  }

  let event: Stripe.Event
  try {
    event = constructStripeEvent(rawBody, signature, secret)
  } catch {
    return {
      ok: false,
      status: 400,
      body: {
        error: 'Invalid Stripe signature',
        code: 'STRIPE_SIG_INVALID',
      },
    }
  }

  const result = await processStripeEvent(event)
  return { ok: true, duplicate: result.duplicate }
}
