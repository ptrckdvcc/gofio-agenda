import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createAppointment,
  deleteAppointment,
  deleteCustomerAccount,
  getCustomerWaitingListStatus,
  joinCustomerWaitingList,
  leaveCustomerWaitingList,
  listAppointmentTypes,
  listAppointments,
  listBusinessAvailability,
  updateCustomerName,
  type PublicBusiness,
} from '../lib/api'
import { assetUrl } from '../lib/assets'
import type { PendingBooking } from '../lib/booking'
import { customerCanCancelAppointment } from '../lib/businessSettings'
import {
  addDays,
  buildMonthGrid,
  bookingHorizonEnd,
  dayLabel,
  findAdjacentSelectableDay,
  findFirstSelectableDay,
  formatTimeLabel,
  isBeyondBookingHorizon,
  isBookableDay,
  isClosedDate,
  isSameDay,
  monthLabel,
  addMonths,
  normalizeClosedDates,
  normalizeClosedWeekdays,
  normalizeOpenDates,
  startOfDay,
  startOfMonth,
  toDateKey,
  weekdays,
} from '../lib/calendar'
import { DayHeadingNav } from './DayHeadingNav'
import { translateService, useLocale } from '../lib/i18n'
import { formatPriceCents } from '../lib/price'
import {
  normalizeAvailabilityCadence,
  normalizeAvailabilityTemplate,
  windowsForAvailabilityDate,
  type AvailabilityCadence,
  type AvailabilityTemplate,
  DEFAULT_AVAILABILITY_CADENCE,
} from '../lib/availability'
import {
  DEFAULT_OPENING_HOURS,
  breaksBetweenWindows,
  type TimeWindow,
} from '../lib/openingHours'
import {
  DEFAULT_DURATION_MINUTES,
  DEFAULT_SLOT_START_INTERVAL_MINUTES,
  TIMELINE_PX_PER_MINUTE,
  candidateStartTimes,
  compactSlotChipHeight,
  formatDurationLabel,
  minutesToTime,
  normalizeSlotStartInterval,
  overlapsBusy,
  timeToMinutes,
  timelinePxPerMinute,
  type BusyInterval,
} from '../lib/slots'
import { showSpecialistIdentity, specialistsForType } from '../lib/specialists'
import type {
  Appointment,
  AppointmentType,
  Session,
  Specialist,
} from '../lib/types'
import { BottomSheet } from './BottomSheet'
import { SpecialistAvatar } from './SpecialistAvatar'
import { Toast } from './Toast'

