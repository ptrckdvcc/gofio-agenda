/**
 * Customer WhatsApp (SMS fallback) 6-digit login — no password.
 * Session JWT ~90 days after verify.
 *
 * CUSTOMER_OTP_REQUIRED (default true): when false, phone-only login is
 * allowed again (session from number alone — documented risk in AGENTS.md).
 * Do not set the env in deploy unless Build Lead explicitly enables the bypass.
 */
import {
  assertPhoneOtpSendAllowed,
  generateOtpCode,
  getOtpMessenger,
  OTP_ATTEMPTS_ES,
  recordPhoneOtpSend,
  storeCustomerLoginOtp,
  verifyOtp,
  type OtpChannel,
} from './messaging.js'
import { DEFAULT_CALLING_PREFIX, normalizePhone } from './phone.js'
import { prisma } from './prisma.js'

export const CUSTOMER_SESSION_TTL = '90d' as const

/** Default true. Only `false`/`0` disables OTP requirement. */
export function isCustomerOtpRequired(): boolean {
  const raw = process.env.CUSTOMER_OTP_REQUIRED?.trim().toLowerCase()
  if (raw === 'false' || raw === '0') return false
  return true
}

export async function sendCustomerLoginOtp(input: {
  phone: string
  channel?: OtpChannel
}) {
  const phone = normalizePhone(input.phone, DEFAULT_CALLING_PREFIX)
  if (phone.length < 10) {
    return { ok: false as const, status: 400 as const, error: 'Invalid phone' }
  }
  const limit = await assertPhoneOtpSendAllowed('customer_login', phone)
  if (!limit.ok) {
    return {
      ok: false as const,
      status: 429 as const,
      code: limit.code,
      error: limit.error,
    }
  }
  const code = generateOtpCode()
  const stored = await storeCustomerLoginOtp(phone, code)
  await recordPhoneOtpSend('customer_login', phone)
  const messenger = getOtpMessenger(input.channel || 'whatsapp')
  await messenger.sendOtp(phone, code)
  return {
    ok: true as const,
    phone,
    channel: messenger.channel,
    devCode: stored.devCode,
  }
}

export async function verifyCustomerLogin(input: {
  phone: string
  code: string
  name?: string
}) {
  const phone = normalizePhone(input.phone, DEFAULT_CALLING_PREFIX)
  if (phone.length < 10) {
    return { ok: false as const, status: 400, error: 'Invalid phone' }
  }

  const existing = await prisma.customer.findUnique({ where: { phone } })
  if (existing) {
    const verified = await verifyOtp('customer_login', phone, input.code, {
      consume: true,
    })
    if (!verified.ok) {
      return {
        ok: false as const,
        status: 401,
        error:
          !verified.ok && verified.exhausted
            ? OTP_ATTEMPTS_ES
            : 'Invalid code',
        code:
          !verified.ok && verified.exhausted
            ? ('OTP_ATTEMPTS' as const)
            : undefined,
      }
    }
    return {
      ok: true as const,
      customer: existing,
      created: false as const,
    }
  }

  const name = input.name?.trim() || ''
  if (name.length < 2) {
    // Keep OTP so the client can resubmit with a name.
    const verified = await verifyOtp('customer_login', phone, input.code, {
      consume: false,
    })
    if (!verified.ok) {
      return {
        ok: false as const,
        status: 401,
        error:
          !verified.ok && verified.exhausted
            ? OTP_ATTEMPTS_ES
            : 'Invalid code',
        code:
          !verified.ok && verified.exhausted
            ? ('OTP_ATTEMPTS' as const)
            : undefined,
      }
    }
    return {
      ok: false as const,
      status: 404,
      error: 'Name required',
      phone,
      needsName: true as const,
    }
  }

  const verified = await verifyOtp('customer_login', phone, input.code, {
    consume: true,
  })
  if (!verified.ok) {
    return {
      ok: false as const,
      status: 401,
      error: verified.exhausted ? OTP_ATTEMPTS_ES : 'Invalid code',
      code: verified.exhausted
        ? ('OTP_ATTEMPTS' as const)
        : undefined,
    }
  }

  const customer = await prisma.customer.create({
    data: { phone, name },
  })
  return {
    ok: true as const,
    customer,
    created: true as const,
  }
}
