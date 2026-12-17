import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  businessLogin,
  customerLookup,
  requestCustomerOtp,
  verifyCustomerOtp,
  type PublicBusiness,
} from '../lib/api'
import { assetUrl } from '../lib/assets'
import { useLocale } from '../lib/i18n'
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
  onCustomerNeedsName: (phone: string, code: string) => void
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
  const [otpCode, setOtpCode] = useState('')
  const [otpStep, setOtpStep] = useState(false)
  const [devCode, setDevCode] = useState('')
  const [copied, setCopied] = useState(false)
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
    setMode('business')
    setError('')
    setPhone('')
    setPassword('')
    setOtpStep(false)
    setOtpCode('')
    setDevCode('')
  }

  function backToCustomer() {
    setMode('customer')
    setError('')
    setPhone('')
    setPassword('')
    setOtpStep(false)
    setOtpCode('')
    setDevCode('')
  }

  async function copyDevCode() {
    if (!devCode) return
    try {
      await navigator.clipboard.writeText(devCode)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      flashError(t('otpCopyFailed'))
    }
  }

  async function handleCustomerPhone(e: FormEvent) {
    e.preventDefault()
    const digits = normalizePhone(phone)
    if (!isValidPhone(digits)) {
      flashError(t('invalidPhone'))
      return
    }
    setBusy(true)
    try {
      // CUSTOMER_OTP_REQUIRED=false: phone-only login (session from number alone).
      const lookup = await customerLookup(digits)
      if (lookup.otpRequired === false) {
        if (lookup.token && lookup.session) {
          onCustomerReady(lookup.token, lookup.session)
          return
        }
        onCustomerNeedsName(lookup.phone || digits, '')
        return
      }
      const result = await requestCustomerOtp(digits)
      setPhone(result.phone)
      setDevCode(result.devCode || '')
      if (result.devCode) setOtpCode(result.devCode)
      setOtpStep(true)
      setError('')
    } catch (err) {
      flashError(err instanceof Error ? err.message : t('invalidPhone'))
    } finally {
      setBusy(false)
    }
  }

  async function handleCustomerOtp(e: FormEvent) {
    e.preventDefault()
    const digits = normalizePhone(phone)
    const code = otpCode.trim()
    if (code.length < 4) {
      flashError(t('otpInvalid'))
      return
    }
    setBusy(true)
    try {
      const result = await verifyCustomerOtp({ phone: digits, code })
      onCustomerReady(result.token, result.session)
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      if (message === 'Name required' || message.includes('Name required')) {
        onCustomerNeedsName(digits, code)
        return
      }
      // request() only surfaces `error` string — 404 needsName may say "Name required"
      if (message === 'Request failed (404)') {
        onCustomerNeedsName(digits, code)
        return
      }
      flashError(message || t('otpInvalid'))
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

      {mode === 'customer' && !otpStep ? (
        <form className="panel slide-up" onSubmit={(e) => void handleCustomerPhone(e)}>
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
          <p className="muted">{t('customerOtpHelp')}</p>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {t('sendOtp')}
          </button>
        </form>
      ) : null}

      {mode === 'customer' && otpStep ? (
        <form className="panel slide-up" onSubmit={(e) => void handleCustomerOtp(e)}>
          <h2 className="panel__title">{t('enterOtp')}</h2>
          <p className="muted">{t('customerOtpSent')}</p>
          {devCode ? (
            <div className="otp-dev-row">
              <code className="otp-dev-code">{devCode}</code>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => void copyDevCode()}
              >
                {copied ? t('otpCopied') : t('copyOtp')}
              </button>
            </div>
          ) : null}
          <label className="field">
            <span>{t('otpCode')}</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={otpCode}
              onChange={(e) => {
                setOtpCode(e.target.value)
                setError('')
              }}
              aria-label={t('otpCode')}
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {t('verifyOtp')}
          </button>
          <button
            type="button"
            className="linkish"
            onClick={() => {
              setOtpStep(false)
              setOtpCode('')
              setDevCode('')
              setError('')
            }}
          >
            {t('back')}
          </button>
        </form>
      ) : null}

      {mode === 'business' ? (
        <form className="panel slide-up" onSubmit={(e) => void handleBusiness(e)}>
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
      ) : null}

      {mode === 'customer' && allowModeSwitch && !otpStep ? (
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
