import bcrypt from 'bcryptjs'
import { normalizeAvailabilityTemplate } from './availability.js'
import { sendMail, signupNotifyAddress } from './mail.js'
import {
  assertEmailOtpSendAllowed,
  assertPhoneOtpSendAllowed,
  generateOtpCode,
  getOtpMessenger,
  otpFailureSpanish,
  recordEmailOtpSend,
  recordPhoneOtpSend,
  storeEmailOtp,
  storePhoneOtp,
  verifyOtp,
  type OtpChannel,
} from './messaging.js'
import {
  DEFAULT_OPENING_HOURS,
  normalizeOpeningHours,
  type OpeningHours,
} from './openingHours.js'
import { DEFAULT_CALLING_PREFIX, normalizePhone } from './phone.js'
import { prisma } from './prisma.js'
import { slugifyBusinessName } from './seed.js'

export const TRIAL_DAYS = 30
export const TRIAL_REMINDER_DAY = 23
export const PAUSED_RETENTION_DAYS = 60
export const DEFAULT_MAX_SPECIALISTS = 5

const SAMPLE_SERVICES = ['consulta', 'seguimiento', 'tratamiento'] as const

const RESERVED_SLUGS = new Set([
  'app',
  'api',
  'demo',
  'reserva',
  'registro',
  'studio-teal',
  'admin',
  'assets',
  'landing',
])

export const SLUG_TAKEN_ES =
  'Ese enlace ya está en uso. Prueba otro nombre o slug.'
export const PHONE_REGISTERED_ES =
  'Este teléfono ya tiene una cuenta. Inicia sesión o usa otro número.'
export const EMAIL_REGISTERED_ES =
  'Este email ya tiene una cuenta. Inicia sesión o usa otro email.'
export const NIF_REGISTERED_ES =
  'Este NIF/CIF ya tiene una prueba. Contacta con soporte si necesitas ayuda.'

/** Spanish NIF/NIE/CIF: letter+7digits+check or 8digits+letter, etc. */
export function normalizeNif(raw: string): string {
  return raw.replace(/[\s.-]/g, '').toUpperCase()
}

export function isValidNif(raw: string): boolean {
  const nif = normalizeNif(raw)
  // Accept common ES patterns without full checksum (Hobby MVP).
  return /^(?:[0-9]{8}[A-Z]|[XYZ][0-9]{7}[A-Z]|[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J])$/.test(
    nif,
  )
}

export function normalizeSlugCandidate(raw: string): string {
  return slugifyBusinessName(raw).slice(0, 48)
}

export function isReservedSlug(slug: string): boolean {
  if (!slug || slug.length < 2) return true
  if (RESERVED_SLUGS.has(slug)) return true
  if (slug.startsWith('demo-')) return true
  return false
}

export async function isSlugAvailable(slug: string): Promise<boolean> {
  if (isReservedSlug(slug)) return false
  const existing = await prisma.business.findUnique({
    where: { slug },
    select: { id: true },
  })
  return !existing
}

