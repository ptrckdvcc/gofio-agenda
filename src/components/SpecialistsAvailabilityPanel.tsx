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
import { Toast } from './Toast'

type SpecialistRow = Specialist & { availability: AvailabilityTemplate }

type Props = {
  business: PublicBusiness
  onBusinessTouch?: () => void
}

const AVAILABILITY_FLUSH_MS = 350
const NAME_DEBOUNCE_MS = 400
const BUSINESS_KEY = 'business'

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
  const [loadError, setLoadError] = useState('')
  const [toast, setToast] = useState('')

  const confirmedBusiness = useRef(businessAvailability)
  const confirmedSpecialists = useRef(
    new Map<string, { name: string; availability: AvailabilityTemplate }>(),
  )
  const pendingAvailability = useRef(new Map<string, AvailabilityTemplate>())
  const availabilityFlushTimer = useRef<number | null>(null)
  const availabilityFlushing = useRef(false)
  const renameTimer = useRef<number | null>(null)
  const toastTimer = useRef<number | null>(null)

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

  function showToast(message: string) {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2800)
  }

  function rememberConfirmed(rows: SpecialistRow[], biz: AvailabilityTemplate) {
    confirmedBusiness.current = biz
    const next = new Map<
      string,
      { name: string; availability: AvailabilityTemplate }
    >()
    for (const row of rows) {
      next.set(row.id, {
        name: row.name,
        availability: row.availability,
      })
    }
    confirmedSpecialists.current = next
  }

  async function refresh() {
    const [mine, biz] = await Promise.all([
      listMySpecialists(),
      getMyAvailability(),
    ])
    const availability = normalizeAvailabilityTemplate(
      biz.availability,
      biz.openingHours ?? business.openingHours,
    )
    setSpecialists(mine.specialists)
    setBusinessAvailability(availability)
    rememberConfirmed(mine.specialists, availability)
  }

  useEffect(() => {
    void refresh().catch(() => {
      setLoadError(t('apiUnavailable'))
      const fallback = templateFromOpeningHours(business.openingHours)
      setBusinessAvailability(fallback)
      confirmedBusiness.current = fallback
    })
    return () => {
      if (availabilityFlushTimer.current) {
        window.clearTimeout(availabilityFlushTimer.current)
      }
      if (renameTimer.current) window.clearTimeout(renameTimer.current)
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
  }, [business.id])

  function scheduleAvailabilityFlush() {
    setSaving(true)
    if (availabilityFlushTimer.current) {
      window.clearTimeout(availabilityFlushTimer.current)
    }
    availabilityFlushTimer.current = window.setTimeout(() => {
      void flushAvailability()
    }, AVAILABILITY_FLUSH_MS)
  }

  async function flushAvailability() {
    if (availabilityFlushing.current) return
    if (pendingAvailability.current.size === 0) {
      setSaving(false)
      return
    }
    availabilityFlushing.current = true
    const batch = new Map(pendingAvailability.current)
    pendingAvailability.current.clear()

    try {
      await Promise.all(
        [...batch.entries()].map(async ([key, template]) => {
          if (key === BUSINESS_KEY) {
            const saved = await saveMyAvailability(template)
            confirmedBusiness.current = saved.availability
            if (!pendingAvailability.current.has(BUSINESS_KEY)) {
              setBusinessAvailability(saved.availability)
            }
            return
          }
          const { specialist } = await updateSpecialist(key, {
            availability: template,
          })
          const prev = confirmedSpecialists.current.get(key)
          confirmedSpecialists.current.set(key, {
            name: prev?.name ?? specialist.name,
            availability: specialist.availability,
          })
          if (!pendingAvailability.current.has(key)) {
            setSpecialists((rows) =>
              rows.map((row) =>
                row.id === specialist.id
                  ? { ...row, availability: specialist.availability }
                  : row,
              ),
            )
          }
        }),
      )
      onBusinessTouch?.()
    } catch {
      pendingAvailability.current.clear()
      setBusinessAvailability(confirmedBusiness.current)
      setSpecialists((rows) =>
        rows.map((row) => {
          const confirmed = confirmedSpecialists.current.get(row.id)
          return confirmed
            ? {
                ...row,
                name: confirmed.name,
                availability: confirmed.availability,
              }
            : row
        }),
      )
      showToast(t('availabilitySaveFailed'))
    } finally {
      availabilityFlushing.current = false
      if (pendingAvailability.current.size > 0) {
        scheduleAvailabilityFlush()
      } else {
        setSaving(false)
      }
    }
  }

  async function queueBusinessAvailability(next: AvailabilityTemplate) {
    setBusinessAvailability(next)
    pendingAvailability.current.set(BUSINESS_KEY, next)
    scheduleAvailabilityFlush()
  }

  async function queueSpecialistAvailability(
    id: string,
    next: AvailabilityTemplate,
  ) {
    setSpecialists((rows) =>
      rows.map((row) =>
        row.id === id ? { ...row, availability: next } : row,
      ),
    )
    pendingAvailability.current.set(id, next)
    scheduleAvailabilityFlush()
  }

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
      setSpecialists((prev) => {
        const next = [...prev, specialist]
        confirmedSpecialists.current.set(specialist.id, {
          name: specialist.name,
          availability: specialist.availability,
        })
        return next
      })
      onBusinessTouch?.()
    } catch {
      setNameError(t('specialistNameRequired'))
    }
  }

  function clearRenameTimer() {
    if (renameTimer.current) {
      window.clearTimeout(renameTimer.current)
      renameTimer.current = null
    }
  }

  async function persistRename(id: string, rawName: string) {
    const name = rawName.trim()
    if (!name) {
      setNameError(t('specialistNameRequired'))
      const confirmed = confirmedSpecialists.current.get(id)
      if (confirmed) {
        setRenameDraft(confirmed.name)
        setSpecialists((rows) =>
          rows.map((row) =>
            row.id === id ? { ...row, name: confirmed.name } : row,
          ),
        )
      }
      return
    }
    setNameError('')
    try {
      const { specialist } = await updateSpecialist(id, { name })
      const prev = confirmedSpecialists.current.get(id)
      confirmedSpecialists.current.set(id, {
        name: specialist.name,
        availability: prev?.availability ?? specialist.availability,
      })
      setSpecialists((rows) =>
        rows.map((row) =>
          row.id === specialist.id ? { ...row, name: specialist.name } : row,
        ),
      )
      onBusinessTouch?.()
    } catch {
      const confirmed = confirmedSpecialists.current.get(id)
      if (confirmed) {
        setRenameDraft(confirmed.name)
        setSpecialists((rows) =>
          rows.map((row) =>
            row.id === id ? { ...row, name: confirmed.name } : row,
          ),
        )
      }
      showToast(t('nameSaveFailed'))
    }
  }

  function scheduleRename(id: string, name: string) {
    setRenameDraft(name)
    setSpecialists((rows) =>
      rows.map((row) => (row.id === id ? { ...row, name } : row)),
    )
    setNameError('')
    clearRenameTimer()
    renameTimer.current = window.setTimeout(() => {
      void persistRename(id, name)
    }, NAME_DEBOUNCE_MS)
  }

  async function finishRename(id: string) {
    clearRenameTimer()
    await persistRename(id, renameDraft)
    setRenamingId(null)
    setRenameDraft('')
    setNameError('')
  }

  function cancelRename() {
    clearRenameTimer()
    if (renamingId) {
      const confirmed = confirmedSpecialists.current.get(renamingId)
      if (confirmed) {
        setSpecialists((rows) =>
          rows.map((row) =>
            row.id === renamingId ? { ...row, name: confirmed.name } : row,
          ),
        )
      }
    }
    setRenamingId(null)
    setRenameDraft('')
    setNameError('')
  }

  async function handleDelete(id: string) {
    if (renamingId === id) cancelRename()
    pendingAvailability.current.delete(id)
    try {
      await deleteSpecialist(id)
      confirmedSpecialists.current.delete(id)
      setSpecialists((prev) => prev.filter((item) => item.id !== id))
      onBusinessTouch?.()
    } catch {
      showToast(t('apiUnavailable'))
      void refresh().catch(() => undefined)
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
                      onSubmit={(e) => {
                        e.preventDefault()
                        void finishRename(item.id)
                      }}
                    >
                      <label className="field">
                        <span>{t('specialistName')}</span>
                        <input
                          type="text"
                          maxLength={80}
                          autoFocus
                          value={renameDraft}
                          onChange={(e) =>
                            scheduleRename(item.id, e.target.value)
                          }
                          onBlur={() => {
                            clearRenameTimer()
                            void persistRename(item.id, renameDraft)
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
                          onClick={cancelRename}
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
                            clearRenameTimer()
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
          onSaveBusiness={queueBusinessAvailability}
          onSaveSpecialist={queueSpecialistAvailability}
        />
      </section>

      {toast ? <Toast message={toast} /> : null}
    </div>
  )
}
