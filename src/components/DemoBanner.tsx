import {
  demoClientePath,
  demoNegocioPath,
  demoSplitPath,
  getDemoTicket,
  isEmbeddedFrame,
} from '../lib/demoAuth'
import { useLocale } from '../lib/i18n'

type Props = {
  side: 'business' | 'customer'
}

export function DemoBanner({ side }: Props) {
  const { t } = useLocale()
  const ticket = getDemoTicket()
  const embedded = isEmbeddedFrame()
  const other =
    side === 'business'
      ? demoClientePath(ticket)
      : demoNegocioPath(ticket)

  return (
    <div className="demo-banner" role="status">
      <p className="demo-banner__text">{t('demoBanner')}</p>
      <div className="demo-banner__actions">
        <a className="demo-banner__link" href={other}>
          {side === 'business' ? t('demoSwitchCustomer') : t('demoSwitchBusiness')}
        </a>
        {!embedded ? (
          <a className="demo-banner__link" href={demoSplitPath(ticket)}>
            {t('demoSplitView')}
          </a>
        ) : null}
      </div>
    </div>
  )
}
