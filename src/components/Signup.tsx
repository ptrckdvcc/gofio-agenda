import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  fetchSignupStatus,
  requestSignupOtp,
  signupBusiness,
  type PublicBusiness,
  type SignupStatus,
} from '../lib/api'
import { assetUrl } from '../lib/assets'
import { useLocale, type MessageKey } from '../lib/i18n'
import { businessAgendaPath, businessAgendaUrl } from '../lib/routes'
import type { Session } from '../lib/types'

/** Professions aligned with landing FAQ / audience list. */
export const PROFESSION_OPTIONS = [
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

/** Visible labels only — option `value` stays the Spanish category sent to the API. */
const PROFESSION_LABEL_KEYS: Record<
  (typeof PROFESSION_OPTIONS)[number],
  MessageKey
> = {
  fisioterapia: 'professionFisioterapia',
  osteopatía: 'professionOsteopatia',
  podología: 'professionPodologia',
  nutrición: 'professionNutricion',
  estética: 'professionEstetica',
  peluquería: 'professionPeluqueria',
  barbería: 'professionBarberia',
  'entrenador personal': 'professionEntrenador',
  psicología: 'professionPsicologia',
  otro: 'professionOtro',
}

const SIGNUP_SOON = 'Registro disponible muy pronto'

type Props = {
  onBack: () => void
  onComplete: (
    token: string,
    session: Session,
    business: PublicBusiness,
  ) => void
}

type Step = 'business' | 'owner' | 'terms' | 'done'

const STEPS: Step[] = ['business', 'owner', 'terms']

function stepLabel(step: Step): string {
  switch (step) {
    case 'business':
      return 'Negocio'
    case 'owner':
      return 'Titular'
    case 'terms':
      return 'Condiciones'
    default:
      return ''
  }
}

export function Signup({ onBack, onComplete }: Props) {
  const { t } = useLocale()
  const [status, setStatus] = useState<SignupStatus | null>(null)
  const [statusLoaded, setStatusLoaded] = useState(false)
  const [step, setStep] = useState<Step>('business')
  const [businessName, setBusinessName] = useState('')
  const [category, setCategory] = useState<string>(PROFESSION_OPTIONS[0])
  const [city, setCity] = useState('')
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [password, setPassword] = useState('')
  const [phoneOtp, setPhoneOtp] = useState('')
  const [codesSent, setCodesSent] = useState(false)
  const [devPhoneCode, setDevPhoneCode] = useState('')
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState('')
  const [result, setResult] = useState<{
    token: string
    session: Session
    business: PublicBusiness
  } | null>(null)

  const open = status?.open === true
  const stepIndex = STEPS.indexOf(step === 'done' ? 'terms' : step)

  useEffect(() => {
    let cancelled = false
    void fetchSignupStatus()
      .then((s) => {
        if (!cancelled) {
          setStatus(s)
          setStatusLoaded(true)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus({
            open: false,
            signupOpen: false,
            messagingConfigured: false,
            mailConfigured: false,
            message: SIGNUP_SOON,
          })
          setStatusLoaded(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function copyCode(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied('phone')
      window.setTimeout(() => setCopied(''), 1600)
    } catch {
      setError(t('otpCopyFailed'))
    }
  }

  function goBack() {
    setError('')
    if (step === 'done') {
      if (result) onComplete(result.token, result.session, result.business)
      return
    }
    const idx = STEPS.indexOf(step)
    if (idx <= 0) {
      onBack()
      return
    }
    setStep(STEPS[idx - 1]!)
  }

  async function handleBusiness(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!open) {
      setError(status?.message || SIGNUP_SOON)
      return
    }
    setStep('owner')
  }

  async function sendCodes() {
    setError('')
    setBusy(true)
    try {
      const otp = await requestSignupOtp(mobile)
      setDevPhoneCode(otp.devCode || '')
      if (otp.devCode) setPhoneOtp(otp.devCode)
      setCodesSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('signupFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function handleOwner(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!open) {
      setError(status?.message || SIGNUP_SOON)
      return
    }
    if (password.length < 6) {
      setError(t('signupPasswordShort'))
      return
    }
    if (!codesSent) {
      await sendCodes()
      return
    }
    if (phoneOtp.trim().length < 4) {
      setError(t('otpInvalid'))
      return
    }
    setStep('terms')
  }

  async function handleTerms(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!consent) {
      setError(t('signupConsentRequired'))
      return
    }
    if (!open) {
      setError(status?.message || SIGNUP_SOON)
      return
    }
    setBusy(true)
    try {
      const created = await signupBusiness({
        businessName,
        category,
        city,
        name,
        mobile,
        password,
        consent: true,
        phoneOtp,
        skipSetup: true,
      })
      setResult(created)
      setStep('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('signupFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (!statusLoaded) {
    return (
      <main className="screen onboarding">
        <div className="onboarding__copy fade-in">
          <img src={assetUrl('gofio-logo.png')} alt="" className="onboarding__mark" />
          <h1>{t('signupTitle')}</h1>
          <p className="muted">Cargando…</p>
        </div>
      </main>
    )
  }

  if (step === 'done' && result) {
    const slug = result.business.slug?.trim() || ''
    const agendaUrl = slug ? businessAgendaUrl(slug) : ''
    const agendaPath = slug ? businessAgendaPath(slug) : ''
    return (
      <main className="screen onboarding registro">
        <div className="onboarding__copy fade-in">
          <img src={assetUrl('gofio-logo.png')} alt="" className="onboarding__mark" />
          <h1>Tu agenda está lista</h1>
        </div>
        {agendaUrl ? (
          <a
            className="registro-done-url"
            href={agendaPath}
            aria-label={`${t('signupAgendaUrl')}: ${agendaUrl}`}
          >
            {agendaUrl}
          </a>
        ) : null}
        <button
          type="button"
          className="btn btn--primary"
          onClick={() =>
            onComplete(result.token, result.session, result.business)
          }
        >
          {t('signupEnterBusiness')}
        </button>
      </main>
    )
  }

  if (!open) {
    return (
      <main className="screen onboarding registro">
        <button
          type="button"
          className="back-btn"
          onClick={onBack}
          aria-label={t('back')}
        >
          ←
        </button>
        <div className="onboarding__copy fade-in">
          <img src={assetUrl('gofio-logo.png')} alt="" className="onboarding__mark" />
          <h1>{t('signupTitle')}</h1>
        </div>
        <div className="panel slide-up">
          <p>{status?.message || SIGNUP_SOON}</p>
          <button type="button" className="btn btn--ghost" onClick={onBack}>
            Volver
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="screen onboarding registro">
      <button
        type="button"
        className="back-btn"
        onClick={goBack}
        aria-label={t('back')}
      >
        ←
      </button>
      <div className="onboarding__copy fade-in">
        <img src={assetUrl('gofio-logo.png')} alt="" className="onboarding__mark" />
        <h1>{t('signupTitle')}</h1>
      </div>

      <nav className="registro-steps" aria-label="Pasos del registro">
        {STEPS.map((s, i) => (
          <span
            key={s}
            className={
              i === stepIndex
                ? 'registro-steps__item is-active'
                : i < stepIndex
                  ? 'registro-steps__item is-done'
                  : 'registro-steps__item'
            }
          >
            <span className="registro-steps__num">{i + 1}</span>
            <span className="registro-steps__label">{stepLabel(s)}</span>
          </span>
        ))}
      </nav>

      {step === 'business' ? (
        <form className="panel slide-up" onSubmit={(e) => void handleBusiness(e)}>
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
          <div className="field">
            <span id="signup-profession-label">{t('signupProfession')}</span>
            <div
              className="registro-professions"
              role="radiogroup"
              aria-labelledby="signup-profession-label"
            >
              {PROFESSION_OPTIONS.map((item) => {
                const selected = category === item
                return (
                  <button
                    key={item}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={selected ? 'chip is-active' : 'chip'}
                    onClick={() => setCategory(item)}
                  >
                    {t(PROFESSION_LABEL_KEYS[item])}
                  </button>
                )
              })}
            </div>
          </div>
          <label className="field">
            <span>{t('signupCity')}</span>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required
              maxLength={120}
              autoComplete="address-level2"
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {t('signupContinue')}
          </button>
        </form>
      ) : null}

      {step === 'owner' ? (
        <form className="panel slide-up" onSubmit={(e) => void handleOwner(e)}>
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
              onChange={(e) => {
                setMobile(e.target.value)
                setCodesSent(false)
              }}
              required
              inputMode="tel"
              autoComplete="tel"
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

          {codesSent ? (
            <>
              <p className="muted">{t('signupVerifyHelp')}</p>
              {devPhoneCode ? (
                <div className="otp-dev-row">
                  <span className="muted">{t('signupPhoneOtp')}:</span>
                  <code className="otp-dev-code">{devPhoneCode}</code>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => void copyCode(devPhoneCode)}
                  >
                    {copied === 'phone' ? t('otpCopied') : t('copyOtp')}
                  </button>
                </div>
              ) : null}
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
              <button
                type="button"
                className="btn btn--ghost"
                disabled={busy}
                onClick={() => void sendCodes()}
              >
                Reenviar códigos
              </button>
            </>
          ) : null}

          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {codesSent ? t('signupContinue') : 'Enviar códigos'}
          </button>
        </form>
      ) : null}

      {step === 'terms' ? (
        <form className="panel slide-up" onSubmit={(e) => void handleTerms(e)}>
          <label className="field field--check">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              Acepto los{' '}
              <a href="/terminos.html" target="_blank" rel="noreferrer">
                términos
              </a>{' '}
              y la{' '}
              <a href="/privacidad.html" target="_blank" rel="noreferrer">
                política de privacidad
              </a>
              .
            </span>
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {t('signupCreate')}
          </button>
        </form>
      ) : null}
    </main>
  )
}
