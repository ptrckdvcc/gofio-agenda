/**
 * Public booking URL helpers.
 * Run: npx tsx src/lib/routes.test.ts
 */
import {
  businessAgendaPath,
  businessAgendaUrl,
  isPublicBusinessSlug,
  parseAppRoute,
} from './routes'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

assert(
  businessAgendaPath('fisio-alisio') === '/fisio-alisio',
  'businessAgendaPath uses /<slug>',
)
assert(
  businessAgendaUrl('fisiotest2') === 'https://agenda.gofio.app/fisiotest2',
  'businessAgendaUrl is the production agenda host + /<slug>',
)
assert(
  parseAppRoute('/fisiotest2').kind === 'reserva' &&
    (parseAppRoute('/fisiotest2') as { slug: string }).slug === 'fisiotest2',
  '/<slug> opens that business',
)
assert(
  parseAppRoute('/studio-teal').kind === 'reserva',
  'studio-teal remains a public booking slug',
)
assert(parseAppRoute('/reserva/fisiotest2').kind === 'unknown', '/reserva/<slug> is removed')
assert(parseAppRoute('/app').kind === 'app', '/app stays the owner/app shell')
assert(parseAppRoute('/registro').kind === 'registro', '/registro stays signup')
assert(parseAppRoute('/demo').kind === 'demo', '/demo stays the demo chooser')
assert(parseAppRoute('/reserva').kind === 'unknown', 'reserved /reserva is not a business slug')
assert(!isPublicBusinessSlug('app'), 'app is reserved')
assert(!isPublicBusinessSlug('demo'), 'demo is reserved')
assert(!isPublicBusinessSlug('registro'), 'registro is reserved')
assert(isPublicBusinessSlug('fisiotest2'), 'plain business slug is allowed')

console.log('ok: routes')
