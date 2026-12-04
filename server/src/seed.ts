import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { prisma } from './prisma.js'

async function main() {
  const phone = process.env.DEMO_OWNER_PHONE || '34624995407'
  const password = process.env.DEMO_OWNER_PASSWORD || 'lama-demo'
  const passwordHash = await bcrypt.hash(password, 10)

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
