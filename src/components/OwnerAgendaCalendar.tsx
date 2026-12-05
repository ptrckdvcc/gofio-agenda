import { useEffect, useMemo, useState } from 'react'
import {
  getMyAvailability,
  getMyClosedDates,
  listMySpecialists,
  rescheduleAppointment,
  type PublicBusiness,
} from '../lib/api'
import {
  addMonths,
  bookingHorizonEnd,
  buildMonthGrid,
  findAdjacentSelectableDay,
  formatTimeLabel,
  isBeyondBookingHorizon,
  isBookableDay,
  isClosedDate,
  isSameDay,
  monthLabel,
  normalizeClosedDates,
  parseDateKey,
  startOfMonth,
  toDateKey,
  weekdays,
} from '../lib/calendar'
import { DayHeadingNav } from './DayHeadingNav'
import {
  normalizeAvailabilityTemplate,
  windowsForAvailabilityDate,
  type AvailabilityTemplate,
} from '../lib/availability'
import {
  DEFAULT_OPENING_HOURS,
  breaksBetweenWindows,
  type TimeWindow,
} from '../lib/openingHours'
import { translateService, useLocale } from '../lib/i18n'
import {
  DEFAULT_DURATION_MINUTES,
  SLOT_STEP_MINUTES,
  candidateStartTimes,
  formatDurationLabel,
  minutesToTime,
  overlapsBusy,
  timeToMinutes,
  type BusyInterval,
} from '../lib/slots'
import type { Appointment, Specialist } from '../lib/types'
import { Toast } from './Toast'

/** Compact browse mode (~42px/hour). Move mode denser for 15-min chips. */
const OWNER_VIEW_PX_PER_MIN = 0.7
const OWNER_MOVE_PX_PER_MIN = 1.25

type Props = {
  business: PublicBusiness
  appointments: Appointment[]
  onChanged: () => Promise<void> | void
}

