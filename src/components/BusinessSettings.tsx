import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  getWhatsAppSettings,
  saveWhatsAppSettings,
  updateBusinessProfile,
  type PublicBusiness,
} from '../lib/api'
import { useLocale } from '../lib/i18n'
import { CALLING_PREFIXES } from '../lib/phone'
import {
  formatOwnerPhone,
  getCallingPrefix,
  setCallingPrefix,
} from '../lib/storage'
import type { Session } from '../lib/types'

type Props = {
  business: PublicBusiness
  onBack: () => void
  onBusinessUpdated: (
    token: string,
    session: Session,
    business: PublicBusiness,
  ) => void
}

export function BusinessSettings({
  business,
  onBack,
  onBusinessUpdated,
}: Props) {
  const { t } = useLocale()
  const [selected, setSelected] = useState(
    () => business.callingPrefix || getCallingPrefix(),
  )
  const [ownerPhone, setOwnerPhoneState] = useState(business.phone)
  const [editingPhone, setEditingPhone] = useState(false)
  const [phoneDraft, setPhoneDraft] = useState(() =>
    formatOwnerPhone(business.phone),
  )
  const [phoneError, setPhoneError] = useState('')
  const [phoneNumberId, setPhoneNumberId] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [hasAccessToken, setHasAccessToken] = useState(false)
  const [whatsappEditing, setWhatsappEditing] = useState(true)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    void getWhatsAppSettings()
      .then((cfg) => {
        setPhoneNumberId(cfg.phoneNumberId)
        setHasAccessToken(cfg.hasAccessToken)
        setAccessToken('')
        setWhatsappEditing(!(cfg.phoneNumberId && cfg.hasAccessToken))
      })
      .catch(() => {
        setWhatsappEditing(true)
      })
  }, [])

  const whatsappLocked =
    !whatsappEditing && Boolean(phoneNumberId && hasAccessToken)

  function flashSaved() {
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1600)
  }

  async function choose(code: string) {
    setCallingPrefix(code)
    setSelected(code)
    try {
      const result = await updateBusinessProfile({ callingPrefix: code })
      onBusinessUpdated(result.token, result.session, result.business)
      flashSaved()
    } catch {
      /* keep local prefix preference */
      flashSaved()
    }
  }

  function startEditPhone() {
    setPhoneDraft(formatOwnerPhone(ownerPhone))
    setPhoneError('')
    setEditingPhone(true)
  }

  async function handleSavePhone(e: FormEvent) {
    e.preventDefault()
    try {
      const result = await updateBusinessProfile({ phone: phoneDraft })
      setOwnerPhoneState(result.business.phone)
      setPhoneDraft(formatOwnerPhone(result.business.phone))
      setEditingPhone(false)
      setPhoneError('')
      onBusinessUpdated(result.token, result.session, result.business)
      flashSaved()
    } catch {
      setPhoneError(t('invalidPhone'))
    }
  }

  async function handleSaveWhatsApp(e: FormEvent) {
    e.preventDefault()
    if (whatsappLocked) return
    if (!phoneNumberId.trim()) return
    if (!accessToken.trim() && !hasAccessToken) return
    try {
      const next = await saveWhatsAppSettings({
        phoneNumberId,
        accessToken: accessToken.trim() || undefined,
      })
      setPhoneNumberId(next.phoneNumberId)
      setHasAccessToken(next.hasAccessToken)
      setAccessToken('')
      setWhatsappEditing(false)
      flashSaved()
    } catch {
      /* ignore */
    }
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
          <form className="owner-phone-edit" onSubmit={(e) => void handleSavePhone(e)}>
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
        <form
          className="whatsapp-cloud-form"
          onSubmit={(e) => void handleSaveWhatsApp(e)}
        >
          <label className="field">
            <span>{t('waPhoneNumberId')}</span>
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              disabled={whatsappLocked}
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
            />
          </label>
          <label className="field">
            <span>{t('waAccessToken')}</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              disabled={whatsappLocked}
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
            />
          </label>
          <div className="whatsapp-cloud-actions">
            <button
              type="submit"
              className="btn btn--primary"
              disabled={
                whatsappLocked ||
                !phoneNumberId.trim() ||
                (!accessToken.trim() && !hasAccessToken)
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
                onClick={() => void choose(item.code)}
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
