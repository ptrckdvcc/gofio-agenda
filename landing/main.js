import './styles.css'
import { inject } from '@vercel/analytics'

inject()

const nav = document.querySelector('[data-nav]')
const toggle = document.querySelector('[data-nav-toggle]')
const year = document.querySelector('[data-year]')
if (year) year.textContent = String(new Date().getFullYear())

toggle?.addEventListener('click', () => {
  const open = nav?.classList.toggle('is-open')
  toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
})

nav?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    nav.classList.remove('is-open')
    toggle?.setAttribute('aria-expanded', 'false')
  })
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
    out.textContent = new Intl.NumberFormat('es-ES', {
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

const form = document.querySelector('[data-lead-form]')
const statusEl = document.querySelector('[data-lead-status]')

form?.addEventListener('submit', async (event) => {
  event.preventDefault()
  if (!(form instanceof HTMLFormElement) || !statusEl) return

  const data = new FormData(form)
  const consent = data.get('consent') === 'on'
  if (!consent) {
    statusEl.className = 'form-status is-error'
    statusEl.textContent = 'Necesitamos tu consentimiento RGPD para enviarlo.'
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
  statusEl.textContent = 'Enviando…'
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
    statusEl.textContent =
      'Gracias. Te escribimos pronto para activar tu mes de prueba.'
  } catch (err) {
    statusEl.className = 'form-status is-error'
    statusEl.textContent =
      err instanceof Error && err.message === 'Too many requests'
        ? 'Demasiados envíos. Prueba de nuevo en unos minutos.'
        : 'No se pudo enviar. Revisa los datos o escríbenos a hola@gofio.app.'
  } finally {
    if (submit instanceof HTMLButtonElement) submit.disabled = false
  }
})
