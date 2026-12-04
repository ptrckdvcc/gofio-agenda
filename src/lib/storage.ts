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
  WhatsAppCloudSettings,
} from './types'

const KEYS = {
  session: 'lama.session',
  customers: 'lama.customers',
  appointments: 'lama.appointments',
  businessAccount: 'lama.businessAccount',
  callingPrefix: 'lama.callingPrefix',
  whatsappCloud: 'lama.whatsappCloud',
  seeded: 'lama.seeded',
  ownerSeed: 'lama.ownerSeed',
} as const

/** Public demo owner WhatsApp / login phone (E.164 digits, no +). */
export const DEMO_OWNER_PHONE = '34624995407'

/** Owner numbers are Spanish; login validation always uses +34. */
export const DEMO_OWNER_PREFIX = '34'

const OWNER_SEED_VERSION = 'owner-v2'

/**
 * SHA-256 of the demo owner passphrase (hex). The passphrase itself is not
 * stored in source — compare typed input via hashPassword().
 */
const DEMO_OWNER_PASSWORD_HASH =
  'acb62387e7c9dd34ac0bf232efb9040722932890dcf453e56229a17c8792bf0d'

/** Sample studio profile — service ids are translated in the UI. */
export const DEMO_BUSINESS: Business = {
  id: 'biz-studio-teal',
  name: 'Studio Teal',
  category: 'physio',
  services: ['initial', 'followup', 'massage'],
}

async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(password.trim())
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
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
  const existing = getBusinessAccount()
  if (
    localStorage.getItem(KEYS.ownerSeed) === OWNER_SEED_VERSION &&
    existing?.passwordHash &&
    existing.phone
  ) {
    return
  }
  writeJson(KEYS.businessAccount, {
    phone: existing?.phone || DEMO_OWNER_PHONE,
    passwordHash: existing?.passwordHash || DEMO_OWNER_PASSWORD_HASH,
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

/** Current business-owner phone (E.164 digits), editable in Settings. */
export function getOwnerPhone(): string {
  ensureOwnerAccountSeed()
  return getBusinessAccount()?.phone || DEMO_OWNER_PHONE
}

export function formatOwnerPhone(phone = getOwnerPhone()): string {
  const digits = phone.replace(/\D/g, '')
  // Prefer Spain formatting when the stored number is Spanish; else calling prefix.
  if (digits.startsWith(DEMO_OWNER_PREFIX)) {
    return formatPhoneForPrefix(digits, DEMO_OWNER_PREFIX)
  }
  return formatPhoneForPrefix(digits, getCallingPrefix())
}

/** Persist a new owner phone (used for login match + WhatsApp reset). */
export function setOwnerPhone(phone: string): boolean {
  ensureOwnerAccountSeed()
  const account = getBusinessAccount()
  if (!account?.passwordHash) return false

  const prefix = getCallingPrefix()
  const normalized = isValidPhoneForPrefix(phone, prefix)
    ? normalizePhoneForPrefix(phone, prefix)
    : isValidPhoneForPrefix(phone, DEMO_OWNER_PREFIX)
      ? normalizePhoneForPrefix(phone, DEMO_OWNER_PREFIX)
      : null
  if (!normalized) return false

  writeJson(KEYS.businessAccount, {
    ...account,
    phone: normalized,
  } satisfies BusinessAccount)
  return true
}

/** wa.me deep link to the current owner phone with a prefilled reset message. */
export function getPasswordResetWhatsAppUrl(message: string): string {
  return `https://wa.me/${getOwnerPhone()}?text=${encodeURIComponent(message)}`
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

export function getWhatsAppCloudSettings(): WhatsAppCloudSettings {
  const stored = readJson<Partial<WhatsAppCloudSettings> | null>(
    KEYS.whatsappCloud,
    null,
  )
  return {
    phoneNumberId: stored?.phoneNumberId?.trim() ?? '',
    wabaId: stored?.wabaId?.trim() ?? '',
    accessToken: stored?.accessToken ?? '',
  }
}

export function setWhatsAppCloudSettings(
  next: WhatsAppCloudSettings,
): WhatsAppCloudSettings {
  const cleaned: WhatsAppCloudSettings = {
    phoneNumberId: next.phoneNumberId.trim(),
    wabaId: next.wabaId.trim(),
    accessToken: next.accessToken.trim(),
  }
  writeJson(KEYS.whatsappCloud, cleaned)
  return cleaned
}

export function hasWhatsAppCloudConfig(): boolean {
  const cfg = getWhatsAppCloudSettings()
  return Boolean(cfg.phoneNumberId && cfg.accessToken)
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

function ownerPhonesMatch(input: string, stored: string): boolean {
  const typed = input.replace(/\D/g, '').replace(/^00/, '')
  const target = stored.replace(/\D/g, '')
  if (!typed || !target) return false
  if (typed === target) return true
  const viaPrefix = normalizePhoneForPrefix(input, getCallingPrefix())
  const viaSpain = normalizePhoneForPrefix(input, DEMO_OWNER_PREFIX)
  return viaPrefix === target || viaSpain === target
}

/** Owner login only — account is seeded with a password hash; no create/claim flow. */
export async function authenticateBusiness(
  phone: string,
  password: string,
): Promise<(Business & { phone: string }) | null> {
  ensureOwnerAccountSeed()
  const account = getBusinessAccount()
  if (!account?.passwordHash) return null
  if (!ownerPhonesMatch(phone, account.phone)) return null
  const incoming = await hashPassword(password)
  if (incoming !== account.passwordHash) return null
  return { ...DEMO_BUSINESS, phone: account.phone }
}

export function isValidOwnerPhone(phone: string): boolean {
  return (
    isValidPhoneForPrefix(phone, getCallingPrefix()) ||
    isValidPhoneForPrefix(phone, DEMO_OWNER_PREFIX)
  )
}

export function getOwnerPhonePlaceholder(): string {
  return phonePlaceholder(DEMO_OWNER_PREFIX)
}
