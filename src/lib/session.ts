import { getAuthToken, setAuthToken } from './api'
import { getSession, setSession } from './storage'
import type { Session } from './types'

export function clearAuth() {
  setAuthToken(null)
  setSession(null)
}

export function persistAuth(token: string, session: Session) {
  setAuthToken(token)
  setSession(session)
}

export function readPersistedSession(): Session | null {
  if (!getAuthToken()) {
    setSession(null)
    return null
  }
  return getSession()
}
