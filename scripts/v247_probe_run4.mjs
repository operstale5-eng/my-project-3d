// v247_probe_run4.mjs — ёлки, проверка атласа и нарядной ёлки после фиксов:
// альфа-гистограмма атласа (пустые/полные/промежуточные пиксели), шейдерные
// ошибки (glow+snow после фикса vColor.rgb), новогодняя крупно днём и ночью.
// node scripts/v247_probe_run4.mjs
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
let shaderErrors = 0
page.on('console', m => { const t = m.text(); if (/Shader Error|not compiled|ERROR: 0:/.test(t)) { shaderErrors++; log('SHADER:', t.slice(0, 260)) } })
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

await set({ quality: 'high', dayP: 0.3, cloudK: 0.08, rain: 0, fov: 60 })
log('кит:', JSON.stringify(await page.evaluate(async () => (await window.__probeFir.load(false)).protos)))
log('линейка:', JSON.stringify(await page.evaluate(() => window.__probeFir.lineup(7))))
await page.evaluate(() => { window.__probeFir.show(true) })
log('атласы:', JSON.stringify(await page.evaluate(() => window.__probeFir.atlasStats()), null, 1))

// нарядная ёлка: день, снег-шейдер включён (как в игре)
log('новогодняя placed:', await page.evaluate(() => window.__probeFir.place('xmas_tree', 0, 20, 5.4)))
log('снег материалов:', await page.evaluate(() => window.__probeFir.snow(true)))
await cam(6, 3.2, 26, 0, 2.6, 20)
await shot('fir_xmas_snow')
await set({ dayP: 0.7, cloudK: 0.05 })
await cam(6, 3.2, 26, 0, 2.6, 20)
await shot('fir_xmas_night')
log('шейдерных ошибок:', shaderErrors)
await browser.close()
