export type Role = 'customer' | 'business'

export type Session = {
  role: Role
  phone: string
  name: string
}

export type Appointment = {
  id: string
  businessId: string
  customerPhone: string
  customerName: string
  date: string // YYYY-MM-DD
  time: string // HH:mm
  service: string
  createdAt: string
}

/** Public studio profile — no credentials. */
export type Business = {
  id: string
  name: string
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
  wabaId: string
  accessToken: string
}

export type Customer = {
  phone: string
  name: string
}
