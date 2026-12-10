/**
 * Swappable OTP delivery (WhatsApp / SMS) + durable hashed OTP store.
 * Fake messenger until real providers are wired (launch).
 */
import { createHash } from 'node:crypto'
import { prisma } from './prisma.js'

export type OtpChannel = 'whatsapp' | 'sms'

export type OtpPurpose = 'signup_phone' | 'signup_email' | 'customer_login'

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

export function getOtpMessenger(channel: OtpChannel = 'whatsapp'): OtpMessenger {
  // Real WhatsApp/SMS providers land later — always fake for now.
  void process.env.WHATSAPP_OTP_PROVIDER
  void process.env.SMS_OTP_PROVIDER
  return new FakeOtpMessenger(channel)
}

const OTP_TTL_MS = 10 * 60 * 1000
const OTP_MAX_ATTEMPTS = 5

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

export async function verifyOtp(
  purpose: OtpPurpose,
  destination: string,
  code: string,
  opts: { consume?: boolean } = {},
): Promise<boolean> {
  const consume = opts.consume !== false
  const row = await prisma.otpChallenge.findUnique({
    where: { purpose_destination: { purpose, destination } },
  })
  if (!row) return false
  if (Date.now() >= row.expiresAt.getTime()) {
    await prisma.otpChallenge.delete({ where: { id: row.id } }).catch(() => undefined)
    return false
  }
  if (row.codeHash !== hashOtpCode(code)) {
    const attempts = row.attempts + 1
    if (attempts > OTP_MAX_ATTEMPTS) {
      await prisma.otpChallenge
        .delete({ where: { id: row.id } })
        .catch(() => undefined)
    } else {
      await prisma.otpChallenge.update({
        where: { id: row.id },
        data: { attempts },
      })
    }
    return false
  }
  if (consume) {
    await prisma.otpChallenge.delete({ where: { id: row.id } }).catch(() => undefined)
  }
  return true
}

export async function verifyPhoneOtp(phone: string, code: string): Promise<boolean> {
  return verifyOtp('signup_phone', phone, code)
}

export async function verifyEmailOtp(email: string, code: string): Promise<boolean> {
  return verifyOtp('signup_email', email.toLowerCase(), code)
}

export async function verifyCustomerLoginOtp(
  phone: string,
  code: string,
): Promise<boolean> {
  return verifyOtp('customer_login', phone, code)
}

/** @deprecated Prefer returning storeOtp().devCode from the send path. */
export async function peekPhoneOtpForDev(_phone: string): Promise<string | null> {
  return null
}

export async function peekEmailOtpForDev(_email: string): Promise<string | null> {
  return null
}
