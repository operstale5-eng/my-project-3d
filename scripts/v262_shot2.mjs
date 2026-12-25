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
const state = await page.evaluate(() => {
  const g = window.__game
  const w = g.weather
  w.stateAt = () => ({ cloud: 0.98, rain: 0.97, storm: 0, fog: 0.6 })
  // поднять камеру — ракурс на базу
  g.camera.position.set(80, 34, -100)
  return { raf_жив: typeof requestAnimationFrame, snowK_до: +w.snowK.toFixed(2), phase: g.phase }
})
await new Promise(r => setTimeout(r, 2000))
const state2 = await page.evaluate(() => {
  const g = window.__game
  return { snowK_через_2с: +g.weather.snowK.toFixed(2), label: g.weather.label(),
    drawRange: g.snowfall.geo.drawRange.count, fogFar: +g.scene.fog.far.toFixed(1) }
})
console.log('ПОСЛЕ ПОДМЕНЫ:', JSON.stringify(state), '→', JSON.stringify(state2))
await page.screenshot({ path: '/home/z/my-project/download/v262_буря_на_базе.png' })
console.log('скрин снят')
await browser.close()
