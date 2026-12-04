import {
  DEFAULT_CALLING_PREFIX,
  formatPhoneForPrefix,
  getCallingPrefixMeta,
  isValidPhoneForPrefix,
  normalizePhoneForPrefix,
  phonePlaceholder,
} from './phone'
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
  callingPrefix: 'lama.callingPrefix',
  seeded: 'lama.seeded',
  ownerSeed: 'lama.ownerSeed',
} as const

/** Public demo owner WhatsApp / login phone (E.164 digits, no +). */
export const DEMO_OWNER_PHONE = '34624995407'

/** Owner numbers are Spanish; login validation always uses +34. */
export const DEMO_OWNER_PREFIX = '34'

const OWNER_SEED_VERSION = 'owner-v1'
const DEMO_OWNER_PASSWORD = 'lama-demo'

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

function ensureOwnerAccountSeed() {
  if (localStorage.getItem(KEYS.ownerSeed) === OWNER_SEED_VERSION) {
    if (getBusinessAccount()) return
  }
  writeJson(KEYS.businessAccount, {
    phone: DEMO_OWNER_PHONE,
    password: DEMO_OWNER_PASSWORD,
  } satisfies BusinessAccount)
  localStorage.setItem(KEYS.ownerSeed, OWNER_SEED_VERSION)
}

export function ensureSeed() {
  if (!localStorage.getItem(KEYS.seeded)) {
    writeJson(KEYS.customers, [] as Customer[])
    writeJson(KEYS.appointments, [] as Appointment[])
    if (!localStorage.getItem(KEYS.callingPrefix)) {
      localStorage.setItem(KEYS.callingPrefix, DEFAULT_CALLING_PREFIX)
    }
    localStorage.setItem(KEYS.seeded, '1')
  }
  ensureOwnerAccountSeed()
}

/** wa.me deep link to the demo owner phone with a prefilled reset message. */
export function getPasswordResetWhatsAppUrl(message: string): string {
  return `https://wa.me/${DEMO_OWNER_PHONE}?text=${encodeURIComponent(message)}`
}

export function getCallingPrefix(): string {
  try {
    const raw = localStorage.getItem(KEYS.callingPrefix)
    if (raw && getCallingPrefixMeta(raw).code === raw) return raw
  } catch {
    /* ignore */
  }
  return DEFAULT_CALLING_PREFIX
}

export function setCallingPrefix(code: string) {
  const meta = getCallingPrefixMeta(code)
  localStorage.setItem(KEYS.callingPrefix, meta.code)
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

/** Digits only; adds the business calling prefix when the national number is entered alone. */
export function normalizePhone(phone: string): string {
  return normalizePhoneForPrefix(phone, getCallingPrefix())
}

export function isValidPhone(phone: string): boolean {
  return isValidPhoneForPrefix(phone, getCallingPrefix())
}

export function formatPhone(phone: string): string {
  return formatPhoneForPrefix(phone, getCallingPrefix())
}

export function getPhonePlaceholder(): string {
  return phonePlaceholder(getCallingPrefix())
}

export function getBusinessAccount(): BusinessAccount | null {
  return readJson<BusinessAccount | null>(KEYS.businessAccount, null)
}

/** Owner login only — account is seeded; no create/claim flow. */
export function authenticateBusiness(
  phone: string,
  password: string,
): (Business & { phone: string }) | null {
  ensureOwnerAccountSeed()
  const account = getBusinessAccount()
  if (!account) return null
  const normalized = normalizePhoneForPrefix(phone, DEMO_OWNER_PREFIX)
  if (normalized === account.phone && password.trim() === account.password) {
    return { ...DEMO_BUSINESS, phone: account.phone }
  }
  return null
}

export function isValidOwnerPhone(phone: string): boolean {
  return isValidPhoneForPrefix(phone, DEMO_OWNER_PREFIX)
}

export function getOwnerPhonePlaceholder(): string {
  return phonePlaceholder(DEMO_OWNER_PREFIX)
}
