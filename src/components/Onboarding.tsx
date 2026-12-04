import { useState } from 'react'
import type { FormEvent } from 'react'
import { formatPhone } from '../lib/storage'

type Props = {
  phone: string
  onComplete: (name: string) => void
  onBack: () => void
}

export function Onboarding({ phone, onComplete, onBack }: Props) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed.length < 2) {
      setError('Enter your full name.')
      return
    }
    onComplete(trimmed)
  }

  return (
    <main className="screen onboarding">
      <button type="button" className="back-btn" onClick={onBack} aria-label="Back">
        ←
      </button>
      <div className="onboarding__copy fade-in">
        <img src="/lama-logo.jpg" alt="" className="onboarding__mark" />
        <h1>Welcome to Lama</h1>
        <p>Book with {formatPhone(phone)}.</p>
      </div>
      <form className="panel slide-up" onSubmit={handleSubmit}>
        <label className="field">
          <span>Full name</span>
          <input
            type="text"
            autoComplete="name"
            autoFocus
            placeholder="Alex Rivera"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setError('')
            }}
          />
        </label>
        {error ? <p className="form-error">{error}</p> : null}
        <button type="submit" className="btn btn--primary">
          Save & continue
        </button>
      </form>
    </main>
  )
}
