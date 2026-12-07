import {
  DEFAULT_DAY_HOURS,
  type TimeWindow,
} from './openingHours.js'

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
}

export function intervalEndMinutes(time: string, durationMinutes: number) {
  return timeToMinutes(time) + durationMinutes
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
  const step = Math.max(1, Math.trunc(stepMinutes) || DEFAULT_SLOT_START_INTERVAL_MINUTES)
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

export function isStartWithinWindows(
  time: string,
  durationMinutes: number,
  windows: TimeWindow[] = DAY_WINDOWS,
) {
  const start = timeToMinutes(time)
  const end = start + durationMinutes
  return windows.some((window) => {
    const windowStart = timeToMinutes(window.start)
    const windowEnd = timeToMinutes(window.end)
    return start >= windowStart && end <= windowEnd
  })
}

/** True when start is on the business cadence and fits the windows. */
export function isValidSlotStart(
  time: string,
  durationMinutes: number,
  windows: TimeWindow[],
  stepMinutes: number = DEFAULT_SLOT_START_INTERVAL_MINUTES,
) {
  return candidateStartTimes(durationMinutes, windows, stepMinutes).includes(
    time,
  )
}
