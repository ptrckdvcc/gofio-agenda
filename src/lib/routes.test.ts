/**
 * Public booking URL helpers.
 * Run: npx tsx src/lib/routes.test.ts
 */
import { businessAgendaUrl, reservaPath } from './routes'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

assert(
  reservaPath('fisio-alisio') === '/reserva/fisio-alisio',
  'reservaPath uses /reserva/<slug>',
)
assert(
  businessAgendaUrl('fisio-alisio', 'https://gofio-agenda.vercel.app') ===
    'https://gofio-agenda.vercel.app/reserva/fisio-alisio',
  'businessAgendaUrl is origin + /reserva/<slug>',
)
assert(
  businessAgendaUrl('centro norte', 'https://example.test/') ===
    'https://example.test/reserva/centro%20norte',
  'businessAgendaUrl encodes the slug and strips a trailing origin slash',
)

console.log('ok: routes')
