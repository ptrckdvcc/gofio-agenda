/**
 * Swappable OTP delivery (WhatsApp / SMS) + durable hashed OTP store.
 * Fake messenger until real providers are wired (launch).
 */
import { createHash } from 'node:crypto'
import { prisma } from './prisma.js'

export type OtpChannel = 'whatsapp' | 'sms'

export type OtpPurpose = 'signup_phone' | 'signup_email' | 'customer_login'

export type PhoneOtpSendPurpose = 'signup_phone' | 'customer_login'

/** Phone OTP + owner signup email OTP share the same send counters shape. */
export type OtpSendPurpose = PhoneOtpSendPurpose | 'signup_email'

export type OtpMessenger = {
  channel: OtpChannel
  sendOtp(phone: string, code: string): Promise<void>
}

/** Dev / preview: never hits a real provider. Does not log codes or full phones. */
export class FakeOtpMessenger implements OtpMessenger {
  constructor(public channel: OtpChannel = 'whatsapp') {}

  async sendOtp(phone: string, _code: string): Promise<void> {
    const masked =
      phone.length > 4 ? `${phone.slice(0, 2)}…${phone.slice(-2)}` : '••'
    console.log(`[otp:fake:${this.channel}] sent to ${masked}`)
  }
}

/**
 * Flip to true only when getOtpMessenger returns a real Meta/Twilio (etc.)
 * implementation — not merely when WHATSAPP_OTP_PROVIDER / SMS_OTP_PROVIDER
 * is set. Until then production signup stays closed.
 */
export const REAL_OTP_MESSENGER_IMPLEMENTED = false

export function isRealOtpMessengerImplemented(): boolean {
  return REAL_OTP_MESSENGER_IMPLEMENTED
}

export function getOtpMessenger(channel: OtpChannel = 'whatsapp'): OtpMessenger {
  // Real WhatsApp/SMS providers land later — always fake until
  // REAL_OTP_MESSENGER_IMPLEMENTED is flipped and a provider class is wired.
  void process.env.WHATSAPP_OTP_PROVIDER
  void process.env.SMS_OTP_PROVIDER
  if (REAL_OTP_MESSENGER_IMPLEMENTED) {
    // Placeholder for future real provider selection by env.
  }
  return new FakeOtpMessenger(channel)
}

const OTP_TTL_MS = 10 * 60 * 1000
/** Max failed verify attempts per code (then must request a new one). */
export const OTP_MAX_ATTEMPTS = 5
const OTP_SEND_PER_15M = 3
const OTP_SEND_PER_DAY = 10
const FIFTEEN_MIN_MS = 15 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export const OTP_RATE_15M_ES =
  'Has enviado demasiados códigos. Espera 15 minutos e inténtalo de nuevo.'
export const OTP_RATE_DAY_ES =
  'Has alcanzado el límite diario de códigos. Inténtalo mañana.'
export const OTP_ATTEMPTS_ES =
  'Demasiados intentos con este código. Solicita uno nuevo.'
export const OTP_EXPIRED_ES =
  'El código ha caducado. Solicita uno nuevo.'
export const OTP_INVALID_ES =
  'Código no válido. Compruébalo e inténtalo de nuevo.'

function otpPepper(): string {
  return process.env.JWT_SECRET || process.env.TOKEN_ENCRYPTION_KEY || 'dev-otp'
}

export function hashOtpCode(code: string): string {
  return createHash('sha256')
    .update(`${otpPepper()}:${code.trim()}`)
    .digest('hex')
}

export function generateOtpCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

function allowDevCode(): boolean {
  return process.env.VERCEL_ENV !== 'production'
}

export type OtpSendLimitResult =
  | { ok: true }
  | { ok: false; status: 429; code: 'OTP_RATE_15M' | 'OTP_RATE_DAY'; error: string }

/**
 * Persistent OTP send limits (phone or email destination). Resend does not
 * reset counters — each send appends an OtpSendLog row.
 */
export async function assertOtpSendAllowed(
  purpose: OtpSendPurpose,
  destination: string,
): Promise<OtpSendLimitResult> {
  const now = Date.now()
  const since15 = new Date(now - FIFTEEN_MIN_MS)
  const sinceDay = new Date(now - DAY_MS)
  const [c15, cDay] = await Promise.all([
    prisma.otpSendLog.count({
      where: { purpose, destination, createdAt: { gte: since15 } },
    }),
    prisma.otpSendLog.count({
      where: { purpose, destination, createdAt: { gte: sinceDay } },
    }),
  ])
  if (c15 >= OTP_SEND_PER_15M) {
    return { ok: false, status: 429, code: 'OTP_RATE_15M', error: OTP_RATE_15M_ES }
  }
  if (cDay >= OTP_SEND_PER_DAY) {
    return { ok: false, status: 429, code: 'OTP_RATE_DAY', error: OTP_RATE_DAY_ES }
  }
  return { ok: true }
}

export async function recordOtpSend(
  purpose: OtpSendPurpose,
  destination: string,
): Promise<void> {
  await prisma.otpSendLog.create({
    data: { purpose, destination },
  })
}

