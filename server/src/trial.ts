import { sendMail } from './mail.js'
import { prisma } from './prisma.js'
import {
  PAUSED_RETENTION_DAYS,
  TRIAL_REMINDER_DAY,
} from './signup.js'

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

function daysBetweenUtc(from: Date, to: Date): number {
  const a = startOfUtcDay(from).getTime()
  const b = startOfUtcDay(to).getTime()
  return Math.round((b - a) / (24 * 60 * 60 * 1000))
}

/**
 * Daily trial maintenance:
 * - email day 23 of trial
 * - pause expired trials + expiry email
 * - delete paused studios past 60-day retention
 */
export async function runTrialMaintenance(): Promise<{
  day23Emailed: number
  paused: number
  expiryEmailed: number
  deleted: number
}> {
  const now = new Date()
  let day23Emailed = 0
  let paused = 0
  let expiryEmailed = 0
  let deleted = 0

  const trials = await prisma.business.findMany({
    where: {
      isDemo: false,
      status: 'trial',
      trialEndsAt: { not: null },
    },
    select: {
      id: true,
      name: true,
      email: true,
      ownerName: true,
      trialEndsAt: true,
      trialDay23EmailedAt: true,
      createdAt: true,
    },
  })

  for (const row of trials) {
    if (!row.trialEndsAt) continue
    const trialStart =
      new Date(row.trialEndsAt.getTime() - 30 * 24 * 60 * 60 * 1000) ||
      row.createdAt
    const dayIndex = daysBetweenUtc(trialStart, now) + 1 // day 1 = start day

    if (
      dayIndex >= TRIAL_REMINDER_DAY &&
      now < row.trialEndsAt &&
      !row.trialDay23EmailedAt
    ) {
      const to = row.email
      if (to) {
        await sendMail({
          to,
          subject: 'Tu prueba de agenda termina en unos días',
          text: [
            `Hola${row.ownerName ? ` ${row.ownerName}` : ''},`,
            '',
            `Tu prueba gratuita de ${row.name} termina el ${row.trialEndsAt.toISOString().slice(0, 10)}.`,
            'Si quieres seguir, activa tu suscripción desde Ajustes → Suscripción (o escríbenos a hola@gofio.app).',
            '',
            '— agenda',
          ].join('\n'),
        })
      }
      await prisma.business.update({
        where: { id: row.id },
        data: { trialDay23EmailedAt: now },
      })
      day23Emailed += 1
    }

    if (now >= row.trialEndsAt) {
      await prisma.business.update({
        where: { id: row.id },
        data: {
          status: 'paused',
          pausedAt: now,
        },
      })
      paused += 1

      const fresh = await prisma.business.findUnique({
        where: { id: row.id },
        select: { email: true, trialExpiredEmailedAt: true, ownerName: true, name: true },
      })
      if (fresh && !fresh.trialExpiredEmailedAt) {
        if (fresh.email) {
          await sendMail({
            to: fresh.email,
            subject: 'Tu prueba de agenda ha terminado',
            text: [
              `Hola${fresh.ownerName ? ` ${fresh.ownerName}` : ''},`,
              '',
              `La prueba de ${fresh.name} ha caducado. La agenda queda en solo lectura y las reservas de clientes están pausadas.`,
              'Conservamos tus datos 60 días. Puedes exportarlos desde Ajustes.',
              'Para reactivar, entra en Ajustes → Suscripción o escríbenos a hola@gofio.app.',
              '',
              '— agenda',
            ].join('\n'),
          })
        }
        await prisma.business.update({
          where: { id: row.id },
          data: { trialExpiredEmailedAt: now },
        })
        expiryEmailed += 1
      }
    }
  }

  // Also pause any already-expired trials that somehow stayed trial
  // (handled above). Retention: delete paused non-demo after 60 days.
  const retentionCutoff = new Date(
    now.getTime() - PAUSED_RETENTION_DAYS * 24 * 60 * 60 * 1000,
  )
  const stale = await prisma.business.findMany({
    where: {
      isDemo: false,
      status: 'paused',
      OR: [
        { pausedAt: { lte: retentionCutoff } },
        {
          pausedAt: null,
          trialEndsAt: { lte: retentionCutoff },
        },
      ],
    },
    select: { id: true, slug: true },
  })
  for (const row of stale) {
    await prisma.business.delete({ where: { id: row.id } })
    deleted += 1
    console.log('[trial] deleted paused studio past retention', row.slug)
  }

  return { day23Emailed, paused, expiryEmailed, deleted }
}
