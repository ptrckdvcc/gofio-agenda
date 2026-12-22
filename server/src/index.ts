import 'dotenv/config'
import bcrypt from 'bcryptjs'
import cors from 'cors'
import express from 'express'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import {
  attachUserIfPresent,
  rejectDemoMutation,
  requireAuth,
  requireBusiness,
  requireCustomer,
  signDemoTicket,
  signToken,
  verifyDemoTicket,
} from './auth.js'
import {
  cleanupExpiredDemoSandboxes,
  countLiveDemoSandboxes,
  createDemoSandbox,
  DEMO_LIVE_CAP,
  loadDemoBusiness,
} from './demo.js'
import { enforceDemoIsolation } from './demoIsolation.js'
import {
  deleteStoredSpecialistPhoto,
  parsePhotoDataUrl,
  storeSpecialistPhoto,
} from './specialistPhoto.js'
import {
  CUSTOMER_SESSION_TTL,
  isCustomerOtpRequired,
  sendCustomerLoginOtp,
  verifyCustomerLogin,
} from './customerAuth.js'
import { purgeExpiredOtpChallenges } from './messaging.js'
import {
  createTrialSignup,
  DEFAULT_MAX_SPECIALISTS,
  isSlugAvailable,
  normalizeSlugCandidate,
  sendSignupPhoneOtp,
} from './signup.js'
import {
  isSignupOpen,
  signupClosedPayload,
  signupStatusPayload,
} from './signupOpen.js'
import {
  billingStatusPayload,
  createCheckoutSessionForBusiness,
  createPortalSessionForBusiness,
  handleStripeWebhook,
  isBillingReadOnly,
} from './billing.js'
import { isPaymentsOpen, paymentsClosedPayload } from './paymentsOpen.js'
import { priceMonthlyEur } from './companyPrice.js'
import {
  isSerializationConflict,
  SPECIALIST_CONFLICT_ES,
  SPECIALIST_TX_OPTIONS,
  withSerializableRetry,
} from './serializeRetry.js'
import { runTrialMaintenance } from './trial.js'
import { encryptSecret } from './crypto.js'
import { DEFAULT_CALLING_PREFIX, normalizePhone } from './phone.js'
import { prisma } from './prisma.js'
import {
  cadenceFromAvailabilityRaw,
  normalizeAvailabilityCadence,
  normalizeAvailabilityTemplate,
  openingHoursFromTemplate,
  packAvailability,
  syncTemplateToWeekly,
  windowsForAvailabilityDate,
  type AvailabilityCadence,
  type AvailabilityTemplate,
  DEFAULT_AVAILABILITY_CADENCE,
} from './availability.js'
import {
  addToWaitingList,
  customerOnWaitingList,
  isWithinCancelBlockWindow,
  mergeBusinessSettings,
  packAvailabilityWithSettings,
  readBusinessSettings,
  removeFromWaitingList,
  waitingListEnabled,
  type BusinessSettings,
} from './businessSettings.js'
import {
  DEFAULT_OPENING_HOURS,
  normalizeOpeningHours,
  type OpeningHours,
} from './openingHours.js'
import {
  DEFAULT_DURATION_MINUTES,
  isAllowedDuration,
  isSlotStartInterval,
  isValidSlotStart,
  normalizeSlotStartInterval,
  overlapsBusy,
} from './slots.js'
import {
  isBookableDateKey,
  isClosedDate,
  normalizeClosedDates,
  normalizeClosedWeekdays,
  normalizeOpenDates,
} from './bookingHorizon.js'

function publicClosedDays(business: {
  closedDates?: unknown
  closedWeekdays?: unknown
  openDates?: unknown
} | null | undefined) {
  return {
    closedDates: normalizeClosedDates(business?.closedDates),
    closedWeekdays: normalizeClosedWeekdays(business?.closedWeekdays),
    openDates: normalizeOpenDates(business?.openDates),
  }
}

function closedPolicyFromBusiness(business: {
  closedDates?: unknown
  closedWeekdays?: unknown
  openDates?: unknown
} | null | undefined) {
  const closed = publicClosedDays(business)
  return {
    dates: closed.closedDates,
    weekdays: closed.closedWeekdays,
    openDates: closed.openDates,
  }
}
import { ensureDemoBusiness } from './seed.js'
import { findOwnerLogin, syncOwnerPhone } from './gofioUser.js'

function publicSpecialist(specialist: {
  id: string
  name: string
  sortOrder: number
  active?: boolean | null
  photoUrl?: string | null
}) {
  return {
    id: specialist.id,
    name: specialist.name,
    sortOrder: specialist.sortOrder,
    active: specialist.active !== false,
    photoUrl: specialist.photoUrl?.trim() || null,
  }
}

async function businessStatus(businessId: string): Promise<string | null> {
  const row = await prisma.business.findUnique({
    where: { id: businessId },
    select: { status: true },
  })
  return row?.status ?? null
}

/** Paused trial or canceled subscription: owner read-only (export still allowed). */
async function blockIfPaused(
  req: express.Request,
  res: express.Response,
): Promise<boolean> {
  if (req.user?.role !== 'business') return false
  const status = await businessStatus(req.user.businessId)
  if (isBillingReadOnly(status)) {
    res.status(403).json({
      error: 'Trial paused — read-only. Export available in settings.',
      code: 'TRIAL_PAUSED',
    })
    return true
  }
  return false
}

async function countActiveSpecialists(businessId: string): Promise<number> {
  return prisma.specialist.count({
    where: { businessId, active: true },
  })
}

async function resolveAvailabilityTemplate(
  businessId: string,
  specialistId?: string | null,
): Promise<{
  template: AvailabilityTemplate
  openingHours: OpeningHours
  specialistId: string | null
}> {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { openingHours: true, availability: true },
  })
  if (!business) {
    const template = normalizeAvailabilityTemplate(
      null,
      DEFAULT_OPENING_HOURS,
    )
    return {
      template,
      openingHours: openingHoursFromTemplate(template),
      specialistId: null,
    }
  }
  if (specialistId) {
    const specialist = await prisma.specialist.findFirst({
      where: { id: specialistId, businessId },
      select: { id: true, availability: true },
    })
    if (!specialist) {
      throw new Error('SPECIALIST_NOT_FOUND')
    }
    const template = normalizeAvailabilityTemplate(
      specialist.availability,
      business.openingHours ?? DEFAULT_OPENING_HOURS,
    )
    return {
      template,
      openingHours: openingHoursFromTemplate(template),
      specialistId: specialist.id,
    }
  }
  const template = normalizeAvailabilityTemplate(
    business.availability,
    business.openingHours ?? DEFAULT_OPENING_HOURS,
  )
  return {
    template,
    openingHours: openingHoursFromTemplate(template),
    specialistId: null,
  }
}

const app = express()
app.use(cors({ origin: true }))

/** Stripe webhooks need the raw body for signature verification — before json(). */
app.post(
  '/api/stripe/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    try {
      const signature = req.header('stripe-signature') || undefined
      const raw =
        Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(
              typeof req.body === 'string'
                ? req.body
                : JSON.stringify(req.body ?? {}),
            )
      const result = await handleStripeWebhook(raw, signature)
      if (!result.ok) {
        res.status(result.status).json(result.body)
        return
      }
      res.json({ received: true, duplicate: result.duplicate === true })
    } catch (err) {
      // 500 so Stripe retries; processStripeEvent uses a transaction so partial writes roll back.
      console.error('stripe webhook handler failed', err)
      res.status(500).json({ error: 'Webhook handler failed' })
    }
  },
)

/** 500kb so specialist photo data URLs fit (client-resized ~192px JPEG). */
app.use(express.json({ limit: '500kb' }))
/** Soft-auth + demo sandbox tenancy on every /api call (skips when not demo). */
app.use('/api', attachUserIfPresent)
app.use('/api', (req, res, next) => {
  void enforceDemoIsolation(req, res, next)
})

function digits(phone: string, prefix = DEFAULT_CALLING_PREFIX) {
  return normalizePhone(phone, prefix)
}

const MIN_UPCOMING_APPOINTMENTS = 1
const MAX_UPCOMING_APPOINTMENTS = 20
/** Max stored price: €10_000.00 */
const MAX_PRICE_CENTS = 1_000_000

const optionalPriceCents = z
  .number()
  .int()
  .min(0)
  .max(MAX_PRICE_CENTS)
  .nullable()
  .optional()

function clampMaxUpcoming(value: number) {
  if (!Number.isFinite(value)) return MIN_UPCOMING_APPOINTMENTS
  return Math.min(
    MAX_UPCOMING_APPOINTMENTS,
    Math.max(MIN_UPCOMING_APPOINTMENTS, Math.trunc(value)),
  )
}

function publicAppointmentType(item: {
  id: string
  title: string
  durationMinutes: number
  priceCents: number | null
  specialistIds?: string[] | null
  sortOrder: number
}) {
  return {
    id: item.id,
    title: item.title,
    durationMinutes: item.durationMinutes,
    priceCents: item.priceCents,
    specialistIds: Array.isArray(item.specialistIds) ? item.specialistIds : [],
    sortOrder: item.sortOrder,
  }
}

/** Empty mapping = all specialists. Drops unknown ids. */
function normalizeTypeSpecialistIds(
  raw: unknown,
  allowedIds: Set<string>,
): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const value of raw) {
    if (typeof value !== 'string' || !allowedIds.has(value)) continue
    if (!out.includes(value)) out.push(value)
  }
  return out
}

function specialistAllowedForType(
  specialistId: string | null | undefined,
  specialistIds: string[] | null | undefined,
): boolean {
  if (!specialistId) return true
  if (!specialistIds || specialistIds.length === 0) return true
  return specialistIds.includes(specialistId)
}

type AppointmentTypeRow = {
  id: string
  title: string
  durationMinutes: number
  priceCents: number | null
  specialistIds: string[]
  sortOrder: number
}

/**
 * Preview shares Neon and does not migrate. Until prod merge adds
 * specialistIds, Prisma findMany fails — fall back without the column.
 */
async function listAppointmentTypesForBusiness(
  businessId: string,
): Promise<AppointmentTypeRow[]> {
  try {
    const types = await prisma.appointmentType.findMany({
      where: { businessId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    })
    return types.map((item) => ({
      id: item.id,
      title: item.title,
      durationMinutes: item.durationMinutes,
      priceCents: item.priceCents,
      specialistIds: item.specialistIds ?? [],
      sortOrder: item.sortOrder,
    }))
  } catch (err) {
    console.error('appointment-types prisma failed, legacy fallback', err)
    const rows = await prisma.$queryRaw<
      {
        id: string
        title: string
        durationMinutes: number
        priceCents: number | null
        sortOrder: number
      }[]
    >`
      SELECT id, title, "durationMinutes", "priceCents", "sortOrder"
      FROM "AppointmentType"
      WHERE "businessId" = ${businessId}
      ORDER BY "sortOrder" ASC, "createdAt" ASC
    `
    return rows.map((row) => ({ ...row, specialistIds: [] as string[] }))
  }
}

async function findAppointmentTypeForBusiness(
  businessId: string,
  id: string,
): Promise<AppointmentTypeRow | null> {
  try {
    const type = await prisma.appointmentType.findFirst({
      where: { id, businessId },
    })
    if (!type) return null
    return {
      id: type.id,
      title: type.title,
      durationMinutes: type.durationMinutes,
      priceCents: type.priceCents,
      specialistIds: type.specialistIds ?? [],
      sortOrder: type.sortOrder,
    }
  } catch (err) {
    console.error('appointment-type prisma failed, legacy fallback', err)
    const rows = await prisma.$queryRaw<
      {
        id: string
        title: string
        durationMinutes: number
        priceCents: number | null
        sortOrder: number
      }[]
    >`
      SELECT id, title, "durationMinutes", "priceCents", "sortOrder"
      FROM "AppointmentType"
      WHERE id = ${id} AND "businessId" = ${businessId}
      LIMIT 1
    `
    const row = rows[0]
    return row ? { ...row, specialistIds: [] } : null
  }
}

function isMissingSpecialistIdsColumn(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err)
  return /specialistIds/i.test(message) && /does not exist|Unknown column|P2022/i.test(message)
}

