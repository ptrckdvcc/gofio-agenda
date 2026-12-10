/**
 * Serializable retry helper — conflict → retry, then surface (caller maps 409).
 */
import {
  isSerializationConflict,
  withSerializableRetry,
} from './serializeRetry.js'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

async function main() {
  assert(isSerializationConflict({ code: 'P2034' }), 'P2034 is conflict')
  assert(
    isSerializationConflict({ message: 'could not serialize access' }),
    'serialize message',
  )
  assert(!isSerializationConflict({ code: 'P2002' }), 'unique is not serialize')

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

  let fails = 0
  let thrown: unknown
  try {
    await withSerializableRetry(async () => {
      fails += 1
      throw Object.assign(new Error('could not serialize'), { code: 'P2034' })
    }, 3)
  } catch (err) {
    thrown = err
  }
  assert(fails === 3, `exhausted retries: ${fails}`)
  assert(isSerializationConflict(thrown), 'final throw still conflict')

  console.log('serializeRetry.test.ts OK')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
