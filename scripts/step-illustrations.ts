/**
 * Local-only: generate Cómo funciona step WebPs (portrait screen art).
 * NOT part of the Vercel build.
 *
 *   npx tsx scripts/step-illustrations.ts
 *
 * Output is screen content only (390×844). Landing CSS wraps it in the
 * same `.phone` bezel used by feature frames.
 */
import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const outDir = resolve('public/landing')
mkdirSync(outDir, { recursive: true })

/** Same aspect as `.phone__screen` / feature frames. */
const W = 390
const H = 844

const font400 = readFileSync(
  resolve('node_modules/@fontsource/outfit/files/outfit-latin-400-normal.woff2'),
).toString('base64')
const font700 = readFileSync(
  resolve('node_modules/@fontsource/outfit/files/outfit-latin-700-normal.woff2'),
).toString('base64')

const faces = `
@font-face{font-family:'Outfit';font-weight:400;src:url('data:font/woff2;base64,${font400}')}
@font-face{font-family:'Outfit';font-weight:700;src:url('data:font/woff2;base64,${font700}')}
*{box-sizing:border-box}
body{margin:0;width:${W}px;height:${H}px;font-family:Outfit,sans-serif;color:#173a6b;overflow:hidden}
`

type Scene = { file: string; html: string }

const scenes: Scene[] = [
  {
    file: 'step-config.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{background:linear-gradient(180deg,#fff 0%,#eef2f7 100%);padding:28px 22px}
.h{font-weight:700;font-size:22px;margin:0 0 6px}
.sub{font-size:13px;color:#5a6b7d;margin:0 0 22px}
.block{background:#fff;border:1px solid #e4e9f0;border-radius:16px;padding:14px 16px;margin:0 0 12px;
box-shadow:0 10px 24px #173a6b10}
.block .k{font-size:11px;color:#5a6b7d;margin-bottom:8px}
.row{display:flex;gap:8px;flex-wrap:wrap}
.chip{padding:8px 12px;border-radius:999px;background:#f6e4c8;border:1px solid #e4c48d;font-size:12px;font-weight:700}
.chip.muted{background:#f8fafc;border-color:#e4e9f0;font-weight:500;color:#5a6b7d}
.bar{height:10px;border-radius:999px;background:#eef2f7;margin-top:14px}
.bar span{display:block;height:100%;width:68%;border-radius:999px;background:#297ac9}
</style></head><body>
  <p class="h">Tu negocio</p>
  <p class="sub">Ajustes · setup</p>
  <div class="block"><div class="k">Horarios</div><div class="row"><span class="chip">L–V</span><span class="chip muted">09–20</span></div></div>
  <div class="block"><div class="k">Equipo</div><div class="row"><span class="chip">3 pros</span><span class="chip muted">Activos</span></div></div>
  <div class="block"><div class="k">Tipos de cita</div><div class="row"><span class="chip">45 €</span><span class="chip muted">45 min</span></div>
  <div class="bar"><span></span></div></div>
</body></html>`,
  },
  {
    file: 'step-enlace.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{background:radial-gradient(80% 50% at 50% 0%,#297ac922,transparent 55%),linear-gradient(180deg,#f8f5f0,#eef2f7);
padding:36px 22px;display:flex;flex-direction:column;gap:18px}
.label{font-size:12px;color:#5a6b7d}
.card{background:#fff;border:1px solid #e4e9f0;border-radius:18px;padding:18px;box-shadow:0 14px 32px #173a6b14}
.link{font-weight:700;font-size:17px;color:#297ac9;word-break:break-all;margin-top:6px}
.actions{display:flex;gap:10px;margin-top:14px}
.btn{padding:11px 14px;border-radius:12px;font-weight:700;font-size:13px}
.btn.pri{background:#a8641a;color:#fff}.btn.sec{background:#f6e4c8;color:#173a6b}
.qr{width:170px;height:170px;margin:8px auto 0;border-radius:18px;background:#fff;border:1px solid #e4e9f0;
box-shadow:0 14px 32px #173a6b14;display:grid;place-items:center;padding:18px}
.qr-inner{width:100%;height:100%;background:
linear-gradient(#173a6b,#173a6b) 0 0/28% 28%,linear-gradient(#173a6b,#173a6b) 100% 0/28% 28%,
linear-gradient(#173a6b,#173a6b) 0 100%/28% 28%,
repeating-linear-gradient(90deg,#173a6b 0 8px,transparent 8px 16px) 20% 45%/60% 8px,
repeating-linear-gradient(#173a6b 0 8px,transparent 8px 16px) 45% 20%/8px 60%;
background-repeat:no-repeat;border-radius:8px}
.badge{margin-top:auto;align-self:center;background:#173a6b;color:#fff;border-radius:999px;padding:12px 16px;font-weight:700;font-size:13px}
</style></head><body>
  <div class="card">
    <div class="label">Enlace de reserva</div>
    <div class="link">gofio.app/reserva/alisio</div>
    <div class="actions"><span class="btn pri">Copiar</span><span class="btn sec">QR</span></div>
  </div>
  <div class="qr"><div class="qr-inner"></div></div>
  <div class="badge">Compártelo donde quieras</div>
</body></html>`,
  },
  {
    file: 'step-hueco.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{background:radial-gradient(70% 40% at 50% 100%,#de923433,transparent 55%),linear-gradient(180deg,#fff,#e8eef6);
padding:28px 20px;display:flex;flex-direction:column;gap:14px}
.h{font-weight:700;font-size:20px;margin:0}
.cal{background:#fff;border-radius:16px;border:1px solid #e4e9f0;padding:14px;flex:1;min-height:0}
.month{font-size:13px;color:#5a6b7d;margin-bottom:10px}
.days{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.d{aspect-ratio:1;border-radius:10px;background:#f1f5f9;font-size:12px;display:grid;place-items:center;color:#5a6b7d}
.d.on{background:#de9234;color:#fff;font-weight:700}
.slots{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.s{height:40px;border-radius:999px;border:1px solid #e4e9f0;background:#fff;font-size:13px;display:grid;place-items:center}
.s.pick{background:#f6e4c8;border-color:#e4c48d;font-weight:700}
.hint{text-align:center;font-size:13px;color:#5a6b7d;margin-top:4px}
</style></head><body>
  <p class="h">Elige día y hora</p>
  <div class="cal">
    <div class="month">diciembre</div>
    <div class="days">
      ${Array.from({ length: 21 }, (_, i) => `<div class="d${i === 11 ? ' on' : ''}">${i + 1}</div>`).join('')}
    </div>
  </div>
  <div class="slots"><div class="s">09:00</div><div class="s pick">10:00</div><div class="s">11:00</div><div class="s">12:00</div></div>
  <div class="hint">Disponibilidad real</div>
</body></html>`,
  },
  {
    file: 'step-recordatorio.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{background:#ece5dd;display:flex;flex-direction:column}
.head{background:#075e54;color:#fff;padding:22px 18px 16px;font-weight:700;font-size:16px}
.chat{padding:18px;display:flex;flex-direction:column;gap:12px;flex:1}
.bubble{align-self:flex-start;max-width:92%;background:#fff;border-radius:14px;padding:14px;font-size:14px;line-height:1.45;
box-shadow:0 1px 2px #0001}
.bubble strong{color:#173a6b}
.chip{margin-top:10px;display:inline-block;background:#fff7eb;border:1px solid #f0d3a8;border-radius:8px;padding:7px 10px;font-size:13px}
.meta{margin-top:8px;font-size:11px;color:#667;text-align:right}
.foot{padding:16px 18px 28px;display:grid;place-items:center}
.pill{background:#0f7a4c;color:#fff;border-radius:999px;padding:12px 18px;font-weight:700;font-size:14px;
box-shadow:0 12px 24px #0f7a4c44}
</style></head><body>
  <div class="head">Fisioterapia Alisio</div>
  <div class="chat">
    <div class="bubble">Hola, te recordamos tu cita de <strong>fisioterapia</strong>.
      <div class="chip">Mañana · 10:00</div>
      <div class="meta">WhatsApp · 09:00</div>
    </div>
  </div>
  <div class="foot"><div class="pill">Recordatorio enviado</div></div>
</body></html>`,
  },
]

async function main() {
  const browser = await chromium.launch()
  const page = await browser.newPage({
    viewport: { width: W, height: H },
    deviceScaleFactor: 2,
  })
  for (const scene of scenes) {
    await page.setContent(scene.html, { waitUntil: 'networkidle' })
    await page.waitForTimeout(150)
    const png = await page.screenshot({ type: 'png' })
    await sharp(png).webp({ quality: 88 }).toFile(resolve(outDir, scene.file))
    console.log('wrote', scene.file)
  }
  await browser.close()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
