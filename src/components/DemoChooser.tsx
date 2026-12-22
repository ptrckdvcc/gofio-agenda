import { useEffect, useState, type MouseEvent } from 'react'
import { startDemoSandbox } from '../lib/api'
import { assetUrl } from '../lib/assets'
import {
  demoClientePath,
  demoNegocioPath,
  getDemoTicket,
  readTicketFromHash,
  writeTicketHash,
} from '../lib/demoAuth'
import { useLocale } from '../lib/i18n'

type DemoRole = 'cliente' | 'negocio'

/**
 * `/demo` entry: choose cliente or negocio.
 * Role buttons stay usable while the sandbox ticket is minting; a click
 * during «Preparando la demo…» is queued and opened as soon as the ticket exists.
 */
export function DemoChooser() {
  const { t } = useLocale()
  const [ticket, setTicket] = useState<string | null>(
    () => getDemoTicket() || readTicketFromHash(),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(!ticket)
  const [pendingRole, setPendingRole] = useState<DemoRole | null>(null)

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
        if (!cancelled) {
          setError(t('demoStartFailed'))
          setPendingRole(null)
        }
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [ticket, t])

  useEffect(() => {
    if (!ticket || !pendingRole) return
    const path =
      pendingRole === 'cliente'
        ? demoClientePath(ticket)
        : demoNegocioPath(ticket)
    window.location.assign(path)
  }, [ticket, pendingRole])

  function onRoleClick(role: DemoRole) {
    return (e: MouseEvent<HTMLAnchorElement>) => {
      if (ticket) return
      e.preventDefault()
      if (!error) setPendingRole(role)
    }
  }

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
          aria-busy={busy || pendingRole === 'cliente' ? 'true' : undefined}
          onClick={onRoleClick('cliente')}
        >
          {t('demoTryCustomer')}
        </a>
        <a
          className="btn btn--primary"
          href={demoNegocioPath(ticket)}
          aria-busy={busy || pendingRole === 'negocio' ? 'true' : undefined}
          onClick={onRoleClick('negocio')}
        >
          {t('demoTryBusiness')}
        </a>
      </div>
      <a className="demo-chooser__back" href="/">
        {t('demoBackLanding')}
      </a>
    </main>
  )
}
