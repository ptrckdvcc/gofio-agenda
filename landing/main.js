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

const DEMO_TICKET_KEY = 'agenda.demoTicket'

async function ensureDemoTicket() {
  try {
    const existing = sessionStorage.getItem(DEMO_TICKET_KEY)
    if (existing && existing.length > 20) {
      // Probe ticket still valid (customer role is enough).
      const probe = await fetch('/api/demo/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket: existing, role: 'customer' }),
      })
      if (probe.ok) return existing
      sessionStorage.removeItem(DEMO_TICKET_KEY)
    }
  } catch {
    /* mint below */
  }
  const res = await fetch('/api/demo/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) throw new Error('demo start failed')
  const body = await res.json()
  const ticket = String(body.ticket || '')
  if (ticket.length < 20) throw new Error('demo ticket missing')
  sessionStorage.setItem(DEMO_TICKET_KEY, ticket)
  return ticket
}

document.querySelectorAll('[data-demo-role]').forEach((el) => {
  el.addEventListener('click', async (event) => {
    event.preventDefault()
    if (!(el instanceof HTMLAnchorElement)) return
    const role = el.getAttribute('data-demo-role')
    const path = role === 'customer' ? '/demo/cliente' : '/demo/negocio'
    const label = el.textContent
    el.setAttribute('aria-busy', 'true')
    if (label) el.textContent = 'Preparando…'
    try {
      const ticket = await ensureDemoTicket()
      window.location.assign(
        `${path}#ticket=${encodeURIComponent(ticket)}`,
      )
    } catch {
      window.location.assign(path)
    } finally {
      el.removeAttribute('aria-busy')
      if (label) el.textContent = label
    }
  })
})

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
