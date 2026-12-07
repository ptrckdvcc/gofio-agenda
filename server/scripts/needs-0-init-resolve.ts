/**
 * Decide whether `prisma migrate resolve --applied 0_init` is needed.
 * Prints `needs-resolve` or `skip` to stdout. Never logs connection strings.
 *
 * needs-resolve: table "Business" exists AND 0_init is not in _prisma_migrations
 * skip: empty DB (plain migrate deploy from 0_init) OR baseline already recorded
 */
import { PrismaClient } from '@prisma/client'

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (!url) {
  console.error('needs-0-init-resolve: DATABASE_URL_UNPOOLED or DATABASE_URL is required')
  process.exit(2)
}

const prisma = new PrismaClient({
  datasources: { db: { url } },
})

async function main() {
  const businessRows = await prisma.$queryRaw<{ exists: boolean }[]>`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = 'Business'
    ) AS "exists"
  `
  const businessExists = Boolean(businessRows[0]?.exists)
  if (!businessExists) {
    process.stdout.write('skip\n')
    return
  }

  let zeroInitApplied = false
  try {
    const migrationRows = await prisma.$queryRaw<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1
        FROM "_prisma_migrations"
        WHERE migration_name = '0_init'
      ) AS "exists"
    `
    zeroInitApplied = Boolean(migrationRows[0]?.exists)
  } catch {
    // _prisma_migrations missing while Business exists → still need baseline resolve
    zeroInitApplied = false
  }

  process.stdout.write(zeroInitApplied ? 'skip\n' : 'needs-resolve\n')
}

main()
  .catch((err) => {
    console.error('needs-0-init-resolve: failed to inspect database')
    console.error(err instanceof Error ? err.message : err)
    process.exit(2)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
