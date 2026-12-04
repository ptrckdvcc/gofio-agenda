import { useState } from 'react'
import type { FormEvent } from 'react'
import { useLocale } from '../lib/i18n'
import {
  DEMO_OWNER_PHONE,
  DEMO_OWNER_PREFIX,
  authenticateBusiness,
  findCustomer,
  getPasswordResetWhatsAppUrl,
  isValidOwnerPhone,
  isValidPhone,
  normalizePhone,
} from '../lib/storage'
import { formatPhoneForPrefix } from '../lib/phone'
import type { Session } from '../lib/types'

type Props = {
  onCustomerReady: (session: Session, needsName: boolean) => void
  onBusinessReady: (session: Session) => void
}

/** Demo owner form defaults — phone is the public studio number. */
const DEMO_OWNER_PHONE_DISPLAY = formatPhoneForPrefix(
  DEMO_OWNER_PHONE,
  DEMO_OWNER_PREFIX,
)
const DEMO_OWNER_FORM_PASSWORD = 'lama-demo'

export function Login({ onCustomerReady, onBusinessReady }: Props) {
  const { t } = useLocale()
  const [mode, setMode] = useState<'customer' | 'business'>('customer')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)
  const resetWhatsAppUrl = getPasswordResetWhatsAppUrl(t('forgotPasswordMessage'))

  function flashError(message: string) {
    setError(message)
    setShake(true)
    window.setTimeout(() => setShake(false), 420)
  }

  function openBusinessLogin() {
    setMode('business')
    setError('')
    setPhone(DEMO_OWNER_PHONE_DISPLAY)
    setPassword(DEMO_OWNER_FORM_PASSWORD)
  }

  function backToCustomer() {
    setMode('customer')
    setError('')
    setPhone('')
    setPassword('')
  }

  function handleCustomer(e: FormEvent) {
    e.preventDefault()
    const digits = normalizePhone(phone)
    if (!isValidPhone(digits)) {
      flashError(t('invalidPhone'))
      return
    }
    const existing = findCustomer(digits)
    onCustomerReady(
      {
        role: 'customer',
        phone: digits,
        name: existing?.name ?? '',
      },
      !existing?.name,
    )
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

    const business = await authenticateBusiness(phone, password)
    if (!business) {
      flashError(t('badCredentials'))
      return
    }

    onBusinessReady({
      role: 'business',
      phone: business.phone,
      name: business.name,
    })
  }

  return (
    <main className={`screen login ${shake ? 'is-shake' : ''}`}>
      <div className="login__hero">
        <img src="/lama-logo.jpg" alt="Lama" className="login__logo fade-in" />
        <h1 className="login__brand fade-in delay-1">Lama</h1>
        <p className="login__tagline fade-in delay-2">{t('tagline')}</p>
      </div>

      {mode === 'customer' ? (
        <form className="panel slide-up" onSubmit={handleCustomer}>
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
          <button type="submit" className="btn btn--primary">
            {t('continue')}
          </button>
        </form>
      ) : (
        <form className="panel slide-up" onSubmit={handleBusiness}>
          <div className="panel__header">
            <h2>{t('businessLogin')}</h2>
            <button type="button" className="linkish" onClick={backToCustomer}>
              {t('back')}
            </button>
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
          <button type="submit" className="btn btn--primary">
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

      {mode === 'customer' ? (
        <button
          type="button"
          className="login__owner fade-in delay-3"
          onClick={openBusinessLogin}
        >
          {t('ownerCta')}
        </button>
      ) : null}
    </main>
  )
}
