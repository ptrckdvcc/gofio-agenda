/**
 * Local-only: generate ¿Te suena? carousel illustration WebPs.
 * NOT part of the Vercel build.
 *
 *   npx tsx scripts/pain-illustrations.ts
 */
import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const outDir = resolve('public/landing')
mkdirSync(outDir, { recursive: true })

const W = 720
const H = 480

const font400 = readFileSync(
  resolve('node_modules/@fontsource/outfit/files/outfit-latin-400-normal.woff2'),
).toString('base64')
const font700 = readFileSync(
  resolve('node_modules/@fontsource/outfit/files/outfit-latin-700-normal.woff2'),
).toString('base64')

const faces = `
@font-face{font-family:'Outfit';font-weight:400;src:url('data:font/woff2;base64,${font400}')}
@font-face{font-family:'Outfit';font-weight:700;src:url('data:font/woff2;base64,${font700}')}
`

type Scene = { file: string; html: string }

const scenes: Scene[] = [
  {
    file: 'pain-telefono.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
*{box-sizing:border-box}body{margin:0;width:${W}px;height:${H}px;font-family:Outfit,sans-serif;
background:radial-gradient(80% 80% at 20% 10%,#de923455,transparent 55%),linear-gradient(160deg,#f7fafc,#e8eef6);
color:#173a6b;overflow:hidden}
.stage{position:relative;width:100%;height:100%;padding:36px}
.desk{position:absolute;inset:auto 0 0 0;height:42%;background:linear-gradient(180deg,#d7e0ea,#c5d0de)}
.phone{position:absolute;right:72px;bottom:88px;width:118px;height:210px;border-radius:22px;background:#111827;
padding:8px;box-shadow:0 24px 40px #173a6b33;transform:rotate(8deg)}
.phone .screen{height:100%;border-radius:16px;background:linear-gradient(180deg,#fff,#f3f6fa);display:grid;place-items:center}
.ring{width:54px;height:54px;border-radius:999px;background:#de9234;display:grid;place-items:center;color:#fff;font-size:28px;
animation:pulse 1.4s ease-in-out infinite}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
.person{position:absolute;left:64px;bottom:96px;width:150px;height:210px}
.head{width:56px;height:56px;border-radius:999px;background:#f0c48a;margin:0 auto 8px;border:3px solid #173a6b22}
.body{width:120px;height:140px;margin:0 auto;border-radius:28px 28px 18px 18px;background:#297ac9}
.badge{position:absolute;left:48px;top:48px;background:#fff;border:1px solid #e4e9f0;border-radius:999px;
padding:10px 16px;font-weight:700;box-shadow:0 12px 28px #173a6b18}
.waves{position:absolute;right:42px;top:120px;display:flex;gap:8px;align-items:flex-end}
.waves span{display:block;width:8px;border-radius:999px;background:#de9234;opacity:.75}
.waves span:nth-child(1){height:18px}.waves span:nth-child(2){height:30px}.waves span:nth-child(3){height:44px}
</style></head><body><div class="stage">
<div class="badge">¿Tienen hueco?</div>
<div class="waves"><span></span><span></span><span></span></div>
<div class="desk"></div>
<div class="person"><div class="head"></div><div class="body"></div></div>
<div class="phone"><div class="screen"><div class="ring">☎</div></div></div>
</div></body></html>`,
  },
  {
    file: 'pain-noshows.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
*{box-sizing:border-box}body{margin:0;width:${W}px;height:${H}px;font-family:Outfit,sans-serif;
background:radial-gradient(70% 60% at 80% 0%,#297ac933,transparent 50%),linear-gradient(180deg,#fff,#f4f1ea);
color:#173a6b;overflow:hidden}
.wrap{padding:40px}
.calendar{background:#fff;border:1px solid #e4e9f0;border-radius:24px;box-shadow:0 18px 40px #173a6b14;padding:22px}
.row{display:grid;grid-template-columns:88px 1fr 1fr 1fr;gap:10px;margin-top:12px}
.slot{height:72px;border-radius:14px;border:1px dashed #c9d3df;background:#f8fafc;display:grid;place-items:center;
font-size:13px;color:#5a6b7d}
.slot.busy{border-style:solid;background:#f6e4c8;border-color:#e4c48d;color:#173a6b;font-weight:700}
.slot.empty{background:#fff;border-color:#dc262655;color:#dc2626;font-weight:700}
.h{display:flex;justify-content:space-between;align-items:baseline}
.h strong{font-size:22px}.h span{color:#5a6b7d}
.chip{display:inline-block;margin-top:18px;background:#fff;border:1px solid #e4e9f0;border-radius:999px;padding:8px 14px;font-weight:700}
</style></head><body><div class="wrap">
<div class="calendar">
<div class="h"><strong>Hoy</strong><span>3 huecos · 1 vacío</span></div>
<div class="row">
  <div class="slot">09:00</div><div class="slot busy">Lucía</div><div class="slot busy">Ayoze</div><div class="slot empty">No-show</div>
</div>
<div class="row">
  <div class="slot">11:00</div><div class="slot busy">Jonay</div><div class="slot">Libre</div><div class="slot">Libre</div>
</div>
</div>
<div class="chip">Dinero y tiempo que no vuelven</div>
</div></body></html>`,
  },
  {
    file: 'pain-whatsapp.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
*{box-sizing:border-box}body{margin:0;width:${W}px;height:${H}px;font-family:Outfit,sans-serif;
background:linear-gradient(145deg,#ecf7f3,#e7eef8);color:#173a6b;overflow:hidden}
.stack{position:relative;height:100%;padding:36px}
.bubble{position:absolute;max-width:58%;background:#fff;border-radius:16px;padding:12px 14px;box-shadow:0 10px 24px #173a6b18;
font-size:14px;line-height:1.35;border:1px solid #e4e9f0}
.bubble b{color:#075e54}.bubble small{display:block;margin-top:6px;color:#5a6b7d;font-size:11px}
.b1{left:36px;top:56px}.b2{right:40px;top:140px;background:#dcf8c6}.b3{left:52px;top:230px}
.b4{right:56px;top:320px;background:#dcf8c6}.b5{left:70px;bottom:48px;opacity:.7}
.tag{position:absolute;right:40px;top:40px;background:#de9234;color:#fff;font-weight:700;border-radius:999px;padding:8px 14px}
</style></head><body><div class="stack">
<div class="tag">+48 mensajes</div>
<div class="bubble b1"><b>Cliente</b><br/>¿Puedo el jueves a las 18?<small>08:12</small></div>
<div class="bubble b2"><b>Tú</b><br/>Mira, el viernes a las 10 sí<small>08:40</small></div>
<div class="bubble b3"><b>Otro cliente</b><br/>Confírmame si recibiste el audio<small>09:05</small></div>
<div class="bubble b4"><b>Tú</b><br/>Perdona, ¿de qué cita hablabas?<small>09:22</small></div>
<div class="bubble b5"><b>Grupo familia</b><br/>¿Quién trae el postre?<small>09:30</small></div>
</div></body></html>`,
  },
  {
    file: 'pain-gcal.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
*{box-sizing:border-box}body{margin:0;width:${W}px;height:${H}px;font-family:Outfit,sans-serif;
background:radial-gradient(55% 50% at 90% 10%,#297ac933,transparent 50%),linear-gradient(165deg,#f7fafc,#eef2f7);
color:#173a6b;overflow:hidden}
.cal{position:absolute;left:40px;top:44px;width:340px;height:360px;background:#fff;border:1px solid #e4e9f0;
border-radius:20px;box-shadow:0 18px 40px #173a6b14;padding:18px;transform:rotate(-2deg)}
.cal h1{margin:0 0 4px;font-size:18px;display:flex;align-items:center;gap:8px}
.cal h1 .g{width:18px;height:18px;border-radius:4px;background:conic-gradient(#ea4335 0 25%,#fbbc04 0 50%,#34a853 0 75%,#4285f4 0)}
.cal .sub{color:#5a6b7d;font-size:12px;margin-bottom:14px}
.days{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;font-size:11px;color:#5a6b7d;margin-bottom:8px;text-align:center}
.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.cell{height:36px;border-radius:8px;background:#f8fafc;border:1px solid #e8edf3;font-size:12px;display:grid;place-items:center}
.cell.busy{background:#d2e3fc;border-color:#aecbfa;font-weight:700}
.cell.clash{background:#fce8e6;border-color:#f5c2bd;color:#c5221f;font-weight:700}
.wa{position:absolute;right:36px;top:96px;width:250px;background:#fff;border:1px solid #e4e9f0;border-radius:18px;
box-shadow:0 18px 40px #173a6b14;padding:14px;transform:rotate(3deg)}
.wa .head{font-weight:700;font-size:13px;margin-bottom:8px;color:#075e54}
.wa .msg{background:#dcf8c6;border-radius:12px;padding:10px;font-size:13px;line-height:1.35;margin-bottom:8px}
.wa .msg.alt{background:#f1f3f4}
.badge{position:absolute;right:48px;bottom:48px;background:#dc2626;color:#fff;border-radius:999px;padding:10px 16px;font-weight:700;
box-shadow:0 12px 24px #dc262633}
</style></head><body>
<div class="cal">
  <h1><span class="g" aria-hidden="true"></span>Google Calendar</h1>
  <div class="sub">jueves · dos eventos a la misma hora</div>
  <div class="days"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
  <div class="grid">
    ${Array.from({ length: 28 }, (_, i) => {
      const n = i + 1
      const cls = n === 10 ? 'clash' : [3, 7, 14, 18].includes(n) ? 'busy' : ''
      return `<div class="cell ${cls}">${n}</div>`
    }).join('')}
  </div>
</div>
<div class="wa">
  <div class="head">WhatsApp · Cliente</div>
  <div class="msg">¿Me guardas el jueves a las 10?</div>
  <div class="msg alt">En Calendar ya hay otra cita…</div>
</div>
<div class="badge">Doble reserva</div>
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
    await page.waitForTimeout(200)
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
