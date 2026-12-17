/**
 * Local-only: generate ¿Te suena? carousel illustration WebPs.
 * NOT part of the Vercel build.
 *
 *   npx tsx scripts/pain-illustrations.ts
 *
 * Output is portrait screen content only (390×844). Landing CSS wraps it in
 * the same phone bezel used by feature / step frames — no landscape squash.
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

const gcalCells = Array.from({ length: 28 }, (_, i) => {
  const n = i + 1
  const cls = n === 10 ? 'clash' : [3, 7, 14, 18, 22].includes(n) ? 'busy' : ''
  return `<div class="cell ${cls}">${n}</div>`
}).join('')

const scenes: Scene[] = [
  {
    file: 'pain-telefono.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{margin:0;width:${W}px;height:${H}px;font-family:Outfit,sans-serif;color:#fff;overflow:hidden;
background:
  radial-gradient(120% 80% at 50% 20%,#3d5a80aa,transparent 55%),
  linear-gradient(180deg,#1a2740 0%,#0f172a 55%,#0b1220 100%);
display:flex;flex-direction:column;align-items:center;padding:48px 28px 56px;box-sizing:border-box}
.status{width:100%;display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:600;opacity:.9;margin-bottom:56px}
.status .dots{display:flex;gap:4px}.status .dots i{width:6px;height:6px;border-radius:999px;background:#fff;opacity:.75}
.hint{font-size:15px;letter-spacing:.02em;opacity:.85;margin-bottom:28px}
.avatar{width:118px;height:118px;border-radius:999px;background:linear-gradient(145deg,#de9234,#a8641a);
display:grid;place-items:center;font-size:44px;font-weight:700;box-shadow:0 18px 40px #0006;margin-bottom:22px}
.name{font-size:30px;font-weight:700;letter-spacing:-.02em;margin:0 0 8px;text-align:center}
.sub{font-size:15px;opacity:.75;margin:0 0 8px}
.msg{margin-top:18px;max-width:280px;text-align:center;font-size:14px;line-height:1.4;opacity:.9;
background:#ffffff14;border:1px solid #ffffff22;border-radius:16px;padding:12px 16px}
.spacer{flex:1}
.actions{width:100%;display:flex;justify-content:space-around;align-items:flex-start;padding:0 12px 8px}
.action{display:flex;flex-direction:column;align-items:center;gap:10px;font-size:13px;opacity:.95}
.btn{width:72px;height:72px;border-radius:999px;display:grid;place-items:center;font-size:28px;box-shadow:0 12px 28px #0005}
.btn.decline{background:#ff3b30;transform:rotate(135deg)}
.btn.accept{background:#34c759}
.label{font-weight:600}
</style></head><body>
<div class="status"><span>9:41</span><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></div>
<div class="hint">Llamada entrante…</div>
<div class="avatar">M</div>
<div class="name">María López</div>
<div class="sub">móvil · Canarias</div>
<div class="msg">«¿Tienen hueco esta tarde?»</div>
<div class="spacer"></div>
<div class="actions">
  <div class="action"><div class="btn decline">📞</div><span class="label">Rechazar</span></div>
  <div class="action"><div class="btn accept">📞</div><span class="label">Aceptar</span></div>
</div>
</body></html>`,
  },
  {
    file: 'pain-noshows.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{background:linear-gradient(180deg,#fff,#eef2f7);padding:16px 14px 14px;display:flex;flex-direction:column;gap:10px}
.h{display:flex;justify-content:space-between;align-items:baseline;flex:0 0 auto}
.h strong{font-size:22px}.h span{color:#5a6b7d;font-size:12px}
.calendar{flex:1;background:#fff;border:1px solid #e4e9f0;border-radius:18px;box-shadow:0 12px 28px #173a6b12;
padding:10px 10px;display:flex;flex-direction:column;gap:7px;min-height:0}
.row{display:grid;grid-template-columns:52px 1fr 1fr 1fr;gap:6px;flex:1;min-height:0}
.slot{border-radius:10px;border:1px dashed #c9d3df;background:#f8fafc;display:grid;place-items:center;
font-size:11px;color:#5a6b7d;text-align:center;padding:4px;min-height:0}
.slot.time{border-style:solid;background:#eef2f7;border-color:#e4e9f0;font-weight:700;color:#173a6b;font-size:11px}
.slot.busy{border-style:solid;background:#f6e4c8;border-color:#e4c48d;color:#173a6b;font-weight:700}
.slot.empty{background:#fff;border-color:#dc262655;color:#dc2626;font-weight:700;border-style:solid}
.chip{align-self:center;flex:0 0 auto;background:#fff;border:1px solid #e4e9f0;border-radius:999px;padding:10px 16px;font-weight:700;font-size:13px}
</style></head><body>
<div class="h"><strong>Hoy</strong><span>Mayoría libre · 2 no-shows</span></div>
<div class="calendar">
  <div class="row">
    <div class="slot time">09:00</div><div class="slot busy">Lucía</div><div class="slot">Libre</div><div class="slot">Libre</div>
  </div>
  <div class="row">
    <div class="slot time">10:00</div><div class="slot">Libre</div><div class="slot">Libre</div><div class="slot empty">No-show</div>
  </div>
  <div class="row">
    <div class="slot time">11:00</div><div class="slot busy">Jonay</div><div class="slot">Libre</div><div class="slot">Libre</div>
  </div>
  <div class="row">
    <div class="slot time">12:00</div><div class="slot">Libre</div><div class="slot">Libre</div><div class="slot">Libre</div>
  </div>
  <div class="row">
    <div class="slot time">13:00</div><div class="slot">Libre</div><div class="slot busy">Ayoze</div><div class="slot">Libre</div>
  </div>
  <div class="row">
    <div class="slot time">16:00</div><div class="slot">Libre</div><div class="slot">Libre</div><div class="slot busy">Nerea</div>
  </div>
  <div class="row">
    <div class="slot time">17:00</div><div class="slot">Libre</div><div class="slot empty">Vacío</div><div class="slot">Libre</div>
  </div>
  <div class="row">
    <div class="slot time">18:00</div><div class="slot">Libre</div><div class="slot">Libre</div><div class="slot busy">Pablo</div>
  </div>
  <div class="row">
    <div class="slot time">19:00</div><div class="slot empty">No-show</div><div class="slot">Libre</div><div class="slot">Libre</div>
  </div>
</div>
<div class="chip">Dinero y tiempo que no vuelven</div>
</body></html>`,
  },
  {
    file: 'pain-whatsapp.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{background:linear-gradient(180deg,#ecf7f3,#e7eef8);display:flex;flex-direction:column}
.screen{flex:1;background:#ece5dd;display:flex;flex-direction:column;min-height:0}
.head{background:#075e54;color:#fff;padding:22px 18px 16px;font-weight:700;font-size:17px;display:flex;
justify-content:space-between;align-items:center}
.tag{background:#de9234;border-radius:999px;padding:5px 10px;font-size:12px}
.chat{padding:18px 16px;display:flex;flex-direction:column;gap:12px;flex:1}
.bubble{max-width:90%;background:#fff;border-radius:14px;padding:12px 14px;font-size:14px;line-height:1.4;box-shadow:0 1px 2px #0001}
.bubble.me{align-self:flex-end;background:#dcf8c6}
.bubble b{color:#075e54}.bubble small{display:block;margin-top:6px;color:#667;font-size:11px;text-align:right}
</style></head><body><div class="screen">
<div class="head"><span>WhatsApp</span><span class="tag">+48</span></div>
<div class="chat">
  <div class="bubble"><b>Cliente</b><br/>Hola, ¿podría ser el jueves a las 18? Si no, dime qué huecos tienes por la tarde de esa semana<small>08:12</small></div>
  <div class="bubble me"><b>Tú</b><br/>Viernes 10 sí<small>08:40</small></div>
  <div class="bubble"><b>Otro</b><br/>¿Audio?<small>09:05</small></div>
  <div class="bubble me"><b>Tú</b><br/>¿Qué cita?<small>09:22</small></div>
  <div class="bubble"><b>Cliente</b><br/>Al final el jueves no me va: me ha salido una reunión. ¿Me guardas viernes a las 12 o el lunes por la mañana?<small>10:01</small></div>
  <div class="bubble me"><b>Tú</b><br/>Viernes 12 ok<small>10:18</small></div>
  <div class="bubble"><b>Otro</b><br/>¿Sábado?<small>11:40</small></div>
</div>
</div></body></html>`,
  },
  {
    file: 'pain-gcal.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
body{background:linear-gradient(180deg,#f7fafc,#eef2f7);padding:16px 14px 18px;display:flex;flex-direction:column;gap:12px}
.cal{flex:1.15;background:#fff;border:1px solid #e4e9f0;border-radius:20px;box-shadow:0 14px 32px #173a6b14;
padding:14px 12px 12px;display:flex;flex-direction:column;min-height:0}
.cal h1{margin:0 0 4px;font-size:17px;display:flex;align-items:center;gap:8px}
.cal h1 .g{width:16px;height:16px;border-radius:4px;background:conic-gradient(#ea4335 0 25%,#fbbc04 0 50%,#34a853 0 75%,#4285f4 0);flex:0 0 auto}
.cal .sub{color:#5a6b7d;font-size:12px;margin-bottom:10px}
.days{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;font-size:11px;color:#5a6b7d;margin-bottom:6px;text-align:center}
.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;flex:1}
.cell{border-radius:8px;background:#f8fafc;border:1px solid #e8edf3;font-size:12px;display:grid;place-items:center;min-height:0}
.cell.busy{background:#d2e3fc;border-color:#aecbfa;font-weight:700}
.cell.clash{background:#fce8e6;border-color:#f5c2bd;color:#c5221f;font-weight:700}
.wa{flex:0.85;background:#fff;border:1px solid #e4e9f0;border-radius:20px;box-shadow:0 14px 32px #173a6b14;
padding:14px 14px 12px;display:flex;flex-direction:column;gap:10px;min-height:0}
.wa .head{font-weight:700;font-size:14px;color:#075e54}
.wa .msg{background:#dcf8c6;border-radius:12px;padding:12px 12px;font-size:14px;line-height:1.4}
.wa .msg.alt{background:#f1f3f4}
.badge{align-self:center;background:#dc2626;color:#fff;border-radius:999px;padding:10px 16px;font-weight:700;
box-shadow:0 12px 24px #dc262633;font-size:14px}
</style></head><body>
<div class="cal">
  <h1><span class="g" aria-hidden="true"></span>Google Calendar</h1>
  <div class="sub">jueves · dos eventos a la misma hora</div>
  <div class="days"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
  <div class="grid">${gcalCells}</div>
</div>
<div class="wa">
  <div class="head">WhatsApp · Cliente</div>
  <div class="msg">¿Me guardas el jueves a las 10?</div>
  <div class="msg alt">En Calendar ya hay otra cita…</div>
  <div class="msg">¿O lo paso al viernes?</div>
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
