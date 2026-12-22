import type {
  AvailabilityCadence,
  AvailabilityTemplate,
} from './availability'
import { getDemoMemoryToken, isDemoPath } from './demoAuth'
import type { OpeningHours } from './openingHours'
import type {
  Appointment,
  AppointmentType,
  Session,
  Specialist,
  WhatsAppCloudSettings,
} from './types'

const TOKEN_KEY = 'agenda.token'

export type PublicBusiness = {
  id: string
  name: string
  slug?: string
  address: string
  city?: string
  category: string
  services: string[]
  callingPrefix: string
  phone: string
  openingHours: OpeningHours
  availability?: AvailabilityTemplate
  /** Weekly = same weekday every week; biweekly = phase 1|2 × weekday. */
  availabilityCadence?: AvailabilityCadence
  /**
   * When false (default), customers cannot cancel within 24h of cita start.
   * Owner cancel is always allowed.
   */
  allowCancelWithin24h?: boolean
  specialists: Specialist[]
  maxUpcomingAppointments: number
  /** Default booking price in euro cents when no appointment types exist. */
  defaultPriceCents?: number | null
  /** Start-time cadence for booking + owner agenda grids (15 | 30 | 60). */
  slotStartIntervalMinutes?: number
  closedDates: string[]
  closedWeekdays: number[]
  openDates: string[]
  status?: string
  trialEndsAt?: string | null
  maxSpecialists?: number
  ownerName?: string
  email?: string
  isDemo?: boolean
}

export type WaitingListEntry = {
  customerId: string
  name: string
  phone: string
  joinedAt: string
}

export type WhatsAppCloudPublic = {
  phoneNumberId: string
  hasAccessToken: boolean
}

/**
 * Browser calls stay same-origin on `/api/*`.
 * On Vercel Services, top-level rewrites send `/api` → `server` (path preserved).
 * Local Vite proxies `/api` → Express (see vite.config.ts). Do not hardcode hosts.
 */
function apiUrl(path: string) {
  const normalized = path.startsWith('/api') ? path : `/api${path}`
  return normalized
}

export function getAuthToken(): string | null {
  const demoToken = getDemoMemoryToken()
  if (demoToken) return demoToken
  if (typeof window !== 'undefined' && isDemoPath()) {
    // Demo routes never fall back to a persisted production token.
    return null
  }
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setAuthToken(token: string | null) {
  // Demo memory tokens are managed by demoAuth — never write them to storage.
  if (getDemoMemoryToken() && token === getDemoMemoryToken()) return
  if (typeof window !== 'undefined' && isDemoPath()) return
  try {
    if (!token) localStorage.removeItem(TOKEN_KEY)
    else localStorage.setItem(TOKEN_KEY, token)
  } catch {
    /* ignore */
  }
}

export type DemoStartResponse = {
  ticket: string
  expiresIn: string
  slug: string
  businessName: string
}

export type DemoSessionResponse = {
  token: string
  session: Session
  business: PublicBusiness
  slug: string
  ticket: string
}

export async function startDemoSandbox() {
  return request<DemoStartResponse>('/api/demo/start', {
    method: 'POST',
    body: '{}',
  })
}

export async function claimDemoSession(
  ticket: string,
  role: 'business' | 'customer',
) {
  return request<DemoSessionResponse>('/api/demo/session', {
    method: 'POST',
    body: JSON.stringify({ ticket, role }),
  })
}

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers)
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getAuthToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const timeoutMs = 12_000
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs)
  if (init.signal) {
    init.signal.addEventListener('abort', () => controller.abort(), {
      once: true,
    })
  }

  let res: Response
  try {
    res = await fetch(apiUrl(path), {
      ...init,
      headers,
      signal: controller.signal,
    })
  } catch {
    throw new Error('API_UNAVAILABLE')
  } finally {
    window.clearTimeout(timeoutId)
  }
  if (!res.ok) {
    const contentType = res.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      // Static host / missing proxy returned HTML (classic Express/Vite 404 page).
      throw new Error('API_UNAVAILABLE')
    }
    let message = `Request failed (${res.status})`
    let code: string | undefined
    let maxSpecialists: number | undefined
    try {
      const data = (await res.json()) as {
        error?: string
        code?: string
        message?: string
        needsName?: boolean
        maxSpecialists?: number
      }
      if (data.needsName) message = 'Name required'
      else if (
        (data.code === 'SIGNUP_CLOSED' || data.code === 'PAYMENTS_CLOSED') &&
        data.message
      ) {
        message = data.message
      } else if (data.error) message = data.error
      if (data.code) code = data.code
      if (typeof data.maxSpecialists === 'number') {
        maxSpecialists = data.maxSpecialists
      }
    } catch {
      throw new Error('API_UNAVAILABLE')
    }
    const err = new Error(message) as Error & {
      code?: string
      maxSpecialists?: number
    }
    if (code) err.code = code
    if (maxSpecialists !== undefined) err.maxSpecialists = maxSpecialists
    throw err
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export function fetchBusinessBySlug(slug: string) {
  return request<PublicBusiness>(
    `/api/business/by-slug/${encodeURIComponent(slug)}`,
  )
}

