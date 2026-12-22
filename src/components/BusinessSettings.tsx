import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createAppointmentType,
  deleteAppointmentType,
  exportBusinessData,
  getBillingStatus,
  getWhatsAppSettings,
  listMyAppointmentTypes,
  listMySpecialists,
  openBillingPortal,
  saveWhatsAppSettings,
  startBillingCheckout,
  updateAppointmentType,
  updateBusinessProfile,
  type BillingStatus,
  type PublicBusiness,
} from '../lib/api'
import { BookingLinkPanel } from './BookingLinkPanel'
import { useLocale, type MessageKey } from '../lib/i18n'
import { CALLING_PREFIXES } from '../lib/phone'
import {
  parsePriceInput,
  priceCentsToInput,
  formatPriceCents,
} from '../lib/price'
import {
  DURATION_OPTIONS,
  DEFAULT_DURATION_MINUTES,
  DEFAULT_SLOT_START_INTERVAL_MINUTES,
  SLOT_START_INTERVAL_OPTIONS,
  formatDurationLabel,
  normalizeSlotStartInterval,
  type SlotStartIntervalMinutes,
} from '../lib/slots'
import {
  formatOwnerPhone,
  getCallingPrefix,
  setCallingPrefix,
} from '../lib/storage'
import type { AppointmentType, Session, Specialist } from '../lib/types'
import { ClosedDaysEditor } from './ClosedDaysEditor'
import { SpecialistAvatar } from './SpecialistAvatar'
import { SpecialistsAvailabilityPanel } from './SpecialistsAvailabilityPanel'
import { SpecialistsManager } from './SpecialistsManager'
import { Toast } from './Toast'

/** Placeholder only — never a real token; keeps the password field non-empty when saved. */
const ACCESS_TOKEN_MASK = '************'

type SettingsPanel =
  | 'hub'
  | 'business'
  | 'hoursSpecialists'
  | 'bookings'
  | 'cancellations'
  | 'billing'

const SETTINGS_HUB_ITEMS: {
  id: Exclude<SettingsPanel, 'hub'>
  title: MessageKey
  help: MessageKey
}[] = [
  {
    id: 'business',
    title: 'settingsSectionBusiness',
    help: 'settingsSectionBusinessHelp',
  },
  {
    id: 'hoursSpecialists',
    title: 'settingsSectionHoursSpecialists',
    help: 'settingsSectionHoursSpecialistsHelp',
  },
  {
    id: 'bookings',
    title: 'settingsSectionBookings',
    help: 'settingsSectionBookingsHelp',
  },
  {
    id: 'cancellations',
    title: 'settingsSectionCancellations',
    help: 'settingsSectionCancellationsHelp',
  },
  {
    id: 'billing',
    title: 'settingsSectionBilling',
    help: 'settingsSectionBillingHelp',
  },
]

type Props = {
  business: PublicBusiness
  /** Fase 2 sandbox — hide phone / WhatsApp credential edits. */
  demo?: boolean
  onBack: () => void
  onBusinessUpdated: (
    token: string,
    session: Session,
    business: PublicBusiness,
  ) => void
}

