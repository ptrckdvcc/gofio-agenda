/** Max stored price: €10_000.00 */
export const MAX_PRICE_CENTS = 1_000_000

export function formatPriceCents(
  cents: number,
  locale: 'es' | 'en',
): string {
  return new Intl.NumberFormat(locale === 'es' ? 'es-ES' : 'en-IE', {
    style: 'currency',
    currency: 'EUR',
  }).format(cents / 100)
}

/** Convert a form draft (empty / "25" / "25,50" / "25.5") to euro cents. */
export function parsePriceInput(raw: string): {
  ok: true
  cents: number | null
} | { ok: false } {
  const trimmed = raw.trim()
  if (!trimmed) return { ok: true, cents: null }
  const normalized = trimmed.replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return { ok: false }
  const euros = Number(normalized)
  if (!Number.isFinite(euros) || euros < 0) return { ok: false }
  const cents = Math.round(euros * 100)
  if (cents > MAX_PRICE_CENTS) return { ok: false }
  return { ok: true, cents }
}

/** Draft value for price inputs — empty when unset. */
export function priceCentsToInput(cents: number | null | undefined): string {
  if (cents == null) return ''
  const euros = cents / 100
  return Number.isInteger(euros) ? String(euros) : euros.toFixed(2)
}
