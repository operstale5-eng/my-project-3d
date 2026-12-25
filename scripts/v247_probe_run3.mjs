// v247_probe_run3.mjs — ёлки БЕЗ оригинальных сцен (в 4-ГБ песочнице четыре
// сцены с 4K-текстурами роняют страницу): игровые (упакованные) модели
// 4 видов + новогодняя; вид «как на Sketchfab» (снег-шейдер выкл) и
// зимний (вкл); нормали хвои (сколько уйдёт в снег); ночь с луной.
// node scripts/v247_probe_run3.mjs
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const DIR = '/home/z/my-project/_probe247'
const CHROME = '/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome'
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const browser = await chromium.launch({
  executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=1536', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('console', m => { const t = m.text(); if (/nature|Error|error|warn/i.test(t)) log('console:', t.slice(0, 300)) })
page.on('crash', () => log('PAGE CRASH'))
page.on('pageerror', e => log('PAGEERROR:', String(e).slice(0, 300)))
await page.goto('http://127.0.0.1:8247/', { waitUntil: 'load', timeout: 120_000 })
const shot = async name => { const f = path.join(DIR, name + '.png'); await page.screenshot({ path: f, timeout: 60_000 }); log('скрин', name, fs.statSync(f).size) }
const set = async (o) => page.evaluate(o => { Object.assign(window.__probe.st, o); window.__probe.render(2); }, o)
const cam = async (x, y, z, tx, ty, tz) => page.evaluate(([x, y, z, tx, ty, tz]) => {
  const p = window.__probe
  p.camAt(x, y, z, tx, ty, tz)
  p.render(2)
}, [x, y, z, tx, ty, tz])
const snow = async v => page.evaluate(v => window.__probeFir.snow(v), v)
const NAMES = ['fir_large', 'fir_large2', 'fir_mid', 'fir_small']
const HEIGHTS = [7, 7, 6, 2.2]

await set({ quality: 'high', dayP: 0.3, cloudK: 0.08, rain: 0, fov: 60 })
const r = await page.evaluate(async () => await window.__probeFir.load(false))
log('кит:', JSON.stringify(r).slice(0, 700))
log('прототипы:', JSON.stringify(await page.evaluate(() => window.__probeFir.protoInfo())))
const dbg = await page.evaluate(() => { const d = window.__probeFir.dbg(); try { return d ? d() : null } catch { return String(d).slice(0, 200) } })
log('pack debug:', JSON.stringify(dbg ?? null).slice(0, 1800))
log('линейка:', JSON.stringify(await page.evaluate(() => window.__probeFir.lineup(7))))
await page.evaluate(() => { window.__probeFir.show(true) })
log('нормали (доля вершин вверх/вбок/вниз):', JSON.stringify(await page.evaluate(() => window.__probeFir.upStats())))

// ---- вид «как на Sketchfab»: снег-шейдер выключен ----
await snow(false)
await cam(4, 5, 0, -12, 4, 0)
await shot('fir_lineup_nosnow')
for (let i = 0; i < 4; i++) {
  const z = (i - 1.5) * 7
  const h = HEIGHTS[i]
  const d = NAMES[i] === 'fir_small' ? 3.6 : 9
  await cam(-12 + d * 0.72, h * 0.5, z + d * 0.7, -12, h * 0.48, z)
  await shot(`fir_${NAMES[i]}_nosnow`)
}
// ---- зимний вид (снег-шейдер, как в игре) ----
log('снег-шейдер материалов:', await snow(true))
await cam(4, 5, 0, -12, 4, 0)
await shot('fir_lineup_snow')
for (let i = 0; i < 4; i++) {
  const z = (i - 1.5) * 7
  const h = HEIGHTS[i]
  const d = NAMES[i] === 'fir_small' ? 3.6 : 9
  await cam(-12 + d * 0.72, h * 0.5, z + d * 0.7, -12, h * 0.48, z)
  await shot(`fir_${NAMES[i]}_snow`)
}
// ---- новогодняя (нарядная) ----
log('новогодняя placed:', await page.evaluate(() => window.__probeFir.place('xmas_tree', 0, 20, 5.4)))
await page.evaluate(() => window.__probeFir.snow(true))
await cam(6, 3.2, 26, 0, 2.6, 20)
await shot('fir_xmas_snow')
// ---- ночь с луной и снегопад ----
await set({ dayP: 0.7, cloudK: 0.05, rain: 0, fov: 60 })
await cam(4, 5, 0, -12, 4, 0)
await page.evaluate(() => { window.__probe.look(-0.55, 0.42, 0.72); window.__probe.render(2) })
await shot('fir_night_moon')
await set({ cloudK: 0.74, rain: 0.5 })
await page.evaluate(() => { window.__probe.render(2) })
await shot('fir_snowfall')
await browser.close()
