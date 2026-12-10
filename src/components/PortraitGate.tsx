import { useEffect, useState, type ReactNode } from 'react'
import { assetUrl } from '../lib/assets'
import { demoSplitPath, getDemoTicket, isEmbeddedFrame } from '../lib/demoAuth'
import { useLocale } from '../lib/i18n'

function readGateState(allowDesktop: boolean) {
  if (typeof window === 'undefined') {
    return { block: false, reason: null as null | 'desktop' | 'landscape' }
  }
  // Side-by-side demo iframes are phone-sized — allow the app through.
  if (isEmbeddedFrame()) {
    return { block: false, reason: null as null | 'desktop' | 'landscape' }
  }
  const landscape =
    window.matchMedia('(orientation: landscape) and (max-height: 520px)')
      .matches
  if (landscape) {
    return { block: true, reason: 'landscape' as const }
  }
  const desktop = window.matchMedia('(min-width: 860px)').matches
  if (desktop && !allowDesktop) {
    return { block: true, reason: 'desktop' as const }
  }
  return { block: false, reason: null as null | 'desktop' | 'landscape' }
}

type Props = {
  children: ReactNode
  /** Desktop split-demo page is itself the phone-frame host. */
  allowDesktop?: boolean
}

export function PortraitGate({ children, allowDesktop = false }: Props) {
  const { t } = useLocale()
  const [gate, setGate] = useState(() => readGateState(allowDesktop))

  useEffect(() => {
    const update = () => setGate(readGateState(allowDesktop))
    update()
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    const landscapeMq = window.matchMedia(
      '(orientation: landscape) and (max-height: 520px)',
    )
    const desktopMq = window.matchMedia('(min-width: 860px)')
    landscapeMq.addEventListener?.('change', update)
    desktopMq.addEventListener?.('change', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
      landscapeMq.removeEventListener?.('change', update)
      desktopMq.removeEventListener?.('change', update)
    }
  }, [allowDesktop])

  const title =
    gate.reason === 'desktop' ? t('desktopTitle') : t('rotateTitle')
  const copy =
    gate.reason === 'desktop' ? t('desktopCopy') : t('rotateCopy')
  const ticket = getDemoTicket()
  const showDemoSplit =
    gate.reason === 'desktop' && Boolean(ticket || window.location.pathname.startsWith('/demo'))

  return (
    <>
      {gate.block ? (
        <div
          className="portrait-gate portrait-gate--active"
          role="dialog"
          aria-modal="true"
        >
          <img
            src={assetUrl('gofio-logo.png')}
            alt=""
            className="portrait-gate__logo"
          />
          <p className="portrait-gate__title">{title}</p>
          <p className="portrait-gate__copy">{copy}</p>
          {showDemoSplit ? (
            <a className="btn btn--primary" href={demoSplitPath(ticket)}>
              {t('demoSplitView')}
            </a>
          ) : null}
        </div>
      ) : null}
      <div
        className="app-shell"
        hidden={gate.block}
        aria-hidden={gate.block || undefined}
      >
        {children}
      </div>
    </>
  )
}
