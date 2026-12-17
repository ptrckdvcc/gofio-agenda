/**
 * Local-only: generate Cómo funciona step WebPs from the live demo UI.
 * Simplified crops of real screens (setup, share link, booking, agenda).
 * NOT part of the Vercel build.
 *
 *   npx tsx scripts/step-illustrations.ts
 *
 * Output is screen content only (390×844). Landing CSS crops the top into
 * the step phone bezel (`.step__media`).
 *
 * Defaults to production demo sandbox (POST /api/demo/start). Override with:
 *   SCREENSHOT_BASE_URL=http://127.0.0.1:5173
 *   SCREENSHOT_TICKET=<existing demo JWT>
 */
import { chromium, type Page } from 'playwright'
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const outDir = resolve('public/landing')
mkdirSync(outDir, { recursive: true })

const WIDTH = 390
const HEIGHT = 844
const SCALE = 2

const base = (process.env.SCREENSHOT_BASE_URL || 'https://gofio-agenda.vercel.app').replace(
  /\/$/,
  '',
)

async function mintDemoTicket(): Promise<string> {
  if (process.env.SCREENSHOT_TICKET) return process.env.SCREENSHOT_TICKET
  const res = await fetch(`${base}/api/demo/start`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) {
    throw new Error(`demo/start failed: ${res.status} ${await res.text()}`)
  }
  const body = (await res.json()) as { ticket?: string }
  if (!body.ticket) throw new Error('demo/start missing ticket')
  return body.ticket
}

async function waitSettled(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 45_000 }).catch(() => {})
  await page.waitForTimeout(1100)
}

async function hideChrome(page: Page) {
  await page
    .addStyleTag({
      content: `
      .lang-switcher, .toast-host, .demo-banner {
        display: none !important;
      }
    `,
    })
    .catch(() => {})
}

async function saveWebp(page: Page, file: string) {
  const png = await page.screenshot({ type: 'png' })
  await sharp(png)
    .resize(WIDTH * SCALE, HEIGHT * SCALE, { fit: 'cover' })
    .webp({ quality: 86 })
    .toFile(resolve(outDir, file))
  console.log('wrote', file)
}

async function openOwner(page: Page, ticket: string) {
  await page.goto(`${base}/demo/negocio#ticket=${encodeURIComponent(ticket)}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  })
  await waitSettled(page)
  await hideChrome(page)
}

async function openSettings(page: Page) {
  const settingsBtn = page.getByRole('button', { name: /ajustes|settings/i }).first()
  if (await settingsBtn.count()) {
    await settingsBtn.click()
  } else {
    await page.locator('button').filter({ hasText: /ajustes/i }).first().click({ timeout: 10_000 })
  }
  await waitSettled(page)
  await hideChrome(page)
}

async function openHubItem(page: Page, label: RegExp) {
  const item = page.locator('.settings-hub__item').filter({ hasText: label }).first()
  await item.click({ timeout: 15_000 })
  await waitSettled(page)
  await hideChrome(page)
}

async function main() {
  const ticket = await mintDemoTicket()
  console.log(`using demo ticket (${ticket.slice(0, 12)}…) against ${base}`)

  const browser = await chromium.launch()
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: SCALE,
  })

  // 1) Setup — Ajustes hub (horarios / equipo / tipos)
  console.log('capturing setup (ajustes hub)…')
  await openOwner(page, ticket)
  await openSettings(page)
  await saveWebp(page, 'step-config.webp')

  // 2) Share link — Negocio panel with booking link + QR
  console.log('capturing share link (negocio)…')
  await openHubItem(page, /negocio|business/i)
  const linkHeading = page.getByRole('heading', { name: /enlace|booking link/i }).first()
  if (await linkHeading.count()) {
    await linkHeading.scrollIntoViewIfNeeded()
    await page.waitForTimeout(400)
  }
  await hideChrome(page)
  await saveWebp(page, 'step-enlace.webp')

  // 3) Booking — customer picks a slot
  console.log('capturing booking (cliente)…')
  await page.goto(`${base}/demo/cliente#ticket=${encodeURIComponent(ticket)}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  })
  await waitSettled(page)
  await hideChrome(page)
  await saveWebp(page, 'step-hueco.webp')

  // 4) Agenda — owner day view
  console.log('capturing agenda (negocio)…')
  await openOwner(page, ticket)
  await saveWebp(page, 'step-agenda.webp')

  await browser.close()
  console.log('Done. Step WebPs in public/landing/.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