function publicBusiness(
  business: {
    id: string
    name: string
    slug?: string | null
    address: string
    category: string
    services: string[]
    callingPrefix: string
    phone: string
    openingHours?: unknown
    availability?: unknown
    maxUpcomingAppointments?: number | null
    defaultPriceCents?: number | null
    slotStartIntervalMinutes?: number | null
    closedDates?: unknown
    closedWeekdays?: unknown
    openDates?: unknown
    status?: string | null
    trialEndsAt?: Date | null
    maxSpecialists?: number | null
    ownerName?: string | null
    email?: string | null
    city?: string | null
    isDemo?: boolean | null
  },
  specialists: {
    id: string
    name: string
    sortOrder: number
    active?: boolean | null
  }[] = [],
) {
  const template = normalizeAvailabilityTemplate(
    business.availability,
    business.openingHours ?? DEFAULT_OPENING_HOURS,
  )
  const settings = readBusinessSettings(business.availability)
  return {
    id: business.id,
    name: business.name,
    slug: business.slug || undefined,
    address: business.address,
    city: business.city || undefined,
    category: business.category,
    services: business.services,
    callingPrefix: business.callingPrefix,
    phone: business.phone,
    openingHours: normalizeOpeningHours(
      business.openingHours ?? openingHoursFromTemplate(template),
    ),
    availability: template,
    availabilityCadence: cadenceFromAvailabilityRaw(business.availability),
    /** Default false: customers blocked from cancel in last 24h. */
    allowCancelWithin24h: settings.allowCancelWithin24h,
    /** Default false: waiting list hidden until the owner turns it on. Demo stays off. */
    showWaitingList: waitingListEnabled(business),
    specialists: specialists.map(publicSpecialist),
    maxUpcomingAppointments: clampMaxUpcoming(
      business.maxUpcomingAppointments ?? MIN_UPCOMING_APPOINTMENTS,
    ),
    defaultPriceCents:
      business.defaultPriceCents == null ? null : business.defaultPriceCents,
    slotStartIntervalMinutes: normalizeSlotStartInterval(
      business.slotStartIntervalMinutes,
    ),
    status: business.status || 'active',
    trialEndsAt: business.trialEndsAt
      ? business.trialEndsAt.toISOString()
      : null,
    maxSpecialists:
      business.maxSpecialists == null
        ? DEFAULT_MAX_SPECIALISTS
        : business.maxSpecialists,
    ownerName: business.ownerName || undefined,
    email: business.email || undefined,
    isDemo: business.isDemo === true,
    ...publicClosedDays(business),
  }
}

async function persistBusinessSettings(
  businessId: string,
  previous: { availability: unknown; openingHours: unknown },
  nextSettings: BusinessSettings,
) {
  const packed = packAvailabilityWithSettings(
    previous.availability,
    previous.openingHours,
    nextSettings,
  )
  await prisma.business.update({
    where: { id: businessId },
    data: { availability: packed },
  })
  return nextSettings
}

/** Drop customer from waiting list after a cita is created (customer or owner). */
async function autoRemoveFromWaitingList(
  businessId: string,
  customerId: string | null | undefined,
) {
  if (!customerId) return
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { availability: true, openingHours: true },
  })
  if (!business) return
  const settings = readBusinessSettings(business.availability)
  if (!customerOnWaitingList(settings, customerId)) return
  await persistBusinessSettings(
    businessId,
    business,
    removeFromWaitingList(settings, customerId),
  )
  // TODO(whatsapp): notify waiting-list updates when WhatsApp send is wired.
  // Guard with shouldSendNotifications(business) — never for isDemo sandboxes.
}

async function loadPublicBusiness(
  businessId: string,
  opts: { includeInactiveSpecialists?: boolean } = {},
) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
  })
  if (!business) return null
  const specialists = await prisma.specialist.findMany({
    where: {
      businessId,
      ...(opts.includeInactiveSpecialists ? {} : { active: true }),
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      name: true,
      sortOrder: true,
      active: true,
      photoUrl: true,
    },
  })
  return publicBusiness(business, specialists)
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.get('/api/business/by-slug/:slug', async (req, res) => {
  const slug = String(req.params.slug || '')
    .trim()
    .toLowerCase()
  if (!slug || slug.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    res.status(400).json({ error: 'Invalid slug' })
    return
  }
  try {
    // Empty DB after migrate-only: ensure Studio Teal exists for the reserved slug.
    if (slug === 'studio-teal') {
      await ensureDemoBusiness()
    }
    const business = await prisma.business.findUnique({ where: { slug } })
    if (!business) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    if (isBillingReadOnly(business.status)) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    const payload = await loadPublicBusiness(business.id)
    res.json(payload ?? publicBusiness(business, []))
  } catch (err) {
    console.error('business by-slug failed', err)
    res.status(500).json({ error: 'Server error' })
  }
})

/** Billing status for owner Ajustes → Suscripción. */
app.get('/api/billing/status', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const business = await prisma.business.findUnique({
    where: { id: req.user.businessId },
    select: {
      status: true,
      trialEndsAt: true,
      stripeCustomerId: true,
      stripeSubscriptionId: true,
      isDemo: true,
    },
  })
  if (!business) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  res.json(billingStatusPayload(business))
})

app.post('/api/billing/checkout', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (rejectDemoMutation(req, res)) return
  const result = await createCheckoutSessionForBusiness(req.user.businessId)
  if (!result.ok) {
    res.status(result.status).json(result.body)
    return
  }
  res.json({ url: result.url })
})

app.post('/api/billing/portal', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (rejectDemoMutation(req, res)) return
  const result = await createPortalSessionForBusiness(req.user.businessId)
  if (!result.ok) {
    res.status(result.status).json(result.body)
    return
  }
  res.json({ url: result.url })
})

/** Public flag for UI (no auth). */
app.get('/api/billing/payments-open', (_req, res) => {
  res.json({
    paymentsOpen: isPaymentsOpen(),
    priceMonthlyEur: priceMonthlyEur(),
    ...(isPaymentsOpen()
      ? {}
      : { message: paymentsClosedPayload().message }),
  })
})

/** Authenticated owner profile — registered before /:id routes. */
app.get('/api/business/me', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const payload = await loadPublicBusiness(req.user.businessId, {
    includeInactiveSpecialists: true,
  })
  if (!payload) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  res.json({ business: payload })
})

/** Owner data export (allowed while paused). */
app.get('/api/business/me/export', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const businessId = req.user.businessId
  const business = await prisma.business.findUnique({ where: { id: businessId } })
  if (!business) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  const [appointments, specialists, types, customers] = await Promise.all([
    prisma.appointment.findMany({
      where: { businessId },
      orderBy: [{ date: 'asc' }, { time: 'asc' }],
    }),
    prisma.specialist.findMany({
      where: { businessId },
      orderBy: [{ sortOrder: 'asc' }],
    }),
    listAppointmentTypesForBusiness(businessId),
    prisma.customer.findMany({
      where: {
        appointments: { some: { businessId } },
      },
      select: { id: true, name: true, phone: true, createdAt: true },
    }),
  ])
  res.json({
    exportedAt: new Date().toISOString(),
    business: {
      id: business.id,
      name: business.name,
      slug: business.slug,
      status: business.status,
      trialEndsAt: business.trialEndsAt,
      email: business.email,
      phone: business.phone,
      nif: business.nif,
      category: business.category,
      address: business.address,
      ownerName: business.ownerName,
      maxSpecialists: business.maxSpecialists,
    },
    specialists,
    appointmentTypes: types,
    customers,
    appointments,
  })
})

app.patch('/api/business/me', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (await blockIfPaused(req, res)) return
  const body = z
    .object({
      phone: z.string().min(8).optional(),
      callingPrefix: z.string().min(1).optional(),
      name: z.string().min(1).max(120).optional(),
      address: z.string().max(200).optional(),
      openingHours: z.unknown().optional(),
      maxUpcomingAppointments: z
        .number()
        .int()
        .min(MIN_UPCOMING_APPOINTMENTS)
        .max(MAX_UPCOMING_APPOINTMENTS)
        .optional(),
      defaultPriceCents: optionalPriceCents,
      slotStartIntervalMinutes: z.number().int().optional(),
      availabilityCadence: z.enum(['weekly', 'biweekly']).optional(),
      allowCancelWithin24h: z.boolean().optional(),
      showWaitingList: z.boolean().optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  if (
    body.data.slotStartIntervalMinutes !== undefined &&
    !isSlotStartInterval(body.data.slotStartIntervalMinutes)
  ) {
    res.status(400).json({ error: 'Invalid slot start interval' })
    return
  }
  const current = await prisma.business.findUnique({
    where: { id: req.user.businessId },
  })
  if (!current) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  const prefix =
    body.data.callingPrefix || current.callingPrefix || DEFAULT_CALLING_PREFIX
  const data: {
    phone?: string
    callingPrefix?: string
    name?: string
    address?: string
    openingHours?: OpeningHours
    availability?: ReturnType<typeof packAvailability>
    maxUpcomingAppointments?: number
    defaultPriceCents?: number | null
    slotStartIntervalMinutes?: number
  } = {}
  if (body.data.phone) {
    if (current.isDemo || req.user.demo) {
      res.status(403).json({ error: 'Demo action not allowed' })
      return
    }
    data.phone = digits(body.data.phone, prefix)
  }
  if (body.data.callingPrefix) data.callingPrefix = body.data.callingPrefix
  if (body.data.name !== undefined) data.name = body.data.name.trim()
  if (body.data.address !== undefined) data.address = body.data.address.trim()
  if (body.data.openingHours !== undefined) {
    data.openingHours = normalizeOpeningHours(body.data.openingHours)
  }
  if (body.data.maxUpcomingAppointments !== undefined) {
    data.maxUpcomingAppointments = clampMaxUpcoming(
      body.data.maxUpcomingAppointments,
    )
  }
  if (body.data.defaultPriceCents !== undefined) {
    data.defaultPriceCents = body.data.defaultPriceCents
  }
  if (body.data.slotStartIntervalMinutes !== undefined) {
    data.slotStartIntervalMinutes = body.data.slotStartIntervalMinutes
  }
  const currentCadence = cadenceFromAvailabilityRaw(current.availability)
  const nextCadence =
    body.data.availabilityCadence !== undefined
      ? normalizeAvailabilityCadence(body.data.availabilityCadence)
      : null
  const switchingToWeekly =
    nextCadence === 'weekly' && currentCadence !== 'weekly'
  const requestedWaitingList = current.isDemo
    ? false
    : body.data.showWaitingList
  const settingsPatch =
    body.data.allowCancelWithin24h !== undefined ||
    body.data.showWaitingList !== undefined ||
    current.isDemo
      ? mergeBusinessSettings(readBusinessSettings(current.availability), {
          allowCancelWithin24h: body.data.allowCancelWithin24h,
          showWaitingList: requestedWaitingList,
        })
      : null
  if (nextCadence) {
    let template = normalizeAvailabilityTemplate(
      current.availability,
      current.openingHours ?? DEFAULT_OPENING_HOURS,
    )
    if (switchingToWeekly) {
      template = syncTemplateToWeekly(template)
      data.openingHours = openingHoursFromTemplate(template)
    }
    data.availability = packAvailability(
      template,
      nextCadence,
      settingsPatch ?? current.availability,
    )
  } else if (settingsPatch) {
    data.availability = packAvailabilityWithSettings(
      current.availability,
      current.openingHours,
      settingsPatch,
    )
  }
  try {
    if (switchingToWeekly) {
      const specialists = await prisma.specialist.findMany({
        where: { businessId: req.user.businessId },
        select: { id: true, availability: true },
      })
      await prisma.$transaction([
        prisma.business.update({
          where: { id: req.user.businessId },
          data,
        }),
        ...specialists.map((item) =>
          prisma.specialist.update({
            where: { id: item.id },
            data: {
              availability: syncTemplateToWeekly(
                normalizeAvailabilityTemplate(
                  item.availability,
                  current.openingHours ?? DEFAULT_OPENING_HOURS,
                ),
              ),
            },
          }),
        ),
      ])
    }
    const business = switchingToWeekly
      ? await prisma.business.findUniqueOrThrow({
          where: { id: req.user.businessId },
        })
      : await prisma.business.update({
          where: { id: req.user.businessId },
          data,
        })
    const token = signToken({
      role: 'business',
      businessId: business.id,
      phone: business.phone,
      name: business.name,
      ...(req.user.demo || business.isDemo ? { demo: true } : {}),
    }, req.user.demo || business.isDemo ? '24h' : '30d')
    if (data.phone) {
      await syncOwnerPhone(business.id, business.phone)
    }
    const payload = await loadPublicBusiness(business.id)
    res.json({
      token,
      session: {
        role: 'business',
        phone: business.phone,
        name: business.name,
        ...(req.user.demo || business.isDemo ? { demo: true } : {}),
      },
      business: payload ?? publicBusiness(business, []),
    })
  } catch {
    res.status(409).json({ error: 'Phone already in use' })
  }
})

app.get('/api/business/me/whatsapp', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (req.user.demo) {
    res.json({ phoneNumberId: '', hasAccessToken: false })
    return
  }
  const biz = await prisma.business.findUnique({
    where: { id: req.user.businessId },
    select: { isDemo: true },
  })
  if (biz?.isDemo) {
    res.json({ phoneNumberId: '', hasAccessToken: false })
    return
  }
  const cred = await prisma.whatsAppCredential.findUnique({
    where: { businessId: req.user.businessId },
  })
  res.json({
    phoneNumberId: cred?.phoneNumberId ?? '',
    hasAccessToken: Boolean(cred?.accessTokenEncrypted),
  })
})

