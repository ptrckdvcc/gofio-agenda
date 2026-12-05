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
  minutesToTime,
  timeToMinutes,
} from '../lib/slots'

/**
 * Editable day span for the owner timeline (15-min toggles).
 * 06:00–24:00 so hours through 23:00 are fully visible (not clipped).
 */
const EDITOR_START = timeToMinutes('06:00')
const EDITOR_END = 24 * 60
const BUSINESS_PX_PER_MIN = 1.8
const SPECIALIST_ROW_PX = 44
/** Extra space so the last hour label / bottom row isn’t cut by overflow. */
const TIMELINE_BOTTOM_PAD_PX = 14

export type EditorSpecialist = {
  id: string
  name: string
  color: string
  availability: AvailabilityTemplate
}

type Props = {
  businessAvailability: AvailabilityTemplate
  specialists: EditorSpecialist[]
  onSaveBusiness: (next: AvailabilityTemplate) => Promise<void>
  onSaveSpecialist: (
    id: string,
    next: AvailabilityTemplate,
  ) => Promise<void>
  saving?: boolean
}

function dayFromTemplate(
  template: AvailabilityTemplate,
  date: Date,
): DayHours {
  return dayHoursForDate(normalizeAvailabilityTemplate(template), date)
}

function freeSetFor(template: AvailabilityTemplate, date: Date): Set<string> {
  return new Set(freeSlotsFromDayHours(dayFromTemplate(template, date)))
}

function withToggledSlot(
  template: AvailabilityTemplate,
  date: Date,
  time: string,
  enabled: boolean,
): AvailabilityTemplate {
  const normalized = normalizeAvailabilityTemplate(template)
  const phase = weekPhaseForDate(date)
  const weekday = date.getDay()
  const free = freeSetFor(normalized, date)
  if (enabled) free.add(time)
  else free.delete(time)
  const windows = windowsFromFreeSlots([...free])
  const day: DayHours =
    windows.length === 0
      ? { closed: true, windows: [] }
      : { closed: false, windows }
  return setDayInTemplate(normalized, phase, weekday, day)
}

function withDayHours(
  template: AvailabilityTemplate,
  date: Date,
  day: DayHours,
): AvailabilityTemplate {
  const normalized = normalizeAvailabilityTemplate(template)
  return setDayInTemplate(
    normalized,
    weekPhaseForDate(date),
    date.getDay(),
    day,
  )
}

