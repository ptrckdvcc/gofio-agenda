/**
 * Serializable retry helper — conflict / P2028 → retry, then surface (409).
 */
import {
  isSerializationConflict,
  SPECIALIST_CONFLICT_ES,
  withSerializableRetry,
} from './serializeRetry.js'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

async function main() {
  assert(isSerializationConflict({ code: 'P2034' }), 'P2034 is conflict')
  assert(isSerializationConflict({ code: 'P2028' }), 'P2028 is retryable')
  assert(
    isSerializationConflict({
      message: 'Unable to start a transaction in the given time',
    }),
    'P2028 message is retryable',
  )
  assert(
    isSerializationConflict({ message: 'could not serialize access' }),
    'serialize message',
  )
  assert(!isSerializationConflict({ code: 'P2002' }), 'unique is not serialize')
  assert(
    SPECIALIST_CONFLICT_ES === 'No se pudo guardar, inténtalo de nuevo.',
    'exact Spanish 409 copy',
  )

  let calls = 0
  const ok = await withSerializableRetry(async () => {
    calls += 1
    if (calls < 3) {
      const err = Object.assign(new Error('write conflict'), { code: 'P2034' })
      throw err
    }
    return 'done'
  }, 3)
  assert(ok === 'done', 'retries then succeeds')
  assert(calls === 3, `expected 3 calls got ${calls}`)

  let p2028Calls = 0
  const recovered = await withSerializableRetry(async () => {
    p2028Calls += 1
    if (p2028Calls < 2) {
      throw Object.assign(
        new Error('Unable to start a transaction in the given time'),
        { code: 'P2028' },
      )
    }
    return 'ok-after-p2028'
  }, 3)
  assert(recovered === 'ok-after-p2028', 'P2028 retries then succeeds')
  assert(p2028Calls === 2, `expected 2 P2028 calls got ${p2028Calls}`)

  let fails = 0
  let thrown: unknown
  try {
    await withSerializableRetry(async () => {
      fails += 1
      throw Object.assign(
        new Error('Unable to start a transaction in the given time'),
        { code: 'P2028' },
      )
    }, 3)
  } catch (err) {
    thrown = err
  }
  assert(fails === 3, `exhausted P2028 retries: ${fails}`)
  assert(isSerializationConflict(thrown), 'final throw still retryable conflict')

  console.log('serializeRetry.test.ts OK')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
