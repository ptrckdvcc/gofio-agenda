/** Max width of the mobile-first app column (px). Keep in sync with `--app-column-max` in CSS. */
export const APP_COLUMN_MAX_PX = 430

/** CSS px breakpoint where the desktop phone column / inner scroller activates. */
export const APP_COLUMN_BREAKPOINT_PX = APP_COLUMN_MAX_PX + 1

export const APP_PORTAL_ID = 'app-portal'
export const APP_SCROLL_ID = 'app-scroll'

/** Portal mount inside `.app-shell` so fixed sheets/toasts stay in the phone column. */
export function getAppPortalRoot(): HTMLElement {
  if (typeof document === 'undefined') {
    throw new Error('getAppPortalRoot requires document')
  }
  return document.getElementById(APP_PORTAL_ID) ?? document.body
}

/**
 * Scroll root for the app column: inner `.app-shell__scroll` when it is the
 * overflowing scroller (wide viewports), otherwise the document.
 */
export function getAppScrollRoot(): HTMLElement {
  if (typeof document === 'undefined') {
    throw new Error('getAppScrollRoot requires document')
  }
  const el = document.getElementById(APP_SCROLL_ID)
  if (el instanceof HTMLElement) {
    const style = window.getComputedStyle(el)
    const canScrollY =
      style.overflowY === 'auto' ||
      style.overflowY === 'scroll' ||
      style.overflow === 'auto' ||
      style.overflow === 'scroll'
    if (canScrollY) return el
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement
}

export function getAppScrollTop(): number {
  const root = getAppScrollRoot()
  if (root === document.documentElement || root === document.body) {
    return window.scrollY || window.pageYOffset || root.scrollTop || 0
  }
  return root.scrollTop
}

export function setAppScrollTop(top: number): void {
  const root = getAppScrollRoot()
  if (root === document.documentElement || root === document.body) {
    window.scrollTo(0, top)
    return
  }
  root.scrollTop = top
}

/** scrollIntoView that prefers the app column scroller when active. */
export function scrollAppIntoView(
  target: Element,
  options?: boolean | ScrollIntoViewOptions,
): void {
  target.scrollIntoView(options)
}