export function OwnerAgendaCalendar({
  business,
  appointments,
  onChanged,
}: Props) {
  const { locale, t } = useLocale()
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [selectedDate, setSelectedDate] = useState(() => new Date())
  const [closedDates, setClosedDates] = useState<string[]>(() =>
    normalizeClosedDates(business.closedDates),
  )
  const [specialists, setSpecialists] = useState<Specialist[]>(
    () => business.specialists || [],
  )
  const [businessTemplate, setBusinessTemplate] = useState<AvailabilityTemplate>(
    () =>
      normalizeAvailabilityTemplate(
        business.availability,
        business.openingHours || DEFAULT_OPENING_HOURS,
      ),
  )
  const [specialistTemplates, setSpecialistTemplates] = useState<
    Map<string, AvailabilityTemplate>
  >(() => new Map())
  const [moving, setMoving] = useState<Appointment | null>(null)
  const [targetSpecialistId, setTargetSpecialistId] = useState<string | null>(
    null,
  )
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)

  const grid = useMemo(() => buildMonthGrid(month), [month])
  const weekdayLabels = weekdays(locale)
  const selectedKey = toDateKey(selectedDate)
  const closedDateSet = useMemo(() => new Set(closedDates), [closedDates])
  const horizonEnd = useMemo(() => bookingHorizonEnd(), [])
  const canGoPrevMonth =
    startOfMonth(month).getTime() > startOfMonth(new Date()).getTime()
  const canGoNextMonth =
    startOfMonth(month).getTime() < startOfMonth(horizonEnd).getTime()
  const prevSelectableDay = useMemo(
    () => findAdjacentSelectableDay(selectedDate, -1, closedDateSet),
    [selectedDate, closedDateSet],
  )
  const nextSelectableDay = useMemo(
    () => findAdjacentSelectableDay(selectedDate, 1, closedDateSet),
    [selectedDate, closedDateSet],
  )
  const hasSpecialists = specialists.length > 0
  const selectedIsHoliday = isClosedDate(selectedDate, closedDateSet)

  function goToDay(next: Date) {
    setSelectedDate(next)
    setMonth(startOfMonth(next))
  }

  useEffect(() => {
    let cancelled = false
    void Promise.all([getMyClosedDates(), listMySpecialists(), getMyAvailability()])
      .then(([closed, mine, avail]) => {
        if (cancelled) return
        setClosedDates(normalizeClosedDates(closed.closedDates))
        setSpecialists(mine.specialists)
        const map = new Map<string, AvailabilityTemplate>()
        for (const row of mine.specialists) {
          map.set(
            row.id,
            normalizeAvailabilityTemplate(
              row.availability,
              business.openingHours || DEFAULT_OPENING_HOURS,
            ),
          )
        }
        setSpecialistTemplates(map)
        setBusinessTemplate(
          normalizeAvailabilityTemplate(
            avail.availability,
            avail.openingHours || business.openingHours || DEFAULT_OPENING_HOURS,
          ),
        )
      })
      .catch(() => {
        /* keep seeded state */
      })
    return () => {
      cancelled = true
    }
  }, [business.openingHours, business.id])

  const dayAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date === selectedKey)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [appointments, selectedKey],
  )

  const rescheduleSpecialistId = moving
    ? targetSpecialistId ?? moving.specialistId ?? specialists[0]?.id ?? null
    : null

  const dayWindows = useMemo(() => {
    if (selectedIsHoliday || !isBookableDay(selectedDate)) {
      return [] as TimeWindow[]
    }
    const templateOf = (specialistId: string | null | undefined) => {
      if (specialistId) {
        const found = specialistTemplates.get(specialistId)
        if (found) return found
      }
      return businessTemplate
    }
    if (moving) {
      if (hasSpecialists && !rescheduleSpecialistId) return [] as TimeWindow[]
      return windowsForAvailabilityDate(
        templateOf(rescheduleSpecialistId),
        selectedDate,
      )
    }
    if (!hasSpecialists) {
      return windowsForAvailabilityDate(businessTemplate, selectedDate)
    }
    const ids = new Set(
      dayAppointments
        .map((a) => a.specialistId)
        .filter((id): id is string => Boolean(id)),
    )
    if (ids.size === 0) {
      return windowsForAvailabilityDate(
        templateOf(specialists[0]?.id ?? null),
        selectedDate,
      )
    }
    const windows: TimeWindow[] = []
    for (const id of ids) {
      windows.push(...windowsForAvailabilityDate(templateOf(id), selectedDate))
    }
    return windows.length > 0
      ? windows
      : windowsForAvailabilityDate(businessTemplate, selectedDate)
  }, [
    selectedIsHoliday,
    selectedDate,
    moving,
    hasSpecialists,
    businessTemplate,
    dayAppointments,
    specialists,
    specialistTemplates,
    rescheduleSpecialistId,
  ])

  const dayBreaks = useMemo(
    () => breaksBetweenWindows(dayWindows),
    [dayWindows],
  )
  const dayClosed = dayWindows.length === 0

  const durationMinutes =
    moving?.durationMinutes || DEFAULT_DURATION_MINUTES

  const busyForSlots: BusyInterval[] = useMemo(() => {
    const list = appointments.filter((a) => {
      if (a.date !== selectedKey) return false
      if (moving && a.id === moving.id) return false
      if (moving && hasSpecialists) {
        return a.specialistId === rescheduleSpecialistId
      }
      return true
    })
    return list.map((a) => ({
      date: a.date,
      time: a.time,
      durationMinutes: a.durationMinutes || DEFAULT_DURATION_MINUTES,
    }))
  }, [
    appointments,
    selectedKey,
    moving,
    hasSpecialists,
    rescheduleSpecialistId,
  ])

  const availableStarts = useMemo(() => {
    if (!moving || dayClosed) return [] as string[]
    return candidateStartTimes(durationMinutes, dayWindows).filter(
      (time) => !overlapsBusy(time, durationMinutes, busyForSlots, selectedKey),
    )
  }, [moving, dayClosed, durationMinutes, dayWindows, busyForSlots, selectedKey])

  const timelineBounds = useMemo(() => {
    const starts: number[] = dayWindows.map((w) => timeToMinutes(w.start))
    const ends: number[] = dayWindows.map((w) => timeToMinutes(w.end))
    for (const apt of dayAppointments) {
      const start = timeToMinutes(apt.time)
      starts.push(start)
      ends.push(start + (apt.durationMinutes || DEFAULT_DURATION_MINUTES))
    }
    if (starts.length === 0 || ends.length === 0) {
      return { start: timeToMinutes('09:00'), end: timeToMinutes('18:00') }
    }
    return {
      start: Math.min(...starts),
      end: Math.max(...ends, Math.min(...starts) + 60),
    }
  }, [dayWindows, dayAppointments])
  const timelineStart = timelineBounds.start
  const timelineEnd = timelineBounds.end
  const pxPerMin = moving ? OWNER_MOVE_PX_PER_MIN : OWNER_VIEW_PX_PER_MIN
  const timelineHeight = Math.max(
    (timelineEnd - timelineStart) * pxPerMin,
    64,
  )
  const hourMarks = useMemo(() => {
    const marks: number[] = []
    const startHour = Math.floor(timelineStart / 60) * 60
    for (let m = startHour; m <= timelineEnd; m += 60) marks.push(m)
    return marks
  }, [timelineStart, timelineEnd])

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2200)
  }

  function startMove(apt: Appointment) {
    setMoving(apt)
    setTargetSpecialistId(apt.specialistId ?? specialists[0]?.id ?? null)
    const day = parseDateKey(apt.date)
    setSelectedDate(day)
    setMonth(startOfMonth(day))
  }

  function cancelMove() {
    setMoving(null)
    setTargetSpecialistId(null)
  }

  async function confirmMove(time: string) {
    if (!moving || busy) return
    if (selectedIsHoliday || !isBookableDay(selectedDate)) {
      showToast(t('holidayClosedDay'))
      return
    }
    if (!availableStarts.includes(time)) {
      showToast(t('slotUnavailable'))
      return
    }
    setBusy(true)
    try {
      await rescheduleAppointment(moving.id, {
        date: selectedKey,
        time,
        specialistId: hasSpecialists ? rescheduleSpecialistId : null,
      })
      cancelMove()
      await onChanged()
      showToast(t('rescheduleSaved'))
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (message === 'Business closed that day') {
        showToast(t('holidayClosedDay'))
      } else if (message === 'Slot unavailable') {
        showToast(t('slotUnavailable'))
      } else if (message === 'Date outside booking window') {
        showToast(t('outsideBookingWindow'))
      } else {
        showToast(t('rescheduleFailed'))
      }
    } finally {
      setBusy(false)
    }
  }

  function specialistName(id: string | null | undefined) {
    if (!id) return ''
    return specialists.find((s) => s.id === id)?.name ?? ''
  }

  return (
    <section className="owner-agenda slide-up">
      <div className="panel">
        <h2>{t('manageAppointments')}</h2>
      </div>

      <section className="calendar__month">
        <div className="month-nav">
          <button
            type="button"
            className="icon-btn"
            aria-label={t('prevMonth')}
            disabled={!canGoPrevMonth}
            onClick={() => {
              if (!canGoPrevMonth) return
              setMonth((m) => addMonths(m, -1))
            }}
          >
            ‹
          </button>
          <h2>{monthLabel(month, locale)}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('nextMonth')}
            disabled={!canGoNextMonth}
            onClick={() => {
              if (!canGoNextMonth) return
              setMonth((m) => addMonths(m, 1))
            }}
          >
            ›
          </button>
        </div>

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
            const holiday = isClosedDate(day, closedDateSet)
            const beyond = isBeyondBookingHorizon(day)
            const disabled = !isBookableDay(day) || holiday
            const selected = isSameDay(day, selectedDate)
            const today = isSameDay(day, new Date())
            const hasBooking = appointments.some((a) => a.date === key)
            return (
              <button
                key={key}
                type="button"
                className={[
                  'day-cell',
                  selected ? 'is-selected' : '',
                  today ? 'is-today' : '',
                  hasBooking ? 'has-dot' : '',
                  holiday ? 'is-closed-day' : '',
                  disabled ? 'is-disabled' : '',
                  beyond ? 'is-beyond-horizon' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={disabled}
                onClick={() => {
                  if (disabled) return
                  setSelectedDate(day)
                }}
              >
                {day.getDate()}
              </button>
            )
          })}
        </div>
      </section>

      {moving && hasSpecialists ? (
        <section className="type-picker" aria-label={t('pickSpecialist')}>
          <div className="service-row" role="list">
            {specialists.map((item) => (
              <button
                key={item.id}
                type="button"
                role="listitem"
                className={`chip ${rescheduleSpecialistId === item.id ? 'is-active' : ''}`}
                onClick={() => setTargetSpecialistId(item.id)}
              >
                <span className="chip__title">{item.name}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section className="calendar__day">
        <DayHeadingNav
          date={selectedDate}
          canGoPrev={Boolean(prevSelectableDay)}
          canGoNext={Boolean(nextSelectableDay)}
          onPrev={() => {
            if (prevSelectableDay) goToDay(prevSelectableDay)
          }}
          onNext={() => {
            if (nextSelectableDay) goToDay(nextSelectableDay)
          }}
        >
          {moving ? (
            <p className="muted">{t('pickNewSlot')}</p>
          ) : dayAppointments.length === 0 ? (
            <p className="muted">{t('noAppointmentsThisDay')}</p>
          ) : null}
        </DayHeadingNav>

        {moving ? (
          <div className="booking-row owner-agenda__moving">
            <div>
              <strong>
                {moving.customerName} · {formatTimeLabel(moving.time, locale)}
              </strong>
              <span>
                {translateService(t, moving.service)}
                {specialistName(moving.specialistId)
                  ? ` · ${specialistName(moving.specialistId)}`
                  : ''}
              </span>
            </div>
            <button type="button" className="linkish" onClick={cancelMove}>
              {t('cancel')}
            </button>
          </div>
        ) : null}

        {selectedIsHoliday && dayAppointments.length === 0 ? (
          <p className="muted empty-state">{t('holidayClosedDay')}</p>
        ) : dayClosed && dayAppointments.length === 0 && !moving ? (
          <p className="muted empty-state">{t('closedDay')}</p>
        ) : selectedIsHoliday && moving ? (
          <p className="muted empty-state">{t('holidayClosedDay')}</p>
        ) : (
          <div
            className="day-timeline"
            style={{ height: timelineHeight }}
            role={moving ? 'radiogroup' : 'list'}
            aria-label={moving ? t('pickNewSlot') : t('manageAppointments')}
          >
            {hourMarks.map((mark) => (
              <div
                key={mark}
                className="day-timeline__hour"
                style={{
                  top: (mark - timelineStart) * pxPerMin,
                }}
              >
                <span>{formatTimeLabel(minutesToTime(mark), locale)}</span>
              </div>
            ))}

            {dayBreaks.map((gap: TimeWindow) => (
              <div
                key={`${gap.start}-${gap.end}`}
                className="day-timeline__break"
                style={{
                  top: (timeToMinutes(gap.start) - timelineStart) * pxPerMin,
                  height:
                    (timeToMinutes(gap.end) - timeToMinutes(gap.start)) *
                    pxPerMin,
                }}
              >
                <span>{t('lunchBreak')}</span>
              </div>
            ))}

            {dayAppointments.map((apt) => {
              const top =
                (timeToMinutes(apt.time) - timelineStart) * pxPerMin
              const height =
                (apt.durationMinutes || DEFAULT_DURATION_MINUTES) * pxPerMin
              const active = moving?.id === apt.id
              return (
                <button
                  key={apt.id}
                  type="button"
                  className={`day-timeline__busy is-mine owner-agenda__apt ${active ? 'is-active' : ''}`}
                  style={{ top, height: Math.max(height, 28) }}
                  onClick={() => startMove(apt)}
                >
                  <strong>
                    {formatTimeLabel(apt.time, locale)} · {apt.customerName}
                  </strong>
                  <span>
                    {translateService(t, apt.service)}
                    {' · '}
                    {formatDurationLabel(
                      apt.durationMinutes || DEFAULT_DURATION_MINUTES,
                      locale,
                    )}
                    {specialistName(apt.specialistId)
                      ? ` · ${specialistName(apt.specialistId)}`
                      : ''}
                  </span>
                </button>
              )
            })}

            {moving
              ? availableStarts.map((time) => {
                  const top =
                    (timeToMinutes(time) - timelineStart) * pxPerMin
                  const height = Math.max(
                    SLOT_STEP_MINUTES * pxPerMin - 2,
                    16,
                  )
                  return (
                    <button
                      key={time}
                      type="button"
                      role="radio"
                      aria-checked={false}
                      className="day-timeline__slot"
                      style={{ top, height }}
                      disabled={busy}
                      onClick={() => void confirmMove(time)}
                    >
                      <strong>{formatTimeLabel(time, locale)}</strong>
                      <span>
                        {t('freeStart')} ·{' '}
                        {formatDurationLabel(durationMinutes, locale)}
                      </span>
                    </button>
                  )
                })
              : null}
          </div>
        )}
      </section>

      {toast ? <Toast message={toast} /> : null}
    </section>
  )
}
