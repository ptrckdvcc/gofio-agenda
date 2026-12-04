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

/** Display as +34 612 345 678 (grouped) when possible. */
export function formatPhoneForPrefix(
  phone: string,
  countryCode: string,
): string {
  const meta = getCallingPrefixMeta(countryCode)
  const normalized = normalizePhoneForPrefix(phone, countryCode)
  if (!normalized.startsWith(meta.code)) return phone
  const national = normalized.slice(meta.code.length)
  if (!meta.nationalPattern.test(national)) return `+${meta.code} ${national}`

  const groups: string[] = []
  for (let i = 0; i < national.length; i += 3) {
    groups.push(national.slice(i, i + 3))
  }
  return `+${meta.code} ${groups.join(' ')}`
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
