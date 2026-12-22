import {
  DEFAULT_CALLING_PREFIX,
  formatPhoneDisplay,
  getCallingPrefixMeta,
  isValidPhoneForPrefix,
  normalizePhoneForPrefix,
  phonePlaceholder,
} from './phone'

export { formatPhoneDisplay } from './phone'
import type { Business } from './types'

const KEYS = {
  callingPrefix: 'agenda.callingPrefix',
  session: 'agenda.session',
  availabilityStep: 'agenda.availabilityStepMinutes',
  demoAvailabilityStep: 'agenda.demoAvailabilityStepMinutes',
} as const

export const AVAILABILITY_STEP_OPTIONS = [15, 30, 60] as const
export type AvailabilityStepMinutes = (typeof AVAILABILITY_STEP_OPTIONS)[number]
export const DEFAULT_AVAILABILITY_STEP: AvailabilityStepMinutes = 15
/** Fresh demo sandboxes start the availability editor on 1-hour slots. */
export const DEMO_DEFAULT_AVAILABILITY_STEP: AvailabilityStepMinutes = 60

function availabilityStepKey(demo: boolean) {
  return demo ? KEYS.demoAvailabilityStep : KEYS.availabilityStep
}

function defaultAvailabilityStep(demo: boolean): AvailabilityStepMinutes {
  return demo ? DEMO_DEFAULT_AVAILABILITY_STEP : DEFAULT_AVAILABILITY_STEP
}

export function getAvailabilityStepMinutes(
  demo = false,
): AvailabilityStepMinutes {
  try {
    const raw = Number(localStorage.getItem(availabilityStepKey(demo)))
    if ((AVAILABILITY_STEP_OPTIONS as readonly number[]).includes(raw)) {
      return raw as AvailabilityStepMinutes
    }
  } catch {
    /* ignore */
  }
  return defaultAvailabilityStep(demo)
}

export function setAvailabilityStepMinutes(
  step: AvailabilityStepMinutes,
  demo = false,
) {
  try {
    localStorage.setItem(availabilityStepKey(demo), String(step))
  } catch {
    /* ignore */
  }
}

/** Fallback demo owner phone (seeded in DB). */
export const DEMO_OWNER_PHONE = '34624995407'
export const DEMO_OWNER_PREFIX = '34'

/** Sample studio profile fallback before public business loads. */
export const DEMO_BUSINESS: Business = {
  id: 'biz-studio-teal',
  name: 'Studio Teal',
  address: 'Calle Joaquin Costa 16, 35077',
  category: 'physio',
  services: ['initial', 'followup', 'massage'],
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

export function normalizePhone(phone: string): string {
  return normalizePhoneForPrefix(phone, getCallingPrefix())
}

export function isValidPhone(phone: string): boolean {
  return isValidPhoneForPrefix(phone, getCallingPrefix())
}

/** Display phone using the saved business calling prefix rules. */
export function formatPhone(phone: string): string {
  return formatPhoneDisplay(phone, getCallingPrefix())
}

export function getPhonePlaceholder(): string {
  return phonePlaceholder(getCallingPrefix())
}

/** Owner phone for settings / login fields — same display rules as customers. */
export function formatOwnerPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith(DEMO_OWNER_PREFIX)) {
    return formatPhoneDisplay(digits, DEMO_OWNER_PREFIX)
  }
  return formatPhoneDisplay(digits, getCallingPrefix())
}

export function isValidOwnerPhone(phone: string): boolean {
  return (
    isValidPhoneForPrefix(phone, getCallingPrefix()) ||
    isValidPhoneForPrefix(phone, DEMO_OWNER_PREFIX)
  )
}

/** Digits for owner login API — accepts +34… / 34… / bare national. */
export function normalizeOwnerPhone(phone: string): string {
  if (isValidPhoneForPrefix(phone, DEMO_OWNER_PREFIX)) {
    return normalizePhoneForPrefix(phone, DEMO_OWNER_PREFIX)
  }
  return normalizePhoneForPrefix(phone, getCallingPrefix())
}

/** Drop pre-Postgres / pre-rebrand localStorage keys. */
export function clearLegacyClientData() {
  const legacy = [
    'lama.locale',
    'lama.token',
    'lama.callingPrefix',
    'lama.session',
    'lama.owner',
    'lama.business',
    'lama.businesses',
    'lama.customers',
    'lama.appointments',
    'lama.bookings',
    'lama.whatsapp',
    'lama.whatsApp',
    'lama.auth',
    'lama.password',
    'lama.passwordHash',
    'gofio.locale',
    'gofio.token',
    'gofio.callingPrefix',
    'gofio.session',
    'gofio.owner',
    'gofio.business',
    'gofio.businesses',
    'gofio.customers',
    'gofio.appointments',
    'gofio.bookings',
    'gofio.whatsapp',
    'gofio.whatsApp',
    'gofio.auth',
    'gofio.password',
    'gofio.passwordHash',
    'agenda.owner',
    'agenda.business',
    'agenda.businesses',
    'agenda.customers',
    'agenda.appointments',
    'agenda.bookings',
    'agenda.whatsapp',
    'agenda.whatsApp',
    'agenda.auth',
    'agenda.password',
    'agenda.passwordHash',
  ]
  try {
    for (const key of legacy) localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

export function getOwnerPhonePlaceholder(): string {
  return phonePlaceholder(DEMO_OWNER_PREFIX)
}

export function getPasswordResetWhatsAppUrl(
  message: string,
  ownerPhone = DEMO_OWNER_PHONE,
): string {
  const digits = ownerPhone.replace(/\D/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

/** WhatsApp chat deep link with the client phone prefilled. */
export function getCustomerWhatsAppUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return `https://wa.me/${digits}`
}

export function getSession() {
  try {
    const raw = localStorage.getItem(KEYS.session)
    if (!raw) return null
    return JSON.parse(raw) as import('./types').Session
  } catch {
    return null
  }
}

export function setSession(session: import('./types').Session | null) {
  if (!session) {
    localStorage.removeItem(KEYS.session)
    return
  }
  localStorage.setItem(KEYS.session, JSON.stringify(session))
}
