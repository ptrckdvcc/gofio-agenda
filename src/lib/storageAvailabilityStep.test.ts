/**
 * Demo vs real default for the availability editor step.
 * Run: npx tsx src/lib/storageAvailabilityStep.test.ts
 */
import {
  DEFAULT_AVAILABILITY_STEP,
  DEMO_DEFAULT_AVAILABILITY_STEP,
  getAvailabilityStepMinutes,
  setAvailabilityStepMinutes,
} from './storage'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

const store = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
  },
})

assert(DEFAULT_AVAILABILITY_STEP === 15, 'real default stays 15')
assert(DEMO_DEFAULT_AVAILABILITY_STEP === 60, 'demo default is 60')
assert(getAvailabilityStepMinutes(false) === 15, 'unset real step is 15')
assert(getAvailabilityStepMinutes(true) === 60, 'unset demo step is 60')

setAvailabilityStepMinutes(30, false)
assert(getAvailabilityStepMinutes(false) === 30, 'real step persists')
assert(
  getAvailabilityStepMinutes(true) === 60,
  'real step must not change the demo default',
)

setAvailabilityStepMinutes(15, true)
assert(getAvailabilityStepMinutes(true) === 15, 'demo step persists')
assert(
  getAvailabilityStepMinutes(false) === 30,
  'demo step must not change the real setting',
)

console.log('storageAvailabilityStep.test.ts OK')
