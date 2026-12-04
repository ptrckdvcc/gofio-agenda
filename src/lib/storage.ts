import type {
  Appointment,
  Business,
  BusinessAccount,
  Customer,
  Session,
} from './types'

const KEYS = {
  session: 'lama.session',
  customers: 'lama.customers',
  appointments: 'lama.appointments',
  businessAccount: 'lama.businessAccount',
  seeded: 'lama.seeded',
} as const

/** Sample studio profile — service ids are translated in the UI. */
export const DEMO_BUSINESS: Business = {
  id: 'biz-studio-teal',
  name: 'Studio Teal',
  category: 'physio',
  services: ['initial', 'followup', 'massage'],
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

export function updateCustomerName(phone: string, name: string) {
  const normalized = normalizePhone(phone)
  const trimmed = name.trim()
  upsertCustomer({ phone: normalized, name: trimmed })
  writeJson(
    KEYS.appointments,
    getAppointments().map((apt) =>
      apt.customerPhone === normalized
        ? { ...apt, customerName: trimmed }
        : apt,
    ),
  )
}

/** Remove the customer and every appointment booked under that phone. */
export function deleteCustomerAccount(phone: string) {
  const normalized = normalizePhone(phone)
  writeJson(
    KEYS.customers,
    getCustomers().filter((c) => c.phone !== normalized),
  )
  writeJson(
    KEYS.appointments,
    getAppointments().filter((a) => a.customerPhone !== normalized),
  )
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

/** Digits only; Spanish national 9-digit mobiles become +34 (stored as 34…). */
export function normalizePhone(phone: string): string {
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 9 && /^[67]\d{8}$/.test(digits)) {
    return `34${digits}`
  }
  return digits
}

/** Spanish mobile: +34 + 9 digits starting with 6 or 7. */
export function isValidSpanishPhone(phone: string): boolean {
  return /^34[67]\d{8}$/.test(normalizePhone(phone))
}

/** Display as +34 612 345 678 */
export function formatPhone(phone: string): string {
  const digits = normalizePhone(phone)
  if (/^34[67]\d{8}$/.test(digits)) {
    const national = digits.slice(2)
    return `+34 ${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6)}`
  }
  return phone
}

export function getBusinessAccount(): BusinessAccount | null {
  return readJson<BusinessAccount | null>(KEYS.businessAccount, null)
}

export function hasBusinessAccount(): boolean {
  return getBusinessAccount() !== null
}

/** First visit: store owner credentials in this browser only. */
export function claimBusiness(
  phone: string,
  password: string,
): (Business & { phone: string }) | null {
  if (hasBusinessAccount()) return null
  const normalized = normalizePhone(phone)
  if (!isValidSpanishPhone(normalized) || password.trim().length < 4) return null
  writeJson(KEYS.businessAccount, {
    phone: normalized,
    password: password.trim(),
  } satisfies BusinessAccount)
  return { ...DEMO_BUSINESS, phone: normalized }
}

/** Later visits: check credentials against localStorage only. */
export function authenticateBusiness(
  phone: string,
  password: string,
): (Business & { phone: string }) | null {
  const account = getBusinessAccount()
  if (!account) return null
  const normalized = normalizePhone(phone)
  if (normalized === account.phone && password.trim() === account.password) {
    return { ...DEMO_BUSINESS, phone: account.phone }
  }
  return null
}
