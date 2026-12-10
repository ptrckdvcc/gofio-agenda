import { getAuthToken, setAuthToken } from './api'
import type { PublicBusiness } from './api'
import {
  clearDemoAuth,
  getDemoMemoryBusiness,
  getDemoMemorySession,
  getDemoMemoryToken,
  getDemoSlug,
  getDemoTicket,
  isDemoPath,
  setDemoAuth,
} from './demoAuth'
import { getSession, setSession } from './storage'
import type { Session } from './types'

export function clearAuth() {
  if (isDemoPath() || getDemoMemoryToken()) {
    clearDemoAuth()
  }
  setAuthToken(null)
  setSession(null)
}

export function persistAuth(token: string, session: Session) {
  if (session.demo || isDemoPath() || getDemoMemoryToken()) {
    setDemoAuth({
      token,
      session: { ...session, demo: true },
      business: getDemoMemoryBusiness(),
      ticket: getDemoTicket() || '',
      slug: getDemoSlug(),
    })
    return
  }
  setAuthToken(token)
  setSession(session)
}

export function persistDemoAuth(input: {
  token: string
  session: Session
  business: PublicBusiness | null
  ticket: string
  slug?: string | null
}) {
  setDemoAuth({
    ...input,
    session: { ...input.session, demo: true },
  })
}

export function readPersistedSession(): Session | null {
  const demo = getDemoMemorySession()
  if (demo && getDemoMemoryToken()) return demo
  if (isDemoPath()) return null
  if (!getAuthToken()) {
    setSession(null)
    return null
  }
  return getSession()
}
