/**
 * Stripe Billing: Checkout subscription, Customer Portal, webhook provisioning.
 * App trial stays card-free; Checkout starts (or resumes) paid subscription.
 */
import type { Prisma } from '@prisma/client'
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
export const BILLING_ALREADY_SUBSCRIBED_ES =
  'Ya tienes una suscripción activa. Usa el portal de facturación.'
export const BILLING_CHECKOUT_WINDOW_ES =
  'Podrás activar la suscripción 5 días antes de que termine la prueba.'

/** Owners may start Checkout from this many days before trialEndsAt (day 25 of 30). */
export const TRIAL_CHECKOUT_LEAD_DAYS = 5

const READ_ONLY_STATUSES = new Set(['paused', 'canceled'])

/** Test-only: next processStripeEvent handler throws once (for retry coverage). */
let failNextHandler = false
export function setBillingTestFailNextHandler(value: boolean) {
  failNextHandler = value
}

type Tx = Prisma.TransactionClient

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
 * Stripe customer tax ID type for Spanish identifiers.
 * Stripe only documents `es_cif` = “Spanish NIF number (previously Spanish CIF)” —
 * use it for company CIF **and** personal NIF/DNI (no separate `es_nif` on Customer Tax IDs).
 */
export function stripeTaxIdTypeForNif(nif: string): 'es_cif' {
  void nif
  return 'es_cif'
}

/** Stripe Checkout requires trial_end ≥ now + 48h; add 10s slack. */
export function stripeTrialEndUnix(
  trialEndsAt: Date | null | undefined,
  nowSec = Math.floor(Date.now() / 1000),
): number | null {
  if (!trialEndsAt) return null
  const trialEndSec = Math.floor(trialEndsAt.getTime() / 1000)
  if (trialEndSec <= nowSec) return null
  const minTrialEnd = nowSec + 48 * 3600 + 10
  return Math.max(trialEndSec, minTrialEnd)
}

export function checkoutOpensAt(
  trialEndsAt: Date | null | undefined,
): Date | null {
  if (!trialEndsAt) return null
  return new Date(
    trialEndsAt.getTime() - TRIAL_CHECKOUT_LEAD_DAYS * 24 * 60 * 60 * 1000,
  )
}

/**
 * Checkout is allowed from 5 days before trial end, and after the trial
 * ends (paused / canceled). Days 1–24 of a card-free trial stay closed.
 */
export function isCheckoutWindowOpen(
  business: {
    status: string
    trialEndsAt: Date | null
    isDemo: boolean
  },
  now = new Date(),
): boolean {
  if (business.isDemo) return false
  if (business.status === 'paused' || business.status === 'canceled') {
    return true
  }
  if (business.status !== 'trial') return false
  if (!business.trialEndsAt) return true
  const opensAt = checkoutOpensAt(business.trialEndsAt)
  return Boolean(opensAt && now.getTime() >= opensAt.getTime())
}

export function billingStatusPayload(business: {
  status: string
  trialEndsAt: Date | null
  stripeCustomerId: string | null
  stripeSubscriptionId: string | null
  isDemo: boolean
}) {
  const opensAt = checkoutOpensAt(business.trialEndsAt)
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
    checkoutAvailable: isCheckoutWindowOpen(business),
    checkoutOpensAt: opensAt ? opensAt.toISOString() : null,
  }
}

