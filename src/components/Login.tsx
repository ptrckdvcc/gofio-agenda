import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  authenticateBusiness,
  claimBusiness,
  findCustomer,
  hasBusinessAccount,
  normalizePhone,
} from '../lib/storage'
import type { Session } from '../lib/types'

type Props = {
  onCustomerReady: (session: Session, needsName: boolean) => void
  onBusinessReady: (session: Session) => void
}

export function Login({ onCustomerReady, onBusinessReady }: Props) {
  const [mode, setMode] = useState<'customer' | 'business'>('customer')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)
  const claimed = hasBusinessAccount()

  function flashError(message: string) {
    setError(message)
    setShake(true)
    window.setTimeout(() => setShake(false), 420)
  }

  function handleCustomer(e: FormEvent) {
    e.preventDefault()
    const digits = normalizePhone(phone)
    if (digits.length < 10) {
      flashError('Enter a valid phone number.')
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
    if (digits.length < 10) {
      flashError('Enter a valid phone number.')
      return
    }
    if (password.trim().length < 4) {
      flashError('Password must be at least 4 characters.')
      return
    }

    const business = claimed
      ? authenticateBusiness(phone, password)
      : claimBusiness(phone, password)

    if (!business) {
      flashError(
        claimed
          ? 'Phone or password is incorrect.'
          : 'Could not create studio access. Try again.',
      )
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
        <p className="login__tagline fade-in delay-2">
          Book with your local studio in a few taps.
        </p>
      </div>

      {mode === 'customer' ? (
        <form className="panel slide-up" onSubmit={handleCustomer}>
          <label className="field">
            <span>Phone number</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="(555) 123-4567"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value)
                setError('')
              }}
              aria-label="Phone number"
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary">
            Continue
          </button>
          <p className="hint">No password needed. We’ll only ask for your name once.</p>
        </form>
      ) : (
        <form className="panel slide-up" onSubmit={handleBusiness}>
          <div className="panel__header">
            <h2>{claimed ? 'Business login' : 'Claim demo studio'}</h2>
            <button
              type="button"
              className="linkish"
              onClick={() => {
                setMode('customer')
                setError('')
                setPassword('')
              }}
            >
              Back
            </button>
          </div>
          <label className="field">
            <span>Phone number</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="(555) 123-4567"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value)
                setError('')
              }}
            />
          </label>
          <label className="field">
            <span>Password</span>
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
            {claimed ? 'Sign in' : 'Create studio access'}
          </button>
          <p className="hint">
            {claimed
              ? 'Owner access for this browser only.'
              : 'Choose any phone and password. Saved only in this browser.'}
          </p>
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
          Business owner? Sign in
        </button>
      ) : null}
    </main>
  )
}
