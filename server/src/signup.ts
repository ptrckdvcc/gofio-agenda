import bcrypt from 'bcryptjs'
import { normalizeAvailabilityTemplate } from './availability.js'
import { sendMail, signupNotifyAddress } from './mail.js'
import {
  assertEmailOtpSendAllowed,
  assertPhoneOtpSendAllowed,
  generateOtpCode,
  getOtpMessenger,
  recordEmailOtpSend,
  recordPhoneOtpSend,
  storeEmailOtp,
  storePhoneOtp,
  verifyEmailOtp,
  verifyPhoneOtp,
  type OtpChannel,
} from './messaging.js'
import { DEFAULT_OPENING_HOURS } from './openingHours.js'
import { DEFAULT_CALLING_PREFIX, normalizePhone } from './phone.js'
import { prisma } from './prisma.js'
import { slugifyBusinessName } from './seed.js'

export const TRIAL_DAYS = 30
export const TRIAL_REMINDER_DAY = 23
export const PAUSED_RETENTION_DAYS = 60
export const DEFAULT_MAX_SPECIALISTS = 5

const SAMPLE_SERVICES = ['consulta', 'seguimiento', 'tratamiento'] as const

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

export async function allocateUniqueSlug(name: string): Promise<string> {
  const base = slugifyBusinessName(name).slice(0, 48)
  for (let i = 0; i < 40; i += 1) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`
    const existing = await prisma.business.findUnique({
      where: { slug: candidate },
      select: { id: true },
    })
    if (!existing) return candidate
  }
  return `${base}-${Date.now().toString(36)}`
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
    return { ok: false as const, status: 400 as const, error: 'Invalid phone' }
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
    return { ok: false as const, status: 400 as const, error: 'Invalid email' }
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

export type SignupInput = {
  businessName: string
  category: string
  name: string
  mobile: string
  email: string
  password: string
  consent: true
  nif: string
  phoneOtp: string
  emailCode: string
  callingPrefix?: string
}

export async function createTrialSignup(input: SignupInput) {
  const prefix = input.callingPrefix || DEFAULT_CALLING_PREFIX
  const phone = normalizePhone(input.mobile, prefix)
  const email = input.email.trim().toLowerCase()
  const nif = normalizeNif(input.nif)
  const businessName = input.businessName.trim()
  const ownerName = input.name.trim()
  const category = input.category.trim().slice(0, 80) || 'otro'

  if (!(await verifyPhoneOtp(phone, input.phoneOtp))) {
    return { ok: false as const, status: 400, error: 'Invalid phone OTP' }
  }
  if (!(await verifyEmailOtp(email, input.emailCode))) {
    return { ok: false as const, status: 400, error: 'Invalid email code' }
  }
  if (!isValidNif(nif)) {
    return { ok: false as const, status: 400, error: 'Invalid NIF' }
  }

  const [byPhone, byEmail, byNif] = await Promise.all([
    prisma.business.findUnique({ where: { phone }, select: { id: true } }),
    prisma.business.findFirst({ where: { email }, select: { id: true } }),
    prisma.business.findUnique({ where: { nif }, select: { id: true } }),
  ])
  if (byPhone || byEmail || byNif) {
    return {
      ok: false as const,
      status: 409,
      error: 'One trial per phone, email, and NIF',
    }
  }

  const slug = await allocateUniqueSlug(businessName)
  const passwordHash = await bcrypt.hash(input.password, 10)
  const now = new Date()
  const trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000)
  const template = normalizeAvailabilityTemplate(null, DEFAULT_OPENING_HOURS)

  const business = await prisma.$transaction(async (tx) => {
    const created = await tx.business.create({
      data: {
        name: businessName,
        slug,
        ownerName,
        category,
        services: [...SAMPLE_SERVICES],
        callingPrefix: prefix,
        phone,
        email,
        nif,
        passwordHash,
        status: 'trial',
        trialEndsAt,
        emailVerifiedAt: now,
        phoneVerifiedAt: now,
        maxSpecialists: DEFAULT_MAX_SPECIALISTS,
        openingHours: DEFAULT_OPENING_HOURS,
        availability: template,
      },
    })
    await tx.appointmentType.createMany({
      data: [
        {
          businessId: created.id,
          title: 'Consulta',
          durationMinutes: 60,
          sortOrder: 0,
        },
        {
          businessId: created.id,
          title: 'Seguimiento',
          durationMinutes: 30,
          sortOrder: 1,
        },
        {
          businessId: created.id,
          title: 'Tratamiento',
          durationMinutes: 45,
          sortOrder: 2,
        },
      ],
    })
    await tx.specialist.create({
      data: {
        businessId: created.id,
        name: ownerName.split(/\s+/)[0] || 'Profesional',
        sortOrder: 0,
        availability: template,
        active: true,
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
      `Categoría: ${category}`,
      `Titular: ${ownerName}`,
      `Móvil: ${phone}`,
      `Email: ${email}`,
      `NIF: ${nif}`,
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