app.put('/api/business/me/whatsapp', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (await blockIfPaused(req, res)) return
  if (rejectDemoMutation(req, res)) return
  const demoBiz = await prisma.business.findUnique({
    where: { id: req.user.businessId },
    select: { isDemo: true },
  })
  if (demoBiz?.isDemo) {
    res.status(403).json({ error: 'Demo action not allowed' })
    return
  }
  const body = z
    .object({
      phoneNumberId: z.string().min(1),
      accessToken: z.string().optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }

  const existing = await prisma.whatsAppCredential.findUnique({
    where: { businessId: req.user.businessId },
  })
  const token = body.data.accessToken?.trim()
  if (!token && !existing) {
    res.status(400).json({ error: 'Access token required' })
    return
  }

  const accessTokenEncrypted = token
    ? encryptSecret(token)
    : existing!.accessTokenEncrypted

  const cred = await prisma.whatsAppCredential.upsert({
    where: { businessId: req.user.businessId },
    update: {
      phoneNumberId: body.data.phoneNumberId.trim(),
      accessTokenEncrypted,
    },
    create: {
      businessId: req.user.businessId,
      phoneNumberId: body.data.phoneNumberId.trim(),
      accessTokenEncrypted,
    },
  })

  res.json({
    phoneNumberId: cred.phoneNumberId,
    hasAccessToken: true,
  })
})

app.get('/api/business/me/appointment-types', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const types = await listAppointmentTypesForBusiness(req.user.businessId)
  res.json({
    types: types.map(publicAppointmentType),
  })
})

app.post('/api/business/me/appointment-types', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (await blockIfPaused(req, res)) return
  const body = z
    .object({
      title: z.string().min(1).max(80),
      durationMinutes: z.number().int(),
      priceCents: optionalPriceCents,
      specialistIds: z.array(z.string().min(1)).optional(),
    })
    .safeParse(req.body)
  if (!body.success || !isAllowedDuration(body.data.durationMinutes)) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  const knownSpecialists = await prisma.specialist.findMany({
    where: { businessId: req.user.businessId },
    select: { id: true },
  })
  const specialistIds = normalizeTypeSpecialistIds(
    body.data.specialistIds ?? [],
    new Set(knownSpecialists.map((item) => item.id)),
  )
  const count = await prisma.appointmentType.count({
    where: { businessId: req.user.businessId },
  })
  try {
    const created = await prisma.appointmentType.create({
      data: {
        businessId: req.user.businessId,
        title: body.data.title.trim(),
        durationMinutes: body.data.durationMinutes,
        priceCents: body.data.priceCents ?? null,
        specialistIds,
        sortOrder: count,
      },
    })
    res.status(201).json({
      type: publicAppointmentType(created),
    })
  } catch (err) {
    if (!isMissingSpecialistIdsColumn(err)) throw err
    if (specialistIds.length > 0) {
      res.status(503).json({
        error: 'Specialist mapping needs production migrate',
      })
      return
    }
    const created = await prisma.$queryRaw<
      {
        id: string
        title: string
        durationMinutes: number
        priceCents: number | null
        sortOrder: number
      }[]
    >`
      INSERT INTO "AppointmentType"
        (id, "businessId", title, "durationMinutes", "priceCents", "sortOrder", "createdAt", "updatedAt")
      VALUES
        (${randomUUID()}, ${req.user.businessId}, ${body.data.title.trim()}, ${body.data.durationMinutes}, ${body.data.priceCents ?? null}, ${count}, NOW(), NOW())
      RETURNING id, title, "durationMinutes", "priceCents", "sortOrder"
    `
    const row = created[0]
    if (!row) {
      res.status(500).json({ error: 'Create failed' })
      return
    }
    res.status(201).json({
      type: publicAppointmentType({ ...row, specialistIds: [] }),
    })
  }
})

app.patch(
  '/api/business/me/appointment-types/:id',
  requireBusiness,
  async (req, res) => {
    if (req.user?.role !== 'business') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (await blockIfPaused(req, res)) return
    const body = z
      .object({
        title: z.string().min(1).max(80).optional(),
        durationMinutes: z.number().int().optional(),
        priceCents: optionalPriceCents,
        specialistIds: z.array(z.string().min(1)).optional(),
      })
      .safeParse(req.body)
    if (!body.success) {
      res.status(400).json({ error: 'Invalid payload' })
      return
    }
    if (
      body.data.durationMinutes !== undefined &&
      !isAllowedDuration(body.data.durationMinutes)
    ) {
      res.status(400).json({ error: 'Invalid duration' })
      return
    }
    const existing = await findAppointmentTypeForBusiness(
      req.user.businessId,
      req.params.id,
    )
    if (!existing) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    let specialistIds: string[] | undefined
    if (body.data.specialistIds !== undefined) {
      const knownSpecialists = await prisma.specialist.findMany({
        where: { businessId: req.user.businessId },
        select: { id: true },
      })
      specialistIds = normalizeTypeSpecialistIds(
        body.data.specialistIds,
        new Set(knownSpecialists.map((item) => item.id)),
      )
    }
    try {
      const updated = await prisma.appointmentType.update({
        where: { id: existing.id },
        data: {
          title: body.data.title?.trim() ?? undefined,
          durationMinutes: body.data.durationMinutes,
          ...(body.data.priceCents !== undefined
            ? { priceCents: body.data.priceCents }
            : {}),
          ...(specialistIds !== undefined ? { specialistIds } : {}),
        },
      })
      res.json({
        type: publicAppointmentType(updated),
      })
    } catch (err) {
      if (!isMissingSpecialistIdsColumn(err)) throw err
      if (specialistIds !== undefined && specialistIds.length > 0) {
        res.status(503).json({
          error: 'Specialist mapping needs production migrate',
        })
        return
      }
      const nextTitle = body.data.title?.trim() ?? existing.title
      const nextDuration =
        body.data.durationMinutes ?? existing.durationMinutes
      const nextPrice =
        body.data.priceCents !== undefined
          ? body.data.priceCents
          : existing.priceCents
      await prisma.$executeRaw`
        UPDATE "AppointmentType"
        SET
          title = ${nextTitle},
          "durationMinutes" = ${nextDuration},
          "priceCents" = ${nextPrice},
          "updatedAt" = NOW()
        WHERE id = ${existing.id}
      `
      const refreshed = await findAppointmentTypeForBusiness(
        req.user.businessId,
        existing.id,
      )
      res.json({
        type: publicAppointmentType(
          refreshed ?? { ...existing, specialistIds: [] },
        ),
      })
    }
  },
)

app.delete(
  '/api/business/me/appointment-types/:id',
  requireBusiness,
  async (req, res) => {
    if (req.user?.role !== 'business') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (await blockIfPaused(req, res)) return
    const existing = await findAppointmentTypeForBusiness(
      req.user.businessId,
      req.params.id,
    )
    if (!existing) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    await prisma.appointmentType.delete({ where: { id: existing.id } })
    res.json({ ok: true })
  },
)

app.get('/api/business/me/specialists', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const business = await prisma.business.findUnique({
    where: { id: req.user.businessId },
    select: { maxSpecialists: true, openingHours: true },
  })
  const specialists = await prisma.specialist.findMany({
    where: { businessId: req.user.businessId },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  })
  const maxSpecialists = business?.maxSpecialists ?? DEFAULT_MAX_SPECIALISTS
  const activeCount = specialists.filter((item) => item.active !== false).length
  res.json({
    maxSpecialists,
    activeCount,
    atLimit: activeCount >= maxSpecialists,
    specialists: specialists.map((item) => ({
      ...publicSpecialist(item),
      availability: normalizeAvailabilityTemplate(
        item.availability,
        business?.openingHours ?? DEFAULT_OPENING_HOURS,
      ),
    })),
  })
})

