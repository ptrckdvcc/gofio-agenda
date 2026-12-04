import { useState } from 'react'
import type { FormEvent } from 'react'
import { useLocale } from '../lib/i18n'
import { CALLING_PREFIXES } from '../lib/phone'
import {
  formatOwnerPhone,
  getCallingPrefix,
  getOwnerPhone,
  getWhatsAppCloudSettings,
  setCallingPrefix,
  setOwnerPhone,
  setWhatsAppCloudSettings,
} from '../lib/storage'
import type { WhatsAppCloudSettings } from '../lib/types'

type Props = {
  onBack: () => void
}

export function BusinessSettings({ onBack }: Props) {
  const { t } = useLocale()
  const [selected, setSelected] = useState(() => getCallingPrefix())
  const [ownerPhone, setOwnerPhoneState] = useState(() => getOwnerPhone())
  const [editingPhone, setEditingPhone] = useState(false)
  const [phoneDraft, setPhoneDraft] = useState(() => formatOwnerPhone())
  const [phoneError, setPhoneError] = useState('')
  const [whatsapp, setWhatsapp] = useState<WhatsAppCloudSettings>(() =>
    getWhatsAppCloudSettings(),
  )
  const [whatsappEditing, setWhatsappEditing] = useState(() => {
    const cfg = getWhatsAppCloudSettings()
    return !(cfg.phoneNumberId && cfg.accessToken)
  })
  const [saved, setSaved] = useState(false)

  const whatsappLocked =
    !whatsappEditing && Boolean(whatsapp.phoneNumberId && whatsapp.accessToken)

  function flashSaved() {
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1600)
  }

  function choose(code: string) {
    setCallingPrefix(code)
    setSelected(code)
    flashSaved()
  }

  function startEditPhone() {
    setPhoneDraft(formatOwnerPhone(ownerPhone))
    setPhoneError('')
    setEditingPhone(true)
  }

  function handleSavePhone(e: FormEvent) {
    e.preventDefault()
    if (!setOwnerPhone(phoneDraft)) {
      setPhoneError(t('invalidPhone'))
      return
    }
    const next = getOwnerPhone()
    setOwnerPhoneState(next)
    setPhoneDraft(formatOwnerPhone(next))
    setEditingPhone(false)
    setPhoneError('')
    flashSaved()
  }

  function handleSaveWhatsApp(e: FormEvent) {
    e.preventDefault()
    if (whatsappLocked) return
    if (!whatsapp.phoneNumberId.trim() || !whatsapp.accessToken.trim()) return
    const next = setWhatsAppCloudSettings(whatsapp)
    setWhatsapp(next)
    setWhatsappEditing(false)
    flashSaved()
  }

  return (
    <main className="screen business">
      <header className="calendar__top fade-in">
        <div>
          <button type="button" className="back-btn" onClick={onBack} aria-label={t('back')}>
            ←
          </button>
          <p className="eyebrow" style={{ marginTop: 14 }}>
            {t('settings')}
          </p>
          <h1>{t('settings')}</h1>
        </div>
      </header>

      <section className="panel slide-up">
        <h2>{t('ownerPhone')}</h2>
        <p className="muted">{t('ownerPhoneHelp')}</p>
        {editingPhone ? (
          <form className="owner-phone-edit" onSubmit={handleSavePhone}>
            <label className="field">
              <span>{t('phone')}</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                autoFocus
                value={phoneDraft}
                onChange={(e) => {
                  setPhoneDraft(e.target.value)
                  setPhoneError('')
                }}
              />
            </label>
            {phoneError ? <p className="form-error">{phoneError}</p> : null}
            <div className="owner-phone-edit__actions">
              <button type="submit" className="btn btn--primary">
                {t('saveName')}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  setEditingPhone(false)
                  setPhoneError('')
                }}
              >
                {t('cancel')}
              </button>
            </div>
          </form>
        ) : (
          <div className="owner-phone-row">
            <p className="owner-phone-row__value">{formatOwnerPhone(ownerPhone)}</p>
            <button type="button" className="linkish" onClick={startEditPhone}>
              {t('editName')}
            </button>
          </div>
        )}
      </section>

      <section className="panel slide-up delay-1">
        <h2>{t('whatsappCloud')}</h2>
        <form className="whatsapp-cloud-form" onSubmit={handleSaveWhatsApp}>
          <label className="field">
            <span>{t('waPhoneNumberId')}</span>
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              disabled={whatsappLocked}
              value={whatsapp.phoneNumberId}
              onChange={(e) =>
                setWhatsapp((prev) => ({
                  ...prev,
                  phoneNumberId: e.target.value,
                }))
              }
            />
          </label>
          <label className="field">
            <span>{t('waAccessToken')}</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              disabled={whatsappLocked}
              value={whatsapp.accessToken}
              onChange={(e) =>
                setWhatsapp((prev) => ({
                  ...prev,
                  accessToken: e.target.value,
                }))
              }
            />
          </label>
          <div className="whatsapp-cloud-actions">
            <button
              type="submit"
              className="btn btn--primary"
              disabled={
                whatsappLocked ||
                !whatsapp.phoneNumberId.trim() ||
                !whatsapp.accessToken.trim()
              }
            >
              {t('saveWhatsApp')}
            </button>
            {whatsappLocked ? (
              <button
                type="button"
                className="linkish"
                onClick={() => setWhatsappEditing(true)}
              >
                {t('editName')}
              </button>
            ) : null}
          </div>
        </form>
      </section>

      <section className="panel slide-up delay-1">
        <h2>{t('callingPrefix')}</h2>
        <p className="muted">{t('callingPrefixHelp')}</p>
        <div className="prefix-list" role="listbox" aria-label={t('callingPrefix')}>
          {CALLING_PREFIXES.map((item) => {
            const active = selected === item.code
            return (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={active}
                className={`prefix-option ${active ? 'is-active' : ''}`}
                onClick={() => choose(item.code)}
              >
                <span className="prefix-option__code">+{item.code}</span>
                <span className="prefix-option__name">{t(item.nameKey)}</span>
                {active ? <span className="prefix-option__check">✓</span> : null}
              </button>
            )
          })}
        </div>
      </section>

      {saved ? <div className="toast">{t('settingsSaved')}</div> : null}
    </main>
  )
}
