/**
 * Demo sandbox tenancy: a demo JWT may only touch its own businessId
 * (and appointment / type / specialist rows that belong to that sandbox).
 */
import type { NextFunction, Request, Response } from 'express'
import type { AuthUser } from './auth.js'
import { prisma } from './prisma.js'

export function demoSandboxBusinessId(user: AuthUser | undefined): string | null {
  if (!user?.demo) return null
  if (user.role === 'business') return user.businessId
  return user.businessId || null
}

/** Path may be full `/api/...` or mount-stripped `/business/...`. */
function requestPath(req: Request): string {
  const raw = req.originalUrl?.split('?')[0] || req.path || ''
  return raw
}

function pathBusinessId(req: Request): string | null {
  // /api/business/:id/... (not /me or by-slug)
  const match = requestPath(req).match(
    /\/api\/business\/(?!me\b|by-slug\b)([^/]+)/,
  )
  return match?.[1] || null
}

function pathAppointmentId(req: Request): string | null {
  const match = requestPath(req).match(/\/api\/appointments\/([^/]+)/)
  return match?.[1] || null
}

async function resolveForeignBusinessIds(
  req: Request,
): Promise<string[]> {
  const ids = new Set<string>()
  const body =
    req.body && typeof req.body === 'object'
      ? (req.body as Record<string, unknown>)
      : {}

  if (typeof body.businessId === 'string' && body.businessId) {
    ids.add(body.businessId)
  }
  const fromPath = pathBusinessId(req)
  if (fromPath) ids.add(fromPath)

  const appointmentId =
    pathAppointmentId(req) ||
    (typeof body.appointmentId === 'string' ? body.appointmentId : null)

  if (appointmentId) {
    const appt = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      select: { businessId: true },
    })
    if (appt) ids.add(appt.businessId)
  }

  if (typeof body.appointmentTypeId === 'string' && body.appointmentTypeId) {
    const type = await prisma.appointmentType.findUnique({
      where: { id: body.appointmentTypeId },
      select: { businessId: true },
    })
    if (type) ids.add(type.businessId)
  }

  if (typeof body.specialistId === 'string' && body.specialistId) {
    const specialist = await prisma.specialist.findUnique({
      where: { id: body.specialistId },
      select: { businessId: true },
    })
    if (specialist) ids.add(specialist.businessId)
  }

  return [...ids]
}

/**
 * After auth: demo tokens cannot read/write another tenant's business.
 * Skips when no demo claim. Call after requireAuth / requireCustomer / requireBusiness.
 */
export async function enforceDemoIsolation(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const sandboxId = demoSandboxBusinessId(req.user)
    if (!sandboxId) {
      next()
      return
    }
    const foreign = await resolveForeignBusinessIds(req)
    for (const id of foreign) {
      if (id !== sandboxId) {
        res.status(403).json({ error: 'Demo action not allowed' })
        return
      }
    }
    next()
  } catch (err) {
    console.error('demo isolation failed', err)
    res.status(500).json({ error: 'Server error' })
  }
}

/** Sync helper for handlers that already know a businessId. */
export function rejectDemoForeignBusiness(
  req: Request,
  res: Response,
  businessId: string | null | undefined,
): boolean {
  const sandboxId = demoSandboxBusinessId(req.user)
  if (!sandboxId) return false
  if (!businessId || businessId !== sandboxId) {
    res.status(403).json({ error: 'Demo action not allowed' })
    return true
  }
  return false
}
