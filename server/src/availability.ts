/**
 * Rolling availability template (week phase 1|2 × weekday 0–6).
 * Cadence "biweekly" uses the phase; "weekly" uses the same hours every week.
 * Used for business-level hours (no specialists) or per-specialist hours.
 */

import {
  DEFAULT_DAY_HOURS,
  DEFAULT_OPENING_HOURS,
  normalizeOpeningHours,
  type DayHours,
  type OpeningHours,
  type TimeWindow,
  timeToMinutes,
} from './openingHours.js'

export type WeekPhase = 1 | 2

export type AvailabilityCadence = 'weekly' | 'biweekly'

export const DEFAULT_AVAILABILITY_CADENCE: AvailabilityCadence = 'biweekly'

export type AvailabilityTemplate = {
  1: Record<string, DayHours>
  2: Record<string, DayHours>
}

export function normalizeAvailabilityCadence(
  raw: unknown,
): AvailabilityCadence {
  return raw === 'weekly' ? 'weekly' : DEFAULT_AVAILABILITY_CADENCE
}

/** Read cadence from availability JSON (`cadence` key); default biweekly. */
export function cadenceFromAvailabilityRaw(raw: unknown): AvailabilityCadence {
  if (!raw || typeof raw !== 'object') return DEFAULT_AVAILABILITY_CADENCE
  return normalizeAvailabilityCadence(
    (raw as { cadence?: unknown }).cadence,
  )
}

/**
 * Persist template + cadence (+ cancel/waiting-list settings) in one JSON blob.
 * `normalizeAvailabilityTemplate` ignores extra keys (cadence, allowCancelWithin24h, showWaitingList, waitingList).
 * Pass `previousRaw` so settings survive availability/cadence writes.
 */
export function packAvailability(
  template: AvailabilityTemplate,
  cadence: AvailabilityCadence = DEFAULT_AVAILABILITY_CADENCE,
  previousRaw?: unknown,
): AvailabilityTemplate & {
  cadence: AvailabilityCadence
  allowCancelWithin24h: boolean
  showWaitingList: boolean
  waitingList: { customerId: string; joinedAt: string }[]
} {
  // Lazy import avoided — callers pass previousRaw; extras read inline to keep this module free of cycles.
  const raw =
    previousRaw && typeof previousRaw === 'object'
      ? (previousRaw as {
          allowCancelWithin24h?: unknown
          showWaitingList?: unknown
          waitingList?: unknown
        })
      : null
  const allowCancelWithin24h = raw?.allowCancelWithin24h === true
  const showWaitingList = raw?.showWaitingList === true
  const waitingList: { customerId: string; joinedAt: string }[] = []
  const seen = new Set<string>()
  if (showWaitingList && Array.isArray(raw?.waitingList)) {
    for (const item of raw.waitingList) {
      if (!item || typeof item !== 'object') continue
      const customerId = (item as { customerId?: unknown }).customerId
      const joinedAt = (item as { joinedAt?: unknown }).joinedAt
      if (typeof customerId !== 'string' || !customerId) continue
      if (seen.has(customerId)) continue
      seen.add(customerId)
      waitingList.push({
        customerId,
        joinedAt:
          typeof joinedAt === 'string' && Number.isFinite(Date.parse(joinedAt))
            ? joinedAt
            : new Date().toISOString(),
      })
    }
  }
  waitingList.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))
  return {
    ...normalizeAvailabilityTemplate(template),
    cadence: normalizeAvailabilityCadence(cadence),
    allowCancelWithin24h,
    showWaitingList,
    waitingList,
  }
}

/** When switching to weekly, mirror phase 1 onto phase 2 so both weeks match. */
export function syncTemplateToWeekly(
  template: AvailabilityTemplate,
): AvailabilityTemplate {
  const next = structuredClone(normalizeAvailabilityTemplate(template))
  next[2] = structuredClone(next[1])
  return next
}

const TIME_RE = /^\d{2}:\d{2}$/

