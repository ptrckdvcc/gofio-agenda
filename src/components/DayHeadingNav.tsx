import type { ReactNode } from 'react'
import { dayLabel } from '../lib/calendar'
import { useLocale } from '../lib/i18n'

type Props = {
  date: Date
  canGoPrev: boolean
  canGoNext: boolean
  onPrev: () => void
  onNext: () => void
  children?: ReactNode
}

/** Day title with flanking prev/next controls (keeps month picker in sync via parent). */
export function DayHeadingNav({
  date,
  canGoPrev,
  canGoNext,
  onPrev,
  onNext,
  children,
}: Props) {
  const { locale, t } = useLocale()
  return (
    <div className="day-heading">
      <div className="day-heading__nav">
        <button
          type="button"
          className="icon-btn"
          aria-label={t('prevDay')}
          disabled={!canGoPrev}
          onClick={onPrev}
        >
          ‹
        </button>
        <h3>{dayLabel(date, locale)}</h3>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('nextDay')}
          disabled={!canGoNext}
          onClick={onNext}
        >
          ›
        </button>
      </div>
      {children}
    </div>
  )
}
