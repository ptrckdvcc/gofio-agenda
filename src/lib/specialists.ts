import type { AppointmentType, Specialist } from './types'

/** Empty mapping means every specialist can do the type. */
export function specialistsForType(
  specialists: Specialist[],
  type: Pick<AppointmentType, 'specialistIds'> | null | undefined,
): Specialist[] {
  const ids = type?.specialistIds
  if (!ids || ids.length === 0) return specialists
  const allowed = new Set(ids)
  const filtered = specialists.filter((item) => allowed.has(item.id))
  // Stale ids (deleted specialists) → treat as unrestricted.
  return filtered.length > 0 ? filtered : specialists
}

export function isSpecialistAllowedForType(
  specialistId: string | null | undefined,
  type: Pick<AppointmentType, 'specialistIds'> | null | undefined,
): boolean {
  if (!specialistId) return true
  const ids = type?.specialistIds
  if (!ids || ids.length === 0) return true
  return ids.includes(specialistId)
}