async function syncCustomerTaxId(
  stripe: Stripe,
  customerId: string,
  nif: string | null | undefined,
): Promise<void> {
  if (!nif?.trim()) return
  const value = nif.trim().toUpperCase()
  const type = stripeTaxIdTypeForNif(value)
  try {
    const existing = await stripe.customers.listTaxIds(customerId, { limit: 20 })
    const match = existing.data.find(
      (t) => t.type === type && t.value?.toUpperCase() === value,
    )
    if (match) return
    for (const t of existing.data.filter((row) => row.type === type)) {
      await stripe.customers.deleteTaxId(customerId, t.id)
    }
    await stripe.customers.createTaxId(customerId, { type, value })
  } catch (err) {
    console.error('stripe tax id sync failed', {
      customerId,
      type,
      error: err instanceof Error ? err.message : String(err),
    })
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
    await syncCustomerTaxId(stripe, business.stripeCustomerId, business.nif)
    return business.stripeCustomerId
  }

  const customer = await stripe.customers.create({
    email: business.email || undefined,
    name: business.name,
    metadata: { businessId: business.id },
  })
  await syncCustomerTaxId(stripe, customer.id, business.nif)

  // CAS: only link if still no customer (concurrent Checkout).
  const linked = await prisma.business.updateMany({
    where: { id: business.id, stripeCustomerId: null },
    data: { stripeCustomerId: customer.id },
  })
  if (linked.count === 0) {
    const fresh = await prisma.business.findUnique({
      where: { id: business.id },
      select: { stripeCustomerId: true },
    })
    try {
      if (stripe.customers.del) {
        await stripe.customers.del(customer.id)
      } else if (
        'delete' in stripe.customers &&
        typeof stripe.customers.delete === 'function'
      ) {
        await stripe.customers.delete(customer.id)
      }
    } catch (delErr) {
      console.error('delete raced Stripe customer failed', {
        businessId: business.id,
        customerId: customer.id,
        error: delErr instanceof Error ? delErr.message : String(delErr),
      })
    }
    if (fresh?.stripeCustomerId) {
      await syncCustomerTaxId(stripe, fresh.stripeCustomerId, business.nif)
      return fresh.stripeCustomerId
    }
  }
  return customer.id
}

/** Sync Business.nif → Stripe Customer tax ids when NIF changes (or on demand). */
export async function syncStripeNifForBusiness(businessId: string): Promise<void> {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { stripeCustomerId: true, nif: true },
  })
  if (!business?.stripeCustomerId) return
  const stripe = getStripe()
  if (!stripe) return
  await syncCustomerTaxId(stripe, business.stripeCustomerId, business.nif)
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
      stripeSubscriptionId: true,
      stripeCheckoutSessionId: true,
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

  // Never open a second subscription while one is active / past_due.
  if (
    business.stripeSubscriptionId &&
    (business.status === 'active' || business.status === 'past_due')
  ) {
    const portal = await createPortalSessionForBusiness(businessId)
    if (portal.ok) return portal
    return {
      ok: false,
      status: 409,
      body: {
        error: BILLING_ALREADY_SUBSCRIBED_ES,
        code: 'BILLING_ALREADY_SUBSCRIBED',
      },
    }
  }

  if (!isCheckoutWindowOpen(business)) {
    const opensAt = checkoutOpensAt(business.trialEndsAt)
    return {
      ok: false,
      status: 403,
      body: {
        error: BILLING_CHECKOUT_WINDOW_ES,
        code: 'BILLING_CHECKOUT_WINDOW',
        checkoutOpensAt: opensAt ? opensAt.toISOString() : null,
      },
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
  } catch (err) {
    console.error('ensureStripeCustomer failed', err)
    return {
      ok: false,
      status: 503,
      body: {
        error: BILLING_UNAVAILABLE_ES,
        code: 'BILLING_UNAVAILABLE',
      },
    }
  }

  // Double-click: expire any previous open Checkout Session for this business.
  if (business.stripeCheckoutSessionId) {
    try {
      await stripe.checkout.sessions.expire(business.stripeCheckoutSessionId)
    } catch (err) {
      console.error('expire previous checkout session failed', {
        businessId,
        sessionId: business.stripeCheckoutSessionId,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  const urls = checkoutUrls()
  const taxEnabled = isStripeTaxEnabled()
  const trialEnd = stripeTrialEndUnix(business.trialEndsAt)

  try {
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
        ...(trialEnd ? { trial_end: trialEnd } : {}),
      },
    })
    if (!session.url) {
      return {
        ok: false,
        status: 503,
        body: { error: BILLING_UNAVAILABLE_ES, code: 'BILLING_UNAVAILABLE' },
      }
    }
    // CAS on the open-session id read at start — loser expires and returns winner URL.
    const cas = await prisma.business.updateMany({
      where: {
        id: business.id,
        stripeCheckoutSessionId: business.stripeCheckoutSessionId,
      },
      data: { stripeCheckoutSessionId: session.id },
    })
    if (cas.count === 0) {
      try {
        await stripe.checkout.sessions.expire(session.id)
      } catch (expireErr) {
        console.error('expire raced checkout session failed', {
          businessId,
          sessionId: session.id,
          error:
            expireErr instanceof Error ? expireErr.message : String(expireErr),
        })
      }
      const fresh = await prisma.business.findUnique({
        where: { id: business.id },
        select: { stripeCheckoutSessionId: true },
      })
      if (fresh?.stripeCheckoutSessionId) {
        try {
          const winner = await stripe.checkout.sessions.retrieve(
            fresh.stripeCheckoutSessionId,
          )
          if (winner.url) return { ok: true, url: winner.url }
        } catch (retrieveErr) {
          console.error('retrieve winning checkout session failed', {
            businessId,
            sessionId: fresh.stripeCheckoutSessionId,
            error:
              retrieveErr instanceof Error
                ? retrieveErr.message
                : String(retrieveErr),
          })
        }
      }
      return {
        ok: false,
        status: 503,
        body: {
          error: BILLING_UNAVAILABLE_ES,
          code: 'BILLING_UNAVAILABLE',
        },
      }
    }
    return { ok: true, url: session.url }
  } catch (err) {
    console.error('checkout.sessions.create failed', err)
    return {
      ok: false,
      status: 503,
      body: {
        error: BILLING_UNAVAILABLE_ES,
        code: 'BILLING_UNAVAILABLE',
      },
    }
  }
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

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: business.stripeCustomerId,
      return_url: checkoutUrls().portalReturnUrl,
    })
    return { ok: true, url: session.url }
  } catch (err) {
    console.error('billingPortal.sessions.create failed', err)
    return {
      ok: false,
      status: 503,
      body: {
        error: BILLING_UNAVAILABLE_ES,
        code: 'BILLING_UNAVAILABLE',
      },
    }
  }
}

