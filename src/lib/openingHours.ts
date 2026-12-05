/** Business calendar open ranges (pauses = gaps between windows). */

export type TimeWindow = { start: string; end: string }

export type DayHours = {
  closed: boolean
  windows: TimeWindow[]
}

export type OpeningHours = {
  /** Same schedule every day, or per weekday (JS getDay 0=Sun … 6=Sat). */
  mode: 'week' | 'daily'
  week: DayHours
  days: Record<string, DayHours>
}

const TIME_RE = /^\d{2}:\d{2}$/

export const DEFAULT_DAY_HOURS: DayHours = {
  closed: false,
  windows: [
    { start: '09:00', end: '12:00' },
    { start: '13:00', end: '18:00' },
  ],
}

export const DEFAULT_OPENING_HOURS: OpeningHours = {
  mode: 'week',
  week: { ...DEFAULT_DAY_HOURS, windows: [...DEFAULT_DAY_HOURS.windows] },
  days: {},
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function isValidTime(value: unknown): value is string {
  if (typeof value !== 'string' || !TIME_RE.test(value)) return false
  const [h, m] = value.split(':').map(Number)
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

function normalizeDayHours(raw: unknown): DayHours {
  if (!raw || typeof raw !== 'object') {
    return {
      closed: false,
      windows: DEFAULT_DAY_HOURS.windows.map((w) => ({ ...w })),
    }
  }
  const closed = Boolean((raw as { closed?: unknown }).closed)
  const windowsRaw = (raw as { windows?: unknown }).windows
  if (closed) return { closed: true, windows: [] }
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
    .slice(0, 4)

  // Drop overlapping windows.
  const cleaned: TimeWindow[] = []
  for (const window of windows) {
    const prev = cleaned[cleaned.length - 1]
    if (prev && timeToMinutes(window.start) < timeToMinutes(prev.end)) continue
    cleaned.push(window)
  }
  if (cleaned.length === 0) {
    return {
      closed: false,
      windows: DEFAULT_DAY_HOURS.windows.map((w) => ({ ...w })),
    }
  }
  return { closed: false, windows: cleaned }
}

/** Coerce DB/API JSON into a safe OpeningHours object. */
export function normalizeOpeningHours(raw: unknown): OpeningHours {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_OPENING_HOURS)
  }
  const mode =
    (raw as { mode?: unknown }).mode === 'daily' ? 'daily' : 'week'
  const week = normalizeDayHours((raw as { week?: unknown }).week)
  const daysRaw = (raw as { days?: unknown }).days
  const days: Record<string, DayHours> = {}
  if (daysRaw && typeof daysRaw === 'object' && !Array.isArray(daysRaw)) {
    for (const key of Object.keys(daysRaw as Record<string, unknown>)) {
      if (!/^[0-6]$/.test(key)) continue
      days[key] = normalizeDayHours((daysRaw as Record<string, unknown>)[key])
    }
  }
  if (mode === 'daily') {
    for (let d = 0; d <= 6; d += 1) {
      const key = String(d)
      if (!days[key]) {
        days[key] = {
          closed: week.closed,
          windows: week.windows.map((w) => ({ ...w })),
        }
      }
    }
  }
  return { mode, week, days }
}

/** Open windows for a calendar date (empty = closed). */
export function windowsForDate(
  hours: OpeningHours,
  date: Date | string,
): TimeWindow[] {
  const normalized = normalizeOpeningHours(hours)
  const day =
    typeof date === 'string'
      ? new Date(`${date}T12:00:00`)
      : date
  if (Number.isNaN(day.getTime())) return []
  if (normalized.mode === 'week') {
    return normalized.week.closed ? [] : normalized.week.windows
  }
  const key = String(day.getDay())
  const schedule = normalized.days[key] ?? normalized.week
  return schedule.closed ? [] : schedule.windows
}

/** Gaps between consecutive open windows (pauses / breaks). */
export function breaksBetweenWindows(windows: TimeWindow[]): TimeWindow[] {
  const sorted = [...windows].sort(
    (a, b) => timeToMinutes(a.start) - timeToMinutes(b.start),
  )
  const breaks: TimeWindow[] = []
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const end = sorted[i].end
    const nextStart = sorted[i + 1].start
    if (timeToMinutes(end) < timeToMinutes(nextStart)) {
      breaks.push({ start: end, end: nextStart })
    }
  }
  return breaks
}

/**
 * Build open windows from day span + pauses (0–3).
 * Pauses outside the span or overlapping are dropped.
 */
export function windowsFromSpanAndPauses(
  openStart: string,
  openEnd: string,
  pauses: TimeWindow[],
): TimeWindow[] {
  if (!isValidTime(openStart) || !isValidTime(openEnd)) {
    return DEFAULT_DAY_HOURS.windows.map((w) => ({ ...w }))
  }
  const spanStart = timeToMinutes(openStart)
  const spanEnd = timeToMinutes(openEnd)
  if (spanStart >= spanEnd) {
    return DEFAULT_DAY_HOURS.windows.map((w) => ({ ...w }))
  }
  const validPauses = pauses
    .map(normalizeWindow)
    .filter((p): p is TimeWindow => Boolean(p))
    .filter((p) => {
      const s = timeToMinutes(p.start)
      const e = timeToMinutes(p.end)
      return s >= spanStart && e <= spanEnd
    })
    .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))
    .slice(0, 3)

  const cleaned: TimeWindow[] = []
  for (const pause of validPauses) {
    const prev = cleaned[cleaned.length - 1]
    if (prev && timeToMinutes(pause.start) < timeToMinutes(prev.end)) continue
    cleaned.push(pause)
  }

  const windows: TimeWindow[] = []
  let cursor = spanStart
  for (const pause of cleaned) {
    const pauseStart = timeToMinutes(pause.start)
    const pauseEnd = timeToMinutes(pause.end)
    if (pauseStart > cursor) {
      windows.push({
        start: minutesToTime(cursor),
        end: minutesToTime(pauseStart),
      })
    }
    cursor = Math.max(cursor, pauseEnd)
  }
  if (cursor < spanEnd) {
    windows.push({
      start: minutesToTime(cursor),
      end: minutesToTime(spanEnd),
    })
  }
  return windows.length > 0
    ? windows
    : DEFAULT_DAY_HOURS.windows.map((w) => ({ ...w }))
}

function minutesToTime(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** 15-minute options for Settings time selects (00:00–23:45). */
export function timeSelectOptions(): string[] {
  const options: string[] = []
  for (let m = 0; m < 24 * 60; m += 15) {
    const h = Math.floor(m / 60)
    const min = m % 60
    options.push(
      `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
    )
  }
  return options
}

/** Derive span + pauses from windows for the Settings editor. */
export function spanAndPausesFromWindows(windows: TimeWindow[]): {
  openStart: string
  openEnd: string
  pauses: TimeWindow[]
} {
  const sorted = [...windows]
    .map(normalizeWindow)
    .filter((w): w is TimeWindow => Boolean(w))
    .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))
  if (sorted.length === 0) {
    return {
      openStart: '09:00',
      openEnd: '18:00',
      pauses: [{ start: '12:00', end: '13:00' }],
    }
  }
  return {
    openStart: sorted[0].start,
    openEnd: sorted[sorted.length - 1].end,
    pauses: breaksBetweenWindows(sorted).slice(0, 3),
  }
}
