/**
 * signupOpen gate — landing/indexation.json `signupOpen` + real OTP messenger
 * + mail provider. Env SIGNUP_OPEN=true|false overrides the JSON flag for CI.
 * Registration opens only when flag ∧ OTP messenger ∧ mail are ready.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isRealOtpMessengerImplemented } from './messaging.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

type Indexation = {
  publicLaunch?: boolean
  signupOpen?: boolean
}

export const SIGNUP_SOON_ES = 'Registro disponible muy pronto'

function readIndexation(): Indexation | null {
  // Single source: landing/indexation.json (public/landing copy is build-generated).
  const candidates = [
    path.resolve(process.cwd(), 'landing/indexation.json'),
    path.resolve(process.cwd(), '../landing/indexation.json'),
    path.resolve(__dirname, '../../../landing/indexation.json'),
    path.resolve(__dirname, '../../landing/indexation.json'),
  ]
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue
      return JSON.parse(fs.readFileSync(file, 'utf8')) as Indexation
    } catch {
      /* try next */
    }
  }
  return null
}

/** Raw flag from env or indexation (ignores messaging / mail). */
export function isSignupFlagOpen(): boolean {
  const env = process.env.SIGNUP_OPEN?.trim().toLowerCase()
  if (env === 'true' || env === '1') return true
  if (env === 'false' || env === '0') return false
  // Vercel Preview: E2E with FakeOtpMessenger without flipping production JSON/env.
  if (process.env.VERCEL_ENV === 'preview') return true
  const json = readIndexation()
  return json?.signupOpen === true
}

/**
 * WhatsApp/SMS OTP messenger ready for live signup.
 * Preview / local / CI: FakeOtpMessenger is intentional for E2E (devCode).
 * Production: true only when a real messenger is implemented in getOtpMessenger
 * (env alone never opens — FakeOtpMessenger still returned today).
 */
export function isOtpMessengerConfigured(): boolean {
  if (process.env.VERCEL_ENV !== 'production') return true
  return isRealOtpMessengerImplemented()
}

/**
 * Email delivery for owner signup codes.
 * Preview / local / CI: OK (devCode + log fallback).
 * Production: requires RESEND_API_KEY.
 */
export function isMailProviderConfigured(): boolean {
  if (process.env.VERCEL_ENV !== 'production') return true
  return Boolean(process.env.RESEND_API_KEY?.trim())
}

/**
 * Self-service registration is open only when signupOpen is true AND
 * a real OTP messenger is configured AND mail can deliver codes.
 */
export function isSignupOpen(): boolean {
  return (
    isSignupFlagOpen() &&
    isOtpMessengerConfigured() &&
    isMailProviderConfigured()
  )
}

export function signupClosedPayload() {
  return {
    error: 'Signup closed',
    code: 'SIGNUP_CLOSED' as const,
    message: SIGNUP_SOON_ES,
  }
}

export function signupStatusPayload() {
  const flag = isSignupFlagOpen()
  const messaging = isOtpMessengerConfigured()
  const mail = isMailProviderConfigured()
  const open = flag && messaging && mail
  return {
    open,
    signupOpen: flag,
    messagingConfigured: messaging,
    mailConfigured: mail,
    message: open ? null : SIGNUP_SOON_ES,
  }
}