async function resolveBusinessIdFromStripe(
  tx: Tx,
  args: {
    businessId?: string | null
    customerId?: string | null
    subscriptionId?: string | null
  },
): Promise<string | null> {
  if (args.businessId) {
    const row = await tx.business.findUnique({
      where: { id: args.businessId },
      select: { id: true },
    })
    if (row) return row.id
  }
  if (args.subscriptionId) {
    const bySub = await tx.business.findFirst({
      where: { stripeSubscriptionId: args.subscriptionId },
      select: { id: true },
    })
    if (bySub) return bySub.id
  }
  if (args.customerId) {
    const byCust = await tx.business.findFirst({
      where: { stripeCustomerId: args.customerId },
      select: { id: true },
    })
    if (byCust) return byCust.id
  }
  return null
}

/** Prefer live Stripe subscription status so stale events cannot revive canceled subs. */
async function resolveLiveSubscriptionStatus(
  subscriptionId: string | null | undefined,
  fallbackStatus: string | null | undefined,
): Promise<string | null | undefined> {
  if (!subscriptionId) return fallbackStatus
  const stripe = getStripe()
  if (!stripe?.subscriptions?.retrieve) return fallbackStatus
  try {
    const live = await stripe.subscriptions.retrieve(subscriptionId)
    return live.status
  } catch {
    return fallbackStatus
  }
}

type LiveStatusHints = Map<string, string | null | undefined>

