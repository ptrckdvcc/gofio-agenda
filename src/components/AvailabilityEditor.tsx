import { useEffect, useMemo, useRef, useState } from 'react'
import {
  buildRollingAvailabilityGrid,
  dayHoursForDate,
  freeSlotsFromDayHours,
  normalizeAvailabilityCadence,
  normalizeAvailabilityTemplate,
  setDayForDate,
  windowsFromFreeSlots,
  type AvailabilityCadence,
  type AvailabilityTemplate,
  DEFAULT_AVAILABILITY_CADENCE,
} from '../lib/availability'
import {
  isClosedDate,
  type ClosedDaysPolicy,
} from '../lib/bookingHorizon'
import {
  dayLabel,
  formatTimeLabel,
  isSameDay,
  toDateKey,
  weekdays,
} from '../lib/calendar'
import { useLocale } from '../lib/i18n'
import { type DayHours } from '../lib/openingHours'
import { SpecialistAvatar } from './SpecialistAvatar'
import {
  DEFAULT_DURATION_MINUTES,
  SLOT_STEP_MINUTES,
  intervalsOverlap,
  minutesToTime,
  timeToMinutes,
  timelinePxPerMinute,
} from '../lib/slots'
import { isDemoPath } from '../lib/demoAuth'
import {
  AVAILABILITY_STEP_OPTIONS,
  getAvailabilityStepMinutes,
  setAvailabilityStepMinutes,
  type AvailabilityStepMinutes,
} from '../lib/storage'
import { showSpecialistIdentity } from '../lib/specialists'
import type { Appointment } from '../lib/types'
import { BottomSheet } from './BottomSheet'

/**
 * Editable day span for the owner timeline.
 * 06:00–24:00 so hours through 23:00 are fully visible (not clipped).
 */
const EDITOR_START = timeToMinutes('06:00')
const EDITOR_END = 24 * 60
const BUSINESS_PX_PER_MIN = 1.8
const SPECIALIST_ROW_PX = 44
/** Extra space so the last hour label / bottom row isn’t cut by overflow. */
const TIMELINE_BOTTOM_PAD_PX = 14

const FULL_DAY_HOURS: DayHours = {
  closed: false,
  windows: [{ start: '06:00', end: '24:00' }],
}

const EMPTY_DAY_HOURS: DayHours = { closed: true, windows: [] }

export type EditorSpecialist = {
  id: string
  name: string
  color: string
  photoUrl?: string | null
  availability: AvailabilityTemplate
}

type Props = {
  businessAvailability: AvailabilityTemplate
  specialists: EditorSpecialist[]
  appointments?: Appointment[]
  /** Vacaciones / always-closed weekdays — visible struck, skipped in open-day count. */
  closedPolicy?: ClosedDaysPolicy
  /** Weekly = same weekday every week; biweekly = phase 1|2 × weekday. */
  cadence?: AvailabilityCadence
  onCadenceChange?: (next: AvailabilityCadence) => void
  onSaveBusiness: (next: AvailabilityTemplate) => Promise<void>
  onSaveSpecialist: (
    id: string,
    next: AvailabilityTemplate,
  ) => Promise<void>
  saving?: boolean
}

function appointmentOverlapsRange(
  appointments: Appointment[],
  dateKey: string,
  startTime: string,
  durationMinutes: number,
  specialistId: string | null,
): boolean {
  const start = timeToMinutes(startTime)
  const end = start + durationMinutes
  return appointments.some((apt) => {
    if (apt.date !== dateKey) return false
    if (specialistId && apt.specialistId !== specialistId) return false
    const aptStart = timeToMinutes(apt.time)
    const aptEnd =
      aptStart + (apt.durationMinutes || DEFAULT_DURATION_MINUTES)
    return intervalsOverlap(start, end, aptStart, aptEnd)
  })
}

function dayHasAppointment(
  appointments: Appointment[],
  dateKey: string,
  specialistId: string | null,
): boolean {
  return appointments.some((apt) => {
    if (apt.date !== dateKey) return false
    if (specialistId) return apt.specialistId === specialistId
    return true
  })
}

function dayFromTemplate(
  template: AvailabilityTemplate,
  date: Date,
  cadence: AvailabilityCadence,
): DayHours {
  return dayHoursForDate(
    normalizeAvailabilityTemplate(template),
    date,
    cadence,
  )
}

