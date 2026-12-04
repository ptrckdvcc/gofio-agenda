import { useMemo, useState } from 'react'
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
  getAppointmentsForBusiness,
  getAppointmentsForCustomer,
} from '../lib/storage'
import type { Appointment, Session } from '../lib/types'

type Props = {
  session: Session
  onLogout: () => void
}

export function BookingCalendar({ session, onLogout }: Props) {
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

  return (
    <main className="screen calendar">
      <header className="calendar__top fade-in">
        <div>
          <p className="eyebrow">{t('categoryPhysio')}</p>
          <h1>{DEMO_BUSINESS.name}</h1>
          <p className="muted">
            {t('hi', { name: session.name.split(' ')[0] })}
          </p>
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

      {toast ? <div className="toast">{toast}</div> : null}
    </main>
  )
}
