import { createPortal } from 'react-dom'
import { getAppPortalRoot } from '../lib/appShell'

type Props = {
  message: string
}

/**
 * Column-fixed toast portaled into `#app-portal` so mounting it never
 * changes Settings layout height, and it stays inside the phone column.
 */
export function Toast({ message }: Props) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="toast" role="status" aria-live="polite">
      {message}
    </div>,
    getAppPortalRoot(),
  )
}
