// v261_live.mjs — живая проверка: (1) Икар — игрок на сиденье (z +0.55 вперёд),
// (2) остановки GLB на местах старых (BUS_STOPS 4 шт), (3) вертолёт на площадке
// базы «ЩИТ», (4) здания базы внутри забора 95 м, (5) егоза на заборе
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2000'],
})
const page = await browser.newPage({ viewport: { width: 160, height: 100 } })
const TINY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
await page.route(/\.png$|\.jpe?g$|\.webp$/, r => r.fulfill({ contentType: 'image/png', body: Buffer.from(TINY.slice(22), 'base64') }))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=6', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 120 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => { const g = window.__game; if (g) g.renderOff = true; return !!(g && g.player && g.phase === 'playing') }).catch(() => false) }
console.log('мир готов:', ready)
await new Promise(r => setTimeout(r, 1500))

// проще: проверим формулу напрямую (seatZ=0.55):
const icar2 = await page.evaluate(() => {
  const g = window.__game
  const t = g.trike
  const v = t.group.position.clone()
  t.seatPos(v)
  const d = v.clone().sub(t.group.position)
  return { seatOffset: { x: +d.x.toFixed(2), y: +d.y.toFixed(2), z: +d.z.toFixed(2) },
    yaw: +t.yaw.toFixed(2),
    forward: { x: +(Math.sin(t.yaw) * 0.55).toFixed(2), z: +(Math.cos(t.yaw) * 0.55).toFixed(2) } }
}).catch(e => ({ err: String(e).slice(0, 100) }))
console.log('ТЕСТ-1 ИКАР СИДЕНЬЕ:', JSON.stringify(icar2))

// ТЕСТ 2: остановки — BUS_STOPS заполнен (4 шт) + готовность моделей
const stops = await page.evaluate(async () => {
  const bs = window.__BUS_STOPS || []
  return { точек: bs.length,
    места: bs.map(b => `${b.name} (${Math.round(b.x)},${Math.round(b.z)})`) }
}).catch(e => ({ err: String(e).slice(0, 100) }))
console.log('ТЕСТ-2 ОСТАНОВКИ:', JSON.stringify(stops))

// ТЕСТ 3: вертолёт на площадке базы «ЩИТ» (spawn -243, 130) — group виден
const heli = await page.evaluate(() => {
  const h = window.__game.heli
  return { pos: { x: h.pos.x, y: +h.pos.y.toFixed(1), z: h.pos.z },
    visible: h.group.visible, loaded: h.loaded, children: h.group.children.length }
}).catch(e => ({ err: String(e).slice(0, 100) }))
console.log('ТЕСТ-3 ВЕРТОЛЁТ:', JSON.stringify(heli))

// ТЕСТ 4: здания базы внутри забора 95 м (по town[6] ЩИТ)
const base = await page.evaluate(() => {
  const g = window.__game
  const towns = g.world.towns
  const mil = towns.find(t => t.kind === 'military')
  if (!mil) return { err: 'нет базы' }
  const bad = mil.buildings.filter(b => Math.hypot(b.cx - mil.x, b.cz - mil.z) + Math.hypot(b.w, b.d) / 2 > 95)
  return { зданий: mil.buildings.length,
    нарушений: bad.length,
    максКрай: +Math.max(...mil.buildings.map(b => Math.hypot(b.cx - mil.x, b.cz - mil.z) + Math.hypot(b.w, b.d) / 2)).toFixed(1) }
}).catch(e => ({ err: String(e).slice(0, 100) }))
console.log('ТЕСТ-4 БАЗА-В-ЗАБОРЕ:', JSON.stringify(base))

await browser.close()