function minutesToTime(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function isValidTime(value: unknown): value is string {
  if (typeof value !== 'string' || !TIME_RE.test(value)) return false
  const [h, m] = value.split(':').map(Number)
  // Allow 24:00 as an exclusive end-of-day bound.
  if (h === 24 && m === 0) return true
  return h >= 0 && h <= 23 && m >= 0 && m <= 59
}

function normalizeWindow(raw: unknown): TimeWindow | null {
  if (!raw || typeof raw !== 'object') return null
  const start = (raw as { start?: unknown }).start
  const end = (raw as { end?: unknown }).end
  if (!isValidTime(start) || !isValidTime(end)) return null
  if (timeToMinutes(start) >= timeToMinutes(end)) return null
  return { start, end }
}

export function normalizeDayHours(raw: unknown): DayHours {
  if (!raw || typeof raw !== 'object') {
    return {
      closed: false,
      windows: DEFAULT_DAY_HOURS.windows.map((w) => ({ ...w })),
    }
  }
  const closed = Boolean((raw as { closed?: unknown }).closed)
  if (closed) return { closed: true, windows: [] }
  const windowsRaw = (raw as { windows?: unknown }).windows
  if (!Array.isArray(windowsRaw)) {
    return {
      closed: false,
      windows: DEFAULT_DAY_HOURS.windows.map((w) => ({ ...w })),
    }
  }
  const windows = windowsRaw
    .map(normalizeWindow)
    .filter((w): w is TimeWindow => Boolean(w))
    .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))

  const cleaned: TimeWindow[] = []
  for (const window of windows) {
    const prev = cleaned[cleaned.length - 1]
    if (prev && timeToMinutes(window.start) < timeToMinutes(prev.end)) continue
    cleaned.push(window)
  }
  if (cleaned.length === 0) return { closed: true, windows: [] }
  return { closed: false, windows: cleaned }
}

function emptyWeek(): Record<string, DayHours> {
  const days: Record<string, DayHours> = {}
  for (let d = 0; d <= 6; d += 1) {
    days[String(d)] = {
      closed: false,
      windows: DEFAULT_DAY_HOURS.windows.map((w) => ({ ...w })),
    }
  }
  return days
}

export function emptyAvailabilityTemplate(): AvailabilityTemplate {
  return { 1: emptyWeek(), 2: emptyWeek() }
}

function dayHoursForWeekday(
  hours: OpeningHours,
  weekday: number,
): DayHours {
  const normalized = normalizeOpeningHours(hours)
  if (normalized.mode === 'week') {
    return normalized.week.closed
      ? { closed: true, windows: [] }
      : {
          closed: false,
          windows: normalized.week.windows.map((w) => ({ ...w })),
        }
  }
  const day = normalized.days[String(weekday)] ?? normalized.week
  return day.closed
    ? { closed: true, windows: [] }
    : {
        closed: false,
        windows: day.windows.map((w) => ({ ...w })),
      }
}

/** Seed both week phases from legacy openingHours JSON. */
export function templateFromOpeningHours(
  raw: unknown,
): AvailabilityTemplate {
  const hours = normalizeOpeningHours(raw ?? DEFAULT_OPENING_HOURS)
  const template = emptyAvailabilityTemplate()
  for (const phase of [1, 2] as WeekPhase[]) {
    for (let weekday = 0; weekday <= 6; weekday += 1) {
      template[phase][String(weekday)] = dayHoursForWeekday(hours, weekday)
    }
  }
  return template
}

export function normalizeAvailabilityTemplate(
  raw: unknown,
  fallbackOpeningHours?: unknown,
): AvailabilityTemplate {
  if (!raw || typeof raw !== 'object') {
    return templateFromOpeningHours(fallbackOpeningHours)
  }
  const asRecord = raw as Record<string, unknown>
  const phase1Raw = asRecord['1'] ?? asRecord[1 as unknown as string]
  const phase2Raw = asRecord['2'] ?? asRecord[2 as unknown as string]
  if (!phase1Raw && !phase2Raw) {
    return templateFromOpeningHours(fallbackOpeningHours)
  }
  const template = emptyAvailabilityTemplate()
  for (const phase of [1, 2] as WeekPhase[]) {
    const source = phase === 1 ? phase1Raw : phase2Raw
    if (!source || typeof source !== 'object') continue
    for (let weekday = 0; weekday <= 6; weekday += 1) {
      const key = String(weekday)
      const dayRaw = (source as Record<string, unknown>)[key]
      if (dayRaw !== undefined) {
        template[phase][key] = normalizeDayHours(dayRaw)
      }
    }
  }
  return template
}

/** ISO week number → alternating phase (odd=1, even=2). */
export function weekPhaseForDate(date: Date | string): WeekPhase {
  const day =
    typeof date === 'string' ? new Date(`${date}T12:00:00`) : new Date(date)
  if (Number.isNaN(day.getTime())) return 1
  // Copy so we don't mutate callers.
  const d = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()))
  // Thursday in current week decides the year (ISO).
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  )
  return weekNo % 2 === 1 ? 1 : 2
}

