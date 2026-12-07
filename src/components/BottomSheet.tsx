import {
  type FormEventHandler,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'

type CommonProps = {
  open: boolean
  /** Backdrop tap (and Escape callers). Omit to disable dismiss-on-backdrop. */
  onDismiss?: () => void
  ariaLabel: string
  /** Extra classes on the sheet panel (e.g. owner-agenda__cita-sheet). */
  sheetClassName?: string
  children: ReactNode
}

type DivProps = CommonProps & {
  as?: 'div'
  onSubmit?: never
}

type FormProps = CommonProps & {
  as: 'form'
  onSubmit: FormEventHandler<HTMLFormElement>
}

type Props = DivProps | FormProps

/**
 * Viewport-fixed bottom sheet portaled to document.body.
 * Avoids being trapped by ancestor transforms (e.g. .slide-up panels).
 */
export function BottomSheet(props: Props) {
  const {
    open,
    onDismiss,
    ariaLabel,
    sheetClassName,
    children,
    as = 'div',
  } = props

  if (!open || typeof document === 'undefined') return null

  function stopSheetClick(e: MouseEvent) {
    e.stopPropagation()
  }

  const sheetClass = ['sheet', sheetClassName].filter(Boolean).join(' ')

  const panel =
    as === 'form' ? (
      <form
        className={sheetClass}
        role="dialog"
        aria-label={ariaLabel}
        onClick={stopSheetClick}
        onSubmit={props.onSubmit}
      >
        <div className="sheet__handle" />
        {children}
      </form>
    ) : (
      <div
        className={sheetClass}
        role="dialog"
        aria-label={ariaLabel}
        onClick={stopSheetClick}
      >
        <div className="sheet__handle" />
        {children}
      </div>
    )

  return createPortal(
    <div className="sheet-backdrop" onClick={onDismiss}>
      {panel}
    </div>,
    document.body,
  )
}
