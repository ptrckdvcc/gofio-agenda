/**
 * signupOpen gate — landing/indexation.json `signupOpen` + messaging provider.
 * Env SIGNUP_OPEN=true|false overrides the JSON flag for CI / emergency.
 * Registration is open only when the flag is on AND OTP messaging is ready.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

type Indexation = {
  publicLaunch?: boolean
  signupOpen?: boolean
}

export const SIGNUP_SOON_ES = 'Registro disponible muy pronto'

function readIndexation(): Indexation | null {
  const candidates = [
    path.resolve(process.cwd(), 'landing/indexation.json'),
    path.resolve(process.cwd(), '../landing/indexation.json'),
    path.resolve(process.cwd(), 'public/landing/indexation.json'),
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

/** Raw flag from env or indexation (ignores messaging). */
export function isSignupFlagOpen(): boolean {
  const env = process.env.SIGNUP_OPEN?.trim().toLowerCase()
  if (env === 'true' || env === '1') return true
  if (env === 'false' || env === '0') return false
  // Vercel Preview: E2E with FakeOtpMessenger without flipping production JSON/env.
  if (process.env.VERCEL_ENV === 'preview') return true
  const json = readIndexation()
  return json?.signupOpen === true
}

function isRealProvider(value: string | undefined): boolean {
  const v = value?.trim().toLowerCase()
  return Boolean(v && v !== 'fake' && v !== 'none' && v !== 'off')
}

/**
 * WhatsApp/SMS OTP messenger ready for live signup.
 * Preview / local / CI: FakeOtpMessenger is intentional for E2E (devCode).
 * Production: requires WHATSAPP_OTP_PROVIDER or SMS_OTP_PROVIDER (not fake).
 */
export function isOtpMessengerConfigured(): boolean {
  if (process.env.VERCEL_ENV !== 'production') return true
  return (
    isRealProvider(process.env.WHATSAPP_OTP_PROVIDER) ||
    isRealProvider(process.env.SMS_OTP_PROVIDER)
  )
}

/**
 * Email delivery for owner signup codes.
 * Preview always OK (devCode + log fallback). Production needs Resend.
 * Not part of the hard open gate — documented as launch requirement.
 */
export function isMailProviderConfigured(): boolean {
  if (process.env.VERCEL_ENV !== 'production') return true
  return Boolean(process.env.RESEND_API_KEY?.trim())
}

/**
 * Self-service registration is open only when signupOpen is true AND
 * messaging (WhatsApp/SMS OTP) is configured for this environment.
 */
export function isSignupOpen(): boolean {
  return isSignupFlagOpen() && isOtpMessengerConfigured()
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
  const open = flag && messaging
  return {
    open,
    signupOpen: flag,
    messagingConfigured: messaging,
    mailConfigured: mail,
    message: open ? null : SIGNUP_SOON_ES,
  }
}
