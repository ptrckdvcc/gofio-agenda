/**
 * Customer WhatsApp 6-digit login + 90-day session regression.
 */
import 'dotenv/config'
import jwt from 'jsonwebtoken'
import { CUSTOMER_SESSION_TTL } from './customerAuth.js'
import { prisma } from './prisma.js'

const base = process.env.DEMO_TEST_BASE || 'http://127.0.0.1:3001'

async function json(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set('content-type', 'application/json')
  const res = await fetch(base + path, { ...init, headers })
  const body = await res.json().catch(() => ({}))
  return { status: res.status, body }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

async function main() {
  const phone = `34613${String(Date.now()).slice(-6)}`.slice(0, 11)
  const name = 'Cliente OTP'

  const otp = await json('/api/auth/customer/otp', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  })
  assert(otp.status === 200, `otp status ${otp.status}`)
  assert(otp.body.ok === true, 'otp ok')
  assert(otp.body.devCode, 'devCode required in non-production')
  assert(String(otp.body.devCode).length === 6, '6-digit code')

  const row = await prisma.otpChallenge.findUnique({
    where: {
      purpose_destination: {
        purpose: 'customer_login',
        destination: otp.body.phone,
      },
    },
  })
  assert(row, 'customer_login OtpChallenge missing')

  const needs = await json('/api/auth/customer/verify', {
    method: 'POST',
    body: JSON.stringify({ phone: otp.body.phone, code: otp.body.devCode }),
  })
  assert(needs.status === 404, `needsName status ${needs.status}`)
  assert(needs.body.needsName === true, 'needsName flag')

  const verified = await json('/api/auth/customer/verify', {
    method: 'POST',
    body: JSON.stringify({
      phone: otp.body.phone,
      code: otp.body.devCode,
      name,
    }),
  })
  assert(
    verified.status === 200,
    `verify ${verified.status} ${JSON.stringify(verified.body)}`,
  )
  assert(verified.body.token, 'token missing')
  assert(verified.body.session?.role === 'customer', 'customer session')

  const secret = process.env.JWT_SECRET || 'dev-secret'
  const payload = jwt.verify(verified.body.token, secret) as jwt.JwtPayload
  assert(payload.exp && payload.iat, 'exp/iat required')
  const ttlDays = (payload.exp - payload.iat) / (60 * 60 * 24)
  assert(ttlDays >= 89 && ttlDays <= 91, `expected ~90d session, got ${ttlDays}`)
  assert(CUSTOMER_SESSION_TTL === '90d', 'CUSTOMER_SESSION_TTL constant')

  const otp2 = await json('/api/auth/customer/otp', {
    method: 'POST',
    body: JSON.stringify({ phone: otp.body.phone }),
  })
  assert(otp2.status === 200 && otp2.body.devCode, 'second otp')
  const again = await json('/api/auth/customer/verify', {
    method: 'POST',
    body: JSON.stringify({
      phone: otp.body.phone,
      code: otp2.body.devCode,
    }),
  })
  assert(again.status === 200, `return login ${again.status}`)

  await prisma.customer
    .delete({ where: { phone: otp.body.phone } })
    .catch(() => undefined)

  console.log('customerOtp.test.ts OK')
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
