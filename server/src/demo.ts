/**
 * Fase 2 — ephemeral Fisioterapia Alisio demo sandboxes.
 * Fake phones use Spain’s unallocated 555 national range (not real mobiles).
 */
import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import {
  packAvailability,
  normalizeAvailabilityTemplate,
  type AvailabilityTemplate,
} from './availability.js'
import { DEFAULT_OPENING_HOURS } from './openingHours.js'
import { prisma } from './prisma.js'

export const DEMO_LIVE_CAP = 200
export const DEMO_TTL_MS = 24 * 60 * 60 * 1000
/** Spain unallocated / fictional 555 range — not assigned to real mobiles. */
export const DEMO_PHONE_PREFIX = '34555'

const ALISIO = {
  name: 'Fisioterapia Alisio',
  address: 'Calle del Gofio 7, 35002 Las Palmas de Gran Canaria',
  category: 'physio',
  services: ['initial', 'followup', 'massage'] as string[],
}

const SPECIALIST_NAMES = [
  'Marta Ojeda',
  'Daniel Quintana',
  'Elena Rivero',
] as const

/** Appointment types shown in the Alisio sandbox (brief: 5 tipos). */
const APPOINTMENT_TYPES: {
  title: string
  durationMinutes: number
  priceCents: number
}[] = [
  { title: 'Valoración inicial', durationMinutes: 60, priceCents: 4500 },
  { title: 'Sesión de fisioterapia', durationMinutes: 45, priceCents: 3800 },
  { title: 'Masaje terapéutico', durationMinutes: 45, priceCents: 4000 },
  { title: 'Punción seca', durationMinutes: 30, priceCents: 3500 },
  { title: 'Rehabilitación deportiva', durationMinutes: 60, priceCents: 4200 },
]

/** Canarian-leaning client names (12). Lucía Santana is the demo-customer persona. */
const CLIENT_NAMES = [
  'Lucía Santana',
  'Ayoze Cabrera',
  'Yaiza Mendoza',
  'Jonay Pérez',
  'Naira Domínguez',
  'Airam Suárez',
  'Idaira Hernández',
  'Brais Almeida',
  'Nayra González',
  'Tanausú Reyes',
  'Haridian Morales',
  'Aday Castellano',
] as const

export type DemoSandbox = {
  businessId: string
  slug: string
  ownerPhone: string
  luciaCustomerId: string
  luciaPhone: string
  luciaName: string
}

function todayKey(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addDaysKey(fromKey: string, days: number): string {
  const [y, m, d] = fromKey.split('-').map(Number)
  const date = new Date(y!, m! - 1, d!)
  date.setDate(date.getDate() + days)
  return todayKey(date)
}

function weekdayOf(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y!, m! - 1, d!).getDay()
}

function randomSlugSuffix(): string {
  return randomBytes(4).toString('hex')
}

/** Build a unique E.164-ish phone in the 34555XXXXXX fictional range. */
export function demoPhone(serial: number): string {
  const n = Math.abs(serial) % 1_000_000
  return `${DEMO_PHONE_PREFIX}${String(n).padStart(6, '0')}`
}

async function allocatePhones(count: number): Promise<string[]> {
  const phones: string[] = []
  const used = new Set<string>()
  // Prefer a random base so concurrent sandboxes rarely collide.
  let cursor = (Date.now() % 900_000) + Math.floor(Math.random() * 50_000)
  let attempts = 0
  while (phones.length < count && attempts < count * 40) {
    attempts += 1
    cursor = (cursor + 1) % 1_000_000
    const phone = demoPhone(cursor)
    if (used.has(phone)) continue
    used.add(phone)
    const [biz, cust] = await Promise.all([
      prisma.business.findUnique({ where: { phone }, select: { id: true } }),
      prisma.customer.findUnique({ where: { phone }, select: { id: true } }),
    ])
    if (biz || cust) continue
    phones.push(phone)
  }
  if (phones.length < count) {
    throw new Error('DEMO_PHONE_EXHAUSTED')
  }
  return phones
}

function specialistTemplate(): AvailabilityTemplate {
  const dayOpen = {
    closed: false,
    windows: [
      { start: '09:00', end: '14:00' },
      { start: '16:00', end: '20:00' },
    ],
  }
  const dayClosed = { closed: true, windows: [] as { start: string; end: string }[] }
  const weekdays: Record<string, typeof dayOpen> = {}
  for (let d = 0; d <= 6; d++) {
    weekdays[String(d)] = d === 0 ? dayClosed : { ...dayOpen, windows: [...dayOpen.windows] }
  }
  return normalizeAvailabilityTemplate(
    { 1: weekdays, 2: weekdays, cadence: 'weekly' },
    DEFAULT_OPENING_HOURS,
  )
}

