import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  businessLogin,
  customerLookup,
  type PublicBusiness,
} from '../lib/api'
import { assetUrl } from '../lib/assets'
import { useLocale } from '../lib/i18n'
import { ownerAppPath } from '../lib/routes'
import {
  getPasswordResetWhatsAppUrl,
  isValidOwnerPhone,
  isValidPhone,
  normalizeOwnerPhone,
  normalizePhone,
} from '../lib/storage'
import type { Session } from '../lib/types'

type Props = {
  ownerPhone: string
  /** When true, copy explains phone is needed to finish a booking. */
  bookingContext?: boolean
  initialMode?: 'customer' | 'business'
  /** When false, hide customer↔owner mode switch (used on /app/). */
  allowModeSwitch?: boolean
  onBackToCalendar?: () => void
  /** Owner signup entry (Fase 3 trial). */
  onSignup?: () => void
  onCustomerNeedsName: (phone: string) => void
  onCustomerReady: (token: string, session: Session) => void
  onBusinessReady: (
    token: string,
    session: Session,
    business: PublicBusiness,
  ) => void
}

export function Login({
  ownerPhone,
  bookingContext = false,
  initialMode = 'customer',
  allowModeSwitch = true,
  onBackToCalendar,
  onSignup,
  onCustomerNeedsName,
  onCustomerReady,
  onBusinessReady,
}: Props) {
  const { t } = useLocale()
  const [mode, setMode] = useState<'customer' | 'business'>(initialMode)
  // Production: never prefill demo phone/password. Demo sandbox (Fase 2) may.
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)
  const [busy, setBusy] = useState(false)
  // Empty ownerPhone (e.g. /app/ before login) falls back to DEMO_OWNER_PHONE.
  const resetWhatsAppUrl = getPasswordResetWhatsAppUrl(
    t('forgotPasswordMessage'),
    ownerPhone.trim() || undefined,
  )

  function flashError(message: string) {
    setError(message)
    setShake(true)
    window.setTimeout(() => setShake(false), 420)
  }

  function openBusinessLogin() {
    if (!allowModeSwitch) return
    window.location.assign(ownerAppPath())
  }

  function backToCustomer() {
    setMode('customer')
    setError('')
    setPhone('')
    setPassword('')
  }

  async function handleCustomer(e: FormEvent) {
    e.preventDefault()
    const digits = normalizePhone(phone)
    if (!isValidPhone(digits)) {
      flashError(t('invalidPhone'))
      return
    }
    setBusy(true)
    try {
      const result = await customerLookup(digits)
      if (!result.exists) {
        onCustomerNeedsName(digits)
        return
      }
      onCustomerReady(result.token, result.session)
    } catch (err) {
      flashError(err instanceof Error ? err.message : t('invalidPhone'))
    } finally {
      setBusy(false)
    }
  }

  async function handleBusiness(e: FormEvent) {
    e.preventDefault()
    if (!isValidOwnerPhone(phone)) {
      flashError(t('invalidOwnerPhone'))
      return
    }
    if (password.trim().length < 4) {
      flashError(t('passwordShort'))
      return
    }
    const digits = normalizeOwnerPhone(phone)
    setBusy(true)
    try {
      const result = await businessLogin(digits, password)
      onBusinessReady(result.token, result.session, result.business)
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (message === 'API_UNAVAILABLE') {
        flashError(t('apiUnavailable'))
      } else if (message === 'Invalid credentials' || !message) {
        flashError(t('badCredentials'))
      } else {
        flashError(message)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={`screen login ${shake ? 'is-shake' : ''}`}>
      {onBackToCalendar ? (
        <button
          type="button"
          className="back-btn"
          onClick={onBackToCalendar}
          aria-label={t('backToCalendar')}
        >
          ←
        </button>
      ) : null}

      <div className="login__hero">
        <img
          src={assetUrl('gofio-logo.png')}
          alt="agenda"
          className="login__logo fade-in"
        />
        <h1 className="login__brand fade-in delay-1">agenda</h1>
        <p className="login__tagline fade-in delay-2">
          {bookingContext && mode === 'customer'
            ? t('signInToBookCopy')
            : t('tagline')}
        </p>
      </div>

      {mode === 'customer' ? (
        <form className="panel slide-up" onSubmit={handleCustomer}>
          {bookingContext ? (
            <h2 className="panel__title">{t('signInToBook')}</h2>
          ) : null}
          <label className="field">
            <span>{t('phone')}</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value)
                setError('')
              }}
              aria-label={t('phone')}
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {t('continue')}
          </button>
        </form>
      ) : (
        <form className="panel slide-up" onSubmit={handleBusiness}>
          <div className="panel__header">
            <h2>{t('businessLogin')}</h2>
            {allowModeSwitch ? (
              <button type="button" className="linkish" onClick={backToCustomer}>
                {t('back')}
              </button>
            ) : null}
          </div>
          <label className="field">
            <span>{t('phone')}</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value)
                setError('')
              }}
            />
          </label>
          <label className="field">
            <span>{t('password')}</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setError('')
              }}
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {t('signIn')}
          </button>
          <a
            className="forgot-link"
            href={resetWhatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('forgotPassword')}
          </a>
        </form>
      )}

      {mode === 'customer' && allowModeSwitch ? (
        <button
          type="button"
          className="login__owner fade-in delay-3"
          onClick={openBusinessLogin}
        >
          {t('ownerCta')}
        </button>
      ) : null}

      {mode === 'business' && onSignup ? (
        <button
          type="button"
          className="login__owner fade-in delay-3"
          onClick={onSignup}
        >
          {t('signupCta')}
        </button>
      ) : null}
    </main>
  )
}
