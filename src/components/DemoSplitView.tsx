import { useEffect, useState } from 'react'
import { claimDemoSession, startDemoSandbox } from '../lib/api'
import { assetUrl } from '../lib/assets'
import {
  demoClientePath,
  demoNegocioPath,
  getDemoTicket,
  readTicketFromHash,
  writeTicketHash,
} from '../lib/demoAuth'
import { useLocale } from '../lib/i18n'

/**
 * Desktop host: two phone frames (negocio + cliente) sharing one sandbox ticket.
 */
export function DemoSplitView() {
  const { t } = useLocale()
  const [ticket, setTicket] = useState<string | null>(
    () => getDemoTicket() || readTicketFromHash(),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(!ticket)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (ticket) {
        writeTicketHash(ticket)
        setBusy(false)
        return
      }
      setBusy(true)
      try {
        const started = await startDemoSandbox()
        if (cancelled) return
        writeTicketHash(started.ticket)
        setTicket(started.ticket)
        // Warm both roles so first iframe paint is logged-in.
        await Promise.all([
          claimDemoSession(started.ticket, 'business'),
          claimDemoSession(started.ticket, 'customer'),
        ])
      } catch {
        if (!cancelled) setError(t('demoStartFailed'))
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [ticket, t])

  return (
    <main className="demo-split">
      <header className="demo-split__head">
        <img src={assetUrl('gofio-logo.png')} alt="agenda" />
        <div>
          <h1>{t('demoSplitTitle')}</h1>
          <p>{t('demoSplitCopy')}</p>
        </div>
      </header>
      {error ? <p className="form-error demo-split__error">{error}</p> : null}
      {busy && !error ? (
        <p className="demo-split__loading">{t('demoPreparing')}</p>
      ) : null}
      {ticket ? (
        <div className="demo-split__frames">
          <figure className="demo-phone">
            <figcaption>{t('demoBusinessLabel')}</figcaption>
            <div className="demo-phone__bezel">
              <iframe
                title={t('demoBusinessLabel')}
                src={demoNegocioPath(ticket)}
              />
            </div>
          </figure>
          <figure className="demo-phone">
            <figcaption>{t('demoCustomerLabel')}</figcaption>
            <div className="demo-phone__bezel">
              <iframe
                title={t('demoCustomerLabel')}
                src={demoClientePath(ticket)}
              />
            </div>
          </figure>
        </div>
      ) : null}
    </main>
  )
}
