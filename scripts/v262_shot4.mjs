import fs from 'node:fs'
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2000'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=4', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 120 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => !!(window.__game && window.__game.player && window.__game.phase === 'playing')).catch(() => false) }
await new Promise(r => setTimeout(r, 2000))
// буря + 40 кадров + ЯВНЫЙ renderer.render (headless rAF заморожен —
// canvas иначе держит кадр старта) + toDataURL
await page.evaluate(() => {
  const g = window.__game
  g.weather.stateAt = () => ({ cloud: 0.98, rain: 0.97, storm: 0, fog: 0.6 })
  g.camera.position.set(80, 34, -100)
  g.camera.lookAt(60, 26, -140)
  for (let i = 0; i < 40; i++) g.update(0.016)
  g.renderer.render(g.scene, g.camera)
  window.__shot = g.renderer.domElement.toDataURL('image/png')
})
const data = await page.evaluate(() => ({ shot: window.__shot || '' }))
fs.writeFileSync('/home/z/my-project/download/v262_буря_на_базе.png', Buffer.from(data.shot.split(',')[1], 'base64'))
console.log('скрин снят (явный рендер),', Math.round(data.shot.length / 1024), 'КБ')
await browser.close()
