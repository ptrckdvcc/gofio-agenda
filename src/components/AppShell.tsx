import { useEffect, useRef, type ReactNode } from 'react'
import {
  APP_COLUMN_BREAKPOINT_PX,
  APP_PORTAL_ID,
  APP_SCROLL_ID,
} from '../lib/appShell'
import { LanguageSwitcher } from '../lib/i18n'

type Props = {
  children: ReactNode
  /**
   * Full-bleed host (dual-frame demo). Skips the centered phone column so
   * `/demo` side-by-side frames can use the whole window.
   */
  wide?: boolean
  /**
   * Show the ES/EN switcher in page flow at the top of the scroller.
   * Demo routes hide it.
   */
  showLangSwitcher?: boolean
}

/**
 * Mobile-first shell: on every screen the UI lives in a centered phone column
 * (max ~430px). No desktop/landscape block screens.
 *
 * Wide viewports: outer frame is the fixed containing block (transform, no
 * overflow); page content scrolls inside `.app-shell__scroll`; `#app-portal`
 * stays outside the scroller so sheets/toasts stay pinned to the column.
 */
export function AppShell({
  children,
  wide = false,
  showLangSwitcher = true,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const className = [
    'app-shell',
    wide ? 'app-shell--wide' : '',
    showLangSwitcher && !wide ? 'app-shell--with-lang' : '',
  ]
    .filter(Boolean)
    .join(' ')

  useEffect(() => {
    if (wide) return
    const el = scrollRef.current
    if (!el) return

    const mq = window.matchMedia(`(min-width: ${APP_COLUMN_BREAKPOINT_PX}px)`)
    const previousRestoration = window.history.scrollRestoration
    try {
      window.history.scrollRestoration = 'manual'
    } catch {
      /* ignore */
    }

    // Restore prior column scroll after remount / soft nav when available.
    const saved = Number(sessionStorage.getItem('agenda.appScrollTop') || '0')
    if (mq.matches && saved > 0) {
      el.scrollTop = saved
    }

    const onScroll = () => {
      if (!mq.matches) return
      sessionStorage.setItem('agenda.appScrollTop', String(el.scrollTop))
      // Keep window "scroll" listeners working while the column scroller moves.
      window.dispatchEvent(new Event('scroll'))
    }

    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      try {
        window.history.scrollRestoration = previousRestoration
      } catch {
        /* ignore */
      }
    }
  }, [wide])

  const langBar =
    showLangSwitcher && !wide ? (
      <div className="lang-switcher-bar">
        <LanguageSwitcher />
      </div>
    ) : null

  return (
    <div className={className}>
      <div
        ref={scrollRef}
        id={wide ? undefined : APP_SCROLL_ID}
        className="app-shell__scroll"
      >
        {langBar}
        {children}
      </div>
      {wide ? null : (
        <div id={APP_PORTAL_ID} className="app-shell__portal" />
      )}
    </div>
  )
}
