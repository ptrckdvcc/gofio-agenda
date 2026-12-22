/**
 * Demo isolation regression: demo customer must not book / touch Studio Teal.
 * Run: `npx tsx src/demoIsolation.test.ts` from /server (local Postgres).
 */
import 'dotenv/config'
import { createDemoSandbox, DEMO_PHONE_PREFIX } from './demo.js'
import { signToken } from './auth.js'
import { prisma } from './prisma.js'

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

async function main() {
  const teal = await prisma.business.findFirst({
    where: { slug: 'studio-teal' },
    select: { id: true, name: true },
  })
  assert(teal, 'Studio Teal missing — run seed first')

  const sandbox = await createDemoSandbox()
  const seeded = await prisma.appointment.count({
    where: { businessId: sandbox.businessId },
  })
  assert(seeded === 1, `demo sandbox should seed 1 appointment, got ${seeded}`)
  const demoBiz = await prisma.business.findUnique({
    where: { id: sandbox.businessId },
    select: { address: true, slotStartIntervalMinutes: true },
  })
  assert(
    demoBiz?.address === 'Mesa y Lopez, 35002, Las Palmas de Gran Canaria',
    `demo address ${demoBiz?.address}`,
  )
  assert(
    demoBiz?.slotStartIntervalMinutes === 60,
    `demo slot start interval should be 60, got ${demoBiz?.slotStartIntervalMinutes}`,
  )
  const demoSpecialists = await prisma.specialist.count({
    where: { businessId: sandbox.businessId, active: true },
  })
  assert(
    demoSpecialists === 2,
    `demo sandbox should seed 2 specialists, got ${demoSpecialists}`,
  )
  const demoOwnerToken = signToken(
    {
      role: 'business',
      businessId: sandbox.businessId,
      phone: sandbox.ownerPhone,
      name: 'Fisioterapia Alisio',
      demo: true,
    },
    '24h',
  )
  const demoMe = await json('/api/business/me', { token: demoOwnerToken })
  assert(demoMe.status === 200, `demo me ${demoMe.status}`)
  assert(
    demoMe.body.business?.showWaitingList === false,
    `demo waiting list should be off, got ${JSON.stringify(demoMe.body.business?.showWaitingList)}`,
  )
  const demoCustomerToken = signToken(
    {
      role: 'customer',
      customerId: sandbox.luciaCustomerId,
      phone: sandbox.luciaPhone,
      name: sandbox.luciaName,
      demo: true,
      businessId: sandbox.businessId,
    },
    '24h',
  )

  const day = new Date()
  day.setDate(day.getDate() + 8)
  while (day.getDay() === 0) day.setDate(day.getDate() + 1)
  const dateKey = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`

  const crossBook = await json('/api/appointments', {
    method: 'POST',
    token: demoCustomerToken,
    body: JSON.stringify({
      businessId: teal.id,
      date: dateKey,
      time: '11:00',
      service: 'cross-tenant',
    }),
  })
  assert(crossBook.status === 403, `expected 403 cross-book, got ${crossBook.status}`)
  assert(
    crossBook.body.error === 'Demo action not allowed',
    `unexpected error ${JSON.stringify(crossBook.body)}`,
  )

  const waitlist = await json(`/api/business/${teal.id}/waiting-list/me`, {
    method: 'POST',
    token: demoCustomerToken,
    body: '{}',
  })
  assert(waitlist.status === 403, `expected 403 waitlist, got ${waitlist.status}`)

  const avail = await json(`/api/business/${teal.id}/availability`, {
    token: demoCustomerToken,
  })
  assert(avail.status === 403, `expected 403 availability read, got ${avail.status}`)

  // Same-sandbox book still allowed. Use a fresh demo customer so Lucía's
  // seeded upcoming citas (count varies with weekday) cannot hit the cap.
  const booker = await prisma.customer.create({
    data: {
      phone: `${DEMO_PHONE_PREFIX}${String(Date.now()).slice(-6)}`,
      name: 'Demo Booker',
    },
  })
  const bookerToken = signToken(
    {
      role: 'customer',
      customerId: booker.id,
      phone: booker.phone,
      name: booker.name,
      demo: true,
      businessId: sandbox.businessId,
    },
    '24h',
  )
  const types = await json(
    `/api/business/${sandbox.businessId}/appointment-types`,
    { token: bookerToken },
  )
  assert(types.status === 200, `types ${types.status}`)
  const specs = await json(`/api/business/${sandbox.businessId}/specialists`, {
    token: bookerToken,
  })
  const okBook = await json('/api/appointments', {
    method: 'POST',
    token: bookerToken,
    body: JSON.stringify({
      businessId: sandbox.businessId,
      date: dateKey,
      time: '11:00',
      appointmentTypeId: types.body.types[0].id,
      specialistId: specs.body.specialists[0].id,
    }),
  })
  assert(okBook.status === 201, `same-sandbox book ${okBook.status} ${JSON.stringify(okBook.body)}`)

  // Cleanup must never delete non-34555 customers.
  const real = await prisma.customer.create({
    data: { phone: '34611100099', name: 'Real Customer Guard' },
  })
  await prisma.appointment.create({
    data: {
      businessId: sandbox.businessId,
      customerId: real.id,
      customerPhone: real.phone,
      customerName: real.name,
      date: dateKey,
      time: '12:00',
      service: 'guard',
      durationMinutes: 30,
    },
  })
  await prisma.business.update({
    where: { id: sandbox.businessId },
    data: { createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000) },
  })
  const { cleanupExpiredDemoSandboxes } = await import('./demo.js')
  await cleanupExpiredDemoSandboxes()
  const stillReal = await prisma.customer.findUnique({ where: { id: real.id } })
  assert(stillReal, 'cleanup deleted a non-demo phone customer')
  assert(
    !stillReal.phone.startsWith(DEMO_PHONE_PREFIX),
    'guard customer should not be demo prefix',
  )
  await prisma.customer.delete({ where: { id: real.id } }).catch(() => undefined)

  console.log('demoIsolation.test.ts OK')
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