function businessAvailability(waitingList: { customerId: string; joinedAt: string }[]) {
  const template = specialistTemplate()
  return packAvailability(template, 'weekly', {
    cadence: 'weekly',
    allowCancelWithin24h: false,
    showWaitingList: true,
    waitingList,
  })
}

export async function countLiveDemoSandboxes(): Promise<number> {
  const cutoff = new Date(Date.now() - DEMO_TTL_MS)
  return prisma.business.count({
    where: { isDemo: true, createdAt: { gte: cutoff } },
  })
}

export async function cleanupExpiredDemoSandboxes(): Promise<{
  deletedBusinesses: number
  deletedOrphanCustomers: number
}> {
  const cutoff = new Date(Date.now() - DEMO_TTL_MS)
  const expired = await prisma.business.findMany({
    where: { isDemo: true, createdAt: { lt: cutoff } },
    select: { id: true, phone: true },
  })
  if (expired.length === 0) {
    return { deletedBusinesses: 0, deletedOrphanCustomers: 0 }
  }
  const businessIds = expired.map((b) => b.id)
  const ownerPhones = expired.map((b) => b.phone)

  const appointments = await prisma.appointment.findMany({
    where: { businessId: { in: businessIds }, customerId: { not: null } },
    select: { customerId: true },
  })
  const customerIds = [
    ...new Set(
      appointments
        .map((a) => a.customerId)
        .filter((id): id is string => Boolean(id)),
    ),
  ]

  // Cascade deletes appointments / types / specialists / whatsapp via Business.
  const delBiz = await prisma.business.deleteMany({
    where: { id: { in: businessIds } },
  })
  const { deleteOrphanGofioUsers } = await import('./gofioUser.js')
  await deleteOrphanGofioUsers(ownerPhones)

  let deletedOrphanCustomers = 0
  if (customerIds.length > 0) {
    // Only delete orphan customers in the fictional 34555… demo phone range —
    // never touch real Studio Teal / production customers.
    const candidates = await prisma.customer.findMany({
      where: {
        id: { in: customerIds },
        phone: { startsWith: DEMO_PHONE_PREFIX },
      },
      select: { id: true },
    })
    const candidateIds = candidates.map((c) => c.id)
    if (candidateIds.length > 0) {
      const stillLinked = await prisma.appointment.findMany({
        where: { customerId: { in: candidateIds } },
        select: { customerId: true },
      })
      const linked = new Set(
        stillLinked.map((a) => a.customerId).filter(Boolean) as string[],
      )
      const orphans = candidateIds.filter((id) => !linked.has(id))
      if (orphans.length > 0) {
        const delCust = await prisma.customer.deleteMany({
          where: {
            id: { in: orphans },
            phone: { startsWith: DEMO_PHONE_PREFIX },
          },
        })
        deletedOrphanCustomers = delCust.count
      }
    }
  }

  return {
    deletedBusinesses: delBiz.count,
    deletedOrphanCustomers,
  }
}

/**
 * Clone a full Alisio sandbox with relative dates (next ~2 weeks).
 * Lucía Santana always has at least one future cita for the cliente role.
 */
