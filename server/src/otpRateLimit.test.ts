/**
 * Persistent OTP send limits + verify attempt exhaustion + purge cron helper.
 */
import 'dotenv/config'
import {
  OTP_ATTEMPTS_ES,
  OTP_MAX_ATTEMPTS,
  OTP_RATE_15M_ES,
  OTP_RATE_DAY_ES,
  purgeExpiredOtpChallenges,
} from './messaging.js'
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
  const phone = `34614${String(Date.now()).slice(-6)}`.slice(0, 11)

  // Clean any leftover rows for this phone.
  await prisma.otpSendLog.deleteMany({
    where: { destination: phone },
  })
  await prisma.otpChallenge.deleteMany({
    where: { destination: phone },
  })

  const sends: Array<{ status: number; body: Record<string, unknown> }> = []
  for (let i = 0; i < 3; i += 1) {
    const r = await json('/api/auth/customer/otp', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    })
    sends.push(r)
    assert(r.status === 200, `send ${i + 1} expected 200 got ${r.status}`)
    assert(r.body.devCode, `send ${i + 1} needs devCode`)
  }

  // 4th send within 15 min → 429 Spanish (resend does not reset counters).
  const blocked = await json('/api/auth/customer/otp', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  })
  assert(blocked.status === 429, `4th send status ${blocked.status}`)
  assert(blocked.body.code === 'OTP_RATE_15M', 'OTP_RATE_15M code')
  assert(
    blocked.body.error === OTP_RATE_15M_ES,
    `Spanish 15m message: ${String(blocked.body.error)}`,
  )

  const logCount = await prisma.otpSendLog.count({
    where: { purpose: 'customer_login', destination: phone },
  })
  assert(logCount === 3, `send log count ${logCount} (resend must not wipe)`)

  // Fresh phone for verify-attempt exhaustion (avoid send limit).
  const phone2 = `34615${String(Date.now()).slice(-6)}`.slice(0, 11)
  const otp = await json('/api/auth/customer/otp', {
    method: 'POST',
    body: JSON.stringify({ phone: phone2 }),
  })
  assert(otp.status === 200 && otp.body.devCode, 'otp for attempts')

  let exhausted = false
  for (let i = 0; i < OTP_MAX_ATTEMPTS; i += 1) {
    const bad = await json('/api/auth/customer/verify', {
      method: 'POST',
      body: JSON.stringify({
        phone: otp.body.phone,
        code: '000000',
        name: 'Intento Fallido',
      }),
    })
    if (i < OTP_MAX_ATTEMPTS - 1) {
      assert(bad.status === 401, `attempt ${i + 1} status ${bad.status}`)
      assert(bad.body.code !== 'OTP_ATTEMPTS', 'not exhausted yet')
    } else {
      assert(bad.status === 401, `final attempt status ${bad.status}`)
      assert(bad.body.code === 'OTP_ATTEMPTS', 'OTP_ATTEMPTS code')
      assert(
        bad.body.error === OTP_ATTEMPTS_ES,
        `Spanish attempts: ${String(bad.body.error)}`,
      )
      exhausted = true
    }
  }
  assert(exhausted, 'must hit attempt exhaustion')

  const gone = await prisma.otpChallenge.findUnique({
    where: {
      purpose_destination: {
        purpose: 'customer_login',
        destination: otp.body.phone,
      },
    },
  })
  assert(!gone, 'exhausted challenge should be deleted')

  // Owner signup phone limits share the same 3/15m rule (separate purpose).
  const ownerPhone = `34616${String(Date.now()).slice(-6)}`.slice(0, 11)
  for (let i = 0; i < 3; i += 1) {
    const r = await json('/api/signup/otp', {
      method: 'POST',
      body: JSON.stringify({ phone: ownerPhone }),
    })
    assert(
      r.status === 200,
      `signup send ${i + 1}: ${r.status} ${JSON.stringify(r.body)}`,
    )
  }
  const ownerBlocked = await json('/api/signup/otp', {
    method: 'POST',
    body: JSON.stringify({ phone: ownerPhone }),
  })
  assert(ownerBlocked.status === 429, `signup 4th ${ownerBlocked.status}`)
  assert(ownerBlocked.body.code === 'OTP_RATE_15M', 'signup OTP_RATE_15M')
  assert(ownerBlocked.body.error === OTP_RATE_15M_ES, 'signup Spanish 15m')

  // Owner signup email OTP — same 3/15m thresholds, keyed by email.
  const ownerEmail = `rate-limit-${Date.now()}@example.com`
  for (let i = 0; i < 3; i += 1) {
    const r = await json('/api/signup/email-code', {
      method: 'POST',
      body: JSON.stringify({ email: ownerEmail }),
    })
    assert(
      r.status === 200,
      `email send ${i + 1}: ${r.status} ${JSON.stringify(r.body)}`,
    )
  }
  const emailBlocked = await json('/api/signup/email-code', {
    method: 'POST',
    body: JSON.stringify({ email: ownerEmail }),
  })
  assert(emailBlocked.status === 429, `email 4th ${emailBlocked.status}`)
  assert(emailBlocked.body.code === 'OTP_RATE_15M', 'email OTP_RATE_15M')
  assert(emailBlocked.body.error === OTP_RATE_15M_ES, 'email Spanish 15m')
  const emailLogs = await prisma.otpSendLog.count({
    where: { purpose: 'signup_email', destination: ownerEmail },
  })
  assert(emailLogs === 3, `email send log count ${emailLogs}`)

  // Purge: insert expired-old challenge, ensure deleteMany by cutoff.
  const oldPhone = `34617${String(Date.now()).slice(-6)}`.slice(0, 11)
  const staleExpiry = new Date(Date.now() - 25 * 60 * 60 * 1000)
  await prisma.otpChallenge.create({
    data: {
      purpose: 'customer_login',
      destination: oldPhone,
      codeHash: 'purge-test-hash',
      expiresAt: staleExpiry,
      attempts: 0,
    },
  })
  const purged = await purgeExpiredOtpChallenges()
  assert(purged.challenges >= 1, 'purge should delete stale challenges')
  const still = await prisma.otpChallenge.findUnique({
    where: {
      purpose_destination: {
        purpose: 'customer_login',
        destination: oldPhone,
      },
    },
  })
  assert(!still, 'stale challenge gone after purge')

  // Day-limit constant is exported for CI documentation / guards.
  assert(
    typeof OTP_RATE_DAY_ES === 'string' && OTP_RATE_DAY_ES.length > 10,
    'OTP_RATE_DAY_ES present',
  )

  await prisma.otpSendLog.deleteMany({
    where: {
      destination: { in: [phone, phone2, ownerPhone, ownerEmail, oldPhone] },
    },
  })
  await prisma.otpChallenge.deleteMany({
    where: {
      destination: { in: [phone, phone2, ownerPhone, ownerEmail, oldPhone] },
    },
  })
  await prisma.customer
    .deleteMany({ where: { phone: { in: [phone, phone2, ownerPhone] } } })
    .catch(() => undefined)

  console.log('otpRateLimit.test.ts OK')
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