export function AvailabilityEditor({
  businessAvailability,
  specialists,
  onSaveBusiness,
  onSaveSpecialist,
  saving = false,
}: Props) {
  const { locale, t } = useLocale()
  const multi = specialists.length > 0
  const [today] = useState(() => new Date())
  const grid = useMemo(() => buildRollingFourteenGrid(today), [today])
  const weekdayLabels = weekdays(locale)
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const selectedKey = toDateKey(selectedDate)

  const businessTemplate = useMemo(
    () => normalizeAvailabilityTemplate(businessAvailability),
    [businessAvailability],
  )

  const businessDay = useMemo(
    () => dayFromTemplate(businessTemplate, selectedDate),
    [businessTemplate, selectedDate],
  )
  const businessFree = useMemo(
    () => freeSetFor(businessTemplate, selectedDate),
    [businessTemplate, selectedDate],
  )

  const specialistFreeMaps = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const item of specialists) {
      map.set(item.id, freeSetFor(item.availability, selectedDate))
    }
    return map
  }, [specialists, selectedDate])

  const specialistRowPx = multi
    ? Math.max(
        SPECIALIST_ROW_PX,
        30 + Math.ceil(specialists.length / 2) * 26,
      )
    : SPECIALIST_ROW_PX
  const pxPerMin = multi
    ? specialistRowPx / SLOT_STEP_MINUTES
    : BUSINESS_PX_PER_MIN
  const timelineHeight =
    (EDITOR_END - EDITOR_START) * pxPerMin + TIMELINE_BOTTOM_PAD_PX

  const hourMarks = useMemo(() => {
    const marks: number[] = []
    // 06:00 … 23:00 (end bound is exclusive midnight).
    for (let m = EDITOR_START; m < EDITOR_END; m += 60) marks.push(m)
    return marks
  }, [])

  const slotTimes = useMemo(() => {
    const times: string[] = []
    for (let m = EDITOR_START; m < EDITOR_END; m += SLOT_STEP_MINUTES) {
      times.push(minutesToTime(m))
    }
    return times
  }, [])

  function dayCellClosed(day: Date): boolean {
    if (!multi) {
      const hours = dayFromTemplate(businessTemplate, day)
      return hours.closed || hours.windows.length === 0
    }
    return specialists.every((item) => {
      const hours = dayFromTemplate(item.availability, day)
      return hours.closed || hours.windows.length === 0
    })
  }

  async function toggleBusinessSlot(time: string) {
    const next = withToggledSlot(
      businessTemplate,
      selectedDate,
      time,
      !businessFree.has(time),
    )
    await onSaveBusiness(next)
  }

  async function toggleSpecialistSlot(specialistId: string, time: string) {
    const item = specialists.find((s) => s.id === specialistId)
    if (!item) return
    const free = specialistFreeMaps.get(specialistId) ?? new Set<string>()
    const next = withToggledSlot(
      item.availability,
      selectedDate,
      time,
      !free.has(time),
    )
    await onSaveSpecialist(specialistId, next)
  }

  async function setBusinessClosed(closed: boolean) {
    const day: DayHours = closed
      ? { closed: true, windows: [] }
      : {
          closed: false,
          windows: [
            { start: '09:00', end: '12:00' },
            { start: '13:00', end: '18:00' },
          ],
        }
    await onSaveBusiness(withDayHours(businessTemplate, selectedDate, day))
  }

  async function setAllSpecialistsDay(closed: boolean) {
    const day: DayHours = closed
      ? { closed: true, windows: [] }
      : {
          closed: false,
          windows: [
            { start: '09:00', end: '12:00' },
            { start: '13:00', end: '18:00' },
          ],
        }
    await Promise.all(
      specialists.map((item) =>
        onSaveSpecialist(
          item.id,
          withDayHours(item.availability, selectedDate, day),
        ),
      ),
    )
  }

  useEffect(() => {
    const key = toDateKey(selectedDate)
    const inWindow = grid.some((day) => day && toDateKey(day) === key)
    if (!inWindow) setSelectedDate(today)
  }, [grid, selectedDate, today])

  const allClosedToday = multi
    ? specialists.every((item) => {
        const hours = dayFromTemplate(item.availability, selectedDate)
        return hours.closed || hours.windows.length === 0
      })
    : businessDay.closed || businessDay.windows.length === 0

  return (
    <div className="availability-editor">
      <section className="calendar__month availability-editor__month">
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
            const closed = dayCellClosed(day)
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
          {saving ? (
            <p className="muted">{t('savingAvailability')}</p>
          ) : null}
        </div>

        {multi ? (
          <div className="availability-legend" aria-label={t('specialists')}>
            {specialists.map((item) => (
              <span key={item.id} className="availability-legend__item">
                <span
                  className="availability-legend__swatch"
                  style={{ background: item.color }}
                  aria-hidden
                />
                {item.name}
              </span>
            ))}
          </div>
        ) : null}

        <div className="availability-editor__actions">
          <button
            type="button"
            className={`chip ${allClosedToday ? 'is-active' : ''}`}
            onClick={() =>
              void (multi
                ? setAllSpecialistsDay(true)
                : setBusinessClosed(true))
            }
          >
            <span className="chip__title">{t('dayClosed')}</span>
          </button>
          <button
            type="button"
            className={`chip ${!allClosedToday ? 'is-active' : ''}`}
            onClick={() =>
              void (multi
                ? setAllSpecialistsDay(false)
                : setBusinessClosed(false))
            }
          >
            <span className="chip__title">{t('dayOpen')}</span>
          </button>
        </div>

        <div
          className={`day-timeline day-timeline--editor ${multi ? 'day-timeline--specialists' : ''}`}
          style={{ height: timelineHeight }}
          aria-label={t('availability')}
        >
          {hourMarks.map((mark) => (
            <div
              key={mark}
              className="day-timeline__hour"
              style={{ top: (mark - EDITOR_START) * pxPerMin }}
            >
              <span>{formatTimeLabel(minutesToTime(mark), locale)}</span>
            </div>
          ))}

          {slotTimes.map((time) => {
            const top = (timeToMinutes(time) - EDITOR_START) * pxPerMin
            const height = Math.max(pxPerMin * SLOT_STEP_MINUTES - 2, 16)

            if (!multi) {
              const free = !businessDay.closed && businessFree.has(time)
              return (
                <button
                  key={`${selectedKey}-${time}`}
                  type="button"
                  className={`day-timeline__slot ${free ? 'is-free' : 'is-blocked'}`}
                  style={{ top, height }}
                  aria-pressed={free}
                  onClick={() => void toggleBusinessSlot(time)}
                >
                  <strong>{formatTimeLabel(time, locale)}</strong>
                  <span>{free ? t('freeStart') : t('blockedSlot')}</span>
                </button>
              )
            }

            return (
              <div
                key={`${selectedKey}-${time}`}
                className="day-timeline__multi-slot"
                style={{ top, height }}
              >
                <strong className="day-timeline__multi-time">
                  {formatTimeLabel(time, locale)}
                </strong>
                <div className="day-timeline__multi-toggles" role="group">
                  {specialists.map((item) => {
                    const free =
                      specialistFreeMaps.get(item.id)?.has(time) ?? false
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`specialist-slot-toggle ${free ? 'is-on' : 'is-off'}`}
                        style={
                          free
                            ? {
                                background: item.color,
                                borderColor: item.color,
                              }
                            : {
                                color: item.color,
                                borderColor: item.color,
                              }
                        }
                        aria-pressed={free}
                        title={item.name}
                        onClick={() =>
                          void toggleSpecialistSlot(item.id, time)
                        }
                      >
                        <span
                          className="specialist-slot-toggle__dot"
                          style={{
                            background: free ? 'white' : item.color,
                          }}
                          aria-hidden
                        />
                        <span className="specialist-slot-toggle__name">
                          {item.name}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
