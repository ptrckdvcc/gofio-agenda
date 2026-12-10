import { useEffect, useState } from 'react'
import { startDemoSandbox } from '../lib/api'
import { assetUrl } from '../lib/assets'
import {
  demoClientePath,
  demoNegocioPath,
  demoSplitPath,
  getDemoTicket,
  readTicketFromHash,
  writeTicketHash,
} from '../lib/demoAuth'
import { useLocale } from '../lib/i18n'

/**
 * `/demo` entry: choose cliente or negocio (and optional dual-frame).
 */
export function DemoChooser() {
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
    <main className="demo-chooser screen">
      <img
        src={assetUrl('gofio-logo.png')}
        alt="agenda"
        className="login__logo"
      />
      <h1>{t('demoChooserTitle')}</h1>
      <p className="demo-chooser__copy">{t('demoChooserCopy')}</p>
      {error ? <p className="form-error">{error}</p> : null}
      {busy && !error ? (
        <p className="demo-chooser__loading">{t('demoPreparing')}</p>
      ) : null}
      <div className="demo-chooser__actions">
        <a
          className="btn btn--primary"
          href={demoClientePath(ticket)}
          aria-disabled={busy || !ticket ? 'true' : undefined}
          onClick={(e) => {
            if (busy || !ticket) e.preventDefault()
          }}
        >
          {t('demoTryCustomer')}
        </a>
        <a
          className="btn btn--primary"
          href={demoNegocioPath(ticket)}
          aria-disabled={busy || !ticket ? 'true' : undefined}
          onClick={(e) => {
            if (busy || !ticket) e.preventDefault()
          }}
        >
          {t('demoTryBusiness')}
        </a>
      </div>
      {ticket ? (
        <a className="demo-chooser__split" href={demoSplitPath(ticket)}>
          {t('demoSplitView')}
        </a>
      ) : null}
      <a className="demo-chooser__back" href="/">
        {t('demoBackLanding')}
      </a>
    </main>
  )
}