export function dayHoursForDate(
  template: AvailabilityTemplate,
  date: Date | string,
  cadence: AvailabilityCadence = DEFAULT_AVAILABILITY_CADENCE,
): DayHours {
  const day =
    typeof date === 'string' ? new Date(`${date}T12:00:00`) : new Date(date)
  if (Number.isNaN(day.getTime())) return { closed: true, windows: [] }
  const phase =
    normalizeAvailabilityCadence(cadence) === 'weekly'
      ? 1
      : weekPhaseForDate(day)
  const weekday = String(day.getDay())
  return template[phase][weekday] ?? { closed: true, windows: [] }
}

export function windowsForAvailabilityDate(
  template: AvailabilityTemplate,
  date: Date | string,
  cadence: AvailabilityCadence = DEFAULT_AVAILABILITY_CADENCE,
): TimeWindow[] {
  const hours = dayHoursForDate(template, date, cadence)
  return hours.closed ? [] : hours.windows
}

/** Merge adjacent/overlapping 15-min free slots into windows. */
export function windowsFromFreeSlots(freeStarts: string[]): TimeWindow[] {
  const minutes = freeStarts
    .filter(isValidTime)
    .map(timeToMinutes)
    .filter((m) => m % 15 === 0)
    .sort((a, b) => a - b)
  if (minutes.length === 0) return []

  const unique = [...new Set(minutes)]
  const windows: TimeWindow[] = []
  let start = unique[0]
  let prev = unique[0]
  for (let i = 1; i < unique.length; i += 1) {
    const m = unique[i]
    if (m === prev + 15) {
      prev = m
      continue
    }
    windows.push({
      start: minutesToTime(start),
      end: minutesToTime(prev + 15),
    })
    start = m
    prev = m
  }
  windows.push({
    start: minutesToTime(start),
    end: minutesToTime(prev + 15),
  })
  return windows
}

/** Expand day windows into 15-minute start times that are free. */
export function freeSlotsFromDayHours(day: DayHours): string[] {
  if (day.closed) return []
  const slots: string[] = []
  for (const window of day.windows) {
    const start = timeToMinutes(window.start)
    const end = timeToMinutes(window.end)
    for (let m = start; m < end; m += 15) {
      slots.push(minutesToTime(m))
    }
  }
  return slots
}

export function setDayInTemplate(
  template: AvailabilityTemplate,
  weekPhase: WeekPhase,
  weekday: number,
  day: DayHours,
): AvailabilityTemplate {
  const next = structuredClone(template)
  next[weekPhase][String(weekday)] = normalizeDayHours(day)
  return next
}

/** Write day hours for a calendar date, honoring weekly vs biweekly cadence. */
export function setDayForDate(
  template: AvailabilityTemplate,
  date: Date | string,
  day: DayHours,
  cadence: AvailabilityCadence = DEFAULT_AVAILABILITY_CADENCE,
): AvailabilityTemplate {
  const resolved = normalizeAvailabilityCadence(cadence)
  const when =
    typeof date === 'string' ? new Date(`${date}T12:00:00`) : new Date(date)
  if (Number.isNaN(when.getTime())) return structuredClone(template)
  const weekday = when.getDay()
  const hours = normalizeDayHours(day)
  if (resolved === 'weekly') {
    let next = setDayInTemplate(template, 1, weekday, hours)
    next = setDayInTemplate(next, 2, weekday, hours)
    return next
  }
  return setDayInTemplate(template, weekPhaseForDate(when), weekday, hours)
}

/** Approximate week-mode OpeningHours from week-phase 1 (migration/compat). */
export function openingHoursFromTemplate(
  template: AvailabilityTemplate,
): OpeningHours {
  const days: Record<string, DayHours> = {}
  let allSame = true
  const first = template[1]['0']
  for (let d = 0; d <= 6; d += 1) {
    const key = String(d)
    days[key] = structuredClone(template[1][key])
    if (
      days[key].closed !== first.closed ||
      JSON.stringify(days[key].windows) !== JSON.stringify(first.windows)
    ) {
      allSame = false
    }
  }
  if (allSame) {
    return {
      mode: 'week',
      week: structuredClone(first),
      days: {},
    }
  }
  return {
    mode: 'daily',
    week: structuredClone(first),
    days,
  }
}
