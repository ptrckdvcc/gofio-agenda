import type { ReactNode } from 'react'
import { useLocale } from '../lib/i18n'

export function PortraitGate({ children }: { children: ReactNode }) {
  const { t } = useLocale()

  return (
    <>
      <div className="portrait-gate" aria-hidden="true">
        <img src="/agenda-logo.jpg" alt="" className="portrait-gate__logo" />
        <p className="portrait-gate__title">{t('rotateTitle')}</p>
        <p className="portrait-gate__copy">{t('rotateCopy')}</p>
      </div>
      <div className="app-shell">{children}</div>
    </>
  )
}
