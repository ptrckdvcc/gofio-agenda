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

/** Owner login data — stored only in localStorage, never in source. */
export type BusinessAccount = {
  phone: string
  password: string
}

export type Customer = {
  phone: string
  name: string
}
