/**
 * One-specialist businesses hide identity UI; two or more keep it.
 * Run: npx tsx src/lib/specialists.test.ts
 */
import { showSpecialistIdentity } from './specialists'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

assert(!showSpecialistIdentity(0), 'zero specialists hide identity')
assert(!showSpecialistIdentity(1), 'one specialist hides identity')
assert(showSpecialistIdentity(2), 'two specialists show identity')
assert(showSpecialistIdentity(5), 'more than two specialists show identity')

console.log('ok: specialist identity visibility')
