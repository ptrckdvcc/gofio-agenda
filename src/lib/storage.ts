import type { Appointment, Business, Customer, Session } from './types'

const KEYS = {
  session: 'lama.session',
  customers: 'lama.customers',
  appointments: 'lama.appointments',
  seeded: 'lama.seeded',
} as const

export const DEMO_BUSINESS: Business = {
  id: 'biz-studio-teal',
  name: 'Studio Teal',
  phone: '5550100',
  password: 'demo1234',
  category: 'Physiotherapy',
  services: ['Initial consult', 'Follow-up session', 'Massage therapy'],
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
}

export function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  writeJson(KEYS.customers, [] as Customer[])
  writeJson(KEYS.appointments, [] as Appointment[])
  localStorage.setItem(KEYS.seeded, '1')
}

export function getSession(): Session | null {
  return readJson<Session | null>(KEYS.session, null)
}

export function setSession(session: Session | null) {
  if (!session) {
    localStorage.removeItem(KEYS.session)
    return
  }
  writeJson(KEYS.session, session)
}

export function getCustomers(): Customer[] {
  return readJson<Customer[]>(KEYS.customers, [])
}

export function findCustomer(phone: string): Customer | undefined {
  const normalized = normalizePhone(phone)
  return getCustomers().find((c) => c.phone === normalized)
}

export function upsertCustomer(customer: Customer) {
  const phone = normalizePhone(customer.phone)
  const list = getCustomers().filter((c) => c.phone !== phone)
  list.push({ phone, name: customer.name.trim() })
  writeJson(KEYS.customers, list)
}

export function getAppointments(): Appointment[] {
  return readJson<Appointment[]>(KEYS.appointments, [])
}

export function getAppointmentsForBusiness(businessId: string): Appointment[] {
  return getAppointments().filter((a) => a.businessId === businessId)
}

export function getAppointmentsForCustomer(phone: string): Appointment[] {
  const normalized = normalizePhone(phone)
  return getAppointments().filter((a) => a.customerPhone === normalized)
}

export function bookAppointment(
  input: Omit<Appointment, 'id' | 'createdAt'>,
): Appointment {
  const appointment: Appointment = {
    ...input,
    id: `apt-${crypto.randomUUID()}`,
    createdAt: new Date().toISOString(),
  }
  const list = getAppointments()
  list.push(appointment)
  writeJson(KEYS.appointments, list)
  return appointment
}

export function cancelAppointment(id: string) {
  writeJson(
    KEYS.appointments,
    getAppointments().filter((a) => a.id !== id),
  )
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '')
}

export function formatPhone(phone: string): string {
  const digits = normalizePhone(phone)
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
  }
  return phone
}

export function authenticateBusiness(phone: string, password: string): Business | null {
  const normalized = normalizePhone(phone)
  if (
    normalized === DEMO_BUSINESS.phone &&
    password === DEMO_BUSINESS.password
  ) {
    return DEMO_BUSINESS
  }
  return null
}
