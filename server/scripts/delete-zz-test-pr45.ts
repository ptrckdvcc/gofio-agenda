/**
 * One-off PREVIEW cleanup: delete Build Lead verify studio by slug.
 * Usage: DATABASE_URL=… npx tsx scripts/delete-zz-test-pr45.ts
 * Never point at production.
 */
import 'dotenv/config'
import { prisma } from '../src/prisma.js'

const SLUG = 'zz-test-pr45-verify'
const NAME = 'ZZ TEST PR45 Verify'

async function main() {
  const url = process.env.DATABASE_URL || ''
  if (!url) throw new Error('DATABASE_URL required')
  if (/neon-pink-coin|production/i.test(url)) {
    throw new Error('Refusing to run against production-looking DATABASE_URL')
  }

  const business = await prisma.business.findFirst({
    where: {
      OR: [{ slug: SLUG }, { name: NAME }],
    },
    select: { id: true, slug: true, name: true, isDemo: true },
  })
  if (!business) {
    console.log('delete-zz-test-pr45: nothing to delete')
    return
  }
  if (business.slug === 'studio-teal' || business.isDemo) {
    throw new Error('Refusing to delete studio-teal or demo sandbox')
  }
  await prisma.business.delete({ where: { id: business.id } })
  console.log('delete-zz-test-pr45: deleted', business.slug, business.id)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
