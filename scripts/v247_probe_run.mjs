// v247_probe_run.mjs — прогон зонда (playwright + chromium из кэша).
// node scripts/v247_probe_run.mjs sky|fir|all
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const OUT = '/home/z/my-project/_probe247'
const STEP = process.argv[2] ?? 'all'
const CHROME = '/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome'
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

const browser = await chromium.launch({
  executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=1536', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('console', m => { const t = m.text(); if (/v245Sky|nature|atlas|Error|error|warn/i.test(t)) log('console:', t.slice(0, 260)) })
page.on('crash', () => log('PAGE CRASH'))
page.on('pageerror', e => log('PAGEERROR:', String(e).slice(0, 300)))
await page.goto('http://127.0.0.1:8247/', { waitUntil: 'load', timeout: 120_000 })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const shot = async name => { const f = path.join(OUT, name + '.png'); await page.screenshot({ path: f, timeout: 60_000 }); log('скрин', name, fs.statSync(f).size) }
const set = async (o) => page.evaluate(o => { Object.assign(window.__probe.st, o); window.__probe.render(2); }, o)
const stats = async (half) => page.evaluate(h => window.__probe.centerStats(h), half)
const state = async () => page.evaluate(() => window.__probe.state())
const waitFor = async (fn, ms, label) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await page.evaluate(fn)) return true } catch { /* noop */ } await sleep(300) } log('TIMEOUT', label); return false }

if (STEP === 'info' || STEP === 'all') {
  await waitFor(() => window.__probe.state().readyMoon, 90_000, 'луна')
  await waitFor(() => window.__probe.state().readyMilky, 90_000, 'млечный')
  log('moonInfo:', JSON.stringify(await page.evaluate(() => window.__probe.moonInfo())))
  log('raw moon:', JSON.stringify(await page.evaluate(() => window.__probe.rawDump('moon'))))
  log('raw milky:', JSON.stringify(await page.evaluate(() => window.__probe.rawDump('milky'))))
}

if (STEP === 'sweep' || STEP === 'all') {
  await waitFor(() => window.__probe.state().readyMoon, 90_000, 'луна')
  await waitFor(() => window.__probe.state().readyMilky, 90_000, 'млечный')
  const az = 3.70, el = 0.60
  const dx = Math.sin(az) * Math.cos(el), dy = Math.sin(el), dz = -Math.cos(az) * Math.cos(el)
  await set({ quality: 'high', cloudK: 0.06, fov: 20, dayP: 0.7 })
  await page.evaluate(([dx, dy, dz]) => window.__probe.look(dx, dy, dz), [dx, dy, dz])
  const rots = []
  for (let deg = 0; deg < 360; deg += 45) {
    await set({ moonRot: deg * Math.PI / 180 })
    rots.push([deg, await page.evaluate(() => window.__probe.centerDark(60, 120))])
  }
  log('поворот луны → доля «морей» среди освещённых пикселей:', JSON.stringify(rots))
  // Млечный Путь: где полоса и насколько ярка
  const mil = []
  await set({ fov: 75 })
  for (let deg = 0; deg < 360; deg += 30) {
    for (const pitch of [1.3, 0.9, 0.5, 0.1]) {
      const y = Math.sin(pitch), c = Math.cos(pitch)
      await page.evaluate(([a, c2, y2]) => window.__probe.look(Math.sin(a) * c2, y2, -Math.cos(a) * c2), [deg * Math.PI / 180, c, y])
      await set({})
      mil.push([deg, +pitch.toFixed(1), await page.evaluate(() => window.__probe.fullStats())])
    }
  }
  mil.sort((a, b) => b[2].mean - a[2].mean)
  log('млечный: топ-8 направлений (азимут°, высота, mean/max):')
  for (const m of mil.slice(0, 8)) log('  ', JSON.stringify(m))
  log('млечный: худшие 3:', JSON.stringify(mil.slice(-3)))
  const best = mil[0]
  await page.evaluate(([a, c2, y2]) => window.__probe.look(Math.sin(a) * c2, y2, -Math.cos(a) * c2), [best[0] * Math.PI / 180, Math.cos(best[1]), Math.sin(best[1])])
  for (const boost of [1, 3, 6, 10]) {
    await set({ milkyBoost: boost })
    log(`млечный boost x${boost}:`, JSON.stringify(await page.evaluate(() => window.__probe.fullStats())))
    await shot(`sky_milky_best_x${boost}`)
  }
}

