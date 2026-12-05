import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createSpecialist,
  deleteSpecialist,
  listMySpecialists,
  updateSpecialist,
  type PublicBusiness,
} from '../lib/api'
import type { AvailabilityTemplate } from '../lib/availability'
import { useLocale } from '../lib/i18n'
import { specialistColorAt } from '../lib/specialistColors'
import type { Specialist } from '../lib/types'
import { Toast } from './Toast'

type SpecialistRow = Specialist & { availability: AvailabilityTemplate }

type Props = {
  business: PublicBusiness
  onBusinessTouch?: () => void
}

const NAME_DEBOUNCE_MS = 400

export function SpecialistsManager({ business, onBusinessTouch }: Props) {
  const { t } = useLocale()
  const [specialists, setSpecialists] = useState<SpecialistRow[]>([])
  const [nameDraft, setNameDraft] = useState('')
  const [nameError, setNameError] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [loadError, setLoadError] = useState('')
  const [toast, setToast] = useState('')

  const confirmedNames = useRef(new Map<string, string>())
  const renameTimer = useRef<number | null>(null)
  const toastTimer = useRef<number | null>(null)

  function showToast(message: string) {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2800)
  }

  function rememberNames(rows: SpecialistRow[]) {
    const next = new Map<string, string>()
    for (const row of rows) next.set(row.id, row.name)
    confirmedNames.current = next
  }

  async function refresh() {
    const mine = await listMySpecialists()
    setSpecialists(mine.specialists)
    rememberNames(mine.specialists)
  }

  useEffect(() => {
    void refresh().catch(() => setLoadError(t('apiUnavailable')))
    return () => {
      if (renameTimer.current) window.clearTimeout(renameTimer.current)
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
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
      setSpecialists((prev) => {
        const next = [...prev, specialist]
        confirmedNames.current.set(specialist.id, specialist.name)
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
      const confirmed = confirmedNames.current.get(id)
      if (confirmed) {
        setRenameDraft(confirmed)
        setSpecialists((rows) =>
          rows.map((row) => (row.id === id ? { ...row, name: confirmed } : row)),
        )
      }
      return
    }
    setNameError('')
    try {
      const { specialist } = await updateSpecialist(id, { name })
      confirmedNames.current.set(id, specialist.name)
      setSpecialists((rows) =>
        rows.map((row) =>
          row.id === specialist.id ? { ...row, name: specialist.name } : row,
        ),
      )
      onBusinessTouch?.()
    } catch {
      const confirmed = confirmedNames.current.get(id)
      if (confirmed) {
        setRenameDraft(confirmed)
        setSpecialists((rows) =>
          rows.map((row) =>
            row.id === id ? { ...row, name: confirmed } : row,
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
      const confirmed = confirmedNames.current.get(renamingId)
      if (confirmed) {
        setSpecialists((rows) =>
          rows.map((row) =>
            row.id === renamingId ? { ...row, name: confirmed } : row,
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
    try {
      await deleteSpecialist(id)
      confirmedNames.current.delete(id)
      setSpecialists((prev) => prev.filter((item) => item.id !== id))
      onBusinessTouch?.()
    } catch {
      showToast(t('apiUnavailable'))
      void refresh().catch(() => undefined)
    }
  }

  return (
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
                className={renamingId === item.id ? 'is-renaming' : undefined}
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

      {toast ? <Toast message={toast} /> : null}
    </section>
  )
}
