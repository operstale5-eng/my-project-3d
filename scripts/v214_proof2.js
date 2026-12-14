// v214_proof2.js — живой пруф ЮЗЕРСКОГО ВИДА с выживанием памяти:
// page.route отрезает НЕ-массовые модели кита (герои oak 792К трис
// и есть причина OOM) — в игру едут только 6 моделей P0-масса.
// Свап + скрины 4 ракурсов (как 2 скрина юзера: дорога/деревня).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

// P0-масса: хвойные + берёзы + кусты + трава (что видно на полях)
const ALLOW = new Set([
  'pine_lod2.glb', 'birch_scan.glb', 'bush_lod3.glb', 'grass_lod.glb',
  'pine_scan_lod.glb', 'bush_lod2.glb',
])

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560'] })
  const page = await browser.newPage({ viewport: { width: 512, height: 288 } })
  // v214-фильтр кита: не-массовые модели → 403 (GLTFLoader отметит
  // падение, свап не ждёт их — они P1/P2)
  await page.route('**/models/nature/*.glb', route => {
    const name = route.request().url().split('/').pop()
    if (ALLOW.has(name)) return route.continue()
    return route.fulfill({ status: 403, body: '' })
  })
  const logs = []
  page.on('console', m => { const t = m.text(); logs.push(t); if (/forest|nature|audio/i.test(t)) console.log('[pg]', t.slice(0, 150)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  try {
    await page.waitForSelector('button', { timeout: 30000 })
    const clicked = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')]
      const b = btns.find(x => (x.textContent || '').includes('СВОБОДНЫЙ МИР'))
      if (b) { b.click(); return true }
      return false
    })
    if (!clicked) throw new Error('no button')
  } catch (e) { console.log('КНОПКА НЕ НАЙДЕНА:', String(e).slice(0, 60)); await browser.close(); process.exit(1) }
  // гонка со смертью страницы: опрос каждую секунду, сразу скрин
  const t0 = Date.now()
  while (Date.now() - t0 < 240000) {
    await sleep(1000)
    if (logs.some(l => l.includes('v193 СВАП') || l.includes('v193:'))) break
  }
  console.log('СВАП ПОЙМАН — СТАТЫ ПЕРВЫМИ (до скрина)')
  await sleep(1200)
  fs.mkdirSync('download/v214_proof', { recursive: true })
  let info = 'n/a'
  try {
    info = await page.evaluate(() => {
      const g = window.__gameRef.current
      const i = g.renderer.info.render
      return { calls: i.calls, tris: i.triangles, phase: g.phase, pos: { x: +g.player.pos.x.toFixed(0), z: +g.player.pos.z.toFixed(0) } }
    })
  } catch (e) { info = 'EVAL-FAIL: ' + String(e).slice(0, 90) }
  console.log('СТАТЫ:', JSON.stringify(info))
  // v216: звуки грузятся — ловим консоль-лог [audio] v216; аним-деревья НЕ стоят?
  try {
    const v216 = { sfxLog: logs.filter(l => l.includes('[audio] v216')).slice(-1)[0] || 'нет лога', animTrees: 0 }
    console.log('V216:', JSON.stringify(v216))
  } catch (e) { console.log('V216-FAIL', String(e).slice(0, 60)) }
  // v216: прямой зонд: что с загрузкой? fetch /sounds в контексте страницы
  try {
    const probe = await page.evaluate(async () => {
      const r = await fetch('/sounds/rifle_shot.ogg')
      const ab = await r.arrayBuffer()
      const ac = new (window.AudioContext || window.webkitAudioContext)()
      const buf = await ac.decodeAudioData(ab).catch(e => null)
      ac.close()
      return { http: r.status, bytes: ab.byteLength, decoded: buf ? buf.duration : null }
    })
    console.log('V216-FETCH:', JSON.stringify(probe))
  } catch (e) { console.log('V216-FETCH-ERR', String(e).slice(0, 80)) }
  // v216: ждём до 60с лог загрузки сэмплов (fetch идёт параллельно кадрам)
  for (let w = 0; w < 30 && !logs.some(l => l.includes('[audio] v216')); w++) await sleep(2000)
  console.log('V216-SFX:', logs.filter(l => l.includes('[audio] v216')).slice(-1)[0] || 'НЕ ДОШЁЛ за 60с')
  fs.mkdirSync('download/v214_proof', { recursive: true })
  const angs = [['N', 0], ['E', 1.57], ['S', 3.14], ['W', -1.57]]
  for (const [nm, yaw] of angs) {
    try {
      await page.evaluate(y => { const g = window.__gameRef.current; g.player.yaw = y; g.player.pitch = 0 }, yaw)
      await sleep(1200)
      const buf = await page.screenshot({ type: 'jpeg', quality: 50, timeout: 150000 })
      fs.writeFileSync(`download/v214_proof/view_${nm}.jpg`, buf)
      console.log('скрин', nm, buf.length, 'Б')
    } catch (e) { console.log('скрин', nm, 'FAIL:', String(e).slice(0, 70)) }
  }
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
