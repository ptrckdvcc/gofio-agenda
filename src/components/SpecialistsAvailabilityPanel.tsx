import { useEffect, useMemo, useRef, useState } from 'react'
import {
  getMyAvailability,
  getMyClosedDates,
  listAppointments,
  listMySpecialists,
  saveMyAvailability,
  updateBusinessProfile,
  updateSpecialist,
  type PublicBusiness,
} from '../lib/api'
import {
  normalizeAvailabilityCadence,
  normalizeAvailabilityTemplate,
  syncTemplateToWeekly,
  templateFromOpeningHours,
  type AvailabilityCadence,
  type AvailabilityTemplate,
  DEFAULT_AVAILABILITY_CADENCE,
} from '../lib/availability'
import {
  normalizeClosedDates,
  normalizeClosedWeekdays,
  normalizeOpenDates,
  type ClosedDaysPolicy,
} from '../lib/bookingHorizon'
import { useLocale } from '../lib/i18n'
import { specialistColorAt } from '../lib/specialistColors'
import type { Appointment, Specialist } from '../lib/types'
import {
  AvailabilityEditor,
  type EditorSpecialist,
} from './AvailabilityEditor'
import { Toast } from './Toast'

type SpecialistRow = Specialist & { availability: AvailabilityTemplate }

type Props = {
  business: PublicBusiness
  onBusinessTouch?: () => void
  /** Bump when Vacaciones saves so the open-day window refreshes. */
  closedDaysRevision?: number
}

const AVAILABILITY_FLUSH_MS = 350
const BUSINESS_KEY = 'business'

