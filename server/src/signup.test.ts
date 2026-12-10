/**
 * Fase 3 signup / maxSpecialists / trial pause / signupOpen regressions.
 * Run via `npm test` (expects API on DEMO_TEST_BASE, default :3001).
 * Set SIGNUP_OPEN=true so HTTP signup endpoints are reachable in CI.
 */
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { signToken } from './auth.js'
import { prisma } from './prisma.js'
import {
  createTrialSignup,
  DEFAULT_MAX_SPECIALISTS,
  isValidNif,
  sendSignupEmailCode,
  sendSignupPhoneOtp,
} from './signup.js'
import { isSignupOpen } from './signupOpen.js'

const base = process.env.DEMO_TEST_BASE || 'http://127.0.0.1:3001'

async function json(
  path: string,
  init: RequestInit & { token?: string } = {},
) {
  const headers = new Headers(init.headers)
  headers.set('content-type', 'application/json')
  if (init.token) headers.set('authorization', `Bearer ${init.token}`)
  const res = await fetch(base + path, { ...init, headers })
  const body = await res.json().catch(() => ({}))
  return { status: res.status, body }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function uniqueSuffix() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

async function main() {
  assert(isValidNif('12345678Z'), 'NIF pattern should accept 12345678Z')
  assert(!isValidNif('bad'), 'invalid NIF rejected')

  // CI sets SIGNUP_OPEN=true; production/indexation defaults closed.
  assert(isSignupOpen(), 'SIGNUP_OPEN must be true for signup HTTP tests')

  const suffix = uniqueSuffix()
  const phone = `34612${String(Date.now()).slice(-6)}`.slice(0, 11)
  const email = `fase3-${suffix}@example.com`
  const nifDigits = String(10000000 + (Date.now() % 80000000)).slice(0, 8)
  const nif = `${nifDigits}A`

  const otp = await sendSignupPhoneOtp({ phone })
  assert(otp.ok, `otp failed: ${'error' in otp ? otp.error : ''}`)
  assert(otp.devCode, 'dev OTP missing')
  const mail = await sendSignupEmailCode({ email })
  assert(mail.ok, `email-code failed: ${'error' in mail ? mail.error : ''}`)
  assert(mail.devCode, 'dev email code missing')

  // Hashed OTP row exists in DB
  const otpRow = await prisma.otpChallenge.findUnique({
    where: {
      purpose_destination: { purpose: 'signup_phone', destination: phone },
    },
  })
  assert(otpRow, 'OtpChallenge row missing')
  assert(otpRow.codeHash.length === 64, 'expected sha256 hex hash')

  const created = await createTrialSignup({
    businessName: `Fase3 Test ${suffix}`,
    category: 'fisioterapia',
    name: 'Owner Test',
    mobile: phone,
    email,
    password: 'secret12',
    consent: true,
    nif,
    phoneOtp: otp.devCode!,
    emailCode: mail.devCode!,
  })
  assert(created.ok, `signup failed: ${'error' in created ? created.error : ''}`)
  assert(created.business.status === 'trial', 'expected trial status')
  assert(
    created.business.maxSpecialists === DEFAULT_MAX_SPECIALISTS,
    'expected default maxSpecialists',
  )
  assert(created.business.trialEndsAt, 'trialEndsAt required')

  // Uniform OTP: duplicate phone still returns ok (no 409 reveal)
  const otp2 = await sendSignupPhoneOtp({ phone })
  assert(otp2.ok, 'duplicate phone OTP should still look successful')

  const ownerToken = signToken({
    role: 'business',
    businessId: created.business.id,
    phone: created.business.phone,
    name: created.business.name,
  })

  const listed = await json('/api/business/me/specialists', { token: ownerToken })
  assert(listed.status === 200, `list specialists ${listed.status}`)
  const activeStart = Number(listed.body.activeCount || 0)
  const max = Number(listed.body.maxSpecialists || DEFAULT_MAX_SPECIALISTS)
  for (let i = activeStart; i < max; i += 1) {
    const add = await json('/api/business/me/specialists', {
      method: 'POST',
      token: ownerToken,
      body: JSON.stringify({ name: `Pro ${i + 1}` }),
    })
    assert(add.status === 201, `create specialist ${i} → ${add.status}`)
  }
  const over = await json('/api/business/me/specialists', {
    method: 'POST',
    token: ownerToken,
    body: JSON.stringify({ name: 'Over Limit' }),
  })
  assert(over.status === 403, `expected 403 over limit, got ${over.status}`)
  assert(over.body.code === 'MAX_SPECIALISTS', 'expected MAX_SPECIALISTS code')

  const after = await json('/api/business/me/specialists', { token: ownerToken })
  const activeIds = (after.body.specialists as { id: string; active?: boolean }[])
    .filter((s) => s.active !== false)
    .map((s) => s.id)
  assert(activeIds.length >= 1, 'need an active specialist')
  const deactivate = await json(`/api/business/me/specialists/${activeIds[0]}`, {
    method: 'DELETE',
    token: ownerToken,
  })
  assert(deactivate.status === 200, `deactivate ${deactivate.status}`)
  const refill = await json('/api/business/me/specialists', {
    method: 'POST',
    token: ownerToken,
    body: JSON.stringify({ name: 'Refill Slot' }),
  })
  assert(refill.status === 201, `refill ${refill.status}`)
  const reactivate = await json(`/api/business/me/specialists/${activeIds[0]}`, {
    method: 'PATCH',
    token: ownerToken,
    body: JSON.stringify({ active: true }),
  })
  assert(reactivate.status === 403, `reactivate at limit ${reactivate.status}`)
  assert(reactivate.body.code === 'MAX_SPECIALISTS', 'reactivate MAX_SPECIALISTS')

  await prisma.business.update({
    where: { id: created.business.id },
    data: { status: 'paused', pausedAt: new Date() },
  })
  const pausedMut = await json('/api/business/me', {
    method: 'PATCH',
    token: ownerToken,
    body: JSON.stringify({ address: 'Blocked' }),
  })
  assert(pausedMut.status === 403, `paused patch ${pausedMut.status}`)
  assert(pausedMut.body.code === 'TRIAL_PAUSED', 'expected TRIAL_PAUSED')

  const exp = await json('/api/business/me/export', { token: ownerToken })
  assert(exp.status === 200, `export ${exp.status}`)
  assert(exp.body.business?.id === created.business.id, 'export business id')

  const bySlug = await json(`/api/business/by-slug/${created.business.slug}`)
  assert(bySlug.status === 404, `paused by-slug ${bySlug.status}`)

  await prisma.business.delete({ where: { id: created.business.id } })

  assert(
    await bcrypt.compare('secret12', await bcrypt.hash('secret12', 4)),
    'bcrypt round-trip',
  )

  console.log('signup.test.ts OK')
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
