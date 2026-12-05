import { useEffect, useMemo, useRef, useState } from 'react'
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
import { specialistColorAt } from '../lib/specialistColors'
import type { Specialist } from '../lib/types'
import {
  AvailabilityEditor,
  type EditorSpecialist,
} from './AvailabilityEditor'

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
  const [nameDraft, setNameDraft] = useState('')
  const [nameError, setNameError] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const savingDepth = useRef(0)
  const [loadError, setLoadError] = useState('')

  function beginSaving() {
    savingDepth.current += 1
    setSaving(true)
  }

  function endSaving() {
    savingDepth.current = Math.max(0, savingDepth.current - 1)
    if (savingDepth.current === 0) setSaving(false)
  }

  const editorSpecialists: EditorSpecialist[] = useMemo(
    () =>
      specialists.map((item, index) => ({
        id: item.id,
        name: item.name,
        color: specialistColorAt(index),
        availability: item.availability,
      })),
    [specialists],
  )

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
    onBusinessTouch?.()
  }

  async function handleSaveBusiness(next: AvailabilityTemplate) {
    beginSaving()
    try {
      const saved = await saveMyAvailability(next)
      setBusinessAvailability(saved.availability)
      onBusinessTouch?.()
    } finally {
      endSaving()
    }
  }

  async function handleSaveSpecialist(
    id: string,
    next: AvailabilityTemplate,
  ) {
    beginSaving()
    try {
      const { specialist } = await updateSpecialist(id, {
        availability: next,
      })
      setSpecialists((prev) =>
        prev.map((item) =>
          item.id === specialist.id
            ? { ...item, availability: specialist.availability }
            : item,
        ),
      )
      onBusinessTouch?.()
    } finally {
      endSaving()
    }
  }

  return (
    <div className="specialists-panel">
      <section className="panel slide-up">
        <h2>{t('specialists')}</h2>
        {loadError ? <p className="form-error">{loadError}</p> : null}

        {specialists.length > 0 ? (
          <ul className="type-admin-list">
            {specialists.map((item, index) => {
              const color = specialistColorAt(index)
              return (
                <li
                  key={item.id}
                  className={
                    renamingId === item.id ? 'is-renaming' : undefined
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
                      <div className="specialist-row">
                        <span
                          className="specialist-row__swatch"
                          style={{ background: color }}
                          aria-hidden
                        />
                        <strong>{item.name}</strong>
                      </div>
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
              )
            })}
          </ul>
        ) : null}

        <form className="type-admin-form" onSubmit={(e) => void handleAdd(e)}>
          <label className="field">
            <span>{t('specialistName')}</span>
            <input
              type="text"
              maxLength={80}
              value={nameDraft}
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
        <AvailabilityEditor
          businessAvailability={businessAvailability}
          specialists={editorSpecialists}
          saving={saving}
          onSaveBusiness={handleSaveBusiness}
          onSaveSpecialist={handleSaveSpecialist}
        />
      </section>
    </div>
  )
}
