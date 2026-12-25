// v247_probe_run6.mjs — нарядная ёлка-герой (клон оригинальной сцены):
// материалы автора (эмиссия гирлянды/звезды, металл мишуры и шаров) и
// видна ли гирлянда ночью (яркие пиксели).
// node scripts/v247_probe_run6.mjs
import { chromium } from 'playwright'
import fs from 'node:fs'

const CHROME = '/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome'
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const browser = await chromium.launch({
  executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=1536', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('crash', () => log('PAGE CRASH'))
page.on('pageerror', e => log('PAGEERROR:', String(e).slice(0, 300)))
await page.goto('http://127.0.0.1:8247/', { waitUntil: 'load', timeout: 120_000 })
const set = async (o) => page.evaluate(o => { Object.assign(window.__probe.st, o); window.__probe.render(2); }, o)

await set({ quality: 'high', dayP: 0.3, cloudK: 0.08, rain: 0, fov: 60 })
await page.evaluate(async () => await window.__probeFir.load(false))
await page.evaluate(() => {
  window.__probeFir.show(true)
  window.__probeFir.place('xmas_tree', 0, 20, 5.4)
  window.__probeFir.snow(true)
})
log('материалы героя:', JSON.stringify(await page.evaluate(() => window.__probe.heroInfo()), null, 0))
await page.evaluate(() => { window.__probe.camAt(6, 3.2, 26, 0, 2.6, 20); window.__probe.render(2) })
log('день, яркие пиксели:', JSON.stringify(await page.evaluate(() => window.__probe.brightStats(200))))
await set({ dayP: 0.7, cloudK: 0.05 })
await page.evaluate(() => { window.__probe.camAt(6, 3.2, 26, 0, 2.6, 20); window.__probe.render(2) })
log('ночь, яркие пиксели (>140):', JSON.stringify(await page.evaluate(() => window.__probe.brightStats(140))))
await browser.close()
