/**
 * Retry Serializable / write-conflict transactions a few times, then surface 409.
 */

export function isSerializationConflict(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const code = 'code' in err ? String((err as { code?: string }).code || '') : ''
  if (code === 'P2034') return true
  const message =
    'message' in err ? String((err as { message?: string }).message || '') : ''
  return /could not serialize|serialization failure|write conflict|40001/i.test(
    message,
  )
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
  'No se pudo completar la operación por un conflicto. Inténtalo de nuevo.'
