import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createSpecialist,
  deleteSpecialist,
  getMyAvailability,
  listMySpecialists,
  saveMyAvailability,
  updateSpecialist,
  type PublicBusiness,
} from '../lib/api'
import {
  normalizeAvailabilityTemplate,
  templateFromOpeningHours,
  type AvailabilityTemplate,
} from '../lib/availability'
import { useLocale } from '../lib/i18n'
import type { Specialist } from '../lib/types'
import { AvailabilityEditor } from './AvailabilityEditor'

type SpecialistRow = Specialist & { availability: AvailabilityTemplate }

type Props = {
  business: PublicBusiness
  onBusinessTouch?: () => void
}

export function SpecialistsAvailabilityPanel({
  business,
  onBusinessTouch,
}: Props) {
  const { t } = useLocale()
  const [specialists, setSpecialists] = useState<SpecialistRow[]>([])
  const [businessAvailability, setBusinessAvailability] =
    useState<AvailabilityTemplate>(() =>
      normalizeAvailabilityTemplate(
        business.availability,
        business.openingHours,
      ),
    )
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [nameError, setNameError] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')

  const hasSpecialists = specialists.length > 0
  const selected =
    specialists.find((item) => item.id === selectedId) ?? specialists[0] ?? null

  async function refresh() {
    const [mine, biz] = await Promise.all([
      listMySpecialists(),
      getMyAvailability(),
    ])
    setSpecialists(mine.specialists)
    setBusinessAvailability(
      normalizeAvailabilityTemplate(
        biz.availability,
        biz.openingHours ?? business.openingHours,
      ),
    )
    setSelectedId((current) => {
      if (current && mine.specialists.some((item) => item.id === current)) {
        return current
      }
      return mine.specialists[0]?.id ?? null
    })
  }

  useEffect(() => {
    void refresh().catch(() => {
      setLoadError(t('apiUnavailable'))
      setBusinessAvailability(
        templateFromOpeningHours(business.openingHours),
      )
    })
  }, [business.id])

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    const name = nameDraft.trim()
    if (!name) {
      setNameError(t('specialistNameRequired'))
      return
    }
    setNameError('')
    try {
      const { specialist } = await createSpecialist({ name })
      setNameDraft('')
      setSpecialists((prev) => [...prev, specialist])
      setSelectedId(specialist.id)
      onBusinessTouch?.()
    } catch {
      setNameError(t('specialistNameRequired'))
    }
  }

  async function handleRename(e: FormEvent) {
    e.preventDefault()
    if (!renamingId) return
    const name = renameDraft.trim()
    if (!name) {
      setNameError(t('specialistNameRequired'))
      return
    }
    try {
      const { specialist } = await updateSpecialist(renamingId, { name })
      setSpecialists((prev) =>
        prev.map((item) =>
          item.id === specialist.id
            ? { ...item, name: specialist.name }
            : item,
        ),
      )
      setRenamingId(null)
      setRenameDraft('')
      setNameError('')
      onBusinessTouch?.()
    } catch {
      setNameError(t('specialistNameRequired'))
    }
  }

  async function handleDelete(id: string) {
    await deleteSpecialist(id)
    setSpecialists((prev) => prev.filter((item) => item.id !== id))
    setSelectedId((current) => (current === id ? null : current))
    onBusinessTouch?.()
  }

  async function handleSaveAvailability(next: AvailabilityTemplate) {
    setSaving(true)
    try {
      if (hasSpecialists && selected) {
        const { specialist } = await updateSpecialist(selected.id, {
          availability: next,
        })
        setSpecialists((prev) =>
          prev.map((item) =>
            item.id === specialist.id
              ? { ...item, availability: specialist.availability }
              : item,
          ),
        )
      } else {
        const saved = await saveMyAvailability(next)
        setBusinessAvailability(saved.availability)
      }
      onBusinessTouch?.()
    } finally {
      setSaving(false)
    }
  }

  const editorValue =
    hasSpecialists && selected
      ? selected.availability
      : businessAvailability

  return (
    <div className="specialists-panel">
      <section className="panel slide-up">
        <h2>{t('specialists')}</h2>
        <p className="muted">{t('specialistsHelp')}</p>
        {loadError ? <p className="form-error">{loadError}</p> : null}

        {specialists.length === 0 ? (
          <p className="muted empty-state">{t('noSpecialistsYet')}</p>
        ) : (
          <ul className="type-admin-list">
            {specialists.map((item) => (
              <li
                key={item.id}
                className={
                  renamingId === item.id
                    ? 'is-renaming'
                    : selected?.id === item.id
                      ? 'is-selected-specialist'
                      : undefined
                }
              >
                {renamingId === item.id ? (
                  <form
                    className="type-rename-form"
                    onSubmit={(e) => void handleRename(e)}
                  >
                    <label className="field">
                      <span>{t('specialistName')}</span>
                      <input
                        type="text"
                        maxLength={80}
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => {
                          setRenameDraft(e.target.value)
                          setNameError('')
                        }}
                      />
                    </label>
                    {nameError ? (
                      <p className="form-error">{nameError}</p>
                    ) : null}
                    <div className="type-rename-actions">
                      <button type="submit" className="btn btn--primary">
                        {t('saveRename')}
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => {
                          setRenamingId(null)
                          setNameError('')
                        }}
                      >
                        {t('cancel')}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      className="specialist-select"
                      onClick={() => setSelectedId(item.id)}
                    >
                      <strong>{item.name}</strong>
                      {selected?.id === item.id ? (
                        <span className="muted">{t('editingAvailability')}</span>
                      ) : null}
                    </button>
                    <div className="type-admin-actions">
                      <button
                        type="button"
                        className="linkish"
                        onClick={() => {
                          setRenamingId(item.id)
                          setRenameDraft(item.name)
                          setNameError('')
                        }}
                      >
                        {t('renameType')}
                      </button>
                      <button
                        type="button"
                        className="linkish linkish--danger"
                        onClick={() => void handleDelete(item.id)}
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

        <form className="type-admin-form" onSubmit={(e) => void handleAdd(e)}>
          <label className="field">
            <span>{t('specialistName')}</span>
            <input
              type="text"
              maxLength={80}
              value={nameDraft}
              placeholder={t('specialistNamePlaceholder')}
              onChange={(e) => {
                setNameDraft(e.target.value)
                setNameError('')
              }}
            />
          </label>
          {nameError && !renamingId ? (
            <p className="form-error">{nameError}</p>
          ) : null}
          <button type="submit" className="btn btn--primary">
            {t('addSpecialist')}
          </button>
        </form>
      </section>

      <section className="panel slide-up delay-1">
        <h2>{t('availability')}</h2>
        <p className="muted">
          {hasSpecialists
            ? t('availabilitySpecialistHelp', {
                name: selected?.name ?? '',
              })
            : t('availabilityBusinessHelp')}
        </p>
        <AvailabilityEditor
          key={hasSpecialists ? selected?.id ?? 'biz' : 'business'}
          value={editorValue}
          saving={saving}
          onChange={handleSaveAvailability}
        />
      </section>
    </div>
  )
}
