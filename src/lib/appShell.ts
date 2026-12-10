/** Max width of the mobile-first app column (px). Keep in sync with `--app-column-max` in CSS. */
export const APP_COLUMN_MAX_PX = 430

export const APP_PORTAL_ID = 'app-portal'

/** Portal mount inside `.app-shell` so fixed sheets/toasts stay in the phone column. */
export function getAppPortalRoot(): HTMLElement {
  if (typeof document === 'undefined') {
    throw new Error('getAppPortalRoot requires document')
  }
  return document.getElementById(APP_PORTAL_ID) ?? document.body
}