export function fetchMyBusiness() {
  return request<{ business: PublicBusiness }>('/api/business/me')
}

export function fetchMe() {
  return request<{ session: Session }>('/api/me')
}

export function customerLookup(phone: string) {
  return request<{
    exists: boolean
    phone: string
    otpRequired: boolean
    token?: string
    session?: Session
  }>('/api/auth/customer', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  })
}

export function fetchCustomerOtpRequired() {
  return request<{ otpRequired: boolean }>('/api/auth/customer/otp-required')
}

export function requestCustomerOtp(
  phone: string,
  channel?: 'whatsapp' | 'sms',
) {
  return request<{
    ok: true
    phone: string
    channel: string
    devCode?: string
  }>('/api/auth/customer/otp', {
    method: 'POST',
    body: JSON.stringify({ phone, channel }),
  })
}

export function verifyCustomerOtp(input: {
  phone: string
  code: string
  name?: string
}) {
  return request<{
    exists: true
    token: string
    session: Session
  }>('/api/auth/customer/verify', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function customerRegister(
  phone: string,
  name: string,
  code?: string,
) {
  return request<{ token: string; session: Session }>(
    '/api/auth/customer/register',
    {
      method: 'POST',
      body: JSON.stringify({ phone, name, ...(code ? { code } : {}) }),
    },
  )
}

export function businessLogin(phone: string, password: string) {
  return request<{
    token: string
    session: Session
    business: PublicBusiness
  }>('/api/auth/business/login', {
    method: 'POST',
    body: JSON.stringify({ phone, password }),
  })
}

export type SignupStatus = {
  open: boolean
  signupOpen: boolean
  messagingConfigured: boolean
  mailConfigured: boolean
  message: string | null
}

export function fetchSignupStatus() {
  return request<SignupStatus>('/api/signup/status')
}

export function checkSignupSlug(slug: string) {
  return request<{ slug: string; available: boolean }>('/api/signup/check-slug', {
    method: 'POST',
    body: JSON.stringify({ slug }),
  })
}

export function requestSignupOtp(phone: string, channel?: 'whatsapp' | 'sms') {
  return request<{
    ok: true
    phone: string
    channel: string
    devCode?: string
  }>('/api/signup/otp', {
    method: 'POST',
    body: JSON.stringify({ phone, channel }),
  })
}

export function requestSignupEmailCode(email: string) {
  return request<{ ok: true; email: string; devCode?: string }>(
    '/api/signup/email-code',
    {
      method: 'POST',
      body: JSON.stringify({ email }),
    },
  )
}

export function signupBusiness(input: {
  businessName: string
  category: string
  city?: string
  slug?: string
  name: string
  mobile: string
  email: string
  password: string
  consent: true
  nif?: string
  phoneOtp: string
  emailCode: string
  callingPrefix?: string
  specialists?: { name: string }[]
  services?: {
    title: string
    durationMinutes?: number
    priceCents?: number | null
  }[]
  openingHours?: unknown
  skipSetup?: boolean
}) {
  return request<{
    token: string
    session: Session
    business: PublicBusiness
  }>('/api/signup', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function exportBusinessData() {
  return request<Record<string, unknown>>('/api/business/me/export')
}

export function updateCustomerName(name: string) {
  return request<{ token: string; session: Session }>('/api/customers/me', {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  })
}

export function deleteCustomerAccount() {
  return request<{ ok: true }>('/api/customers/me', { method: 'DELETE' })
}

export function listAppointments() {
  return request<{ appointments: Appointment[] }>('/api/appointments')
}

export function listBusinessAvailability(
  businessId: string,
  specialistId?: string | null,
) {
  const query = specialistId
    ? `?specialistId=${encodeURIComponent(specialistId)}`
    : ''
  return request<{
    slots: {
      date: string
      time: string
      durationMinutes: number
      specialistId?: string | null
    }[]
    openingHours?: OpeningHours
    availability?: AvailabilityTemplate
    availabilityCadence?: AvailabilityCadence
    specialists?: Specialist[]
    requiresSpecialist?: boolean
    specialistId?: string | null
    closedDates?: string[]
    closedWeekdays?: number[]
    openDates?: string[]
  }>(`/api/business/${businessId}/availability${query}`)
}

export type ClosedDaysPayload = {
  closedDates: string[]
  closedWeekdays: number[]
  openDates: string[]
}

export function getMyClosedDates() {
  return request<ClosedDaysPayload>('/api/business/me/closed-dates')
}

export function saveMyClosedDates(payload: {
  closedDates: string[]
  closedWeekdays: number[]
  openDates: string[]
}) {
  return request<ClosedDaysPayload>('/api/business/me/closed-dates', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function listSpecialists(businessId: string) {
  return request<{ specialists: Specialist[] }>(
    `/api/business/${businessId}/specialists`,
  )
}

export function listMySpecialists() {
  return request<{
    specialists: (Specialist & { availability: AvailabilityTemplate })[]
    maxSpecialists: number
    activeCount: number
    atLimit: boolean
  }>('/api/business/me/specialists')
}

export function createSpecialist(input: { name: string }) {
  return request<{
    specialist: Specialist & { availability: AvailabilityTemplate }
  }>('/api/business/me/specialists', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateSpecialist(
  id: string,
  input: {
    name?: string
    availability?: AvailabilityTemplate
    active?: boolean
  },
) {
  return request<{
    specialist: Specialist & { availability: AvailabilityTemplate }
  }>(`/api/business/me/specialists/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteSpecialist(id: string) {
  return request<{ ok: true }>(`/api/business/me/specialists/${id}`, {
    method: 'DELETE',
  })
}

export function uploadSpecialistPhoto(id: string, imageDataUrl: string) {
  return request<{
    specialist: Specialist & { availability: AvailabilityTemplate }
  }>(`/api/business/me/specialists/${id}/photo`, {
    method: 'POST',
    body: JSON.stringify({ imageDataUrl }),
  })
}

export function deleteSpecialistPhoto(id: string) {
  return request<{
    specialist: Specialist & { availability: AvailabilityTemplate }
  }>(`/api/business/me/specialists/${id}/photo`, {
    method: 'DELETE',
  })
}

export function getMyAvailability() {
  return request<{
    availability: AvailabilityTemplate
    openingHours: OpeningHours
    availabilityCadence: AvailabilityCadence
  }>('/api/business/me/availability')
}

export function saveMyAvailability(availability: AvailabilityTemplate) {
  return request<{
    availability: AvailabilityTemplate
    openingHours: OpeningHours
    availabilityCadence: AvailabilityCadence
  }>('/api/business/me/availability', {
    method: 'PUT',
    body: JSON.stringify({ availability }),
  })
}

export function listAppointmentTypes(businessId: string) {
  return request<{ types: AppointmentType[] }>(
    `/api/business/${businessId}/appointment-types`,
  )
}

export function listMyAppointmentTypes() {
  return request<{ types: AppointmentType[] }>(
    '/api/business/me/appointment-types',
  )
}

export function createAppointmentType(input: {
  title: string
  durationMinutes: number
  priceCents?: number | null
  specialistIds?: string[]
}) {
  return request<{ type: AppointmentType }>(
    '/api/business/me/appointment-types',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  )
}

export function updateAppointmentType(
  id: string,
  input: {
    title?: string
    durationMinutes?: number
    priceCents?: number | null
    specialistIds?: string[]
  },
) {
  return request<{ type: AppointmentType }>(
    `/api/business/me/appointment-types/${id}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  )
}

export function deleteAppointmentType(id: string) {
  return request<{ ok: true }>(`/api/business/me/appointment-types/${id}`, {
    method: 'DELETE',
  })
}

export function createAppointment(input: {
  businessId: string
  date: string
  time: string
  service?: string
  appointmentTypeId?: string
  durationMinutes?: number
  specialistId?: string
}) {
  return request<{ appointment: Appointment }>('/api/appointments', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export type BusinessCustomer = {
  id: string
  phone: string
  name: string
}

export function listBusinessCustomers() {
  return request<{ customers: BusinessCustomer[] }>(
    '/api/business/me/customers',
  )
}

export function createOwnerAppointment(input: {
  date: string
  time: string
  customerName: string
  customerPhone?: string
  service?: string
  appointmentTypeId?: string
  durationMinutes?: number
  specialistId?: string
}) {
  return request<{ appointment: Appointment }>(
    '/api/business/me/appointments',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  )
}

export function deleteAppointment(id: string) {
  return request<{ ok: true }>(`/api/appointments/${id}`, { method: 'DELETE' })
}

export function rescheduleAppointment(
  id: string,
  input: {
    date: string
    time: string
    specialistId?: string | null
  },
) {
  return request<{ appointment: Appointment }>(`/api/appointments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function updateBusinessProfile(input: {
  phone?: string
  callingPrefix?: string
  name?: string
  address?: string
  openingHours?: OpeningHours
  maxUpcomingAppointments?: number
  defaultPriceCents?: number | null
  slotStartIntervalMinutes?: number
  availabilityCadence?: AvailabilityCadence
  allowCancelWithin24h?: boolean
}) {
  return request<{
    token: string
    session: Session
    business: PublicBusiness
  }>('/api/business/me', {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export type BillingStatus = {
  paymentsOpen: boolean
  status: string
  trialEndsAt: string | null
  hasStripeCustomer: boolean
  hasSubscription: boolean
  priceMonthlyEur: number
  taxEnabled: boolean
  isDemo: boolean
  checkoutAvailable?: boolean
  checkoutOpensAt?: string | null
  message?: string
}

export function getBillingStatus() {
  return request<BillingStatus>('/api/billing/status')
}

export function startBillingCheckout() {
  return request<{ url: string }>('/api/billing/checkout', {
    method: 'POST',
    body: '{}',
  })
}

export function openBillingPortal() {
  return request<{ url: string }>('/api/billing/portal', {
    method: 'POST',
    body: '{}',
  })
}

export function getMyWaitingList() {
  return request<{ entries: WaitingListEntry[] }>(
    '/api/business/me/waiting-list',
  )
}

export function addToMyWaitingList(input: {
  customerId?: string
  phone?: string
  name?: string
}) {
  return request<{ entries: WaitingListEntry[] }>(
    '/api/business/me/waiting-list',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  )
}

export function removeFromMyWaitingList(customerId: string) {
  return request<{ entries: WaitingListEntry[] }>(
    `/api/business/me/waiting-list/${encodeURIComponent(customerId)}`,
    { method: 'DELETE' },
  )
}

export function getCustomerWaitingListStatus(businessId: string) {
  return request<{ onWaitingList: boolean }>(
    `/api/business/${encodeURIComponent(businessId)}/waiting-list/me`,
  )
}

export function joinCustomerWaitingList(businessId: string) {
  return request<{ onWaitingList: boolean }>(
    `/api/business/${encodeURIComponent(businessId)}/waiting-list/me`,
    { method: 'POST' },
  )
}

export function leaveCustomerWaitingList(businessId: string) {
  return request<{ onWaitingList: boolean }>(
    `/api/business/${encodeURIComponent(businessId)}/waiting-list/me`,
    { method: 'DELETE' },
  )
}

export function getWhatsAppSettings() {
  return request<WhatsAppCloudPublic>('/api/business/me/whatsapp')
}

export function saveWhatsAppSettings(input: {
  phoneNumberId: string
  accessToken?: string
}) {
  return request<WhatsAppCloudPublic>('/api/business/me/whatsapp', {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

/** Client form shape — access token never returned from API. */
export type WhatsAppFormState = WhatsAppCloudSettings & {
  hasAccessToken: boolean
}
