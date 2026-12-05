import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createAppointmentType,
  deleteAppointmentType,
  getWhatsAppSettings,
  listMyAppointmentTypes,
  saveWhatsAppSettings,
  updateAppointmentType,
  updateBusinessProfile,
  type PublicBusiness,
} from '../lib/api'
import { useLocale } from '../lib/i18n'
import {
  DEFAULT_OPENING_HOURS,
  normalizeOpeningHours,
  type OpeningHours,
} from '../lib/openingHours'
import { CALLING_PREFIXES } from '../lib/phone'
import {
  DURATION_OPTIONS,
  DEFAULT_DURATION_MINUTES,
  formatDurationLabel,
} from '../lib/slots'
import {
  formatOwnerPhone,
  getCallingPrefix,
  setCallingPrefix,
} from '../lib/storage'
import type { AppointmentType, Session } from '../lib/types'
import { OpeningHoursEditor } from './OpeningHoursEditor'

/** Placeholder only — never a real token; keeps the password field non-empty when saved. */
const ACCESS_TOKEN_MASK = '************'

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
  const { locale, t } = useLocale()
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
  const [tokenIsMask, setTokenIsMask] = useState(false)
  const [hasAccessToken, setHasAccessToken] = useState(false)
  const [whatsappEditing, setWhatsappEditing] = useState(true)
  const [saved, setSaved] = useState(false)
  const [types, setTypes] = useState<AppointmentType[]>([])
  const [typeTitle, setTypeTitle] = useState('')
  const [typeDuration, setTypeDuration] = useState<number>(
    DEFAULT_DURATION_MINUTES,
  )
  const [typeError, setTypeError] = useState('')
  const [renamingTypeId, setRenamingTypeId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [renameError, setRenameError] = useState('')
  const [profileName, setProfileName] = useState(business.name || '')
  const [profileAddress, setProfileAddress] = useState(
    () => business.address || '',
  )
  const [profileError, setProfileError] = useState('')
  const [openingHours, setOpeningHours] = useState<OpeningHours>(() =>
    normalizeOpeningHours(business.openingHours || DEFAULT_OPENING_HOURS),
  )
  const [maxUpcoming, setMaxUpcoming] = useState(
    () => business.maxUpcomingAppointments || 1,
  )
  const [maxUpcomingError, setMaxUpcomingError] = useState('')

  function showSavedTokenMask() {
    setAccessToken(ACCESS_TOKEN_MASK)
    setTokenIsMask(true)
  }

  useEffect(() => {
    void getWhatsAppSettings()
      .then((cfg) => {
        setPhoneNumberId(cfg.phoneNumberId)
        setHasAccessToken(cfg.hasAccessToken)
        if (cfg.hasAccessToken) showSavedTokenMask()
        else {
          setAccessToken('')
          setTokenIsMask(false)
        }
        setWhatsappEditing(!(cfg.phoneNumberId && cfg.hasAccessToken))
      })
      .catch(() => {
        setWhatsappEditing(true)
      })
    void listMyAppointmentTypes()
      .then((result) => setTypes(result.types))
      .catch(() => setTypes([]))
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

  function onAccessTokenChange(value: string) {
    if (tokenIsMask) {
      setTokenIsMask(false)
      // Browser may replace the whole mask or append to it on first keystroke.
      const next = value.startsWith(ACCESS_TOKEN_MASK)
        ? value.slice(ACCESS_TOKEN_MASK.length)
        : value === ACCESS_TOKEN_MASK
          ? ''
          : value
      setAccessToken(next)
      return
    }
    setAccessToken(value)
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault()
    const name = profileName.trim()
    if (name.length < 1) {
      setProfileError(t('enterName'))
      return
    }
    try {
      const result = await updateBusinessProfile({
        name,
        address: profileAddress.trim(),
      })
      setProfileName(result.business.name)
      setProfileAddress(result.business.address || '')
      setProfileError('')
      onBusinessUpdated(result.token, result.session, result.business)
      flashSaved()
    } catch {
      setProfileError(t('enterName'))
    }
  }

  async function handleSaveOpeningHours(next: OpeningHours) {
    const result = await updateBusinessProfile({ openingHours: next })
    const saved = normalizeOpeningHours(
      result.business.openingHours || DEFAULT_OPENING_HOURS,
    )
    setOpeningHours(saved)
    onBusinessUpdated(result.token, result.session, result.business)
    flashSaved()
  }

  async function handleSaveMaxUpcoming(e: FormEvent) {
    e.preventDefault()
    const value = Math.trunc(Number(maxUpcoming))
    if (!Number.isFinite(value) || value < 1 || value > 20) {
      setMaxUpcomingError(t('maxUpcomingInvalid'))
      return
    }
    try {
      const result = await updateBusinessProfile({
        maxUpcomingAppointments: value,
      })
      setMaxUpcoming(result.business.maxUpcomingAppointments || value)
      setMaxUpcomingError('')
      onBusinessUpdated(result.token, result.session, result.business)
      flashSaved()
    } catch {
      setMaxUpcomingError(t('maxUpcomingInvalid'))
    }
  }

  async function handleAddType(e: FormEvent) {
    e.preventDefault()
    const title = typeTitle.trim()
    if (title.length < 1) {
      setTypeError(t('typeTitleRequired'))
      return
    }
    try {
      const result = await createAppointmentType({
        title,
        durationMinutes: typeDuration,
      })
      setTypes((prev) => [...prev, result.type])
      setTypeTitle('')
      setTypeDuration(DEFAULT_DURATION_MINUTES)
      setTypeError('')
      flashSaved()
    } catch {
      setTypeError(t('typeTitleRequired'))
    }
  }

  function startRenameType(item: AppointmentType) {
    setRenamingTypeId(item.id)
    setRenameDraft(item.title)
    setRenameError('')
  }

  function cancelRenameType() {
    setRenamingTypeId(null)
    setRenameDraft('')
    setRenameError('')
  }

  async function handleRenameType(e: FormEvent) {
    e.preventDefault()
    if (!renamingTypeId) return
    const title = renameDraft.trim()
    if (title.length < 1) {
      setRenameError(t('typeTitleRequired'))
      return
    }
    try {
      const result = await updateAppointmentType(renamingTypeId, { title })
      setTypes((prev) =>
        prev.map((item) => (item.id === result.type.id ? result.type : item)),
      )
      cancelRenameType()
      flashSaved()
    } catch {
      setRenameError(t('typeTitleRequired'))
    }
  }

  async function handleDeleteType(id: string) {
    if (renamingTypeId === id) cancelRenameType()
    await deleteAppointmentType(id)
    setTypes((prev) => prev.filter((item) => item.id !== id))
    flashSaved()
  }

  async function handleSaveWhatsApp(e: FormEvent) {
    e.preventDefault()
    if (whatsappLocked) return
    if (!phoneNumberId.trim()) return
    const typedToken = tokenIsMask ? '' : accessToken.trim()
    if (!typedToken && !hasAccessToken) return
    try {
      const next = await saveWhatsAppSettings({
        phoneNumberId,
        // Never send the asterisk mask — omit to keep the stored token.
        accessToken: typedToken || undefined,
      })
      setPhoneNumberId(next.phoneNumberId)
      setHasAccessToken(next.hasAccessToken)
      if (next.hasAccessToken) showSavedTokenMask()
      else {
        setAccessToken('')
        setTokenIsMask(false)
      }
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
          <h1 style={{ marginTop: 14 }}>{t('settings')}</h1>
        </div>
      </header>

      <section className="panel slide-up">
        <h2>{t('businessProfile')}</h2>
        <form
          className="type-admin-form"
          onSubmit={(e) => void handleSaveProfile(e)}
        >
          <label className="field">
            <span>{t('businessName')}</span>
            <input
              type="text"
              maxLength={120}
              autoComplete="organization"
              value={profileName}
              onChange={(e) => {
                setProfileName(e.target.value)
                setProfileError('')
              }}
            />
          </label>
          <label className="field">
            <span>{t('businessAddress')}</span>
            <input
              type="text"
              maxLength={200}
              autoComplete="street-address"
              value={profileAddress}
              onChange={(e) => setProfileAddress(e.target.value)}
            />
          </label>
          <p className="muted">{t('businessAddressHelp')}</p>
          {profileError ? <p className="form-error">{profileError}</p> : null}
          <button type="submit" className="btn btn--primary">
            {t('saveProfile')}
          </button>
        </form>
      </section>

      <section className="panel slide-up delay-1">
        <h2>{t('openingHours')}</h2>
        <p className="muted">{t('openingHoursHelp')}</p>
        <OpeningHoursEditor
          value={openingHours}
          onSave={handleSaveOpeningHours}
        />
      </section>

      <section className="panel slide-up delay-1">
        <h2>{t('maxUpcomingAppointments')}</h2>
        <p className="muted">{t('maxUpcomingAppointmentsHelp')}</p>
        <form
          className="type-admin-form"
          onSubmit={(e) => void handleSaveMaxUpcoming(e)}
        >
          <label className="field">
            <span>{t('maxUpcomingAppointments')}</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={20}
              step={1}
              value={maxUpcoming}
              onChange={(e) => {
                setMaxUpcoming(Number(e.target.value))
                setMaxUpcomingError('')
              }}
            />
          </label>
          {maxUpcomingError ? (
            <p className="form-error">{maxUpcomingError}</p>
          ) : null}
          <button type="submit" className="btn btn--primary">
            {t('saveMaxUpcoming')}
          </button>
        </form>
      </section>

      <section className="panel slide-up delay-1">
        <h2>{t('appointmentTypes')}</h2>
        <p className="muted">{t('appointmentTypesHelp')}</p>
        {types.length === 0 ? (
          <p className="muted empty-state">{t('noTypesYet')}</p>
        ) : (
          <ul className="type-admin-list">
            {types.map((item) => (
              <li
                key={item.id}
                className={
                  renamingTypeId === item.id ? 'is-renaming' : undefined
                }
              >
                {renamingTypeId === item.id ? (
                  <form
                    className="type-rename-form"
                    onSubmit={(e) => void handleRenameType(e)}
                  >
                    <label className="field">
                      <span>{t('typeTitle')}</span>
                      <input
                        type="text"
                        maxLength={80}
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => {
                          setRenameDraft(e.target.value)
                          setRenameError('')
                        }}
                      />
                    </label>
                    {renameError ? (
                      <p className="form-error">{renameError}</p>
                    ) : null}
                    <div className="type-admin-actions">
                      <button type="submit" className="btn btn--primary">
                        {t('saveRename')}
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={cancelRenameType}
                      >
                        {t('cancel')}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div>
                      <strong>{item.title}</strong>
                      <span>
                        {formatDurationLabel(item.durationMinutes, locale)}
                      </span>
                    </div>
                    <div className="type-admin-actions">
                      <button
                        type="button"
                        className="linkish"
                        onClick={() => startRenameType(item)}
                      >
                        {t('renameType')}
                      </button>
                      <button
                        type="button"
                        className="linkish linkish--danger"
                        onClick={() => void handleDeleteType(item.id)}
                      >
                        {t('deleteType')}
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        <form className="type-admin-form" onSubmit={(e) => void handleAddType(e)}>
          <label className="field">
            <span>{t('typeTitle')}</span>
            <input
              type="text"
              maxLength={80}
              value={typeTitle}
              onChange={(e) => {
                setTypeTitle(e.target.value)
                setTypeError('')
              }}
            />
          </label>
          <label className="field">
            <span>{t('typeDuration')}</span>
            <select
              value={typeDuration}
              onChange={(e) => setTypeDuration(Number(e.target.value))}
            >
              {DURATION_OPTIONS.map((mins) => (
                <option key={mins} value={mins}>
                  {formatDurationLabel(mins, locale)}
                </option>
              ))}
            </select>
          </label>
          {typeError ? <p className="form-error">{typeError}</p> : null}
          <button type="submit" className="btn btn--primary">
            {t('addType')}
          </button>
        </form>
      </section>

      <section className="panel slide-up delay-1">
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
              placeholder={hasAccessToken ? '***…' : undefined}
              onChange={(e) => onAccessTokenChange(e.target.value)}
              onFocus={(e) => {
                if (tokenIsMask && !whatsappLocked) e.currentTarget.select()
              }}
            />
          </label>
          <div className="whatsapp-cloud-actions">
            <button
              type="submit"
              className="btn btn--primary"
              disabled={
                whatsappLocked ||
                !phoneNumberId.trim() ||
                (!tokenIsMask && !accessToken.trim() && !hasAccessToken)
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
