// v214_proof2.js — живой пруф ЮЗЕРСКОГО ВИДА с выживанием памяти:
// page.route отрезает НЕ-массовые модели кита (герои oak 792К трис
// и есть причина OOM) — в игру едут только 6 моделей P0-масса.
// Свап + скрины 4 ракурсов (как 2 скрина юзера: дорога/деревня).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

// P0-масса: хвойные + берёзы + кусты + трава (что видно на полях)
const ALLOW = new Set([
  'pine_lod2.glb', 'birch3_sf.glb', 'bush_lod3.glb', 'grass_lod.glb',
  'pine_scan_lod.glb', 'bush_lod2.glb',
])

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  // v214-фильтр кита: не-массовые модели → 403 (GLTFLoader отметит
  // падение, свап не ждёт их — они P1/P2)
  await page.route('**/models/nature/*.glb', route => {
    const name = route.request().url().split('/').pop()
    if (ALLOW.has(name)) return route.continue()
    return route.fulfill({ status: 403, body: '' })
  })
  const logs = []
  page.on('console', m => { const t = m.text(); logs.push(t); if (/forest|nature/i.test(t)) console.log('[pg]', t.slice(0, 150)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  try { await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 20000 }) }
  catch { console.log('КНОПКА НЕ НАЙДЕНА'); await browser.close(); process.exit(1) }
  // гонка со смертью страницы: опрос каждую секунду, сразу скрин
  const t0 = Date.now()
  while (Date.now() - t0 < 240000) {
    await sleep(1000)
    if (logs.some(l => l.includes('v193 СВАП') || l.includes('v193:'))) break
  }
  console.log('СВАП ПОЙМАН — жду 2с и скриню НЕМЕДЛЕННО')
  await sleep(2000)
  fs.mkdirSync('download/v214_proof', { recursive: true })
  // N-скрин до СТАТОВ (страница может умереть на evaluate)
  try {
    await page.evaluate(y => { const g = window.__gameRef.current; g.player.yaw = y; g.player.pitch = 0 }, 0)
    await sleep(2000)
    const buf = await page.screenshot({ type: 'jpeg', quality: 55, timeout: 90000 })
    fs.writeFileSync('download/v214_proof/view_N.jpg', buf)
    console.log('скрин N (ранний)', buf.length, 'Б')
  } catch (e) { console.log('ранний N FAIL:', String(e).slice(0, 70)) }
  let info = 'n/a'
  try {
    info = await page.evaluate(() => {
      const g = window.__gameRef.current
      const i = g.renderer.info.render
      return { calls: i.calls, tris: i.triangles, phase: g.phase, pos: { x: +g.player.pos.x.toFixed(0), z: +g.player.pos.z.toFixed(0) } }
    })
  } catch (e) { info = 'EVAL-FAIL: ' + String(e).slice(0, 90) }
  console.log('СТАТЫ:', JSON.stringify(info))
  fs.mkdirSync('download/v214_proof', { recursive: true })
  const angs = [['N', 0], ['E', 1.57], ['S', 3.14], ['W', -1.57]]
  for (const [nm, yaw] of angs) {
    try {
      await page.evaluate(y => { const g = window.__gameRef.current; g.player.yaw = y; g.player.pitch = 0 }, yaw)
      await sleep(1200)
      const buf = await page.screenshot({ type: 'jpeg', quality: 55 })
      fs.writeFileSync(`download/v214_proof/view_${nm}.jpg`, buf)
      console.log('скрин', nm, buf.length, 'Б')
    } catch (e) { console.log('скрин', nm, 'FAIL:', String(e).slice(0, 70)) }
  }
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
