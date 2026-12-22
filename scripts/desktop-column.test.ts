/**
 * Desktop phone-column layout + overlay scroll regression.
 * Language switcher lives in page flow; sheets stay pinned to the column.
 *
 *   npm run build && npm run test:desktop-column
 *
 * Expects Chromium via Playwright (`npx playwright install chromium`).
 * Serves `dist/` with the same /app → /app/index.html rewrite shape as vercel.json.
 */
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from 'playwright'
import { APP_COLUMN_MAX_PX } from '../src/lib/appShell'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const dist = join(root, 'dist')

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

/** Mirror vercel.json app rewrites that matter for /app SPA + assets. */
function resolvePath(pathname: string): string {
  if (pathname === '/app' || pathname === '/app/') return '/app/index.html'
  if (pathname.startsWith('/app/assets/')) {
    return pathname.replace('/app/assets/', '/assets/')
  }
  if (
    pathname.startsWith('/app/') &&
    !pathname.slice(5).includes('.') &&
    pathname !== '/app/index.html'
  ) {
    return '/app/index.html'
  }
  return pathname
}

function safeFile(urlPath: string): string | null {
  const resolved = resolvePath(urlPath)
  const filePath = normalize(join(dist, resolved.replace(/^\//, '')))
  if (!filePath.startsWith(dist)) return null
  if (!existsSync(filePath) || !statSync(filePath).isFile()) return null
  return filePath
}

async function prepareScrollableColumn(page: Page) {
  await page.evaluate(() => {
    const scroll = document.getElementById('app-scroll')
    const portal = document.getElementById('app-portal')
    if (!scroll || !portal) throw new Error('missing app-scroll or app-portal')

    const spacer = document.createElement('div')
    spacer.id = 'test-scroll-spacer'
    spacer.style.height = '2000px'
    spacer.setAttribute('aria-hidden', 'true')
    scroll.appendChild(spacer)

    const backdrop = document.createElement('div')
    backdrop.className = 'sheet-backdrop'
    backdrop.id = 'test-sheet-backdrop'
    backdrop.style.animation = 'none'
    backdrop.innerHTML =
      '<div class="sheet" role="dialog" aria-label="test" style="animation:none"><div class="sheet__handle"></div><p>Test sheet</p></div>'
    portal.appendChild(backdrop)
  })
  await page.locator('#test-sheet-backdrop').waitFor({ state: 'visible' })
  await page.locator('.lang-switcher').waitFor({ state: 'visible' })
  // Let layout settle (fonts / portal mount).
  await page.waitForTimeout(100)
}

async function assertOverlaysStayPinned(page: Page, label: string) {
  const before = await page.evaluate(() => {
    const lang = document.querySelector('.lang-switcher')
    const sheet = document.querySelector('#test-sheet-backdrop .sheet')
    const shell = document.querySelector('.app-shell')
    const scroll = document.getElementById('app-scroll')
    const headerBtn = document.querySelector(
      '.calendar__top .ghost-btn, .header-actions .ghost-btn',
    )
    if (!lang || !sheet || !shell || !scroll) throw new Error('missing nodes')
    const langBox = lang.getBoundingClientRect()
    const sheetBox = sheet.getBoundingClientRect()
    const shellBox = shell.getBoundingClientRect()
    const headerBox = headerBtn?.getBoundingClientRect()
    const langStyle = getComputedStyle(lang)
    const portal = document.getElementById('app-portal')
    const overlapsHeader = Boolean(
      headerBox &&
        langBox.left < headerBox.right &&
        langBox.right > headerBox.left &&
        langBox.top < headerBox.bottom &&
        langBox.bottom > headerBox.top,
    )
    return {
      langTop: langBox.top,
      langBottom: langBox.bottom,
      langRight: langBox.right,
      sheetBottom: sheetBox.bottom,
      shellBottom: shellBox.bottom,
      shellTop: shellBox.top,
      scrollTop: scroll.scrollTop,
      langPosition: langStyle.position,
      langInScroll: scroll.contains(lang),
      langInPortal: Boolean(
        portal && lang && (portal.contains(lang) || portal === lang.parentElement),
      ),
      overlapsHeader,
    }
  })

  assert(before.langInScroll, `${label}: language picker must live in the scroller`)
  assert(!before.langInPortal, `${label}: language picker must not live in #app-portal`)
  assert(
    before.langPosition !== 'fixed' && before.langPosition !== 'sticky',
    `${label}: language picker must stay in normal flow (position=${before.langPosition})`,
  )
  assert(
    before.langTop >= before.shellTop - 2 && before.langTop <= before.shellTop + 56,
    `${label}: language picker should sit near column top (lang ${before.langTop}, shell ${before.shellTop})`,
  )
  assert(
    !before.overlapsHeader,
    `${label}: language picker must not cover header actions`,
  )

  await page.evaluate(() => {
    const scroll = document.getElementById('app-scroll')
    if (!scroll) throw new Error('missing app-scroll')
    scroll.scrollTop = 500
  })
  await page.waitForTimeout(50)

  const after = await page.evaluate(() => {
    const lang = document.querySelector('.lang-switcher')
    const sheet = document.querySelector('#test-sheet-backdrop .sheet')
    const shell = document.querySelector('.app-shell')
    const scroll = document.getElementById('app-scroll')
    if (!lang || !sheet || !shell || !scroll) throw new Error('missing nodes')
    const langBox = lang.getBoundingClientRect()
    const sheetBox = sheet.getBoundingClientRect()
    const shellBox = shell.getBoundingClientRect()
    const portal = document.getElementById('app-portal')
    return {
      langTop: langBox.top,
      langBottom: langBox.bottom,
      langRight: langBox.right,
      sheetBottom: sheetBox.bottom,
      shellBottom: shellBox.bottom,
      shellTop: shellBox.top,
      scrollTop: scroll.scrollTop,
      portalOutsideScroll: Boolean(
        portal && scroll && !scroll.contains(portal) && shell.contains(portal),
      ),
    }
  })

  assert(after.scrollTop >= 400, `${label}: column did not scroll`)
  assert(
    after.langBottom <= after.shellTop + 2,
    `${label}: language picker should scroll away (langBottom ${after.langBottom}, shellTop ${after.shellTop})`,
  )
  assert(
    Math.abs(after.sheetBottom - before.sheetBottom) < 3,
    `${label}: bottom sheet moved after scroll (${before.sheetBottom} → ${after.sheetBottom})`,
  )
  assert(
    after.sheetBottom <= after.shellBottom + 2 &&
      after.sheetBottom >= after.shellBottom - 40,
    `${label}: sheet should sit at visible column bottom (sheet ${after.sheetBottom}, shell ${after.shellBottom})`,
  )
  assert(after.portalOutsideScroll, `${label}: #app-portal must be outside scroller`)
}

async function assertColumnLayout(page: Page, width: number, height: number) {
  assert(
    (await page.getByText('Ábrelo en el móvil').count()) === 0,
    'Desktop block screen still visible',
  )
  assert(
    (await page.getByText('Gira el teléfono').count()) === 0,
    'Landscape block screen still visible',
  )

  const shell = page.locator('.app-shell').first()
  await shell.waitFor({ state: 'visible' })
  const box = await shell.boundingBox()
  assert(box, 'app-shell has no box')
  assert(
    Math.abs(box.width - APP_COLUMN_MAX_PX) < 2,
    `Expected column width ~${APP_COLUMN_MAX_PX}, got ${box.width}`,
  )
  assert(
    Math.abs(box.height - height) < 2,
    `Expected column full viewport height ~${height}, got ${box.height}`,
  )
  assert(
    Math.abs(box.x + box.width / 2 - width / 2) < 2,
    `Expected centered column, midX=${box.x + box.width / 2}`,
  )

  const overflow = await page.evaluate(() => {
    const shellEl = document.querySelector('.app-shell') as HTMLElement | null
    const scrollEl = document.getElementById('app-scroll')
    if (!shellEl || !scrollEl) throw new Error('missing shell/scroll')
    const shellStyle = getComputedStyle(shellEl)
    const scrollStyle = getComputedStyle(scrollEl)
    return {
      shellOverflow: shellStyle.overflow + shellStyle.overflowY,
      scrollOverflowY: scrollStyle.overflowY,
    }
  })
  assert(
    !overflow.shellOverflow.includes('auto') &&
      !overflow.shellOverflow.includes('scroll'),
    `outer .app-shell must not scroll (overflow=${overflow.shellOverflow})`,
  )
  assert(
    overflow.scrollOverflowY === 'auto' || overflow.scrollOverflowY === 'scroll',
    `inner .app-shell__scroll must be the scroller (overflowY=${overflow.scrollOverflowY})`,
  )
}

async function main() {
  assert(
    existsSync(join(dist, 'app', 'index.html')),
    'Missing dist/app — run `npm run build` first',
  )

  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1')
    const filePath = safeFile(decodeURIComponent(url.pathname))
    if (!filePath) {
      res.writeHead(404).end('not found')
      return
    }
    res.writeHead(200, {
      'Content-Type': MIME[extname(filePath)] || 'application/octet-stream',
    })
    createReadStream(filePath).pipe(res)
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  const base = `http://127.0.0.1:${port}/app/`

  const browser = await chromium.launch({ headless: true })
  try {
    const viewports = [
      { width: 1440, height: 900 },
      { width: 844, height: 390 },
    ] as const

    for (const vp of viewports) {
      const page = await browser.newPage({ viewport: vp })
      await page.goto(base, { waitUntil: 'networkidle' })
      await assertColumnLayout(page, vp.width, vp.height)

      const homeVisible =
        (await page.locator('.calendar, .screen').count()) > 0 ||
        (await page.getByText('¿Eres el negocio? Entrar').count()) > 0
      assert(homeVisible, `${vp.width}x${vp.height}: expected app home calendar UI`)

      await prepareScrollableColumn(page)
      await assertOverlaysStayPinned(page, `${vp.width}x${vp.height}`)
      await page.close()
      console.log(
        `ok: ${vp.width}×${vp.height} column scroll keeps sheet pinned and language in flow`,
      )
    }
  } finally {
    await browser.close()
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    )
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
