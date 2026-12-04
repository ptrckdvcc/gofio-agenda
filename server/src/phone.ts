/** Default ES calling prefix — matches frontend DEFAULT_CALLING_PREFIX. */
export const DEFAULT_CALLING_PREFIX = '34'

/** Spain mobile national: 9 digits starting 6–9. */
const ES_NATIONAL = /^[6-9]\d{8}$/

/**
 * Normalize to country + national digits (no +).
 * Accepts +34…, 0034…, 34…, or bare national for the given prefix.
 */
export function normalizePhone(
  phone: string,
  countryCode = DEFAULT_CALLING_PREFIX,
): string {
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)

  if (digits.startsWith(countryCode)) {
    const national = digits.slice(countryCode.length)
    if (countryCode === '34') {
      return ES_NATIONAL.test(national)
        ? `${countryCode}${national}`
        : digits
    }
    return national.length >= 8 ? `${countryCode}${national}` : digits
  }

  if (countryCode === '34' && ES_NATIONAL.test(digits)) {
    return `${countryCode}${digits}`
  }

  // Bare national for other configured prefixes.
  if (countryCode !== '34' && digits.length >= 8 && digits.length <= 12) {
    return `${countryCode}${digits}`
  }

  return digits
}
