import { useEffect, useMemo, useState } from 'react'
import {
  createOwnerAppointment,
  deleteAppointment,
  getMyAvailability,
  getMyClosedDates,
  listBusinessCustomers,
  listMyAppointmentTypes,
  listMySpecialists,
  rescheduleAppointment,
  type BusinessCustomer,
  type PublicBusiness,
} from '../lib/api'
import {
  addMonths,
  bookingHorizonEnd,
  buildMonthGrid,
  dayLabel,
  findAdjacentSelectableDay,
  findFirstSelectableDay,
  formatTimeLabel,
  isBeyondBookingHorizon,
  isBookableDay,
  isClosedDate,
  isSameDay,
  monthLabel,
  normalizeClosedDates,
  normalizeClosedWeekdays,
  normalizeOpenDates,
  parseDateKey,
  startOfMonth,
  toDateKey,
  weekdays,
} from '../lib/calendar'
import { DayHeadingNav } from './DayHeadingNav'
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
import { translateService, useLocale } from '../lib/i18n'
import { formatPriceCents } from '../lib/price'
import {
  formatPhoneDisplay,
  isValidPhoneForPrefix,
  normalizePhoneForPrefix,
} from '../lib/phone'
import {
  DEFAULT_DURATION_MINUTES,
  DEFAULT_SLOT_START_INTERVAL_MINUTES,
  SLOT_STEP_MINUTES,
  cadenceStartsInWindows,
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
import {
  isSpecialistAllowedForType,
  showSpecialistIdentity,
} from '../lib/specialists'
import { specialistColorAt } from '../lib/specialistColors'
import type { Appointment, AppointmentType, Specialist } from '../lib/types'
import { BottomSheet } from './BottomSheet'
import { SpecialistAvatar } from './SpecialistAvatar'
import { Toast } from './Toast'

function mergeTimeWindows(windows: TimeWindow[]): TimeWindow[] {
  const sorted = [...windows].sort(
    (a, b) => timeToMinutes(a.start) - timeToMinutes(b.start),
  )
  const out: TimeWindow[] = []
  for (const window of sorted) {
    const prev = out[out.length - 1]
    if (!prev || timeToMinutes(window.start) > timeToMinutes(prev.end)) {
      out.push({ ...window })
      continue
    }
    if (timeToMinutes(window.end) > timeToMinutes(prev.end)) {
      prev.end = window.end
    }
  }
  return out
}

/** Compact browse mode (~42px/hour). Move/create denser for 15-min chips. */
const OWNER_VIEW_PX_PER_MIN = 0.7
const OWNER_MOVE_PX_PER_MIN = 1.25

type PendingCreate = {
  date: string
  time: string
  durationMinutes: number
  service: string
  appointmentTypeId?: string
  specialistId: string | null
}

type PendingMove = {
  date: string
  time: string
  specialistId: string | null
}

type Props = {
  business: PublicBusiness
  appointments: Appointment[]
  onChanged: () => Promise<void> | void
}

export function OwnerAgendaCalendar({
  business,
  appointments,
  onChanged,
}: Props) {
  const { locale, t } = useLocale()
  const callingPrefix = business.callingPrefix || '34'
  const slotStartIntervalMinutes = normalizeSlotStartInterval(
    business.slotStartIntervalMinutes ?? DEFAULT_SLOT_START_INTERVAL_MINUTES,
  )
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
  const [selectedDate, setSelectedDate] = useState(
    () => findFirstSelectableDay(new Date(), initialClosedPolicy) ?? new Date(),
  )
  const [closedDates, setClosedDates] = useState<string[]>(
    () => initialClosedPolicy.dates,
  )
  const [closedWeekdays, setClosedWeekdays] = useState<number[]>(
    () => initialClosedPolicy.weekdays,
  )
  const [openDates, setOpenDates] = useState<string[]>(
    () => initialClosedPolicy.openDates,
  )
  const [specialists, setSpecialists] = useState<Specialist[]>(
    () => business.specialists || [],
  )
  const [businessTemplate, setBusinessTemplate] = useState<AvailabilityTemplate>(
    () =>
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
  const [specialistTemplates, setSpecialistTemplates] = useState<
    Map<string, AvailabilityTemplate>
  >(() => new Map())
  const [appointmentTypes, setAppointmentTypes] = useState<AppointmentType[]>(
    [],
  )
  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null)
  const [viewing, setViewing] = useState<Appointment | null>(null)
  const [pendingCancel, setPendingCancel] = useState<Appointment | null>(null)
  const [cancelBusy, setCancelBusy] = useState(false)
  const [moving, setMoving] = useState<Appointment | null>(null)
  const [targetSpecialistId, setTargetSpecialistId] = useState<string | null>(
    null,
  )
  const [specialistSheetOpen, setSpecialistSheetOpen] = useState(false)
  const [sheetSpecialistId, setSheetSpecialistId] = useState<string | null>(
    null,
  )
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null)
  const [pendingCreate, setPendingCreate] = useState<PendingCreate | null>(null)
  const [customers, setCustomers] = useState<BusinessCustomer[]>([])
  const [customerQuery, setCustomerQuery] = useState('')
  const [customerListOpen, setCustomerListOpen] = useState(false)
  const [customerPick, setCustomerPick] = useState<
    | { kind: 'existing'; customer: BusinessCustomer }
    | { kind: 'new'; name: string }
    | null
  >(null)
  const [newPhone, setNewPhone] = useState('')
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)

  const grid = useMemo(() => buildMonthGrid(month), [month])
  const weekdayLabels = weekdays(locale)
  const selectedKey = toDateKey(selectedDate)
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
  const hasSpecialists = specialists.length > 0
  const showSpecialistNames = showSpecialistIdentity(specialists.length)
  const selectedIsHoliday = isClosedDate(selectedDate, closedPolicy)
  const selectedType =
    appointmentTypes.find((item) => item.id === selectedTypeId) ?? null
  const createDurationMinutes =
    selectedType?.durationMinutes || DEFAULT_DURATION_MINUTES
  const createService = selectedType?.title || 'appointment'

  function typeChipMeta(item: AppointmentType) {
    const duration = formatDurationLabel(item.durationMinutes, locale)
    if (item.priceCents == null) return duration
    return `${duration} · ${formatPriceCents(item.priceCents, locale)}`
  }

  function goToDay(next: Date) {
    setSelectedDate(next)
    setMonth(startOfMonth(next))
  }

  useEffect(() => {
    if (isBookableDay(selectedDate) && !isClosedDate(selectedDate, closedPolicy)) {
      return
    }
    const next = findFirstSelectableDay(new Date(), closedPolicy)
    if (!next || isSameDay(next, selectedDate)) return
    setSelectedDate(next)
    setMonth(startOfMonth(next))
  }, [closedPolicy, selectedDate])

  useEffect(() => {
    let cancelled = false
    void Promise.all([
      getMyClosedDates(),
      listMySpecialists(),
      getMyAvailability(),
      listMyAppointmentTypes(),
      listBusinessCustomers(),
    ])
      .then(([closed, mine, avail, types, cust]) => {
        if (cancelled) return
        setClosedDates(normalizeClosedDates(closed.closedDates))
        setClosedWeekdays(normalizeClosedWeekdays(closed.closedWeekdays))
        setOpenDates(normalizeOpenDates(closed.openDates))
        setSpecialists(
          mine.specialists.filter((item) => item.active !== false),
        )
        const map = new Map<string, AvailabilityTemplate>()
        for (const row of mine.specialists) {
          map.set(
            row.id,
            normalizeAvailabilityTemplate(
              row.availability,
              business.openingHours || DEFAULT_OPENING_HOURS,
            ),
          )
        }
        setSpecialistTemplates(map)
        setBusinessTemplate(
          normalizeAvailabilityTemplate(
            avail.availability,
            avail.openingHours || business.openingHours || DEFAULT_OPENING_HOURS,
          ),
        )
        setAvailabilityCadence(
          normalizeAvailabilityCadence(
            avail.availabilityCadence ??
              business.availabilityCadence ??
              DEFAULT_AVAILABILITY_CADENCE,
          ),
        )
        setAppointmentTypes(types.types)
        setSelectedTypeId((current) => {
          if (current && types.types.some((item) => item.id === current)) {
            return current
          }
          return types.types[0]?.id ?? null
        })
        setCustomers(cust.customers)
      })
      .catch(() => {
        /* keep seeded state */
      })
    return () => {
      cancelled = true
    }
  }, [business.openingHours, business.id])

  const dayAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date === selectedKey)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [appointments, selectedKey],
  )

  const rescheduleSpecialistId = moving
    ? targetSpecialistId ?? moving.specialistId ?? specialists[0]?.id ?? null
    : null

  /** Specialist used for free-slot math while moving; browse shows everyone. */
  const activeSpecialistId = moving ? rescheduleSpecialistId : null

  const templateOf = (specialistId: string | null | undefined) => {
    if (specialistId) {
      const found = specialistTemplates.get(specialistId)
      if (found) return found
    }
    return businessTemplate
  }

  const dayWindows = useMemo(() => {
    if (selectedIsHoliday || !isBookableDay(selectedDate)) {
      return [] as TimeWindow[]
    }
    if (hasSpecialists) {
      if (moving) {
        if (!activeSpecialistId) return [] as TimeWindow[]
        return windowsForAvailabilityDate(
          templateOf(activeSpecialistId),
          selectedDate,
          availabilityCadence,
        )
      }
      // Browse: shared envelope of every specialist's windows that day.
      const merged: TimeWindow[] = []
      for (const item of specialists) {
        merged.push(
          ...windowsForAvailabilityDate(
            templateOf(item.id),
            selectedDate,
            availabilityCadence,
          ),
        )
      }
      return mergeTimeWindows(merged)
    }
    return windowsForAvailabilityDate(
      businessTemplate,
      selectedDate,
      availabilityCadence,
    )
  }, [
    selectedIsHoliday,
    selectedDate,
    hasSpecialists,
    moving,
    activeSpecialistId,
    businessTemplate,
    specialistTemplates,
    specialists,
    availabilityCadence,
  ])

  const dayBreaks = useMemo(
    () => breaksBetweenWindows(dayWindows),
    [dayWindows],
  )
  const dayClosed = dayWindows.length === 0

  const durationMinutes = moving
    ? moving.durationMinutes || DEFAULT_DURATION_MINUTES
    : createDurationMinutes

  function busyForSpecialist(
    specialistId: string | null,
    ignoreId?: string,
  ): BusyInterval[] {
    return appointments
      .filter((a) => {
        if (a.date !== selectedKey) return false
        if (ignoreId && a.id === ignoreId) return false
        if (hasSpecialists) return a.specialistId === specialistId
        return true
      })
      .map((a) => ({
        date: a.date,
        time: a.time,
        durationMinutes: a.durationMinutes || DEFAULT_DURATION_MINUTES,
      }))
  }

  const busyForSlots: BusyInterval[] = useMemo(() => {
    if (hasSpecialists && moving) {
      return busyForSpecialist(activeSpecialistId, moving.id)
    }
    if (hasSpecialists) return []
    return busyForSpecialist(null, moving?.id)
  }, [
    appointments,
    selectedKey,
    moving,
    hasSpecialists,
    activeSpecialistId,
  ])

  /** Browse (multi): times free for ≥1 specialist → map time → free specialist ids. */
  const freeSpecialistsByTime = useMemo(() => {
    const map = new Map<string, string[]>()
    if (!hasSpecialists || moving || dayClosed || selectedIsHoliday) return map
    // Owner can force any specialist; do not filter by type mapping here.
    for (const item of specialists) {
      const windows = windowsForAvailabilityDate(
        templateOf(item.id),
        selectedDate,
        availabilityCadence,
      )
      if (windows.length === 0) continue
      const busy = busyForSpecialist(item.id)
      for (const time of cadenceStartsInWindows(
        windows,
        slotStartIntervalMinutes,
      )) {
        const window = windows.find((itemWindow) => {
          const start = timeToMinutes(itemWindow.start)
          const end = timeToMinutes(itemWindow.end)
          const at = timeToMinutes(time)
          return at >= start && at < end
        })
        const remaining = window
          ? timeToMinutes(window.end) - timeToMinutes(time)
          : 0
        const fitDuration = Math.max(
          1,
          Math.min(durationMinutes, remaining),
        )
        if (overlapsBusy(time, fitDuration, busy, selectedKey)) continue
        const list = map.get(time) ?? []
        list.push(item.id)
        map.set(time, list)
      }
    }
    return map
  }, [
    hasSpecialists,
    moving,
    dayClosed,
    selectedIsHoliday,
    specialists,
    specialistTemplates,
    businessTemplate,
    availabilityCadence,
    selectedDate,
    durationMinutes,
    appointments,
    selectedKey,
    slotStartIntervalMinutes,
  ])

  /** Shared-grid: booked blocks that Libre chips must not cover. */
  const dayBusyVisual: BusyInterval[] = useMemo(
    () =>
      dayAppointments
        .filter((a) => !moving || a.id !== moving.id)
        .map((a) => ({
          date: a.date,
          time: a.time,
          durationMinutes: a.durationMinutes || DEFAULT_DURATION_MINUTES,
        })),
    [dayAppointments, moving],
  )

  const availableStarts = useMemo(() => {
    if (dayClosed || selectedIsHoliday) return [] as string[]
    const notOverBooked = (time: string) =>
      !overlapsBusy(time, SLOT_STEP_MINUTES, dayBusyVisual, selectedKey)
    if (hasSpecialists && !moving) {
      // Shared timeline: never paint Libre chips over a booked cita block.
      return [...freeSpecialistsByTime.keys()].filter(notOverBooked).sort()
    }
    if (hasSpecialists && !activeSpecialistId) return [] as string[]
    return candidateStartTimes(
      durationMinutes,
      dayWindows,
      slotStartIntervalMinutes,
    )
      .filter(
        (time) =>
          !overlapsBusy(time, durationMinutes, busyForSlots, selectedKey),
      )
      .filter((time) => (hasSpecialists ? notOverBooked(time) : true))
  }, [
    dayClosed,
    selectedIsHoliday,
    hasSpecialists,
    moving,
    freeSpecialistsByTime,
    dayBusyVisual,
    activeSpecialistId,
    durationMinutes,
    dayWindows,
    busyForSlots,
    selectedKey,
    slotStartIntervalMinutes,
  ])

  const specialistColorById = useMemo(() => {
    const map = new Map<string, string>()
    specialists.forEach((item, index) => {
      map.set(item.id, specialistColorAt(index))
    })
    return map
  }, [specialists])

  const showFreeSlots = availableStarts.length > 0
  const timelineBounds = useMemo(() => {
    const starts: number[] = dayWindows.map((w) => timeToMinutes(w.start))
    const ends: number[] = dayWindows.map((w) => timeToMinutes(w.end))
    for (const apt of dayAppointments) {
      const start = timeToMinutes(apt.time)
      starts.push(start)
      ends.push(start + (apt.durationMinutes || DEFAULT_DURATION_MINUTES))
    }
    if (starts.length === 0 || ends.length === 0) {
      return { start: timeToMinutes('09:00'), end: timeToMinutes('18:00') }
    }
    const start = Math.min(...starts)
    const rawEnd = Math.max(...ends, start + 60)
    return {
      start,
      // Keep a short trailing open window visible below the hour label.
      end: Math.ceil(rawEnd / 60) * 60,
    }
  }, [dayWindows, dayAppointments])
  const timelineStart = timelineBounds.start
  const timelineEnd = timelineBounds.end
  const basePxPerMin =
    moving || showFreeSlots ? OWNER_MOVE_PX_PER_MIN : OWNER_VIEW_PX_PER_MIN
  // Coarser start grids stay compact; floor keeps cita/Libre/PAUSA readable.
  const pxPerMin =
    moving || showFreeSlots
      ? timelinePxPerMinute(basePxPerMin, slotStartIntervalMinutes)
      : basePxPerMin
  const timelineHeight = Math.max(
    (timelineEnd - timelineStart) * pxPerMin + 14,
    64,
  )
  const hourMarks = useMemo(() => {
    const marks: number[] = []
    const startHour = Math.floor(timelineStart / 60) * 60
    for (let m = startHour; m <= timelineEnd; m += 60) marks.push(m)
    return marks
  }, [timelineStart, timelineEnd])

  const trimmedCustomerQuery = customerQuery.trim()
  const filteredCustomers = useMemo(() => {
    const q = trimmedCustomerQuery.toLowerCase()
    if (!q) return customers
    const digits = q.replace(/\D/g, '')
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (digits.length > 0 && c.phone.includes(digits)),
    )
  }, [customers, trimmedCustomerQuery])
  const canCreateWalkIn = trimmedCustomerQuery.length >= 2
  const showCustomerSuggestions =
    !customerPick &&
    (customerListOpen || trimmedCustomerQuery.length > 0)

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 2200)
  }

  function openViewing(apt: Appointment) {
    setPendingCreate(null)
    setPendingMove(null)
    setPendingCancel(null)
    setSpecialistSheetOpen(false)
    setSheetSpecialistId(null)
    setMoving(null)
    setTargetSpecialistId(null)
    setViewing(apt)
    const day = parseDateKey(apt.date)
    setSelectedDate(day)
    setMonth(startOfMonth(day))
  }

  function closeViewing() {
    if (busy) return
    setViewing(null)
    setSpecialistSheetOpen(false)
    setSheetSpecialistId(null)
  }

  function startMove(apt: Appointment) {
    setPendingCreate(null)
    setPendingMove(null)
    setSpecialistSheetOpen(false)
    setSheetSpecialistId(null)
    setViewing(null)
    setMoving(apt)
    setTargetSpecialistId(apt.specialistId ?? specialists[0]?.id ?? null)
    const day = parseDateKey(apt.date)
    setSelectedDate(day)
    setMonth(startOfMonth(day))
  }

  function beginMoveFromViewing() {
    if (!viewing || busy) return
    startMove(viewing)
  }

  function requestCancelFromViewing() {
    if (!viewing || busy || cancelBusy) return
    setPendingCancel(viewing)
    setSpecialistSheetOpen(false)
    setSheetSpecialistId(null)
    setViewing(null)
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
      await onChanged()
      showToast(t('canceled'))
    } finally {
      setCancelBusy(false)
    }
  }

  function cancelMove() {
    setPendingMove(null)
    setSpecialistSheetOpen(false)
    setSheetSpecialistId(null)
    setMoving(null)
    setTargetSpecialistId(null)
  }

  function dismissMoveConfirm() {
    setPendingMove(null)
  }

  function openSpecialistSheet() {
    if (!viewing || !hasSpecialists || busy) return
    const current = viewing.specialistId
    setSheetSpecialistId(
      (current && specialists.some((item) => item.id === current)
        ? current
        : null) ??
        specialists[0]?.id ??
        null,
    )
    setSpecialistSheetOpen(true)
  }

  function closeSpecialistSheet() {
    if (busy) return
    setSpecialistSheetOpen(false)
    setSheetSpecialistId(null)
  }

  async function confirmSpecialistSheet() {
    if (!viewing || !sheetSpecialistId || busy) return
    const fromId = viewing.specialistId ?? null
    if (sheetSpecialistId === fromId) {
      closeSpecialistSheet()
      return
    }
    const duration = viewing.durationMinutes || DEFAULT_DURATION_MINUTES
    goToDay(parseDateKey(viewing.date))
    if (
      !slotFreeForSpecialist(
        sheetSpecialistId,
        viewing.date,
        viewing.time,
        duration,
        viewing.id,
      )
    ) {
      // Same slot isn’t free — enter move mode on the new specialist.
      const apt = viewing
      const nextSpecialistId = sheetSpecialistId
      setSpecialistSheetOpen(false)
      setSheetSpecialistId(null)
      setViewing(null)
      setMoving(apt)
      setTargetSpecialistId(nextSpecialistId)
      setPendingMove(null)
      showToast(t('slotUnavailable'))
      return
    }
    setBusy(true)
    try {
      await rescheduleAppointment(viewing.id, {
        date: viewing.date,
        time: viewing.time,
        specialistId: sheetSpecialistId,
      })
      setSpecialistSheetOpen(false)
      setSheetSpecialistId(null)
      setViewing(null)
      await onChanged()
      showToast(t('specialistChanged'))
    } catch (err) {
      showToast(createErrorMessage(err, 'rescheduleFailed'))
    } finally {
      setBusy(false)
    }
  }

  function slotFreeForSpecialist(
    specialistId: string | null,
    dateKey: string,
    time: string,
    durationMinutes: number,
    ignoreAppointmentId?: string,
  ) {
    if (hasSpecialists && !specialistId) return false
    const template =
      (specialistId && specialistTemplates.get(specialistId)) ||
      businessTemplate
    const day = parseDateKey(dateKey)
    if (isClosedDate(day, closedPolicy) || !isBookableDay(day)) return false
    const windows = windowsForAvailabilityDate(
      template,
      day,
      availabilityCadence,
    )
    if (windows.length === 0) return false
    const starts = candidateStartTimes(
      durationMinutes,
      windows,
      slotStartIntervalMinutes,
    )
    if (!starts.includes(time)) return false
    const busy: BusyInterval[] = appointments
      .filter((a) => {
        if (a.date !== dateKey) return false
        if (ignoreAppointmentId && a.id === ignoreAppointmentId) return false
        if (hasSpecialists) return a.specialistId === specialistId
        return true
      })
      .map((a) => ({
        date: a.date,
        time: a.time,
        durationMinutes: a.durationMinutes || DEFAULT_DURATION_MINUTES,
      }))
    return !overlapsBusy(time, durationMinutes, busy, dateKey)
  }

  useEffect(() => {
    if (!moving) return
    function onPointerDown(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Element)) return
      // Keep move interactions: selected apt, free slots, day heading
      // (incl. change-specialist), month day picker, and sheets.
      if (
        target.closest('.owner-agenda__apt-wrap') ||
        target.closest('.day-timeline__slot') ||
        target.closest('.type-picker') ||
        target.closest('.calendar__month') ||
        target.closest('.day-heading') ||
        target.closest('.sheet-backdrop') ||
        target.closest('.sheet')
      ) {
        return
      }
      cancelMove()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [moving])

  function resetCustomerPicker() {
    setCustomerQuery('')
    setCustomerListOpen(false)
    setCustomerPick(null)
    setNewPhone('')
  }

  function closeCreateSheet() {
    setPendingCreate(null)
    resetCustomerPicker()
  }

  function pickExistingCustomer(customer: BusinessCustomer) {
    setCustomerPick({ kind: 'existing', customer })
    setCustomerQuery('')
    setCustomerListOpen(false)
    setNewPhone('')
  }

  function pickNewCustomer(name: string) {
    const trimmed = name.trim()
    if (trimmed.length < 2) return
    setCustomerPick({ kind: 'new', name: trimmed })
    setCustomerQuery('')
    setCustomerListOpen(false)
    setNewPhone('')
  }

  function clearCustomerPick() {
    setCustomerPick(null)
    setNewPhone('')
    setCustomerQuery('')
    setCustomerListOpen(true)
  }

  function durationFitsCreateSlot(
    time: string,
    durationMinutes: number,
    dateKey: string,
    specialistId: string | null,
  ) {
    if (hasSpecialists) {
      if (!specialistId) return false
      const windows = windowsForAvailabilityDate(
        templateOf(specialistId),
        parseDateKey(dateKey),
        availabilityCadence,
      )
      const starts = candidateStartTimes(
        durationMinutes,
        windows,
        slotStartIntervalMinutes,
      )
      if (!starts.includes(time)) return false
      return !overlapsBusy(
        time,
        durationMinutes,
        busyForSpecialist(specialistId),
        dateKey,
      )
    }
    const starts = candidateStartTimes(
      durationMinutes,
      dayWindows,
      slotStartIntervalMinutes,
    )
    if (!starts.includes(time)) return false
    return !overlapsBusy(time, durationMinutes, busyForSlots, dateKey)
  }

  function chooseCreateType(type: AppointmentType) {
    setSelectedTypeId(type.id)
    setPendingCreate((prev) => {
      if (!prev) return prev
      const nextDuration = type.durationMinutes
      let specialistId = prev.specialistId
      if (hasSpecialists) {
        const stillFits =
          specialistId &&
          durationFitsCreateSlot(
            prev.time,
            nextDuration,
            prev.date,
            specialistId,
          )
        if (!stillFits) {
          specialistId =
            specialists.find((item) =>
              durationFitsCreateSlot(
                prev.time,
                nextDuration,
                prev.date,
                item.id,
              ),
            )?.id ??
            specialists[0]?.id ??
            null
        }
      }
      return {
        ...prev,
        appointmentTypeId: type.id,
        durationMinutes: nextDuration,
        service: type.title,
        specialistId,
      }
    })
  }

  function openCreate(time: string) {
    if (moving || busy) return
    if (selectedIsHoliday || !isBookableDay(selectedDate)) {
      showToast(t('holidayClosedDay'))
      return
    }
    if (!availableStarts.includes(time)) {
      showToast(t('slotUnavailable'))
      return
    }
    const freeIds = hasSpecialists
      ? (freeSpecialistsByTime.get(time) ?? [])
      : []
    if (hasSpecialists && freeIds.length === 0) {
      showToast(t('slotUnavailable'))
      return
    }
    resetCustomerPicker()
    setPendingCreate({
      date: selectedKey,
      time,
      durationMinutes: createDurationMinutes,
      service: createService,
      appointmentTypeId: selectedType?.id,
      specialistId: hasSpecialists ? freeIds[0] ?? null : null,
    })
  }

  const createTypeFits = pendingCreate
    ? durationFitsCreateSlot(
        pendingCreate.time,
        pendingCreate.durationMinutes,
        pendingCreate.date,
        pendingCreate.specialistId,
      )
    : true

  const createSpecialistOptions = useMemo(() => {
    if (!pendingCreate || !hasSpecialists) return [] as Specialist[]
    // Owner create: any active specialist who fits the slot (mapping is soft).
    return specialists.filter((item) =>
      durationFitsCreateSlot(
        pendingCreate.time,
        pendingCreate.durationMinutes,
        pendingCreate.date,
        item.id,
      ),
    )
  }, [
    pendingCreate,
    hasSpecialists,
    specialists,
    specialistTemplates,
    businessTemplate,
    appointments,
    selectedKey,
  ])

  const createTypeForPending =
    pendingCreate?.appointmentTypeId
      ? (appointmentTypes.find(
          (item) => item.id === pendingCreate.appointmentTypeId,
        ) ?? null)
      : null
  const createSpecialistOutsideMapping = Boolean(
    pendingCreate?.specialistId &&
      createTypeForPending &&
      !isSpecialistAllowedForType(
        pendingCreate.specialistId,
        createTypeForPending,
      ),
  )

  function proposeMove(time: string) {
    if (!moving || busy) return
    if (selectedIsHoliday || !isBookableDay(selectedDate)) {
      showToast(t('holidayClosedDay'))
      return
    }
    if (!availableStarts.includes(time)) {
      showToast(t('slotUnavailable'))
      return
    }
    setPendingMove({
      date: selectedKey,
      time,
      specialistId: hasSpecialists ? rescheduleSpecialistId : null,
    })
  }

  async function confirmMove() {
    if (!moving || !pendingMove || busy) return
    setBusy(true)
    try {
      await rescheduleAppointment(moving.id, {
        date: pendingMove.date,
        time: pendingMove.time,
        specialistId: pendingMove.specialistId,
      })
      const specialistOnly =
        pendingMove.date === moving.date &&
        pendingMove.time === moving.time &&
        pendingMove.specialistId !== (moving.specialistId ?? null)
      cancelMove()
      await onChanged()
      showToast(
        specialistOnly ? t('specialistChanged') : t('rescheduleSaved'),
      )
    } catch (err) {
      showToast(createErrorMessage(err, 'rescheduleFailed'))
    } finally {
      setBusy(false)
    }
  }

  function formatMoveWhen(dateKey: string, time: string) {
    return `${dayLabel(parseDateKey(dateKey), locale)} · ${formatTimeLabel(time, locale)}`
  }

  const pendingMoveSpecialistChanged = Boolean(
    moving &&
      pendingMove &&
      hasSpecialists &&
      pendingMove.specialistId !== (moving.specialistId ?? null),
  )

  function createErrorMessage(
    err: unknown,
    fallback: 'rescheduleFailed' | 'createAppointmentFailed',
  ) {
    const message = err instanceof Error ? err.message : ''
    if (message === 'Business closed that day') return t('holidayClosedDay')
    if (message === 'Slot unavailable') return t('slotUnavailable')
    if (message === 'Date outside booking window') {
      return t('outsideBookingWindow')
    }
    if (message === 'Invalid phone') return t('invalidPhone')
    if (message === 'Invalid name') return t('enterCustomerName')
    return message || t(fallback)
  }

  async function submitCreate() {
    if (!pendingCreate || busy) return

    if (
      !durationFitsCreateSlot(
        pendingCreate.time,
        pendingCreate.durationMinutes,
        pendingCreate.date,
        pendingCreate.specialistId,
      )
    ) {
      showToast(t('createTypeDoesNotFit'))
      return
    }
    if (hasSpecialists && !pendingCreate.specialistId) {
      showToast(t('pickSpecialistFirst'))
      return
    }

    let customerName = ''
    let customerPhone: string | undefined

    if (!customerPick) {
      showToast(t('enterCustomerName'))
      return
    }

    if (customerPick.kind === 'existing') {
      customerName = customerPick.customer.name
      customerPhone = customerPick.customer.phone
    } else {
      customerName = customerPick.name.trim()
      if (customerName.length < 2) {
        showToast(t('enterCustomerName'))
        return
      }
      const rawPhone = newPhone.trim()
      if (rawPhone) {
        if (!isValidPhoneForPrefix(rawPhone, callingPrefix)) {
          showToast(t('invalidPhone'))
          return
        }
        customerPhone = normalizePhoneForPrefix(rawPhone, callingPrefix)
      }
    }

    setBusy(true)
    try {
      await createOwnerAppointment({
        date: pendingCreate.date,
        time: pendingCreate.time,
        customerName,
        customerPhone,
        service: pendingCreate.service,
        appointmentTypeId: pendingCreate.appointmentTypeId,
        durationMinutes: pendingCreate.durationMinutes,
        specialistId: pendingCreate.specialistId || undefined,
      })
      closeCreateSheet()
      const refreshed = await listBusinessCustomers().catch(() => null)
      if (refreshed) setCustomers(refreshed.customers)
      await onChanged()
      showToast(t('appointmentCreated'))
    } catch (err) {
      showToast(createErrorMessage(err, 'createAppointmentFailed'))
    } finally {
      setBusy(false)
    }
  }

  function specialistName(id: string | null | undefined) {
    if (!id) return ''
    return specialists.find((s) => s.id === id)?.name ?? ''
  }

  function specialistById(id: string | null | undefined) {
    if (!id) return null
    return specialists.find((s) => s.id === id) ?? null
  }

  function specialistColorIndex(id: string | null | undefined) {
    if (!id) return 0
    const idx = specialists.findIndex((s) => s.id === id)
    return idx < 0 ? 0 : idx
  }

  function specialistLabel(id: string | null | undefined, fallback = '') {
    if (!showSpecialistNames) return null
    const item = specialistById(id)
    const name = item?.name || fallback
    if (!name) return null
    return (
      <span className="specialist-inline">
        <SpecialistAvatar
          name={name}
          photoUrl={item?.photoUrl}
          colorIndex={specialistColorIndex(id)}
          size="xs"
        />
        <span className="specialist-inline__name">{name}</span>
      </span>
    )
  }

  const specialistSheetDirty = Boolean(
    viewing &&
      sheetSpecialistId &&
      sheetSpecialistId !== (viewing.specialistId ?? null),
  )

  const viewingTypeId =
    viewing?.appointmentTypeId ||
    appointmentTypes.find((item) => item.title === viewing?.service)?.id ||
    null
  const viewingType =
    appointmentTypes.find((item) => item.id === viewingTypeId) ?? null
  // Owner change-specialist: list every active specialist (force allowed).
  const changeSpecialistOptions = specialists
  const changeSpecialistOutsideMapping = Boolean(
    sheetSpecialistId &&
      viewingType &&
      !isSpecialistAllowedForType(sheetSpecialistId, viewingType),
  )

  return (
    <section className="owner-agenda slide-up">
      <section className="calendar__month">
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
            if (!day) {
              return <span key={`empty-${idx}`} className="day-cell is-empty" />
            }
            const key = toDateKey(day)
            const holiday = isClosedDate(day, closedPolicy)
            const beyond = isBeyondBookingHorizon(day)
            const disabled = !isBookableDay(day) || holiday
            const selected = !holiday && isSameDay(day, selectedDate)
            const today = isSameDay(day, new Date())
            const hasBooking = appointments.some((a) => a.date === key)
            return (
              <button
                key={key}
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
                }}
              >
                {day.getDate()}
              </button>
            )
          })}
        </div>
      </section>

      {showSpecialistNames && !moving ? (
        <div className="owner-agenda__legend" aria-label={t('specialists')}>
          {specialists.map((item, index) => (
            <span key={item.id} className="availability-legend__item">
              <SpecialistAvatar
                name={item.name}
                photoUrl={item.photoUrl}
                colorIndex={index}
                size="xs"
              />
              {item.name}
            </span>
          ))}
        </div>
      ) : null}

      <section className="calendar__day">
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
          {!moving && showFreeSlots ? (
            <p className="muted">{t('pickCreateSlot')}</p>
          ) : !moving && dayAppointments.length === 0 ? (
            <p className="muted">{t('noAppointmentsThisDay')}</p>
          ) : null}
        </DayHeadingNav>

        {selectedIsHoliday && dayAppointments.length === 0 ? (
          <p className="muted empty-state">{t('holidayClosedDay')}</p>
        ) : dayClosed && dayAppointments.length === 0 && !moving ? (
          <p className="muted empty-state">{t('closedDay')}</p>
        ) : selectedIsHoliday && moving ? (
          <p className="muted empty-state">{t('holidayClosedDay')}</p>
        ) : hasSpecialists && moving && !activeSpecialistId ? (
          <p className="muted empty-state">{t('pickSpecialistFirst')}</p>
        ) : (
          <div
            className={`day-timeline ${moving ? 'day-timeline--moving' : ''}`}
            style={{ height: timelineHeight }}
            role={moving || showFreeSlots ? 'radiogroup' : 'list'}
            aria-label={
              moving
                ? t('moveAppointmentHint')
                : showFreeSlots
                  ? t('pickCreateSlot')
                  : t('manageAppointments')
            }
          >
            {hourMarks.map((mark) => (
              <div
                key={mark}
                className="day-timeline__hour"
                style={{
                  top: (mark - timelineStart) * pxPerMin,
                }}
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

            {dayAppointments.map((apt) => {
              const top =
                (timeToMinutes(apt.time) - timelineStart) * pxPerMin
              const height =
                (apt.durationMinutes || DEFAULT_DURATION_MINUTES) * pxPerMin
              const active = moving?.id === apt.id || viewing?.id === apt.id
              const blockHeight = Math.max(height, active ? 52 : 28)
              const color =
                (apt.specialistId &&
                  specialistColorById.get(apt.specialistId)) ||
                undefined
              return (
                <div
                  key={apt.id}
                  className={`owner-agenda__apt-wrap ${active ? 'is-active' : ''}`}
                  style={{ top, height: blockHeight }}
                >
                  <button
                    type="button"
                    className={`day-timeline__busy is-mine owner-agenda__apt ${active ? 'is-active' : ''}`}
                    style={
                      color
                        ? {
                            borderColor: color,
                            background: active
                              ? `color-mix(in srgb, ${color} 34%, white)`
                              : `color-mix(in srgb, ${color} 18%, white)`,
                          }
                        : undefined
                    }
                    aria-pressed={active}
                    onClick={() => {
                      if (moving?.id === apt.id) {
                        cancelMove()
                        return
                      }
                      if (viewing?.id === apt.id) {
                        closeViewing()
                        return
                      }
                      openViewing(apt)
                    }}
                  >
                    <strong>
                      {formatTimeLabel(apt.time, locale)} · {apt.customerName}
                    </strong>
                    <span className="owner-agenda__apt-meta">
                      {translateService(t, apt.service)}
                      {' · '}
                      {formatDurationLabel(
                        apt.durationMinutes || DEFAULT_DURATION_MINUTES,
                        locale,
                      )}
                      {showSpecialistNames &&
                      specialistName(apt.specialistId) ? (
                        <>
                          {' · '}
                          {specialistLabel(apt.specialistId)}
                        </>
                      ) : null}
                    </span>
                  </button>
                  {moving?.id === apt.id ? (
                    <p className="owner-agenda__move-hint">
                      {t('moveAppointmentHint')}
                    </p>
                  ) : null}
                </div>
              )
            })}

            {availableStarts.map((time) => {
              const top = (timeToMinutes(time) - timelineStart) * pxPerMin
              const height = compactSlotChipHeight(
                pxPerMin,
                slotStartIntervalMinutes,
              )
              const durationFits =
                hasSpecialists && !moving
                  ? (freeSpecialistsByTime.get(time) ?? []).some((id) =>
                      durationFitsCreateSlot(
                        time,
                        durationMinutes,
                        selectedKey,
                        id,
                      ),
                    )
                  : durationFitsCreateSlot(
                      time,
                      durationMinutes,
                      selectedKey,
                      activeSpecialistId,
                    )
              return (
                <button
                  key={time}
                  type="button"
                  role="radio"
                  aria-checked={false}
                  className="day-timeline__slot"
                  style={{ top, height }}
                  disabled={busy}
                  onClick={() => {
                    if (moving) proposeMove(time)
                    else openCreate(time)
                  }}
                >
                  <strong>{formatTimeLabel(time, locale)}</strong>
                  <span>
                    {t('freeStart')}
                    {durationFits
                      ? ` · ${formatDurationLabel(durationMinutes, locale)}`
                      : ''}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </section>

      <BottomSheet
        open={Boolean(viewing && !specialistSheetOpen)}
        onDismiss={closeViewing}
        ariaLabel={t('appointmentDetailsTitle')}
        sheetClassName="owner-agenda__cita-sheet"
      >
        {viewing ? (
          <>
            <h3>{viewing.customerName}</h3>
            <p className="sheet__when">
              {`${dayLabel(parseDateKey(viewing.date), locale)} · ${formatTimeLabel(viewing.time, locale)}`}
              {showSpecialistNames &&
              specialistName(viewing.specialistId) ? (
                <>
                  {' · '}
                  {specialistLabel(viewing.specialistId)}
                </>
              ) : null}
            </p>

            {appointmentTypes.length > 0 ? (
              <section className="type-picker" aria-label={t('pickType')}>
                <div className="service-row" role="list">
                  {appointmentTypes.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="listitem"
                      className={`chip ${viewingTypeId === item.id ? 'is-active' : ''}`}
                      disabled
                    >
                      <span className="chip__title">{item.title}</span>
                      <span className="chip__meta">{typeChipMeta(item)}</span>
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <p className="muted">
                {translateService(t, viewing.service)}
                {' · '}
                {formatDurationLabel(
                  viewing.durationMinutes || DEFAULT_DURATION_MINUTES,
                  locale,
                )}
              </p>
            )}

            {showSpecialistNames ? (
              <button
                type="button"
                className="btn btn--primary owner-agenda__change-specialist"
                disabled={busy}
                onClick={openSpecialistSheet}
              >
                {t('changeSpecialist')}
              </button>
            ) : null}

            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={beginMoveFromViewing}
            >
              {t('moveAppointmentAction')}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={requestCancelFromViewing}
            >
              {t('cancelAppointment')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              disabled={busy}
              onClick={closeViewing}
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

      <BottomSheet
        open={Boolean(specialistSheetOpen && viewing && showSpecialistNames)}
        onDismiss={closeSpecialistSheet}
        ariaLabel={t('changeSpecialist')}
      >
        {viewing ? (
          <>
            <h3>{t('changeSpecialist')}</h3>
            <p className="sheet__when">
              {`${dayLabel(parseDateKey(viewing.date), locale)} · ${formatTimeLabel(viewing.time, locale)} · ${viewing.customerName}`}
            </p>
            <section className="type-picker" aria-label={t('pickSpecialist')}>
              <div className="service-row" role="list">
                {changeSpecialistOptions.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    role="listitem"
                    className={`chip chip--person ${sheetSpecialistId === item.id ? 'is-active' : ''}`}
                    disabled={busy}
                    onClick={() => setSheetSpecialistId(item.id)}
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
            {changeSpecialistOutsideMapping ? (
              <p className="muted">{t('ownerForceSpecialistHint')}</p>
            ) : null}
            {specialistSheetDirty ? (
              <p>
                {t('confirmChangeSpecialistBody', {
                  from:
                    specialistName(viewing.specialistId) ||
                    t('unassignedSpecialist'),
                  to:
                    specialistName(sheetSpecialistId) ||
                    t('unassignedSpecialist'),
                })}
              </p>
            ) : null}
            <button
              type="button"
              className="btn"
              disabled={busy || !specialistSheetDirty}
              onClick={() => void confirmSpecialistSheet()}
            >
              {t('confirmChangeSpecialistAction')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              disabled={busy}
              onClick={closeSpecialistSheet}
            >
              {t('notNow')}
            </button>
          </>
        ) : null}
      </BottomSheet>

      <BottomSheet
        open={Boolean(pendingMove && moving)}
        onDismiss={dismissMoveConfirm}
        ariaLabel={t('confirmMoveTitle')}
      >
        {pendingMove && moving ? (
          <>
            <h3>{t('confirmMoveTitle')}</h3>
            <p>
              {pendingMoveSpecialistChanged
                ? t('confirmMoveWithSpecialistBody', {
                    from: formatMoveWhen(moving.date, moving.time),
                    to: formatMoveWhen(pendingMove.date, pendingMove.time),
                    specialist:
                      specialistName(pendingMove.specialistId) ||
                      t('unassignedSpecialist'),
                  })
                : t('confirmMoveBody', {
                    from: formatMoveWhen(moving.date, moving.time),
                    to: formatMoveWhen(pendingMove.date, pendingMove.time),
                  })}
            </p>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => void confirmMove()}
            >
              {t('confirmMoveAction')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              disabled={busy}
              onClick={dismissMoveConfirm}
            >
              {t('notNow')}
            </button>
          </>
        ) : null}
      </BottomSheet>

      <BottomSheet
        open={Boolean(pendingCreate)}
        onDismiss={closeCreateSheet}
        ariaLabel={t('createAppointmentTitle')}
        sheetClassName="owner-agenda__create-sheet"
      >
        {pendingCreate ? (
          <>
            <h3>{t('createAppointmentTitle')}</h3>
            <p className="sheet__when">
              {t('createAppointmentWhen', {
                date: dayLabel(parseDateKey(pendingCreate.date), locale),
                time: formatTimeLabel(pendingCreate.time, locale),
              })}
            </p>

            {appointmentTypes.length > 0 ? (
              <section
                className="type-picker owner-agenda__create-types"
                aria-label={t('pickType')}
              >
                <div className="service-row" role="list">
                  {appointmentTypes.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="listitem"
                      className={`chip ${
                        pendingCreate.appointmentTypeId === item.id
                          ? 'is-active'
                          : ''
                      }`}
                      onClick={() => chooseCreateType(item)}
                    >
                      <span className="chip__title">{item.title}</span>
                      <span className="chip__meta">{typeChipMeta(item)}</span>
                    </button>
                  ))}
                </div>
                {!createTypeFits ? (
                  <p className="form-error" role="alert">
                    {t('createTypeDoesNotFit')}
                  </p>
                ) : null}
              </section>
            ) : null}

            {showSpecialistNames ? (
              <section
                className="type-picker"
                aria-label={t('pickSpecialist')}
              >
                <div className="service-row" role="list">
                  {(createSpecialistOptions.length > 0
                    ? createSpecialistOptions
                    : specialists
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="listitem"
                      className={`chip chip--person ${
                        pendingCreate.specialistId === item.id
                          ? 'is-active'
                          : ''
                      }`}
                      disabled={
                        busy ||
                        !durationFitsCreateSlot(
                          pendingCreate.time,
                          pendingCreate.durationMinutes,
                          pendingCreate.date,
                          item.id,
                        )
                      }
                      onClick={() =>
                        setPendingCreate((prev) =>
                          prev ? { ...prev, specialistId: item.id } : prev,
                        )
                      }
                    >
                      <SpecialistAvatar
                        name={item.name}
                        photoUrl={item.photoUrl}
                        colorIndex={specialistColorIndex(item.id)}
                        size="sm"
                      />
                      <span className="chip__title">{item.name}</span>
                    </button>
                  ))}
                </div>
                {createSpecialistOutsideMapping ? (
                  <p className="muted">{t('ownerForceSpecialistHint')}</p>
                ) : null}
              </section>
            ) : null}

            <div className="owner-agenda__customers">
              <label className="field">
                <span>{t('searchCustomers')}</span>
                <input
                  type="search"
                  value={customerQuery}
                  onChange={(e) => {
                    const next = e.target.value
                    setCustomerQuery(next)
                    if (customerPick) setCustomerPick(null)
                    setCustomerListOpen(true)
                  }}
                  onFocus={() => {
                    if (!customerPick) setCustomerListOpen(true)
                  }}
                  onBlur={() => {
                    window.setTimeout(() => setCustomerListOpen(false), 120)
                  }}
                  autoComplete="off"
                  role="combobox"
                  aria-expanded={showCustomerSuggestions}
                  aria-controls="owner-create-customer-list"
                  aria-autocomplete="list"
                />
              </label>

              {customerPick ? (
                <div
                  className={`owner-agenda__customer-pick ${
                    customerPick.kind === 'new' ? 'is-new' : ''
                  }`}
                >
                  <div className="owner-agenda__customer-pick-main">
                    <strong>
                      {customerPick.kind === 'existing'
                        ? customerPick.customer.name
                        : customerPick.name}
                    </strong>
                    <span>
                      {customerPick.kind === 'existing'
                        ? formatPhoneDisplay(
                            customerPick.customer.phone,
                            callingPrefix,
                          )
                        : t('newCustomer')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="owner-agenda__customer-pick-clear"
                    aria-label={t('clearCustomerSelection')}
                    onClick={clearCustomerPick}
                  >
                    ×
                  </button>
                </div>
              ) : null}

              {customerPick?.kind === 'new' ? (
                <label className="field">
                  <span>{t('phoneOptional')}</span>
                  <input
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    autoComplete="tel"
                  />
                </label>
              ) : null}

              {showCustomerSuggestions ? (
                <ul
                  id="owner-create-customer-list"
                  className="owner-agenda__customer-list"
                  role="listbox"
                >
                  {filteredCustomers.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        role="option"
                        className="owner-agenda__customer"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pickExistingCustomer(c)}
                      >
                        <strong>{c.name}</strong>
                        <span>
                          {formatPhoneDisplay(c.phone, callingPrefix)}
                        </span>
                      </button>
                    </li>
                  ))}
                  {canCreateWalkIn ? (
                    <li>
                      <button
                        type="button"
                        role="option"
                        className="owner-agenda__customer owner-agenda__customer--new"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pickNewCustomer(trimmedCustomerQuery)}
                      >
                        <strong>
                          {t('newCustomerOption', {
                            name: trimmedCustomerQuery,
                          })}
                        </strong>
                        <span>{t('newCustomer')}</span>
                      </button>
                    </li>
                  ) : null}
                  {filteredCustomers.length === 0 && !canCreateWalkIn ? (
                    <li className="owner-agenda__customer-empty muted">
                      {customers.length === 0
                        ? t('noCustomersYet')
                        : t('noCustomerMatches')}
                    </li>
                  ) : null}
                </ul>
              ) : null}
            </div>

            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || !createTypeFits}
              onClick={() => void submitCreate()}
            >
              {t('createAppointmentAction')}
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={closeCreateSheet}
            >
              {t('cancel')}
            </button>
          </>
        ) : null}
      </BottomSheet>

      {toast ? <Toast message={toast} /> : null}
    </section>
  )
}
