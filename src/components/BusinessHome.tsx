import { useEffect, useMemo, useState } from 'react'
import {
  deleteAppointment,
  listAppointments,
  type PublicBusiness,
} from '../lib/api'
import { dayLabel, formatTimeLabel, parseDateKey, toDateKey } from '../lib/calendar'
import { translateService, useLocale } from '../lib/i18n'
import {
  DEFAULT_DURATION_MINUTES,
  formatDurationLabel,
  minutesToTime,
  timeToMinutes,
} from '../lib/slots'
import type { Appointment, Session } from '../lib/types'
import { ClosedDaysEditor } from './ClosedDaysEditor'
import { SpecialistsAvailabilityPanel } from './SpecialistsAvailabilityPanel'
import { Toast } from './Toast'

function rangeLabel(
  time: string,
  durationMinutes: number,
  locale: 'es' | 'en',
) {
  const end = minutesToTime(timeToMinutes(time) + durationMinutes)
  return `${formatTimeLabel(time, locale)} – ${formatTimeLabel(end, locale)}`
}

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
  const [pendingCancel, setPendingCancel] = useState<Appointment | null>(null)
  const [saved, setSaved] = useState(false)

  function flashSaved() {
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1600)
  }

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

  async function confirmCancelAppointment() {
    if (!pendingCancel) return
    const id = pendingCancel.id
    setPendingCancel(null)
    await deleteAppointment(id)
    await refresh()
  }

  function renderCancelButton(apt: Appointment) {
    return (
      <button
        type="button"
        className="linkish"
        onClick={() => setPendingCancel(apt)}
      >
        {t('cancel')}
      </button>
    )
  }

  return (
    <main className="screen business">
      <header className="calendar__top fade-in">
        <div>
          <h1>{business.name || session.name}</h1>
          {(business.address || '').trim() ? (
            <a
              className="muted address-link"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address.trim())}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('openInMaps')}
            >
              {business.address.trim()}
            </a>
          ) : (
            <p className="muted">{t('categoryPhysio')}</p>
          )}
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
                  <strong>
                    {rangeLabel(
                      apt.time,
                      apt.durationMinutes || DEFAULT_DURATION_MINUTES,
                      locale,
                    )}
                  </strong>
                  <span>
                    {apt.customerName} · {translateService(t, apt.service)} ·{' '}
                    {formatDurationLabel(
                      apt.durationMinutes || DEFAULT_DURATION_MINUTES,
                      locale,
                    )}
                  </span>
                </div>
                {renderCancelButton(apt)}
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
                    {rangeLabel(
                      apt.time,
                      apt.durationMinutes || DEFAULT_DURATION_MINUTES,
                      locale,
                    )}
                  </strong>
                  <span>
                    {apt.customerName} · {translateService(t, apt.service)} ·{' '}
                    {formatDurationLabel(
                      apt.durationMinutes || DEFAULT_DURATION_MINUTES,
                      locale,
                    )}
                  </span>
                </div>
                {renderCancelButton(apt)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <SpecialistsAvailabilityPanel business={business} />

      <ClosedDaysEditor onSaved={flashSaved} />

      {saved ? <Toast message={t('settingsSaved')} /> : null}

      {pendingCancel ? (
        <div
          className="sheet-backdrop"
          onClick={() => setPendingCancel(null)}
        >
          <div
            className="sheet"
            role="dialog"
            aria-label={t('confirmCancelTitle')}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet__handle" />
            <h3>{t('confirmCancelTitle')}</h3>
            <p>{t('confirmCancelBody')}</p>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => void confirmCancelAppointment()}
            >
              {t('confirmCancelAction')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setPendingCancel(null)}
            >
              {t('notNow')}
            </button>
          </div>
        </div>
      ) : null}
    </main>
  )
}