/** Settings Disponibilidad grid (under Especialistas CRUD). */
export function SpecialistsAvailabilityPanel({
  business,
  onBusinessTouch,
  closedDaysRevision = 0,
}: Props) {
  const { t } = useLocale()
  const [specialists, setSpecialists] = useState<SpecialistRow[]>([])
  const [businessAvailability, setBusinessAvailability] =
    useState<AvailabilityTemplate>(() =>
      normalizeAvailabilityTemplate(
        business.availability,
        business.openingHours,
      ),
    )
  const [cadence, setCadence] = useState<AvailabilityCadence>(() =>
    normalizeAvailabilityCadence(
      business.availabilityCadence ?? DEFAULT_AVAILABILITY_CADENCE,
    ),
  )
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [closedPolicy, setClosedPolicy] = useState<ClosedDaysPolicy>(() => ({
    dates: normalizeClosedDates(business.closedDates),
    weekdays: normalizeClosedWeekdays(business.closedWeekdays),
    openDates: normalizeOpenDates(business.openDates),
  }))
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [toast, setToast] = useState('')

  const confirmedBusiness = useRef(businessAvailability)
  const confirmedSpecialists = useRef(
    new Map<string, { name: string; availability: AvailabilityTemplate }>(),
  )
  const pendingAvailability = useRef(new Map<string, AvailabilityTemplate>())
  const availabilityFlushTimer = useRef<number | null>(null)
  const availabilityFlushing = useRef(false)
  const toastTimer = useRef<number | null>(null)

  const editorSpecialists: EditorSpecialist[] = useMemo(
    () =>
      specialists.map((item, index) => ({
        id: item.id,
        name: item.name,
        color: specialistColorAt(index),
        photoUrl: item.photoUrl,
        availability: item.availability,
      })),
    [specialists],
  )

  function showToast(message: string) {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2800)
  }

  function rememberConfirmed(rows: SpecialistRow[], biz: AvailabilityTemplate) {
    confirmedBusiness.current = biz
    const next = new Map<
      string,
      { name: string; availability: AvailabilityTemplate }
    >()
    for (const row of rows) {
      next.set(row.id, {
        name: row.name,
        availability: row.availability,
      })
    }
    confirmedSpecialists.current = next
  }

  async function refresh() {
    const [mine, biz, apts, closed] = await Promise.all([
      listMySpecialists(),
      getMyAvailability(),
      listAppointments(),
      getMyClosedDates(),
    ])
    const availability = normalizeAvailabilityTemplate(
      biz.availability,
      biz.openingHours ?? business.openingHours,
    )
    setSpecialists(mine.specialists.filter((item) => item.active !== false))
    setBusinessAvailability(availability)
    setCadence(
      normalizeAvailabilityCadence(
        biz.availabilityCadence ??
          business.availabilityCadence ??
          DEFAULT_AVAILABILITY_CADENCE,
      ),
    )
    setAppointments(apts.appointments)
    setClosedPolicy({
      dates: normalizeClosedDates(closed.closedDates),
      weekdays: normalizeClosedWeekdays(closed.closedWeekdays),
      openDates: normalizeOpenDates(closed.openDates),
    })
    rememberConfirmed(mine.specialists, availability)
  }

  useEffect(() => {
    void refresh().catch(() => {
      setLoadError(t('apiUnavailable'))
      const fallback = templateFromOpeningHours(business.openingHours)
      setBusinessAvailability(fallback)
      confirmedBusiness.current = fallback
      setClosedPolicy({
        dates: normalizeClosedDates(business.closedDates),
        weekdays: normalizeClosedWeekdays(business.closedWeekdays),
        openDates: normalizeOpenDates(business.openDates),
      })
    })
    return () => {
      if (availabilityFlushTimer.current) {
        window.clearTimeout(availabilityFlushTimer.current)
      }
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
  }, [business.id, closedDaysRevision])

  function scheduleAvailabilityFlush() {
    setSaving(true)
    if (availabilityFlushTimer.current) {
      window.clearTimeout(availabilityFlushTimer.current)
    }
    availabilityFlushTimer.current = window.setTimeout(() => {
      void flushAvailability()
    }, AVAILABILITY_FLUSH_MS)
  }

  async function flushAvailability() {
    if (availabilityFlushing.current) return
    if (pendingAvailability.current.size === 0) {
      setSaving(false)
      return
    }
    availabilityFlushing.current = true
    const batch = new Map(pendingAvailability.current)
    pendingAvailability.current.clear()

    try {
      await Promise.all(
        [...batch.entries()].map(async ([key, template]) => {
          if (key === BUSINESS_KEY) {
            const saved = await saveMyAvailability(template)
            confirmedBusiness.current = saved.availability
            if (!pendingAvailability.current.has(BUSINESS_KEY)) {
              setBusinessAvailability(saved.availability)
            }
            return
          }
          const { specialist } = await updateSpecialist(key, {
            availability: template,
          })
          const prev = confirmedSpecialists.current.get(key)
          confirmedSpecialists.current.set(key, {
            name: prev?.name ?? specialist.name,
            availability: specialist.availability,
          })
          if (!pendingAvailability.current.has(key)) {
            setSpecialists((rows) =>
              rows.map((row) =>
                row.id === specialist.id
                  ? { ...row, availability: specialist.availability }
                  : row,
              ),
            )
          }
        }),
      )
      onBusinessTouch?.()
    } catch {
      pendingAvailability.current.clear()
      setBusinessAvailability(confirmedBusiness.current)
      setSpecialists((rows) =>
        rows.map((row) => {
          const confirmed = confirmedSpecialists.current.get(row.id)
          return confirmed
            ? {
                ...row,
                name: confirmed.name,
                availability: confirmed.availability,
              }
            : row
        }),
      )
      showToast(t('availabilitySaveFailed'))
    } finally {
      availabilityFlushing.current = false
      if (pendingAvailability.current.size > 0) {
        scheduleAvailabilityFlush()
      } else {
        setSaving(false)
      }
    }
  }

  async function queueBusinessAvailability(next: AvailabilityTemplate) {
    setBusinessAvailability(next)
    pendingAvailability.current.set(BUSINESS_KEY, next)
    scheduleAvailabilityFlush()
  }

  async function queueSpecialistAvailability(
    id: string,
    next: AvailabilityTemplate,
  ) {
    setSpecialists((rows) =>
      rows.map((row) =>
        row.id === id ? { ...row, availability: next } : row,
      ),
    )
    pendingAvailability.current.set(id, next)
    scheduleAvailabilityFlush()
  }

  async function chooseCadence(next: AvailabilityCadence) {
    const resolved = normalizeAvailabilityCadence(next)
    if (resolved === cadence) return
    const previous = cadence
    setCadence(resolved)
    setSaving(true)
    try {
      const result = await updateBusinessProfile({
        availabilityCadence: resolved,
      })
      const saved = normalizeAvailabilityCadence(
        result.business.availabilityCadence,
      )
      setCadence(saved)
      if (saved === 'weekly') {
        const syncedBiz = syncTemplateToWeekly(businessAvailability)
        setBusinessAvailability(syncedBiz)
        confirmedBusiness.current = syncedBiz
        setSpecialists((rows) => {
          const nextRows = rows.map((row) => ({
            ...row,
            availability: syncTemplateToWeekly(row.availability),
          }))
          rememberConfirmed(nextRows, syncedBiz)
          return nextRows
        })
      }
      onBusinessTouch?.()
    } catch {
      setCadence(previous)
      showToast(t('availabilitySaveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="specialists-panel">
      <section className="panel">
        <h3>{t('availability')}</h3>
        {loadError ? <p className="form-error">{loadError}</p> : null}
        <AvailabilityEditor
          businessAvailability={businessAvailability}
          specialists={editorSpecialists}
          appointments={appointments}
          closedPolicy={closedPolicy}
          cadence={cadence}
          onCadenceChange={chooseCadence}
          saving={saving}
          onSaveBusiness={queueBusinessAvailability}
          onSaveSpecialist={queueSpecialistAvailability}
        />
      </section>

      {toast ? <Toast message={toast} /> : null}
    </div>
  )
}
