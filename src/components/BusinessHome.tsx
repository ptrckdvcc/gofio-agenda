import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  addToMyWaitingList,
  deleteAppointment,
  getMyWaitingList,
  listAppointments,
  listBusinessCustomers,
  listMySpecialists,
  removeFromMyWaitingList,
  rescheduleAppointment,
  type BusinessCustomer,
  type PublicBusiness,
  type WaitingListEntry,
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
import {
  formatPhoneDisplay,
  getCustomerWhatsAppUrl,
} from '../lib/storage'
import { showSpecialistIdentity } from '../lib/specialists'
import type { Appointment, Session, Specialist } from '../lib/types'
import { BottomSheet } from './BottomSheet'
import { OwnerAgendaCalendar } from './OwnerAgendaCalendar'
import { SpecialistAvatar } from './SpecialistAvatar'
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
  const [cancelBusy, setCancelBusy] = useState(false)
  const [editingSpecialist, setEditingSpecialist] =
    useState<Appointment | null>(null)
  const [pickedSpecialistId, setPickedSpecialistId] = useState<string | null>(
    null,
  )
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [waitingList, setWaitingList] = useState<WaitingListEntry[]>([])
  const [customers, setCustomers] = useState<BusinessCustomer[]>([])
  const [waitingPick, setWaitingPick] = useState<BusinessCustomer | null>(null)
  const [waitingQuery, setWaitingQuery] = useState('')
  const [waitingListOpen, setWaitingListOpen] = useState(false)
  const [waitingName, setWaitingName] = useState('')
  const [waitingPhone, setWaitingPhone] = useState('')
  const [waitingBusy, setWaitingBusy] = useState(false)
  const callingPrefix = business.callingPrefix || '34'
  const waitingListOn =
    session.demo !== true &&
    business.isDemo !== true &&
    business.showWaitingList === true

  const hasSpecialists = specialists.length > 0
  const showSpecialistNames = showSpecialistIdentity(specialists.length)

  async function refreshWaitingList() {
    const [list, known] = await Promise.all([
      getMyWaitingList(),
      listBusinessCustomers().catch(() => ({ customers: [] as BusinessCustomer[] })),
    ])
    setWaitingList(list.entries)
    setCustomers(known.customers)
  }

  async function refresh() {
    const result = await listAppointments()
    setAppointments(
      result.appointments.sort((a, b) =>
        `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`),
      ),
    )
    if (waitingListOn) {
      await refreshWaitingList().catch(() => {
        setWaitingList([])
      })
    } else {
      setWaitingList([])
    }
  }

  useEffect(() => {
    void refresh().catch(() => setAppointments([]))
  }, [waitingListOn])

  useEffect(() => {
    let cancelled = false
    void listMySpecialists()
      .then((result) => {
        if (cancelled) return
        setSpecialists(
          result.specialists.filter((item) => item.active !== false),
        )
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

  function specialistMeta(id: string | null | undefined, fallback: string) {
    const item = id ? specialists.find((s) => s.id === id) : null
    const name = item?.name || fallback
    const colorIndex = id
      ? Math.max(
          0,
          specialists.findIndex((s) => s.id === id),
        )
      : 0
    return (
      <span className="specialist-inline">
        <SpecialistAvatar
          name={name}
          photoUrl={item?.photoUrl}
          colorIndex={colorIndex}
          size="xs"
        />
        <span className="specialist-inline__name">{name}</span>
      </span>
    )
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

  function dismissCancelSheet() {
    if (cancelBusy) return
    setPendingCancel(null)
  }

  async function confirmCancelAppointment() {
    if (!pendingCancel || cancelBusy) return
    const id = pendingCancel.id
    setCancelBusy(true)
    try {
      await deleteAppointment(id)
      setPendingCancel(null)
      await refresh()
    } finally {
      setCancelBusy(false)
    }
  }

  const waitingCustomerOptions = useMemo(() => {
    const onList = new Set(waitingList.map((entry) => entry.customerId))
    // Omit anyone already waiting or holding an upcoming/active cita (today+).
    const bookedIds = new Set<string>()
    const bookedPhones = new Set<string>()
    for (const apt of appointments) {
      if (apt.date < todayKey) continue
      if (apt.customerId) bookedIds.add(apt.customerId)
      const phone = apt.customerPhone?.replace(/\D/g, '')
      if (phone) bookedPhones.add(phone)
    }
    return customers.filter((item) => {
      if (onList.has(item.id)) return false
      if (bookedIds.has(item.id)) return false
      const phone = item.phone.replace(/\D/g, '')
      if (phone && bookedPhones.has(phone)) return false
      return true
    })
  }, [customers, waitingList, appointments, todayKey])

  const trimmedWaitingQuery = waitingQuery.trim()
  const filteredWaitingCustomers = useMemo(() => {
    const q = trimmedWaitingQuery.toLowerCase()
    if (!q) return waitingCustomerOptions
    const digits = trimmedWaitingQuery.replace(/\D/g, '')
    return waitingCustomerOptions.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (digits.length > 0 && c.phone.includes(digits)),
    )
  }, [waitingCustomerOptions, trimmedWaitingQuery])

  const showWaitingSuggestions =
    waitingListOpen && !waitingPick && !waitingBusy

  function clearWaitingPick() {
    setWaitingPick(null)
    setWaitingQuery('')
    setWaitingName('')
    setWaitingPhone('')
  }

  function pickWaitingCustomer(customer: BusinessCustomer) {
    setWaitingPick(customer)
    setWaitingQuery('')
    setWaitingName('')
    setWaitingPhone('')
    setWaitingListOpen(false)
  }

  async function handleAddWaitingList(e: FormEvent) {
    e.preventDefault()
    if (waitingBusy) return
    const payload = waitingPick
      ? { customerId: waitingPick.id }
      : {
          name: waitingName.trim(),
          phone: waitingPhone.trim(),
        }
    if (
      !('customerId' in payload) &&
      (payload.name.length < 2 || payload.phone.length < 8)
    ) {
      showToast(t('enterName'))
      return
    }
    setWaitingBusy(true)
    try {
      const result = await addToMyWaitingList(payload)
      setWaitingList(result.entries)
      clearWaitingPick()
      showToast(t('waitingListAdded'))
      await listBusinessCustomers()
        .then((known) => setCustomers(known.customers))
        .catch(() => undefined)
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      showToast(message || t('waitingListAdd'))
    } finally {
      setWaitingBusy(false)
    }
  }

  async function handleRemoveWaitingList(customerId: string) {
    if (waitingBusy) return
    setWaitingBusy(true)
    try {
      const result = await removeFromMyWaitingList(customerId)
      setWaitingList(result.entries)
      showToast(t('waitingListRemoved'))
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      showToast(message || t('waitingListRemove'))
    } finally {
      setWaitingBusy(false)
    }
  }

  function renderListActions(apt: Appointment) {
    const hasPhone = Boolean(apt.customerPhone?.replace(/\D/g, ''))
    return (
      <div className="apt-list__actions">
        {showSpecialistNames ? (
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
          disabled={cancelBusy}
          onClick={() => {
            if (cancelBusy) return
            setPendingCancel(apt)
          }}
        >
          {t('cancelAppointment')}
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
          const specialistLabel = showSpecialistNames
            ? specialistMeta(
                apt.specialistId,
                t('unassignedSpecialist'),
              )
            : null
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
                  {specialistLabel ? (
                    <>
                      {' · '}
                      {specialistLabel}
                    </>
                  ) : null}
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

  const paused =
    business.status === 'paused' || business.status === 'canceled'
  const pastDue = business.status === 'past_due'
  const trialCheckoutOpen = (() => {
    if (business.isDemo) return false
    if (business.status !== 'trial' || !business.trialEndsAt) return false
    const opensAt =
      new Date(business.trialEndsAt).getTime() - 5 * 24 * 60 * 60 * 1000
    return Date.now() >= opensAt
  })()

  return (
    <main className="screen business">
      {paused ? (
        <div className="trial-paused-banner" role="status">
          <div>
            <p className="trial-paused-banner__title">
              {business.status === 'canceled'
                ? t('billingCanceledTitle')
                : t('trialPausedTitle')}
            </p>
            <p className="trial-paused-banner__body">
              {business.status === 'canceled'
                ? t('billingCanceledBody')
                : t('trialPausedBody')}
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={onOpenSettings}
          >
            {t('exportData')}
          </button>
        </div>
      ) : null}
      {pastDue ? (
        <div className="trial-paused-banner" role="status">
          <div>
            <p className="trial-paused-banner__title">
              {t('billingPastDueTitle')}
            </p>
            <p className="trial-paused-banner__body">
              {t('billingPastDueBody')}
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={onOpenSettings}
          >
            {t('billingManage')}
          </button>
        </div>
      ) : null}
      {trialCheckoutOpen ? (
        <div className="trial-paused-banner" role="status">
          <div>
            <p className="trial-paused-banner__title">
              {t('billingTrialEndingTitle')}
            </p>
            <p className="trial-paused-banner__body">
              {t('billingTrialEndingBody')}
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={onOpenSettings}
          >
            {t('billingActivateNow')}
          </button>
        </div>
      ) : null}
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

      {waitingListOn ? (
      <section className="panel slide-up waiting-list-admin">
        <h2>{t('waitingList')}</h2>
        <p className="muted">{t('waitingListHelp')}</p>
        {waitingList.length === 0 ? (
          <p className="muted empty-state">{t('waitingListEmpty')}</p>
        ) : (
          <ul className="apt-list">
            {waitingList.map((entry) => {
              const hasPhone = Boolean(entry.phone?.replace(/\D/g, ''))
              return (
                <li key={entry.customerId}>
                  <div>
                    <strong>{entry.name}</strong>
                    <span>
                      {formatPhoneDisplay(entry.phone, callingPrefix)}
                    </span>
                  </div>
                  <div className="apt-list__actions">
                    {hasPhone ? (
                      <a
                        className="linkish"
                        href={getCustomerWhatsAppUrl(entry.phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t('messageWhatsApp')}
                      </a>
                    ) : null}
                    <button
                      type="button"
                      className="linkish"
                      disabled={waitingBusy}
                      onClick={() =>
                        void handleRemoveWaitingList(entry.customerId)
                      }
                    >
                      {t('waitingListRemove')}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <form
          className="waiting-list-admin__add"
          onSubmit={(e) => void handleAddWaitingList(e)}
        >
          <div className="owner-agenda__customers">
            <label className="field">
              <span>{t('searchCustomers')}</span>
              <input
                type="search"
                value={waitingQuery}
                disabled={waitingBusy || Boolean(waitingPick)}
                onChange={(e) => {
                  setWaitingQuery(e.target.value)
                  setWaitingPick(null)
                  setWaitingListOpen(true)
                }}
                onFocus={() => {
                  if (!waitingPick) setWaitingListOpen(true)
                }}
                onBlur={() => {
                  window.setTimeout(() => setWaitingListOpen(false), 120)
                }}
                autoComplete="off"
                role="combobox"
                aria-expanded={showWaitingSuggestions}
                aria-controls="waiting-list-customer-list"
                aria-autocomplete="list"
                placeholder={t('waitingListPickCustomer')}
              />
            </label>

            {waitingPick ? (
              <div className="owner-agenda__customer-pick">
                <div className="owner-agenda__customer-pick-main">
                  <strong>{waitingPick.name}</strong>
                  <span>
                    {formatPhoneDisplay(waitingPick.phone, callingPrefix)}
                  </span>
                </div>
                <button
                  type="button"
                  className="owner-agenda__customer-pick-clear"
                  aria-label={t('clearCustomerSelection')}
                  disabled={waitingBusy}
                  onClick={clearWaitingPick}
                >
                  ×
                </button>
              </div>
            ) : null}

            {showWaitingSuggestions ? (
              <ul
                id="waiting-list-customer-list"
                className="owner-agenda__customer-list"
                role="listbox"
              >
                {filteredWaitingCustomers.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      role="option"
                      className="owner-agenda__customer"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickWaitingCustomer(c)}
                    >
                      <strong>{c.name}</strong>
                      <span>
                        {formatPhoneDisplay(c.phone, callingPrefix)}
                      </span>
                    </button>
                  </li>
                ))}
                {filteredWaitingCustomers.length === 0 ? (
                  <li className="owner-agenda__customer-empty muted">
                    {waitingCustomerOptions.length === 0
                      ? customers.length === 0
                        ? t('noCustomersYet')
                        : t('waitingListAllAlreadyAdded')
                      : t('noCustomerMatches')}
                  </li>
                ) : null}
              </ul>
            ) : null}
          </div>

          {!waitingPick ? (
            <>
              <p className="muted">{t('waitingListOrNew')}</p>
              <label className="field">
                <span>{t('fullName')}</span>
                <input
                  type="text"
                  autoComplete="name"
                  value={waitingName}
                  disabled={waitingBusy}
                  onChange={(e) => setWaitingName(e.target.value)}
                />
              </label>
              <label className="field">
                <span>{t('phone')}</span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={waitingPhone}
                  disabled={waitingBusy}
                  onChange={(e) => setWaitingPhone(e.target.value)}
                />
              </label>
            </>
          ) : null}
          <button
            type="submit"
            className="btn btn--primary"
            disabled={
              waitingBusy ||
              (!waitingPick &&
                (waitingName.trim().length < 2 ||
                  waitingPhone.trim().length < 8))
            }
          >
            {t('waitingListAdd')}
          </button>
        </form>
      </section>
      ) : null}

      <BottomSheet
        open={Boolean(editingSpecialist && showSpecialistNames)}
        onDismiss={closeChangeSpecialist}
        ariaLabel={t('changeSpecialist')}
      >
        {editingSpecialist ? (
          <>
            <h3>{t('changeSpecialist')}</h3>
            <p className="sheet__when">
              {`${dayLabel(parseDateKey(editingSpecialist.date), locale)} · ${formatTimeLabel(editingSpecialist.time, locale)} · ${editingSpecialist.customerName}`}
            </p>
            <section
              className="type-picker"
              aria-label={t('pickSpecialist')}
            >
              <div className="service-row" role="list">
                {specialists.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    role="listitem"
                    className={`chip chip--person ${pickedSpecialistId === item.id ? 'is-active' : ''}`}
                    disabled={busy}
                    onClick={() => setPickedSpecialistId(item.id)}
                  >
                    <SpecialistAvatar
                      name={item.name}
                      photoUrl={item.photoUrl}
                      colorIndex={index}
                      size="sm"
                    />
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
          </>
        ) : null}
      </BottomSheet>

      <BottomSheet
        open={Boolean(pendingCancel)}
        onDismiss={dismissCancelSheet}
        ariaLabel={t('confirmCancelTitle')}
      >
        <h3>{t('confirmCancelTitle')}</h3>
        <p>{t('confirmCancelBody')}</p>
        <button
          type="button"
          className={`btn btn--danger${cancelBusy ? ' is-loading' : ''}`}
          disabled={cancelBusy}
          aria-busy={cancelBusy}
          onClick={() => void confirmCancelAppointment()}
        >
          {cancelBusy ? <span className="btn__spinner" aria-hidden="true" /> : null}
          {cancelBusy ? t('cancelingAppointment') : t('confirmCancelAction')}
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          disabled={cancelBusy}
          onClick={dismissCancelSheet}
        >
          {t('notNow')}
        </button>
      </BottomSheet>

      {toast ? <Toast message={toast} /> : null}
    </main>
  )
}
