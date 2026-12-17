/**
 * Demo sandbox auth: ticket in URL hash, session token in memory only.
 * Never persist demo tokens to localStorage.
 */
import type { PublicBusiness } from './api'
import type { Session } from './types'

const HASH_TICKET_KEY = 'ticket'
/** Shared across tabs in the same browser (landing ↔ /demo/*). */
const STORAGE_TICKET_KEY = 'agenda.demoTicket'

let memoryToken: string | null = null
let memorySession: Session | null = null
let memoryBusiness: PublicBusiness | null = null
let memoryTicket: string | null = null
let memorySlug: string | null = null

export function readTicketFromStorage(): string | null {
  try {
    const ticket = sessionStorage.getItem(STORAGE_TICKET_KEY)
    return ticket && ticket.length > 20 ? ticket : null
  } catch {
    return null
  }
}

export function writeTicketToStorage(ticket: string) {
  try {
    sessionStorage.setItem(STORAGE_TICKET_KEY, ticket)
  } catch {
    /* ignore */
  }
}

export function clearTicketStorage() {
  try {
    sessionStorage.removeItem(STORAGE_TICKET_KEY)
  } catch {
    /* ignore */
  }
}

export function isDemoPath(pathname = window.location.pathname): boolean {
  const path = pathname.replace(/\/+$/, '') || '/'
  return (
    path === '/demo' ||
    path === '/demo/negocio' ||
    path === '/demo/cliente'
  )
}

export function readTicketFromHash(hash = window.location.hash): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw) return null
  const params = new URLSearchParams(raw)
  const ticket = params.get(HASH_TICKET_KEY) || params.get('t')
  return ticket && ticket.length > 20 ? ticket : null
}

export function writeTicketHash(ticket: string) {
  const params = new URLSearchParams()
  params.set(HASH_TICKET_KEY, ticket)
  const next = `#${params.toString()}`
  if (window.location.hash !== next) {
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}${next}`,
    )
  }
  memoryTicket = ticket
  writeTicketToStorage(ticket)
}

export function getDemoMemoryToken(): string | null {
  return memoryToken
}

export function getDemoMemorySession(): Session | null {
  return memorySession
}

export function getDemoMemoryBusiness(): PublicBusiness | null {
  return memoryBusiness
}

export function getDemoTicket(): string | null {
  return memoryTicket || readTicketFromHash() || readTicketFromStorage()
}

export function getDemoSlug(): string | null {
  return memorySlug
}

export function setDemoAuth(input: {
  token: string
  session: Session
  business: PublicBusiness | null
  ticket: string
  slug?: string | null
}) {
  memoryToken = input.token
  memorySession = { ...input.session, demo: true }
  memoryBusiness = input.business
  memoryTicket = input.ticket
  memorySlug = input.slug || input.business?.slug || null
  writeTicketHash(input.ticket)
}

export function clearDemoAuth() {
  memoryToken = null
  memorySession = null
  memoryBusiness = null
  memoryTicket = null
  memorySlug = null
  // Keep sessionStorage ticket so landing can reopen the same sandbox;
  // only clear on explicit expiry (invalid ticket) from callers.
}

export function demoNegocioPath(ticket?: string | null) {
  const t = ticket || getDemoTicket()
  return t ? `/demo/negocio#ticket=${encodeURIComponent(t)}` : '/demo/negocio'
}

export function demoClientePath(ticket?: string | null) {
  const t = ticket || getDemoTicket()
  return t ? `/demo/cliente#ticket=${encodeURIComponent(t)}` : '/demo/cliente'
}

export function demoSplitPath(ticket?: string | null) {
  const t = ticket || getDemoTicket()
  // `?split=1` keeps `/demo` as the role chooser by default.
  return t
    ? `/demo?split=1#ticket=${encodeURIComponent(t)}`
    : '/demo?split=1'
}

export function wantsDemoSplit(
  search = typeof window !== 'undefined' ? window.location.search : '',
) {
  const params = new URLSearchParams(
    search.startsWith('?') ? search.slice(1) : search,
  )
  const split = params.get('split')
  return split === '1' || split === 'true'
}

/** True when this document is embedded (side-by-side phone frames). */
export function isEmbeddedFrame(): boolean {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}
