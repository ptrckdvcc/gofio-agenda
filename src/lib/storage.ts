import {
  DEFAULT_CALLING_PREFIX,
  formatPhoneForPrefix,
  getCallingPrefixMeta,
  isValidPhoneForPrefix,
  normalizePhoneForPrefix,
  phonePlaceholder,
} from './phone'
import type { Business } from './types'

const KEYS = {
  callingPrefix: 'lama.callingPrefix',
  session: 'lama.session',
} as const

/** Fallback demo owner phone (seeded in DB). */
export const DEMO_OWNER_PHONE = '34624995407'
export const DEMO_OWNER_PREFIX = '34'

/** Sample studio profile fallback before public business loads. */
export const DEMO_BUSINESS: Business = {
  id: 'biz-studio-teal',
  name: 'Studio Teal',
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

export function formatPhone(phone: string): string {
  return formatPhoneForPrefix(phone, getCallingPrefix())
}

export function getPhonePlaceholder(): string {
  return phonePlaceholder(getCallingPrefix())
}

export function formatOwnerPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith(DEMO_OWNER_PREFIX)) {
    return formatPhoneForPrefix(digits, DEMO_OWNER_PREFIX)
  }
  return formatPhoneForPrefix(digits, getCallingPrefix())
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

export function getPasswordResetWhatsAppUrl(
  message: string,
  ownerPhone = DEMO_OWNER_PHONE,
): string {
  const digits = ownerPhone.replace(/\D/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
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