export async function createDemoSandbox(): Promise<DemoSandbox> {
  const live = await countLiveDemoSandboxes()
  if (live >= DEMO_LIVE_CAP) {
    throw new Error('DEMO_CAP')
  }

  const phones = await allocatePhones(1 + CLIENT_NAMES.length)
  const ownerPhone = phones[0]!
  const clientPhones = phones.slice(1)
  const slug = `demo-${randomSlugSuffix()}`
  // Random password — demo owners never log in with password (ticket session).
  const passwordHash = await bcrypt.hash(randomBytes(24).toString('hex'), 8)
  const template = specialistTemplate()
  const nowIso = new Date().toISOString()
  const start = todayKey()

  const customersData = CLIENT_NAMES.map((name, i) => ({
    phone: clientPhones[i]!,
    name,
  }))

  const created = await prisma.$transaction(async (tx) => {
    const customers = await Promise.all(
      customersData.map((c) =>
        tx.customer.create({ data: { phone: c.phone, name: c.name } }),
      ),
    )
    const lucia = customers[0]!
    // Put 2 clients (not Lucía) on the waiting list.
    const waitCustomers = customers.slice(2, 4)
    const waitingList = waitCustomers.map((c, i) => ({
      customerId: c.id,
      joinedAt: new Date(Date.now() - (i + 1) * 3_600_000).toISOString(),
    }))

    const owner = await tx.gofioUser.create({
      data: {
        name: ALISIO.name,
        phone: ownerPhone,
        passwordHash,
      },
    })
    const business = await tx.business.create({
      data: {
        name: ALISIO.name,
        slug,
        ownerUserId: owner.id,
        isDemo: true,
        status: 'active',
        address: ALISIO.address,
        category: ALISIO.category,
        services: ALISIO.services,
        callingPrefix: '34',
        phone: ownerPhone,
        passwordHash,
        openingHours: DEFAULT_OPENING_HOURS,
        availability: businessAvailability(waitingList),
        maxUpcomingAppointments: 3,
        slotStartIntervalMinutes: 30,
        defaultPriceCents: 3800,
      },
    })

    const specialists = await Promise.all(
      SPECIALIST_NAMES.map((name, i) =>
        tx.specialist.create({
          data: {
            businessId: business.id,
            name,
            sortOrder: i,
            availability: packAvailability(template, 'weekly'),
          },
        }),
      ),
    )

    const types = await Promise.all(
      APPOINTMENT_TYPES.map((item, i) =>
        tx.appointmentType.create({
          data: {
            businessId: business.id,
            title: item.title,
            durationMinutes: item.durationMinutes,
            priceCents: item.priceCents,
            sortOrder: i,
            specialistIds: [],
          },
        }),
      ),
    )

    // ~25 appointments across the next 14 days (skip Sundays).
    const appointments: {
      businessId: string
      customerId: string
      customerPhone: string
      customerName: string
      date: string
      time: string
      service: string
      durationMinutes: number
      appointmentTypeId: string
      specialistId: string
      createdAt: Date
    }[] = []

    const slotTimes = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30']
    let made = 0
    let dayOffset = 0
    // Guarantee Lucía a future cita in 3–5 days at a clear slot.
    const luciaDay = addDaysKey(start, 4)
    const luciaType = types[1]!
    const luciaSpec = specialists[0]!
    appointments.push({
      businessId: business.id,
      customerId: lucia.id,
      customerPhone: lucia.phone,
      customerName: lucia.name,
      date: luciaDay,
      time: '10:00',
      service: luciaType.title,
      durationMinutes: luciaType.durationMinutes,
      appointmentTypeId: luciaType.id,
      specialistId: luciaSpec.id,
      createdAt: new Date(),
    })
    made += 1

    while (made < 25 && dayOffset < 16) {
      const date = addDaysKey(start, dayOffset)
      dayOffset += 1
      if (weekdayOf(date) === 0) continue
      if (date === luciaDay) {
        // Already placed Lucía; still fill other slots that day.
      }
      const perDay = made < 10 ? 3 : 2
      for (let s = 0; s < perDay && made < 25; s++) {
        const customer =
          customers[(made + s) % customers.length]!
        // Avoid double-booking Lucía on her reserved slot.
        const time = slotTimes[(made + s * 3) % slotTimes.length]!
        if (
          customer.id === lucia.id &&
          date === luciaDay &&
          time === '10:00'
        ) {
          continue
        }
        const type = types[made % types.length]!
        const specialist = specialists[made % specialists.length]!
        appointments.push({
          businessId: business.id,
          customerId: customer.id,
          customerPhone: customer.phone,
          customerName: customer.name,
          date,
          time,
          service: type.title,
          durationMinutes: type.durationMinutes,
          appointmentTypeId: type.id,
          specialistId: specialist.id,
          createdAt: new Date(Date.parse(nowIso) - made * 60_000),
        })
        made += 1
      }
    }

    if (appointments.length > 0) {
      await tx.appointment.createMany({ data: appointments })
    }

    return {
      businessId: business.id,
      slug: business.slug,
      ownerPhone: business.phone,
      luciaCustomerId: lucia.id,
      luciaPhone: lucia.phone,
      luciaName: lucia.name,
    }
  })

  return created
}

export async function loadDemoBusiness(businessId: string) {
  return prisma.business.findFirst({
    where: { id: businessId, isDemo: true },
  })
}

/** WhatsApp / SMS must never fire for sandbox businesses. */
export function shouldSendNotifications(business: { isDemo?: boolean | null }) {
  return !business.isDemo
}
