import 'dotenv/config'
import bcrypt from 'bcryptjs'
import cors from 'cors'
import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import {
  requireAuth,
  requireBusiness,
  requireCustomer,
  signToken,
} from './auth.js'
import { encryptSecret } from './crypto.js'
import { DEFAULT_CALLING_PREFIX, normalizePhone } from './phone.js'
import { prisma } from './prisma.js'
import { ensureDemoBusiness } from './seed.js'

const app = express()
app.use(cors({ origin: true }))
app.use(express.json())

function digits(phone: string, prefix = DEFAULT_CALLING_PREFIX) {
  return normalizePhone(phone, prefix)
}

function publicBusiness(business: {
  id: string
  name: string
  category: string
  services: string[]
  callingPrefix: string
  phone: string
}) {
  return {
    id: business.id,
    name: business.name,
    category: business.category,
    services: business.services,
    callingPrefix: business.callingPrefix,
    phone: business.phone,
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.get('/api/business/public', async (_req, res) => {
  // After migrate-only deploys the Business table can be empty — seed demo owner.
  const business = await ensureDemoBusiness()
  res.json(publicBusiness(business))
})

/** Authenticated owner profile — registered before /:id routes. */
app.get('/api/business/me', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const business = await prisma.business.findUnique({
    where: { id: req.user.businessId },
  })
  if (!business) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  res.json({ business: publicBusiness(business) })
})

app.patch('/api/business/me', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const body = z
    .object({
      phone: z.string().min(8).optional(),
      callingPrefix: z.string().min(1).optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  const current = await prisma.business.findUnique({
    where: { id: req.user.businessId },
  })
  if (!current) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  const prefix =
    body.data.callingPrefix || current.callingPrefix || DEFAULT_CALLING_PREFIX
  const data: { phone?: string; callingPrefix?: string } = {}
  if (body.data.phone) data.phone = digits(body.data.phone, prefix)
  if (body.data.callingPrefix) data.callingPrefix = body.data.callingPrefix
  try {
    const business = await prisma.business.update({
      where: { id: req.user.businessId },
      data,
    })
    const token = signToken({
      role: 'business',
      businessId: business.id,
      phone: business.phone,
      name: business.name,
    })
    res.json({
      token,
      session: {
        role: 'business',
        phone: business.phone,
        name: business.name,
      },
      business: publicBusiness(business),
    })
  } catch {
    res.status(409).json({ error: 'Phone already in use' })
  }
})

app.get('/api/business/me/whatsapp', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const cred = await prisma.whatsAppCredential.findUnique({
    where: { businessId: req.user.businessId },
  })
  res.json({
    phoneNumberId: cred?.phoneNumberId ?? '',
    hasAccessToken: Boolean(cred?.accessTokenEncrypted),
  })
})

app.put('/api/business/me/whatsapp', requireBusiness, async (req, res) => {
  if (req.user?.role !== 'business') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const body = z
    .object({
      phoneNumberId: z.string().min(1),
      accessToken: z.string().optional(),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }

  const existing = await prisma.whatsAppCredential.findUnique({
    where: { businessId: req.user.businessId },
  })
  const token = body.data.accessToken?.trim()
  if (!token && !existing) {
    res.status(400).json({ error: 'Access token required' })
    return
  }

  const accessTokenEncrypted = token
    ? encryptSecret(token)
    : existing!.accessTokenEncrypted

  const cred = await prisma.whatsAppCredential.upsert({
    where: { businessId: req.user.businessId },
    update: {
      phoneNumberId: body.data.phoneNumberId.trim(),
      accessTokenEncrypted,
    },
    create: {
      businessId: req.user.businessId,
      phoneNumberId: body.data.phoneNumberId.trim(),
      accessTokenEncrypted,
    },
  })

  res.json({
    phoneNumberId: cred.phoneNumberId,
    hasAccessToken: true,
  })
})

/** Busy slots only — no customer PII. */
app.get('/api/business/:id/availability', async (req, res) => {
  const slots = await prisma.appointment.findMany({
    where: { businessId: req.params.id },
    select: { date: true, time: true },
  })
  res.json({ slots })
})

app.post('/api/auth/customer', async (req, res) => {
  const body = z.object({ phone: z.string().min(8) }).safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid phone' })
    return
  }
  const phone = digits(body.data.phone)
  const existing = await prisma.customer.findUnique({ where: { phone } })
  if (!existing) {
    res.json({ exists: false, phone })
    return
  }
  const token = signToken({
    role: 'customer',
    customerId: existing.id,
    phone: existing.phone,
    name: existing.name,
  })
  res.json({
    exists: true,
    token,
    session: { role: 'customer', phone: existing.phone, name: existing.name },
  })
})

app.post('/api/auth/customer/register', async (req, res) => {
  const body = z
    .object({ phone: z.string().min(8), name: z.string().min(2) })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  const phone = digits(body.data.phone)
  const name = body.data.name.trim()
  const customer = await prisma.customer.upsert({
    where: { phone },
    update: { name },
    create: { phone, name },
  })
  const token = signToken({
    role: 'customer',
    customerId: customer.id,
    phone: customer.phone,
    name: customer.name,
  })
  res.json({
    token,
    session: { role: 'customer', phone: customer.phone, name: customer.name },
  })
})

app.post('/api/auth/business/login', async (req, res) => {
  const body = z
    .object({ phone: z.string().min(8), password: z.string().min(4) })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  await ensureDemoBusiness()
  const phone = digits(body.data.phone)
  const business = await prisma.business.findUnique({ where: { phone } })
  if (!business) {
    res.status(401).json({ error: 'Invalid credentials' })
    return
  }
  const ok = await bcrypt.compare(body.data.password, business.passwordHash)
  if (!ok) {
    res.status(401).json({ error: 'Invalid credentials' })
    return
  }
  const token = signToken({
    role: 'business',
    businessId: business.id,
    phone: business.phone,
    name: business.name,
  })
  res.json({
    token,
    session: { role: 'business', phone: business.phone, name: business.name },
    business: {
      id: business.id,
      name: business.name,
      category: business.category,
      services: business.services,
      callingPrefix: business.callingPrefix,
      phone: business.phone,
    },
  })
})

app.get('/api/me', requireAuth, async (req, res) => {
  res.json({ session: req.user })
})

app.patch('/api/customers/me', requireCustomer, async (req, res) => {
  const body = z.object({ name: z.string().min(2) }).safeParse(req.body)
  if (!body.success || req.user?.role !== 'customer') {
    res.status(400).json({ error: 'Invalid name' })
    return
  }
  const name = body.data.name.trim()
  const customer = await prisma.customer.update({
    where: { id: req.user.customerId },
    data: { name },
  })
  await prisma.appointment.updateMany({
    where: { customerId: customer.id },
    data: { customerName: name },
  })
  const token = signToken({
    role: 'customer',
    customerId: customer.id,
    phone: customer.phone,
    name: customer.name,
  })
  res.json({
    token,
    session: { role: 'customer', phone: customer.phone, name: customer.name },
  })
})

app.delete('/api/customers/me', requireCustomer, async (req, res) => {
  if (req.user?.role !== 'customer') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  await prisma.customer.delete({ where: { id: req.user.customerId } })
  res.json({ ok: true })
})

app.get('/api/appointments', requireAuth, async (req, res) => {
  if (req.user?.role === 'customer') {
    const list = await prisma.appointment.findMany({
      where: { customerId: req.user.customerId },
      orderBy: [{ date: 'asc' }, { time: 'asc' }],
    })
    res.json({ appointments: list })
    return
  }
  if (req.user?.role === 'business') {
    const list = await prisma.appointment.findMany({
      where: { businessId: req.user.businessId },
      orderBy: [{ date: 'asc' }, { time: 'asc' }],
    })
    res.json({ appointments: list })
    return
  }
  res.status(403).json({ error: 'Forbidden' })
})

app.post('/api/appointments', requireCustomer, async (req, res) => {
  if (req.user?.role !== 'customer') {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  const body = z
    .object({
      businessId: z.string().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      time: z.string().regex(/^\d{2}:\d{2}$/),
      service: z.string().min(1),
    })
    .safeParse(req.body)
  if (!body.success) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }
  const customer = await prisma.customer.findUniqueOrThrow({
    where: { id: req.user.customerId },
  })
  const now = new Date()
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  const existing = await prisma.appointment.findFirst({
    where: {
      customerId: customer.id,
      date: { gte: today },
    },
    orderBy: [{ date: 'asc' }, { time: 'asc' }],
  })
  if (existing) {
    res.status(409).json({ error: 'Already have an appointment' })
    return
  }
  try {
    const appointment = await prisma.appointment.create({
      data: {
        businessId: body.data.businessId,
        customerId: customer.id,
        customerPhone: customer.phone,
        customerName: customer.name,
        date: body.data.date,
        time: body.data.time,
        service: body.data.service,
      },
    })
    res.status(201).json({ appointment })
  } catch {
    res.status(409).json({ error: 'Slot unavailable' })
  }
})

app.delete('/api/appointments/:id', requireAuth, async (req, res) => {
  const appointment = await prisma.appointment.findUnique({
    where: { id: req.params.id },
  })
  if (!appointment) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  const user = req.user!
  const allowed =
    (user.role === 'customer' && appointment.customerId === user.customerId) ||
    (user.role === 'business' && appointment.businessId === user.businessId)
  if (!allowed) {
    res.status(403).json({ error: 'Forbidden' })
    return
  }
  await prisma.appointment.delete({ where: { id: appointment.id } })
  res.json({ ok: true })
})

/** Unknown /api routes → JSON (never HTML), so the UI can show a clear error. */
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' })
})

/** Serve the Vite build when present (single-port local/prod-like run). */
const distPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../dist',
)
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath))
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'))
  })
}

/** Vercel Fluid / Services load the default export; local `npm start` still listens. */
export default app

const isVercel = Boolean(process.env.VERCEL)
if (!isVercel) {
  const port = Number(process.env.PORT || 3001)
  const host = process.env.HOST || '0.0.0.0'
  app.listen(port, host, () => {
    console.log(`agenda API on http://${host}:${port}`)
    if (fs.existsSync(distPath)) {
      console.log(`Serving UI from ${distPath}`)
    }
  })
}
