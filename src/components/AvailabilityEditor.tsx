import { useEffect, useMemo, useState } from 'react'
import {
  buildRollingFourteenGrid,
  dayHoursForDate,
  freeSlotsFromDayHours,
  normalizeAvailabilityTemplate,
  setDayInTemplate,
  weekPhaseForDate,
  windowsFromFreeSlots,
  type AvailabilityTemplate,
} from '../lib/availability'
import {
  dayLabel,
  formatTimeLabel,
  isSameDay,
  toDateKey,
  weekdays,
} from '../lib/calendar'
import { useLocale } from '../lib/i18n'
import { type DayHours } from '../lib/openingHours'
import {
  SLOT_STEP_MINUTES,
  TIMELINE_PX_PER_MINUTE,
  minutesToTime,
  timeToMinutes,
} from '../lib/slots'

/** Editable day span for the owner timeline (15-min toggles). */
const EDITOR_START = timeToMinutes('08:00')
const EDITOR_END = timeToMinutes('20:00')

type Props = {
  value: AvailabilityTemplate
  onChange: (next: AvailabilityTemplate) => Promise<void> | void
  /** When true, show a compact saving indicator. */
  saving?: boolean
}

export function AvailabilityEditor({ value, onChange, saving = false }: Props) {
  const { locale, t } = useLocale()
  const template = useMemo(
    () => normalizeAvailabilityTemplate(value),
    [value],
  )
  const [today] = useState(() => new Date())
  const grid = useMemo(() => buildRollingFourteenGrid(today), [today])
  const weekdayLabels = weekdays(locale)
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const selectedKey = toDateKey(selectedDate)
  const phase = weekPhaseForDate(selectedDate)
  const weekday = selectedDate.getDay()

  const dayHours = useMemo(
    () => dayHoursForDate(template, selectedDate),
    [template, selectedDate],
  )
  const freeSet = useMemo(
    () => new Set(freeSlotsFromDayHours(dayHours)),
    [dayHours],
  )
  const timelineHeight = (EDITOR_END - EDITOR_START) * TIMELINE_PX_PER_MINUTE
  const hourMarks = useMemo(() => {
    const marks: number[] = []
    for (let m = EDITOR_START; m <= EDITOR_END; m += 60) marks.push(m)
    return marks
  }, [])

  const slotTimes = useMemo(() => {
    const times: string[] = []
    for (let m = EDITOR_START; m < EDITOR_END; m += SLOT_STEP_MINUTES) {
      times.push(minutesToTime(m))
    }
    return times
  }, [])

  async function persistDay(nextDay: DayHours) {
    const next = setDayInTemplate(template, phase, weekday, nextDay)
    await onChange(next)
  }

  async function toggleSlot(time: string) {
    const nextFree = new Set(freeSet)
    if (nextFree.has(time)) nextFree.delete(time)
    else nextFree.add(time)
    const windows = windowsFromFreeSlots([...nextFree])
    await persistDay(
      windows.length === 0
        ? { closed: true, windows: [] }
        : { closed: false, windows },
    )
  }

  async function setClosed(closed: boolean) {
    if (closed) {
      await persistDay({ closed: true, windows: [] })
      return
    }
    // Re-open with default morning+afternoon if empty.
    await persistDay({
      closed: false,
      windows: [
        { start: '09:00', end: '12:00' },
        { start: '13:00', end: '18:00' },
      ],
    })
  }

  // Keep selection inside the rolling window if the component remounts later.
  useEffect(() => {
    const key = toDateKey(selectedDate)
    const inWindow = grid.some(
      (day) => day && toDateKey(day) === key,
    )
    if (!inWindow) setSelectedDate(today)
  }, [grid, selectedDate, today])

  return (
    <div className="availability-editor">
      <section className="calendar__month availability-editor__month">
        <p className="muted availability-editor__hint">
          {t('availabilityRollingHelp')}
        </p>
        <div className="weekday-row">
          {weekdayLabels.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="day-grid">
          {grid.map((day, idx) => {
            if (!day) {
              return <span key={`empty-${idx}`} className="day-cell is-empty" />
            }
            const key = toDateKey(day)
            const selected = isSameDay(day, selectedDate)
            const isToday = isSameDay(day, today)
            const hours = dayHoursForDate(template, day)
            const closed = hours.closed || hours.windows.length === 0
            return (
              <button
                key={key}
                type="button"
                className={[
                  'day-cell',
                  selected ? 'is-selected' : '',
                  isToday ? 'is-today' : '',
                  closed ? 'is-closed-day' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setSelectedDate(day)}
              >
                {day.getDate()}
              </button>
            )
          })}
        </div>
      </section>

      <section className="calendar__day availability-editor__day">
        <div className="day-heading">
          <h3>{dayLabel(selectedDate, locale)}</h3>
          <p className="muted">
            {t('availabilityToggleHelp')}
            {saving ? ` · ${t('savingAvailability')}` : ''}
          </p>
        </div>

        <div className="availability-editor__actions">
          <button
            type="button"
            className={`chip ${dayHours.closed ? 'is-active' : ''}`}
            onClick={() => void setClosed(true)}
          >
            <span className="chip__title">{t('dayClosed')}</span>
          </button>
          <button
            type="button"
            className={`chip ${!dayHours.closed ? 'is-active' : ''}`}
            onClick={() => void setClosed(false)}
          >
            <span className="chip__title">{t('dayOpen')}</span>
          </button>
        </div>

        <div
          className="day-timeline day-timeline--editor"
          style={{ height: timelineHeight }}
          aria-label={t('availability')}
        >
          {hourMarks.map((mark) => (
            <div
              key={mark}
              className="day-timeline__hour"
              style={{ top: (mark - EDITOR_START) * TIMELINE_PX_PER_MINUTE }}
            >
              <span>{formatTimeLabel(minutesToTime(mark), locale)}</span>
            </div>
          ))}

          {slotTimes.map((time) => {
            const free = !dayHours.closed && freeSet.has(time)
            const top =
              (timeToMinutes(time) - EDITOR_START) * TIMELINE_PX_PER_MINUTE
            const height = Math.max(
              SLOT_STEP_MINUTES * TIMELINE_PX_PER_MINUTE - 2,
              16,
            )
            return (
              <button
                key={`${selectedKey}-${time}`}
                type="button"
                className={`day-timeline__slot ${free ? 'is-free' : 'is-blocked'}`}
                style={{ top, height }}
                aria-pressed={free}
                onClick={() => void toggleSlot(time)}
              >
                <strong>{formatTimeLabel(time, locale)}</strong>
                <span>{free ? t('freeStart') : t('blockedSlot')}</span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
