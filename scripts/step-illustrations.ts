/**
 * Local-only: generate Cómo funciona step WebPs.
 * NOT part of the Vercel build.
 *
 *   npx tsx scripts/step-illustrations.ts
 */
import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const outDir = resolve('public/landing')
mkdirSync(outDir, { recursive: true })

const W = 720
const H = 420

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
body{background:radial-gradient(70% 60% at 15% 0%,#de923444,transparent 55%),linear-gradient(165deg,#fff,#eef2f7)}
.panel{position:absolute;left:48px;top:48px;width:300px;background:#fff;border:1px solid #e4e9f0;border-radius:20px;
box-shadow:0 18px 40px #173a6b14;padding:18px}
.panel h1{margin:0 0 12px;font-size:18px}
.row{display:flex;gap:8px;margin:10px 0;align-items:center}
.chip{padding:8px 12px;border-radius:999px;background:#f6e4c8;border:1px solid #e4c48d;font-size:12px;font-weight:700}
.chip.muted{background:#f8fafc;border-color:#e4e9f0;font-weight:500;color:#5a6b7d}
.bar{height:10px;border-radius:999px;background:#eef2f7;margin-top:8px}
.bar span{display:block;height:100%;width:68%;border-radius:999px;background:#297ac9}
.phone{position:absolute;right:70px;top:36px;width:150px;height:300px;border-radius:28px;background:#111827;padding:10px;
box-shadow:0 24px 40px #173a6b33;transform:rotate(6deg)}
.screen{height:100%;border-radius:20px;background:linear-gradient(180deg,#fff,#f6f8fb);padding:14px}
.screen .t{font-weight:700;font-size:13px;margin-bottom:10px}
.screen .line{height:28px;border-radius:10px;background:#f6e4c8;margin:8px 0}
.screen .line.b{background:#d2e3fc;width:78%}
</style></head><body>
<div class="panel">
  <h1>Tu negocio</h1>
  <div class="row"><span class="chip">Horarios</span><span class="chip muted">L–V</span></div>
  <div class="row"><span class="chip">Equipo</span><span class="chip muted">3 pros</span></div>
  <div class="row"><span class="chip">Tipos</span><span class="chip muted">45 €</span></div>
  <div class="bar"><span></span></div>
</div>
<div class="phone"><div class="screen"><div class="t">Ajustes</div><div class="line"></div><div class="line b"></div><div class="line"></div></div></div>
</body></html>`,
  },
  {
    file: 'step-enlace.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{background:radial-gradient(60% 50% at 85% 20%,#297ac933,transparent 50%),linear-gradient(180deg,#f8f5f0,#eef2f7)}
.card{position:absolute;left:56px;top:70px;width:380px;background:#fff;border:1px solid #e4e9f0;border-radius:22px;
box-shadow:0 18px 40px #173a6b14;padding:22px}
.card .label{font-size:12px;color:#5a6b7d;margin-bottom:8px}
.link{font-weight:700;font-size:18px;color:#297ac9;word-break:break-all}
.actions{display:flex;gap:10px;margin-top:16px}
.btn{padding:10px 14px;border-radius:12px;font-weight:700;font-size:13px}
.btn.pri{background:#a8641a;color:#fff}.btn.sec{background:#f6e4c8;color:#173a6b}
.qr{position:absolute;right:64px;top:88px;width:160px;height:160px;border-radius:18px;background:#fff;border:1px solid #e4e9f0;
box-shadow:0 18px 40px #173a6b14;display:grid;place-items:center;padding:16px}
.qr-inner{width:100%;height:100%;background:
linear-gradient(#173a6b,#173a6b) 0 0/28% 28%,linear-gradient(#173a6b,#173a6b) 100% 0/28% 28%,
linear-gradient(#173a6b,#173a6b) 0 100%/28% 28%,
repeating-linear-gradient(90deg,#173a6b 0 8px,transparent 8px 16px) 20% 45%/60% 8px,
repeating-linear-gradient(#173a6b 0 8px,transparent 8px 16px) 45% 20%/8px 60%;
background-repeat:no-repeat;border-radius:8px}
.badge{position:absolute;left:72px;bottom:48px;background:#173a6b;color:#fff;border-radius:999px;padding:10px 16px;font-weight:700}
</style></head><body>
<div class="card">
  <div class="label">Enlace de reserva</div>
  <div class="link">gofio.app/reserva/alisio</div>
  <div class="actions"><span class="btn pri">Copiar enlace</span><span class="btn sec">QR</span></div>
</div>
<div class="qr"><div class="qr-inner"></div></div>
<div class="badge">Compártelo donde quieras</div>
</body></html>`,
  },
  {
    file: 'step-hueco.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{background:radial-gradient(55% 55% at 20% 90%,#de923433,transparent 50%),linear-gradient(160deg,#fff,#e8eef6)}
.phone{position:absolute;left:50%;top:28px;transform:translateX(-50%);width:220px;height:360px;border-radius:32px;background:#111827;
padding:12px;box-shadow:0 24px 48px #173a6b33}
.screen{height:100%;border-radius:24px;background:#f8f5f0;padding:14px;display:flex;flex-direction:column;gap:10px}
.h{font-weight:700;font-size:14px}
.cal{background:#fff;border-radius:14px;border:1px solid #e4e9f0;padding:10px;flex:1}
.days{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:8px}
.d{height:22px;border-radius:7px;background:#f1f5f9;font-size:10px;display:grid;place-items:center;color:#5a6b7d}
.d.on{background:#de9234;color:#fff;font-weight:700}
.slots{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.s{height:28px;border-radius:999px;border:1px solid #e4e9f0;background:#fff;font-size:11px;display:grid;place-items:center}
.s.pick{background:#f6e4c8;border-color:#e4c48d;font-weight:700}
.hand{position:absolute;right:98px;bottom:36px;width:64px;height:64px;border-radius:999px;background:#de9234;color:#fff;
display:grid;place-items:center;font-size:28px;box-shadow:0 12px 24px #de923455}
</style></head><body>
<div class="phone"><div class="screen">
  <div class="h">Elige día y hora</div>
  <div class="cal">
    <div style="font-size:12px;color:#5a6b7d">diciembre</div>
    <div class="days">
      ${Array.from({ length: 14 }, (_, i) => `<div class="d${i === 9 ? ' on' : ''}">${i + 1}</div>`).join('')}
    </div>
  </div>
  <div class="slots"><div class="s">09:00</div><div class="s pick">10:00</div><div class="s">11:00</div><div class="s">12:00</div></div>
</div></div>
<div class="hand">👆</div>
</body></html>`,
  },
  {
    file: 'step-recordatorio.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{background:linear-gradient(145deg,#ecf7f3,#eef2f7)}
.phone{position:absolute;left:50%;top:24px;transform:translateX(-50%);width:240px;height:370px;border-radius:32px;background:#111827;
padding:12px;box-shadow:0 24px 48px #173a6b33}
.screen{height:100%;border-radius:24px;overflow:hidden;background:#ece5dd;display:flex;flex-direction:column}
.head{background:#075e54;color:#fff;padding:14px;font-weight:700;font-size:14px}
.chat{padding:16px;display:flex;flex-direction:column;gap:10px;flex:1}
.bubble{align-self:flex-start;max-width:90%;background:#fff;border-radius:12px;padding:12px;font-size:13px;line-height:1.4;
box-shadow:0 1px 2px #0001}
.bubble strong{color:#173a6b}
.chip{margin-top:8px;display:inline-block;background:#fff7eb;border:1px solid #f0d3a8;border-radius:8px;padding:6px 8px;font-size:12px}
.meta{margin-top:6px;font-size:10px;color:#667;text-align:right}
.pill{position:absolute;bottom:42px;left:50%;transform:translateX(-50%);background:#0f7a4c;color:#fff;border-radius:999px;
padding:10px 16px;font-weight:700;box-shadow:0 12px 24px #0f7a4c44}
</style></head><body>
<div class="phone"><div class="screen">
  <div class="head">Fisioterapia Alisio</div>
  <div class="chat">
    <div class="bubble">Hola, te recordamos tu cita de <strong>fisioterapia</strong>.
      <div class="chip">Mañana · 10:00</div>
      <div class="meta">WhatsApp · 09:00</div>
    </div>
  </div>
</div></div>
<div class="pill">Recordatorio enviado</div>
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
