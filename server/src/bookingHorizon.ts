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

export function todayKey(from: Date = new Date()): string {
  return toDateKey(startOfDay(from))
}

export function isBeyondBookingHorizon(
  dateKey: string,
  from: Date = new Date(),
): boolean {
  if (!isDateKey(dateKey)) return true
  return dateKey > bookingHorizonEndKey(from)
}

export function isBeforeTodayKey(dateKey: string, from: Date = new Date()): boolean {
  if (!isDateKey(dateKey)) return true
  return dateKey < todayKey(from)
}

/** Past days and days after the 2-month horizon are not bookable. */
export function isBookableDateKey(
  dateKey: string,
  from: Date = new Date(),
): boolean {
  if (!isDateKey(dateKey)) return false
  if (isBeforeTodayKey(dateKey, from)) return false
  if (isBeyondBookingHorizon(dateKey, from)) return false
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

export function normalizeClosedWeekdays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return []
  const unique = new Set<number>()
  for (const item of raw) {
    const n = typeof item === 'number' ? item : Number(item)
    if (!Number.isInteger(n) || n < 0 || n > 6) continue
    unique.add(n)
  }
  return [...unique].sort((a, b) => a - b)
}

export function normalizeOpenDates(raw: unknown): string[] {
  return normalizeClosedDates(raw)
}

export type ClosedDaysPolicy = {
  dates?: Iterable<string>
  weekdays?: Iterable<number>
  openDates?: Iterable<string>
}

function asStringSet(items?: Iterable<string>): Set<string> {
  if (!items) return new Set()
  return items instanceof Set ? items : new Set(items)
}

function asWeekdaySet(items?: Iterable<number>): Set<number> {
  if (!items) return new Set()
  const next = new Set<number>()
  for (const item of items) {
    if (typeof item !== 'number') continue
    if (!Number.isInteger(item) || item < 0 || item > 6) continue
    next.add(item)
  }
  return next
}

/** Explicit closed dates, or always-closed weekdays unless date is in openDates. */
export function isClosedDate(
  dateOrKey: Date | string,
  closed: Iterable<string> | ClosedDaysPolicy,
): boolean {
  const key = typeof dateOrKey === 'string' ? dateOrKey : toDateKey(dateOrKey)
  const isPolicy =
    closed &&
    typeof closed === 'object' &&
    !Array.isArray(closed) &&
    !(closed instanceof Set) &&
    ('dates' in closed || 'weekdays' in closed || 'openDates' in closed)
  const dates = isPolicy
    ? asStringSet((closed as ClosedDaysPolicy).dates)
    : asStringSet(closed as Iterable<string>)
  if (dates.has(key)) return true
  if (!isPolicy) return false
  const weekdays = asWeekdaySet((closed as ClosedDaysPolicy).weekdays)
  if (weekdays.size === 0) return false
  const openDates = asStringSet((closed as ClosedDaysPolicy).openDates)
  if (openDates.has(key)) return false
  const day =
    typeof dateOrKey === 'string'
      ? parseDateKey(dateOrKey).getDay()
      : dateOrKey.getDay()
  return weekdays.has(day)
}
