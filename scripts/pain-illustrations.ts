/**
 * Local-only: generate ¿Te suena? carousel illustration WebPs.
 * NOT part of the Vercel build.
 *
 *   npx tsx scripts/pain-illustrations.ts
 *
 * Compositions stay centered with safe padding so `object-fit: contain`
 * never looks edge-clipped in narrow cards.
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
background:radial-gradient(70% 70% at 50% 20%,#de923433,transparent 55%),linear-gradient(160deg,#f7fafc,#e8eef6);
color:#173a6b;overflow:hidden;display:grid;place-items:center}
.card{width:560px;height:360px;position:relative;border-radius:28px;background:#fff;border:1px solid #e4e9f0;
box-shadow:0 18px 40px #173a6b14;overflow:hidden}
.desk{position:absolute;inset:auto 0 0 0;height:38%;background:linear-gradient(180deg,#d7e0ea,#c5d0de)}
.badge{position:absolute;left:50%;top:28px;transform:translateX(-50%);background:#fff;border:1px solid #e4e9f0;
border-radius:999px;padding:10px 16px;font-weight:700;box-shadow:0 12px 28px #173a6b18;white-space:nowrap}
.person{position:absolute;left:120px;bottom:52px;width:120px}
.head{width:48px;height:48px;border-radius:999px;background:#f0c48a;margin:0 auto 8px;border:3px solid #173a6b22}
.body{width:100px;height:110px;margin:0 auto;border-radius:24px 24px 16px 16px;background:#297ac9}
.phone{position:absolute;right:120px;bottom:48px;width:100px;height:170px;border-radius:20px;background:#111827;
padding:8px;box-shadow:0 18px 32px #173a6b33;transform:rotate(6deg)}
.phone .screen{height:100%;border-radius:14px;background:linear-gradient(180deg,#fff,#f3f6fa);display:grid;place-items:center}
.ring{width:46px;height:46px;border-radius:999px;background:#de9234;display:grid;place-items:center;color:#fff;font-size:22px}
.waves{position:absolute;right:92px;top:110px;display:flex;gap:6px;align-items:flex-end}
.waves span{display:block;width:7px;border-radius:999px;background:#de9234;opacity:.8}
.waves span:nth-child(1){height:14px}.waves span:nth-child(2){height:24px}.waves span:nth-child(3){height:36px}
</style></head><body><div class="card">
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
background:radial-gradient(60% 55% at 70% 10%,#297ac933,transparent 50%),linear-gradient(180deg,#fff,#eef2f7);
color:#173a6b;overflow:hidden;display:grid;place-items:center}
.wrap{width:560px}
.calendar{background:#fff;border:1px solid #e4e9f0;border-radius:24px;box-shadow:0 18px 40px #173a6b14;padding:22px}
.row{display:grid;grid-template-columns:72px 1fr 1fr 1fr;gap:8px;margin-top:12px}
.slot{height:58px;border-radius:12px;border:1px dashed #c9d3df;background:#f8fafc;display:grid;place-items:center;
font-size:12px;color:#5a6b7d}
.slot.busy{border-style:solid;background:#f6e4c8;border-color:#e4c48d;color:#173a6b;font-weight:700}
.slot.empty{background:#fff;border-color:#dc262655;color:#dc2626;font-weight:700}
.h{display:flex;justify-content:space-between;align-items:baseline}
.h strong{font-size:20px}.h span{color:#5a6b7d;font-size:13px}
.chip{display:block;margin:14px auto 0;width:fit-content;background:#fff;border:1px solid #e4e9f0;border-radius:999px;padding:8px 14px;font-weight:700}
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
background:linear-gradient(145deg,#ecf7f3,#e7eef8);color:#173a6b;overflow:hidden;display:grid;place-items:center}
.phone{width:300px;height:380px;border-radius:28px;background:#111827;padding:12px;box-shadow:0 22px 44px #173a6b33}
.screen{height:100%;border-radius:20px;background:#ece5dd;overflow:hidden;display:flex;flex-direction:column}
.head{background:#075e54;color:#fff;padding:12px 14px;font-weight:700;font-size:14px;display:flex;justify-content:space-between;align-items:center}
.tag{background:#de9234;border-radius:999px;padding:4px 8px;font-size:11px}
.chat{padding:14px;display:flex;flex-direction:column;gap:8px;flex:1}
.bubble{max-width:88%;background:#fff;border-radius:12px;padding:10px 12px;font-size:12.5px;line-height:1.35;box-shadow:0 1px 2px #0001}
.bubble.me{align-self:flex-end;background:#dcf8c6}
.bubble b{color:#075e54}.bubble small{display:block;margin-top:4px;color:#667;font-size:10px;text-align:right}
</style></head><body><div class="phone"><div class="screen">
<div class="head"><span>WhatsApp</span><span class="tag">+48</span></div>
<div class="chat">
  <div class="bubble"><b>Cliente</b><br/>¿Puedo el jueves a las 18?<small>08:12</small></div>
  <div class="bubble me"><b>Tú</b><br/>El viernes a las 10 sí<small>08:40</small></div>
  <div class="bubble"><b>Otro</b><br/>¿Recibiste el audio?<small>09:05</small></div>
  <div class="bubble me"><b>Tú</b><br/>¿De qué cita hablabas?<small>09:22</small></div>
</div>
</div></div></body></html>`,
  },
  {
    file: 'pain-gcal.webp',
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
${faces}
*{box-sizing:border-box}body{margin:0;width:${W}px;height:${H}px;font-family:Outfit,sans-serif;
background:radial-gradient(55% 50% at 80% 15%,#297ac933,transparent 50%),linear-gradient(165deg,#f7fafc,#eef2f7);
color:#173a6b;overflow:hidden;display:grid;place-items:center}
.stage{width:560px;height:360px;position:relative}
.cal{position:absolute;left:24px;top:24px;width:300px;background:#fff;border:1px solid #e4e9f0;
border-radius:20px;box-shadow:0 18px 40px #173a6b14;padding:16px}
.cal h1{margin:0 0 4px;font-size:16px;display:flex;align-items:center;gap:8px}
.cal h1 .g{width:16px;height:16px;border-radius:4px;background:conic-gradient(#ea4335 0 25%,#fbbc04 0 50%,#34a853 0 75%,#4285f4 0)}
.cal .sub{color:#5a6b7d;font-size:11px;margin-bottom:10px}
.days{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;font-size:10px;color:#5a6b7d;margin-bottom:6px;text-align:center}
.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.cell{height:28px;border-radius:7px;background:#f8fafc;border:1px solid #e8edf3;font-size:11px;display:grid;place-items:center}
.cell.busy{background:#d2e3fc;border-color:#aecbfa;font-weight:700}
.cell.clash{background:#fce8e6;border-color:#f5c2bd;color:#c5221f;font-weight:700}
.wa{position:absolute;right:20px;top:70px;width:220px;background:#fff;border:1px solid #e4e9f0;border-radius:16px;
box-shadow:0 18px 40px #173a6b14;padding:12px}
.wa .head{font-weight:700;font-size:12px;margin-bottom:8px;color:#075e54}
.wa .msg{background:#dcf8c6;border-radius:10px;padding:8px;font-size:12px;line-height:1.35;margin-bottom:6px}
.wa .msg.alt{background:#f1f3f4}
.badge{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);background:#dc2626;color:#fff;border-radius:999px;padding:8px 14px;font-weight:700;
box-shadow:0 12px 24px #dc262633}
</style></head><body><div class="stage">
<div class="cal">
  <h1><span class="g" aria-hidden="true"></span>Google Calendar</h1>
  <div class="sub">jueves · dos eventos a la misma hora</div>
  <div class="days"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
  <div class="grid">
    ${Array.from({ length: 21 }, (_, i) => {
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
</div></body></html>`,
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
