import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createAppointment,
  deleteAppointment,
  deleteCustomerAccount,
  listAppointments,
  listBusinessAvailability,
  updateCustomerName,
  type PublicBusiness,
} from '../lib/api'
import type { PendingBooking } from '../lib/booking'
import {
  SLOT_TIMES,
  buildMonthGrid,
  dayLabel,
  formatTimeLabel,
  isBeforeToday,
  isSameDay,
  monthLabel,
  addMonths,
  toDateKey,
  weekdays,
} from '../lib/calendar'
import { translateService, useLocale } from '../lib/i18n'
import type { Appointment, Session } from '../lib/types'

type Props = {
  session: Session | null
  business: PublicBusiness
  pendingBooking?: PendingBooking | null
  onClearPendingBooking?: () => void
  onNeedAuth: (pending: PendingBooking) => void
  onOpenCustomerLogin: () => void
  onOpenOwnerLogin: () => void
  onLogout: () => void
  onSessionUpdate: (token: string, session: Session) => void
  onAccountDeleted: () => void
}

function parseDateKey(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function BookingCalendar({
  session,
  business,
  pendingBooking = null,
  onClearPendingBooking,
  onNeedAuth,
  onOpenCustomerLogin,
  onOpenOwnerLogin,
  onLogout,
  onSessionUpdate,
  onAccountDeleted,
}: Props) {
  const { locale, t } = useLocale()
  const [month, setMonth] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [service, setService] = useState(business.services[0] ?? 'initial')
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [busySlots, setBusySlots] = useState<{ date: string; time: string }[]>(
    [],
  )
  const [toast, setToast] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(session?.name ?? '')
  const [nameError, setNameError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const pendingHandled = useRef<string | null>(null)

  const grid = useMemo(() => buildMonthGrid(month), [month])
  const selectedKey = toDateKey(selectedDate)
  const weekdayLabels = weekdays(locale)
  const isGuest = !session
  const todayKey = toDateKey(new Date())

  const takenTimes = useMemo(() => {
    return new Set(
      busySlots.filter((a) => a.date === selectedKey).map((a) => a.time),
    )
  }, [busySlots, selectedKey])

  const upcomingAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date >= todayKey)
        .sort((a, b) =>
          a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date),
        ),
    [appointments, todayKey],
  )
  const existingAppointment = upcomingAppointments[0] ?? null
  const hasExistingBooking = Boolean(existingAppointment)
  const myOnDay = appointments.filter((a) => a.date === selectedKey)

  async function refresh() {
    const availability = await listBusinessAvailability(business.id)
    setBusySlots(availability.slots)
    if (session) {
      const mine = await listAppointments()
      setAppointments(mine.appointments)
      return mine.appointments
    }
    setAppointments([])
    return [] as Appointment[]
  }

  useEffect(() => {
    void refresh().catch(() => {
      setAppointments([])
      setBusySlots([])
    })
  }, [business.id, session?.phone])

  useEffect(() => {
    if (!existingAppointment || selectedTime) return
    const date = parseDateKey(existingAppointment.date)
    setMonth(date)
    setSelectedDate(date)
  }, [existingAppointment?.id])

  useEffect(() => {
    if (!pendingBooking || !session) return
    const key = `${pendingBooking.date}|${pendingBooking.time}|${pendingBooking.service}`
    if (pendingHandled.current === key) return
    pendingHandled.current = key

    const date = parseDateKey(pendingBooking.date)
    setMonth(date)
    setSelectedDate(date)
    setSelectedTime(pendingBooking.time)
    setService(pendingBooking.service)
    setConfirming(false)

    void (async () => {
      try {
        const mine = await refresh()
        const already = mine.some((a) => a.date >= toDateKey(new Date()))
        if (already) {
          setSelectedTime(null)
          showToast(t('alreadyHaveAppointment'))
          return
        }
        const { appointment } = await createAppointment({
          businessId: business.id,
          date: pendingBooking.date,
          time: pendingBooking.time,
          service: pendingBooking.service,
        })
        setSelectedTime(null)
        await refresh()
        showToast(
          t('booked', { time: formatTimeLabel(appointment.time, locale) }),
        )
      } catch (err) {
        showToast(bookingErrorMessage(err))
      } finally {
        onClearPendingBooking?.()
      }
    })()
  }, [pendingBooking, session, business.id])

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2200)
  }

  function bookingErrorMessage(err: unknown) {
    const message = err instanceof Error ? err.message : ''
    if (message === 'Already have an appointment') {
      return t('alreadyHaveAppointment')
    }
    return message || t('cancel')
  }

  async function handleBook() {
    if (!selectedTime) return
    if (hasExistingBooking) {
      setConfirming(false)
      setSelectedTime(null)
      showToast(t('alreadyHaveAppointment'))
      return
    }
    const pending: PendingBooking = {
      date: selectedKey,
      time: selectedTime,
      service,
    }
    if (!session) {
      setConfirming(false)
      onNeedAuth(pending)
      return
    }
    try {
      const { appointment } = await createAppointment({
        businessId: business.id,
        date: selectedKey,
        time: selectedTime,
        service,
      })
      setSelectedTime(null)
      setConfirming(false)
      await refresh()
      showToast(
        t('booked', { time: formatTimeLabel(appointment.time, locale) }),
      )
    } catch (err) {
      showToast(bookingErrorMessage(err))
    }
  }

  function selectSlot(time: string) {
    if (hasExistingBooking) {
      showToast(t('alreadyHaveAppointment'))
      return
    }
    // Single selection only — replacing any previous pick.
    setSelectedTime(time)
    setConfirming(true)
  }

  async function handleCancel(apt: Appointment) {
    await deleteAppointment(apt.id)
    await refresh()
    showToast(t('canceled'))
  }

  function openEditName() {
    if (!session) return
    setNameDraft(session.name)
    setNameError('')
    setEditingName(true)
    setConfirmDelete(false)
    setConfirming(false)
  }

  async function handleSaveName(e: FormEvent) {
    e.preventDefault()
    const trimmed = nameDraft.trim()
    if (trimmed.length < 2) {
      setNameError(t('enterName'))
      return
    }
    try {
      const result = await updateCustomerName(trimmed)
      onSessionUpdate(result.token, result.session)
      setEditingName(false)
    } catch (err) {
      setNameError(err instanceof Error ? err.message : t('enterName'))
    }
  }

  async function handleDeleteAccount() {
    await deleteCustomerAccount()
    setConfirmDelete(false)
    onAccountDeleted()
  }

  return (
    <main className="screen calendar">
      <header className="calendar__top fade-in">
        <div>
          <p className="eyebrow">{t('categoryPhysio')}</p>
          <h1>{business.name}</h1>
          {session ? (
            <div className="greeting-row">
              <p className="greeting-row__hi">
                {t('hi', { name: session.name })}
              </p>
              <div className="greeting-row__actions">
                <button type="button" className="linkish" onClick={openEditName}>
                  {t('editName')}
                </button>
                <button
                  type="button"
                  className="linkish linkish--danger"
                  onClick={() => {
                    setConfirmDelete(true)
                    setEditingName(false)
                    setConfirming(false)
                  }}
                >
                  {t('deleteAccount')}
                </button>
              </div>
            </div>
          ) : (
            <p className="greeting-row__hi muted">{t('browseAsGuest')}</p>
          )}
        </div>
        {session ? (
          <button type="button" className="ghost-btn" onClick={onLogout}>
            {t('logOut')}
          </button>
        ) : (
          <button
            type="button"
            className="ghost-btn"
            onClick={onOpenCustomerLogin}
          >
            {t('signIn')}
          </button>
        )}
      </header>

      <section className="calendar__month slide-up">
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

        <div className="day-grid">
          {grid.map((day, idx) => {
            if (!day) return <span key={`empty-${idx}`} className="day-cell is-empty" />
            const disabled = isBeforeToday(day)
            const selected = isSameDay(day, selectedDate)
            const today = isSameDay(day, new Date())
            const hasBooking = appointments.some((a) => a.date === toDateKey(day))
            return (
              <button
                key={toDateKey(day)}
                type="button"
                className={[
                  'day-cell',
                  selected ? 'is-selected' : '',
                  today ? 'is-today' : '',
                  hasBooking ? 'has-dot' : '',
                  disabled ? 'is-disabled' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={disabled}
                onClick={() => {
                  setSelectedDate(day)
                  setSelectedTime(null)
                  setConfirming(false)
                }}
              >
                {day.getDate()}
              </button>
            )
          })}
        </div>
      </section>

      <section className="calendar__day slide-up delay-1">
        <div className="day-heading">
          <h3>{dayLabel(selectedDate, locale)}</h3>
          <p className="muted">
            {hasExistingBooking ? t('alreadyHaveAppointment') : t('pickTime')}
          </p>
        </div>

        {existingAppointment ? (
          <div className="my-bookings">
            <h4>{t('yourAppointment')}</h4>
            <div className="booking-row">
              <div>
                <strong>
                  {dayLabel(parseDateKey(existingAppointment.date), locale)} ·{' '}
                  {formatTimeLabel(existingAppointment.time, locale)}
                </strong>
                <span>{translateService(t, existingAppointment.service)}</span>
              </div>
              <button
                type="button"
                className="linkish"
                onClick={() => void handleCancel(existingAppointment)}
              >
                {t('cancel')}
              </button>
            </div>
          </div>
        ) : null}

        <div className="service-row" role="list">
          {business.services.map((item) => (
            <button
              key={item}
              type="button"
              role="listitem"
              className={`chip ${service === item ? 'is-active' : ''}`}
              disabled={hasExistingBooking}
              onClick={() => setService(item)}
            >
              {translateService(t, item)}
            </button>
          ))}
        </div>

        <div className="slots" role="radiogroup" aria-label={t('pickTime')}>
          {SLOT_TIMES.map((time) => {
            const taken = takenTimes.has(time)
            const mine = myOnDay.some((a) => a.time === time)
            const active = selectedTime === time
            const blocked = hasExistingBooking && !mine
            return (
              <button
                key={time}
                type="button"
                role="radio"
                aria-checked={active || mine}
                className={[
                  'slot',
                  active ? 'is-active' : '',
                  taken && !mine ? 'is-taken' : '',
                  mine ? 'is-mine' : '',
                  blocked ? 'is-disabled' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={(taken && !mine) || blocked}
                onClick={() => {
                  if (mine || blocked) return
                  selectSlot(time)
                }}
              >
                {formatTimeLabel(time, locale)}
              </button>
            )
          })}
        </div>
      </section>

      {isGuest ? (
        <button
          type="button"
          className="login__owner fade-in delay-3"
          onClick={onOpenOwnerLogin}
        >
          {t('ownerCta')}
        </button>
      ) : null}

      {confirming && selectedTime ? (
        <div className="sheet-backdrop" onClick={() => setConfirming(false)}>
          <div
            className="sheet"
            role="dialog"
            aria-label={t('confirmBooking')}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet__handle" />
            <h3>{t('confirmBooking')}</h3>
            <p>
              {t('withStudio', {
                service: translateService(t, service),
                name: business.name,
              })}
            </p>
            <p className="sheet__when">
              {dayLabel(selectedDate, locale)} ·{' '}
              {formatTimeLabel(selectedTime, locale)}
            </p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => void handleBook()}
            >
              {isGuest ? t('signInToBook') : t('bookAppointment')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setConfirming(false)}
            >
              {t('notNow')}
            </button>
          </div>
        </div>
      ) : null}

      {editingName ? (
        <div className="sheet-backdrop" onClick={() => setEditingName(false)}>
          <form
            className="sheet"
            role="dialog"
            aria-label={t('editNameTitle')}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSaveName(e)}
          >
            <div className="sheet__handle" />
            <h3>{t('editNameTitle')}</h3>
            <label className="field">
              <span>{t('fullName')}</span>
              <input
                type="text"
                autoComplete="name"
                autoFocus
                value={nameDraft}
                onChange={(e) => {
                  setNameDraft(e.target.value)
                  setNameError('')
                }}
              />
            </label>
            {nameError ? <p className="form-error">{nameError}</p> : null}
            <button type="submit" className="btn btn--primary">
              {t('saveName')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setEditingName(false)}
            >
              {t('cancel')}
            </button>
          </form>
        </div>
      ) : null}

      {confirmDelete ? (
        <div className="sheet-backdrop" onClick={() => setConfirmDelete(false)}>
          <div
            className="sheet"
            role="dialog"
            aria-label={t('deleteTitle')}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet__handle" />
            <h3>{t('deleteTitle')}</h3>
            <p>{t('deleteWarning')}</p>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => void handleDeleteAccount()}
            >
              {t('deleteConfirm')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setConfirmDelete(false)}
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </main>
  )
}
