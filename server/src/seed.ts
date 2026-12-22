import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { pathToFileURL } from 'node:url'
import { normalizePhone } from './phone.js'
import { prisma } from './prisma.js'

const DEMO_NAME = 'Studio Teal'
const DEMO_SLUG = 'studio-teal'
const DEMO_ADDRESS = 'Calle Joaquin Costa 16, 35077'
const DEMO_CATEGORY = 'physio'
const DEMO_SERVICES = ['initial', 'followup', 'massage'] as const

export function demoOwnerPhone() {
  return normalizePhone(process.env.DEMO_OWNER_PHONE || '34624995407', '34')
}

/** Requires DEMO_OWNER_PASSWORD in env. Never log the value. */
export function demoOwnerPassword() {
  const password = process.env.DEMO_OWNER_PASSWORD
  if (!password || !password.trim()) {
    throw new Error('DEMO_OWNER_PASSWORD env var is required for seed')
  }
  return password
}

export function slugifyBusinessName(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'business'
}

/**
 * Create the demo business only when the Business table is empty.
 * Runtime helper (not the Vercel build seed): never resets an existing password.
 */
export async function ensureDemoBusiness() {
  const existing = await prisma.business.findFirst({
    orderBy: { createdAt: 'asc' },
  })
  if (existing) return existing

  const phone = demoOwnerPhone()
  const passwordHash = await bcrypt.hash(demoOwnerPassword(), 10)

  // Race-safe: unique phone — another instance may have created it first.
  try {
    const owner = await prisma.gofioUser.upsert({
      where: { phone },
      update: {},
      create: { name: DEMO_NAME, phone, passwordHash },
    })
    return await prisma.business.create({
      data: {
        name: DEMO_NAME,
        slug: DEMO_SLUG,
        ownerUserId: owner.id,
        address: DEMO_ADDRESS,
        category: DEMO_CATEGORY,
        services: [...DEMO_SERVICES],
        callingPrefix: '34',
        phone,
        passwordHash,
      },
    })
  } catch {
    const raced = await prisma.business.findUnique({ where: { phone } })
    if (raced) return raced
    const bySlug = await prisma.business.findUnique({ where: { slug: DEMO_SLUG } })
    if (bySlug) return bySlug
    const any = await prisma.business.findFirst({
      orderBy: { createdAt: 'asc' },
    })
    if (any) return any
    throw new Error('Failed to ensure demo business')
  }
}

/** Preview-only: remove Build Lead #45 verify studio (cascade specialists). */
async function cleanupPreviewVerifyStudio() {
  if (process.env.VERCEL_ENV !== 'preview') return
  const deleted = await prisma.business.deleteMany({
    where: {
      slug: 'zz-test-pr45-verify',
      name: 'ZZ TEST PR45 Verify',
      isDemo: false,
    },
  })
  if (deleted.count > 0) {
    console.log(
      `Preview cleanup: deleted ${deleted.count} ZZ TEST PR45 Verify studio(s)`,
    )
  }
}

/**
 * Vercel build seed (production + preview) and local `db:seed`.
 * Idempotent by phone. Password (and other owner data) is set only on create
 * (empty DB). Re-runs never touch passwordHash or overwrite Studio Teal owner
 * fields — only ensure the reserved slug.
 */
async function main() {
  await cleanupPreviewVerifyStudio()

  const phone = demoOwnerPhone()

  // Migrate older seed rows that stored national-only or +prefixed phones.
  const legacyPhones = ['624995407', '0034624995407']
  await prisma.business.deleteMany({
    where: { phone: { in: legacyPhones } },
  })

  const existing = await prisma.business.findUnique({ where: { phone } })
  if (existing) {
    const owner = await prisma.gofioUser.upsert({
      where: { phone },
      update: {},
      create: {
        name: existing.ownerName || existing.name,
        phone,
        passwordHash: existing.passwordHash,
        phoneVerifiedAt: existing.phoneVerifiedAt,
      },
    })
    const business = await prisma.business.update({
      where: { phone },
      data: { slug: DEMO_SLUG, ownerUserId: existing.ownerUserId || owner.id },
    })
    console.log(
      `Seeded business ${business.id} phone=${business.phone} slug=${business.slug} (existing; password untouched)`,
    )
    return
  }

  const passwordHash = await bcrypt.hash(demoOwnerPassword(), 10)
  const owner = await prisma.gofioUser.create({
    data: { name: DEMO_NAME, phone, passwordHash },
  })
  const business = await prisma.business.create({
    data: {
      name: DEMO_NAME,
      slug: DEMO_SLUG,
      ownerUserId: owner.id,
      address: DEMO_ADDRESS,
      category: DEMO_CATEGORY,
      services: [...DEMO_SERVICES],
      callingPrefix: '34',
      phone,
      passwordHash,
    },
  })

  console.log(`Seeded business ${business.id} phone=${business.phone} slug=${business.slug}`)
}

const executedDirectly =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]!).href

if (executedDirectly) {
  main()
    .catch((err) => {
      console.error(err)
      process.exit(1)
    })
    .finally(async () => {
      await prisma.$disconnect()
    })
}
