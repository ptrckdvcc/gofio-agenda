import type { Locale } from './i18n'

const WEEKDAYS: Record<Locale, string[]> = {
  es: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
}

const BCP47: Record<Locale, string> = {
  es: 'es-ES',
  en: 'en-US',
}

export function weekdays(locale: Locale): string[] {
  return WEEKDAYS[locale]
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

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export function addMonths(date: Date, count: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + count, 1)
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function isBeforeToday(date: Date): boolean {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const compare = new Date(date)
  compare.setHours(0, 0, 0, 0)
  return compare < today
}

export {
  BOOKING_HORIZON_MONTHS,
  addDays,
  bookingHorizonEnd,
  bookingHorizonEndKey,
  findAdjacentSelectableDay,
  findFirstSelectableDay,
  isBeyondBookingHorizon,
  isBookableDay,
  isClosedDate,
  normalizeClosedDates,
  normalizeClosedWeekdays,
  normalizeOpenDates,
  startOfDay,
  type ClosedDaysPolicy,
} from './bookingHorizon'

export function monthLabel(date: Date, locale: Locale = 'es'): string {
  return date.toLocaleDateString(BCP47[locale], {
    month: 'long',
    year: 'numeric',
  })
}

export function dayLabel(date: Date, locale: Locale = 'es'): string {
  return date.toLocaleDateString(BCP47[locale], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })
}

export function buildMonthGrid(month: Date): (Date | null)[] {
  const first = startOfMonth(month)
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const startPad = first.getDay()
  const cells: (Date | null)[] = []

  for (let i = 0; i < startPad; i += 1) cells.push(null)
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(first.getFullYear(), first.getMonth(), day))
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

export function formatTimeLabel(time: string, locale: Locale = 'es'): string {
  const [h, m] = time.split(':').map(Number)
  if (locale === 'es') {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }
  const period = h >= 12 ? 'PM' : 'AM'
  const hour = ((h + 11) % 12) + 1
  return `${hour}:${String(m).padStart(2, '0')} ${period}`
}
