import { type ReactNode } from 'react'
import { APP_PORTAL_ID } from '../lib/appShell'

type Props = {
  children: ReactNode
  /**
   * Full-bleed host (dual-frame demo). Skips the centered phone column so
   * `/demo` side-by-side frames can use the whole window.
   */
  wide?: boolean
}

/**
 * Mobile-first shell: on every screen the UI lives in a centered phone column
 * (max ~430px). No desktop/landscape block screens.
 */
export function AppShell({ children, wide = false }: Props) {
  const className = wide ? 'app-shell app-shell--wide' : 'app-shell'
  return (
    <div className={className}>
      {children}
      {wide ? null : (
        <div id={APP_PORTAL_ID} className="app-shell__portal" />
      )}
    </div>
  )
}
