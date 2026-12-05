import { useEffect, useMemo, useRef, useState } from 'react'
import { getMyClosedDates, saveMyClosedDates } from '../lib/api'
import {
  addMonths,
  buildMonthGrid,
  isSameDay,
  monthLabel,
  startOfMonth,
  toDateKey,
  weekdays,
} from '../lib/calendar'
import { normalizeClosedDates } from '../lib/bookingHorizon'
import { useLocale } from '../lib/i18n'

type Props = {
  onSaved?: () => void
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

export function ClosedDaysEditor({ onSaved }: Props) {
  const { locale, t } = useLocale()
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [closed, setClosed] = useState<Set<string>>(() => new Set())
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef<{
    active: boolean
    mode: 'add' | 'remove'
    anchor: string
    base: Set<string>
  } | null>(null)
  const saveTimer = useRef<number | null>(null)
  const lastPainted = useRef<string | null>(null)

  const grid = useMemo(() => buildMonthGrid(month), [month])
  const weekdayLabels = weekdays(locale)

  useEffect(() => {
    let cancelled = false
    void getMyClosedDates()
      .then((result) => {
        if (cancelled) return
        setClosed(new Set(normalizeClosedDates(result.closedDates)))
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

  function persist(next: Set<string>) {
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      setSaving(true)
      void saveMyClosedDates([...next].sort())
        .then((result) => {
          setClosed(new Set(normalizeClosedDates(result.closedDates)))
          onSaved?.()
        })
        .catch(() => {
          /* keep local selection; owner can retry by toggling */
        })
        .finally(() => setSaving(false))
    }, 350)
  }

  function paintRange(from: string, to: string) {
    const drag = dragRef.current
    if (!drag?.active) return
    if (lastPainted.current === `${from}:${to}:${drag.mode}`) return
    lastPainted.current = `${from}:${to}:${drag.mode}`
    const next = new Set(drag.base)
    for (const key of keysInRange(from, to)) {
      if (drag.mode === 'add') next.add(key)
      else next.delete(key)
    }
    setClosed(next)
    persist(next)
  }

  function beginDrag(key: string) {
    const mode: 'add' | 'remove' = closed.has(key) ? 'remove' : 'add'
    dragRef.current = {
      active: true,
      mode,
      anchor: key,
      base: new Set(closed),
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

  return (
    <section className="panel slide-up closed-days">
      <h2>{t('vacationsClosed')}</h2>
      <p className="muted">{t('vacationsClosedHelp')}</p>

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
            const selected = closed.has(key)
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
    </section>
  )
}