app.post('/api/business/me/specialists', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (await blockIfPaused(req, res)) return
  const body = z.object({ name: z.string().min(1).max(80) }).safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  const businessId = req.user.businessId
  try {
    const result = await withSerializableRetry(() =>
      prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT id FROM "Business" WHERE id = ${businessId} FOR UPDATE`
          const business = await tx.business.findUnique({
            where: { id: businessId },
            select: {
              openingHours: true,
              availability: true,
              maxSpecialists: true,
            },
          })
          const maxSpecialists = business?.maxSpecialists ?? DEFAULT_MAX_SPECIALISTS
          const activeCount = await tx.specialist.count({
            where: { businessId, active: true },
          })
          if (activeCount >= maxSpecialists) {
            return {
              blocked: true as const,
              maxSpecialists,
            }
          }
          const seedTemplate = normalizeAvailabilityTemplate(
            business?.availability,
            business?.openingHours ?? DEFAULT_OPENING_HOURS,
          )
          const count = await tx.specialist.count({
            where: { businessId },
          })
          const created = await tx.specialist.create({
            data: {
              businessId,
              name: body.data.name.trim(),
              sortOrder: count,
              availability: seedTemplate,
              active: true,
            },
          })
          return {
            blocked: false as const,
            specialist: {
              ...publicSpecialist(created),
              availability: seedTemplate,
            },
          }
        },
        SPECIALIST_TX_OPTIONS,
      ),
    )
    if (result.blocked) {
      res.status(403).json({
        error: `Has alcanzado el máximo de ${result.maxSpecialists} profesionales.`,
        code: 'MAX_SPECIALISTS',
        maxSpecialists: result.maxSpecialists,
      })
      return
    }
    res.status(201).json({ specialist: result.specialist })
  } catch (err) {
    if (isSerializationConflict(err)) {
      res.status(409).json({
        error: SPECIALIST_CONFLICT_ES,
        code: 'SPECIALIST_CONFLICT',
      })
      return
    }
    console.error('create specialist failed', err)
    res.status(500).json({ error: 'Server error' })
  }
})

app.patch(
  '/api/business/me/specialists/:id',
  requireBusiness,
  async (req, res) => {
    if (req.user?.role !== 'business') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (await blockIfPaused(req, res)) return
    const body = z
      .object({
        name: z.string().min(1).max(80).optional(),
        availability: z.unknown().optional(),
        active: z.boolean().optional(),
      })
      .safeParse(req.body)
    if (!body.success) {
      res.status(400).json({ error: 'Invalid payload' })
      return
    }
    const businessId = req.user.businessId
    try {
      const result = await withSerializableRetry(() =>
        prisma.$transaction(
          async (tx) => {
            await tx.$executeRaw`SELECT id FROM "Business" WHERE id = ${businessId} FOR UPDATE`
            const locked = await tx.specialist.findFirst({
              where: { id: req.params.id, businessId },
            })
            if (!locked) return { missing: true as const }

            const biz = await tx.business.findUnique({
              where: { id: businessId },
              select: {
                openingHours: true,
                availability: true,
                maxSpecialists: true,
              },
            })
            if (body.data.active === true && locked.active === false) {
              const maxSpecialists = biz?.maxSpecialists ?? DEFAULT_MAX_SPECIALISTS
              const activeCount = await tx.specialist.count({
                where: { businessId, active: true },
              })
              if (activeCount >= maxSpecialists) {
                return { blocked: true as const, maxSpecialists }
              }
            }
            const data: {
              name?: string
              availability?: AvailabilityTemplate
              active?: boolean
            } = {}
            if (body.data.name !== undefined) data.name = body.data.name.trim()
            if (body.data.active !== undefined) data.active = body.data.active
            if (body.data.availability !== undefined) {
              let template = normalizeAvailabilityTemplate(
                body.data.availability,
                biz?.openingHours ?? DEFAULT_OPENING_HOURS,
              )
              if (cadenceFromAvailabilityRaw(biz?.availability) === 'weekly') {
                template = syncTemplateToWeekly(template)
              }
              data.availability = template
            }
            const updated = await tx.specialist.update({
              where: { id: locked.id },
              data,
            })
            if (updated.active === false) {
              try {
                await tx.$executeRaw`
                  UPDATE "AppointmentType"
                  SET "specialistIds" = array_remove("specialistIds", ${locked.id})
                  WHERE "businessId" = ${businessId}
                `
              } catch (err) {
                if (!isMissingSpecialistIdsColumn(err)) throw err
              }
            }
            return {
              missing: false as const,
              blocked: false as const,
              specialist: {
                ...publicSpecialist(updated),
                availability: normalizeAvailabilityTemplate(
                  updated.availability,
                  biz?.openingHours ?? DEFAULT_OPENING_HOURS,
                ),
              },
            }
          },
          SPECIALIST_TX_OPTIONS,
        ),
      )
      if ('missing' in result && result.missing) {
        res.status(404).json({ error: 'Not found' })
        return
      }
      if ('blocked' in result && result.blocked) {
        res.status(403).json({
          error: `Has alcanzado el máximo de ${result.maxSpecialists} profesionales.`,
          code: 'MAX_SPECIALISTS',
          maxSpecialists: result.maxSpecialists,
        })
        return
      }
      res.json({ specialist: result.specialist })
    } catch (err) {
      if (isSerializationConflict(err)) {
        res.status(409).json({
          error: SPECIALIST_CONFLICT_ES,
          code: 'SPECIALIST_CONFLICT',
        })
        return
      }
      console.error('patch specialist failed', err)
      res.status(500).json({ error: 'Server error' })
    }
  },
)

app.delete(
  '/api/business/me/specialists/:id',
  requireBusiness,
  async (req, res) => {
    if (req.user?.role !== 'business') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (await blockIfPaused(req, res)) return
    const existing = await prisma.specialist.findFirst({
      where: { id: req.params.id, businessId: req.user.businessId },
    })
    if (!existing) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    try {
      await prisma.$executeRaw`
        UPDATE "AppointmentType"
        SET "specialistIds" = array_remove("specialistIds", ${existing.id})
        WHERE "businessId" = ${req.user.businessId}
      `
    } catch (err) {
      if (!isMissingSpecialistIdsColumn(err)) throw err
    }
    // Soft-deactivate so reactivate can re-check maxSpecialists.
    await prisma.specialist.update({
      where: { id: existing.id },
      data: { active: false },
    })
    res.json({ ok: true })
  },
)

/** Owner: upload/replace specialist profile photo (client-resized JPEG/PNG/WebP data URL). */
app.post(
  '/api/business/me/specialists/:id/photo',
  requireBusiness,
  async (req, res) => {
    if (req.user?.role !== 'business') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (await blockIfPaused(req, res)) return
    const body = z
      .object({ imageDataUrl: z.string().min(32).max(400_000) })
      .safeParse(req.body)
    if (!body.success) {
      res.status(400).json({
        error: 'Imagen no válida.',
        code: 'PHOTO_INVALID',
      })
      return
    }
    const parsed = parsePhotoDataUrl(body.data.imageDataUrl)
    if (!parsed) {
      res.status(400).json({
        error: 'Usa una foto JPEG, PNG o WebP de menos de 200 KB.',
        code: 'PHOTO_INVALID',
      })
      return
    }
    const existing = await prisma.specialist.findFirst({
      where: { id: req.params.id, businessId: req.user.businessId },
    })
    if (!existing) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    try {
      const photoUrl = await storeSpecialistPhoto({
        businessId: req.user.businessId,
        specialistId: existing.id,
        photo: parsed,
        previousUrl: existing.photoUrl,
      })
      const updated = await prisma.specialist.update({
        where: { id: existing.id },
        data: { photoUrl },
      })
      const business = await prisma.business.findUnique({
        where: { id: req.user.businessId },
        select: { openingHours: true },
      })
      res.json({
        specialist: {
          ...publicSpecialist(updated),
          availability: normalizeAvailabilityTemplate(
            updated.availability,
            business?.openingHours ?? DEFAULT_OPENING_HOURS,
          ),
        },
      })
    } catch (err) {
      console.error('specialist photo upload failed', err)
      res.status(503).json({
        error: 'No se pudo guardar la foto. Inténtalo de nuevo.',
        code: 'PHOTO_UNAVAILABLE',
      })
    }
  },
)

app.delete(
  '/api/business/me/specialists/:id/photo',
  requireBusiness,
  async (req, res) => {
    if (req.user?.role !== 'business') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (await blockIfPaused(req, res)) return
    const existing = await prisma.specialist.findFirst({
      where: { id: req.params.id, businessId: req.user.businessId },
    })
    if (!existing) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    await deleteStoredSpecialistPhoto(existing.photoUrl)
    const updated = await prisma.specialist.update({
      where: { id: existing.id },
      data: { photoUrl: null },
    })
    const business = await prisma.business.findUnique({
      where: { id: req.user.businessId },
      select: { openingHours: true },
    })
    res.json({
      specialist: {
        ...publicSpecialist(updated),
        availability: normalizeAvailabilityTemplate(
          updated.availability,
          business?.openingHours ?? DEFAULT_OPENING_HOURS,
        ),
      },
    })
  },
)

/** Owner: business-level availability template (when no specialists). */
app.get('/api/business/me/availability', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  try {
    const resolved = await resolveAvailabilityTemplate(req.user.businessId)
    const business = await prisma.business.findUnique({
      where: { id: req.user.businessId },
      select: { availability: true },
    })
    res.json({
      availability: resolved.template,
      openingHours: resolved.openingHours,
      availabilityCadence: cadenceFromAvailabilityRaw(business?.availability),
    })
  } catch (err) {
    console.error('owner availability failed', err)
    res.status(500).json({ error: 'Failed to load availability' })
  }
})

app.put('/api/business/me/availability', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (await blockIfPaused(req, res)) return
  const body = z.object({ availability: z.unknown() }).safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  const current = await prisma.business.findUnique({
    where: { id: req.user.businessId },
    select: { openingHours: true, availability: true },
  })
  if (!current) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  const cadence = cadenceFromAvailabilityRaw(current.availability)
  let template = normalizeAvailabilityTemplate(
    body.data.availability,
    current.openingHours ?? DEFAULT_OPENING_HOURS,
  )
  if (cadence === 'weekly') {
    template = syncTemplateToWeekly(template)
  }
  const packed = packAvailability(template, cadence, current.availability)
  const mirrored = openingHoursFromTemplate(template)
  await prisma.business.update({
    where: { id: req.user.businessId },
    data: {
      availability: packed,
      openingHours: mirrored,
    },
  })
  res.json({
    availability: template,
    openingHours: mirrored,
    availabilityCadence: cadence,
  })
})

/** Busy slots only — no customer PII. Includes duration for adaptive overlap. */
app.get('/api/business/:id/availability', async (req, res) => {
  try {
    const specialistId =
      typeof req.query.specialistId === 'string' && req.query.specialistId
        ? req.query.specialistId
        : null
    const studioStatus = await prisma.business.findUnique({
      where: { id: req.params.id },
      select: { status: true },
    })
    if (isBillingReadOnly(studioStatus?.status)) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    const specialists = await prisma.specialist.findMany({
      where: { businessId: req.params.id, active: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        name: true,
        sortOrder: true,
        active: true,
        photoUrl: true,
      },
    })
    if (specialists.length > 0 && !specialistId) {
      const business = await prisma.business.findUnique({
        where: { id: req.params.id },
        select: {
          closedDates: true,
          closedWeekdays: true,
          openDates: true,
          availability: true,
        },
      })
      res.json({
        slots: [],
        specialists: specialists.map(publicSpecialist),
        openingHours: DEFAULT_OPENING_HOURS,
        availability: normalizeAvailabilityTemplate(null, DEFAULT_OPENING_HOURS),
        availabilityCadence: cadenceFromAvailabilityRaw(business?.availability),
        requiresSpecialist: true,
        ...publicClosedDays(business),
      })
      return
    }
    if (specialists.length > 0 && specialistId) {
      const known = specialists.some((item) => item.id === specialistId)
      if (!known) {
        res.status(400).json({ error: 'Unknown specialist' })
        return
      }
    }
    const resolved = await resolveAvailabilityTemplate(
      req.params.id,
      specialistId,
    )
    const slots = await prisma.appointment.findMany({
      where: {
        businessId: req.params.id,
        ...(specialistId
          ? { specialistId }
          : specialists.length === 0
            ? { specialistId: null }
            : {}),
      },
      select: {
        date: true,
        time: true,
        durationMinutes: true,
        specialistId: true,
      },
    })
    const business = await prisma.business.findUnique({
      where: { id: req.params.id },
      select: {
        closedDates: true,
        closedWeekdays: true,
        openDates: true,
        availability: true,
      },
    })
    res.json({
      slots,
      specialists: specialists.map(publicSpecialist),
      openingHours: resolved.openingHours,
      availability: resolved.template,
      availabilityCadence: cadenceFromAvailabilityRaw(business?.availability),
      requiresSpecialist: specialists.length > 0,
      specialistId: resolved.specialistId,
      ...publicClosedDays(business),
    })
  } catch (err) {
    console.error('availability failed', err)
    if (err instanceof Error && err.message === 'SPECIALIST_NOT_FOUND') {
      res.status(400).json({ error: 'Unknown specialist' })
      return
    }
    res.json({
      slots: [],
      specialists: [],
      openingHours: DEFAULT_OPENING_HOURS,
      availability: normalizeAvailabilityTemplate(null, DEFAULT_OPENING_HOURS),
      availabilityCadence: DEFAULT_AVAILABILITY_CADENCE,
      requiresSpecialist: false,
      ...publicClosedDays(null),
    })
  }
})

/** Owner: holiday / closed calendar days (no hours). */
app.get('/api/business/me/closed-dates', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const business = await prisma.business.findUniqueOrThrow({
    where: { id: req.user.businessId },
    select: {
      closedDates: true,
      closedWeekdays: true,
      openDates: true,
    },
  })
  res.json(publicClosedDays(business))
})

app.put('/api/business/me/closed-dates', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (await blockIfPaused(req, res)) return
  const body = z
    .object({
      closedDates: z.array(z.string()),
      closedWeekdays: z.array(z.number()).optional(),
      openDates: z.array(z.string()).optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  const closedDates = normalizeClosedDates(body.data.closedDates)
  const closedWeekdays = normalizeClosedWeekdays(
    body.data.closedWeekdays ?? [],
  )
  const openDates = normalizeOpenDates(body.data.openDates ?? [])
  const nextPolicy = {
    dates: closedDates,
    weekdays: closedWeekdays,
    openDates,
  }

  const current = await prisma.business.findUniqueOrThrow({
    where: { id: req.user.businessId },
    select: {
      closedDates: true,
      closedWeekdays: true,
      openDates: true,
    },
  })
  const prevPolicy = closedPolicyFromBusiness(current)

  const appointments = await prisma.appointment.findMany({
    where: { businessId: req.user.businessId },
    select: { date: true },
  })
  const blocksClose = appointments.some((apt) => {
    const wasClosed = isClosedDate(apt.date, prevPolicy)
    const willBeClosed = isClosedDate(apt.date, nextPolicy)
    return !wasClosed && willBeClosed
  })
  if (blocksClose) {
    res.status(409).json({ error: 'Appointments on closed day' })
    return
  }

  const updated = await prisma.business.update({
    where: { id: req.user.businessId },
    data: { closedDates, closedWeekdays, openDates },
    select: {
      closedDates: true,
      closedWeekdays: true,
      openDates: true,
    },
  })
  res.json(publicClosedDays(updated))
})

app.get('/api/business/:id/specialists', async (req, res) => {
  try {
    const studio = await prisma.business.findUnique({
      where: { id: req.params.id },
      select: { status: true },
    })
    if (isBillingReadOnly(studio?.status)) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    const specialists = await prisma.specialist.findMany({
      where: { businessId: req.params.id, active: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        name: true,
        sortOrder: true,
        active: true,
        photoUrl: true,
      },
    })
    res.json({ specialists: specialists.map(publicSpecialist) })
  } catch (err) {
    console.error('specialists failed', err)
    res.json({ specialists: [] })
  }
})

/** Public cita types for a business (empty → client uses 1h default, no picker). */
app.get('/api/business/:id/appointment-types', async (req, res) => {
  try {
    const types = await listAppointmentTypesForBusiness(req.params.id)
    res.json({
      types: types.map(publicAppointmentType),
    })
  } catch (err) {
    console.error('appointment-types failed', err)
    res.json({ types: [] })
  }
})

/**
 * Customer phone probe / legacy login.
 * When CUSTOMER_OTP_REQUIRED=false: issues session from phone alone (risk).
 * Default (unset/true): exists probe only — no session without OTP verify.
 */
app.post('/api/auth/customer', async (req, res) => {
  const body = z.object({ phone: z.string().min(8) }).safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid phone' })
    return
  }
  const phone = digits(body.data.phone)
  const existing = await prisma.customer.findUnique({ where: { phone } })
  if (!existing) {
    res.json({ exists: false, phone, otpRequired: isCustomerOtpRequired() })
    return
  }
  if (!isCustomerOtpRequired()) {
    const token = signToken(
      {
        role: 'customer',
        customerId: existing.id,
        phone: existing.phone,
        name: existing.name,
      },
      CUSTOMER_SESSION_TTL,
    )
    res.json({
      exists: true,
      otpRequired: false,
      token,
      session: {
        role: 'customer',
        phone: existing.phone,
        name: existing.name,
      },
    })
    return
  }
  res.json({
    exists: true,
    phone: existing.phone,
    otpRequired: true,
  })
})

app.get('/api/auth/customer/otp-required', (_req, res) => {
  res.json({ otpRequired: isCustomerOtpRequired() })
})

app.post('/api/auth/customer/otp', async (req, res) => {
  const body = z
    .object({
      phone: z.string().min(8).max(40),
      channel: z.enum(['whatsapp', 'sms']).optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  try {
    const result = await sendCustomerLoginOtp(body.data)
    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        ...('code' in result && result.code ? { code: result.code } : {}),
      })
      return
    }
    res.json({
      ok: true,
      phone: result.phone,
      channel: result.channel,
      ...(result.devCode ? { devCode: result.devCode } : {}),
    })
  } catch (err) {
    console.error('customer otp failed', err)
    res.status(500).json({ error: 'Server error' })
  }
})

app.post('/api/auth/customer/verify', async (req, res) => {
  const body = z
    .object({
      phone: z.string().min(8).max(40),
      code: z.string().trim().min(4).max(10),
      name: z.string().trim().min(2).max(120).optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  try {
    const result = await verifyCustomerLogin(body.data)
    if (!result.ok) {
      if ('needsName' in result && result.needsName) {
        res.status(404).json({
          exists: false,
          needsName: true,
          phone: result.phone,
          error: result.error,
        })
        return
      }
      res.status(result.status).json({
        error: result.error,
        ...('code' in result && result.code ? { code: result.code } : {}),
      })
      return
    }
    const token = signToken(
      {
        role: 'customer',
        customerId: result.customer.id,
        phone: result.customer.phone,
        name: result.customer.name,
      },
      CUSTOMER_SESSION_TTL,
    )
    res.json({
      exists: true,
      token,
      session: {
        role: 'customer',
        phone: result.customer.phone,
        name: result.customer.name,
      },
    })
  } catch (err) {
    console.error('customer verify failed', err)
    res.status(500).json({ error: 'Server error' })
  }
})

/** Register after OTP (or phone-only when CUSTOMER_OTP_REQUIRED=false). */
app.post('/api/auth/customer/register', async (req, res) => {
  const body = z
    .object({
      phone: z.string().min(8),
      name: z.string().min(2),
      code: z.string().trim().min(4).max(10).optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  try {
    if (!isCustomerOtpRequired()) {
      const phone = digits(body.data.phone)
      const name = body.data.name.trim()
      const customer = await prisma.customer.upsert({
        where: { phone },
        update: { name },
        create: { phone, name },
      })
      const token = signToken(
        {
          role: 'customer',
          customerId: customer.id,
          phone: customer.phone,
          name: customer.name,
        },
        CUSTOMER_SESSION_TTL,
      )
      res.json({
        token,
        session: {
          role: 'customer',
          phone: customer.phone,
          name: customer.name,
        },
      })
      return
    }
    if (!body.data.code) {
      res.status(400).json({ error: 'Invalid payload' })
      return
    }
    const result = await verifyCustomerLogin({
      phone: body.data.phone,
      code: body.data.code,
      name: body.data.name,
    })
    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        ...('code' in result && result.code ? { code: result.code } : {}),
      })
      return
    }
    const token = signToken(
      {
        role: 'customer',
        customerId: result.customer.id,
        phone: result.customer.phone,
        name: result.customer.name,
      },
      CUSTOMER_SESSION_TTL,
    )
    res.json({
      token,
      session: {
        role: 'customer',
        phone: result.customer.phone,
        name: result.customer.name,
      },
    })
  } catch (err) {
    console.error('customer register failed', err)
    res.status(500).json({ error: 'Server error' })
  }
})

app.post('/api/auth/business/login', async (req, res) => {
  const body = z
    .object({ phone: z.string().min(8), password: z.string().min(4) })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  await ensureDemoBusiness()
  const phone = digits(body.data.phone)
  const owner = await findOwnerLogin(phone)
  if (!owner) {
    res.status(401).json({ error: 'Invalid credentials' })
    return
  }
  const ok = await bcrypt.compare(body.data.password, owner.passwordHash)
  if (!ok) {
    res.status(401).json({ error: 'Invalid credentials' })
    return
  }
  const token = signToken({
    role: 'business',
    businessId: owner.businessId,
    phone: owner.phone,
    name: owner.name,
  })
  const payload = await loadPublicBusiness(owner.businessId)
  res.json({
    token,
    session: { role: 'business', phone: owner.phone, name: owner.name },
    business: payload,
  })
})

app.get('/api/me', requireAuth, async (req, res) => {
  res.json({ session: req.user })
})

app.patch('/api/customers/me', requireCustomer, async (req, res) => {
  const body = z.object({ name: z.string().min(2) }).safeParse(req.body)
  if (!body.success || req.user?.role !== 'customer') {
    res.status(400).json({ error: 'Invalid name' })
    return
  }
  const name = body.data.name.trim()
  const customer = await prisma.customer.update({
    where: { id: req.user.customerId },
    data: { name },
  })
  await prisma.appointment.updateMany({
    where: { customerId: customer.id },
    data: { customerName: name },
  })
  const token = signToken(
    {
      role: 'customer',
      customerId: customer.id,
      phone: customer.phone,
      name: customer.name,
      ...(req.user.demo
        ? { demo: true, businessId: req.user.businessId }
        : {}),
    },
    req.user.demo ? '24h' : '30d',
  )
  res.json({
    token,
    session: {
      role: 'customer',
      phone: customer.phone,
      name: customer.name,
      ...(req.user.demo ? { demo: true } : {}),
    },
  })
})

app.delete('/api/customers/me', requireCustomer, async (req, res) => {
  if (req.user?.role !== 'customer') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (rejectDemoMutation(req, res)) return
  await prisma.customer.delete({ where: { id: req.user.customerId } })
  res.json({ ok: true })
})

app.get('/api/appointments', requireAuth, async (req, res) => {
  if (req.user?.role === 'customer') {
    const list = await prisma.appointment.findMany({
      where: {
        customerId: req.user.customerId,
        ...(req.user.demo && req.user.businessId
          ? { businessId: req.user.businessId }
          : {}),
      },
      orderBy: [{ date: 'asc' }, { time: 'asc' }],
    })
    res.json({ appointments: list })
    return
  }
  if (req.user?.role === 'business') {
    const list = await prisma.appointment.findMany({
      where: { businessId: req.user.businessId },
      orderBy: [{ date: 'asc' }, { time: 'asc' }],
    })
    res.json({ appointments: list })
    return
  }
  res.status(403).json({ error: 'Forbidden' })
})

/**
 * Owner customer directory: Customer accounts (phone + name) that booked this
 * business or are on its waiting list. Intentional: Customer has no business
 * link, so /reserva registrants without appointment/waitlist stay invisible
 * (documented in AGENTS.md). Walk-ins with no phone never create a Customer.
 */
app.get('/api/business/me/customers', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const businessId = req.user.businessId
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { availability: true, isDemo: true },
  })
  const waitingSettings = readBusinessSettings(business?.availability)
  const waitingIds = waitingListEnabled(business)
    ? waitingSettings.waitingList.map((e) => e.customerId)
    : []
  const booked = await prisma.appointment.findMany({
    where: { businessId, customerId: { not: null } },
    select: { customerId: true },
    distinct: ['customerId'],
  })
  const ids = [
    ...new Set([
      ...waitingIds,
      ...booked
        .map((a) => a.customerId)
        .filter((id): id is string => Boolean(id)),
    ]),
  ]
  const customers =
    ids.length === 0
      ? []
      : await prisma.customer.findMany({
          where: { id: { in: ids } },
          orderBy: { name: 'asc' },
          select: { id: true, phone: true, name: true },
        })
  res.json({ customers })
})

/**
 * Owner: create appointment for existing customer, new (name+phone), or walk-in
 * (name only, no phone → no Customer account). Conflict rules match booking:
 * horizon, closed days, hours, overlap.
 */
app.post('/api/business/me/appointments', requireBusiness, async (req, res) => {
  if (await blockIfPaused(req, res)) return

  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const body = z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      time: z.string().regex(/^\d{2}:\d{2}$/),
      customerName: z.string().min(1).optional(),
      customerPhone: z.string().optional(),
      service: z.string().min(1).optional(),
      appointmentTypeId: z.string().min(1).optional(),
      durationMinutes: z.number().int().optional(),
      specialistId: z.string().min(1).optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }

  const studio = await prisma.business.findUnique({
    where: { id: req.user.businessId },
    select: {
      callingPrefix: true,
      closedDates: true,
      closedWeekdays: true,
      openDates: true,
      slotStartIntervalMinutes: true,
      availability: true,
    },
  })
  if (!studio) {
    res.status(404).json({ error: 'Business not found' })
    return
  }
  const slotStartIntervalMinutes = normalizeSlotStartInterval(
    studio.slotStartIntervalMinutes,
  )
  const availabilityCadence = cadenceFromAvailabilityRaw(studio.availability)

  const prefix = studio.callingPrefix || DEFAULT_CALLING_PREFIX
  const rawPhone = (body.data.customerPhone || '').trim()
  const phone = rawPhone ? digits(rawPhone, prefix) : ''
  if (rawPhone && phone.length < 8) {
    res.status(400).json({ error: 'Invalid phone' })
    return
  }

  let customerId: string | null = null
  let customerPhone = ''
  let customerName = (body.data.customerName || '').trim()

  if (phone) {
    const existingCustomer = await prisma.customer.findUnique({
      where: { phone },
    })
    if (!customerName) {
      customerName = (existingCustomer?.name || '').trim()
    }
    if (customerName.length < 2) {
      res.status(400).json({ error: 'Invalid name' })
      return
    }
    const customer = await prisma.customer.upsert({
      where: { phone },
      create: { phone, name: customerName },
      update:
        existingCustomer && existingCustomer.name === customerName
          ? {}
          : { name: customerName },
    })
    customerId = customer.id
    customerPhone = customer.phone
    customerName = customer.name
  } else {
    if (customerName.length < 2) {
      res.status(400).json({ error: 'Invalid name' })
      return
    }
  }

  let service = body.data.service?.trim() || 'appointment'
  let durationMinutes: number = DEFAULT_DURATION_MINUTES
  let appointmentTypeId: string | null = null

  if (body.data.appointmentTypeId) {
    const type = await findAppointmentTypeForBusiness(
      req.user.businessId,
      body.data.appointmentTypeId,
    )
    if (!type) {
      res.status(400).json({ error: 'Unknown appointment type' })
      return
    }
    service = type.title
    durationMinutes = type.durationMinutes
    appointmentTypeId = type.id
  } else if (body.data.durationMinutes !== undefined) {
    if (!isAllowedDuration(body.data.durationMinutes)) {
      res.status(400).json({ error: 'Invalid duration' })
      return
    }
    durationMinutes = body.data.durationMinutes
  }

  if (!isBookableDateKey(body.data.date)) {
    res.status(400).json({ error: 'Date outside booking window' })
    return
  }

  if (isClosedDate(body.data.date, closedPolicyFromBusiness(studio))) {
    res.status(400).json({ error: 'Business closed that day' })
    return
  }

  // Owner may force any active specialist even outside the type mapping
  // (customer booking still enforces specialistAllowedForType).
  const specialists = await prisma.specialist.findMany({
    where: { businessId: req.user.businessId, active: true },
    select: { id: true },
  })
  let specialistId: string | null = null
  if (specialists.length > 0) {
    if (!body.data.specialistId) {
      res.status(400).json({ error: 'Specialist required' })
      return
    }
    if (!specialists.some((item) => item.id === body.data.specialistId)) {
      res.status(400).json({ error: 'Unknown specialist' })
      return
    }
    specialistId = body.data.specialistId
  } else if (body.data.specialistId) {
    res.status(400).json({ error: 'Unknown specialist' })
    return
  }

  let resolved
  try {
    resolved = await resolveAvailabilityTemplate(
      req.user.businessId,
      specialistId,
    )
  } catch {
    res.status(400).json({ error: 'Unknown specialist' })
    return
  }
  const dayWindows = windowsForAvailabilityDate(
    resolved.template,
    body.data.date,
    availabilityCadence,
  )
  if (
    !isValidSlotStart(
      body.data.time,
      durationMinutes,
      dayWindows,
      slotStartIntervalMinutes,
    )
  ) {
    res.status(400).json({ error: 'Outside business hours' })
    return
  }

  const dayBusy = await prisma.appointment.findMany({
    where: {
      businessId: req.user.businessId,
      date: body.data.date,
      specialistId,
    },
    select: { date: true, time: true, durationMinutes: true },
  })
  if (
    overlapsBusy(body.data.time, durationMinutes, dayBusy, body.data.date)
  ) {
    res.status(409).json({ error: 'Slot unavailable' })
    return
  }

  try {
    const appointment = await prisma.appointment.create({
      data: {
        businessId: req.user.businessId,
        customerId,
        customerPhone,
        customerName,
        date: body.data.date,
        time: body.data.time,
        service,
        durationMinutes,
        appointmentTypeId,
        specialistId,
      },
    })
    await autoRemoveFromWaitingList(req.user.businessId, customerId)
    res.status(201).json({ appointment })
  } catch {
    res.status(409).json({ error: 'Slot unavailable' })
  }
})

app.post('/api/appointments', requireCustomer, async (req, res) => {
  if (req.user?.role !== 'customer') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const body = z
    .object({
      businessId: z.string().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      time: z.string().regex(/^\d{2}:\d{2}$/),
      service: z.string().min(1).optional(),
      appointmentTypeId: z.string().min(1).optional(),
      durationMinutes: z.number().int().optional(),
      specialistId: z.string().min(1).optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  const bookable = await prisma.business.findUnique({
    where: { id: body.data.businessId },
    select: { status: true },
  })
  if (!bookable || isBillingReadOnly(bookable.status)) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  const customer = await prisma.customer.findUniqueOrThrow({
    where: { id: req.user.customerId },
  })
  const now = new Date()
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')

  let service = body.data.service?.trim() || 'appointment'
  let durationMinutes: number = DEFAULT_DURATION_MINUTES
  let appointmentTypeId: string | null = null
  let typeSpecialistIds: string[] = []

  if (body.data.appointmentTypeId) {
    const type = await findAppointmentTypeForBusiness(
      body.data.businessId,
      body.data.appointmentTypeId,
    )
    if (!type) {
      res.status(400).json({ error: 'Unknown appointment type' })
      return
    }
    service = type.title
    durationMinutes = type.durationMinutes
    appointmentTypeId = type.id
    typeSpecialistIds = type.specialistIds ?? []
  } else if (body.data.durationMinutes !== undefined) {
    if (!isAllowedDuration(body.data.durationMinutes)) {
      res.status(400).json({ error: 'Invalid duration' })
      return
    }
    durationMinutes = body.data.durationMinutes
  }

  if (!isBookableDateKey(body.data.date)) {
    res.status(400).json({ error: 'Date outside booking window' })
    return
  }

  const studio = await prisma.business.findUnique({
    where: { id: body.data.businessId },
    select: {
      maxUpcomingAppointments: true,
      availability: true,
      closedDates: true,
      closedWeekdays: true,
      openDates: true,
      slotStartIntervalMinutes: true,
    },
  })
  if (!studio) {
    res.status(404).json({ error: 'Business not found' })
    return
  }
  const slotStartIntervalMinutes = normalizeSlotStartInterval(
    studio.slotStartIntervalMinutes,
  )
  const availabilityCadence = cadenceFromAvailabilityRaw(studio.availability)
  if (isClosedDate(body.data.date, closedPolicyFromBusiness(studio))) {
    res.status(400).json({ error: 'Business closed that day' })
    return
  }

  const specialists = await prisma.specialist.findMany({
    where: { businessId: body.data.businessId, active: true },
    select: { id: true },
  })
  let specialistId: string | null = null
  if (specialists.length > 0) {
    if (!body.data.specialistId) {
      res.status(400).json({ error: 'Specialist required' })
      return
    }
    if (!specialists.some((item) => item.id === body.data.specialistId)) {
      res.status(400).json({ error: 'Unknown specialist' })
      return
    }
    if (!specialistAllowedForType(body.data.specialistId, typeSpecialistIds)) {
      res.status(400).json({ error: 'Specialist not allowed for type' })
      return
    }
    specialistId = body.data.specialistId
  } else if (body.data.specialistId) {
    res.status(400).json({ error: 'Unknown specialist' })
    return
  }

  const maxUpcoming = clampMaxUpcoming(studio.maxUpcomingAppointments)
  const upcomingCount = await prisma.appointment.count({
    where: {
      customerId: customer.id,
      businessId: body.data.businessId,
      date: { gte: today },
    },
  })
  if (upcomingCount >= maxUpcoming) {
    res.status(409).json({
      error: 'Appointment limit reached',
      maxUpcomingAppointments: maxUpcoming,
    })
    return
  }

  let resolved
  try {
    resolved = await resolveAvailabilityTemplate(
      body.data.businessId,
      specialistId,
    )
  } catch {
    res.status(400).json({ error: 'Unknown specialist' })
    return
  }
  const dayWindows = windowsForAvailabilityDate(
    resolved.template,
    body.data.date,
    availabilityCadence,
  )
  if (
    !isValidSlotStart(
      body.data.time,
      durationMinutes,
      dayWindows,
      slotStartIntervalMinutes,
    )
  ) {
    res.status(400).json({ error: 'Outside business hours' })
    return
  }

  const dayBusy = await prisma.appointment.findMany({
    where: {
      businessId: body.data.businessId,
      date: body.data.date,
      specialistId: specialistId,
    },
    select: { date: true, time: true, durationMinutes: true },
  })
  if (
    overlapsBusy(body.data.time, durationMinutes, dayBusy, body.data.date)
  ) {
    res.status(409).json({ error: 'Slot unavailable' })
    return
  }

  try {
    const appointment = await prisma.appointment.create({
      data: {
        businessId: body.data.businessId,
        customerId: customer.id,
        customerPhone: customer.phone,
        customerName: customer.name,
        date: body.data.date,
        time: body.data.time,
        service,
        durationMinutes,
        appointmentTypeId,
        specialistId,
      },
    })
    await autoRemoveFromWaitingList(body.data.businessId, customer.id)
    res.status(201).json({ appointment })
  } catch {
    res.status(409).json({ error: 'Slot unavailable' })
  }
})

/** Owner: reschedule appointment day/time (and specialist when applicable). */
app.patch('/api/appointments/:id', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (await blockIfPaused(req, res)) return
  const body = z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      time: z.string().regex(/^\d{2}:\d{2}$/),
      specialistId: z.string().min(1).nullable().optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }

  const appointment = await prisma.appointment.findUnique({
    where: { id: req.params.id },
  })
  if (!appointment || appointment.businessId !== req.user.businessId) {
    res.status(404).json({ error: 'Not found' })
    return
  }

  if (!isBookableDateKey(body.data.date)) {
    res.status(400).json({ error: 'Date outside booking window' })
    return
  }

  const studio = await prisma.business.findUnique({
    where: { id: req.user.businessId },
    select: {
      closedDates: true,
      closedWeekdays: true,
      openDates: true,
      slotStartIntervalMinutes: true,
      availability: true,
    },
  })
  const slotStartIntervalMinutes = normalizeSlotStartInterval(
    studio?.slotStartIntervalMinutes,
  )
  const availabilityCadence = cadenceFromAvailabilityRaw(studio?.availability)
  if (isClosedDate(body.data.date, closedPolicyFromBusiness(studio))) {
    res.status(400).json({ error: 'Business closed that day' })
    return
  }

  // Owner reschedule / change-specialist: any active specialist is allowed
  // even when the appointment type mapping would exclude them.
  const specialists = await prisma.specialist.findMany({
    where: { businessId: req.user.businessId, active: true },
    select: { id: true },
  })
  let specialistId: string | null = appointment.specialistId
  if (specialists.length > 0) {
    const requested =
      body.data.specialistId === undefined
        ? appointment.specialistId
        : body.data.specialistId
    if (!requested) {
      res.status(400).json({ error: 'Specialist required' })
      return
    }
    if (!specialists.some((item) => item.id === requested)) {
      res.status(400).json({ error: 'Unknown specialist' })
      return
    }
    specialistId = requested
  } else {
    specialistId = null
  }

  let resolved
  try {
    resolved = await resolveAvailabilityTemplate(
      req.user.businessId,
      specialistId,
    )
  } catch {
    res.status(400).json({ error: 'Unknown specialist' })
    return
  }
  const durationMinutes =
    appointment.durationMinutes || DEFAULT_DURATION_MINUTES
  const dayWindows = windowsForAvailabilityDate(
    resolved.template,
    body.data.date,
    availabilityCadence,
  )
  if (
    !isValidSlotStart(
      body.data.time,
      durationMinutes,
      dayWindows,
      slotStartIntervalMinutes,
    )
  ) {
    res.status(400).json({ error: 'Outside business hours' })
    return
  }

  const dayBusy = await prisma.appointment.findMany({
    where: {
      businessId: req.user.businessId,
      date: body.data.date,
      specialistId,
      NOT: { id: appointment.id },
    },
    select: { date: true, time: true, durationMinutes: true },
  })
  if (
    overlapsBusy(body.data.time, durationMinutes, dayBusy, body.data.date)
  ) {
    res.status(409).json({ error: 'Slot unavailable' })
    return
  }

  try {
    const updated = await prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        date: body.data.date,
        time: body.data.time,
        specialistId,
      },
    })
    res.json({ appointment: updated })
  } catch {
    res.status(409).json({ error: 'Slot unavailable' })
  }
})

app.delete('/api/appointments/:id', requireAuth, async (req, res) => {
  const appointment = await prisma.appointment.findUnique({
    where: { id: req.params.id },
  })
  if (!appointment) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  if (req.user?.role === 'business' && (await blockIfPaused(req, res))) return
  const user = req.user!
  const allowed =
    (user.role === 'customer' &&
      Boolean(appointment.customerId) &&
      appointment.customerId === user.customerId) ||
    (user.role === 'business' && appointment.businessId === user.businessId)
  if (!allowed) {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  // Owner may always cancel; customers respect 24h policy (default: block).
  if (user.role === 'customer') {
    const studio = await prisma.business.findUnique({
      where: { id: appointment.businessId },
      select: { availability: true },
    })
    const allowCancelWithin24h = readBusinessSettings(studio?.availability)
      .allowCancelWithin24h
    if (
      !allowCancelWithin24h &&
      isWithinCancelBlockWindow(appointment.date, appointment.time)
    ) {
      res.status(403).json({
        error: 'Cancel not allowed within 24 hours',
        code: 'CANCEL_TOO_LATE',
      })
      return
    }
  }
  await prisma.appointment.delete({ where: { id: appointment.id } })
  res.json({ ok: true })
})

type WaitingListPublicEntry = {
  customerId: string
  name: string
  phone: string
  joinedAt: string
}

async function loadWaitingListEntries(
  businessId: string,
  settings: BusinessSettings,
): Promise<WaitingListPublicEntry[]> {
  if (settings.waitingList.length === 0) return []
  const ids = settings.waitingList.map((entry) => entry.customerId)
  const customers = await prisma.customer.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, phone: true },
  })
  const byId = new Map(customers.map((item) => [item.id, item]))
  const entries: WaitingListPublicEntry[] = []
  for (const entry of settings.waitingList) {
    const customer = byId.get(entry.customerId)
    if (!customer) continue
    entries.push({
      customerId: customer.id,
      name: customer.name,
      phone: customer.phone,
      joinedAt: entry.joinedAt,
    })
  }
  return entries
}

/** Owner: generic waiting list (not day/slot specific). */
app.get('/api/business/me/waiting-list', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const business = await prisma.business.findUnique({
    where: { id: req.user.businessId },
    select: { availability: true, isDemo: true },
  })
  if (!business) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  const settings = readBusinessSettings(business.availability)
  if (!waitingListEnabled(business)) {
    res.json({ entries: [] })
    return
  }
  const entries = await loadWaitingListEntries(req.user.businessId, settings)
  res.json({ entries })
})

app.post('/api/business/me/waiting-list', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  if (await blockIfPaused(req, res)) return
  const body = z
    .object({
      customerId: z.string().min(1).optional(),
      phone: z.string().optional(),
      name: z.string().optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }

  const business = await prisma.business.findUnique({
    where: { id: req.user.businessId },
    select: {
      availability: true,
      openingHours: true,
      callingPrefix: true,
      isDemo: true,
    },
  })
  if (!business) {
    res.status(404).json({ error: 'Not found' })
    return
  }

  let customerId = body.data.customerId?.trim() || ''
  if (customerId) {
    const known = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true },
    })
    if (!known) {
      res.status(404).json({ error: 'Customer not found' })
      return
    }
  } else {
    const prefix = business.callingPrefix || DEFAULT_CALLING_PREFIX
    const rawPhone = (body.data.phone || '').trim()
    const phone = rawPhone ? digits(rawPhone, prefix) : ''
    const name = (body.data.name || '').trim()
    if (phone.length < 8 || name.length < 2) {
      res.status(400).json({ error: 'Invalid customer' })
      return
    }
    const customer = await prisma.customer.upsert({
      where: { phone },
      create: { phone, name },
      update: { name },
    })
    customerId = customer.id
  }

  const settings = readBusinessSettings(business.availability)
  if (!waitingListEnabled(business)) {
    res.status(403).json({
      error: 'La lista de espera no está activa.',
      code: 'WAITING_LIST_OFF',
    })
    return
  }
  const next = addToWaitingList(settings, customerId)
  await persistBusinessSettings(req.user.businessId, business, next)
  // TODO(whatsapp): optional notify when owner adds someone to the waiting list.
  const entries = await loadWaitingListEntries(req.user.businessId, next)
  res.status(201).json({ entries })
})

app.delete(
  '/api/business/me/waiting-list/:customerId',
  requireBusiness,
  async (req, res) => {
    if (req.user?.role !== 'business') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (await blockIfPaused(req, res)) return
    const customerId = req.params.customerId
    const business = await prisma.business.findUnique({
      where: { id: req.user.businessId },
      select: { availability: true, openingHours: true, isDemo: true },
    })
    if (!business) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    const settings = readBusinessSettings(business.availability)
    if (!waitingListEnabled(business)) {
      res.json({ entries: [] })
      return
    }
    const next = removeFromWaitingList(settings, customerId)
    await persistBusinessSettings(req.user.businessId, business, next)
    const entries = await loadWaitingListEntries(req.user.businessId, next)
    res.json({ entries })
  },
)

/** Customer: am I on this business waiting list? */
app.get(
  '/api/business/:id/waiting-list/me',
  requireCustomer,
  async (req, res) => {
    if (req.user?.role !== 'customer') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    const business = await prisma.business.findUnique({
      where: { id: req.params.id },
      select: { availability: true, isDemo: true },
    })
    if (!business) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    const settings = readBusinessSettings(business.availability)
    res.json({
      onWaitingList:
        waitingListEnabled(business) &&
        customerOnWaitingList(settings, req.user.customerId),
    })
  },
)

app.post(
  '/api/business/:id/waiting-list/me',
  requireCustomer,
  async (req, res) => {
    if (req.user?.role !== 'customer') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    const business = await prisma.business.findUnique({
      where: { id: req.params.id },
      select: { availability: true, openingHours: true, isDemo: true },
    })
    if (!business) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    const settings = readBusinessSettings(business.availability)
    if (!waitingListEnabled(business)) {
      res.status(403).json({
        error: 'La lista de espera no está activa.',
        code: 'WAITING_LIST_OFF',
      })
      return
    }
    const next = addToWaitingList(settings, req.user.customerId)
    await persistBusinessSettings(req.params.id, business, next)
    // TODO(whatsapp): notify business/customer when waiting-list join is wired.
    res.status(201).json({ onWaitingList: true })
  },
)

app.delete(
  '/api/business/:id/waiting-list/me',
  requireCustomer,
  async (req, res) => {
    if (req.user?.role !== 'customer') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    const business = await prisma.business.findUnique({
      where: { id: req.params.id },
      select: { availability: true, openingHours: true, isDemo: true },
    })
    if (!business) {
      res.status(404).json({ error: 'Not found' })
      return
    }
    const settings = readBusinessSettings(business.availability)
    if (!waitingListEnabled(business)) {
      res.json({ onWaitingList: false })
      return
    }
    const next = removeFromWaitingList(settings, req.user.customerId)
    await persistBusinessSettings(req.params.id, business, next)
    res.json({ onWaitingList: false })
  },
)

/** Simple in-memory IP rate limit for landing leads (per instance). */
const leadRateWindowMs = 15 * 60 * 1000
const leadRateMax = 8
const leadRateHits = new Map<string, { count: number; resetAt: number }>()

/** Demo start rate limit — stricter than leads (expensive clone). */
const demoRateWindowMs = 60 * 60 * 1000
const demoRateMax = 6
const demoRateHits = new Map<string, { count: number; resetAt: number }>()

function clientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]!.trim().slice(0, 64)
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64)
}

function allowIpRequest(
  store: Map<string, { count: number; resetAt: number }>,
  ip: string,
  max: number,
  windowMs: number,
): boolean {
  const now = Date.now()
  const row = store.get(ip)
  if (!row || now >= row.resetAt) {
    store.set(ip, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (row.count >= max) return false
  row.count += 1
  return true
}

function allowLeadRequest(ip: string): boolean {
  return allowIpRequest(leadRateHits, ip, leadRateMax, leadRateWindowMs)
}

function allowDemoStart(ip: string): boolean {
  return allowIpRequest(demoRateHits, ip, demoRateMax, demoRateWindowMs)
}

/** Cron auth: Bearer CRON_SECRET only. Reject if secret missing or header wrong. */
function cronAuthorized(req: express.Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim()
  if (!cronSecret) return false
  return req.headers.authorization === `Bearer ${cronSecret}`
}

/**
 * Clone Fisioterapia Alisio sandbox → 24h ticket JWT (both roles).
 * Ticket lives in URL hash on the client; never localStorage.
 */
app.post('/api/demo/start', async (req, res) => {
  const ip = clientIp(req)
  if (!allowDemoStart(ip)) {
    res.status(429).json({ error: 'Too many demo starts' })
    return
  }
  try {
    // Opportunistic cleanup keeps the live cap honest between daily crons.
    await cleanupExpiredDemoSandboxes()
    const live = await countLiveDemoSandboxes()
    if (live >= DEMO_LIVE_CAP) {
      res.status(503).json({ error: 'Demo capacity reached' })
      return
    }
    const sandbox = await createDemoSandbox()
    const ticket = signDemoTicket({
      businessId: sandbox.businessId,
      slug: sandbox.slug,
      ownerPhone: sandbox.ownerPhone,
      luciaCustomerId: sandbox.luciaCustomerId,
      luciaPhone: sandbox.luciaPhone,
      luciaName: sandbox.luciaName,
    })
    res.status(201).json({
      ticket,
      expiresIn: '24h',
      slug: sandbox.slug,
      businessName: 'Fisioterapia Alisio',
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : ''
    if (message === 'DEMO_CAP') {
      res.status(503).json({ error: 'Demo capacity reached' })
      return
    }
    if (message === 'DEMO_PHONE_EXHAUSTED') {
      res.status(503).json({ error: 'Demo temporarily unavailable' })
      return
    }
    console.error('demo start failed', err)
    res.status(500).json({ error: 'Server error' })
  }
})

/** Exchange ticket + role → short-lived session token (claim demo:true). */
app.post('/api/demo/session', async (req, res) => {
  const body = z
    .object({
      ticket: z.string().min(20),
      role: z.enum(['business', 'customer']),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  const claims = verifyDemoTicket(body.data.ticket)
  if (!claims) {
    res.status(401).json({ error: 'Invalid or expired demo ticket' })
    return
  }
  const business = await loadDemoBusiness(claims.businessId)
  if (!business) {
    res.status(410).json({ error: 'Demo expired' })
    return
  }
  try {
    if (body.data.role === 'business') {
      const token = signToken(
        {
          role: 'business',
          businessId: business.id,
          phone: business.phone,
          name: business.name,
          demo: true,
        },
        '24h',
      )
      const payload = await loadPublicBusiness(business.id)
      res.json({
        token,
        session: {
          role: 'business',
          phone: business.phone,
          name: business.name,
          demo: true,
        },
        business: payload,
        slug: business.slug,
        ticket: body.data.ticket,
      })
      return
    }

    const customer = await prisma.customer.findUnique({
      where: { id: claims.luciaCustomerId },
    })
    if (!customer) {
      res.status(410).json({ error: 'Demo expired' })
      return
    }
    const token = signToken(
      {
        role: 'customer',
        customerId: customer.id,
        phone: customer.phone,
        name: customer.name,
        demo: true,
        businessId: business.id,
      },
      '24h',
    )
    const payload = await loadPublicBusiness(business.id)
    res.json({
      token,
      session: {
        role: 'customer',
        phone: customer.phone,
        name: customer.name,
        demo: true,
      },
      business: payload,
      slug: business.slug,
      ticket: body.data.ticket,
    })
  } catch (err) {
    console.error('demo session failed', err)
    res.status(500).json({ error: 'Server error' })
  }
})

/** Combined daily Hobby jobs: demo cleanup + trial + OTP purge. */
async function runDailyCron() {
  const demo = await cleanupExpiredDemoSandboxes()
  const live = await countLiveDemoSandboxes()
  const trial = await runTrialMaintenance()
  const otp = await purgeExpiredOtpChallenges()
  return { ok: true as const, demo: { ...demo, live }, trial, otp }
}

app.post('/api/demo/cleanup', async (req, res) => {
  if (!cronAuthorized(req)) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }
  try {
    res.json(await runDailyCron())
  } catch (err) {
    console.error('daily cron failed', err)
    res.status(500).json({ error: 'Server error' })
  }
})

app.get('/api/demo/cleanup', async (req, res) => {
  if (!cronAuthorized(req)) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }
  try {
    res.json(await runDailyCron())
  } catch (err) {
    console.error('daily cron failed', err)
    res.status(500).json({ error: 'Server error' })
  }
})

/** Signup IP rate limit (OTP + create). Per-destination OTP caps are stricter. */
const signupRateWindowMs = 15 * 60 * 1000
const signupRateMax = 40
const signupRateHits = new Map<string, { count: number; resetAt: number }>()

function allowSignupRequest(ip: string): boolean {
  return allowIpRequest(signupRateHits, ip, signupRateMax, signupRateWindowMs)
}

/** Public status for /registro (open = signupOpen ∧ messaging configured). */
app.get('/api/signup/status', (_req, res) => {
  res.json(signupStatusPayload())
})

app.post('/api/signup/check-slug', async (req, res) => {
  const body = z
    .object({ slug: z.string().trim().min(1).max(80) })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Slug no válido' })
    return
  }
  const slug = normalizeSlugCandidate(body.data.slug)
  const available = await isSlugAvailable(slug)
  res.json({ slug, available })
})

app.post('/api/signup/otp', async (req, res) => {
  if (!isSignupOpen()) {
    res.status(403).json(signupClosedPayload())
    return
  }
  const ip = clientIp(req)
  if (!allowSignupRequest(ip)) {
    res.status(429).json({
      error: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
      code: 'RATE_LIMIT',
    })
    return
  }
  const body = z
    .object({
      phone: z.string().min(8).max(40),
      channel: z.enum(['whatsapp', 'sms']).optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Datos no válidos' })
    return
  }
  try {
    const result = await sendSignupPhoneOtp(body.data)
    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        ...('code' in result && result.code ? { code: result.code } : {}),
      })
      return
    }
    res.json({
      ok: true,
      phone: result.phone,
      channel: result.channel,
      ...(result.devCode ? { devCode: result.devCode } : {}),
    })
  } catch (err) {
    console.error('signup otp failed', err)
    res.status(500).json({ error: 'Error del servidor' })
  }
})

app.post('/api/signup/email-code', (_req, res) => {
  res.status(410).json({
    error: 'El registro usa solo el móvil por WhatsApp.',
    code: 'SIGNUP_EMAIL_REMOVED',
  })
})

app.post('/api/signup', async (req, res) => {
  if (!isSignupOpen()) {
    res.status(403).json(signupClosedPayload())
    return
  }
  const ip = clientIp(req)
  if (!allowSignupRequest(ip)) {
    res.status(429).json({
      error: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
      code: 'RATE_LIMIT',
    })
    return
  }
  const body = z
    .object({
      businessName: z.string().trim().min(2).max(120),
      category: z.string().trim().min(2).max(80),
      city: z.string().trim().max(120).optional().default(''),
      slug: z.string().trim().min(2).max(80).optional(),
      name: z.string().trim().min(2).max(120),
      mobile: z.string().min(8).max(40),
      password: z.string().min(6).max(120),
      consent: z.literal(true),
      nif: z.string().trim().max(20).optional(),
      phoneOtp: z.string().trim().min(4).max(10),
      callingPrefix: z.string().min(1).max(5).optional(),
      specialists: z
        .array(z.object({ name: z.string().trim().min(1).max(80) }))
        .max(5)
        .optional(),
      services: z
        .array(
          z.object({
            title: z.string().trim().min(1).max(80),
            durationMinutes: z.number().int().min(5).max(480).optional(),
            priceCents: z.number().int().min(0).max(1_000_000).nullable().optional(),
          }),
        )
        .max(12)
        .optional(),
      openingHours: z.unknown().optional(),
      skipSetup: z.boolean().optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Datos no válidos' })
    return
  }
  try {
    const result = await createTrialSignup({
      ...body.data,
      openingHours: body.data.openingHours
        ? (body.data.openingHours as import('./openingHours.js').OpeningHours)
        : null,
    })
    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        ...('code' in result && result.code ? { code: result.code } : {}),
      })
      return
    }
    const business = result.business
    const token = signToken({
      role: 'business',
      businessId: business.id,
      phone: business.phone,
      name: business.name,
    })
    const payload = await loadPublicBusiness(business.id, {
      includeInactiveSpecialists: true,
    })
    res.status(201).json({
      token,
      session: {
        role: 'business',
        phone: business.phone,
        name: business.name,
      },
      business: payload,
    })
  } catch (err) {
    console.error('signup failed', err)
    res.status(500).json({ error: 'Error del servidor' })
  }
})

app.post('/api/leads', async (req, res) => {
  const ip = clientIp(req)
  if (!allowLeadRequest(ip)) {
    res.status(429).json({ error: 'Too many requests' })
    return
  }
  const body = z
    .object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(200),
      phone: z.string().trim().max(40).optional().default(''),
      businessName: z.string().trim().max(160).optional().default(''),
      profession: z.string().trim().max(80).optional().default(''),
      message: z.string().trim().max(2000).optional().default(''),
      consent: z.literal(true),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  try {
    const ua = String(req.headers['user-agent'] || '').slice(0, 300) || null
    const lead = await prisma.lead.create({
      data: {
        name: body.data.name,
        email: body.data.email.toLowerCase(),
        phone: body.data.phone,
        businessName: body.data.businessName,
        profession: body.data.profession,
        message: body.data.message,
        consent: true,
        ip,
        userAgent: ua,
      },
      select: { id: true },
    })
    res.status(201).json({ ok: true, id: lead.id })
  } catch (err) {
    console.error('lead create failed', err)
    res.status(500).json({ error: 'Server error' })
  }
})

/** Unknown /api routes → JSON (never HTML), so the UI can show a clear error. */
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' })
})

/** Serve the Vite build when present (single-port local/prod-like run). */
const distPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../dist',
)
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath))
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'))
  })
}

/** Vercel Fluid / Services load the default export; local `npm start` still listens. */
export default app

const isVercel = Boolean(process.env.VERCEL)
if (!isVercel) {
  const port = Number(process.env.PORT || 3001)
  const host = process.env.HOST || '0.0.0.0'
  app.listen(port, host, () => {
    console.log(`agenda API on http://${host}:${port}`)
    if (fs.existsSync(distPath)) {
      console.log(`Serving UI from ${distPath}`)
    }
  })
}
