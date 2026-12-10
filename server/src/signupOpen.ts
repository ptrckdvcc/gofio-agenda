/**
 * signupOpen gate — same source as landing/indexation.json (like publicLaunch).
 * Env SIGNUP_OPEN=true|false overrides for CI / emergency.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

type Indexation = {
  publicLaunch?: boolean
  signupOpen?: boolean
}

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

/** Default closed until launch + real OTP provider. */
export function isSignupOpen(): boolean {
  const env = process.env.SIGNUP_OPEN?.trim().toLowerCase()
  if (env === 'true' || env === '1') return true
  if (env === 'false' || env === '0') return false
  const json = readIndexation()
  return json?.signupOpen === true
}
