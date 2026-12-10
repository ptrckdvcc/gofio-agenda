/**
 * Customer WhatsApp (SMS fallback) 6-digit login — no password.
 * Session JWT ~90 days after verify.
 */
import {
  generateOtpCode,
  getOtpMessenger,
  storeCustomerLoginOtp,
  verifyOtp,
  type OtpChannel,
} from './messaging.js'
import { DEFAULT_CALLING_PREFIX, normalizePhone } from './phone.js'
import { prisma } from './prisma.js'

export const CUSTOMER_SESSION_TTL = '90d' as const

export async function sendCustomerLoginOtp(input: {
  phone: string
  channel?: OtpChannel
}) {
  const phone = normalizePhone(input.phone, DEFAULT_CALLING_PREFIX)
  if (phone.length < 10) {
    return { ok: false as const, error: 'Invalid phone' }
  }
  const code = generateOtpCode()
  const stored = await storeCustomerLoginOtp(phone, code)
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
    if (!(await verifyOtp('customer_login', phone, input.code, { consume: true }))) {
      return { ok: false as const, status: 401, error: 'Invalid code' }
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
    if (
      !(await verifyOtp('customer_login', phone, input.code, { consume: false }))
    ) {
      return { ok: false as const, status: 401, error: 'Invalid code' }
    }
    return {
      ok: false as const,
      status: 404,
      error: 'Name required',
      phone,
      needsName: true as const,
    }
  }

  if (!(await verifyOtp('customer_login', phone, input.code, { consume: true }))) {
    return { ok: false as const, status: 401, error: 'Invalid code' }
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