export function BusinessSettings({
  business,
  demo = false,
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
  const [specialists, setSpecialists] = useState<Specialist[]>([])
  const [typeTitle, setTypeTitle] = useState('')
  const [typeDuration, setTypeDuration] = useState<number>(
    DEFAULT_DURATION_MINUTES,
  )
  const [typePrice, setTypePrice] = useState('')
  const [typeSpecialistIds, setTypeSpecialistIds] = useState<string[]>([])
  const [typeError, setTypeError] = useState('')
  const [renamingTypeId, setRenamingTypeId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [renamePriceDraft, setRenamePriceDraft] = useState('')
  const [renameSpecialistIds, setRenameSpecialistIds] = useState<string[]>([])
  const [renameError, setRenameError] = useState('')
  const [profileName, setProfileName] = useState(business.name || '')
  const [profileAddress, setProfileAddress] = useState(
    () => business.address || '',
  )
  const [profileError, setProfileError] = useState('')
  const [maxUpcoming, setMaxUpcoming] = useState(
    () => business.maxUpcomingAppointments || 1,
  )
  const [maxUpcomingError, setMaxUpcomingError] = useState('')
  const [defaultPrice, setDefaultPrice] = useState(() =>
    priceCentsToInput(business.defaultPriceCents),
  )
  const [defaultPriceError, setDefaultPriceError] = useState('')
  const [slotStartInterval, setSlotStartInterval] =
    useState<SlotStartIntervalMinutes>(() =>
      normalizeSlotStartInterval(
        business.slotStartIntervalMinutes ??
          DEFAULT_SLOT_START_INTERVAL_MINUTES,
      ),
    )
  const [allowCancelWithin24h, setAllowCancelWithin24h] = useState(
    () => business.allowCancelWithin24h === true,
  )
  const [showWaitingList, setShowWaitingList] = useState(
    () => !demo && business.showWaitingList === true,
  )
  const [closedDaysRevision, setClosedDaysRevision] = useState(0)
  const [panel, setPanel] = useState<SettingsPanel>('hub')
  const readOnly =
    business.status === 'paused' || business.status === 'canceled'
  const [exportBusy, setExportBusy] = useState(false)
  const [billing, setBilling] = useState<BillingStatus | null>(null)
  const [billingBusy, setBillingBusy] = useState(false)
  const [billingError, setBillingError] = useState('')

  useEffect(() => {
    if (panel !== 'billing') return
    let cancelled = false
    void getBillingStatus()
      .then((data) => {
        if (!cancelled) setBilling(data)
      })
      .catch(() => {
        if (!cancelled) setBillingError(t('apiUnavailable'))
      })
    return () => {
      cancelled = true
    }
  }, [panel, t])

  function billingStatusLabel(status: string): string {
    switch (status) {
      case 'trial':
        return t('billingStatusTrial')
      case 'active':
        return t('billingStatusActive')
      case 'past_due':
        return t('billingStatusPastDue')
      case 'paused':
        return t('billingStatusPaused')
      case 'canceled':
        return t('billingStatusCanceled')
      default:
        return status
    }
  }

  async function handleCheckout() {
    setBillingError('')
    setBillingBusy(true)
    try {
      const { url } = await startBillingCheckout()
      window.location.assign(url)
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: string }).code)
          : ''
      if (code === 'PAYMENTS_CLOSED') setBillingError(t('billingPaymentsSoon'))
      else if (code === 'BILLING_DEMO') setBillingError(t('billingDemoBlocked'))
      else if (code === 'BILLING_CHECKOUT_WINDOW')
        setBillingError(t('billingCheckoutWindow'))
      else setBillingError(t('billingCheckoutFailed'))
      setBillingBusy(false)
    }
  }

  async function handlePortal() {
    setBillingError('')
    setBillingBusy(true)
    try {
      const { url } = await openBillingPortal()
      window.location.assign(url)
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: string }).code)
          : ''
      if (code === 'PAYMENTS_CLOSED') setBillingError(t('billingPaymentsSoon'))
      else setBillingError(t('billingPortalFailed'))
      setBillingBusy(false)
    }
  }

  async function handleExport() {
    setExportBusy(true)
    try {
      const data = await exportBusinessData()
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `agenda-export-${business.slug || business.id}.json`
      a.click()
      URL.revokeObjectURL(url)
      flashSaved()
    } catch {
      setProfileError(t('apiUnavailable'))
    } finally {
      setExportBusy(false)
    }
  }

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
    void listMySpecialists()
      .then((result) => setSpecialists(result.specialists))
      .catch(() => setSpecialists([]))
  }, [])

  useEffect(() => {
    setSlotStartInterval(
      normalizeSlotStartInterval(
        business.slotStartIntervalMinutes ??
          DEFAULT_SLOT_START_INTERVAL_MINUTES,
      ),
    )
  }, [business.slotStartIntervalMinutes])

  useEffect(() => {
    setAllowCancelWithin24h(business.allowCancelWithin24h === true)
  }, [business.allowCancelWithin24h])

  useEffect(() => {
    setShowWaitingList(!demo && business.showWaitingList === true)
  }, [business.showWaitingList, demo])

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

  async function handleSaveDefaultPrice(e: FormEvent) {
    e.preventDefault()
    const parsed = parsePriceInput(defaultPrice)
    if (!parsed.ok) {
      setDefaultPriceError(t('typePriceInvalid'))
      return
    }
    try {
      const result = await updateBusinessProfile({
        defaultPriceCents: parsed.cents,
      })
      setDefaultPrice(priceCentsToInput(result.business.defaultPriceCents))
      setDefaultPriceError('')
      onBusinessUpdated(result.token, result.session, result.business)
      flashSaved()
    } catch {
      setDefaultPriceError(t('typePriceInvalid'))
    }
  }

  async function chooseSlotStartInterval(step: SlotStartIntervalMinutes) {
    setSlotStartInterval(step)
    try {
      const result = await updateBusinessProfile({
        slotStartIntervalMinutes: step,
      })
      setSlotStartInterval(
        normalizeSlotStartInterval(result.business.slotStartIntervalMinutes),
      )
      onBusinessUpdated(result.token, result.session, result.business)
      flashSaved()
    } catch {
      setSlotStartInterval(
        normalizeSlotStartInterval(business.slotStartIntervalMinutes),
      )
    }
  }

  async function chooseAllowCancelWithin24h(next: boolean) {
    setAllowCancelWithin24h(next)
    try {
      const result = await updateBusinessProfile({
        allowCancelWithin24h: next,
      })
      setAllowCancelWithin24h(result.business.allowCancelWithin24h === true)
      onBusinessUpdated(result.token, result.session, result.business)
      flashSaved()
    } catch {
      setAllowCancelWithin24h(business.allowCancelWithin24h === true)
    }
  }

  async function chooseShowWaitingList(next: boolean) {
    if (demo) {
      setShowWaitingList(false)
      return
    }
    setShowWaitingList(next)
    try {
      const result = await updateBusinessProfile({
        showWaitingList: next,
      })
      setShowWaitingList(result.business.showWaitingList === true)
      onBusinessUpdated(result.token, result.session, result.business)
      flashSaved()
    } catch {
      setShowWaitingList(business.showWaitingList === true)
    }
  }

  function slotStartIntervalLabel(step: SlotStartIntervalMinutes) {
    if (step === 15) return t('slotStartInterval15')
    if (step === 30) return t('slotStartInterval30')
    return t('slotStartInterval60')
  }

  async function handleAddType(e: FormEvent) {
    e.preventDefault()
    const title = typeTitle.trim()
    if (title.length < 1) {
      setTypeError(t('typeTitleRequired'))
      return
    }
    const parsed = parsePriceInput(typePrice)
    if (!parsed.ok) {
      setTypeError(t('typePriceInvalid'))
      return
    }
    try {
      const result = await createAppointmentType({
        title,
        durationMinutes: typeDuration,
        priceCents: parsed.cents,
        specialistIds: typeSpecialistIds,
      })
      setTypes((prev) => [...prev, result.type])
      setTypeTitle('')
      setTypeDuration(DEFAULT_DURATION_MINUTES)
      setTypePrice('')
      setTypeSpecialistIds([])
      setTypeError('')
      flashSaved()
    } catch {
      setTypeError(t('typeTitleRequired'))
    }
  }

  function startRenameType(item: AppointmentType) {
    setRenamingTypeId(item.id)
    setRenameDraft(item.title)
    setRenamePriceDraft(priceCentsToInput(item.priceCents))
    setRenameSpecialistIds([...(item.specialistIds || [])])
    setRenameError('')
  }

  function cancelRenameType() {
    setRenamingTypeId(null)
    setRenameDraft('')
    setRenamePriceDraft('')
    setRenameSpecialistIds([])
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
    const parsed = parsePriceInput(renamePriceDraft)
    if (!parsed.ok) {
      setRenameError(t('typePriceInvalid'))
      return
    }
    try {
      const result = await updateAppointmentType(renamingTypeId, {
        title,
        priceCents: parsed.cents,
        specialistIds: renameSpecialistIds,
      })
      setTypes((prev) =>
        prev.map((item) => (item.id === result.type.id ? result.type : item)),
      )
      cancelRenameType()
      flashSaved()
    } catch {
      setRenameError(t('typeTitleRequired'))
    }
  }

  function toggleId(ids: string[], id: string) {
    return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]
  }

  function typeSpecialistsLabel(item: AppointmentType) {
    const ids = item.specialistIds || []
    if (ids.length === 0 || specialists.length === 0) {
      return t('typeSpecialistsAll')
    }
    const names = specialists
      .filter((row) => ids.includes(row.id))
      .map((row) => row.name)
    if (names.length === 0) return t('typeSpecialistsAll')
    return names.join(', ')
  }

  function typeMetaLabel(item: AppointmentType) {
    const duration = formatDurationLabel(item.durationMinutes, locale)
    const price =
      item.priceCents == null
        ? duration
        : `${duration} · ${formatPriceCents(item.priceCents, locale)}`
    if (specialists.length === 0) return price
    return `${price} · ${typeSpecialistsLabel(item)}`
  }

  function renderTypeSpecialistPicker(
    selectedIds: string[],
    onChange: (next: string[]) => void,
  ) {
    if (specialists.length === 0) return null
    return (
      <div className="type-specialist-picker field">
        <span>{t('typeSpecialists')}</span>
        <p className="muted">{t('typeSpecialistsHelp')}</p>
        <div
          className="service-row"
          role="group"
          aria-label={t('typeSpecialists')}
        >
          {specialists.map((item, index) => {
            const active = selectedIds.includes(item.id)
            return (
              <button
                key={item.id}
                type="button"
                className={`chip chip--person ${active ? 'is-active' : ''}`}
                aria-pressed={active}
                onClick={() => onChange(toggleId(selectedIds, item.id))}
              >
                <SpecialistAvatar
                  name={item.name}
                  photoUrl={item.photoUrl}
                  colorIndex={index}
                  size="sm"
                />
                <span className="chip__title">{item.name}</span>
              </button>
            )
          })}
        </div>
      </div>
    )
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

  const activeHubItem =
    panel === 'hub'
      ? null
      : SETTINGS_HUB_ITEMS.find((item) => item.id === panel) ?? null

  function handleHeaderBack() {
    if (panel === 'hub') onBack()
    else setPanel('hub')
  }

  return (
    <main className="screen business">
      <header className="calendar__top fade-in">
        <div>
          <button
            type="button"
            className="back-btn"
            onClick={handleHeaderBack}
            aria-label={t('back')}
          >
            ←
          </button>
          <h1 style={{ marginTop: 14 }}>
            {activeHubItem ? t(activeHubItem.title) : t('settings')}
          </h1>
          {activeHubItem ? (
            <p className="muted settings-panel__help">{t(activeHubItem.help)}</p>
          ) : null}
        </div>
      </header>

      {readOnly ? (
        <section className="trial-paused-banner slide-up" role="status">
          <div>
            <p className="trial-paused-banner__title">
              {business.status === 'canceled'
                ? t('billingCanceledTitle')
                : t('trialPausedTitle')}
            </p>
            <p className="trial-paused-banner__body">
              {business.status === 'canceled'
                ? t('billingCanceledBody')
                : t('trialPausedBody')}
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            disabled={exportBusy}
            onClick={() => void handleExport()}
          >
            {t('exportData')}
          </button>
        </section>
      ) : null}

      {business.status === 'past_due' ? (
        <section className="trial-paused-banner slide-up" role="status">
          <div>
            <p className="trial-paused-banner__title">
              {t('billingPastDueTitle')}
            </p>
            <p className="trial-paused-banner__body">
              {t('billingPastDueBody')}
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setPanel('billing')}
          >
            {t('billingManage')}
          </button>
        </section>
      ) : null}

      {panel === 'hub' ? (
        <nav className="settings-hub slide-up" aria-label={t('settings')}>
          {SETTINGS_HUB_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="settings-hub__item"
              onClick={() => setPanel(item.id)}
            >
              <span className="settings-hub__item-copy">
                <span className="settings-hub__item-title">{t(item.title)}</span>
                <span className="settings-hub__item-help">{t(item.help)}</span>
              </span>
              <span className="settings-hub__item-chevron" aria-hidden="true">
                ›
              </span>
            </button>
          ))}
        </nav>
      ) : null}

      {panel === 'business' ? (
        <div className="settings-section slide-up">
          <BookingLinkPanel business={business} />

          <section className="panel">
            <h3>{t('exportData')}</h3>
            <p className="muted">{t('exportDataHelp')}</p>
            <button
              type="button"
              className="btn btn--ghost"
              disabled={exportBusy}
              onClick={() => void handleExport()}
            >
              {t('exportData')}
            </button>
          </section>

          <section className="panel">
            <h3>{t('businessProfile')}</h3>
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

          <section className="panel">
            <h3>{t('ownerPhone')}</h3>
            <p className="muted">{t('ownerPhoneHelp')}</p>
            {demo ? (
              <div className="owner-phone-row">
                <p className="owner-phone-row__value">
                  {formatOwnerPhone(ownerPhone)}
                </p>
                <p className="muted">{t('demoActionBlocked')}</p>
              </div>
            ) : editingPhone ? (
              <form
                className="owner-phone-edit"
                onSubmit={(e) => void handleSavePhone(e)}
              >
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
                <p className="owner-phone-row__value">
                  {formatOwnerPhone(ownerPhone)}
                </p>
                <button
                  type="button"
                  className="linkish"
                  onClick={startEditPhone}
                >
                  {t('editName')}
                </button>
              </div>
            )}
          </section>

          <section className="panel">
            <h3>{t('whatsappCloud')}</h3>
            {demo ? (
              <p className="muted">{t('demoWhatsAppBlocked')}</p>
            ) : (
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
            )}
          </section>

          <section className="panel">
            <h3>{t('callingPrefix')}</h3>
            <p className="muted">{t('callingPrefixHelp')}</p>
            <div
              className="prefix-list"
              role="listbox"
              aria-label={t('callingPrefix')}
            >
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
                    {active ? (
                      <span className="prefix-option__check">✓</span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </section>
        </div>
      ) : null}

      {panel === 'hoursSpecialists' ? (
        <div className="settings-section slide-up">
          <ClosedDaysEditor
            onSaved={() => {
              flashSaved()
              setClosedDaysRevision((n) => n + 1)
            }}
          />

          <section className="panel">
            <h3>{t('slotStartInterval')}</h3>
            <p className="muted">{t('slotStartIntervalHelp')}</p>
            <div
              className="availability-step"
              role="listbox"
              aria-label={t('slotStartInterval')}
            >
              {SLOT_START_INTERVAL_OPTIONS.map((step) => {
                const active = slotStartInterval === step
                return (
                  <button
                    key={step}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`chip ${active ? 'is-active' : ''}`}
                    onClick={() => void chooseSlotStartInterval(step)}
                  >
                    <span className="chip__title">
                      {slotStartIntervalLabel(step)}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <SpecialistsManager
            business={business}
            onBusinessTouch={flashSaved}
            readOnly={readOnly}
          />

          <SpecialistsAvailabilityPanel
            business={business}
            onBusinessTouch={flashSaved}
            closedDaysRevision={closedDaysRevision}
          />
        </div>
      ) : null}

      {panel === 'bookings' ? (
        <div className="settings-section slide-up">
          <section className="panel">
            <h3>{t('maxUpcomingAppointments')}</h3>
            <p className="muted">{t('maxUpcomingAppointmentsHelp')}</p>
            <form
              className="type-admin-form"
              onSubmit={(e) => void handleSaveMaxUpcoming(e)}
            >
              <label className="field">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={20}
                  step={1}
                  aria-label={t('maxUpcomingAppointments')}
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

          <section className="panel">
            <h3>{t('appointmentTypes')}</h3>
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
                        <label className="field">
                          <span>{t('typePrice')}</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            value={renamePriceDraft}
                            onChange={(e) => {
                              setRenamePriceDraft(e.target.value)
                              setRenameError('')
                            }}
                          />
                        </label>
                        {renderTypeSpecialistPicker(
                          renameSpecialistIds,
                          setRenameSpecialistIds,
                        )}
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
                          <span>{typeMetaLabel(item)}</span>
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
            <form
              className="type-admin-form"
              onSubmit={(e) => void handleAddType(e)}
            >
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
              <label className="field">
                <span>{t('typePrice')}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={typePrice}
                  onChange={(e) => {
                    setTypePrice(e.target.value)
                    setTypeError('')
                  }}
                />
              </label>
              {renderTypeSpecialistPicker(
                typeSpecialistIds,
                setTypeSpecialistIds,
              )}
              {typeError ? <p className="form-error">{typeError}</p> : null}
              <button type="submit" className="btn btn--primary">
                {t('addType')}
              </button>
            </form>
          </section>

          <section className="panel">
            <h3>{t('defaultPrice')}</h3>
            <p className="muted">{t('defaultPriceHelp')}</p>
            <form
              className="type-admin-form"
              onSubmit={(e) => void handleSaveDefaultPrice(e)}
            >
              <label className="field">
                <span>{t('typePrice')}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={defaultPrice}
                  onChange={(e) => {
                    setDefaultPrice(e.target.value)
                    setDefaultPriceError('')
                  }}
                />
              </label>
              {defaultPriceError ? (
                <p className="form-error">{defaultPriceError}</p>
              ) : null}
              <button type="submit" className="btn btn--primary">
                {t('saveDefaultPrice')}
              </button>
            </form>
          </section>
        </div>
      ) : null}

      {panel === 'cancellations' ? (
        <div className="settings-section slide-up">
          <section className="panel">
            <h3>{t('settingsSectionCancellations')}</h3>
            <p className="muted">{t('allowCancelWithin24hHelp')}</p>
            <p>
              <strong>{t('allowCancelWithin24h')}</strong>
            </p>
            <div
              className="availability-step"
              role="group"
              aria-label={t('allowCancelWithin24h')}
            >
              <button
                type="button"
                className={`day-full-toggle day-full-toggle--business ${
                  allowCancelWithin24h ? 'is-on' : 'is-off'
                }`}
                aria-pressed={allowCancelWithin24h}
                onClick={() => void chooseAllowCancelWithin24h(true)}
              >
                {t('allowCancelWithin24hOn')}
              </button>
              <button
                type="button"
                className={`day-full-toggle day-full-toggle--business ${
                  !allowCancelWithin24h ? 'is-on' : 'is-off'
                }`}
                aria-pressed={!allowCancelWithin24h}
                onClick={() => void chooseAllowCancelWithin24h(false)}
              >
                {t('allowCancelWithin24hOff')}
              </button>
            </div>
          </section>
          <section className="panel">
            <h3>{t('showWaitingList')}</h3>
            <p className="muted">{t('showWaitingListHelp')}</p>
            <div
              className="availability-step"
              role="group"
              aria-label={t('showWaitingList')}
            >
              <button
                type="button"
                className={`day-full-toggle day-full-toggle--business ${
                  showWaitingList ? 'is-on' : 'is-off'
                }`}
                aria-pressed={showWaitingList}
                disabled={demo}
                onClick={() => void chooseShowWaitingList(true)}
              >
                {t('showWaitingListOn')}
              </button>
              <button
                type="button"
                className={`day-full-toggle day-full-toggle--business ${
                  !showWaitingList ? 'is-on' : 'is-off'
                }`}
                aria-pressed={!showWaitingList}
                disabled={demo}
                onClick={() => void chooseShowWaitingList(false)}
              >
                {t('showWaitingListOff')}
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {panel === 'billing' ? (
        <div className="settings-section slide-up">
          <section className="panel">
            <h3>{t('billingPlanTitle')}</h3>
            <p className="muted">
              {t('billingPlanPrice').replace(
                '{price}',
                String(billing?.priceMonthlyEur ?? 29),
              )}
            </p>
            <p className="muted">
              {t('billingPlanPros').replace(
                '{n}',
                String(business.maxSpecialists ?? 5),
              )}
            </p>
            <p>
              <strong>
                {billingStatusLabel(billing?.status || business.status || '')}
              </strong>
            </p>
            {demo || billing?.isDemo ? (
              <p className="muted">{t('billingDemoBlocked')}</p>
            ) : !billing?.paymentsOpen ? (
              <p className="muted">{t('billingPaymentsSoon')}</p>
            ) : billing.checkoutAvailable === false &&
              billing.status === 'trial' ? (
              <p className="muted">
                {billing.checkoutOpensAt
                  ? t('billingCheckoutWindowFrom', {
                      date: billing.checkoutOpensAt.slice(0, 10),
                    })
                  : t('billingCheckoutWindow')}
              </p>
            ) : (
              <div className="type-admin-actions" style={{ marginTop: 12 }}>
                {billing.hasStripeCustomer ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={billingBusy}
                    onClick={() => void handlePortal()}
                  >
                    {t('billingManage')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={billingBusy}
                    onClick={() => void handleCheckout()}
                  >
                    {t('billingActivate')}
                  </button>
                )}
                {billing.hasStripeCustomer &&
                (billing.status === 'trial' ||
                  billing.status === 'paused' ||
                  billing.status === 'canceled') ? (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    disabled={billingBusy}
                    onClick={() => void handleCheckout()}
                  >
                    {t('billingActivate')}
                  </button>
                ) : null}
              </div>
            )}
            {billingError ? <p className="form-error">{billingError}</p> : null}
          </section>
        </div>
      ) : null}

      {saved ? <Toast message={t('settingsSaved')} /> : null}
    </main>
  )
}
