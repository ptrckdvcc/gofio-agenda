/**
 * Waiting-list visibility toggle: default off, hide + empty when off.
 * Run via `npm test` (API on DEMO_TEST_BASE).
 */
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { signToken } from './auth.js'
import { prisma } from './prisma.js'
import {
  mergeBusinessSettings,
  packAvailabilityWithSettings,
  readBusinessSettings,
} from './businessSettings.js'
import { packAvailability } from './availability.js'
import { DEFAULT_OPENING_HOURS } from './openingHours.js'
import { normalizeAvailabilityTemplate } from './availability.js'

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

{
  const missing = readBusinessSettings({
    waitingList: [{ customerId: 'c1', joinedAt: '2026-01-01T00:00:00.000Z' }],
  })
  assert(missing.showWaitingList === false, 'missing flag defaults off')
  assert(missing.waitingList.length === 0, 'off hides stored waiting list')

  const packedOff = packAvailabilityWithSettings(
    {
      waitingList: [{ customerId: 'c1', joinedAt: '2026-01-01T00:00:00.000Z' }],
    },
    DEFAULT_OPENING_HOURS,
    mergeBusinessSettings(missing, { showWaitingList: false }),
  )
  assert(packedOff.showWaitingList === false, 'pack keeps flag off')
  assert(packedOff.waitingList.length === 0, 'pack empties list when off')

  const on = mergeBusinessSettings(missing, { showWaitingList: true })
  const withEntry = mergeBusinessSettings(on, {
    waitingList: [{ customerId: 'c1', joinedAt: '2026-01-01T00:00:00.000Z' }],
  })
  assert(withEntry.waitingList.length === 1, 'on keeps entries')
  const offAgain = mergeBusinessSettings(withEntry, { showWaitingList: false })
  assert(offAgain.waitingList.length === 0, 'turning off empties list')

  const template = normalizeAvailabilityTemplate(null, DEFAULT_OPENING_HOURS)
  const packed = packAvailability(template, 'weekly', {
    showWaitingList: true,
    waitingList: [{ customerId: 'c1', joinedAt: '2026-01-01T00:00:00.000Z' }],
    allowCancelWithin24h: true,
  })
  assert(packed.showWaitingList === true, 'pack preserves showWaitingList')
  assert(packed.waitingList.length === 1, 'pack preserves list when on')
  assert(packed.allowCancelWithin24h === true, 'pack preserves cancel flag')
  console.log('waitingListToggle: unit ok')
}

const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const phone = `34600${String(Date.now()).slice(-6)}`
const passwordHash = await bcrypt.hash('wait-toggle-pass', 10)
const business = await prisma.business.create({
  data: {
    name: `Wait Toggle ${suffix}`,
    slug: `wait-toggle-${suffix}`,
    category: 'test',
    services: [],
    phone,
    passwordHash,
    status: 'trial',
    trialEndsAt: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
    ownerName: 'Wait Owner',
    openingHours: DEFAULT_OPENING_HOURS,
  },
})
const ownerToken = signToken({
  role: 'business',
  businessId: business.id,
  phone: business.phone,
  name: business.name,
})
const customer = await prisma.customer.create({
  data: { phone: `34601${String(Date.now()).slice(-6)}`, name: 'Wait Customer' },
})
const customerToken = signToken({
  role: 'customer',
  customerId: customer.id,
  phone: customer.phone,
  name: customer.name,
})

try {
  const me = await json('/api/business/me', { token: ownerToken })
  assert(me.status === 200, `me ${me.status}`)
  assert(me.body.business?.showWaitingList === false, 'new business waiting list off')

  const joinOff = await json(`/api/business/${business.id}/waiting-list/me`, {
    method: 'POST',
    token: customerToken,
    body: '{}',
  })
  assert(joinOff.status === 403, `join while off ${joinOff.status}`)
  assert(joinOff.body.code === 'WAITING_LIST_OFF', 'WAITING_LIST_OFF')

  const ownerAddOff = await json('/api/business/me/waiting-list', {
    method: 'POST',
    token: ownerToken,
    body: JSON.stringify({ customerId: customer.id }),
  })
  assert(ownerAddOff.status === 403, `owner add while off ${ownerAddOff.status}`)

  const turnOn = await json('/api/business/me', {
    method: 'PATCH',
    token: ownerToken,
    body: JSON.stringify({ showWaitingList: true }),
  })
  assert(turnOn.status === 200, `turn on ${turnOn.status}`)
  assert(turnOn.body.business?.showWaitingList === true, 'flag on')

  const joinOn = await json(`/api/business/${business.id}/waiting-list/me`, {
    method: 'POST',
    token: customerToken,
    body: '{}',
  })
  assert(joinOn.status === 201, `join while on ${joinOn.status}`)

  const listed = await json('/api/business/me/waiting-list', { token: ownerToken })
  assert(listed.status === 200, `list ${listed.status}`)
  assert(
    Array.isArray(listed.body.entries) && listed.body.entries.length === 1,
    'one waiting customer',
  )

  const cancelStill = await json('/api/business/me', {
    method: 'PATCH',
    token: ownerToken,
    body: JSON.stringify({ allowCancelWithin24h: true }),
  })
  assert(cancelStill.status === 200, `cancel patch ${cancelStill.status}`)
  assert(
    cancelStill.body.business?.allowCancelWithin24h === true,
    'cancel setting still saves',
  )
  assert(
    cancelStill.body.business?.showWaitingList === true,
    'cancel patch keeps waiting list on',
  )

  const turnOff = await json('/api/business/me', {
    method: 'PATCH',
    token: ownerToken,
    body: JSON.stringify({ showWaitingList: false }),
  })
  assert(turnOff.status === 200, `turn off ${turnOff.status}`)
  assert(turnOff.body.business?.showWaitingList === false, 'flag off')

  const stored = await prisma.business.findUnique({
    where: { id: business.id },
    select: { availability: true },
  })
  const settings = readBusinessSettings(stored?.availability)
  assert(settings.showWaitingList === false, 'stored flag off')
  assert(settings.waitingList.length === 0, 'stored list emptied')
  const raw = stored?.availability as { waitingList?: unknown[] } | null
  assert(
    !Array.isArray(raw?.waitingList) || raw.waitingList.length === 0,
    'JSON waitingList emptied',
  )

  const hidden = await json('/api/business/me/waiting-list', { token: ownerToken })
  assert(hidden.status === 200 && hidden.body.entries?.length === 0, 'owner list hidden')

  const status = await json(`/api/business/${business.id}/waiting-list/me`, {
    token: customerToken,
  })
  assert(status.status === 200 && status.body.onWaitingList === false, 'customer not listed')

  const turnOnAgain = await json('/api/business/me', {
    method: 'PATCH',
    token: ownerToken,
    body: JSON.stringify({ showWaitingList: true }),
  })
  assert(turnOnAgain.body.business?.showWaitingList === true, 'on again')
  const emptyAgain = await json('/api/business/me/waiting-list', {
    token: ownerToken,
  })
  assert(emptyAgain.body.entries?.length === 0, 'list stays empty after re-enable')

  console.log('waitingListToggle: http ok')
} finally {
  await prisma.customer.delete({ where: { id: customer.id } }).catch(() => undefined)
  await prisma.business.delete({ where: { id: business.id } }).catch(() => undefined)
  await prisma.$disconnect()
}
