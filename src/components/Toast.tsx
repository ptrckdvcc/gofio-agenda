import { createPortal } from 'react-dom'

type Props = {
  message: string
}

/**
 * Viewport-fixed toast rendered on document.body so mounting it never
 * changes Settings layout height or scrolls a parent list.
 */
export function Toast({ message }: Props) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="toast" role="status" aria-live="polite">
      {message}
    </div>,
    document.body,
  )
}
