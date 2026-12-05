import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useLocale, type MessageKey } from '../lib/i18n'
import {
  normalizeOpeningHours,
  spanAndPausesFromWindows,
  timeSelectOptions,
  timeToMinutes,
  windowsFromSpanAndPauses,
  type DayHours,
  type OpeningHours,
  type TimeWindow,
} from '../lib/openingHours'

const WEEKDAY_KEYS: MessageKey[] = [
  'weekdaySun',
  'weekdayMon',
  'weekdayTue',
  'weekdayWed',
  'weekdayThu',
  'weekdayFri',
  'weekdaySat',
]

type DayDraft = {
  closed: boolean
  openStart: string
  openEnd: string
  pauses: TimeWindow[]
}

function dayToDraft(day: DayHours): DayDraft {
  if (day.closed) {
    return {
      closed: true,
      openStart: '09:00',
      openEnd: '18:00',
      pauses: [{ start: '12:00', end: '13:00' }],
    }
  }
  const span = spanAndPausesFromWindows(day.windows)
  return {
    closed: false,
    openStart: span.openStart,
    openEnd: span.openEnd,
    pauses: span.pauses,
  }
}

function draftToDay(draft: DayDraft): DayHours {
  if (draft.closed) return { closed: true, windows: [] }
  return {
    closed: false,
    windows: windowsFromSpanAndPauses(
      draft.openStart,
      draft.openEnd,
      draft.pauses,
    ),
  }
}

function isDraftValid(draft: DayDraft): boolean {
  if (draft.closed) return true
  if (timeToMinutes(draft.openStart) >= timeToMinutes(draft.openEnd)) {
    return false
  }
  const spanStart = timeToMinutes(draft.openStart)
  const spanEnd = timeToMinutes(draft.openEnd)
  let prevEnd = spanStart
  for (const pause of draft.pauses) {
    const start = timeToMinutes(pause.start)
    const end = timeToMinutes(pause.end)
    if (start >= end) return false
    if (start < prevEnd || end > spanEnd) return false
    prevEnd = end
  }
  return true
}

type Props = {
  value: OpeningHours
  onSave: (hours: OpeningHours) => Promise<void>
}

