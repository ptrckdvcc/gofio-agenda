import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'

export type AuthUser =
  | {
      role: 'customer'
      customerId: string
      phone: string
      name: string
      /** Ephemeral sandbox session (Fase 2). */
      demo?: boolean
      businessId?: string
    }
  | {
      role: 'business'
      businessId: string
      phone: string
      name: string
      demo?: boolean
    }

export type DemoTicketClaims = {
  purpose: 'demo-ticket'
  businessId: string
  slug: string
  ownerPhone: string
  luciaCustomerId: string
  luciaPhone: string
  luciaName: string
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser
    }
  }
}

function secret() {
  return process.env.JWT_SECRET || 'dev-secret'
}

export function signToken(
  user: AuthUser,
  expiresIn: jwt.SignOptions['expiresIn'] = '30d',
): string {
  return jwt.sign(user, secret(), { expiresIn })
}

/** 24h ticket that unlocks both demo roles for one sandbox. */
export function signDemoTicket(
  claims: Omit<DemoTicketClaims, 'purpose'>,
  expiresIn: jwt.SignOptions['expiresIn'] = '24h',
): string {
  const payload: DemoTicketClaims = { purpose: 'demo-ticket', ...claims }
  return jwt.sign(payload, secret(), { expiresIn })
}

export function verifyDemoTicket(token: string): DemoTicketClaims | null {
  try {
    const raw = jwt.verify(token, secret()) as DemoTicketClaims
    if (!raw || raw.purpose !== 'demo-ticket' || !raw.businessId) return null
    return raw
  } catch {
    return null
  }
}

/** Soft-parse Bearer JWT when present (public routes still work without auth). */
export function attachUserIfPresent(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const header = req.headers.authorization
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null
  if (token) {
    try {
      req.user = jwt.verify(token, secret()) as AuthUser
    } catch {
      /* leave req.user unset */
    }
  }
  next()
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }
  try {
    req.user = jwt.verify(token, secret()) as AuthUser
    next()
  } catch {
    res.status(401).json({ error: 'Unauthorized' })
  }
}

export function requireBusiness(req: Request, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'business') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    next()
  })
}

export function requireCustomer(req: Request, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'customer') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    next()
  })
}

/** Demo sandboxes cannot change phone / WhatsApp credentials / delete account. */
export function rejectDemoMutation(req: Request, res: Response): boolean {
  if (req.user?.demo) {
    res.status(403).json({ error: 'Demo action not allowed' })
    return true
  }
  return false
}

/** Paused trials: owner stays read-only (export still allowed). */
export async function rejectPausedMutation(
  req: Request,
  res: Response,
  loadStatus: (businessId: string) => Promise<string | null>,
): Promise<boolean> {
  if (req.user?.role !== 'business') return false
  const status = await loadStatus(req.user.businessId)
  if (status === 'paused' || status === 'canceled') {
    res.status(403).json({
      error: 'Trial paused — read-only. Export available in settings.',
      code: 'TRIAL_PAUSED',
    })
    return true
  }
  return false
}
