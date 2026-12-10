export type CallingPrefix = {
  code: string
  /** i18n message key for the country label */
  nameKey:
    | 'countryES'
    | 'countryPT'
    | 'countryFR'
    | 'countryIT'
    | 'countryDE'
    | 'countryGB'
    | 'countryIE'
    | 'countryNL'
    | 'countryBE'
    | 'countryUS'
    | 'countryMX'
    | 'countryAR'
  nationalLength: number
  /** Pattern for the national number only (no country code). */
  nationalPattern: RegExp
  /** Example national digits for placeholders. */
  exampleNational: string
}

/** Default business calling prefix: Spain. */
export const DEFAULT_CALLING_PREFIX = '34'

export const CALLING_PREFIXES: CallingPrefix[] = [
  {
    code: '34',
    nameKey: 'countryES',
    nationalLength: 9,
    nationalPattern: /^[6-9]\d{8}$/,
    exampleNational: '612345678',
  },
  {
    code: '351',
    nameKey: 'countryPT',
    nationalLength: 9,
    nationalPattern: /^\d{9}$/,
    exampleNational: '912345678',
  },
  {
    code: '33',
    nameKey: 'countryFR',
    nationalLength: 9,
    nationalPattern: /^\d{9}$/,
    exampleNational: '612345678',
  },
  {
    code: '39',
    nameKey: 'countryIT',
    nationalLength: 10,
    nationalPattern: /^\d{9,10}$/,
    exampleNational: '3123456789',
  },
  {
    code: '49',
    nameKey: 'countryDE',
    nationalLength: 11,
    nationalPattern: /^\d{10,11}$/,
    exampleNational: '15123456789',
  },
  {
    code: '44',
    nameKey: 'countryGB',
    nationalLength: 10,
    nationalPattern: /^\d{10}$/,
    exampleNational: '7400123456',
  },
  {
    code: '353',
    nameKey: 'countryIE',
    nationalLength: 9,
    nationalPattern: /^\d{9}$/,
    exampleNational: '850123456',
  },
  {
    code: '31',
    nameKey: 'countryNL',
    nationalLength: 9,
    nationalPattern: /^\d{9}$/,
    exampleNational: '612345678',
  },
  {
    code: '32',
    nameKey: 'countryBE',
    nationalLength: 9,
    nationalPattern: /^\d{8,9}$/,
    exampleNational: '470123456',
  },
  {
    code: '1',
    nameKey: 'countryUS',
    nationalLength: 10,
    nationalPattern: /^\d{10}$/,
    exampleNational: '2025550123',
  },
  {
    code: '52',
    nameKey: 'countryMX',
    nationalLength: 10,
    nationalPattern: /^\d{10}$/,
    exampleNational: '5512345678',
  },
  {
    code: '54',
    nameKey: 'countryAR',
    nationalLength: 10,
    nationalPattern: /^\d{10}$/,
    exampleNational: '9112345678',
  },
]

export function getCallingPrefixMeta(code: string): CallingPrefix {
  return (
    CALLING_PREFIXES.find((item) => item.code === code) ??
    CALLING_PREFIXES.find((item) => item.code === DEFAULT_CALLING_PREFIX)!
  )
}

function toDigits(phone: string): string {
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  return digits
}

/**
 * Normalize to country code + national digits.
 * Accepts numbers with or without the calling prefix.
 */
export function normalizePhoneForPrefix(
  phone: string,
  countryCode: string,
): string {
  const meta = getCallingPrefixMeta(countryCode)
  const digits = toDigits(phone)

  if (digits.startsWith(meta.code)) {
    const national = digits.slice(meta.code.length)
    if (meta.nationalPattern.test(national)) {
      return `${meta.code}${national}`
    }
  }

  if (meta.nationalPattern.test(digits)) {
    return `${meta.code}${digits}`
  }

  return digits
}

export function isValidPhoneForPrefix(
  phone: string,
  countryCode: string,
): boolean {
  const meta = getCallingPrefixMeta(countryCode)
  const normalized = normalizePhoneForPrefix(phone, countryCode)
  if (!normalized.startsWith(meta.code)) return false
  const national = normalized.slice(meta.code.length)
  return meta.nationalPattern.test(national)
}

function groupNationalDigits(national: string): string {
  const groups: string[] = []
  for (let i = 0; i < national.length; i += 3) {
    groups.push(national.slice(i, i + 3))
  }
  return groups.join(' ')
}

/** Longest matching known country code + national digits, if valid. */
function matchKnownPhone(
  digits: string,
): { code: string; national: string } | null {
  const codes = CALLING_PREFIXES.map((item) => item.code).sort(
    (a, b) => b.length - a.length,
  )
  for (const code of codes) {
    if (!digits.startsWith(code)) continue
    const national = digits.slice(code.length)
    const meta = getCallingPrefixMeta(code)
    if (meta.nationalPattern.test(national)) {
      return { code, national }
    }
  }
  return null
}

/**
 * Display as +34 612 345 678 (grouped) when possible.
 * Prefer {@link formatPhoneDisplay} for UI lists (omits matching business prefix).
 */
export function formatPhoneForPrefix(
  phone: string,
  countryCode: string,
): string {
  const meta = getCallingPrefixMeta(countryCode)
  const normalized = normalizePhoneForPrefix(phone, countryCode)
  if (!normalized.startsWith(meta.code)) return phone
  const national = normalized.slice(meta.code.length)
  if (!meta.nationalPattern.test(national)) return `+${meta.code} ${national}`
  return `+${meta.code} ${groupNationalDigits(national)}`
}

/**
 * UI phone display (Patrick 2026-12-10):
 * - Country prefix always shown with `+` (never bare `34`).
 * - If the number’s country matches `defaultCountryCode` (business Settings
 *   prefix), omit the prefix and show the national number only.
 * WhatsApp / wa.me links should keep full E.164 digits separately.
 */
export function formatPhoneDisplay(
  phone: string,
  defaultCountryCode: string = DEFAULT_CALLING_PREFIX,
): string {
  const raw = (phone || '').trim()
  const digits = toDigits(raw)
  if (!digits) return raw

  const defaultMeta = getCallingPrefixMeta(defaultCountryCode)

  // Bare national for the business default country.
  if (defaultMeta.nationalPattern.test(digits)) {
    return groupNationalDigits(digits)
  }

  const matched = matchKnownPhone(digits)
  if (matched) {
    if (matched.code === defaultMeta.code) {
      return groupNationalDigits(matched.national)
    }
    return `+${matched.code} ${groupNationalDigits(matched.national)}`
  }

  // Unknown shape: still never show a bare country-looking digit string without +.
  return raw.startsWith('+') ? raw : `+${digits}`
}

export function phonePlaceholder(countryCode: string): string {
  const meta = getCallingPrefixMeta(countryCode)
  const national = meta.exampleNational
  const groups: string[] = []
  for (let i = 0; i < national.length; i += 3) {
    groups.push(national.slice(i, i + 3))
  }
  return `+${meta.code} ${groups.join(' ')}`
}
