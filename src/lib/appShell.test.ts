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
assert(appShellSrc.includes('app-shell__scroll'), 'AppShell must wrap content in scroller')
assert(APP_PORTAL_ID === 'app-portal', 'APP_PORTAL_ID must be app-portal')
assert(!appSrc.includes('PortraitGate'), 'App must not use PortraitGate')
assert(!appSrc.includes('allowDesktop'), 'App must not pass allowDesktop')
assert(appSrc.includes('AppShell wide'), 'Dual-frame demo must use AppShell wide')
assert(!i18n.includes('desktopTitle'), 'Dead desktop block copy must be removed')
assert(!i18n.includes('rotateTitle'), 'Dead rotate block copy must be removed')
assert(!css.includes('portrait-gate'), 'portrait-gate CSS must be removed')
assert(css.includes('.app-shell__scroll'), 'CSS must define app-shell__scroll')
assert(
  !i18n.includes('createPortal') && !i18n.includes('getAppPortalRoot'),
  'LanguageSwitcher must stay in page flow (not portaled into #app-portal)',
)
assert(
  appShellSrc.includes('lang-switcher-bar') &&
    appShellSrc.includes('LanguageSwitcher'),
  'AppShell must render the language switcher at the top of the scroller',
)
assert(
  !/\.lang-switcher\s*\{[^}]*position:\s*(fixed|sticky)/.test(css),
  'Language switcher CSS must not be fixed or sticky',
)
// B1: outer frame must not combine transform containing-block with overflow scroll.
const wideBlock = css.slice(css.indexOf('@media (min-width: 431px)'))
const shellRuleMatch = wideBlock.match(
  /\.app-shell:not\(\.app-shell--wide\)\s*\{([^}]+)\}/,
)
assert(shellRuleMatch, 'desktop .app-shell rule missing')
assert(
  !/\boverflow\s*:/.test(shellRuleMatch[1]),
  'desktop .app-shell must not set overflow (scroll lives on .app-shell__scroll)',
)
assert(
  /transform:\s*translateZ\(0\)/.test(shellRuleMatch[1]),
  'desktop .app-shell must keep transform containing block',
)
assert(
  wideBlock.includes('.app-shell:not(.app-shell--wide) .app-shell__scroll') &&
    /overflow:\s*auto/.test(wideBlock),
  'desktop scroll must be on .app-shell__scroll',
)
assert(
  agents.includes(
    "L'app è mobile first; su desktop si mostra identica in colonna centrata, mai schermate di blocco",
  ),
  'AGENTS.md must document mobile-first desktop column',
)
assert(
  agents.includes('One active specialist: hide that name'),
  'AGENTS.md must document one-specialist identity hiding',
)

console.log('ok: appShell contract')