export async function allocateUniqueSlug(
  name: string,
  preferred?: string,
): Promise<{ slug: string } | { error: 'SLUG_TAKEN'; message: string }> {
  if (preferred) {
    const slug = normalizeSlugCandidate(preferred)
    if (!(await isSlugAvailable(slug))) {
      return { error: 'SLUG_TAKEN', message: SLUG_TAKEN_ES }
    }
    return { slug }
  }
  const base = normalizeSlugCandidate(name)
  for (let i = 0; i < 40; i += 1) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`
    if (await isSlugAvailable(candidate)) return { slug: candidate }
  }
  return { slug: `${base}-${Date.now().toString(36)}` }
}

/**
 * Uniform OTP response: never reveal whether phone is already registered.
 * Still stores+sends a throwaway code so timing stays similar.
 */
export async function sendSignupPhoneOtp(input: {
  phone: string
  channel?: OtpChannel
}) {
  const phone = normalizePhone(input.phone, DEFAULT_CALLING_PREFIX)
  if (phone.length < 10) {
    return { ok: false as const, status: 400 as const, error: 'Teléfono no válido' }
  }
  const limit = await assertPhoneOtpSendAllowed('signup_phone', phone)
  if (!limit.ok) {
    return {
      ok: false as const,
      status: 429 as const,
      code: limit.code,
      error: limit.error,
    }
  }
  const code = generateOtpCode()
  const stored = await storePhoneOtp(phone, code)
  await recordPhoneOtpSend('signup_phone', phone)
  const messenger = getOtpMessenger(input.channel || 'whatsapp')
  await messenger.sendOtp(phone, code)
  return {
    ok: true as const,
    phone,
    channel: messenger.channel,
    devCode: stored.devCode,
  }
}

/** Uniform email-code response: never reveal whether email is registered. */
export async function sendSignupEmailCode(input: { email: string }) {
  const email = input.email.trim().toLowerCase()
  if (!email || !email.includes('@')) {
    return { ok: false as const, status: 400 as const, error: 'Email no válido' }
  }
  const limit = await assertEmailOtpSendAllowed(email)
  if (!limit.ok) {
    return {
      ok: false as const,
      status: 429 as const,
      code: limit.code,
      error: limit.error,
    }
  }
  const code = generateOtpCode()
  const stored = await storeEmailOtp(email, code)
  await recordEmailOtpSend(email)
  await sendMail({
    to: email,
    subject: 'Código de verificación — agenda',
    text: `Tu código de verificación es ${code}. Caduca en 10 minutos.\n\nSi no pediste este código, ignora este mensaje.`,
  })
  return {
    ok: true as const,
    email,
    devCode: stored.devCode,
  }
}

export type SignupSpecialistInput = { name: string }

export type SignupServiceInput = {
  title: string
  durationMinutes?: number
  priceCents?: number | null
}

export type SignupInput = {
  businessName: string
  category: string
  city?: string
  slug?: string
  name: string
  mobile: string
  email: string
  password: string
  consent: true
  nif?: string
  phoneOtp: string
  emailCode: string
  callingPrefix?: string
  specialists?: SignupSpecialistInput[]
  services?: SignupServiceInput[]
  openingHours?: OpeningHours | null
  /** When true, use sample services + default hours (skip setup step). */
  skipSetup?: boolean
}

export async function createTrialSignup(input: SignupInput) {
  const prefix = input.callingPrefix || DEFAULT_CALLING_PREFIX
  const phone = normalizePhone(input.mobile, prefix)
  const email = input.email.trim().toLowerCase()
  const nifRaw = input.nif?.trim() || ''
  const nif = nifRaw ? normalizeNif(nifRaw) : ''
  const businessName = input.businessName.trim()
  const ownerName = input.name.trim()
  const category = input.category.trim().slice(0, 80) || 'otro'
  const city = (input.city || '').trim().slice(0, 120)

  // Verify codes without consuming — uniqueness / slug failures must keep OTPs.
  const phoneOtp = await verifyOtp('signup_phone', phone, input.phoneOtp, {
    consume: false,
  })
  if (!phoneOtp.ok) {
    const fail = otpFailureSpanish(phoneOtp)
    return { ok: false as const, status: 400 as const, code: fail.code, error: fail.error }
  }
  const emailOtp = await verifyOtp('signup_email', email, input.emailCode, {
    consume: false,
  })
  if (!emailOtp.ok) {
    const fail = otpFailureSpanish(emailOtp)
    return { ok: false as const, status: 400 as const, code: fail.code, error: fail.error }
  }
  if (nif && !isValidNif(nif)) {
    return { ok: false as const, status: 400 as const, error: 'NIF/CIF no válido' }
  }

  const [byPhone, byEmail, byNif] = await Promise.all([
    prisma.business.findUnique({ where: { phone }, select: { id: true } }),
    prisma.business.findFirst({ where: { email }, select: { id: true } }),
    nif
      ? prisma.business.findUnique({ where: { nif }, select: { id: true } })
      : Promise.resolve(null),
  ])
  if (byPhone) {
    return {
      ok: false as const,
      status: 409 as const,
      code: 'PHONE_REGISTERED' as const,
      error: PHONE_REGISTERED_ES,
    }
  }
  if (byEmail) {
    return {
      ok: false as const,
      status: 409 as const,
      code: 'EMAIL_REGISTERED' as const,
      error: EMAIL_REGISTERED_ES,
    }
  }
  if (byNif) {
    return {
      ok: false as const,
      status: 409 as const,
      code: 'NIF_REGISTERED' as const,
      error: NIF_REGISTERED_ES,
    }
  }

  const slugResult = await allocateUniqueSlug(businessName, input.slug)
  if ('error' in slugResult) {
    return {
      ok: false as const,
      status: 409 as const,
      code: 'SLUG_TAKEN' as const,
      error: slugResult.message,
    }
  }
  const slug = slugResult.slug

  const passwordHash = await bcrypt.hash(input.password, 10)
  const now = new Date()
  const trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000)

  const openingHours =
    input.skipSetup || !input.openingHours
      ? DEFAULT_OPENING_HOURS
      : normalizeOpeningHours(input.openingHours)
  const template = normalizeAvailabilityTemplate(null, openingHours)

  const specialistNames = (input.specialists || [])
    .map((s) => s.name.trim())
    .filter(Boolean)
    .slice(0, DEFAULT_MAX_SPECIALISTS)
  if (specialistNames.length === 0) {
    specialistNames.push(ownerName.split(/\s+/)[0] || 'Profesional')
  }

  const serviceRows: SignupServiceInput[] =
    input.skipSetup || !input.services?.length
      ? SAMPLE_SERVICES.map((title, i) => ({
          title: title.charAt(0).toUpperCase() + title.slice(1),
          durationMinutes: i === 1 ? 30 : i === 2 ? 45 : 60,
        }))
      : input.services
          .map((s) => ({
            title: s.title.trim().slice(0, 80),
            durationMinutes: s.durationMinutes || 60,
            priceCents: s.priceCents ?? null,
          }))
          .filter((s) => s.title)
          .slice(0, 12)

  const serviceTitles = serviceRows.map((s) => s.title.toLowerCase())

  const business = await prisma.$transaction(async (tx) => {
    const created = await tx.business.create({
      data: {
        name: businessName,
        slug,
        ownerName,
        category,
        city,
        address: city,
        services: serviceTitles.length ? serviceTitles : [...SAMPLE_SERVICES],
        callingPrefix: prefix,
        phone,
        email,
        nif: nif || null,
        passwordHash,
        status: 'trial',
        trialEndsAt,
        emailVerifiedAt: now,
        phoneVerifiedAt: now,
        maxSpecialists: DEFAULT_MAX_SPECIALISTS,
        openingHours,
        availability: template,
      },
    })
    await tx.appointmentType.createMany({
      data: serviceRows.map((s, index) => ({
        businessId: created.id,
        title: s.title,
        durationMinutes: s.durationMinutes || 60,
        priceCents: s.priceCents ?? null,
        sortOrder: index,
      })),
    })
    await tx.specialist.createMany({
      data: specialistNames.map((name, index) => ({
        businessId: created.id,
        name,
        sortOrder: index,
        availability: template,
        active: true,
      })),
    })
    // Consume OTPs only after successful create (same transaction).
    await tx.otpChallenge.deleteMany({
      where: {
        OR: [
          { purpose: 'signup_phone', destination: phone },
          { purpose: 'signup_email', destination: email },
        ],
      },
    })
    return created
  })

  const notifyTo = signupNotifyAddress()
  const notifyResult = await sendMail({
    to: notifyTo,
    subject: `Nuevo alta trial: ${businessName}`,
    text: [
      'Nuevo registro en agenda (trial 30 días).',
      `Negocio: ${businessName}`,
      `Slug: ${slug}`,
      `Ciudad: ${city || '—'}`,
      `Categoría: ${category}`,
      `Titular: ${ownerName}`,
      `Móvil: ${phone}`,
      `Email: ${email}`,
      `NIF: ${nif || '—'}`,
      `Trial hasta: ${trialEndsAt.toISOString()}`,
      `Business id: ${business.id}`,
    ].join('\n'),
  })
  if (notifyResult === 'logged') {
    console.log('[signup-notify]', {
      businessId: business.id,
      slug,
      // No phone / email / NIF in logs when mail fell back to log path.
    })
  }

  return { ok: true as const, business }
}
