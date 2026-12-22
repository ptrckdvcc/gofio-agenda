/**
 * Gofio owner accounts. Login is WhatsApp phone + password on GofioUser.
 * Business.phone / passwordHash stay mirrored for existing lookups and demo rows.
 */
import { prisma } from './prisma.js'

export async function findOwnerLogin(phone: string): Promise<{
  userId: string | null
  businessId: string
  phone: string
  passwordHash: string
  name: string
} | null> {
  const user = await prisma.gofioUser.findUnique({
    where: { phone },
    include: {
      businesses: {
        orderBy: { createdAt: 'asc' },
        take: 1,
      },
    },
  })
  if (user?.businesses[0]) {
    const business = user.businesses[0]
    return {
      userId: user.id,
      businessId: business.id,
      phone: user.phone,
      passwordHash: user.passwordHash,
      name: user.name,
    }
  }

  // Legacy rows not yet linked (should be rare after migrate backfill).
  const business = await prisma.business.findUnique({ where: { phone } })
  if (!business) return null
  return {
    userId: business.ownerUserId,
    businessId: business.id,
    phone: business.phone,
    passwordHash: business.passwordHash,
    name: business.ownerName || business.name,
  }
}

export async function syncOwnerPhone(
  businessId: string,
  phone: string,
): Promise<void> {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { ownerUserId: true },
  })
  if (!business?.ownerUserId) return
  await prisma.gofioUser.update({
    where: { id: business.ownerUserId },
    data: { phone },
  })
}

export async function deleteOrphanGofioUsers(phones: string[]): Promise<void> {
  if (phones.length === 0) return
  await prisma.gofioUser.deleteMany({
    where: {
      phone: { in: phones },
      businesses: { none: {} },
    },
  })
}
