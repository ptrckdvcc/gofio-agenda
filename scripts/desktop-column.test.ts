/**
 * Asserts desktop (1440×900) shows the app in the phone column — never the old
 * «Ábrelo en el móvil» block screen.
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
import { chromium } from 'playwright'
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
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    })
    await page.goto(base, { waitUntil: 'networkidle' })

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
      Math.abs(box.height - 900) < 2,
      `Expected column full viewport height ~900, got ${box.height}`,
    )
    assert(
      Math.abs(box.x + box.width / 2 - 720) < 2,
      `Expected centered column, midX=${box.x + box.width / 2}`,
    )

    const loginVisible =
      (await page.getByText('Acceso negocio').count()) > 0 ||
      (await page.locator('.login, .screen').count()) > 0
    assert(loginVisible, 'Expected app login UI inside the column')

    console.log(
      `ok: 1440×900 renders app in centered ${APP_COLUMN_MAX_PX}px column (no block)`,
    )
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