if (STEP === 'sky' || STEP === 'all') {
  const okM = await waitFor(() => window.__probe.state().readyMoon, 90_000, 'луна')
  const okD = await waitFor(() => window.__probe.state().readyMilky, 90_000, 'млечный')
  log('луна готова:', okM, '| купол готов:', okD)
  const moonDir = await page.evaluate(() => { const s = window.__probe.state(); return s.moonDir })
  const md = await page.evaluate(() => { window.__probe.st.dayP = 0.7; window.__probe.render(1); const d = window.__probe.state(); return d })
  log('состояние ночи:', JSON.stringify(md))
  const dir = await page.evaluate(() => { window.__probe.look(0, 1, 0); return true })
  // направление на луну: берём из day (через повторный кадр)
  const mdv = await page.evaluate(() => { const p = window.__probe; p.st.dayP = 0.7; p.render(1); const g = window.__probe; return null })
  void dir; void mdv
  // луна: азимут 3.70, высота 0.14+0.46·nightK → nightK=1: 0.60 рад
  const az = 3.70, el = 0.14 + 0.46
  const dx = Math.sin(az) * Math.cos(el), dy = Math.sin(el), dz = -Math.cos(az) * Math.cos(el)
  for (const q of ['high', 'low']) {
    await set({ quality: q, cloudK: 0.06, rain: 0, fov: 75 })
    await page.evaluate(([dx, dy, dz]) => window.__probe.look(dx, dy, dz), [dx, dy, dz])
    await set({})
    log(`луна ${q} fov75:`, JSON.stringify(await stats(30)))
    await shot(`sky_moon_${q}_fov75`)
    await set({ fov: 20 })
    await page.evaluate(([dx, dy, dz]) => window.__probe.look(dx, dy, dz), [dx, dy, dz])
    await set({})
    log(`луна ${q} fov20:`, JSON.stringify(await stats(60)))
    await shot(`sky_moon_${q}_fov20`)
  }
  // Млечный Путь: ясная ночь, облака 0.06 → купол; смотрим в зенит и на юг
  await set({ quality: 'high', fov: 75 })
  const views = [['zenith', [0.05, 1, 0.1]], ['south', [0, 0.45, 1]], ['east', [1, 0.4, 0.2]], ['west', [-1, 0.4, -0.3]], ['north', [0.1, 0.45, -1]]]
  for (const [name, d] of views) {
    await set({ cloudK: 0.06 })
    await page.evaluate(d => window.__probe.look(...d), d)
    await set({})
    log(`млечный ${name}:`, JSON.stringify(await stats(120)))
    await shot(`sky_milky_${name}`)
  }
  // пасмурно/снег (стартовый фронт зимы: cloud 0.74) — виден ли купол?
  await set({ cloudK: 0.74 })
  await page.evaluate(() => window.__probe.look(0.05, 1, 0.1))
  await set({})
  log('млечный снег(0.74):', JSON.stringify(await stats(120)))
  await shot('sky_milky_snowfront')
  void moonDir
}

if (STEP === 'fir' || STEP === 'all') {
  await set({ quality: 'high', dayP: 0.3, cloudK: 0.1 })
  const r = await page.evaluate(async () => await window.__probeFir.load())
  log('кит:', JSON.stringify(r).slice(0, 900))
  const info = await page.evaluate(() => window.__probeFir.protoInfo())
  log('прототипы:', JSON.stringify(info))
  const line = await page.evaluate(() => window.__probeFir.lineup(7))
  log('линейка:', JSON.stringify(line))
  await page.evaluate(() => { window.__probeFir.show(true); window.__probe.look(0, 0.12, -1); window.__probe.st.camY = 3 })
  // packed слева (x=-12), orig справа (x=12); камера на (0,3,0) смотрит на -Z
  await page.evaluate(() => { window.__probe.st.camY = 3; window.__probe.look(0, 0.1, -1) })
  await set({})
  await shot('fir_lineup_day')
  // ближе: упакованные
  await page.evaluate(() => { window.__probe.st.camY = 2.2; window.__probe.look(-0.6, 0.25, -1) })
  await set({})
  await shot('fir_packed_day')
  await page.evaluate(() => { window.__probe.look(0.6, 0.25, -1) })
  await set({})
  await shot('fir_orig_day')
  // зимний день, ночь со снегом
  await page.evaluate(() => { window.__probe.look(0, 0.1, -1); window.__probe.st.camY = 3 })
  await set({ cloudK: 0.74, rain: 0.5 })
  await shot('fir_lineup_snow')
  await set({ dayP: 0.7, cloudK: 0.06 })
  await shot('fir_lineup_night')
}

await browser.close()
