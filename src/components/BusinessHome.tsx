import { useMemo, useState } from 'react'
import { dayLabel, formatTimeLabel, parseDateKey, toDateKey } from '../lib/calendar'
import {
  DEMO_BUSINESS,
  cancelAppointment,
  getAppointmentsForBusiness,
} from '../lib/storage'
import type { Session } from '../lib/types'

type Props = {
  session: Session
  onLogout: () => void
}

export function BusinessHome({ session, onLogout }: Props) {
  const [tick, setTick] = useState(0)
  const appointments = useMemo(() => {
    void tick
    return getAppointmentsForBusiness(DEMO_BUSINESS.id).sort((a, b) =>
      `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`),
    )
  }, [tick])

  const todayKey = toDateKey(new Date())
  const upcoming = appointments.filter((a) => a.date >= todayKey)
  const today = upcoming.filter((a) => a.date === todayKey)

  return (
    <main className="screen business">
      <header className="calendar__top fade-in">
        <div>
          <p className="eyebrow">Business</p>
          <h1>{session.name}</h1>
          <p className="muted">{DEMO_BUSINESS.category}</p>
        </div>
        <button type="button" className="ghost-btn" onClick={onLogout}>
          Log out
        </button>
      </header>

      <section className="panel slide-up">
        <h2>Today</h2>
        {today.length === 0 ? (
          <p className="muted empty-state">No appointments yet today.</p>
        ) : (
          <ul className="apt-list">
            {today.map((apt) => (
              <li key={apt.id}>
                <div>
                  <strong>{formatTimeLabel(apt.time)}</strong>
                  <span>
                    {apt.customerName} · {apt.service}
                  </span>
                </div>
                <button
                  type="button"
                  className="linkish"
                  onClick={() => {
                    cancelAppointment(apt.id)
                    setTick((n) => n + 1)
                  }}
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel slide-up delay-1">
        <h2>Upcoming</h2>
        {upcoming.length === 0 ? (
          <p className="muted empty-state">
            When customers book, their appointments show up here.
          </p>
        ) : (
          <ul className="apt-list">
            {upcoming.map((apt) => (
              <li key={apt.id}>
                <div>
                  <strong>
                    {dayLabel(parseDateKey(apt.date))} · {formatTimeLabel(apt.time)}
                  </strong>
                  <span>
                    {apt.customerName} · {apt.service}
                  </span>
                </div>
                <button
                  type="button"
                  className="linkish"
                  onClick={() => {
                    cancelAppointment(apt.id)
                    setTick((n) => n + 1)
                  }}
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