export async function assertPhoneOtpSendAllowed(
  purpose: PhoneOtpSendPurpose,
  phone: string,
): Promise<OtpSendLimitResult> {
  return assertOtpSendAllowed(purpose, phone)
}

export async function recordPhoneOtpSend(
  purpose: PhoneOtpSendPurpose,
  phone: string,
): Promise<void> {
  await recordOtpSend(purpose, phone)
}

export async function assertEmailOtpSendAllowed(
  email: string,
): Promise<OtpSendLimitResult> {
  return assertOtpSendAllowed('signup_email', email)
}

export async function recordEmailOtpSend(email: string): Promise<void> {
  await recordOtpSend('signup_email', email)
}

/** Upsert hashed OTP for purpose+destination. Returns plaintext only for non-prod UI. */
export async function storeOtp(
  purpose: OtpPurpose,
  destination: string,
  code: string,
): Promise<{ devCode?: string }> {
  const expiresAt = new Date(Date.now() + OTP_TTL_MS)
  await prisma.otpChallenge.upsert({
    where: {
      purpose_destination: { purpose, destination },
    },
    create: {
      purpose,
      destination,
      codeHash: hashOtpCode(code),
      expiresAt,
      attempts: 0,
    },
    update: {
      codeHash: hashOtpCode(code),
      expiresAt,
      attempts: 0,
    },
  })
  return allowDevCode() ? { devCode: code } : {}
}

export async function storePhoneOtp(phone: string, code: string) {
  return storeOtp('signup_phone', phone, code)
}

export async function storeEmailOtp(email: string, code: string) {
  return storeOtp('signup_email', email.toLowerCase(), code)
}

export async function storeCustomerLoginOtp(phone: string, code: string) {
  return storeOtp('customer_login', phone, code)
}

export type VerifyOtpResult =
  | { ok: true }
  | {
      ok: false
      reason: 'missing' | 'expired' | 'invalid' | 'exhausted'
      exhausted?: boolean
    }

export async function verifyOtp(
  purpose: OtpPurpose,
  destination: string,
  code: string,
  opts: { consume?: boolean } = {},
): Promise<VerifyOtpResult> {
  const consume = opts.consume !== false
  const row = await prisma.otpChallenge.findUnique({
    where: { purpose_destination: { purpose, destination } },
  })
  if (!row) return { ok: false, reason: 'missing' }
  if (Date.now() >= row.expiresAt.getTime()) {
    await prisma.otpChallenge.delete({ where: { id: row.id } }).catch(() => undefined)
    return { ok: false, reason: 'expired' }
  }
  if (row.codeHash !== hashOtpCode(code)) {
    const attempts = row.attempts + 1
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await prisma.otpChallenge
        .delete({ where: { id: row.id } })
        .catch(() => undefined)
      return { ok: false, reason: 'exhausted', exhausted: true }
    }
    await prisma.otpChallenge.update({
      where: { id: row.id },
      data: { attempts },
    })
    return { ok: false, reason: 'invalid' }
  }
  if (consume) {
    await prisma.otpChallenge.delete({ where: { id: row.id } }).catch(() => undefined)
  }
  return { ok: true }
}

export async function verifyPhoneOtp(phone: string, code: string): Promise<boolean> {
  return (await verifyOtp('signup_phone', phone, code)).ok
}

export async function verifyEmailOtp(email: string, code: string): Promise<boolean> {
  return (await verifyOtp('signup_email', email.toLowerCase(), code)).ok
}

export function otpFailureSpanish(result: Exclude<VerifyOtpResult, { ok: true }>): {
  code: 'OTP_EXPIRED' | 'OTP_INVALID' | 'OTP_ATTEMPTS'
  error: string
} {
  if (result.reason === 'expired' || result.reason === 'missing') {
    return { code: 'OTP_EXPIRED', error: OTP_EXPIRED_ES }
  }
  if (result.reason === 'exhausted') {
    return { code: 'OTP_ATTEMPTS', error: OTP_ATTEMPTS_ES }
  }
  return { code: 'OTP_INVALID', error: OTP_INVALID_ES }
}

export async function verifyCustomerLoginOtp(
  phone: string,
  code: string,
): Promise<boolean> {
  return (await verifyOtp('customer_login', phone, code)).ok
}

/** Delete OTP rows whose expiry is older than 24h (and stale send logs). */
export async function purgeExpiredOtpChallenges(): Promise<{
  challenges: number
  sendLogs: number
}> {
  const cutoff = new Date(Date.now() - DAY_MS)
  const [challenges, sendLogs] = await Promise.all([
    prisma.otpChallenge.deleteMany({ where: { expiresAt: { lt: cutoff } } }),
    prisma.otpSendLog.deleteMany({ where: { createdAt: { lt: cutoff } } }),
  ])
  return { challenges: challenges.count, sendLogs: sendLogs.count }
}

/** @deprecated Prefer returning storeOtp().devCode from the send path. */
export async function peekPhoneOtpForDev(_phone: string): Promise<string | null> {
  return null
}

export async function peekEmailOtpForDev(_email: string): Promise<string | null> {
  return null
}
