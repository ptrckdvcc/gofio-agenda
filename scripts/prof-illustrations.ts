/**
 * Local-only: generate Para tu negocio profession card WebPs.
 * NOT part of the Vercel build.
 *
 *   npx tsx scripts/prof-illustrations.ts
 */
import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const outDir = resolve('public/landing')
mkdirSync(outDir, { recursive: true })

/** Consistent landscape crop for profession cards. */
const W = 640
const H = 400

type Scene = { file: string; html: string }

function scene(file: string, css: string, body: string, bg: string): Scene {
  return {
    file,
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:${bg};display:grid;place-items:center}
.art{width:560px;height:320px;position:relative;border-radius:24px;background:#fffffff2;border:1px solid #e4e9f0;
box-shadow:0 16px 36px #173a6b18;overflow:hidden}
${css}
</style></head><body><div class="art">${body}</div></body></html>`,
  }
}

const scenes: Scene[] = [
  scene(
    'prof-fisio.webp',
    `.table{position:absolute;left:70px;right:70px;bottom:70px;height:70px;border-radius:18px;background:#d2e3fc}
.pad{position:absolute;left:110px;right:110px;bottom:118px;height:36px;border-radius:14px;background:#f6e4c8}
.person{position:absolute;left:50%;top:72px;transform:translateX(-50%);width:88px}
.head{width:44px;height:44px;border-radius:999px;background:#f0c48a;margin:0 auto 8px;border:3px solid #173a6b18}
.body{height:70px;border-radius:18px 18px 10px 10px;background:#297ac9}
.hand{position:absolute;right:120px;top:120px;width:54px;height:54px;border-radius:999px;background:#de9234;opacity:.9}`,
    `<div class="table"></div><div class="pad"></div><div class="person"><div class="head"></div><div class="body"></div></div><div class="hand"></div>`,
    'radial-gradient(70% 60% at 20% 0%,#de923433,transparent 55%),linear-gradient(160deg,#f7fafc,#e8eef6)',
  ),
  scene(
    'prof-osteo.webp',
    `.glow{position:absolute;inset:40px 120px;border-radius:28px;border:2px dashed #de923455}
.spine{position:absolute;left:50%;top:56px;transform:translateX(-50%);width:28px;height:210px;border-radius:999px;
background:linear-gradient(180deg,#297ac9,#173a6b);box-shadow:0 0 0 10px #d2e3fc}
.vert{position:absolute;left:50%;width:64px;height:18px;transform:translateX(-50%);border-radius:999px;background:#f6e4c8}
.v1{top:78px}.v2{top:118px}.v3{top:158px}.v4{top:198px}`,
    `<div class="glow"></div><div class="spine"></div><div class="vert v1"></div><div class="vert v2"></div><div class="vert v3"></div><div class="vert v4"></div>`,
    'radial-gradient(55% 50% at 80% 20%,#297ac933,transparent 50%),linear-gradient(180deg,#fff,#eef2f7)',
  ),
  scene(
    'prof-podo.webp',
    `.foot{position:absolute;left:50%;top:108px;transform:translateX(-50%) rotate(-8deg);width:210px;height:120px;
border-radius:70px 90px 40px 50px;background:#f0c48a;border:4px solid #173a6b18}
.toe{position:absolute;top:-18px;width:34px;height:46px;border-radius:18px;background:#f0c48a;border:3px solid #173a6b12}
.t1{left:28px}.t2{left:66px;height:52px}.t3{left:106px}.t4{left:144px;height:42px}.t5{left:180px;height:36px;width:28px}
.tool{position:absolute;right:96px;bottom:78px;width:120px;height:18px;border-radius:999px;background:#297ac9;
transform:rotate(-28deg);box-shadow:0 10px 0 #de9234}`,
    `<div class="foot"><div class="toe t1"></div><div class="toe t2"></div><div class="toe t3"></div><div class="toe t4"></div><div class="toe t5"></div></div><div class="tool"></div>`,
    'radial-gradient(60% 55% at 15% 90%,#de923433,transparent 50%),linear-gradient(165deg,#fff,#e8eef6)',
  ),
  scene(
    'prof-nutri.webp',
    `.plate{position:absolute;left:50%;top:55px;transform:translateX(-50%);width:210px;height:210px;border-radius:999px;
background:#fff;border:10px solid #e4e9f0;box-shadow:inset 0 0 0 14px #f8fafc}
.leaf{position:absolute;left:50%;top:105px;width:70px;height:110px;border-radius:60% 40% 60% 40%;background:#0f7a4c}
.leaf.a{transform:translateX(-70%) rotate(-20deg)}.leaf.b{transform:translateX(10%) rotate(24deg);background:#297ac9;opacity:.85}
.dot{position:absolute;width:28px;height:28px;border-radius:999px;background:#de9234}
.d1{left:250px;top:100px}.d2{left:300px;top:160px}.d3{left:240px;top:210px}`,
    `<div class="plate"></div><div class="leaf a"></div><div class="leaf b"></div><div class="dot d1"></div><div class="dot d2"></div><div class="dot d3"></div>`,
    'radial-gradient(50% 50% at 70% 10%,#0f7a4c22,transparent 50%),linear-gradient(180deg,#f8f5f0,#eef2f7)',
  ),
  scene(
    'prof-estetica.webp',
    `.mirror{position:absolute;left:50%;top:48px;transform:translateX(-50%);width:160px;height:200px;border-radius:80px 80px 24px 24px;
background:linear-gradient(180deg,#d2e3fc,#fff);border:8px solid #173a6b;box-shadow:0 16px 32px #173a6b22}
.base{position:absolute;left:50%;bottom:54px;transform:translateX(-50%);width:120px;height:18px;border-radius:999px;background:#e4e9f0}
.bottle{position:absolute;bottom:78px;width:34px;height:70px;border-radius:10px 10px 6px 6px}
.bottle.a{left:96px;background:#f6e4c8}.bottle.b{right:96px;background:#de9234}
.spark{position:absolute;right:140px;top:70px;width:18px;height:18px;border-radius:999px;background:#de9234;box-shadow:24px 28px 0 #297ac9}`,
    `<div class="mirror"></div><div class="base"></div><div class="bottle a"></div><div class="bottle b"></div><div class="spark"></div>`,
    'radial-gradient(60% 50% at 30% 0%,#de923444,transparent 55%),linear-gradient(160deg,#fff,#f3e8f4)',
  ),
  scene(
    'prof-pelo.webp',
    `.chair{position:absolute;left:120px;bottom:56px;width:150px;height:150px;border-radius:24px;background:#173a6b}
.seat{position:absolute;left:132px;bottom:150px;width:126px;height:36px;border-radius:18px;background:#297ac9}
.scissors{position:absolute;right:110px;top:90px;width:120px;height:120px}
.blade{position:absolute;width:90px;height:14px;border-radius:999px;background:#de9234;transform-origin:10px 50%}
.blade.a{transform:rotate(28deg)}.blade.b{transform:rotate(-28deg);background:#c5d3e6}
.pivot{position:absolute;left:8px;top:52px;width:22px;height:22px;border-radius:999px;background:#173a6b}`,
    `<div class="chair"></div><div class="seat"></div><div class="scissors"><div class="blade a"></div><div class="blade b"></div><div class="pivot"></div></div>`,
    'radial-gradient(55% 55% at 85% 80%,#297ac933,transparent 50%),linear-gradient(180deg,#f7fafc,#e8eef6)',
  ),
  scene(
    'prof-entreno.webp',
    `.bar{position:absolute;left:50%;top:150px;transform:translateX(-50%);width:280px;height:18px;border-radius:999px;background:#173a6b}
.plate{position:absolute;top:118px;width:56px;height:84px;border-radius:12px;background:#de9234;border:4px solid #173a6b22}
.plate.l{left:88px}.plate.r{right:88px;background:#297ac9}
.plate.l2{left:58px;width:40px;height:64px;top:128px;background:#f6e4c8}
.plate.r2{right:58px;width:40px;height:64px;top:128px;background:#d2e3fc}
.mat{position:absolute;left:70px;right:70px;bottom:56px;height:22px;border-radius:999px;background:#e4e9f0}`,
    `<div class="mat"></div><div class="bar"></div><div class="plate l"></div><div class="plate r"></div><div class="plate l2"></div><div class="plate r2"></div>`,
    'radial-gradient(60% 50% at 50% 0%,#de923433,transparent 55%),linear-gradient(165deg,#fff,#e8eef6)',
  ),
  scene(
    'prof-psico.webp',
    `.sofa{position:absolute;left:70px;bottom:70px;width:220px;height:110px;border-radius:28px;background:#d2e3fc}
.cushion{position:absolute;left:90px;bottom:140px;width:90px;height:36px;border-radius:18px;background:#297ac9}
.chair{position:absolute;right:80px;bottom:78px;width:120px;height:130px;border-radius:24px 24px 16px 16px;background:#f6e4c8;
border:3px solid #e4c48d}
.plant{position:absolute;right:50px;top:70px;width:36px;height:90px;border-radius:999px;background:#0f7a4c}
.pot{position:absolute;right:54px;top:150px;width:28px;height:24px;border-radius:6px;background:#173a6b}
.window{position:absolute;left:90px;top:48px;width:120px;height:80px;border-radius:14px;background:#eef2f7;border:3px solid #e4e9f0}`,
    `<div class="window"></div><div class="sofa"></div><div class="cushion"></div><div class="chair"></div><div class="plant"></div><div class="pot"></div>`,
    'radial-gradient(50% 50% at 20% 20%,#297ac922,transparent 50%),linear-gradient(180deg,#f8f5f0,#eef2f7)',
  ),
]

async function main() {
  const browser = await chromium.launch()
  const page = await browser.newPage({
    viewport: { width: W, height: H },
    deviceScaleFactor: 2,
  })
  for (const item of scenes) {
    await page.setContent(item.html, { waitUntil: 'networkidle' })
    await page.waitForTimeout(80)
    const png = await page.screenshot({ type: 'png' })
    await sharp(png).webp({ quality: 82 }).toFile(resolve(outDir, item.file))
    console.log('wrote', item.file)
  }
  await browser.close()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
