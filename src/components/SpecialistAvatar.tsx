import { specialistColorAt } from '../lib/specialistColors'

type Size = 'xs' | 'sm' | 'md'

type Props = {
  name: string
  photoUrl?: string | null
  /** Palette index when no photo — matches legend swatches. */
  colorIndex?: number
  size?: Size
  className?: string
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase()
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toUpperCase()
}

/** Compact circular avatar; never inflates chip/button hit targets beyond CSS size tokens. */
export function SpecialistAvatar({
  name,
  photoUrl,
  colorIndex = 0,
  size = 'sm',
  className = '',
}: Props) {
  const color = specialistColorAt(colorIndex)
  const src = photoUrl?.trim() || ''
  return (
    <span
      className={`specialist-avatar specialist-avatar--${size} ${className}`.trim()}
      style={src ? undefined : { background: color }}
      aria-hidden
    >
      {src ? (
        <img src={src} alt="" decoding="async" />
      ) : (
        <span className="specialist-avatar__initials">{initials(name)}</span>
      )}
    </span>
  )
}