type Props = {
  session: Session | null
  business: PublicBusiness
  pendingBooking?: PendingBooking | null
  /** Fase 2 sandbox — account delete forbidden. */
  demo?: boolean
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

function endTimeLabel(time: string, durationMinutes: number, locale: 'es' | 'en') {
  return formatTimeLabel(
    minutesToTime(timeToMinutes(time) + durationMinutes),
    locale,
  )
}

export function BookingCalendar({
  session,
  business,
  pendingBooking = null,
  demo = false,
  onClearPendingBooking,
  onNeedAuth,
  onOpenCustomerLogin,
  onOpenOwnerLogin,
  onLogout,
  onSessionUpdate,
  onAccountDeleted,
}: Props) {
  const { locale, t } = useLocale()
  const initialClosedPolicy = {
    dates: normalizeClosedDates(business.closedDates),
    weekdays: normalizeClosedWeekdays(business.closedWeekdays),
    openDates: normalizeOpenDates(business.openDates),
  }
  const [month, setMonth] = useState(() => {
    const first =
      findFirstSelectableDay(new Date(), initialClosedPolicy) ?? new Date()
    return startOfMonth(first)
  })
  const [selectedDate, setSelectedDate] = useState<Date>(
    () => findFirstSelectableDay(new Date(), initialClosedPolicy) ?? new Date(),
  )
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [closedDates, setClosedDates] = useState<string[]>(
    () => initialClosedPolicy.dates,
  )
  const [closedWeekdays, setClosedWeekdays] = useState<number[]>(
    () => initialClosedPolicy.weekdays,
  )
  const [openDates, setOpenDates] = useState<string[]>(
    () => initialClosedPolicy.openDates,
  )
  const [appointmentTypes, setAppointmentTypes] = useState<AppointmentType[]>(
    [],
  )
  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null)
  const [specialists, setSpecialists] = useState<Specialist[]>(
    () => business.specialists || [],
  )
  const [selectedSpecialistId, setSelectedSpecialistId] = useState<
    string | null
  >(() => business.specialists?.[0]?.id ?? null)
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [busySlots, setBusySlots] = useState<BusyInterval[]>([])
  const [availabilityTemplate, setAvailabilityTemplate] =
    useState<AvailabilityTemplate>(() =>
      normalizeAvailabilityTemplate(
        business.availability,
        business.openingHours || DEFAULT_OPENING_HOURS,
      ),
    )
  const [availabilityCadence, setAvailabilityCadence] =
    useState<AvailabilityCadence>(() =>
      normalizeAvailabilityCadence(
        business.availabilityCadence ?? DEFAULT_AVAILABILITY_CADENCE,
      ),
    )
  const [toast, setToast] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(session?.name ?? '')
  const [nameError, setNameError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pendingCancel, setPendingCancel] = useState<Appointment | null>(null)
  const [cancelBusy, setCancelBusy] = useState(false)
  const [onWaitingList, setOnWaitingList] = useState(false)
  const [waitingListBusy, setWaitingListBusy] = useState(false)
  const pendingHandled = useRef<string | null>(null)

  const grid = useMemo(() => buildMonthGrid(month), [month])
  const selectedKey = toDateKey(selectedDate)
  const weekdayLabels = weekdays(locale)
  const isGuest = !session
  const todayKey = toDateKey(new Date())
  const hasTypes = appointmentTypes.length > 0
  const selectedType =
    appointmentTypes.find((item) => item.id === selectedTypeId) ?? null
  const eligibleSpecialists = useMemo(
    () => specialistsForType(specialists, selectedType),
    [specialists, selectedType],
  )
  // Type first: show eligible specialists only when the business has a real choice.
  const showSpecialistNames = showSpecialistIdentity(specialists.length)
  const showSpecialistRow =
    showSpecialistNames && eligibleSpecialists.length > 0
  const specialistChoiceLocked = eligibleSpecialists.length === 1
  const selectedSpecialist =
    eligibleSpecialists.find((item) => item.id === selectedSpecialistId) ?? null
  const durationMinutes = selectedType?.durationMinutes ?? DEFAULT_DURATION_MINUTES
  const serviceLabel = selectedType?.title ?? business.services[0] ?? 'appointment'
  const displayPriceCents = hasTypes
    ? (selectedType?.priceCents ?? null)
    : (business.defaultPriceCents ?? null)
  const needsSpecialist = eligibleSpecialists.length > 0 && !selectedSpecialist

  function durationWithPriceLabel(mins: number, priceCents: number | null) {
    const duration = formatDurationLabel(mins, locale)
    if (priceCents == null) return duration
    return `${duration} · ${formatPriceCents(priceCents, locale)}`
  }

  function typeChipMeta(item: AppointmentType) {
    return durationWithPriceLabel(item.durationMinutes, item.priceCents ?? null)
  }

  const dayBusy = useMemo(
    () => busySlots.filter((slot) => slot.date === selectedKey),
    [busySlots, selectedKey],
  )

  const maxUpcoming = Math.max(1, business.maxUpcomingAppointments || 1)
  const upcomingAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date >= todayKey && a.businessId === business.id)
        .sort((a, b) =>
          a.date === b.date
            ? a.time.localeCompare(b.time)
            : a.date.localeCompare(b.date),
        ),
    [appointments, todayKey, business.id],
  )
  const existingAppointment = upcomingAppointments[0] ?? null
  const atAppointmentLimit = upcomingAppointments.length >= maxUpcoming

  function limitMessage() {
    if (maxUpcoming <= 1) return t('alreadyHaveAppointment')
    return t('alreadyAtAppointmentLimit', { n: String(maxUpcoming) })
  }

  const closedPolicy = useMemo(
    () => ({
      dates: closedDates,
      weekdays: closedWeekdays,
      openDates,
    }),
    [closedDates, closedWeekdays, openDates],
  )
  const horizonEnd = useMemo(() => bookingHorizonEnd(), [])
  const canGoPrevMonth =
    startOfMonth(month).getTime() > startOfMonth(new Date()).getTime()
  const canGoNextMonth =
    startOfMonth(month).getTime() < startOfMonth(horizonEnd).getTime()
  const prevSelectableDay = useMemo(
    () => findAdjacentSelectableDay(selectedDate, -1, closedPolicy),
    [selectedDate, closedPolicy],
  )
  const nextSelectableDay = useMemo(
    () => findAdjacentSelectableDay(selectedDate, 1, closedPolicy),
    [selectedDate, closedPolicy],
  )

  function goToDay(next: Date) {
    setSelectedDate(next)
    setMonth(startOfMonth(next))
    setSelectedTime(null)
    setConfirming(false)
  }

  const selectedIsHoliday = isClosedDate(selectedDate, closedPolicy)
  const dayWindows = useMemo(
    () =>
      needsSpecialist || selectedIsHoliday || !isBookableDay(selectedDate)
        ? []
        : windowsForAvailabilityDate(
            availabilityTemplate,
            selectedDate,
            availabilityCadence,
          ),
    [
      availabilityTemplate,
      availabilityCadence,
      selectedDate,
      needsSpecialist,
      selectedIsHoliday,
    ],
  )
  const dayBreaks = useMemo(
    () => breaksBetweenWindows(dayWindows),
    [dayWindows],
  )
  const dayClosed = dayWindows.length === 0
  const slotStartIntervalMinutes = normalizeSlotStartInterval(
    business.slotStartIntervalMinutes ?? DEFAULT_SLOT_START_INTERVAL_MINUTES,
  )
  // Coarser start grids stay compact; floor keeps cita/Libre/PAUSA readable.
  const pxPerMin = timelinePxPerMinute(
    TIMELINE_PX_PER_MINUTE,
    slotStartIntervalMinutes,
  )

  const availableStarts = useMemo(() => {
    if (dayClosed) return [] as string[]
    return candidateStartTimes(
      durationMinutes,
      dayWindows,
      slotStartIntervalMinutes,
    ).filter(
      (time) => !overlapsBusy(time, durationMinutes, dayBusy, selectedKey),
    )
  }, [
    durationMinutes,
    dayBusy,
    selectedKey,
    dayWindows,
    dayClosed,
    slotStartIntervalMinutes,
  ])

  /** True when no free starts exist on any open day in the booking horizon. */
  const noSlotsInHorizon = useMemo(() => {
    if (needsSpecialist) return false
    if (atAppointmentLimit) return false
    const end = horizonEnd
    let cursor = startOfDay(new Date())
    while (cursor.getTime() <= end.getTime()) {
      if (
        isBookableDay(cursor) &&
        !isClosedDate(cursor, closedPolicy)
      ) {
        const windows = windowsForAvailabilityDate(
          availabilityTemplate,
          cursor,
          availabilityCadence,
        )
        if (windows.length > 0) {
          const key = toDateKey(cursor)
          const daySlots = busySlots.filter((slot) => slot.date === key)
          const starts = candidateStartTimes(
            durationMinutes,
            windows,
            slotStartIntervalMinutes,
          ).filter(
            (time) =>
              !overlapsBusy(time, durationMinutes, daySlots, key),
          )
          if (starts.length > 0) return false
        }
      }
      cursor = addDays(cursor, 1)
    }
    return true
  }, [
    needsSpecialist,
    atAppointmentLimit,
    horizonEnd,
    closedPolicy,
    availabilityTemplate,
    availabilityCadence,
    busySlots,
    durationMinutes,
    slotStartIntervalMinutes,
  ])

  const timelineStart = dayClosed
    ? timeToMinutes('09:00')
    : timeToMinutes(dayWindows[0].start)
  const timelineEnd = dayClosed
    ? timeToMinutes('18:00')
    : timeToMinutes(dayWindows[dayWindows.length - 1].end)
  const timelineHeight = Math.max((timelineEnd - timelineStart) * pxPerMin, 80)

  const hourMarks = useMemo(() => {
    const marks: number[] = []
    for (let m = timelineStart; m <= timelineEnd; m += 60) marks.push(m)
    return marks
  }, [timelineStart, timelineEnd])

  async function refresh(specialistId = selectedSpecialistId) {
    const [availability, types] = await Promise.all([
      listBusinessAvailability(business.id, specialistId),
      listAppointmentTypes(business.id),
    ])
    const nextSpecialists =
      availability.specialists || business.specialists || []
    setSpecialists(nextSpecialists)
    setBusySlots(
      availability.slots.map((slot) => ({
        date: slot.date,
        time: slot.time,
        durationMinutes: slot.durationMinutes || DEFAULT_DURATION_MINUTES,
        specialistId: slot.specialistId ?? null,
      })),
    )
    setAvailabilityTemplate(
      normalizeAvailabilityTemplate(
        availability.availability,
        availability.openingHours ||
          business.openingHours ||
          DEFAULT_OPENING_HOURS,
      ),
    )
    setAvailabilityCadence(
      normalizeAvailabilityCadence(
        availability.availabilityCadence ??
          business.availabilityCadence ??
          DEFAULT_AVAILABILITY_CADENCE,
      ),
    )
    setClosedDates(
      normalizeClosedDates(
        availability.closedDates ?? business.closedDates ?? [],
      ),
    )
    setClosedWeekdays(
      normalizeClosedWeekdays(
        availability.closedWeekdays ?? business.closedWeekdays ?? [],
      ),
    )
    setOpenDates(
      normalizeOpenDates(availability.openDates ?? business.openDates ?? []),
    )
    setAppointmentTypes(types.types)
    const nextType =
      (selectedTypeId &&
        types.types.find((item) => item.id === selectedTypeId)) ||
      types.types[0] ||
      null
    setSelectedTypeId(nextType?.id ?? null)
    const eligible = specialistsForType(nextSpecialists, nextType)
    setSelectedSpecialistId((current) => {
      if (current && eligible.some((item) => item.id === current)) {
        return current
      }
      return eligible[0]?.id ?? null
    })
    if (session) {
      const [mine, waiting] = await Promise.all([
        listAppointments(),
        business.showWaitingList === true
          ? getCustomerWaitingListStatus(business.id).catch(() => ({
              onWaitingList: false,
            }))
          : Promise.resolve({ onWaitingList: false }),
      ])
      setAppointments(mine.appointments)
      setOnWaitingList(waiting.onWaitingList)
      return mine.appointments
    }
    setAppointments([])
    setOnWaitingList(false)
    return [] as Appointment[]
  }

  useEffect(() => {
    setSpecialists(business.specialists || [])
    setAvailabilityTemplate(
      normalizeAvailabilityTemplate(
        business.availability,
        business.openingHours || DEFAULT_OPENING_HOURS,
      ),
    )
    setAvailabilityCadence(
      normalizeAvailabilityCadence(
        business.availabilityCadence ?? DEFAULT_AVAILABILITY_CADENCE,
      ),
    )
    setClosedDates(normalizeClosedDates(business.closedDates))
    setClosedWeekdays(normalizeClosedWeekdays(business.closedWeekdays))
    setOpenDates(normalizeOpenDates(business.openDates))
  }, [
    business.availability,
    business.availabilityCadence,
    business.openingHours,
    business.specialists,
    business.closedDates,
    business.closedWeekdays,
    business.openDates,
  ])

  useEffect(() => {
    void refresh(selectedSpecialistId).catch(() => {
      setAppointments([])
      setBusySlots([])
      setAppointmentTypes([])
      setSpecialists(business.specialists || [])
      setAvailabilityTemplate(
        normalizeAvailabilityTemplate(
          business.availability,
          business.openingHours || DEFAULT_OPENING_HOURS,
        ),
      )
      setAvailabilityCadence(
        normalizeAvailabilityCadence(
          business.availabilityCadence ?? DEFAULT_AVAILABILITY_CADENCE,
        ),
      )
      setClosedDates(normalizeClosedDates(business.closedDates))
      setClosedWeekdays(normalizeClosedWeekdays(business.closedWeekdays))
      setOpenDates(normalizeOpenDates(business.openDates))
    })
  }, [business.id, session?.phone, selectedSpecialistId])

  useEffect(() => {
    // Keep specialist valid for the selected type; auto-pick when only one is eligible
    // so the locked selected chip can show without a pointless choice.
    if (eligibleSpecialists.length === 0) {
      if (selectedSpecialistId != null) setSelectedSpecialistId(null)
      return
    }
    if (
      selectedSpecialistId &&
      eligibleSpecialists.some((item) => item.id === selectedSpecialistId)
    ) {
      return
    }
    setSelectedSpecialistId(eligibleSpecialists[0].id)
  }, [eligibleSpecialists, selectedSpecialistId])

  useEffect(() => {
    if (dayClosed || !selectedTime) return
    if (!availableStarts.includes(selectedTime)) setSelectedTime(null)
  }, [dayClosed, availableStarts, selectedTime])

  useEffect(() => {
    // Keep selection off closed / vacation days when the policy loads or changes.
    if (pendingBooking) return
    if (atAppointmentLimit && existingAppointment) return
    if (isBookableDay(selectedDate) && !isClosedDate(selectedDate, closedPolicy)) {
      return
    }
    const next = findFirstSelectableDay(new Date(), closedPolicy)
    if (!next || isSameDay(next, selectedDate)) return
    setSelectedDate(next)
    setMonth(startOfMonth(next))
    setSelectedTime(null)
    setConfirming(false)
  }, [
    closedPolicy,
    selectedDate,
    pendingBooking,
    atAppointmentLimit,
    existingAppointment,
  ])

  useEffect(() => {
    if (!atAppointmentLimit || !existingAppointment || selectedTime) return
    const date = parseDateKey(existingAppointment.date)
    setMonth(date)
    setSelectedDate(date)
  }, [atAppointmentLimit, existingAppointment?.id])

  useEffect(() => {
    if (!pendingBooking || !session) return
    const key = [
      pendingBooking.date,
      pendingBooking.time,
      pendingBooking.service,
      pendingBooking.appointmentTypeId ?? '',
      pendingBooking.specialistId ?? '',
      String(pendingBooking.durationMinutes),
    ].join('|')
    if (pendingHandled.current === key) return
    pendingHandled.current = key

    const date = parseDateKey(pendingBooking.date)
    setMonth(date)
    setSelectedDate(date)
    setSelectedTime(pendingBooking.time)
    if (pendingBooking.appointmentTypeId) {
      setSelectedTypeId(pendingBooking.appointmentTypeId)
    }
    if (pendingBooking.specialistId) {
      setSelectedSpecialistId(pendingBooking.specialistId)
    }
    setConfirming(false)

    void (async () => {
      try {
        const mine = await refresh(pendingBooking.specialistId ?? selectedSpecialistId)
        const upcoming = mine.filter(
          (a) => a.date >= toDateKey(new Date()) && a.businessId === business.id,
        )
        if (upcoming.length >= maxUpcoming) {
          setSelectedTime(null)
          showToast(limitMessage())
          return
        }
        const { appointment } = await createAppointment({
          businessId: business.id,
          date: pendingBooking.date,
          time: pendingBooking.time,
          service: pendingBooking.service,
          appointmentTypeId: pendingBooking.appointmentTypeId,
          durationMinutes: pendingBooking.durationMinutes,
          specialistId: pendingBooking.specialistId,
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
    if (
      message === 'Already have an appointment' ||
      message === 'Appointment limit reached'
    ) {
      return limitMessage()
    }
    if (message === 'Business closed that day') {
      return t('holidayClosedDay')
    }
    if (message === 'Date outside booking window') {
      return t('outsideBookingWindow')
    }
    return message || t('cancel')
  }

  function buildPending(time: string): PendingBooking {
    return {
      date: selectedKey,
      time,
      service: serviceLabel,
      durationMinutes,
      appointmentTypeId: selectedType?.id,
      specialistId: selectedSpecialist?.id,
    }
  }

  async function handleBook() {
    if (!selectedTime) return
    if (needsSpecialist) {
      showToast(t('pickSpecialistFirst'))
      return
    }
    if (atAppointmentLimit) {
      setConfirming(false)
      setSelectedTime(null)
      showToast(limitMessage())
      return
    }
    const pending = buildPending(selectedTime)
    if (!session) {
      setConfirming(false)
      onNeedAuth(pending)
      return
    }
    try {
      const { appointment } = await createAppointment({
        businessId: business.id,
        date: pending.date,
        time: pending.time,
        service: pending.service,
        appointmentTypeId: pending.appointmentTypeId,
        durationMinutes: pending.durationMinutes,
        specialistId: pending.specialistId,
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
    if (needsSpecialist) {
      showToast(t('pickSpecialistFirst'))
      return
    }
    if (atAppointmentLimit) {
      showToast(limitMessage())
      return
    }
    setSelectedTime(time)
    setConfirming(true)
  }

  function requestCancel(apt: Appointment) {
    if (cancelBusy) return
    setConfirming(false)
    setEditingName(false)
    setConfirmDelete(false)
    const allowed = customerCanCancelAppointment(
      apt.date,
      apt.time,
      business.allowCancelWithin24h === true,
    )
    if (!allowed) {
      showToast(t('cancelTooLate'))
      return
    }
    setPendingCancel(apt)
  }

  function dismissCancelSheet() {
    if (cancelBusy) return
    setPendingCancel(null)
  }

  async function confirmCancelAppointment() {
    if (!pendingCancel || cancelBusy) return
    const apt = pendingCancel
    setCancelBusy(true)
    try {
      await deleteAppointment(apt.id)
      setPendingCancel(null)
      await refresh()
      showToast(t('canceled'))
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (
        message === 'Cancel not allowed within 24 hours' ||
        message.includes('CANCEL_TOO_LATE')
      ) {
        showToast(t('cancelTooLate'))
      } else {
        showToast(message || t('cancelTooLate'))
      }
      await refresh().catch(() => undefined)
    } finally {
      setCancelBusy(false)
    }
  }

  async function handleJoinWaitingList() {
    if (!session || waitingListBusy) {
      if (!session) onOpenCustomerLogin()
      return
    }
    setWaitingListBusy(true)
    try {
      await joinCustomerWaitingList(business.id)
      setOnWaitingList(true)
      showToast(t('waitingListAdded'))
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      showToast(message || t('waitingListJoin'))
    } finally {
      setWaitingListBusy(false)
    }
  }

  async function handleLeaveWaitingList() {
    if (!session || waitingListBusy) return
    setWaitingListBusy(true)
    try {
      await leaveCustomerWaitingList(business.id)
      setOnWaitingList(false)
      showToast(t('waitingListRemoved'))
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      showToast(message || t('waitingListLeave'))
    } finally {
      setWaitingListBusy(false)
    }
  }

  function openEditName() {
    if (!session) return
    setNameDraft(session.name)
    setNameError('')
    setEditingName(true)
    setConfirmDelete(false)
    setConfirming(false)
    setPendingCancel(null)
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
      {session && business.showWaitingList === true && onWaitingList ? (
        <div className="waiting-list-banner fade-in" role="status">
          <p>{t('waitingListBanner')}</p>
          <button
            type="button"
            className="linkish"
            disabled={waitingListBusy}
            onClick={() => void handleLeaveWaitingList()}
          >
            {t('waitingListLeave')}
          </button>
        </div>
      ) : null}
      <header className="calendar__top fade-in">
        <div>
          {(business.address || '').trim() ? (
            <a
              className="eyebrow eyebrow--link"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address.trim())}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('openInMaps')}
            >
              {business.address.trim()}
            </a>
          ) : (
            <p className="eyebrow">{t('categoryPhysio')}</p>
          )}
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
                {!demo ? (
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
                ) : null}
              </div>
            </div>
          ) : null}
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
            disabled={!canGoPrevMonth}
            onClick={() => {
              if (!canGoPrevMonth) return
              setMonth((m) => addMonths(m, -1))
            }}
          >
            ‹
          </button>
          <h2>{monthLabel(month, locale)}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('nextMonth')}
            disabled={!canGoNextMonth}
            onClick={() => {
              if (!canGoNextMonth) return
              setMonth((m) => addMonths(m, 1))
            }}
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
            const holiday = isClosedDate(day, closedPolicy)
            const beyond = isBeyondBookingHorizon(day)
            const disabled = !isBookableDay(day) || holiday
            const selected = !holiday && isSameDay(day, selectedDate)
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
                  holiday ? 'is-closed-mark' : '',
                  disabled ? 'is-disabled' : '',
                  beyond ? 'is-beyond-horizon' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={disabled}
                aria-disabled={disabled}
                onClick={() => {
                  if (disabled) return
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

      {hasTypes ? (
        <section className="type-picker slide-up" aria-label={t('pickType')}>
          <div className="service-row" role="list">
            {appointmentTypes.map((item) => (
              <button
                key={item.id}
                type="button"
                role="listitem"
                className={`chip ${selectedTypeId === item.id ? 'is-active' : ''}`}
                disabled={atAppointmentLimit}
                onClick={() => {
                  setSelectedTypeId(item.id)
                  const nextEligible = specialistsForType(specialists, item)
                  setSelectedSpecialistId((current) => {
                    if (
                      current &&
                      nextEligible.some((row) => row.id === current)
                    ) {
                      return current
                    }
                    // Invalid for the new type → reset (auto-pick sole eligible).
                    return nextEligible[0]?.id ?? null
                  })
                  setSelectedTime(null)
                  setConfirming(false)
                }}
              >
                <span className="chip__title">{item.title}</span>
                <span className="chip__meta">{typeChipMeta(item)}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {showSpecialistRow ? (
        <section
          className="type-picker slide-up"
          aria-label={t('pickSpecialist')}
        >
          <div className="service-row" role="list">
            {eligibleSpecialists.map((item) => {
              const active = selectedSpecialistId === item.id
              const avatar = (
                <SpecialistAvatar
                  name={item.name}
                  photoUrl={item.photoUrl}
                  colorIndex={Math.max(
                    0,
                    specialists.findIndex((s) => s.id === item.id),
                  )}
                  size="sm"
                />
              )
              // Sole eligible specialist: keep selected look, no pointless choice.
              if (specialistChoiceLocked) {
                return (
                  <span
                    key={item.id}
                    role="listitem"
                    className="chip chip--person is-active"
                    aria-current="true"
                  >
                    {avatar}
                    <span className="chip__title">{item.name}</span>
                  </span>
                )
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  role="listitem"
                  className={`chip chip--person ${active ? 'is-active' : ''}`}
                  disabled={atAppointmentLimit}
                  onClick={() => {
                    setSelectedSpecialistId(item.id)
                    setSelectedTime(null)
                    setConfirming(false)
                  }}
                >
                  {avatar}
                  <span className="chip__title">{item.name}</span>
                </button>
              )
            })}
          </div>
        </section>
      ) : null}

      <section className="calendar__day slide-up delay-1">
        <DayHeadingNav
          date={selectedDate}
          canGoPrev={Boolean(prevSelectableDay)}
          canGoNext={Boolean(nextSelectableDay)}
          onPrev={() => {
            if (prevSelectableDay) goToDay(prevSelectableDay)
          }}
          onNext={() => {
            if (nextSelectableDay) goToDay(nextSelectableDay)
          }}
        >
          <p className="muted">
            {atAppointmentLimit
              ? limitMessage()
              : `${t('pickTime')} · ${durationWithPriceLabel(durationMinutes, displayPriceCents)}`}
          </p>
        </DayHeadingNav>

        {upcomingAppointments.length > 0 ? (
          <div className="my-bookings">
            <h4>
              {upcomingAppointments.length === 1
                ? t('yourAppointment')
                : t('yourAppointments')}
            </h4>
            {upcomingAppointments.map((apt) => (
              <div key={apt.id} className="booking-row">
                <div>
                  <strong>
                    {dayLabel(parseDateKey(apt.date), locale)} ·{' '}
                    {formatTimeLabel(apt.time, locale)}
                    {' – '}
                    {endTimeLabel(
                      apt.time,
                      apt.durationMinutes || DEFAULT_DURATION_MINUTES,
                      locale,
                    )}
                  </strong>
                  <span>{translateService(t, apt.service)}</span>
                </div>
                <button
                  type="button"
                  className="linkish"
                  onClick={() => requestCancel(apt)}
                >
                  {t('cancelAppointment')}
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {business.showWaitingList === true &&
        noSlotsInHorizon &&
        !onWaitingList &&
        !atAppointmentLimit ? (
          <div className="waiting-list-offer panel">
            <p>{t('waitingListJoinHelp')}</p>
            <button
              type="button"
              className="btn btn--primary"
              disabled={waitingListBusy}
              onClick={() => void handleJoinWaitingList()}
            >
              {isGuest ? t('signInToBook') : t('waitingListJoin')}
            </button>
          </div>
        ) : null}

        {needsSpecialist ? (
          <p className="muted empty-state">{t('pickSpecialistFirst')}</p>
        ) : selectedIsHoliday ? (
          <p className="muted empty-state">{t('holidayClosedDay')}</p>
        ) : dayClosed ? (
          <p className="muted empty-state">{t('closedDay')}</p>
        ) : (
        <div
          className="day-timeline"
          role="radiogroup"
          aria-label={t('pickTime')}
          style={{ height: timelineHeight }}
        >
          {hourMarks.map((mark) => (
            <div
              key={mark}
              className="day-timeline__hour"
              style={{ top: (mark - timelineStart) * pxPerMin }}
            >
              <span>{formatTimeLabel(minutesToTime(mark), locale)}</span>
            </div>
          ))}

          {dayBreaks.map((gap: TimeWindow) => (
            <div
              key={`${gap.start}-${gap.end}`}
              className="day-timeline__break"
              style={{
                top: (timeToMinutes(gap.start) - timelineStart) * pxPerMin,
                height:
                  (timeToMinutes(gap.end) - timeToMinutes(gap.start)) *
                  pxPerMin,
              }}
            >
              <span>{t('lunchBreak')}</span>
            </div>
          ))}

          {dayBusy.map((slot) => {
            const top = (timeToMinutes(slot.time) - timelineStart) * pxPerMin
            const height = slot.durationMinutes * pxPerMin
            const mine = upcomingAppointments.find(
              (apt) =>
                apt.date === selectedKey &&
                apt.time === slot.time &&
                (apt.durationMinutes || DEFAULT_DURATION_MINUTES) ===
                  slot.durationMinutes &&
                (!slot.specialistId ||
                  !apt.specialistId ||
                  apt.specialistId === slot.specialistId),
            )
            const mineSpecialist =
              showSpecialistNames && mine?.specialistId
                ? specialists.find((item) => item.id === mine.specialistId) ??
                  (business.specialists || []).find(
                    (item) => item.id === mine.specialistId,
                  ) ??
                  null
                : null
            return (
              <div
                key={`${slot.time}-${slot.durationMinutes}`}
                className={`day-timeline__busy ${mine ? 'is-mine' : ''}${
                  mineSpecialist ? ' has-specialist' : ''
                }`}
                style={{ top, height: Math.max(height, 18) }}
              >
                <strong>{formatTimeLabel(slot.time, locale)}</strong>
                <span>
                  {mineSpecialist ? (
                    <span className="specialist-inline">
                      <SpecialistAvatar
                        name={mineSpecialist.name}
                        photoUrl={mineSpecialist.photoUrl}
                        colorIndex={Math.max(
                          0,
                          specialists.findIndex(
                            (item) => item.id === mineSpecialist.id,
                          ),
                        )}
                        size="xs"
                      />
                      <span className="specialist-inline__name">
                        {mineSpecialist.name}
                      </span>
                    </span>
                  ) : null}
                  {mineSpecialist ? ' · ' : null}
                  {mine
                    ? translateService(t, mine.service)
                    : t('busyBlock')}
                  {' · '}
                  {formatDurationLabel(slot.durationMinutes, locale)}
                </span>
              </div>
            )
          })}

          {!atAppointmentLimit && selectedTime ? (
            <div
              className="day-timeline__preview"
              aria-hidden
              style={{
                top: (timeToMinutes(selectedTime) - timelineStart) * pxPerMin,
                height: durationMinutes * pxPerMin,
              }}
            />
          ) : null}

          {!atAppointmentLimit
            ? availableStarts.map((time) => {
                const top = (timeToMinutes(time) - timelineStart) * pxPerMin
                // Compact start cell ≈ one cadence step after density compress.
                const height = compactSlotChipHeight(
                  pxPerMin,
                  slotStartIntervalMinutes,
                )
                const active = selectedTime === time
                return (
                  <button
                    key={time}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`day-timeline__slot ${active ? 'is-active' : ''}`}
                    style={{ top, height }}
                    onClick={() => selectSlot(time)}
                  >
                    <strong>{formatTimeLabel(time, locale)}</strong>
                    <span>
                      {t('freeStart')} ·{' '}
                      {durationWithPriceLabel(durationMinutes, displayPriceCents)}
                    </span>
                  </button>
                )
              })
            : null}
        </div>
        )}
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

      <footer className="brand-footer fade-in delay-3" aria-label="gofio agenda">
        <img
          src={assetUrl('gofio-logo.png')}
          alt="gofio"
          className="login__logo brand-footer__logo"
        />
        <p className="login__brand brand-footer__brand">agenda</p>
        <p className="login__tagline brand-footer__tagline">{t('tagline')}</p>
      </footer>

      <BottomSheet
        open={Boolean(confirming && selectedTime)}
        onDismiss={() => setConfirming(false)}
        ariaLabel={t('confirmBooking')}
      >
        <h3>{t('confirmBooking')}</h3>
        <p>
          {t('withStudio', {
            service: translateService(t, serviceLabel),
            name:
              showSpecialistNames && selectedSpecialist?.name
                ? selectedSpecialist.name
                : business.name,
          })}
        </p>
        {selectedTime ? (
          <p className="sheet__when">
            {dayLabel(selectedDate, locale)} ·{' '}
            {formatTimeLabel(selectedTime, locale)}
            {' – '}
            {endTimeLabel(selectedTime, durationMinutes, locale)}
            {' · '}
            {durationWithPriceLabel(durationMinutes, displayPriceCents)}
          </p>
        ) : null}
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
      </BottomSheet>

      <BottomSheet
        open={editingName}
        onDismiss={() => setEditingName(false)}
        ariaLabel={t('editNameTitle')}
        as="form"
        onSubmit={(e) => void handleSaveName(e)}
      >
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
      </BottomSheet>

      <BottomSheet
        open={confirmDelete}
        onDismiss={() => setConfirmDelete(false)}
        ariaLabel={t('deleteTitle')}
      >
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