/** Stripe API calls before the Prisma transaction (avoids ~5s interactive tx timeout). */
async function prefetchLiveStatusHints(
  event: Stripe.Event,
): Promise<LiveStatusHints> {
  const hints: LiveStatusHints = new Map()
  if (event.type === 'customer.subscription.updated') {
    const sub = event.data.object as Stripe.Subscription
    const live = await resolveLiveSubscriptionStatus(sub.id, sub.status)
    hints.set(sub.id, live)
  } else if (
    event.type === 'invoice.paid' ||
    event.type === 'invoice.payment_failed'
  ) {
    const invoice = event.data.object as Stripe.Invoice
    const subscriptionId =
      typeof invoice.subscription === 'string'
        ? invoice.subscription
        : invoice.subscription?.id || null
    if (subscriptionId) {
      const fallback =
        event.type === 'invoice.paid' ? 'active' : 'past_due'
      const live = await resolveLiveSubscriptionStatus(
        subscriptionId,
        fallback,
      )
      hints.set(subscriptionId, live)
    }
  }
  return hints
}

async function cancelDuplicateCheckoutSubscription(
  subscriptionId: string,
  businessId: string,
  existingSubscriptionId: string,
): Promise<void> {
  const stripe = getStripe()
  if (!stripe?.subscriptions?.cancel) {
    const err = new Error(
      'duplicate checkout subscription — cannot cancel (no Stripe client)',
    )
    console.error(err.message, {
      businessId,
      subscriptionId,
      existingSubscriptionId,
    })
    throw err
  }
  await stripe.subscriptions.cancel(subscriptionId)
  console.error(
    'canceled duplicate checkout subscription (business already has active sub)',
    {
      businessId,
      canceledSubscriptionId: subscriptionId,
      existingSubscriptionId,
    },
  )
}

async function applySubscriptionToBusiness(
  tx: Tx,
  businessId: string,
  sub: {
    id: string
    status: string
    customer: string | Stripe.Customer | Stripe.DeletedCustomer | null
  },
  eventCreated: number | undefined,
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
    stripeLastEventCreated?: number
  } = {
    stripeSubscriptionId: sub.id,
  }
  if (customerId) data.stripeCustomerId = customerId
  if (typeof eventCreated === 'number') {
    data.stripeLastEventCreated = eventCreated
  }
  if (mapped) {
    data.status = mapped
    if (mapped === 'active' || mapped === 'past_due') {
      data.pausedAt = null
    } else if (mapped === 'canceled') {
      data.pausedAt = new Date()
    }
  }
  await tx.business.update({
    where: { id: businessId },
    data,
  })
}

async function shouldIgnoreStaleEvent(
  tx: Tx,
  businessId: string | null,
  eventCreated: number | undefined,
): Promise<boolean> {
  if (!businessId || typeof eventCreated !== 'number') return false
  const row = await tx.business.findUnique({
    where: { id: businessId },
    select: { stripeLastEventCreated: true },
  })
  return (
    row?.stripeLastEventCreated != null &&
    eventCreated < row.stripeLastEventCreated
  )
}

