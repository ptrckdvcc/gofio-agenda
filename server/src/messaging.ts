/**
 * Swappable OTP delivery (WhatsApp / SMS).
 * Fake module until real providers are wired (launch / Fase 4).
 */

export type OtpChannel = 'whatsapp' | 'sms'

export type OtpMessenger = {
  channel: OtpChannel
  sendOtp(phone: string, code: string): Promise<void>
}

/** Dev / preview: never hits a real provider; logs the code. */
export class FakeOtpMessenger implements OtpMessenger {
  constructor(public channel: OtpChannel = 'whatsapp') {}

  async sendOtp(phone: string, code: string): Promise<void> {
    console.log(`[otp:fake:${this.channel}] phone=${phone} code=${code}`)
  }
}

export function getOtpMessenger(channel: OtpChannel = 'whatsapp'): OtpMessenger {
  // Real WhatsApp/SMS providers land later — always fake for now.
  void process.env.WHATSAPP_OTP_PROVIDER
  void process.env.SMS_OTP_PROVIDER
  return new FakeOtpMessenger(channel)
}

/** In-memory OTP store (Hobby single-instance). */
type OtpEntry = { code: string; expiresAt: number; attempts: number }

const phoneOtps = new Map<string, OtpEntry>()
const emailOtps = new Map<string, OtpEntry>()

const OTP_TTL_MS = 10 * 60 * 1000
const OTP_MAX_ATTEMPTS = 5

export function generateOtpCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

export function storePhoneOtp(phone: string, code: string) {
  phoneOtps.set(phone, {
    code,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  })
}

export function storeEmailOtp(email: string, code: string) {
  emailOtps.set(email.toLowerCase(), {
    code,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  })
}

function consumeOtp(
  store: Map<string, OtpEntry>,
  key: string,
  code: string,
): boolean {
  const row = store.get(key)
  if (!row) return false
  if (Date.now() >= row.expiresAt) {
    store.delete(key)
    return false
  }
  row.attempts += 1
  if (row.attempts > OTP_MAX_ATTEMPTS) {
    store.delete(key)
    return false
  }
  if (row.code !== code.trim()) return false
  store.delete(key)
  return true
}

export function verifyPhoneOtp(phone: string, code: string): boolean {
  return consumeOtp(phoneOtps, phone, code)
}

export function verifyEmailOtp(email: string, code: string): boolean {
  return consumeOtp(emailOtps, email.toLowerCase(), code)
}

/** Dev helper: expose last fake codes only when not production. */
export function peekPhoneOtpForDev(phone: string): string | null {
  if (process.env.VERCEL_ENV === 'production') return null
  const row = phoneOtps.get(phone)
  if (!row || Date.now() >= row.expiresAt) return null
  return row.code
}

export function peekEmailOtpForDev(email: string): string | null {
  if (process.env.VERCEL_ENV === 'production') return null
  const row = emailOtps.get(email.toLowerCase())
  if (!row || Date.now() >= row.expiresAt) return null
  return row.code
}
