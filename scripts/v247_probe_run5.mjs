// v247_probe_run5.mjs — дальность ёлок после фикса альфы атласа: плотные
// карточки не исчезали ни на каком мипе; у вырезанной хвои мипы усредняют
// альфу — проверяем, не «тают» ли ёлки с расстоянием. Шесть одинаковых
// ёлок на шести азимутах (по одной в кадре), камера в центре: считаем
// пиксели дерева; tree·d² ≈ const, пока силуэт не «худеет».
// node scripts/v247_probe_run5.mjs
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

const DS = [12, 30, 60, 120, 240, 480]
await set({ quality: 'high', dayP: 0.3, cloudK: 0.08, rain: 0, fov: 60 })
await page.evaluate(async () => await window.__probeFir.load(false))
await page.evaluate((ds) => {
  window.__probeFir.show(true)
  ds.forEach((d, i) => {
    const az = i * Math.PI / 3
    window.__probeFir.place('fir_large', -Math.cos(az) * d, Math.sin(az) * d, 7)
  })
  window.__probeFir.snow(true)
}, DS)
for (const [i, d] of DS.entries()) {
  const az = i * Math.PI / 3
  const r = await page.evaluate(([x, z]) => {
    const p = window.__probe
    p.camAt(0, 3.5, 0, x, 3.5, z)
    p.render(2)
    return p.frameStats()
  }, [-Math.cos(az) * d, Math.sin(az) * d])
  log(`d=${String(d).padStart(3)} м: пикселей дерева ${String(r.tree).padStart(6)} | tree·d²/1000 = ${(r.tree * d * d / 1000).toFixed(1)} | очень тёмных ${r.dark}`)
}
await browser.close()