async function applyStripeEventHandlers(
  tx: Tx,
  event: Stripe.Event,
  liveHints: LiveStatusHints,
): Promise<{ ignored?: boolean; cancelSubscriptionId?: string; cancelMeta?: {
  businessId: string
  existingSubscriptionId: string
} }> {
  if (failNextHandler) {
    failNextHandler = false
    throw new Error('BILLING_TEST_HANDLER_FAIL')
  }

  const eventCreated =
    typeof event.created === 'number' ? event.created : undefined

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      if (session.mode !== 'subscription') break
      const businessId =
        session.client_reference_id || session.metadata?.businessId || null
      const customerId =
        typeof session.customer === 'string'
          ? session.customer
          : session.customer?.id || null
      const subscriptionId =
        typeof session.subscription === 'string'
          ? session.subscription
          : session.subscription?.id || null
      const id = await resolveBusinessIdFromStripe(tx, {
        businessId,
        customerId,
        subscriptionId,
      })
      if (!id) break

      const current = await tx.business.findUnique({
        where: { id },
        select: {
          status: true,
          stripeSubscriptionId: true,
        },
      })
      // Before stale check: different active/past_due sub → cancel incoming, do not mutate row.
      if (
        subscriptionId &&
        current?.stripeSubscriptionId &&
        current.stripeSubscriptionId !== subscriptionId &&
        (current.status === 'active' || current.status === 'past_due')
      ) {
        return {
          ignored: true,
          cancelSubscriptionId: subscriptionId,
          cancelMeta: {
            businessId: id,
            existingSubscriptionId: current.stripeSubscriptionId,
          },
        }
      }

      if (await shouldIgnoreStaleEvent(tx, id, eventCreated)) {
        return { ignored: true }
      }

      const data: {
        status: string
        pausedAt: null
        stripeCustomerId?: string
        stripeSubscriptionId?: string
        stripeCheckoutSessionId: null
        stripeLastEventCreated?: number
      } = {
        status: 'active',
        pausedAt: null,
        stripeCheckoutSessionId: null,
      }
      if (customerId) data.stripeCustomerId = customerId
      if (subscriptionId) data.stripeSubscriptionId = subscriptionId
      if (typeof eventCreated === 'number') {
        data.stripeLastEventCreated = eventCreated
      }
      await tx.business.update({ where: { id }, data })
      break
    }
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription
      const businessId = sub.metadata?.businessId || null
      const customerId =
        typeof sub.customer === 'string' ? sub.customer : sub.customer?.id
      const id = await resolveBusinessIdFromStripe(tx, {
        businessId,
        customerId,
        subscriptionId: sub.id,
      })
      if (!id) break
      const linked = await tx.business.findUnique({
        where: { id },
        select: { stripeSubscriptionId: true },
      })
      // Foreign / duplicate subscription events must not overwrite the linked sub.
      if (
        linked?.stripeSubscriptionId &&
        linked.stripeSubscriptionId !== sub.id
      ) {
        return { ignored: true }
      }
      if (await shouldIgnoreStaleEvent(tx, id, eventCreated)) {
        return { ignored: true }
      }
      if (event.type === 'customer.subscription.deleted') {
        await tx.business.update({
          where: { id },
          data: {
            status: 'canceled',
            pausedAt: new Date(),
            stripeSubscriptionId: sub.id,
            ...(customerId ? { stripeCustomerId: customerId } : {}),
            ...(typeof eventCreated === 'number'
              ? { stripeLastEventCreated: eventCreated }
              : {}),
          },
        })
      } else {
        const liveStatus =
          liveHints.get(sub.id) !== undefined
            ? liveHints.get(sub.id)
            : sub.status
        await applySubscriptionToBusiness(
          tx,
          id,
          { ...sub, status: liveStatus || sub.status },
          eventCreated,
        )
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
      const id = await resolveBusinessIdFromStripe(tx, {
        customerId,
        subscriptionId,
      })
      if (!id) break
      const invoiceLinked = await tx.business.findUnique({
        where: { id },
        select: { stripeSubscriptionId: true, status: true },
      })
      // Foreign invoice for a different sub while already active/past_due → ignore.
      if (
        subscriptionId &&
        invoiceLinked?.stripeSubscriptionId &&
        invoiceLinked.stripeSubscriptionId !== subscriptionId &&
        (invoiceLinked.status === 'active' ||
          invoiceLinked.status === 'past_due')
      ) {
        return { ignored: true }
      }
      if (await shouldIgnoreStaleEvent(tx, id, eventCreated)) {
        return { ignored: true }
      }
      if (event.type === 'invoice.paid' && subscriptionId) {
        const liveStatus =
          liveHints.get(subscriptionId) !== undefined
            ? liveHints.get(subscriptionId)
            : 'active'
        const mapped = mapSubscriptionStatus(liveStatus)
        if (mapped === 'canceled' || mapped === null) {
          if (mapped === 'canceled') {
            await tx.business.update({
              where: { id },
              data: {
                status: 'canceled',
                pausedAt: new Date(),
                stripeSubscriptionId: subscriptionId,
                ...(customerId ? { stripeCustomerId: customerId } : {}),
                ...(typeof eventCreated === 'number'
                  ? { stripeLastEventCreated: eventCreated }
                  : {}),
              },
            })
          }
          break
        }
        const current = await tx.business.findUnique({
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
          await tx.business.update({
            where: { id },
            data: {
              status: mapped,
              pausedAt: null,
              stripeSubscriptionId: subscriptionId,
              ...(customerId ? { stripeCustomerId: customerId } : {}),
              ...(typeof eventCreated === 'number'
                ? { stripeLastEventCreated: eventCreated }
                : {}),
            },
          })
        } else if (typeof eventCreated === 'number') {
          await tx.business.update({
            where: { id },
            data: { stripeLastEventCreated: eventCreated },
          })
        }
      }
      if (event.type === 'invoice.payment_failed') {
        const liveStatus =
          subscriptionId && liveHints.get(subscriptionId) !== undefined
            ? liveHints.get(subscriptionId)
            : 'past_due'
        const mapped = mapSubscriptionStatus(liveStatus) || 'past_due'
        if (mapped === 'canceled') {
          await tx.business.update({
            where: { id },
            data: {
              status: 'canceled',
              pausedAt: new Date(),
              ...(subscriptionId
                ? { stripeSubscriptionId: subscriptionId }
                : {}),
              ...(customerId ? { stripeCustomerId: customerId } : {}),
              ...(typeof eventCreated === 'number'
                ? { stripeLastEventCreated: eventCreated }
                : {}),
            },
          })
          break
        }
        await tx.business.update({
          where: { id },
          data: {
            status: mapped === 'active' ? 'past_due' : mapped,
            ...(subscriptionId
              ? { stripeSubscriptionId: subscriptionId }
              : {}),
            ...(customerId ? { stripeCustomerId: customerId } : {}),
            ...(typeof eventCreated === 'number'
              ? { stripeLastEventCreated: eventCreated }
              : {}),
          },
        })
      }
      break
    }
    default:
      break
  }
  return {}
}

