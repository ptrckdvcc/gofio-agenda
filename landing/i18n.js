/** Landing ES/EN — Spanish default; shares `agenda.locale` with the app. */

export const LANDING_LOCALE_KEY = 'agenda.locale'

/** @typedef {'es' | 'en'} LandingLocale */

const copy = {
  es: {
    skip: 'Saltar al contenido',
    navFeatures: 'Funciones',
    navHow: 'Cómo funciona',
    navPrice: 'Precio',
    navFaq: 'Preguntas',
    navDemo: 'Demo',
    navTrial: 'Prueba 30 días gratis',
    navMenu: 'Abrir menú',
    navMenuClose: 'Cerrar menú',
    langLabel: 'Idioma',
    heroEyebrow: 'Para negocios de citas',
    heroTitle: 'Tu agenda llena. Tu teléfono en silencio.',
    heroLead:
      'Reserva online para fisioterapeutas, centros de estética, peluquerías, nutricionistas y más. Tus clientes eligen hueco; tú trabajas. Recordatorios por WhatsApp y SMS para reducir ausencias.',
    heroCta: 'Prueba 30 días gratis',
    heroSecondary: 'Ver cómo funciona',
    heroFine: 'Prueba 30 días gratis · Sin tarjeta · Sin permanencia',
    stickyTrial: 'Prueba 30 días gratis',
  },
  en: {
    skip: 'Skip to content',
    navFeatures: 'Features',
    navHow: 'How it works',
    navPrice: 'Pricing',
    navFaq: 'FAQ',
    navDemo: 'Demo',
    navTrial: 'Try 30 days free',
    navMenu: 'Open menu',
    navMenuClose: 'Close menu',
    langLabel: 'Language',
    heroEyebrow: 'For appointment businesses',
    heroTitle: 'A full calendar. A quiet phone.',
    heroLead:
      'Online booking for physios, beauty studios, salons, nutritionists and more. Clients pick a slot; you work. WhatsApp and SMS reminders to cut no-shows.',
    heroCta: 'Try 30 days free',
    heroSecondary: 'See how it works',
    heroFine: 'Try 30 days free · No card · No lock-in',
    stickyTrial: 'Try 30 days free',
  },
}

/** @returns {LandingLocale} */
export function readLandingLocale() {
  try {
    const stored = localStorage.getItem(LANDING_LOCALE_KEY)
    if (stored === 'en' || stored === 'es') return stored
  } catch {
    /* ignore */
  }
  return 'es'
}

/** @param {LandingLocale} locale */
export function writeLandingLocale(locale) {
  try {
    localStorage.setItem(LANDING_LOCALE_KEY, locale)
  } catch {
    /* ignore */
  }
}

/** @param {LandingLocale} locale */
export function applyLandingLocale(locale) {
  const dict = copy[locale] || copy.es
  document.documentElement.lang = locale

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n')
    if (!key || !(key in dict)) return
    el.textContent = dict[key]
  })

  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria')
    if (!key || !(key in dict)) return
    el.setAttribute('aria-label', dict[key])
  })

  const group = document.querySelector('[data-landing-lang]')
  if (group) {
    group.setAttribute('aria-label', dict.langLabel)
    group.querySelectorAll('[data-landing-lang-set]').forEach((btn) => {
      const value = btn.getAttribute('data-landing-lang-set')
      const on = value === locale
      btn.classList.toggle('is-active', on)
      btn.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
  }
}

export function initLandingLocale() {
  const locale = readLandingLocale()
  applyLandingLocale(locale)

  document.querySelectorAll('[data-landing-lang-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-landing-lang-set')
      if (next !== 'es' && next !== 'en') return
      writeLandingLocale(next)
      applyLandingLocale(next)
    })
  })
}
