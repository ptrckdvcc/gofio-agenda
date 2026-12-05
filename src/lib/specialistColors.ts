/** Distinct specialist colors for Settings availability (stable by list index). */
export const SPECIALIST_COLORS = [
  '#14b8a6', // teal
  '#f59e0b', // amber
  '#3b82f6', // blue
  '#ef4444', // red
  '#0ea5e9', // sky
  '#10b981', // emerald
  '#f97316', // orange
  '#64748b', // slate
] as const

export function specialistColorAt(index: number): string {
  const i = ((index % SPECIALIST_COLORS.length) + SPECIALIST_COLORS.length) %
    SPECIALIST_COLORS.length
  return SPECIALIST_COLORS[i]
}