export async function processStripeEvent(event: Stripe.Event): Promise<{
  handled: boolean
  duplicate?: boolean
  ignored?: boolean
  canceledDuplicate?: boolean
}> {
  // Live Stripe retrieves happen before the interactive transaction.
  const liveHints = await prefetchLiveStatusHints(event)

  const result = await prisma.$transaction(async (tx) => {
    try {
      await tx.stripeEvent.create({
        data: { id: event.id, type: event.type },
      })
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: string }).code)
          : ''
      if (code === 'P2002') {
        return { handled: true as const, duplicate: true as const }
      }
      throw err
    }

    const applied = await applyStripeEventHandlers(tx, event, liveHints)
    return {
      handled: true as const,
      ignored: applied.ignored,
      cancelSubscriptionId: applied.cancelSubscriptionId,
      cancelMeta: applied.cancelMeta,
    }
  })

  if (result.duplicate) {
    return { handled: true, duplicate: true }
  }

  if (result.cancelSubscriptionId && result.cancelMeta) {
    try {
      await cancelDuplicateCheckoutSubscription(
        result.cancelSubscriptionId,
        result.cancelMeta.businessId,
        result.cancelMeta.existingSubscriptionId,
      )
    } catch (err) {
      // StripeEvent already committed — delete so Stripe can retry cancel.
      try {
        await prisma.stripeEvent.delete({ where: { id: event.id } })
      } catch (delErr) {
        console.error('failed to delete StripeEvent after cancel failure', {
          eventId: event.id,
          error: delErr instanceof Error ? delErr.message : String(delErr),
        })
      }
      throw err
    }
    return { handled: true, ignored: true, canceledDuplicate: true }
  }

  return { handled: true, ignored: result.ignored }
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

  try {
    const result = await processStripeEvent(event)
    return { ok: true, duplicate: result.duplicate }
  } catch (err) {
    // 500 so Stripe retries (e.g. duplicate-sub cancel failed after StripeEvent insert).
    console.error('processStripeEvent failed', err)
    return {
      ok: false,
      status: 500,
      body: { error: 'Webhook handler failed', code: 'WEBHOOK_HANDLER_FAILED' },
    }
  }
}
