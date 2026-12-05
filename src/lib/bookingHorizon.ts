/** Customer booking window: today through +2 calendar months (inclusive). */

export const BOOKING_HORIZON_MONTHS = 2

export function startOfDay(date: Date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** Last bookable calendar day (inclusive), measured from `from`. */
export function bookingHorizonEnd(from: Date = new Date()): Date {
  const start = startOfDay(from)
  return new Date(
    start.getFullYear(),
    start.getMonth() + BOOKING_HORIZON_MONTHS,
    start.getDate(),
  )
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = parseDateKey(value)
  return toDateKey(parsed) === value
}

export function bookingHorizonEndKey(from: Date = new Date()): string {
  return toDateKey(bookingHorizonEnd(from))
}

export function isBeyondBookingHorizon(
  date: Date,
  from: Date = new Date(),
): boolean {
  return startOfDay(date) > bookingHorizonEnd(from)
}

/** Past days and days after the 2-month horizon are not bookable. */
export function isBookableDay(date: Date, from: Date = new Date()): boolean {
  const day = startOfDay(date)
  const today = startOfDay(from)
  if (day < today) return false
  if (day > bookingHorizonEnd(from)) return false
  return true
}

export function normalizeClosedDates(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const unique = new Set<string>()
  for (const item of raw) {
    if (typeof item !== 'string') continue
    if (!isDateKey(item)) continue
    unique.add(item)
  }
  return [...unique].sort()
}

export function isClosedDate(
  dateOrKey: Date | string,
  closedDates: Iterable<string>,
): boolean {
  const key = typeof dateOrKey === 'string' ? dateOrKey : toDateKey(dateOrKey)
  if (closedDates instanceof Set) return closedDates.has(key)
  for (const item of closedDates) {
    if (item === key) return true
  }
  return false
}