export function OpeningHoursEditor({ value, onSave }: Props) {
  const { t } = useLocale()
  const timeOptions = useMemo(() => timeSelectOptions(), [])
  const initial = normalizeOpeningHours(value)
  const [mode, setMode] = useState<'week' | 'daily'>(initial.mode)
  const [weekDraft, setWeekDraft] = useState<DayDraft>(() =>
    dayToDraft(initial.week),
  )
  const [dayDrafts, setDayDrafts] = useState<Record<string, DayDraft>>(() => {
    const next: Record<string, DayDraft> = {}
    for (let d = 0; d <= 6; d += 1) {
      const key = String(d)
      next[key] = dayToDraft(initial.days[key] ?? initial.week)
    }
    return next
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function switchMode(next: 'week' | 'daily') {
    setMode(next)
    setError('')
    if (next === 'daily') {
      setDayDrafts((prev) => {
        const seeded: Record<string, DayDraft> = {}
        for (let d = 0; d <= 6; d += 1) {
          const key = String(d)
          seeded[key] = prev[key] ?? { ...weekDraft, pauses: [...weekDraft.pauses] }
        }
        return seeded
      })
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (mode === 'week') {
      if (!isDraftValid(weekDraft)) {
        setError(t('hoursInvalid'))
        return
      }
    } else {
      for (let d = 0; d <= 6; d += 1) {
        if (!isDraftValid(dayDrafts[String(d)])) {
          setError(t('hoursInvalid'))
          return
        }
      }
    }

    const week = draftToDay(weekDraft)
    const days: Record<string, DayHours> = {}
    for (let d = 0; d <= 6; d += 1) {
      days[String(d)] = draftToDay(dayDrafts[String(d)])
    }
    const payload = normalizeOpeningHours({ mode, week, days })
    setSaving(true)
    setError('')
    try {
      await onSave(payload)
    } catch {
      setError(t('hoursInvalid'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="hours-editor" onSubmit={(e) => void handleSave(e)}>
      <div className="hours-mode" role="group" aria-label={t('openingHours')}>
        <button
          type="button"
          className={`hours-mode__btn ${mode === 'week' ? 'is-active' : ''}`}
          onClick={() => switchMode('week')}
        >
          {t('hoursSameWeek')}
        </button>
        <button
          type="button"
          className={`hours-mode__btn ${mode === 'daily' ? 'is-active' : ''}`}
          onClick={() => switchMode('daily')}
        >
          {t('hoursPerDay')}
        </button>
      </div>

      {mode === 'week' ? (
        <DayDraftFields
          draft={weekDraft}
          timeOptions={timeOptions}
          onChange={setWeekDraft}
          showClosed={false}
        />
      ) : (
        <div className="hours-days">
          {WEEKDAY_KEYS.map((labelKey, index) => {
            const key = String(index)
            return (
              <div key={key} className="hours-day">
                <div className="hours-day__title">
                  <strong>{t(labelKey)}</strong>
                  <label className="hours-closed">
                    <input
                      type="checkbox"
                      checked={dayDrafts[key]?.closed ?? false}
                      onChange={(e) =>
                        setDayDrafts((prev) => ({
                          ...prev,
                          [key]: {
                            ...prev[key],
                            closed: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>{t('dayClosed')}</span>
                  </label>
                </div>
                <DayDraftFields
                  draft={dayDrafts[key]}
                  timeOptions={timeOptions}
                  showClosed={false}
                  disabled={dayDrafts[key]?.closed}
                  onChange={(next) =>
                    setDayDrafts((prev) => ({ ...prev, [key]: next }))
                  }
                />
              </div>
            )
          })}
        </div>
      )}

      {error ? <p className="form-error">{error}</p> : null}
      <button
        type="submit"
        className="btn btn--primary"
        disabled={saving}
      >
        {t('saveOpeningHours')}
      </button>
    </form>
  )
}

type DayFieldsProps = {
  draft: DayDraft
  timeOptions: string[]
  onChange: (next: DayDraft) => void
  showClosed: boolean
  disabled?: boolean
}

function DayDraftFields({
  draft,
  timeOptions,
  onChange,
  showClosed,
  disabled = false,
}: DayFieldsProps) {
  const { t } = useLocale()

  function setPause(index: number, patch: Partial<TimeWindow>) {
    const pauses = draft.pauses.map((pause, i) =>
      i === index ? { ...pause, ...patch } : pause,
    )
    onChange({ ...draft, pauses })
  }

  function addPause() {
    if (draft.pauses.length >= 3) return
    const mid = Math.floor(
      (timeToMinutes(draft.openStart) + timeToMinutes(draft.openEnd)) / 2,
    )
    const start = Math.min(mid, timeToMinutes(draft.openEnd) - 30)
    const end = Math.min(start + 30, timeToMinutes(draft.openEnd))
    const hh = (n: number) =>
      `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
    onChange({
      ...draft,
      pauses: [...draft.pauses, { start: hh(start), end: hh(end) }],
    })
  }

  function removePause(index: number) {
    onChange({
      ...draft,
      pauses: draft.pauses.filter((_, i) => i !== index),
    })
  }

  return (
    <div className={`hours-day-fields ${disabled ? 'is-disabled' : ''}`}>
      {showClosed ? (
        <label className="hours-closed">
          <input
            type="checkbox"
            checked={draft.closed}
            disabled={disabled}
            onChange={(e) => onChange({ ...draft, closed: e.target.checked })}
          />
          <span>{t('dayClosed')}</span>
        </label>
      ) : null}

      <div className="hours-row">
        <label className="field">
          <span>{t('hoursOpenFrom')}</span>
          <select
            value={draft.openStart}
            disabled={disabled || draft.closed}
            onChange={(e) => onChange({ ...draft, openStart: e.target.value })}
          >
            {timeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('hoursOpenTo')}</span>
          <select
            value={draft.openEnd}
            disabled={disabled || draft.closed}
            onChange={(e) => onChange({ ...draft, openEnd: e.target.value })}
          >
            {timeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      {draft.pauses.map((pause, index) => (
        <div key={index} className="hours-pause">
          <div className="hours-pause__head">
            <strong>{t('hoursPause', { n: String(index + 1) })}</strong>
            <button
              type="button"
              className="linkish linkish--danger"
              disabled={disabled || draft.closed}
              onClick={() => removePause(index)}
            >
              {t('hoursRemovePause')}
            </button>
          </div>
          <div className="hours-row">
            <label className="field">
              <span>{t('hoursPauseFrom')}</span>
              <select
                value={pause.start}
                disabled={disabled || draft.closed}
                onChange={(e) => setPause(index, { start: e.target.value })}
              >
                {timeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('hoursPauseTo')}</span>
              <select
                value={pause.end}
                disabled={disabled || draft.closed}
                onChange={(e) => setPause(index, { end: e.target.value })}
              >
                {timeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      ))}

      {draft.pauses.length < 3 && !draft.closed ? (
        <button
          type="button"
          className="linkish"
          disabled={disabled}
          onClick={addPause}
        >
          {t('hoursAddPause')}
        </button>
      ) : draft.pauses.length >= 3 ? (
        <p className="muted">{t('hoursMaxPauses')}</p>
      ) : null}
    </div>
  )
}
