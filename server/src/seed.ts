import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { normalizePhone } from './phone.js'
import { prisma } from './prisma.js'

async function main() {
  const phone = normalizePhone(
    process.env.DEMO_OWNER_PHONE || '34624995407',
    '34',
  )
  const password = process.env.DEMO_OWNER_PASSWORD || 'agenda-demo'
  const passwordHash = await bcrypt.hash(password, 10)

  // Migrate older seed rows that stored national-only or +prefixed phones.
  const legacyPhones = ['624995407', '0034624995407']
  await prisma.business.deleteMany({
    where: { phone: { in: legacyPhones } },
  })

  const business = await prisma.business.upsert({
    where: { phone },
    update: {
      name: 'Studio Teal',
      category: 'physio',
      services: ['initial', 'followup', 'massage'],
      callingPrefix: '34',
      passwordHash,
    },
    create: {
      name: 'Studio Teal',
      category: 'physio',
      services: ['initial', 'followup', 'massage'],
      callingPrefix: '34',
      phone,
      passwordHash,
    },
  })

  console.log(`Seeded business ${business.id} phone=${business.phone}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
