/**
 * Cancel policy + generic waiting list stored inside Business.availability JSON
 * (alongside cadence) — no extra DB column so preview/shared Neon works without migrate.
 *
 * Shape extras on availability raw:
 * {
 *   "1"|"2": …,
 *   "cadence": "weekly"|"biweekly",
 *   "allowCancelWithin24h": false,
 *   "showWaitingList": false,
 *   "waitingList": [{ "customerId": "…", "joinedAt": "ISO" }]
 * }
 */

import {
  cadenceFromAvailabilityRaw,
  normalizeAvailabilityTemplate,
  packAvailability,
} from './availability.js'
import { DEFAULT_OPENING_HOURS } from './openingHours.js'

export const CANCEL_BLOCK_HOURS = 24
export const CANCEL_BLOCK_MS = CANCEL_BLOCK_HOURS * 60 * 60 * 1000

export type WaitingListEntry = {
  customerId: string
  joinedAt: string
}

export type BusinessSettings = {
  /** When false (default), customers cannot cancel within 24h of start. */
  allowCancelWithin24h: boolean
  /** When false (default), waiting list is hidden and stored empty. */
  showWaitingList: boolean
  waitingList: WaitingListEntry[]
}

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  allowCancelWithin24h: false,
  showWaitingList: false,
  waitingList: [],
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false
  const ms = Date.parse(value)
  return Number.isFinite(ms)
}

/** Demo sandboxes keep the waiting list off, even if an older clone stored it on. */
export function waitingListEnabled(
  business:
    | { isDemo?: boolean | null; availability?: unknown }
    | null
    | undefined,
): boolean {
  if (!business || business.isDemo) return false
  return readBusinessSettings(business.availability).showWaitingList
}

/** Read cancel + waiting-list extras from availability JSON (or null). */
export function readBusinessSettings(raw: unknown): BusinessSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      allowCancelWithin24h: DEFAULT_BUSINESS_SETTINGS.allowCancelWithin24h,
      showWaitingList: DEFAULT_BUSINESS_SETTINGS.showWaitingList,
      waitingList: [],
    }
  }
  const obj = raw as {
    allowCancelWithin24h?: unknown
    showWaitingList?: unknown
    waitingList?: unknown
  }
  const allowCancelWithin24h =
    obj.allowCancelWithin24h === true
      ? true
      : DEFAULT_BUSINESS_SETTINGS.allowCancelWithin24h
  const showWaitingList = obj.showWaitingList === true

  const waitingList: WaitingListEntry[] = []
  const seen = new Set<string>()
  if (showWaitingList && Array.isArray(obj.waitingList)) {
    for (const item of obj.waitingList) {
      if (!item || typeof item !== 'object') continue
      const customerId = (item as { customerId?: unknown }).customerId
      const joinedAt = (item as { joinedAt?: unknown }).joinedAt
      if (typeof customerId !== 'string' || customerId.length < 1) continue
      if (seen.has(customerId)) continue
      seen.add(customerId)
      waitingList.push({
        customerId,
        joinedAt: isIsoDate(joinedAt) ? joinedAt : new Date().toISOString(),
      })
    }
  }
  waitingList.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))
  return { allowCancelWithin24h, showWaitingList, waitingList }
}

/** Keys to merge into availability JSON when packing template+cadence. */
export function businessSettingsExtras(settings: BusinessSettings): {
  allowCancelWithin24h: boolean
  showWaitingList: boolean
  waitingList: WaitingListEntry[]
} {
  const showWaitingList = Boolean(settings.showWaitingList)
  return {
    allowCancelWithin24h: Boolean(settings.allowCancelWithin24h),
    showWaitingList,
    waitingList: showWaitingList
      ? settings.waitingList.map((entry) => ({
          customerId: entry.customerId,
          joinedAt: entry.joinedAt,
        }))
      : [],
  }
}

export function mergeBusinessSettings(
  current: BusinessSettings,
  patch: Partial<{
    allowCancelWithin24h: boolean
    showWaitingList: boolean
    waitingList: WaitingListEntry[]
  }>,
): BusinessSettings {
  const showWaitingList =
    patch.showWaitingList !== undefined
      ? Boolean(patch.showWaitingList)
      : current.showWaitingList
  const waitingList = !showWaitingList
    ? []
    : patch.waitingList !== undefined
      ? readBusinessSettings({
          showWaitingList: true,
          waitingList: patch.waitingList,
        }).waitingList
      : current.waitingList
  return {
    allowCancelWithin24h:
      patch.allowCancelWithin24h !== undefined
        ? Boolean(patch.allowCancelWithin24h)
        : current.allowCancelWithin24h,
    showWaitingList,
    waitingList,
  }
}

/** Local wall-clock start for YYYY-MM-DD + HH:mm (matches booking date keys). */
export function appointmentStartDate(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0)
}

/** True when cita starts in less than CANCEL_BLOCK_HOURS (or already started). */
export function isWithinCancelBlockWindow(
  date: string,
  time: string,
  now: Date = new Date(),
): boolean {
  const start = appointmentStartDate(date, time).getTime()
  if (!Number.isFinite(start)) return true
  return start - now.getTime() < CANCEL_BLOCK_MS
}

export function customerOnWaitingList(
  settings: BusinessSettings,
  customerId: string,
): boolean {
  return settings.waitingList.some((entry) => entry.customerId === customerId)
}

export function addToWaitingList(
  settings: BusinessSettings,
  customerId: string,
  joinedAt: string = new Date().toISOString(),
): BusinessSettings {
  if (customerOnWaitingList(settings, customerId)) return settings
  return {
    ...settings,
    waitingList: [
      ...settings.waitingList,
      { customerId, joinedAt },
    ].sort((a, b) => a.joinedAt.localeCompare(b.joinedAt)),
  }
}

export function removeFromWaitingList(
  settings: BusinessSettings,
  customerId: string,
): BusinessSettings {
  if (!customerOnWaitingList(settings, customerId)) return settings
  return {
    ...settings,
    waitingList: settings.waitingList.filter(
      (entry) => entry.customerId !== customerId,
    ),
  }
}

/**
 * Rewrite availability JSON with updated settings while keeping hours + cadence.
 * `openingHours` is only used when availability is null (seed from legacy hours).
 */
export function packAvailabilityWithSettings(
  previousRaw: unknown,
  openingHours: unknown,
  nextSettings: BusinessSettings,
) {
  const template = normalizeAvailabilityTemplate(
    previousRaw,
    openingHours ?? DEFAULT_OPENING_HOURS,
  )
  const cadence = cadenceFromAvailabilityRaw(previousRaw)
  const packed = packAvailability(template, cadence, {
    ...businessSettingsExtras(nextSettings),
  })
  return packed
}
