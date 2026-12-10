import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  requestSignupEmailCode,
  requestSignupOtp,
  signupBusiness,
  type PublicBusiness,
} from '../lib/api'
import { assetUrl } from '../lib/assets'
import { useLocale } from '../lib/i18n'
import type { Session } from '../lib/types'

const CATEGORIES = [
  'fisioterapia',
  'osteopatía',
  'podología',
  'nutrición',
  'estética',
  'peluquería',
  'barbería',
  'entrenador personal',
  'psicología',
  'otro',
] as const

type Props = {
  onBack: () => void
  onComplete: (
    token: string,
    session: Session,
    business: PublicBusiness,
  ) => void
}

type Step = 'details' | 'verify'

export function Signup({ onBack, onComplete }: Props) {
  const { t } = useLocale()
  const [step, setStep] = useState<Step>('details')
  const [businessName, setBusinessName] = useState('')
  const [category, setCategory] = useState<string>(CATEGORIES[0])
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [email, setEmail] = useState('')
  const [nif, setNif] = useState('')
  const [password, setPassword] = useState('')
  const [consent, setConsent] = useState(false)
  const [phoneOtp, setPhoneOtp] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [devHint, setDevHint] = useState('')

  async function handleDetails(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!consent) {
      setError(t('signupConsentRequired'))
      return
    }
    if (password.length < 6) {
      setError(t('signupPasswordShort'))
      return
    }
    setBusy(true)
    try {
      const [otp, mail] = await Promise.all([
        requestSignupOtp(mobile),
        requestSignupEmailCode(email),
      ])
      const hints: string[] = []
      if (otp.devCode) hints.push(`OTP móvil: ${otp.devCode}`)
      if (mail.devCode) hints.push(`Email: ${mail.devCode}`)
      setDevHint(hints.join(' · '))
      if (otp.devCode) setPhoneOtp(otp.devCode)
      if (mail.devCode) setEmailCode(mail.devCode)
      setStep('verify')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('signupFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const result = await signupBusiness({
        businessName,
        category,
        name,
        mobile,
        email,
        password,
        consent: true,
        nif,
        phoneOtp,
        emailCode,
      })
      onComplete(result.token, result.session, result.business)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('signupFailed'))
      setBusy(false)
    }
  }

  return (
    <main className="screen onboarding">
      <button
        type="button"
        className="back-btn"
        onClick={() => {
          if (step === 'verify') {
            setStep('details')
            setError('')
            return
          }
          onBack()
        }}
        aria-label={t('back')}
      >
        ←
      </button>
      <div className="onboarding__copy fade-in">
        <img src={assetUrl('gofio-logo.png')} alt="" className="onboarding__mark" />
        <h1>{t('signupTitle')}</h1>
        <p>{t('signupSubtitle')}</p>
      </div>

      {step === 'details' ? (
        <form className="panel slide-up" onSubmit={(e) => void handleDetails(e)}>
          <label className="field">
            <span>{t('signupBusinessName')}</span>
            <input
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              required
              maxLength={120}
              autoComplete="organization"
            />
          </label>
          <label className="field">
            <span>{t('signupCategory')}</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t('signupOwnerName')}</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={120}
              autoComplete="name"
            />
          </label>
          <label className="field">
            <span>{t('signupMobile')}</span>
            <input
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              required
              inputMode="tel"
              autoComplete="tel"
            />
          </label>
          <label className="field">
            <span>{t('signupEmail')}</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>
          <label className="field">
            <span>{t('signupNif')}</span>
            <input
              value={nif}
              onChange={(e) => setNif(e.target.value)}
              required
              maxLength={20}
              autoComplete="off"
            />
          </label>
          <label className="field">
            <span>{t('password')}</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete="new-password"
            />
          </label>
          <label className="field field--check">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>{t('signupConsent')}</span>
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {t('signupContinue')}
          </button>
        </form>
      ) : (
        <form className="panel slide-up" onSubmit={(e) => void handleVerify(e)}>
          <p className="muted">{t('signupVerifyHelp')}</p>
          {devHint ? <p className="muted">{devHint}</p> : null}
          <label className="field">
            <span>{t('signupPhoneOtp')}</span>
            <input
              value={phoneOtp}
              onChange={(e) => setPhoneOtp(e.target.value)}
              required
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </label>
          <label className="field">
            <span>{t('signupEmailCode')}</span>
            <input
              value={emailCode}
              onChange={(e) => setEmailCode(e.target.value)}
              required
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {t('signupCreate')}
          </button>
        </form>
      )}
    </main>
  )
}
