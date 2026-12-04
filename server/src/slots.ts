/** Allowed cita durations (minutes). */
export const DURATION_OPTIONS = [30, 45, 60, 90, 120] as const
export type DurationMinutes = (typeof DURATION_OPTIONS)[number]

export const DEFAULT_DURATION_MINUTES: DurationMinutes = 60
export const SLOT_STEP_MINUTES = 15

/** Working windows — booking must fit entirely inside one window. */
export const DAY_WINDOWS = [
  { start: '09:00', end: '12:00' },
  { start: '13:00', end: '18:00' },
] as const

export function isAllowedDuration(value: number): value is DurationMinutes {
  return (DURATION_OPTIONS as readonly number[]).includes(value)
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

/** Candidate start times for a duration that fit in a working window. */
export function candidateStartTimes(durationMinutes: number): string[] {
  const starts: string[] = []
  for (const window of DAY_WINDOWS) {
    const windowStart = timeToMinutes(window.start)
    const windowEnd = timeToMinutes(window.end)
    for (
      let t = windowStart;
      t + durationMinutes <= windowEnd;
      t += SLOT_STEP_MINUTES
    ) {
      starts.push(minutesToTime(t))
    }
  }
  return starts
}

export function isStartWithinWindows(time: string, durationMinutes: number) {
  const start = timeToMinutes(time)
  const end = start + durationMinutes
  return DAY_WINDOWS.some((window) => {
    const windowStart = timeToMinutes(window.start)
    const windowEnd = timeToMinutes(window.end)
    return start >= windowStart && end <= windowEnd
  })
}
