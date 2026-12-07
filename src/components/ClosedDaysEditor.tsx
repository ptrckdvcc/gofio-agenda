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

function stateFromPayload(result: {
  closedDates: string[]
  closedWeekdays: number[]
  openDates: string[]
}): ClosedState {
  return {
    dates: new Set(normalizeClosedDates(result.closedDates)),
    weekdays: new Set(normalizeClosedWeekdays(result.closedWeekdays)),
    openDates: new Set(normalizeOpenDates(result.openDates)),
  }
}

function serializeState(state: ClosedState): string {
  return JSON.stringify({
    closedDates: [...state.dates].sort(),
    closedWeekdays: [...state.weekdays].sort((a, b) => a - b),
    openDates: [...state.openDates].sort(),
  })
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
  /** Latest intended selection — source of truth while editing. */
  const latestRef = useRef<ClosedState>({
    dates: new Set(),
    weekdays: new Set(),
    openDates: new Set(),
  })
  const saveInFlight = useRef(false)
  const saveQueued = useRef(false)
  const onSavedRef = useRef(onSaved)

  const grid = useMemo(() => buildMonthGrid(month), [month])
  const weekdayLabels = weekdays(locale)

  useEffect(() => {
    onSavedRef.current = onSaved
  }, [onSaved])

  useEffect(() => {
    let cancelled = false
    void Promise.all([getMyClosedDates(), listAppointments()])
      .then(([result, apts]) => {
        if (cancelled) return
        const next = stateFromPayload(result)
        latestRef.current = next
        setState(next)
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

  function commitLocal(next: ClosedState) {
    latestRef.current = next
    setState(next)
  }

  async function flushSave() {
    if (saveInFlight.current) {
      saveQueued.current = true
      return
    }

    saveInFlight.current = true
    setSaving(true)

    try {
      do {
        saveQueued.current = false
        const payload = cloneState(latestRef.current)
        const fingerprint = serializeState(payload)

        try {
          const result = await saveMyClosedDates({
            closedDates: [...payload.dates].sort(),
            closedWeekdays: [...payload.weekdays].sort((a, b) => a - b),
            openDates: [...payload.openDates].sort(),
          })

          // Stale response: user kept editing — keep optimistic UI and loop.
          if (serializeState(latestRef.current) !== fingerprint) {
            saveQueued.current = true
            continue
          }

          const synced = stateFromPayload(result)
          latestRef.current = synced
          setState(synced)
          onSavedRef.current?.()
        } catch (err) {
          const message = err instanceof Error ? err.message : ''
          if (message === 'Appointments on closed day') {
            setBlockSheetOpen(true)
          }
          try {
            const result = await getMyClosedDates()
            const reverted = stateFromPayload(result)
            latestRef.current = reverted
            setState(reverted)
          } catch {
            /* keep local selection */
          }
          saveQueued.current = false
        }
      } while (saveQueued.current)
    } finally {
      saveInFlight.current = false
      setSaving(false)
      // A persist() may have queued while we were clearing the flag.
      if (saveQueued.current) {
        saveQueued.current = false
        void flushSave()
      }
    }
  }

  function persist() {
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      void flushSave()
    }, 350)
  }

  function tryApply(prev: ClosedState, next: ClosedState): boolean {
    if (wouldNewlyCloseBookedDay(prev, next, appointments)) {
      setBlockSheetOpen(true)
      return false
    }
    commitLocal(next)
    persist()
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
      commitLocal(cloneState(drag.base))
      endDrag()
      return
    }
    commitLocal(next)
    persist()
  }

  function beginDrag(key: string) {
    const current = latestRef.current
    const mode: 'add' | 'remove' = isClosedDate(key, policyOf(current))
      ? 'remove'
      : 'add'
    dragRef.current = {
      active: true,
      mode,
      anchor: key,
      base: cloneState(current),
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
    const current = latestRef.current
    const next = setWeekdayClosed(
      current,
      weekday,
      !current.weekdays.has(weekday),
    )
    tryApply(current, next)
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
              className={`chip closed-days__weekday ${active ? 'is-closed' : ''}`}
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
            const closed = isClosedDate(key, policyOf(state))
            const today = isSameDay(day, new Date())
            return (
              <button
                key={key}
                type="button"
                data-date-key={key}
                className={[
                  'day-cell',
                  closed ? 'is-closed-mark' : '',
                  today ? 'is-today' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-pressed={closed}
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