function freeSetFor(
  template: AvailabilityTemplate,
  date: Date,
  cadence: AvailabilityCadence,
): Set<string> {
  return new Set(
    freeSlotsFromDayHours(dayFromTemplate(template, date, cadence)),
  )
}

/** 15-min starts covered by a coarser grid step starting at `time`. */
function subSlotsForStep(time: string, stepMinutes: number): string[] {
  const start = timeToMinutes(time)
  const times: string[] = []
  for (let m = start; m < start + stepMinutes && m < EDITOR_END; m += 15) {
    times.push(minutesToTime(m))
  }
  return times
}

function rangeIsFree(free: Set<string>, time: string, stepMinutes: number) {
  const parts = subSlotsForStep(time, stepMinutes)
  return parts.length > 0 && parts.every((slot) => free.has(slot))
}

function withToggledRange(
  template: AvailabilityTemplate,
  date: Date,
  time: string,
  stepMinutes: number,
  enabled: boolean,
  cadence: AvailabilityCadence,
): AvailabilityTemplate {
  const normalized = normalizeAvailabilityTemplate(template)
  const free = freeSetFor(normalized, date, cadence)
  for (const slot of subSlotsForStep(time, stepMinutes)) {
    if (enabled) free.add(slot)
    else free.delete(slot)
  }
  const windows = windowsFromFreeSlots([...free])
  const day: DayHours =
    windows.length === 0
      ? EMPTY_DAY_HOURS
      : { closed: false, windows }
  return setDayForDate(normalized, date, day, cadence)
}

function withDayHours(
  template: AvailabilityTemplate,
  date: Date,
  day: DayHours,
  cadence: AvailabilityCadence,
): AvailabilityTemplate {
  const normalized = normalizeAvailabilityTemplate(template)
  return setDayForDate(normalized, date, day, cadence)
}

function firstOpenDay(
  days: (Date | null)[],
  closed?: ClosedDaysPolicy,
): Date | null {
  for (const day of days) {
    if (!day) continue
    if (closed && isClosedDate(day, closed)) continue
    return day
  }
  return null
}

