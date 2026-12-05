import { useEffect, useMemo, useRef, useState } from 'react'
import {
  getMyClosedDates,
  listAppointments,
  saveMyClosedDates,
} from '../lib/api'
import {
  addMonths,
  buildMonthGrid,
  isClosedDate,
  isSameDay,
  monthLabel,
  parseDateKey,
  startOfMonth,
  toDateKey,
  weekdays,
} from '../lib/calendar'
import {
  normalizeClosedDates,
  normalizeClosedWeekdays,
  normalizeOpenDates,
} from '../lib/bookingHorizon'
import { useLocale } from '../lib/i18n'
import type { Appointment } from '../lib/types'

type Props = {
  onSaved?: () => void
}

type ClosedState = {
  dates: Set<string>
  weekdays: Set<number>
  openDates: Set<string>
}

function keysInRange(a: string, b: string): string[] {
  const start = a < b ? a : b
  const end = a < b ? b : a
  const cursor = new Date(
    Number(start.slice(0, 4)),
    Number(start.slice(5, 7)) - 1,
    Number(start.slice(8, 10)),
  )
  const last = new Date(
    Number(end.slice(0, 4)),
    Number(end.slice(5, 7)) - 1,
    Number(end.slice(8, 10)),
  )
  const keys: string[] = []
  while (cursor <= last) {
    keys.push(toDateKey(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return keys
}

function cloneState(state: ClosedState): ClosedState {
  return {
    dates: new Set(state.dates),
    weekdays: new Set(state.weekdays),
    openDates: new Set(state.openDates),
  }
}

function applyDayClosed(
  state: ClosedState,
  key: string,
  shouldClose: boolean,
): ClosedState {
  const next = cloneState(state)
  const weekday = parseDateKey(key).getDay()
  if (shouldClose) {
    next.openDates.delete(key)
    if (!next.weekdays.has(weekday)) next.dates.add(key)
    else next.dates.delete(key)
  } else {
    next.dates.delete(key)
    if (next.weekdays.has(weekday)) next.openDates.add(key)
    else next.openDates.delete(key)
  }
  return next
}

function setWeekdayClosed(
  state: ClosedState,
  weekday: number,
  closed: boolean,
): ClosedState {
  const next = cloneState(state)
  if (closed) {
    next.weekdays.add(weekday)
    for (const key of [...next.dates]) {
      if (parseDateKey(key).getDay() === weekday) next.dates.delete(key)
    }
    for (const key of [...next.openDates]) {
      if (parseDateKey(key).getDay() === weekday) next.openDates.delete(key)
    }
  } else {
    next.weekdays.delete(weekday)
    for (const key of [...next.openDates]) {
      if (parseDateKey(key).getDay() === weekday) next.openDates.delete(key)
    }
  }
  return next
}

function policyOf(state: ClosedState) {
  return {
    dates: state.dates,
    weekdays: state.weekdays,
    openDates: state.openDates,
  }
}

function wouldNewlyCloseBookedDay(
  prev: ClosedState,
  next: ClosedState,
  appointments: Appointment[],
): boolean {
  const prevPolicy = policyOf(prev)
  const nextPolicy = policyOf(next)
  return appointments.some((apt) => {
    const wasClosed = isClosedDate(apt.date, prevPolicy)
    const willBeClosed = isClosedDate(apt.date, nextPolicy)
    return !wasClosed && willBeClosed
  })
}

export function ClosedDaysEditor({ onSaved }: Props) {
  const { locale, t } = useLocale()
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [state, setState] = useState<ClosedState>(() => ({
    dates: new Set(),
    weekdays: new Set(),
    openDates: new Set(),
  }))
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [blockSheetOpen, setBlockSheetOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef<{
    active: boolean
    mode: 'add' | 'remove'
    anchor: string
    base: ClosedState
  } | null>(null)
  const saveTimer = useRef<number | null>(null)
  const lastPainted = useRef<string | null>(null)

  const grid = useMemo(() => buildMonthGrid(month), [month])
  const weekdayLabels = weekdays(locale)

  useEffect(() => {
    let cancelled = false
    void Promise.all([getMyClosedDates(), listAppointments()])
      .then(([result, apts]) => {
        if (cancelled) return
        setState({
          dates: new Set(normalizeClosedDates(result.closedDates)),
          weekdays: new Set(normalizeClosedWeekdays(result.closedWeekdays)),
          openDates: new Set(normalizeOpenDates(result.openDates)),
        })
        setAppointments(apts.appointments)
        setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
    }
  }, [])

  function persist(next: ClosedState) {
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      setSaving(true)
      void saveMyClosedDates({
        closedDates: [...next.dates].sort(),
        closedWeekdays: [...next.weekdays].sort((a, b) => a - b),
        openDates: [...next.openDates].sort(),
      })
        .then((result) => {
          setState({
            dates: new Set(normalizeClosedDates(result.closedDates)),
            weekdays: new Set(normalizeClosedWeekdays(result.closedWeekdays)),
            openDates: new Set(normalizeOpenDates(result.openDates)),
          })
          onSaved?.()
        })
        .catch((err) => {
          const message = err instanceof Error ? err.message : ''
          if (message === 'Appointments on closed day') {
            setBlockSheetOpen(true)
          }
          void getMyClosedDates()
            .then((result) => {
              setState({
                dates: new Set(normalizeClosedDates(result.closedDates)),
                weekdays: new Set(
                  normalizeClosedWeekdays(result.closedWeekdays),
                ),
                openDates: new Set(normalizeOpenDates(result.openDates)),
              })
            })
            .catch(() => {
              /* keep local selection */
            })
        })
        .finally(() => setSaving(false))
    }, 350)
  }

  function tryApply(prev: ClosedState, next: ClosedState): boolean {
    if (wouldNewlyCloseBookedDay(prev, next, appointments)) {
      setBlockSheetOpen(true)
      return false
    }
    setState(next)
    persist(next)
    return true
  }

  function paintRange(from: string, to: string) {
    const drag = dragRef.current
    if (!drag?.active) return
    if (lastPainted.current === `${from}:${to}:${drag.mode}`) return
    lastPainted.current = `${from}:${to}:${drag.mode}`
    let next = cloneState(drag.base)
    for (const key of keysInRange(from, to)) {
      next = applyDayClosed(next, key, drag.mode === 'add')
    }
    if (wouldNewlyCloseBookedDay(drag.base, next, appointments)) {
      setBlockSheetOpen(true)
      setState(cloneState(drag.base))
      endDrag()
      return
    }
    setState(next)
    persist(next)
  }

  function beginDrag(key: string) {
    const mode: 'add' | 'remove' = isClosedDate(key, policyOf(state))
      ? 'remove'
      : 'add'
    dragRef.current = {
      active: true,
      mode,
      anchor: key,
      base: cloneState(state),
    }
    lastPainted.current = null
    setDragging(true)
    paintRange(key, key)
  }

  function extendDragFromPoint(clientX: number, clientY: number) {
    const drag = dragRef.current
    if (!drag?.active) return
    const el = document.elementFromPoint(clientX, clientY)
    const cell = el?.closest('[data-date-key]') as HTMLElement | null
    const key = cell?.dataset.dateKey
    if (!key) return
    paintRange(drag.anchor, key)
  }

  function endDrag() {
    dragRef.current = null
    lastPainted.current = null
    setDragging(false)
  }

  function toggleWeekday(weekday: number) {
    if (!loaded) return
    const next = setWeekdayClosed(
      state,
      weekday,
      !state.weekdays.has(weekday),
    )
    tryApply(state, next)
  }

  return (
    <section className="panel slide-up closed-days">
      <h2>{t('vacationsClosed')}</h2>
      <p className="muted">{t('vacationsClosedHelp')}</p>

      <div
        className="closed-days__weekdays"
        role="group"
        aria-label={t('closedWeekdaysLabel')}
      >
        {weekdayLabels.map((label, weekday) => {
          const active = state.weekdays.has(weekday)
          return (
            <button
              key={weekday}
              type="button"
              className={`chip closed-days__weekday ${active ? 'is-active' : ''}`}
              aria-pressed={active}
              disabled={!loaded}
              onClick={() => toggleWeekday(weekday)}
            >
              <span className="chip__title">{label}</span>
            </button>
          )
        })}
      </div>

      <div className="calendar__month closed-days__month">
        <div className="month-nav">
          <button
            type="button"
            className="icon-btn"
            aria-label={t('prevMonth')}
            onClick={() => setMonth((m) => addMonths(m, -1))}
          >
            ‹
          </button>
          <h2>{monthLabel(month, locale)}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('nextMonth')}
            onClick={() => setMonth((m) => addMonths(m, 1))}
          >
            ›
          </button>
        </div>

        <div className="weekday-row">
          {weekdayLabels.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>

        <div
          className={`day-grid closed-days__grid ${dragging ? 'is-dragging' : ''}`}
          onPointerDown={(e) => {
            if (!loaded || e.button !== 0) return
            const cell = (e.target as HTMLElement).closest(
              '[data-date-key]',
            ) as HTMLElement | null
            const key = cell?.dataset.dateKey
            if (!key) return
            e.preventDefault()
            e.currentTarget.setPointerCapture(e.pointerId)
            beginDrag(key)
          }}
          onPointerMove={(e) => {
            if (!dragRef.current?.active) return
            extendDragFromPoint(e.clientX, e.clientY)
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {grid.map((day, idx) => {
            if (!day) {
              return <span key={`empty-${idx}`} className="day-cell is-empty" />
            }
            const key = toDateKey(day)
            const selected = isClosedDate(key, policyOf(state))
            const today = isSameDay(day, new Date())
            return (
              <button
                key={key}
                type="button"
                data-date-key={key}
                className={[
                  'day-cell',
                  selected ? 'is-selected is-closed-mark' : '',
                  today ? 'is-today' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-pressed={selected}
                aria-label={key}
                disabled={!loaded}
                tabIndex={-1}
              >
                {day.getDate()}
              </button>
            )
          })}
        </div>
      </div>

      {saving ? <p className="muted">{t('savingClosedDays')}</p> : null}

      {blockSheetOpen ? (
        <div
          className="sheet-backdrop"
          onClick={() => setBlockSheetOpen(false)}
        >
          <div
            className="sheet"
            role="dialog"
            aria-label={t('cannotCloseBookedDayTitle')}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet__handle" />
            <h3>{t('cannotCloseBookedDayTitle')}</h3>
            <p>{t('cannotCloseBookedDayBody')}</p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setBlockSheetOpen(false)}
            >
              {t('gotIt')}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
