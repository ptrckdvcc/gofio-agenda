import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  checkSignupSlug,
  fetchSignupStatus,
  requestSignupEmailCode,
  requestSignupOtp,
  signupBusiness,
  type PublicBusiness,
  type SignupStatus,
} from '../lib/api'
import { assetUrl } from '../lib/assets'
import { useLocale } from '../lib/i18n'
import type { OpeningHours } from '../lib/openingHours'
import { reservaPath } from '../lib/routes'
import type { Session } from '../lib/types'
import { BookingLinkPanel } from './BookingLinkPanel'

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

const SIGNUP_SOON = 'Registro disponible muy pronto'

type Props = {
  onBack: () => void
  onComplete: (
    token: string,
    session: Session,
    business: PublicBusiness,
  ) => void
}

type Step =
  | 'business'
  | 'owner'
  | 'specialists'
  | 'setup'
  | 'terms'
  | 'done'

const STEPS: Step[] = ['business', 'owner', 'specialists', 'setup', 'terms']

function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

function stepLabel(step: Step): string {
  switch (step) {
    case 'business':
      return 'Negocio'
    case 'owner':
      return 'Titular'
    case 'specialists':
      return 'Equipo'
    case 'setup':
      return 'Agenda'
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
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [slugOk, setSlugOk] = useState<boolean | null>(null)
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phoneOtp, setPhoneOtp] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [codesSent, setCodesSent] = useState(false)
  const [devPhoneCode, setDevPhoneCode] = useState('')
  const [devEmailCode, setDevEmailCode] = useState('')
  const [specialists, setSpecialists] = useState<string[]>([''])
  const [skipSetup, setSkipSetup] = useState(false)
  const [serviceTitle, setServiceTitle] = useState('')
  const [serviceDuration, setServiceDuration] = useState(60)
  const [services, setServices] = useState<
    { title: string; durationMinutes: number }[]
  >([])
  const [openStart, setOpenStart] = useState('09:00')
  const [openEnd, setOpenEnd] = useState('18:00')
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

  useEffect(() => {
    if (slugTouched) return
    const next = slugify(businessName)
    setSlug(next)
  }, [businessName, slugTouched])

  useEffect(() => {
    if (!slug || slug.length < 2) {
      setSlugOk(null)
      return
    }
    let cancelled = false
    const handle = window.setTimeout(() => {
      void checkSignupSlug(slug)
        .then((r) => {
          if (!cancelled) setSlugOk(r.available)
        })
        .catch(() => {
          if (!cancelled) setSlugOk(null)
        })
    }, 280)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [slug])

  const openingHours: OpeningHours = useMemo(
    () => ({
      mode: 'week',
      week: {
        closed: false,
        windows: [
          { start: openStart, end: '13:00' },
          { start: '14:00', end: openEnd },
        ],
      },
      days: {},
    }),
    [openStart, openEnd],
  )

  async function copyCode(kind: 'phone' | 'email', value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(kind)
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
    if (slugOk === false) {
      setError('Ese enlace ya está en uso. Prueba otro nombre o slug.')
      return
    }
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
      const [otp, mail] = await Promise.all([
        requestSignupOtp(mobile),
        requestSignupEmailCode(email),
      ])
      setDevPhoneCode(otp.devCode || '')
      setDevEmailCode(mail.devCode || '')
      if (otp.devCode) setPhoneOtp(otp.devCode)
      if (mail.devCode) setEmailCode(mail.devCode)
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
    if (phoneOtp.trim().length < 4 || emailCode.trim().length < 4) {
      setError(t('otpInvalid'))
      return
    }
    setStep('specialists')
  }

  function handleSpecialists(e: FormEvent) {
    e.preventDefault()
    setError('')
    const cleaned = specialists.map((s) => s.trim()).filter(Boolean)
    if (cleaned.length === 0) {
      setError('Añade al menos un profesional (puedes ser tú).')
      return
    }
    setSpecialists(cleaned)
    setStep('setup')
  }

  function handleSetup(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!skipSetup && services.length === 0 && !serviceTitle.trim()) {
      setError('Añade un servicio o elige «Lo hago después».')
      return
    }
    if (!skipSetup && serviceTitle.trim()) {
      setServices((prev) => [
        ...prev,
        {
          title: serviceTitle.trim(),
          durationMinutes: serviceDuration,
        },
      ])
      setServiceTitle('')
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
      const finalServices =
        skipSetup
          ? undefined
          : [
              ...services,
              ...(serviceTitle.trim()
                ? [
                    {
                      title: serviceTitle.trim(),
                      durationMinutes: serviceDuration,
                    },
                  ]
                : []),
            ]
      const created = await signupBusiness({
        businessName,
        category,
        city,
        slug,
        name,
        mobile,
        email,
        password,
        consent: true,
        phoneOtp,
        emailCode,
        specialists: specialists
          .map((s) => s.trim())
          .filter(Boolean)
          .map((n) => ({ name: n })),
        services: finalServices,
        openingHours: skipSetup ? undefined : openingHours,
        skipSetup,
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
    return (
      <main className="screen onboarding registro">
        <div className="onboarding__copy fade-in">
          <img src={assetUrl('gofio-logo.png')} alt="" className="onboarding__mark" />
          <h1>Tu agenda está lista</h1>
          <p>Prueba 30 días gratis · Sin tarjeta · Sin permanencia</p>
        </div>
        <div className="panel slide-up registro-done">
          <p>
            Enlace de reserva:{' '}
            <code>{reservaPath(result.business.slug || slug)}</code>
          </p>
          <BookingLinkPanel business={result.business} />
          <button
            type="button"
            className="btn btn--primary"
            onClick={() =>
              onComplete(result.token, result.session, result.business)
            }
          >
            Ir al panel
          </button>
        </div>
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
        <p>{t('signupSubtitle')}</p>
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
          <label className="field">
            <span>Profesión</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {PROFESSION_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Ciudad</span>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required
              maxLength={120}
              autoComplete="address-level2"
            />
          </label>
          <label className="field">
            <span>Enlace de reserva</span>
            <div className="registro-slug">
              <span className="muted">/reserva/</span>
              <input
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true)
                  setSlug(slugify(e.target.value))
                }}
                required
                minLength={2}
                maxLength={48}
                autoComplete="off"
                aria-invalid={slugOk === false}
              />
            </div>
            {slugOk === false ? (
              <span className="form-error">Ese enlace ya está en uso.</span>
            ) : null}
            {slugOk === true ? (
              <span className="muted">Enlace disponible.</span>
            ) : null}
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
            <span>{t('signupEmail')}</span>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setCodesSent(false)
              }}
              required
              autoComplete="email"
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
                    onClick={() => void copyCode('phone', devPhoneCode)}
                  >
                    {copied === 'phone' ? t('otpCopied') : t('copyOtp')}
                  </button>
                </div>
              ) : null}
              {devEmailCode ? (
                <div className="otp-dev-row">
                  <span className="muted">{t('signupEmailCode')}:</span>
                  <code className="otp-dev-code">{devEmailCode}</code>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => void copyCode('email', devEmailCode)}
                  >
                    {copied === 'email' ? t('otpCopied') : t('copyOtp')}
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

      {step === 'specialists' ? (
        <form
          className="panel slide-up"
          onSubmit={(e) => void handleSpecialists(e)}
        >
          <p className="muted">Hasta 5 profesionales. Puedes editarlos después.</p>
          {specialists.map((value, index) => (
            <label className="field" key={`sp-${index}`}>
              <span>Profesional {index + 1}</span>
              <input
                value={value}
                onChange={(e) => {
                  const next = [...specialists]
                  next[index] = e.target.value
                  setSpecialists(next)
                }}
                maxLength={80}
                autoComplete="off"
              />
            </label>
          ))}
          {specialists.length < 5 ? (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setSpecialists((s) => [...s, ''])}
            >
              Añadir profesional
            </button>
          ) : null}
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary">
            {t('signupContinue')}
          </button>
        </form>
      ) : null}

      {step === 'setup' ? (
        <form className="panel slide-up" onSubmit={(e) => void handleSetup(e)}>
          <label className="field field--check">
            <input
              type="checkbox"
              checked={skipSetup}
              onChange={(e) => setSkipSetup(e.target.checked)}
            />
            <span>Lo hago después</span>
          </label>
          {!skipSetup ? (
            <>
              <p className="muted">Horario semanal de ejemplo</p>
              <div className="registro-hours">
                <label className="field">
                  <span>Apertura</span>
                  <input
                    type="time"
                    value={openStart}
                    onChange={(e) => setOpenStart(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Cierre</span>
                  <input
                    type="time"
                    value={openEnd}
                    onChange={(e) => setOpenEnd(e.target.value)}
                  />
                </label>
              </div>
              <p className="muted">Primeros servicios</p>
              {services.map((s) => (
                <p key={s.title + s.durationMinutes} className="muted">
                  {s.title} · {s.durationMinutes} min
                </p>
              ))}
              <label className="field">
                <span>Servicio</span>
                <input
                  value={serviceTitle}
                  onChange={(e) => setServiceTitle(e.target.value)}
                  maxLength={80}
                  autoComplete="off"
                />
              </label>
              <label className="field">
                <span>Duración (min)</span>
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={serviceDuration}
                  onChange={(e) =>
                    setServiceDuration(Number(e.target.value) || 60)
                  }
                />
              </label>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  if (!serviceTitle.trim()) return
                  setServices((prev) => [
                    ...prev,
                    {
                      title: serviceTitle.trim(),
                      durationMinutes: serviceDuration,
                    },
                  ])
                  setServiceTitle('')
                }}
              >
                Añadir servicio
              </button>
            </>
          ) : null}
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--primary">
            {t('signupContinue')}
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
