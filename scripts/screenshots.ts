/**
 * Local-only screenshot helper for landing phone mockups.
 * NOT part of the Vercel build. Requires Playwright browsers + sharp.
 *
 *   npx playwright install chromium
 *   npx tsx scripts/screenshots.ts
 *
 * Defaults to production demo sandbox (POST /api/demo/start). Override with:
 *   SCREENSHOT_BASE_URL=http://127.0.0.1:5173
 *   SCREENSHOT_TICKET=<existing demo JWT>   # skip minting a new sandbox
 */
import { chromium, type Page } from 'playwright'
import sharp from 'sharp'
import { mkdirSync, readFileSync } from 'node:fs'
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
  await page.waitForTimeout(1200)
}

async function hideChromeChrome(page: Page) {
  // Language switcher / floating chrome can distract marketing crops.
  await page.addStyleTag({
    content: `
      .lang-switcher, .toast-host, .demo-banner {
        display: none !important;
      }
    `,
  }).catch(() => {})
}

async function saveWebp(page: Page, file: string) {
  const png = await page.screenshot({ type: 'png' })
  const webpPath = resolve(outDir, file)
  await sharp(png)
    .resize(WIDTH * SCALE, HEIGHT * SCALE, { fit: 'cover' })
    .webp({ quality: 86 })
    .toFile(webpPath)
  console.log(`wrote ${file}`)
}

/** Marketing-only WhatsApp reminder mock (feature has no dedicated in-app screen). */
async function captureReminderMock(page: Page) {
  // Local @fontsource files as data URIs — never Google Fonts (landing rule).
  const font400 = readFileSync(
    resolve('node_modules/@fontsource/outfit/files/outfit-latin-400-normal.woff2'),
  ).toString('base64')
  const font700 = readFileSync(
    resolve('node_modules/@fontsource/outfit/files/outfit-latin-700-normal.woff2'),
  ).toString('base64')
  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <style>
    @font-face {
      font-family: 'Outfit';
      font-weight: 400;
      src: url('data:font/woff2;base64,${font400}');
    }
    @font-face {
      font-family: 'Outfit';
      font-weight: 700;
      src: url('data:font/woff2;base64,${font700}');
    }
    :root {
      --brand: #DE9234;
      --dark: #173A6B;
      --blue: #297AC9;
      --wa: #075e54;
      --wa-chat: #ece5dd;
      --bubble: #dcf8c6;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Outfit, system-ui, sans-serif;
      width: ${WIDTH}px;
      height: ${HEIGHT}px;
      background: #fff;
      color: #111;
    }
    .status {
      height: 44px;
      padding: 12px 18px 0;
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      font-weight: 600;
      color: #111;
    }
    .header {
      background: var(--wa);
      color: #fff;
      padding: 10px 14px 12px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .avatar {
      width: 40px; height: 40px; border-radius: 999px;
      background: var(--brand); color: #fff;
      display: grid; place-items: center; font-weight: 700;
    }
    .header h1 { margin: 0; font-size: 16px; font-weight: 700; }
    .header p { margin: 2px 0 0; font-size: 12px; opacity: .85; }
    .chat {
      background: var(--wa-chat);
      height: calc(100% - 44px - 64px);
      padding: 18px 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .day {
      align-self: center;
      background: #ffffffcc;
      color: #555;
      font-size: 11px;
      padding: 4px 10px;
      border-radius: 999px;
    }
    .bubble {
      align-self: flex-start;
      max-width: 86%;
      background: #fff;
      border-radius: 10px 10px 10px 2px;
      padding: 10px 12px;
      box-shadow: 0 1px 1px #0001;
      font-size: 14px;
      line-height: 1.45;
      color: #122;
    }
    .bubble strong { color: var(--dark); }
    .bubble .meta {
      margin-top: 8px;
      font-size: 11px;
      color: #667;
      text-align: right;
    }
    .chip {
      display: inline-block;
      margin-top: 8px;
      background: #fff7eb;
      border: 1px solid #f0d3a8;
      color: var(--dark);
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <div class="status"><span>9:41</span><span>5G ▮▮▮</span></div>
  <header class="header">
    <div class="avatar">FA</div>
    <div>
      <h1>Fisioterapia Alisio</h1>
      <p>en línea</p>
    </div>
  </header>
  <main class="chat">
    <div class="day">Hoy</div>
    <div class="bubble">
      Hola Lucía, te recordamos tu cita de <strong>fisioterapia</strong>.
      <div class="chip">Mañana · 10:00 · con Ana</div>
      <div class="meta">WhatsApp · 09:00</div>
    </div>
    <div class="bubble">
      Si necesitas cambiarla, responde a este mensaje o usa tu enlace de reserva.
      <div class="meta">SMS · 09:00</div>
    </div>
  </main>
</body>
</html>`
  await page.setContent(html, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  await saveWebp(page, 'feature-reminders.webp')
}

async function openSettingsBookings(page: Page) {
  // Owner home → Ajustes → Reservas (tipos de cita).
  const settingsBtn = page.getByRole('button', { name: /ajustes|settings/i }).first()
  if (await settingsBtn.count()) {
    await settingsBtn.click()
    await waitSettled(page)
  } else {
    // Fallback: gear / aria in Spanish UI.
    const alt = page.locator('button').filter({ hasText: /ajustes/i }).first()
    await alt.click({ timeout: 10_000 })
    await waitSettled(page)
  }

  const bookings = page
    .locator('.settings-hub__item')
    .filter({ hasText: /reservas|bookings|tipos/i })
    .first()
  await bookings.click({ timeout: 15_000 })
  await waitSettled(page)
  // Scroll types into view if needed.
  const typesHeading = page.getByRole('heading', { name: /tipos|types|servicios/i }).first()
  if (await typesHeading.count()) {
    await typesHeading.scrollIntoViewIfNeeded()
    await page.waitForTimeout(400)
  }
}

async function main() {
  const ticket = await mintDemoTicket()
  console.log(`using demo ticket (${ticket.slice(0, 12)}…) against ${base}`)

  const browser = await chromium.launch()
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: SCALE,
  })

  // 1) Customer booking
  console.log('capturing customer booking…')
  await page.goto(`${base}/demo/cliente#ticket=${encodeURIComponent(ticket)}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  })
  await waitSettled(page)
  await hideChromeChrome(page)
  // Prefer calendar / booking UI once past any splash.
  await page.waitForSelector('body', { timeout: 30_000 })
  await saveWebp(page, 'feature-booking.webp')

  // 2) Owner agenda
  console.log('capturing owner agenda…')
  await page.goto(`${base}/demo/negocio#ticket=${encodeURIComponent(ticket)}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  })
  await waitSettled(page)
  await hideChromeChrome(page)
  await saveWebp(page, 'feature-agenda.webp')

  // 3) Appointment types (settings → bookings)
  console.log('capturing appointment types…')
  try {
    await openSettingsBookings(page)
    await hideChromeChrome(page)
    await saveWebp(page, 'feature-types.webp')
  } catch (err) {
    console.warn(
      'types capture failed, keeping previous file:',
      err instanceof Error ? err.message : err,
    )
  }

  // 4) Reminder mock (marketing)
  console.log('capturing reminder mock…')
  await captureReminderMock(page)

  // Optional OG image from booking crop (keep existing og.webp unless missing intent).
  await browser.close()
  console.log('Done. WebPs in public/landing/.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
