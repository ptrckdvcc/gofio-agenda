import { useEffect, useMemo, useState } from 'react'
import {
  deleteAppointment,
  listAppointments,
  listMySpecialists,
  rescheduleAppointment,
  type PublicBusiness,
} from '../lib/api'
import {
  dayLabel,
  formatTimeLabel,
  parseDateKey,
  toDateKey,
} from '../lib/calendar'
import { translateService, useLocale } from '../lib/i18n'
import {
  DEFAULT_DURATION_MINUTES,
  formatDurationLabel,
  minutesToTime,
  timeToMinutes,
} from '../lib/slots'
import { getCustomerWhatsAppUrl } from '../lib/storage'
import type { Appointment, Session, Specialist } from '../lib/types'
import { OwnerAgendaCalendar } from './OwnerAgendaCalendar'
import { Toast } from './Toast'

function rangeLabel(
  time: string,
  durationMinutes: number,
  locale: 'es' | 'en',
) {
  const end = minutesToTime(timeToMinutes(time) + durationMinutes)
  return `${formatTimeLabel(time, locale)} – ${formatTimeLabel(end, locale)}`
}

function addDaysKey(fromKey: string, days: number): string {
  const date = parseDateKey(fromKey)
  date.setDate(date.getDate() + days)
  return toDateKey(date)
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
  const [specialists, setSpecialists] = useState<Specialist[]>(
    () => business.specialists || [],
  )
  const [pendingCancel, setPendingCancel] = useState<Appointment | null>(null)
  const [editingSpecialist, setEditingSpecialist] =
    useState<Appointment | null>(null)
  const [pickedSpecialistId, setPickedSpecialistId] = useState<string | null>(
    null,
  )
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')

  const hasSpecialists = specialists.length > 0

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

  useEffect(() => {
    let cancelled = false
    void listMySpecialists()
      .then((result) => {
        if (cancelled) return
        setSpecialists(result.specialists)
      })
      .catch(() => {
        if (!cancelled) setSpecialists(business.specialists || [])
      })
    return () => {
      cancelled = true
    }
  }, [business.specialists, business.id])

  const todayKey = toDateKey(new Date())
  const tomorrowKey = addDaysKey(todayKey, 1)
  const today = useMemo(
    () => appointments.filter((a) => a.date === todayKey),
    [appointments, todayKey],
  )
  const tomorrow = useMemo(
    () => appointments.filter((a) => a.date === tomorrowKey),
    [appointments, tomorrowKey],
  )
  const upcoming = useMemo(
    () => appointments.filter((a) => a.date > tomorrowKey),
    [appointments, tomorrowKey],
  )

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2200)
  }

  function specialistName(id: string | null | undefined) {
    if (!id) return ''
    return specialists.find((s) => s.id === id)?.name ?? ''
  }

  function openChangeSpecialist(apt: Appointment) {
    if (!hasSpecialists) return
    setEditingSpecialist(apt)
    setPickedSpecialistId(
      apt.specialistId ?? specialists[0]?.id ?? null,
    )
  }

  function closeChangeSpecialist() {
    if (busy) return
    setEditingSpecialist(null)
    setPickedSpecialistId(null)
  }

  async function confirmChangeSpecialist() {
    if (!editingSpecialist || !pickedSpecialistId || busy) return
    if (pickedSpecialistId === (editingSpecialist.specialistId ?? null)) {
      closeChangeSpecialist()
      return
    }
    setBusy(true)
    try {
      await rescheduleAppointment(editingSpecialist.id, {
        date: editingSpecialist.date,
        time: editingSpecialist.time,
        specialistId: pickedSpecialistId,
      })
      setEditingSpecialist(null)
      setPickedSpecialistId(null)
      await refresh()
      showToast(t('specialistChanged'))
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (message === 'Slot unavailable' || message === 'Outside business hours') {
        showToast(t('slotUnavailable'))
      } else {
        showToast(message || t('specialistChangeFailed'))
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmCancelAppointment() {
    if (!pendingCancel) return
    const id = pendingCancel.id
    setPendingCancel(null)
    await deleteAppointment(id)
    await refresh()
  }

  function renderListActions(apt: Appointment) {
    const hasPhone = Boolean(apt.customerPhone?.replace(/\D/g, ''))
    return (
      <div className="apt-list__actions">
        {hasSpecialists ? (
          <button
            type="button"
            className="linkish"
            onClick={() => openChangeSpecialist(apt)}
          >
            {t('changeSpecialist')}
          </button>
        ) : null}
        {hasPhone ? (
          <a
            className="linkish"
            href={getCustomerWhatsAppUrl(apt.customerPhone)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('messageWhatsApp')}
          </a>
        ) : null}
        <button
          type="button"
          className="linkish"
          onClick={() => setPendingCancel(apt)}
        >
          {t('cancel')}
        </button>
      </div>
    )
  }

  function renderAppointmentList(
    items: Appointment[],
    opts: { showDate: boolean; emptyKey: 'noToday' | 'noTomorrow' | 'noUpcoming' },
  ) {
    if (items.length === 0) {
      return <p className="muted empty-state">{t(opts.emptyKey)}</p>
    }
    return (
      <ul className="apt-list">
        {items.map((apt) => {
          const specialistLabel = hasSpecialists
            ? specialistName(apt.specialistId) || t('unassignedSpecialist')
            : ''
          return (
            <li key={apt.id}>
              <div>
                <strong>
                  {opts.showDate
                    ? `${dayLabel(parseDateKey(apt.date), locale)} · `
                    : ''}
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
                  {specialistLabel ? ` · ${specialistLabel}` : ''}
                </span>
              </div>
              {renderListActions(apt)}
            </li>
          )
        })}
      </ul>
    )
  }

  const specialistDirty = Boolean(
    editingSpecialist &&
      pickedSpecialistId &&
      pickedSpecialistId !== (editingSpecialist.specialistId ?? null),
  )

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
        {renderAppointmentList(today, { showDate: false, emptyKey: 'noToday' })}
      </section>

      <section className="panel slide-up delay-1">
        <h2>{t('tomorrow')}</h2>
        {renderAppointmentList(tomorrow, {
          showDate: false,
          emptyKey: 'noTomorrow',
        })}
      </section>

      <section className="panel slide-up delay-1">
        <h2>{t('upcoming')}</h2>
        {renderAppointmentList(upcoming, {
          showDate: true,
          emptyKey: 'noUpcoming',
        })}
      </section>

      <OwnerAgendaCalendar
        business={business}
        appointments={appointments}
        onChanged={refresh}
      />

      {editingSpecialist && hasSpecialists ? (
        <div className="sheet-backdrop" onClick={closeChangeSpecialist}>
          <div
            className="sheet"
            role="dialog"
            aria-label={t('changeSpecialist')}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet__handle" />
            <h3>{t('changeSpecialist')}</h3>
            <p className="sheet__when">
              {`${dayLabel(parseDateKey(editingSpecialist.date), locale)} · ${formatTimeLabel(editingSpecialist.time, locale)} · ${editingSpecialist.customerName}`}
            </p>
            <section
              className="type-picker"
              aria-label={t('pickSpecialist')}
            >
              <div className="service-row" role="list">
                {specialists.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="listitem"
                    className={`chip ${pickedSpecialistId === item.id ? 'is-active' : ''}`}
                    disabled={busy}
                    onClick={() => setPickedSpecialistId(item.id)}
                  >
                    <span className="chip__title">{item.name}</span>
                  </button>
                ))}
              </div>
            </section>
            {specialistDirty ? (
              <p>
                {t('confirmChangeSpecialistBody', {
                  from:
                    specialistName(editingSpecialist.specialistId) ||
                    t('unassignedSpecialist'),
                  to:
                    specialistName(pickedSpecialistId) ||
                    t('unassignedSpecialist'),
                })}
              </p>
            ) : null}
            <button
              type="button"
              className="btn"
              disabled={busy || !specialistDirty}
              onClick={() => void confirmChangeSpecialist()}
            >
              {t('confirmChangeSpecialistAction')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              disabled={busy}
              onClick={closeChangeSpecialist}
            >
              {t('notNow')}
            </button>
          </div>
        </div>
      ) : null}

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

      {toast ? <Toast message={toast} /> : null}
    </main>
  )
}
