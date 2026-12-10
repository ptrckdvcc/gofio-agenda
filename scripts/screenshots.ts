/**
 * Local-only screenshot helper for landing phone mockups.
 * NOT part of the Vercel build. Requires Playwright browsers + local demo.
 *
 *   npx playwright install chromium
 *   npx tsx scripts/screenshots.ts
 *
 * Until Fase 2 demo sandbox exists, keep WebP placeholders in public/landing/.
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const outDir = resolve('public/landing')
mkdirSync(outDir, { recursive: true })

const base = process.env.SCREENSHOT_BASE_URL || 'http://127.0.0.1:5173'
const targets = [
  { path: '/reserva/studio-teal', file: 'feature-booking.png', note: 'customer booking' },
  { path: '/app/', file: 'feature-agenda.png', note: 'owner login/agenda' },
]

async function main() {
  const browser = await chromium.launch()
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  })
  for (const target of targets) {
    const url = `${base}${target.path}`
    console.log(`capturing ${target.note}: ${url}`)
    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 30_000 })
      await page.screenshot({
        path: resolve(outDir, target.file),
        type: 'png',
      })
    } catch (err) {
      console.warn(`skip ${target.file}:`, err instanceof Error ? err.message : err)
    }
  }
  await browser.close()
  console.log('Done. Convert PNGs to WebP manually or with sharp if needed.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
