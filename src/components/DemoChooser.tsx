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
 * A tap immediately marks that button busy and opens the matching demo
 * as soon as the shared sandbox ticket exists. The other button can switch
 * the pending role; it does not mint a second sandbox.
 */
export function DemoChooser() {
  const { t } = useLocale()
  const [ticket, setTicket] = useState<string | null>(
    () => getDemoTicket() || readTicketFromHash(),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(!ticket)
  const [pendingRole, setPendingRole] = useState<DemoRole | null>(null)
  const [mintNonce, setMintNonce] = useState(0)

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
  }, [ticket, t, mintNonce])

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
      e.preventDefault()
      if (pendingRole === role) return
      if (error) {
        setError('')
        setMintNonce((n) => n + 1)
      }
      setPendingRole(role)
    }
  }

  function roleButton(role: DemoRole, idleLabel: string) {
    const loading = pendingRole === role
    return (
      <a
        className={`btn btn--primary${loading ? ' is-loading' : ''}`}
        href={
          role === 'cliente' ? demoClientePath(ticket) : demoNegocioPath(ticket)
        }
        aria-busy={loading ? 'true' : undefined}
        aria-disabled={loading ? 'true' : undefined}
        onClick={onRoleClick(role)}
      >
        {loading ? <span className="btn__spinner" aria-hidden="true" /> : null}
        {loading ? t('demoPreparing') : idleLabel}
      </a>
    )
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
      {busy && !error && !pendingRole ? (
        <p className="demo-chooser__loading">{t('demoPreparing')}</p>
      ) : null}
      <div className="demo-chooser__actions">
        {roleButton('cliente', t('demoTryCustomer'))}
        {roleButton('negocio', t('demoTryBusiness'))}
      </div>
      <a className="demo-chooser__back" href="/">
        {t('demoBackLanding')}
      </a>
    </main>
  )
}
