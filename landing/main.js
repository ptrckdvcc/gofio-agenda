import './styles.css'
import { inject } from '@vercel/analytics'
import {
  fillTemplate,
  getLandingDict,
  initLandingLocale,
  onLandingLocaleChange,
} from './i18n.js'

inject()
initLandingLocale()

const nav = document.querySelector('[data-nav]')
const toggle = document.querySelector('[data-nav-toggle]')
const year = document.querySelector('[data-year]')
if (year) year.textContent = String(new Date().getFullYear())

function setNavOpen(open) {
  if (!nav || !toggle) return
  nav.classList.toggle('is-open', open)
  toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
  const dict = getLandingDict()
  const dictKey = open ? 'navMenuClose' : 'navMenu'
  toggle.setAttribute('data-i18n-aria', dictKey)
  toggle.setAttribute('aria-label', dict[dictKey])
}

toggle?.addEventListener('click', () => {
  setNavOpen(!nav?.classList.contains('is-open'))
})

nav?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    setNavOpen(false)
  })
})

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setNavOpen(false)
})

document.addEventListener('click', (event) => {
  if (!nav?.classList.contains('is-open')) return
  if (event.target instanceof Node && nav.contains(event.target)) return
  setNavOpen(false)
})

/** Estimación educativa — no es un cálculo financiero. */
function updateCalc() {
  const noShows = Number(document.querySelector('#calc-noshows')?.value || 0)
  const price = Number(document.querySelector('#calc-price')?.value || 0)
  const hours = Number(document.querySelector('#calc-hours')?.value || 0)
  const hourly = Number(document.querySelector('#calc-hourly')?.value || 0)
  const lost = noShows * price + hours * hourly
  const out = document.querySelector('[data-calc-result]')
  if (out) {
    const locale = document.documentElement.lang === 'en' ? 'en-GB' : 'es-ES'
    out.textContent = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(Math.max(0, lost))
  }
}

document.querySelectorAll('[data-calc] input').forEach((el) => {
  el.addEventListener('input', updateCalc)
})
updateCalc()
onLandingLocaleChange(() => updateCalc())

/** ¿Te suena? — snap carousel dots + keyboard nudge */
function initPainCarousel() {
  const root = document.querySelector('[data-pain-carousel]')
  const track = root?.querySelector('[data-pain-track]')
  const dotsHost = root?.querySelector('[data-pain-dots]')
  if (!(track instanceof HTMLElement) || !(dotsHost instanceof HTMLElement)) return

  const slides = Array.from(track.querySelectorAll('.pain-slide'))
  if (slides.length === 0) return

  function refreshSlideLabels(dict) {
    slides.forEach((slide, index) => {
      if (!(slide instanceof HTMLElement)) return
      slide.setAttribute(
        'aria-label',
        fillTemplate(dict.painSlideN, { n: index + 1, total: slides.length }),
      )
    })
  }

  const dots = slides.map((_, index) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'pain-carousel__dot'
    btn.setAttribute('role', 'tab')
    btn.dataset.painDot = String(index + 1)
    btn.addEventListener('click', () => {
      slides[index]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    })
    dotsHost.appendChild(btn)
    return btn
  })

  function refreshDotLabels(dict) {
    dots.forEach((dot, index) => {
      dot.setAttribute(
        'aria-label',
        fillTemplate(dict.painCaseN, { n: index + 1, total: slides.length }),
      )
    })
  }

  function setActive(index) {
    dots.forEach((dot, i) => {
      const on = i === index
      dot.classList.toggle('is-active', on)
      dot.setAttribute('aria-selected', on ? 'true' : 'false')
      dot.tabIndex = on ? 0 : -1
    })
  }

  function nearestIndex() {
    const mid = track.scrollLeft + track.clientWidth / 2
    let best = 0
    let bestDist = Infinity
    slides.forEach((slide, i) => {
      if (!(slide instanceof HTMLElement)) return
      const center = slide.offsetLeft + slide.offsetWidth / 2
      const dist = Math.abs(center - mid)
      if (dist < bestDist) {
        bestDist = dist
        best = i
      }
    })
    return best
  }

  let ticking = false
  track.addEventListener(
    'scroll',
    () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        setActive(nearestIndex())
        ticking = false
      })
    },
    { passive: true },
  )

  track.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next =
      event.key === 'ArrowLeft'
        ? Math.max(0, nearestIndex() - 1)
        : Math.min(slides.length - 1, nearestIndex() + 1)
    slides[next]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  })

  const dict = getLandingDict()
  refreshSlideLabels(dict)
  refreshDotLabels(dict)
  onLandingLocaleChange((_, nextDict) => {
    refreshSlideLabels(nextDict)
    refreshDotLabels(nextDict)
  })

  setActive(0)
}

initPainCarousel()

const form = document.querySelector('[data-lead-form]')
const statusEl = document.querySelector('[data-lead-status]')

form?.addEventListener('submit', async (event) => {
  event.preventDefault()
  if (!(form instanceof HTMLFormElement) || !statusEl) return
  const dict = getLandingDict()

  const data = new FormData(form)
  const consent = data.get('consent') === 'on'
  if (!consent) {
    statusEl.className = 'form-status is-error'
    statusEl.textContent = dict.leadNeedConsent
    return
  }

  const payload = {
    name: String(data.get('name') || '').trim(),
    email: String(data.get('email') || '').trim(),
    phone: String(data.get('phone') || '').trim(),
    businessName: String(data.get('businessName') || '').trim(),
    profession: String(data.get('profession') || '').trim(),
    message: String(data.get('message') || '').trim(),
    consent: true,
  }

  statusEl.className = 'form-status'
  statusEl.textContent = dict.leadSending
  const submit = form.querySelector('button[type="submit"]')
  if (submit instanceof HTMLButtonElement) submit.disabled = true

  try {
    const res = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.error || `Error ${res.status}`)
    }
    form.reset()
    statusEl.className = 'form-status is-ok'
    statusEl.textContent = dict.leadThanks
  } catch (err) {
    statusEl.className = 'form-status is-error'
    statusEl.textContent =
      err instanceof Error && err.message === 'Too many requests'
        ? dict.leadRateLimit
        : dict.leadError
  } finally {
    if (submit instanceof HTMLButtonElement) submit.disabled = false
  }
})
