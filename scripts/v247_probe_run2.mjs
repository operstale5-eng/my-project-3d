// v247_probe_run2.mjs — доказательство неба v247 на реальном модуле skyv245:
// разворот луны (4 стороны), яркость луны, полоса галактики (где/какая
// яркая), снег. node scripts/v247_probe_run2.mjs
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const OUT = '/home/z/my-project'
const DIR = OUT + '/_probe247'
const CHROME = '/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome'
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

const browser = await chromium.launch({
  executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=1536', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('console', m => { const t = m.text(); if (/v245Sky|v247Sky|Error|error|warn/i.test(t)) log('console:', t.slice(0, 260)) })
page.on('crash', () => log('PAGE CRASH'))
page.on('pageerror', e => log('PAGEERROR:', String(e).slice(0, 300)))
await page.goto('http://127.0.0.1:8247/', { waitUntil: 'load', timeout: 120_000 })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const shot = async name => { const f = path.join(DIR, name + '.png'); await page.screenshot({ path: f, timeout: 60_000 }); log('скрин', name, fs.statSync(f).size) }
const set = async (o) => page.evaluate(o => { Object.assign(window.__probe.st, o); window.__probe.render(2); }, o)
const look = async (azDeg, elDeg) => page.evaluate(([a, e]) => {
  const az = a * Math.PI / 180, el = e * Math.PI / 180
  window.__probe.look(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
  window.__probe.render(2)
}, [azDeg, elDeg])
const waitFor = async (fn, ms, label) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await page.evaluate(fn)) return true } catch { /* noop */ } await sleep(300) } log('TIMEOUT', label); return false }

const okM = await waitFor(() => window.__probe.state().readyMoon, 90_000, 'луна')
const okT = await waitFor(() => window.__probe.state().readyTex, 90_000, 'карта луны')
const okD = await waitFor(() => window.__probe.state().readyMilky, 90_000, 'купол')
log('готово: луна', okM, '| карта 4096', okT, '| купол', okD)
log('info:', JSON.stringify(await page.evaluate(() => window.__probe.moonInfo())))

// ---- 1. разворот луны: какая сторона к камере ----
await set({ quality: 'high', cloudK: 0.06, rain: 0, fov: 20, dayP: 0.7 })
await look(212, 34)
const rots = []
for (const deg of [0, 90, 180, 270]) {
  await set({ moonRot: deg * Math.PI / 180 })
  rots.push([deg, await page.evaluate(() => window.__probe.moonDisc())])
}
log('сторона луны (поворот модели → метрика диска):')
for (const r of rots) log('   ', JSON.stringify(r))
await set({ moonRot: -Math.PI / 2 })

// ---- 2. яркость луны ----
for (const mi of [0.7, 0.85, 1.0, 1.2]) {
  await set({ moonI: mi })
  log(`луна fov20 moonI=${mi}:`, JSON.stringify(await page.evaluate(() => window.__probe.moonDisc())))
}
await set({ moonI: 1.0 })
await shot('v247_moon_fov20')
for (const q of ['high', 'low']) {
  await set({ quality: q, fov: 75 })
  await look(212, 34)
  await set({})
  log(`луна ${q} fov75:`, JSON.stringify(await page.evaluate(() => window.__probe.moonDisc(40))))
  await shot(`v247_moon_${q}_fov75`)
}

// ---- 3. полоса галактики: где и насколько яркая ----
await set({ quality: 'high' })
const views = [[212, 63, 'над луной (верх полосы)'], [250, 46, 'правое крыло'], [172, 46, 'левое крыло'], [292, 17, 'балдж у горизонта'], [212, 34, 'луна в центре'], [32, 60, 'противоположная сторона (без полосы)'], [212, 88, 'зенит']]
for (const [az, el, name] of views) {
  await look(az, el)
  await set({})
  log(`полоса аз=${az} выс=${el} ${name}:`, JSON.stringify(await page.evaluate(() => window.__probe.bandStats())))
}
await look(212, 63)
for (const b of [1.0, 1.5, 2.2, 3.0]) {
  await set({ milkyBoost: b })
  log(`полоса boost x${b}:`, JSON.stringify(await page.evaluate(() => window.__probe.bandStats())))
  await shot(`v247_band_x${b}`)
}
await set({ milkyBoost: 1.5 })
await look(212, 48)
await shot('v247_sky_moon_band')
await look(250, 46)
await shot('v247_sky_band_right')
await look(292, 14)
await shot('v247_sky_bulge')
await look(32, 60)
await shot('v247_sky_noband')
await set({ milkyFlip: true })
await look(212, 48)
await shot('v247_sky_moon_band_flip')
await set({ milkyFlip: false, quality: 'low' })
await look(212, 48)
await shot('v247_sky_moon_band_low')

// ---- 4. снег: луна и галактика в снегопаде ----
await set({ quality: 'high', cloudK: 0.74, rain: 0.5 })
await look(212, 34)
await set({})
log('снегопад (0.74) луна fov75:', JSON.stringify(await page.evaluate(() => window.__probe.moonDisc(40))))
await shot('v247_snow_moon')
await set({ cloudK: 0.3, rain: 0 })
await look(212, 63)
await set({})
log('облачно (0.30) полоса:', JSON.stringify(await page.evaluate(() => window.__probe.bandStats())))
await shot('v247_cloudy_band')

await browser.close()
