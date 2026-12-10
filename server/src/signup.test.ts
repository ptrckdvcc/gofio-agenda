/**
 * Registro signup / maxSpecialists / trial pause / signupOpen regressions.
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
  isSlugAvailable,
  isValidNif,
  normalizeSlugCandidate,
  sendSignupEmailCode,
  sendSignupPhoneOtp,
} from './signup.js'
import {
  isMailProviderConfigured,
  isOtpMessengerConfigured,
  isSignupFlagOpen,
  isSignupOpen,
  SIGNUP_SOON_ES,
  signupClosedPayload,
  signupStatusPayload,
} from './signupOpen.js'
import { isRealOtpMessengerImplemented } from './messaging.js'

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
  assert(isSignupFlagOpen(), 'SIGNUP_OPEN must be true for signup HTTP tests')
  assert(isOtpMessengerConfigured(), 'non-prod messenger must be ready')
  assert(isSignupOpen(), 'signup must be open in CI')
  assert(signupClosedPayload().message === SIGNUP_SOON_ES, 'closed copy')

  // Production: real messenger not implemented → always closed (env alone insufficient)
  const prevEnv = process.env.VERCEL_ENV
  const prevWa = process.env.WHATSAPP_OTP_PROVIDER
  const prevSms = process.env.SMS_OTP_PROVIDER
  const prevSignup = process.env.SIGNUP_OPEN
  const prevResend = process.env.RESEND_API_KEY
  process.env.VERCEL_ENV = 'production'
  process.env.SIGNUP_OPEN = 'true'
  process.env.WHATSAPP_OTP_PROVIDER = 'meta-cloud'
  process.env.RESEND_API_KEY = 're_test'
  assert(
    !isRealOtpMessengerImplemented(),
    'getOtpMessenger still FakeOtpMessenger',
  )
  assert(
    !isOtpMessengerConfigured(),
    'prod closed until real messenger is implemented',
  )
  assert(!isSignupOpen(), 'prod closed: messenger not implemented')
  // Even with OTP env, missing Resend keeps mail off (and open false)
  delete process.env.RESEND_API_KEY
  assert(!isMailProviderConfigured(), 'prod without Resend → mail off')
  assert(!isSignupOpen(), 'prod SIGNUP_OPEN+OTP env without Resend → closed')
  process.env.RESEND_API_KEY = 're_test'
  // Preview auto-opens flag (E2E) with fake messenger + log mail
  process.env.VERCEL_ENV = 'preview'
  delete process.env.SIGNUP_OPEN
  delete process.env.WHATSAPP_OTP_PROVIDER
  delete process.env.RESEND_API_KEY
  assert(isSignupFlagOpen(), 'preview auto flag')
  assert(isOtpMessengerConfigured(), 'preview fake messenger OK')
  assert(isMailProviderConfigured(), 'preview mail OK')
  assert(isSignupOpen(), 'preview open with fake messenger')
  if (prevEnv === undefined) delete process.env.VERCEL_ENV
  else process.env.VERCEL_ENV = prevEnv
  if (prevWa === undefined) delete process.env.WHATSAPP_OTP_PROVIDER
  else process.env.WHATSAPP_OTP_PROVIDER = prevWa
  if (prevSms === undefined) delete process.env.SMS_OTP_PROVIDER
  else process.env.SMS_OTP_PROVIDER = prevSms
  if (prevSignup === undefined) delete process.env.SIGNUP_OPEN
  else process.env.SIGNUP_OPEN = prevSignup
  if (prevResend === undefined) delete process.env.RESEND_API_KEY
  else process.env.RESEND_API_KEY = prevResend

  const status = await json('/api/signup/status')
  assert(status.status === 200, `status ${status.status}`)
  assert(status.body.open === true, 'HTTP status.open')
  assert(status.body.messagingConfigured === true, 'HTTP messaging')

  const suffix = uniqueSuffix()
  const phone = `34612${String(Date.now()).slice(-6)}`.slice(0, 11)
  const email = `registro-${suffix}@example.com`
  const nifDigits = String(10000000 + (Date.now() % 80000000)).slice(0, 8)
  const nif = `${nifDigits}A`
  const preferredSlug = normalizeSlugCandidate(`clinica-${suffix}`)

  const slugCheck = await json('/api/signup/check-slug', {
    method: 'POST',
    body: JSON.stringify({ slug: preferredSlug }),
  })
  assert(slugCheck.status === 200, `check-slug ${slugCheck.status}`)
  assert(slugCheck.body.available === true, 'slug should be free')
  assert(await isSlugAvailable(preferredSlug), 'slug helper free')

  const otpHttp = await json('/api/signup/otp', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  })
  assert(otpHttp.status === 200, `otp http ${otpHttp.status}`)
  assert(otpHttp.body.devCode, 'HTTP OTP must expose preview/dev code')

  const mailHttp = await json('/api/signup/email-code', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
  assert(mailHttp.status === 200, `email-code http ${mailHttp.status}`)
  assert(mailHttp.body.devCode, 'HTTP email code must expose preview/dev code')

  // Hashed OTP row exists in DB
  const otpRow = await prisma.otpChallenge.findUnique({
    where: {
      purpose_destination: { purpose: 'signup_phone', destination: phone },
    },
  })
  assert(otpRow, 'OtpChallenge row missing')
  assert(otpRow.codeHash.length === 64, 'expected sha256 hex hash')

  const badOtp = await json('/api/signup', {
    method: 'POST',
    body: JSON.stringify({
      businessName: `Registro Bad ${suffix}`,
      category: 'fisioterapia',
      city: 'Las Palmas',
      slug: preferredSlug,
      name: 'Owner Test',
      mobile: phone,
      email,
      password: 'secret12',
      consent: true,
      phoneOtp: '000000',
      emailCode: mailHttp.body.devCode,
      specialists: [{ name: 'Ana' }],
      skipSetup: true,
    }),
  })
  assert(badOtp.status === 400, `bad otp ${badOtp.status}`)
  assert(
    badOtp.body.code === 'OTP_INVALID' || badOtp.body.code === 'OTP_EXPIRED',
    `expected OTP error code, got ${badOtp.body.code}`,
  )

  // Re-send after failed attempt so codes stay fresh
  const otp = await sendSignupPhoneOtp({ phone })
  assert(otp.ok, `otp failed: ${'error' in otp ? otp.error : ''}`)
  assert(otp.devCode, 'dev OTP missing')
  const mail = await sendSignupEmailCode({ email })
  assert(mail.ok, `email-code failed: ${'error' in mail ? mail.error : ''}`)
  assert(mail.devCode, 'dev email code missing')

  // 409 slug must not consume OTPs — retry same codes with a free slug → 201
  const slugClash = await json('/api/signup', {
    method: 'POST',
    body: JSON.stringify({
      businessName: `Registro Clash ${suffix}`,
      category: 'fisioterapia',
      city: 'Las Palmas',
      slug: 'studio-teal',
      name: 'Owner Test',
      mobile: phone,
      email,
      password: 'secret12',
      consent: true,
      nif,
      phoneOtp: otp.devCode,
      emailCode: mail.devCode,
      skipSetup: true,
    }),
  })
  assert(slugClash.status === 409, `slug taken ${slugClash.status}`)
  assert(slugClash.body.code === 'SLUG_TAKEN', `slug code ${slugClash.body.code}`)
  const otpStill = await prisma.otpChallenge.findUnique({
    where: {
      purpose_destination: { purpose: 'signup_phone', destination: phone },
    },
  })
  assert(otpStill, 'OTP must remain after SLUG_TAKEN')

  const createdHttp = await json('/api/signup', {
    method: 'POST',
    body: JSON.stringify({
      businessName: `Registro Test ${suffix}`,
      category: 'fisioterapia',
      city: 'Las Palmas de Gran Canaria',
      slug: preferredSlug,
      name: 'Owner Test',
      mobile: phone,
      email,
      password: 'secret12',
      consent: true,
      nif,
      phoneOtp: otp.devCode,
      emailCode: mail.devCode,
      specialists: [{ name: 'Ana' }, { name: 'Luis' }],
      services: [
        { title: 'Valoración', durationMinutes: 60 },
        { title: 'Sesión', durationMinutes: 45 },
      ],
      skipSetup: false,
    }),
  })
  assert(createdHttp.status === 201, `signup http ${createdHttp.status} ${JSON.stringify(createdHttp.body)}`)
  const otpGone = await prisma.otpChallenge.findUnique({
    where: {
      purpose_destination: { purpose: 'signup_phone', destination: phone },
    },
  })
  assert(!otpGone, 'OTP consumed only after successful create')
  assert(createdHttp.body.business?.slug === preferredSlug, 'preferred slug')
  assert(createdHttp.body.business?.city === 'Las Palmas de Gran Canaria', 'city')
  assert(createdHttp.body.token, 'token required')
  assert(
    (createdHttp.body.business?.specialists || []).length >= 2,
    'specialists from registro',
  )

  const slugTaken = await json('/api/signup/check-slug', {
    method: 'POST',
    body: JSON.stringify({ slug: preferredSlug }),
  })
  assert(slugTaken.body.available === false, 'slug taken after create')

  // Uniform OTP: duplicate phone still returns ok (no 409 reveal)
  const otp2 = await sendSignupPhoneOtp({ phone })
  assert(otp2.ok, 'duplicate phone OTP should still look successful')
  assert(otp2.devCode, 'dup phone still gets preview code')

  const email2 = `registro2-${suffix}@example.com`
  const mailDup = await sendSignupEmailCode({ email: email2 })
  assert(mailDup.ok && mailDup.devCode, `dup email code: ${'error' in mailDup ? mailDup.error : ''}`)
  const dup = await createTrialSignup({
    businessName: `Dup Phone ${suffix}`,
    category: 'estética',
    city: 'Telde',
    name: 'Other',
    mobile: phone,
    email: email2,
    password: 'secret12',
    consent: true,
    phoneOtp: otp2.devCode!,
    emailCode: mailDup.devCode!,
    skipSetup: true,
  })
  assert(!dup.ok && dup.status === 409, `duplicate phone → 409 (${JSON.stringify(dup)})`)
  assert(dup.code === 'PHONE_REGISTERED', `code ${'code' in dup ? dup.code : ''}`)
  assert(
    /tel[eé]fono/i.test(dup.error),
    `Spanish phone error: ${dup.error}`,
  )

  const ownerToken = createdHttp.body.token as string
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

  const businessId = createdHttp.body.business.id as string
  await prisma.business.update({
    where: { id: businessId },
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
  assert(exp.body.business?.id === businessId, 'export business id')

  const bySlug = await json(`/api/business/by-slug/${preferredSlug}`)
  assert(bySlug.status === 404, `paused by-slug ${bySlug.status}`)

  await prisma.business.delete({ where: { id: businessId } })

  // Keep JWT helper / bcrypt smoke (unused token path still covered above)
  void signToken
  assert(
    await bcrypt.compare('secret12', await bcrypt.hash('secret12', 4)),
    'bcrypt round-trip',
  )
  assert(
    signupStatusPayload().message === null ||
      typeof signupStatusPayload().message === 'string',
    'status message shape',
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
