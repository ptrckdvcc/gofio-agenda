import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'

export type AuthUser =
  | { role: 'customer'; customerId: string; phone: string; name: string }
  | { role: 'business'; businessId: string; phone: string; name: string }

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

export function signToken(user: AuthUser): string {
  return jwt.sign(user, secret(), { expiresIn: '30d' })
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
