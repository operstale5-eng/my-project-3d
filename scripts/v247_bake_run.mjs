// v247_bake_run.mjs — запустить запекалку карты луны и сохранить JPG.
// node scripts/v247_bake_run.mjs [face] [half|byte]
import { chromium } from 'playwright'
import fs from 'node:fs'

const OUT = '/home/z/my-project/_probe247'
const CHROME = '/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome'
const face = Number(process.argv[2] ?? 2048)
const half = (process.argv[3] ?? 'half') === 'half'
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const browser = await chromium.launch({
  executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=2600', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
page.on('console', m => { const t = m.text(); if (/error|warn|THREE/i.test(t)) log('console:', t.slice(0, 240)) })
page.on('crash', () => log('PAGE CRASH'))
page.on('pageerror', e => log('PAGEERROR:', String(e).slice(0, 300)))
await page.goto('http://127.0.0.1:8247/bake', { waitUntil: 'load', timeout: 120_000 })
await page.evaluate(([f, h]) => { window.__bake.st.face = f; window.__bake.st.half = h; window.__bake.run() }, [face, half])
const t0 = Date.now()
while (Date.now() - t0 < 540_000) {
  const s = await page.evaluate(() => ({ ...window.__bake.st, url: '' }))
  if (/^done|^error/.test(s.state)) { log('состояние:', JSON.stringify(s)); break }
  await new Promise(r => setTimeout(r, 2000))
}
const st = await page.evaluate(() => ({ ...window.__bake.st, url: '' }))
if (/^done/.test(st.state)) {
  const url = await page.evaluate(() => window.__bake.st.url)
  const b = Buffer.from(url.split(',')[1], 'base64')
  fs.writeFileSync(OUT + '/moon_equirect_raw.jpg', b)
  log('сохранено moon_equirect_raw.jpg', b.length, 'байт, средняя яркость', st.mean, 'трис', st.tris)
} else log('НЕ УДАЛОСЬ:', JSON.stringify(st))
await browser.close()
