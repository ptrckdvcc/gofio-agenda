import { useState } from 'react'
import type { FormEvent } from 'react'
import { useLocale } from '../lib/i18n'
import {
  authenticateBusiness,
  claimBusiness,
  findCustomer,
  getPhonePlaceholder,
  hasBusinessAccount,
  isValidPhone,
  normalizePhone,
} from '../lib/storage'
import type { Session } from '../lib/types'

type Props = {
  onCustomerReady: (session: Session, needsName: boolean) => void
  onBusinessReady: (session: Session) => void
}

export function Login({ onCustomerReady, onBusinessReady }: Props) {
  const { t } = useLocale()
  const [mode, setMode] = useState<'customer' | 'business'>('customer')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)
  const claimed = hasBusinessAccount()
  const phonePlaceholder = getPhonePlaceholder()

  function flashError(message: string) {
    setError(message)
    setShake(true)
    window.setTimeout(() => setShake(false), 420)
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

  function handleBusiness(e: FormEvent) {
    e.preventDefault()
    const digits = normalizePhone(phone)
    if (!isValidPhone(digits)) {
      flashError(t('invalidPhone'))
      return
    }
    if (password.trim().length < 4) {
      flashError(t('passwordShort'))
      return
    }

    const business = claimed
      ? authenticateBusiness(phone, password)
      : claimBusiness(phone, password)

    if (!business) {
      flashError(claimed ? t('badCredentials') : t('claimFailed'))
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
              placeholder={phonePlaceholder}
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
            <h2>{claimed ? t('businessLogin') : t('claimStudio')}</h2>
            <button
              type="button"
              className="linkish"
              onClick={() => {
                setMode('customer')
                setError('')
                setPassword('')
              }}
            >
              {t('back')}
            </button>
          </div>
          <label className="field">
            <span>{t('phone')}</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={phonePlaceholder}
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
              autoComplete={claimed ? 'current-password' : 'new-password'}
              placeholder="••••••••"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setError('')
              }}
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary">
            {claimed ? t('signIn') : t('createAccess')}
          </button>
        </form>
      )}

      {mode === 'customer' ? (
        <button
          type="button"
          className="login__owner fade-in delay-3"
          onClick={() => {
            setMode('business')
            setError('')
            setPhone('')
            setPassword('')
          }}
        >
          {t('ownerCta')}
        </button>
      ) : null}
    </main>
  )
}
