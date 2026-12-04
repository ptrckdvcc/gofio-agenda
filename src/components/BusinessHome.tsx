import { useEffect, useMemo, useState } from 'react'
import {
  deleteAppointment,
  listAppointments,
  type PublicBusiness,
} from '../lib/api'
import { dayLabel, formatTimeLabel, parseDateKey, toDateKey } from '../lib/calendar'
import { translateService, useLocale } from '../lib/i18n'
import type { Appointment, Session } from '../lib/types'

type Props = {
  session: Session
  business: PublicBusiness
  onLogout: () => void
  onOpenSettings: () => void
}

export function BusinessHome({
  session,
  business,
  onLogout,
  onOpenSettings,
}: Props) {
  const { locale, t } = useLocale()
  const [appointments, setAppointments] = useState<Appointment[]>([])

  async function refresh() {
    const result = await listAppointments()
    setAppointments(
      result.appointments.sort((a, b) =>
        `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`),
      ),
    )
  }

  useEffect(() => {
    void refresh().catch(() => setAppointments([]))
  }, [])

  const todayKey = toDateKey(new Date())
  const upcoming = useMemo(
    () => appointments.filter((a) => a.date >= todayKey),
    [appointments, todayKey],
  )
  const today = upcoming.filter((a) => a.date === todayKey)

  return (
    <main className="screen business">
      <header className="calendar__top fade-in">
        <div>
          <p className="eyebrow">{t('business')}</p>
          <h1>{session.name}</h1>
          <p className="muted">{t('categoryPhysio')}</p>
        </div>
        <div className="header-actions">
          <button type="button" className="ghost-btn" onClick={onOpenSettings}>
            {t('settings')}
          </button>
          <button type="button" className="ghost-btn" onClick={onLogout}>
            {t('logOut')}
          </button>
        </div>
      </header>

      <section className="panel slide-up">
        <h2>{t('today')}</h2>
        {today.length === 0 ? (
          <p className="muted empty-state">{t('noToday')}</p>
        ) : (
          <ul className="apt-list">
            {today.map((apt) => (
              <li key={apt.id}>
                <div>
                  <strong>{formatTimeLabel(apt.time, locale)}</strong>
                  <span>
                    {apt.customerName} · {translateService(t, apt.service)}
                  </span>
                </div>
                <button
                  type="button"
                  className="linkish"
                  onClick={() => {
                    void deleteAppointment(apt.id).then(() => refresh())
                  }}
                >
                  {t('cancel')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel slide-up delay-1">
        <h2>{t('upcoming')}</h2>
        {upcoming.length === 0 ? (
          <p className="muted empty-state">{t('noUpcoming')}</p>
        ) : (
          <ul className="apt-list">
            {upcoming.map((apt) => (
              <li key={apt.id}>
                <div>
                  <strong>
                    {dayLabel(parseDateKey(apt.date), locale)} ·{' '}
                    {formatTimeLabel(apt.time, locale)}
                  </strong>
                  <span>
                    {apt.customerName} · {translateService(t, apt.service)}
                  </span>
                </div>
                <button
                  type="button"
                  className="linkish"
                  onClick={() => {
                    void deleteAppointment(apt.id).then(() => refresh())
                  }}
                >
                  {t('cancel')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="muted" style={{ marginTop: 8 }}>
        {business.name}
      </p>
    </main>
  )
}
