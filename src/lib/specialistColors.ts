/** Distinct specialist colors for Settings availability (stable by list index). */
export const SPECIALIST_COLORS = [
  '#DE9234', // brand gold
  '#297AC9', // brand blue
  '#173A6B', // brand outline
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
