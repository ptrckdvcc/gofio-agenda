/**
 * Retry Serializable / write-conflict / tx-start-timeout, then surface 409.
 */

export function isSerializationConflict(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const code = 'code' in err ? String((err as { code?: string }).code || '') : ''
  // P2034 = write conflict / serialization failure
  // P2028 = interactive transaction could not start in time (lock wait / pool)
  if (code === 'P2034' || code === 'P2028') return true
  const message =
    'message' in err ? String((err as { message?: string }).message || '') : ''
  return /could not serialize|serialization failure|write conflict|40001|Unable to start a transaction in the given time/i.test(
    message,
  )
}

/** Prisma interactive tx options for specialist create/patch under load. */
export const SPECIALIST_TX_OPTIONS = {
  isolationLevel: 'Serializable' as const,
  maxWait: 10_000,
  timeout: 15_000,
}

export async function withSerializableRetry<T>(
  run: () => Promise<T>,
  attempts = 3,
): Promise<T> {
  let last: unknown
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await run()
    } catch (err) {
      last = err
      if (!isSerializationConflict(err) || i === attempts - 1) throw err
    }
  }
  throw last
}

export const SPECIALIST_CONFLICT_ES =
  'No se pudo guardar, inténtalo de nuevo.'
