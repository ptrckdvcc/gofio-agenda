export type PendingBooking = {
  date: string
  time: string
  service: string
  durationMinutes: number
  appointmentTypeId?: string
  specialistId?: string
}
