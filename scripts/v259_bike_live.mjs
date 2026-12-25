// v259_bike_live.mjs — живая проверка велика после склейки: спавн, колёса (крутятся),
// покраска (грязь), посадка. Малый вьюпорт + memhack
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2000'],
})
const page = await browser.newPage({ viewport: { width: 160, height: 100 } })
const logs = []
page.on('console', m => { const t = m.text(); if (/vehicle|GLB|glb|upgrade|транспорт|draco|Draco|error|Error/i.test(t)) logs.push(t.slice(0, 200)) })
page.on('pageerror', e => logs.push('[pageerror] ' + String(e).slice(0, 150)))
const TINY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
await page.route(/\.png$|\.jpe?g$|\.webp$/, r => r.fulfill({ contentType: 'image/png', body: Buffer.from(TINY.slice(22), 'base64') }))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=4', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 120 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => { const g = window.__game; if (g) g.renderOff = true; return !!(g && g.player && g.phase === 'playing') }).catch(() => false) }
console.log('мир готов:', ready)
// ждём апгрейд транспорта до GLB (Draco-парс в headless медленный)
let upgraded = false
for (let i = 0; i < 60 && !upgraded; i++) {
  await new Promise(r => setTimeout(r, 3000))
  upgraded = await page.evaluate(() => {
    const g = window.__game
    if (!g) return false
    let done = 0
    for (const kind of ['bike', 'pickup', 'jeep']) {
      const v = g.vehicles.vehicles.find(x => x.kind === kind)
      if (!v) continue
      let n = 0, bt = 0
      v.mesh.traverse(o => { if (o.isMesh) { n++; if (o.name === 'bodyTex') bt++ } })
      // GLB-вид: bodyTex-меши есть ( jeep: 8 мешей, bike: 2+2колеса, pickup: 5+4)
      if (bt > 0) done++
    }
    return done >= 3
  }).catch(() => false)
  if (i % 10 === 9) console.log('ждём GLB-апгрейд...', i * 3, 'с')
}
console.log('GLB-апгрейд транспорта:', upgraded)
// статус загрузки прототипов
const st = await page.evaluate(() => {
  const g = window.__game
  const vs = g.vehicles.vehicles
  const byKind = {}
  for (const v of vs) byKind[v.kind] = (byKind[v.kind] || 0) + 1
  // у скольких машин GLB-вид (есть bodyTex-меши или >5 мешей)
  let glbLike = 0
  for (const v of vs) { let n = 0; v.mesh.traverse(o => { if (o.isMesh) n++ }); if (n > 5) glbLike++ }
  return { byKind, glbLike, total: vs.length }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('СТАТУС:', JSON.stringify(st))
// телепорт к велосипеду в Парке «ЛУЧ» (140,473) и проверка транспорта
const res = await page.evaluate(() => {
  const g = window.__game
  const vs = g.vehicles.vehicles
  const bike = vs.find(v => v.kind === 'bike')
  const pickup = vs.find(v => v.kind === 'pickup')
  const info = (v) => {
    if (!v) return null
    let meshes = 0, bodyTex = 0, wheelNodes = 0
    v.mesh.traverse(o => { if (o.isMesh) { meshes++; if (o.name === 'bodyTex') bodyTex++ } if (o.name && /wheel|колес/i.test(o.name)) wheelNodes++ })
    return { pos: [Math.round(v.pos.x), Math.round(v.pos.z)], meshes, bodyTex, wheelNodes, wheels: v.wheels?.length ?? 0 }
  }
  const names = []
  if (bike) bike.mesh.traverse(o => { if (o.isMesh) names.push(o.name || '(anon)') })
  return { total: vs.length, bikes: vs.filter(v => v.kind === 'bike').length, bike: info(bike), pickup: info(pickup), bikeMeshNames: names.slice(0, 12) }
}).catch(e => ({ err: String(e).slice(0, 150) }))
console.log('ТРАНСПОРТ:', JSON.stringify(res, null, 1))
// прямой тест: грузится ли bike.glb вообще (fetch + размер)
const dl = await page.evaluate(async () => {
  const r = await fetch('/models/vehicles/bike.glb')
  const b = await r.arrayBuffer()
  return { status: r.status, size: b.byteLength, head: Array.from(new Uint8Array(b.slice(0, 4))).map(x => String.fromCharCode(x)).join('') }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('BIKE.GLB:', JSON.stringify(dl))
console.log('ЛОГИ:', logs.slice(0, 5))
await browser.close()
