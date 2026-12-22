/**
 * Sequential availability taps must accumulate on the latest day template.
 * Run: npx tsx src/lib/availabilityToggle.test.ts
 */
import {
  dayHoursForDate,
  freeSlotsFromDayHours,
  normalizeAvailabilityTemplate,
  setDayForDate,
  windowsFromFreeSlots,
  type AvailabilityTemplate,
} from './availability'
import { cadenceStartsInWindows } from './slots'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

function toggleSlot(
  template: AvailabilityTemplate,
  date: Date,
  time: string,
): AvailabilityTemplate {
  const day = dayHoursForDate(template, date, 'weekly')
  const free = new Set(freeSlotsFromDayHours(day))
  if (free.has(time)) free.delete(time)
  else free.add(time)
  const windows = windowsFromFreeSlots([...free])
  return setDayForDate(
    template,
    date,
    windows.length === 0
      ? { closed: true, windows: [] }
      : { closed: false, windows },
    'weekly',
  )
}

const tuesday = new Date('2026-12-22T12:00:00')
let template = normalizeAvailabilityTemplate({
  1: {
    2: {
      closed: false,
      windows: [
        { start: '09:00', end: '14:00' },
        { start: '16:00', end: '20:00' },
      ],
    },
  },
  2: {
    2: {
      closed: false,
      windows: [
        { start: '09:00', end: '14:00' },
        { start: '16:00', end: '20:00' },
      ],
    },
  },
  cadence: 'weekly',
})

for (let minutes = 20 * 60; minutes <= 23 * 60 + 45; minutes += 15) {
  const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  template = toggleSlot(template, tuesday, time)
}

const saved = dayHoursForDate(template, tuesday, 'weekly')
assert(!saved.closed, 'Tuesday stays open')
assert(
  JSON.stringify(saved.windows) ===
    JSON.stringify([
      { start: '09:00', end: '14:00' },
      { start: '16:00', end: '24:00' },
    ]),
  `expected continuous evening through 24:00, got ${JSON.stringify(saved.windows)}`,
)

console.log('ok: sequential availability taps keep evening hours through 23:45')

const shortEvening = cadenceStartsInWindows(
  [
    { start: '09:00', end: '14:00' },
    { start: '16:00', end: '20:00' },
    { start: '23:00', end: '23:15' },
  ],
  30,
)
assert(
  shortEvening.includes('23:00'),
  `23:00 must stay a free start inside a short open window, got ${shortEvening.join(',')}`,
)
assert(
  !shortEvening.includes('23:30'),
  'starts after the short window must stay closed',
)
assert(
  shortEvening.includes('19:30') && !shortEvening.includes('20:00'),
  'cadence starts stay inside the afternoon window',
)

console.log('ok: short open windows keep their cadence starts')