export function AvailabilityEditor({
  businessAvailability,
  specialists,
  appointments = [],
  closedPolicy,
  cadence = DEFAULT_AVAILABILITY_CADENCE,
  onCadenceChange,
  onSaveBusiness,
  onSaveSpecialist,
  saving = false,
}: Props) {
  const { locale, t } = useLocale()
  const multi = specialists.length > 0
  const showSpecialistNames = showSpecialistIdentity(specialists.length)
  const soleSpecialist = specialists.length === 1 ? specialists[0] : null
  const resolvedCadence = normalizeAvailabilityCadence(cadence)
  const [today] = useState(() => new Date())
  const grid = useMemo(
    () => buildRollingAvailabilityGrid(today, closedPolicy),
    [today, closedPolicy],
  )
  const weekdayLabels = weekdays(locale)
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const selectedKey = toDateKey(selectedDate)
  const selectedIsHoliday =
    Boolean(closedPolicy) && isClosedDate(selectedDate, closedPolicy!)
  const demoEditor = isDemoPath()
  const [stepMinutes, setStepMinutes] = useState<AvailabilityStepMinutes>(
    () => getAvailabilityStepMinutes(demoEditor),
  )
  const [blockSheetOpen, setBlockSheetOpen] = useState(false)
  const [pendingCadence, setPendingCadence] =
    useState<AvailabilityCadence | null>(null)

  function showBookedBlockPopup() {
    setBlockSheetOpen(true)
  }

  function requestCadenceChange(next: AvailabilityCadence) {
    const resolved = normalizeAvailabilityCadence(next)
    if (!onCadenceChange || resolved === resolvedCadence || saving) return
    setPendingCadence(resolved)
  }

  function confirmPendingCadence() {
    if (!pendingCadence || !onCadenceChange) return
    const next = pendingCadence
    setPendingCadence(null)
    onCadenceChange(next)
  }

  const businessTemplate = useMemo(
    () => normalizeAvailabilityTemplate(businessAvailability),
    [businessAvailability],
  )
  // Keep the latest draft while a save is in flight so rapid slot taps
  // accumulate instead of each tap rewriting the day from a stale template.
  const specialistsDraftRef = useRef(specialists)
  const businessDraftRef = useRef(businessAvailability)
  const draftDirtyRef = useRef(false)

  useEffect(() => {
    if (draftDirtyRef.current) return
    specialistsDraftRef.current = specialists
    businessDraftRef.current = businessAvailability
  }, [specialists, businessAvailability])

  useEffect(() => {
    if (saving) return
    draftDirtyRef.current = false
    specialistsDraftRef.current = specialists
    businessDraftRef.current = businessAvailability
  }, [saving, specialists, businessAvailability])

  const businessDay = useMemo(
    () => dayFromTemplate(businessTemplate, selectedDate, resolvedCadence),
    [businessTemplate, selectedDate, resolvedCadence],
  )
  const businessFree = useMemo(
    () => freeSetFor(businessTemplate, selectedDate, resolvedCadence),
    [businessTemplate, selectedDate, resolvedCadence],
  )

  const specialistFreeMaps = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const item of specialists) {
      map.set(
        item.id,
        freeSetFor(item.availability, selectedDate, resolvedCadence),
      )
    }
    return map
  }, [specialists, selectedDate, resolvedCadence])

  const specialistRowPx = showSpecialistNames
    ? Math.max(
        SPECIALIST_ROW_PX,
        30 + Math.ceil(specialists.length / 2) * 26,
      )
    : SPECIALIST_ROW_PX
  // 15-min keeps full density; 30/60 compress with a readable hour floor.
  const basePxPerMin = showSpecialistNames
    ? specialistRowPx / SLOT_STEP_MINUTES
    : BUSINESS_PX_PER_MIN
  const pxPerMin = timelinePxPerMinute(basePxPerMin, stepMinutes)
  const timelineHeight =
    (EDITOR_END - EDITOR_START) * pxPerMin + TIMELINE_BOTTOM_PAD_PX
  const slotRowMinPx = showSpecialistNames
    ? Math.round(specialistRowPx * 0.9)
    : 16

  const hourMarks = useMemo(() => {
    const marks: number[] = []
    for (let m = EDITOR_START; m < EDITOR_END; m += 60) marks.push(m)
    return marks
  }, [])

  const slotTimes = useMemo(() => {
    const times: string[] = []
    for (let m = EDITOR_START; m < EDITOR_END; m += stepMinutes) {
      times.push(minutesToTime(m))
    }
    return times
  }, [stepMinutes])

  const dayAppointments = useMemo(
    () =>
      appointments
        .filter((apt) => apt.date === selectedKey)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [appointments, selectedKey],
  )

  const specialistColorById = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of specialists) map.set(item.id, item.color)
    return map
  }, [specialists])

  function chooseStep(next: AvailabilityStepMinutes) {
    setStepMinutes(next)
    setAvailabilityStepMinutes(next, demoEditor)
  }

  function dayCellClosed(day: Date): boolean {
    if (!multi) {
      const hours = dayFromTemplate(businessTemplate, day, resolvedCadence)
      return hours.closed || hours.windows.length === 0
    }
    return specialists.every((item) => {
      const hours = dayFromTemplate(
        item.availability,
        day,
        resolvedCadence,
      )
      return hours.closed || hours.windows.length === 0
    })
  }

  async function toggleBusinessSlot(time: string) {
    const template = normalizeAvailabilityTemplate(businessDraftRef.current)
    const free = freeSetFor(template, selectedDate, resolvedCadence)
    const enabled = !rangeIsFree(free, time, stepMinutes)
    if (
      !enabled &&
      appointmentOverlapsRange(
        appointments,
        selectedKey,
        time,
        stepMinutes,
        null,
      )
    ) {
      showBookedBlockPopup()
      return
    }
    const next = withToggledRange(
      template,
      selectedDate,
      time,
      stepMinutes,
      enabled,
      resolvedCadence,
    )
    businessDraftRef.current = next
    draftDirtyRef.current = true
    await onSaveBusiness(next)
  }

  async function toggleSpecialistSlot(specialistId: string, time: string) {
    const item = specialistsDraftRef.current.find((s) => s.id === specialistId)
    if (!item) return
    const free = freeSetFor(
      item.availability,
      selectedDate,
      resolvedCadence,
    )
    const enabled = !rangeIsFree(free, time, stepMinutes)
    if (
      !enabled &&
      appointmentOverlapsRange(
        appointments,
        selectedKey,
        time,
        stepMinutes,
        specialistId,
      )
    ) {
      showBookedBlockPopup()
      return
    }
    const next = withToggledRange(
      item.availability,
      selectedDate,
      time,
      stepMinutes,
      enabled,
      resolvedCadence,
    )
    specialistsDraftRef.current = specialistsDraftRef.current.map((row) =>
      row.id === specialistId ? { ...row, availability: next } : row,
    )
    draftDirtyRef.current = true
    await onSaveSpecialist(specialistId, next)
  }

  async function setBusinessFullDay(available: boolean) {
    if (
      !available &&
      dayHasAppointment(appointments, selectedKey, null)
    ) {
      showBookedBlockPopup()
      return
    }
    const next = withDayHours(
      normalizeAvailabilityTemplate(businessDraftRef.current),
      selectedDate,
      available ? FULL_DAY_HOURS : EMPTY_DAY_HOURS,
      resolvedCadence,
    )
    businessDraftRef.current = next
    draftDirtyRef.current = true
    await onSaveBusiness(next)
  }

  async function setSpecialistFullDay(specialistId: string, available: boolean) {
    const item = specialistsDraftRef.current.find((s) => s.id === specialistId)
    if (!item) return
    if (
      !available &&
      dayHasAppointment(appointments, selectedKey, specialistId)
    ) {
      showBookedBlockPopup()
      return
    }
    const next = withDayHours(
      item.availability,
      selectedDate,
      available ? FULL_DAY_HOURS : EMPTY_DAY_HOURS,
      resolvedCadence,
    )
    specialistsDraftRef.current = specialistsDraftRef.current.map((row) =>
      row.id === specialistId ? { ...row, availability: next } : row,
    )
    draftDirtyRef.current = true
    await onSaveSpecialist(specialistId, next)
  }

  useEffect(() => {
    const key = toDateKey(selectedDate)
    const inWindow = grid.some((day) => day && toDateKey(day) === key)
    const holiday =
      Boolean(closedPolicy) && isClosedDate(selectedDate, closedPolicy!)
    if (!inWindow || holiday) {
      const next = firstOpenDay(grid, closedPolicy)
      if (next && !isSameDay(next, selectedDate)) setSelectedDate(next)
    }
  }, [grid, selectedDate, closedPolicy])

  const stepLabel = (step: AvailabilityStepMinutes) => {
    if (step === 15) return t('availabilityStep15')
    if (step === 30) return t('availabilityStep30')
    return t('availabilityStep60')
  }

  const businessFull =
    !businessDay.closed &&
    slotTimes.every((time) => rangeIsFree(businessFree, time, stepMinutes))
  const soleSpecialistFull = soleSpecialist
    ? !dayFromTemplate(
        soleSpecialist.availability,
        selectedDate,
        resolvedCadence,
      ).closed &&
      slotTimes.every((time) =>
        rangeIsFree(
          specialistFreeMaps.get(soleSpecialist.id) ?? new Set<string>(),
          time,
          stepMinutes,
        ),
      )
    : false
  const editorFull = soleSpecialist ? soleSpecialistFull : businessFull

  const cadenceHelp =
    resolvedCadence === 'weekly'
      ? t('availabilityCadenceHelpWeekly')
      : t('availabilityCadenceHelpBiweekly')

  return (
    <div className="availability-editor">
      <div className="availability-cadence">
        <div
          className="availability-step"
          role="group"
          aria-label={t('availabilityCadence')}
        >
          <button
            type="button"
            className={`chip ${resolvedCadence === 'weekly' ? 'is-active' : ''}`}
            aria-pressed={resolvedCadence === 'weekly'}
            disabled={saving || !onCadenceChange}
            onClick={() => requestCadenceChange('weekly')}
          >
            <span className="chip__title">{t('availabilityCadenceWeekly')}</span>
          </button>
          <button
            type="button"
            className={`chip ${resolvedCadence === 'biweekly' ? 'is-active' : ''}`}
            aria-pressed={resolvedCadence === 'biweekly'}
            disabled={saving || !onCadenceChange}
            onClick={() => requestCadenceChange('biweekly')}
          >
            <span className="chip__title">
              {t('availabilityCadenceBiweekly')}
            </span>
          </button>
        </div>
        <p className="muted availability-cadence__help">{cadenceHelp}</p>
      </div>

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
            const holiday =
              Boolean(closedPolicy) && isClosedDate(day, closedPolicy!)
            const selected = !holiday && isSameDay(day, selectedDate)
            const isToday = isSameDay(day, today)
            const emptySlots = !holiday && dayCellClosed(day)
            return (
              <button
                key={key}
                type="button"
                className={[
                  'day-cell',
                  selected ? 'is-selected' : '',
                  isToday ? 'is-today' : '',
                  holiday ? 'is-closed-mark' : '',
                  emptySlots ? 'is-closed-day' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-disabled={holiday}
                tabIndex={holiday ? -1 : undefined}
                onClick={() => {
                  if (holiday) return
                  setSelectedDate(day)
                }}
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
          {selectedIsHoliday ? (
            <p className="muted">{t('availabilityDayClosed')}</p>
          ) : null}
        </div>

        {selectedIsHoliday ? null : (
        <>
        <div
          className="availability-step"
          role="group"
          aria-label={t('availabilityStep')}
        >
          {AVAILABILITY_STEP_OPTIONS.map((step) => (
            <button
              key={step}
              type="button"
              className={`chip ${stepMinutes === step ? 'is-active' : ''}`}
              aria-pressed={stepMinutes === step}
              onClick={() => chooseStep(step)}
            >
              <span className="chip__title">{stepLabel(step)}</span>
            </button>
          ))}
        </div>

        {showSpecialistNames ? (
          <div className="availability-legend" aria-label={t('specialists')}>
            {specialists.map((item) => {
              const free = specialistFreeMaps.get(item.id) ?? new Set<string>()
              const full =
                !dayFromTemplate(
                  item.availability,
                  selectedDate,
                  resolvedCadence,
                ).closed &&
                slotTimes.every((time) =>
                  rangeIsFree(free, time, stepMinutes),
                )
              return (
                <div key={item.id} className="availability-legend__row">
                  <span className="availability-legend__item">
                    <SpecialistAvatar
                      name={item.name}
                      photoUrl={item.photoUrl}
                      colorIndex={specialists.indexOf(item)}
                      size="xs"
                    />
                    {item.name}
                  </span>
                  <button
                    type="button"
                    className={`day-full-toggle ${full ? 'is-on' : 'is-off'}`}
                    style={
                      full
                        ? {
                            background: item.color,
                            borderColor: item.color,
                          }
                        : {
                            color: item.color,
                            borderColor: item.color,
                          }
                    }
                    aria-pressed={full}
                    onClick={() =>
                      void setSpecialistFullDay(item.id, !full)
                    }
                  >
                    {t('fullDay')}
                  </button>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="availability-editor__actions">
            <button
              type="button"
              className={`day-full-toggle day-full-toggle--business ${
                editorFull ? 'is-on' : 'is-off'
              }`}
              aria-pressed={editorFull}
              onClick={() => {
                if (soleSpecialist) {
                  void setSpecialistFullDay(soleSpecialist.id, !soleSpecialistFull)
                  return
                }
                void setBusinessFullDay(!businessFull)
              }}
            >
              {t('fullDay')}
            </button>
          </div>
        )}

        <div
          className={`day-timeline day-timeline--editor ${showSpecialistNames ? 'day-timeline--specialists' : ''}`}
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

          {dayAppointments.map((apt) => {
            const top = (timeToMinutes(apt.time) - EDITOR_START) * pxPerMin
            const height = Math.max(
              (apt.durationMinutes || DEFAULT_DURATION_MINUTES) * pxPerMin,
              28,
            )
            const color =
              (apt.specialistId &&
                specialistColorById.get(apt.specialistId)) ||
              'var(--brand)'
            const specialist = showSpecialistNames
              ? specialists.find((s) => s.id === apt.specialistId)
              : null
            const specialistLabel = specialist?.name ?? null
            return (
              <div
                key={apt.id}
                className="availability-editor__apt"
                style={{
                  top,
                  height,
                  borderColor: color,
                  background: `color-mix(in srgb, ${color} 22%, white)`,
                }}
                title={
                  specialistLabel
                    ? `${apt.customerName} · ${specialistLabel}`
                    : apt.customerName
                }
              >
                <strong>
                  {formatTimeLabel(apt.time, locale)} · {apt.customerName}
                </strong>
                {specialist ? (
                  <span className="specialist-inline">
                    <SpecialistAvatar
                      name={specialist.name}
                      photoUrl={specialist.photoUrl}
                      colorIndex={Math.max(
                        0,
                        specialists.findIndex((s) => s.id === specialist.id),
                      )}
                      size="xs"
                    />
                    <span className="specialist-inline__name">
                      {specialist.name}
                    </span>
                  </span>
                ) : null}
              </div>
            )
          })}

          {slotTimes.map((time) => {
            const top = (timeToMinutes(time) - EDITOR_START) * pxPerMin
            const height = Math.max(pxPerMin * stepMinutes - 2, slotRowMinPx)

            if (!showSpecialistNames) {
              const free = soleSpecialist
                ? rangeIsFree(
                    specialistFreeMaps.get(soleSpecialist.id) ?? new Set(),
                    time,
                    stepMinutes,
                  )
                : !businessDay.closed &&
                  rangeIsFree(businessFree, time, stepMinutes)
              return (
                <button
                  key={`${selectedKey}-${time}-${stepMinutes}`}
                  type="button"
                  className={`day-timeline__slot ${free ? 'is-free' : 'is-blocked'}`}
                  style={{ top, height }}
                  aria-pressed={free}
                  onClick={() =>
                    void (soleSpecialist
                      ? toggleSpecialistSlot(soleSpecialist.id, time)
                      : toggleBusinessSlot(time))
                  }
                >
                  <strong>{formatTimeLabel(time, locale)}</strong>
                  <span>{free ? t('freeStart') : t('blockedSlot')}</span>
                </button>
              )
            }

            return (
              <div
                key={`${selectedKey}-${time}-${stepMinutes}`}
                className="day-timeline__multi-slot"
                style={{ top, height }}
              >
                <strong className="day-timeline__multi-time">
                  {formatTimeLabel(time, locale)}
                </strong>
                <div className="day-timeline__multi-toggles" role="group">
                  {specialists.map((item) => {
                    const free = rangeIsFree(
                      specialistFreeMaps.get(item.id) ?? new Set(),
                      time,
                      stepMinutes,
                    )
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
                        <SpecialistAvatar
                          name={item.name}
                          photoUrl={item.photoUrl}
                          colorIndex={specialists.indexOf(item)}
                          size="xs"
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
        </>
        )}
      </section>

      <BottomSheet
        open={blockSheetOpen}
        onDismiss={() => setBlockSheetOpen(false)}
        ariaLabel={t('cannotRemoveBookedAvailabilityTitle')}
      >
        <h3>{t('cannotRemoveBookedAvailabilityTitle')}</h3>
        <p>{t('cannotRemoveBookedAvailabilityBody')}</p>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => setBlockSheetOpen(false)}
        >
          {t('gotIt')}
        </button>
      </BottomSheet>

      <BottomSheet
        open={Boolean(pendingCadence)}
        onDismiss={() => setPendingCadence(null)}
        ariaLabel={
          pendingCadence === 'weekly'
            ? t('confirmCadenceWeeklyTitle')
            : t('confirmCadenceBiweeklyTitle')
        }
      >
        <h3>
          {pendingCadence === 'weekly'
            ? t('confirmCadenceWeeklyTitle')
            : t('confirmCadenceBiweeklyTitle')}
        </h3>
        <p>
          {pendingCadence === 'weekly'
            ? t('confirmCadenceWeeklyBody')
            : t('confirmCadenceBiweeklyBody')}
        </p>
        <button
          type="button"
          className="btn btn--primary"
          disabled={saving}
          onClick={confirmPendingCadence}
        >
          {pendingCadence === 'weekly'
            ? t('confirmCadenceWeeklyAction')
            : t('confirmCadenceBiweeklyAction')}
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => setPendingCadence(null)}
        >
          {t('notNow')}
        </button>
      </BottomSheet>
    </div>
  )
}
