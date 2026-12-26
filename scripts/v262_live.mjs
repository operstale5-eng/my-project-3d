// v262_live.mjs — live-тест БУРИ: (1) фронт бури существует (target roll),
// (2) Snowfall летит по ветру (drawRange = все частицы, матрица видна),
// (3) whiteout сжимает fog, (4) производительность: FPS/рендер/вызовы
// в метель vs буря — не должны упасть (чуть-чуть можно)
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2000'],
})
const page = await browser.newPage({ viewport: { width: 160, height: 100 } })
const TINY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
await page.route(/\.png$|\.jpe?g$|\.webp$/, r => r.fulfill({ contentType: 'image/png', body: Buffer.from(TINY.slice(22), 'base64') }))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=4', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 120 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => { const g = window.__game; if (g) g.renderOff = true; return !!(g && g.player && g.phase === 'playing') }).catch(() => false) }
console.log('мир готов:', ready)
await new Promise(r => setTimeout(r, 1500))

// ТЕСТ 1: существует ли seed с бурей — прогнать target() по i=2..9 и
// найти roll бури (winter: cloud>0.95, rain>0.9, fog>0.4)
const fronts = await page.evaluate(() => {
  const g = window.__game
  const w = g.weather
  // stateAt уже вызывался; проверим последовательность фронтов через
  // разные t (период фронтов ~ fixed) — вытащим из label по кадрам
  const out = []
  for (let t = 0; t <= 2400; t += 10) {
    const s = w.stateAt(t)
    if (s.rain > 0.9 && s.fog > 0.4) out.push({ t, snow: +s.rain.toFixed(2), fog: +s.fog.toFixed(2) })
  }
  return { бурные_окна: out.length, пример: out.slice(0, 2), период: w.period }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('ТЕСТ-1 ФРОНТЫ БУРИ:', JSON.stringify(fronts))

// ТЕСТ 2: форсировать бурю СЕЙЧАС (snowK=0.97, fogK=0.6) и посмотреть
// снег/туман/метку + производительность кадра (10 кадров замер)
const storm = await page.evaluate(() => {
  const g = window.__game
  const w = g.weather
  // подменить stateAt нельзя (private), но snowK/fogK — публичные поля,
  // которые update() перезапишет... поэтому смотрим ЧЕРЕЗ обновление:
  // временно выставим и вызовем один update
  // подмена ЖИВЁТ до конца замера (game.update зовёт weather.update →
  // наш stateAt) — вернуть после
  const save = w.stateAt
  w.stateAt = () => ({ cloud: 0.98, rain: 0.97, storm: 0, fog: 0.6 })
  g.update(0.016)
  w.stateAt = save
  const sf = g.snowfall
  const fog = g.scene.fog
  return {
    snowK: +w.snowK.toFixed(2), fogK: +w.fogK.toFixed(2),
    label: w.label(),
    метель_режим: sf ? (sf.intensity > 0.88 ? 'ШТОРМ (все частицы)' : 'обычный') : 'нет snowfall',
    drawRange: sf ? sf.geo.drawRange.count : -1,
    particlesN: sf ? sf.n : -1,
    flakeSize: sf ? +sf.mat.size.toFixed(2) : -1,
    windDir: sf ? [+sf.windDirX.toFixed(2), +sf.windDirZ.toFixed(2)] : null,
    windMs: +w.windMs.toFixed(1),
    fogNear: +fog.near.toFixed(1), fogFar: +fog.far.toFixed(1),
    fogBaseFar: g._fogBaseFar,
  }
}).catch(e => ({ err: String(e).slice(0, 160) }))
console.log('ТЕСТ-2 БУРЯ ВКЛ:', JSON.stringify(storm))

// ТЕСТ 3: производительность — 30 кадров метель (snowK 0.6) vs 30 кадров
// буря (0.97): время update+render (renderer.info)
const perf = await page.evaluate(async () => {
  const g = window.__game
  const w = g.weather
  const r = g.renderer
  const mk = (snowK, fogK) => {
    const save = w.stateAt
    w.stateAt = () => ({ cloud: 0.9, rain: snowK, storm: 0, fog: fogK })
    w.update(0.016, g.camera.position, g.matchTime)
    w.stateAt = save
  }
  const measure = (frames) => {
    let t0 = performance.now()
    for (let i = 0; i < frames; i++) g.update(0.016)
    let tUpdate = performance.now() - t0
    const info = r.info
    return { ms_кадр: +(tUpdate / frames).toFixed(2), calls: info.render.calls, tris: info.render.triangles }
  }
  // обычная метель
  mk(0.6, 0.05)
  g.update(0.016)
  const metel = measure(30)
  // буря
  mk(0.97, 0.6)
  g.update(0.016)
  const burya = measure(30)
  return { метель: metel, буря: burya }
}).catch(e => ({ err: String(e).slice(0, 160) }))
console.log('ТЕСТ-3 ПРОИЗВОДИТЕЛЬНОСТЬ:', JSON.stringify(perf))

await browser.close()
