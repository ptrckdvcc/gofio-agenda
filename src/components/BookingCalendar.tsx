import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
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
import {
  DEMO_BUSINESS,
  bookAppointment,
  cancelAppointment,
  deleteCustomerAccount,
  getAppointmentsForBusiness,
  getAppointmentsForCustomer,
  updateCustomerName,
} from '../lib/storage'
import type { Appointment, Session } from '../lib/types'

type Props = {
  session: Session
  onLogout: () => void
  onSessionUpdate: (session: Session) => void
  onAccountDeleted: () => void
}

export function BookingCalendar({
  session,
  onLogout,
  onSessionUpdate,
  onAccountDeleted,
}: Props) {
  const { locale, t } = useLocale()
  const [month, setMonth] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [service, setService] = useState(DEMO_BUSINESS.services[0])
  const [appointments, setAppointments] = useState(() =>
    getAppointmentsForCustomer(session.phone),
  )
  const [toast, setToast] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(session.name)
  const [nameError, setNameError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const businessBookings = useMemo(
    () => getAppointmentsForBusiness(DEMO_BUSINESS.id),
    [appointments],
  )

  const grid = useMemo(() => buildMonthGrid(month), [month])
  const selectedKey = toDateKey(selectedDate)
  const weekdayLabels = weekdays(locale)

  const takenTimes = useMemo(() => {
    return new Set(
      businessBookings
        .filter((a) => a.date === selectedKey)
        .map((a) => a.time),
    )
  }, [businessBookings, selectedKey])

  const myOnDay = appointments.filter((a) => a.date === selectedKey)

  function refresh() {
    setAppointments(getAppointmentsForCustomer(session.phone))
  }

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2200)
  }

  function handleBook() {
    if (!selectedTime) return
    const appointment = bookAppointment({
      businessId: DEMO_BUSINESS.id,
      customerPhone: session.phone,
      customerName: session.name,
      date: selectedKey,
      time: selectedTime,
      service,
    })
    setSelectedTime(null)
    setConfirming(false)
    refresh()
    showToast(
      t('booked', { time: formatTimeLabel(appointment.time, locale) }),
    )
  }

  function handleCancel(apt: Appointment) {
    cancelAppointment(apt.id)
    refresh()
    showToast(t('canceled'))
  }

  function openEditName() {
    setNameDraft(session.name)
    setNameError('')
    setEditingName(true)
    setConfirmDelete(false)
    setConfirming(false)
  }

  function handleSaveName(e: FormEvent) {
    e.preventDefault()
    const trimmed = nameDraft.trim()
    if (trimmed.length < 2) {
      setNameError(t('enterName'))
      return
    }
    updateCustomerName(session.phone, trimmed)
    onSessionUpdate({ ...session, name: trimmed })
    setEditingName(false)
  }

  function handleDeleteAccount() {
    deleteCustomerAccount(session.phone)
    setConfirmDelete(false)
    onAccountDeleted()
  }

  return (
    <main className="screen calendar">
      <header className="calendar__top fade-in">
        <div>
          <p className="eyebrow">{t('categoryPhysio')}</p>
          <h1>{DEMO_BUSINESS.name}</h1>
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
        </div>
        <button type="button" className="ghost-btn" onClick={onLogout}>
          {t('logOut')}
        </button>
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
          <p className="muted">{t('pickTime')}</p>
        </div>

        <div className="service-row" role="list">
          {DEMO_BUSINESS.services.map((item) => (
            <button
              key={item}
              type="button"
              role="listitem"
              className={`chip ${service === item ? 'is-active' : ''}`}
              onClick={() => setService(item)}
            >
              {translateService(t, item)}
            </button>
          ))}
        </div>

        <div className="slots">
          {SLOT_TIMES.map((time) => {
            const taken = takenTimes.has(time)
            const mine = myOnDay.some((a) => a.time === time)
            const active = selectedTime === time
            return (
              <button
                key={time}
                type="button"
                className={[
                  'slot',
                  active ? 'is-active' : '',
                  taken && !mine ? 'is-taken' : '',
                  mine ? 'is-mine' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={taken && !mine}
                onClick={() => {
                  if (mine) return
                  setSelectedTime(time)
                  setConfirming(true)
                }}
              >
                {formatTimeLabel(time, locale)}
              </button>
            )
          })}
        </div>

        {myOnDay.length > 0 ? (
          <div className="my-bookings">
            <h4>{t('yourBookings')}</h4>
            {myOnDay.map((apt) => (
              <div key={apt.id} className="booking-row">
                <div>
                  <strong>{formatTimeLabel(apt.time, locale)}</strong>
                  <span>{translateService(t, apt.service)}</span>
                </div>
                <button type="button" className="linkish" onClick={() => handleCancel(apt)}>
                  {t('cancel')}
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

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
                name: DEMO_BUSINESS.name,
              })}
            </p>
            <p className="sheet__when">
              {dayLabel(selectedDate, locale)} ·{' '}
              {formatTimeLabel(selectedTime, locale)}
            </p>
            <button type="button" className="btn btn--primary" onClick={handleBook}>
              {t('bookAppointment')}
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
            onSubmit={handleSaveName}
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
              onClick={handleDeleteAccount}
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
