export type Role = 'customer' | 'business'

export type Session = {
  role: Role
  phone: string
  name: string
  /** Ephemeral Fase 2 sandbox — token must stay in memory/hash, not localStorage. */
  demo?: boolean
}

export type Appointment = {
  id: string
  businessId: string
  /** Null for owner walk-ins with no phone / no customer account. */
  customerId?: string | null
  customerPhone: string
  customerName: string
  date: string // YYYY-MM-DD
  time: string // HH:mm
  service: string
  durationMinutes: number
  appointmentTypeId?: string | null
  specialistId?: string | null
  createdAt: string
}

export type AppointmentType = {
  id: string
  title: string
  durationMinutes: number
  /** Optional price in euro cents (EUR). */
  priceCents?: number | null
  /** Specialist ids allowed for this type. Empty = all specialists. */
  specialistIds?: string[]
  sortOrder: number
}

export type Specialist = {
  id: string
  name: string
  sortOrder: number
  /** Soft-deactivated specialists do not count toward booking until reactivated. */
  active?: boolean
  /** Public Blob URL or compact data URL; null/absent = initials fallback. */
  photoUrl?: string | null
}

/** Public studio profile — no credentials. */
export type Business = {
  id: string
  name: string
  address: string
  category: string
  services: string[]
}

/** Owner login data — password stored as a SHA-256 hex digest only. */
export type BusinessAccount = {
  phone: string
  passwordHash: string
}

/** WhatsApp Business Cloud credentials for future automatic messages. */
export type WhatsAppCloudSettings = {
  phoneNumberId: string
  accessToken: string
}

export type Customer = {
  phone: string
  name: string
}
