import {
  DEFAULT_DAY_HOURS,
  type TimeWindow,
} from './openingHours'

/** Allowed cita durations (minutes). */
export const DURATION_OPTIONS = [30, 45, 60, 90, 120] as const
export type DurationMinutes = (typeof DURATION_OPTIONS)[number]

export const DEFAULT_DURATION_MINUTES: DurationMinutes = 60

/** Atomic availability grid (editor / free-window expansion). */
export const SLOT_STEP_MINUTES = 15

/** Owner-chosen start cadence for booking + agenda day grids. */
export const SLOT_START_INTERVAL_OPTIONS = [15, 30, 60] as const
export type SlotStartIntervalMinutes =
  (typeof SLOT_START_INTERVAL_OPTIONS)[number]
export const DEFAULT_SLOT_START_INTERVAL_MINUTES: SlotStartIntervalMinutes = 60

/** Fallback working windows when business hours are missing. */
export const DAY_WINDOWS: TimeWindow[] = DEFAULT_DAY_HOURS.windows.map((w) => ({
  ...w,
}))

export function isAllowedDuration(value: number): value is DurationMinutes {
  return (DURATION_OPTIONS as readonly number[]).includes(value)
}

export function isSlotStartInterval(
  value: number,
): value is SlotStartIntervalMinutes {
  return (SLOT_START_INTERVAL_OPTIONS as readonly number[]).includes(value)
}

export function normalizeSlotStartInterval(
  value: unknown,
): SlotStartIntervalMinutes {
  const n = Number(value)
  return isSlotStartInterval(n) ? n : DEFAULT_SLOT_START_INTERVAL_MINUTES
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export function minutesToTime(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export type BusyInterval = {
  date: string
  time: string
  durationMinutes: number
  specialistId?: string | null
}

export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
) {
  return startA < endB && startB < endA
}

/** True if [start, start+duration) overlaps any busy interval on the same day. */
export function overlapsBusy(
  time: string,
  durationMinutes: number,
  busy: BusyInterval[],
  date: string,
) {
  const start = timeToMinutes(time)
  const end = start + durationMinutes
  return busy.some((slot) => {
    if (slot.date !== date) return false
    const otherStart = timeToMinutes(slot.time)
    const otherEnd = otherStart + slot.durationMinutes
    return intervalsOverlap(start, end, otherStart, otherEnd)
  })
}

/** Candidate start times for a duration that fit in working windows. */
export function candidateStartTimes(
  durationMinutes: number,
  windows: TimeWindow[] = DAY_WINDOWS,
  stepMinutes: number = DEFAULT_SLOT_START_INTERVAL_MINUTES,
): string[] {
  const step = Math.max(
    1,
    Math.trunc(stepMinutes) || DEFAULT_SLOT_START_INTERVAL_MINUTES,
  )
  const starts: string[] = []
  for (const window of windows) {
    const windowStart = timeToMinutes(window.start)
    const windowEnd = timeToMinutes(window.end)
    for (
      let t = windowStart;
      t + durationMinutes <= windowEnd;
      t += step
    ) {
      starts.push(minutesToTime(t))
    }
  }
  return starts
}

/**
 * Cadence-aligned starts that fall inside open windows, even when the
 * selected cita duration does not fit the rest of that window.
 */
export function cadenceStartsInWindows(
  windows: TimeWindow[] = DAY_WINDOWS,
  stepMinutes: number = DEFAULT_SLOT_START_INTERVAL_MINUTES,
): string[] {
  const step = Math.max(
    1,
    Math.trunc(stepMinutes) || DEFAULT_SLOT_START_INTERVAL_MINUTES,
  )
  const starts: string[] = []
  for (const window of windows) {
    const windowStart = timeToMinutes(window.start)
    const windowEnd = timeToMinutes(window.end)
    for (let t = windowStart; t < windowEnd; t += step) {
      starts.push(minutesToTime(t))
    }
  }
  return starts
}

export function formatDurationLabel(
  minutes: number,
  locale: 'es' | 'en' = 'es',
): string {
  if (minutes === 30) return locale === 'es' ? '30 min' : '30 min'
  if (minutes === 45) return locale === 'es' ? '45 min' : '45 min'
  if (minutes === 60) return locale === 'es' ? '1 hora' : '1 hour'
  if (minutes === 90) return locale === 'es' ? '1,5 horas' : '1.5 hours'
  if (minutes === 120) return locale === 'es' ? '2 horas' : '2 hours'
  return `${minutes} min`
}

/** Pixels per minute for the day timeline graphic (15-min density). */
export const TIMELINE_PX_PER_MINUTE = 1.8

/**
 * Floor for day timelines so 60-min start cadences stay compact but readable.
 * Matches owner browse density (~42px/hour): cita / Libre / PAUSA text must
 * not crush or overlap. Still far below uncompressed 15-min scale (~108px/h).
 */
export const TIMELINE_MIN_PX_PER_HOUR = 42
export const TIMELINE_MIN_PX_PER_MINUTE = TIMELINE_MIN_PX_PER_HOUR / 60

/**
 * Compress timeline density for coarser start cadences so each start row
 * stays roughly one compact cell tall (not tall empty hour/half-hour blocks).
 */
export function slotStartDensity(stepMinutes: number): number {
  const step = normalizeSlotStartInterval(stepMinutes)
  if (step === 15) return 1
  if (step === 30) return 0.5
  return SLOT_STEP_MINUTES / 60
}

/** Base scale × start-cadence density, never below the readable hour floor. */
export function timelinePxPerMinute(
  basePxPerMin: number,
  stepMinutes: number,
): number {
  return Math.max(
    basePxPerMin * slotStartDensity(stepMinutes),
    TIMELINE_MIN_PX_PER_MINUTE,
  )
}

export function compactSlotChipHeight(
  pxPerMin: number,
  stepMinutes: number = SLOT_STEP_MINUTES,
  minPx = 16,
): number {
  return Math.max(Math.trunc(stepMinutes) * pxPerMin - 2, minPx)
}
