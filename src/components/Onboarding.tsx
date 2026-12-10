import { useState } from 'react'
import type { FormEvent } from 'react'
import { assetUrl } from '../lib/assets'
import { useLocale } from '../lib/i18n'
import { formatPhone } from '../lib/storage'

type Props = {
  phone: string
  onComplete: (name: string) => Promise<void>
  onBack: () => void
}

export function Onboarding({ phone, onComplete, onBack }: Props) {
  const { t } = useLocale()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed.length < 2) {
      setError(t('enterName'))
      return
    }
    setBusy(true)
    try {
      await onComplete(trimmed)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('enterName'))
      setBusy(false)
    }
  }

  return (
    <main className="screen onboarding">
      <button type="button" className="back-btn" onClick={onBack} aria-label={t('back')}>
        ←
      </button>
      <div className="onboarding__copy fade-in">
        <img src={assetUrl('gofio-logo.png')} alt="" className="onboarding__mark" />
        <h1>{t('createAccountTitle')}</h1>
        <p>{t('bookWith', { phone: formatPhone(phone) })}</p>
      </div>
      <form className="panel slide-up" onSubmit={handleSubmit}>
        <label className="field">
          <span>{t('fullName')}</span>
          <input
            type="text"
            autoComplete="name"
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setError('')
            }}
          />
        </label>
        {error ? <p className="form-error">{error}</p> : null}
        <button type="submit" className="btn btn--primary" disabled={busy}>
          {t('createAccount')}
        </button>
      </form>
    </main>
  )
}
