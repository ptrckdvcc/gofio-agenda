/**
 * Constant + shell contract checks (no browser).
 * Run: npx tsx src/lib/appShell.test.ts
 */
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_COLUMN_MAX_PX, APP_PORTAL_ID } from './appShell'

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const css = readFileSync(join(root, 'src/index.css'), 'utf8')
const appShellSrc = readFileSync(join(root, 'src/components/AppShell.tsx'), 'utf8')
const appSrc = readFileSync(join(root, 'src/App.tsx'), 'utf8')
const i18n = readFileSync(join(root, 'src/lib/i18n.tsx'), 'utf8')
const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8')

assert(APP_COLUMN_MAX_PX === 430, 'APP_COLUMN_MAX_PX must be 430')
assert(
  css.includes(`--app-column-max: ${APP_COLUMN_MAX_PX}px`),
  'CSS --app-column-max must match APP_COLUMN_MAX_PX',
)
assert(
  appShellSrc.includes('APP_PORTAL_ID') && appShellSrc.includes('app-shell__portal'),
  'AppShell must mount app portal',
)
assert(APP_PORTAL_ID === 'app-portal', 'APP_PORTAL_ID must be app-portal')
assert(!appSrc.includes('PortraitGate'), 'App must not use PortraitGate')
assert(!appSrc.includes('allowDesktop'), 'App must not pass allowDesktop')
assert(appSrc.includes('AppShell wide'), 'Dual-frame demo must use AppShell wide')
assert(!i18n.includes('desktopTitle'), 'Dead desktop block copy must be removed')
assert(!i18n.includes('rotateTitle'), 'Dead rotate block copy must be removed')
assert(!css.includes('portrait-gate'), 'portrait-gate CSS must be removed')
assert(
  agents.includes(
    "L'app è mobile first; su desktop si mostra identica in colonna centrata, mai schermate di blocco",
  ),
  'AGENTS.md must document mobile-first desktop column',
)

console.log('ok: appShell contract')
