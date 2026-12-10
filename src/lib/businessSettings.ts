/** Client helpers for cancel window + waiting-list UX (mirrors server rules). */

export const CANCEL_BLOCK_HOURS = 24
export const CANCEL_BLOCK_MS = CANCEL_BLOCK_HOURS * 60 * 60 * 1000

export function appointmentStartDate(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0)
}

/** True when cita starts in less than 24h (or already started). */
export function isWithinCancelBlockWindow(
  date: string,
  time: string,
  now: Date = new Date(),
): boolean {
  const start = appointmentStartDate(date, time).getTime()
  if (!Number.isFinite(start)) return true
  return start - now.getTime() < CANCEL_BLOCK_MS
}

/** Customer may cancel when outside the 24h window, or when policy allows. */
export function customerCanCancelAppointment(
  date: string,
  time: string,
  allowCancelWithin24h: boolean,
  now: Date = new Date(),
): boolean {
  if (allowCancelWithin24h) return true
  return !isWithinCancelBlockWindow(date, time, now)
}
