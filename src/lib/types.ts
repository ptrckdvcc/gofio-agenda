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

export type Business = {
  id: string
  name: string
  phone: string
  password: string
  category: string
  services: string[]
}

export type Customer = {
  phone: string
  name: string
}
