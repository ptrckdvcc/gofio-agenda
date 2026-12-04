import { useState } from 'react'
import { useLocale } from '../lib/i18n'
import { CALLING_PREFIXES } from '../lib/phone'
import { getCallingPrefix, setCallingPrefix } from '../lib/storage'

type Props = {
  onBack: () => void
}

export function BusinessSettings({ onBack }: Props) {
  const { t } = useLocale()
  const [selected, setSelected] = useState(() => getCallingPrefix())
  const [saved, setSaved] = useState(false)

  function choose(code: string) {
    setCallingPrefix(code)
    setSelected(code)
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1600)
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
          <h1>{t('callingPrefix')}</h1>
          <p className="muted">{t('callingPrefixHelp')}</p>
        </div>
      </header>

      <section className="panel slide-up prefix-list" role="listbox" aria-label={t('callingPrefix')}>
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
      </section>

      {saved ? <div className="toast">{t('settingsSaved')}</div> : null}
    </main>
  )
}
