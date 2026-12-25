import fs from 'node:fs'
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=1900'],
})
const page = await browser.newPage({ viewport: { width: 800, height: 500 } })
const logs = []
page.on('console', m => logs.push(m.text()))
const TINY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
await page.route(/\.png$|\.jpe?g$|\.webp$/, r => r.fulfill({ contentType: 'image/png', body: Buffer.from(TINY.slice(22), 'base64') }))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=6', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 120 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => !!(window.__game && window.__game.player && window.__game.phase === 'playing')).catch(() => false) }
await new Promise(r => setTimeout(r, 3000))
let heliOk = false
for (let i = 0; i < 20 && !heliOk; i++) {
  await new Promise(r => setTimeout(r, 2000))
  heliOk = await page.evaluate(() => window.__game?.heli?.loaded).catch(() => false)
}
console.log('ми-8 загружен:', heliOk)
console.log('ЛОГИ:', logs.filter(l => l.includes('v263') || l.includes('v258') || l.includes('егоза') || l.includes('отбойник') || l.includes('паспорт')).slice(0, 8).join(' | '))
// скрин 1: ГСК-гаражи новые
await page.evaluate(() => {
  const g = window.__game
  g.camera.position.set(-592, 12, -110)
  g.camera.lookAt(-614, 8.5, -110)
  for (let i = 0; i < 3; i++) g.update(0.016)
  g.renderer.render(g.scene, g.camera)
  window.__shot1 = g.renderer.domElement.toDataURL('image/png')
})
const d1 = await page.evaluate(() => window.__shot1 || '')
fs.writeFileSync('/home/z/my-project/download/v263_гаражи_новые.png', Buffer.from(d1.split(',')[1], 'base64'))
console.log('скрин гаражей снят')
// скрин 2: вертолёт на площадке базы (винт крутится при engineOn? — на стоянке заглушен; просто вид)
await page.evaluate(() => {
  const g = window.__game
  const camY = g.heli ? g.heli.pos.y + 3 : 29
  g.camera.position.set(133, camY + 2, -172)
  g.camera.lookAt(g.heli.pos.x, g.heli.pos.y + 1, g.heli.pos.z)
  for (let i = 0; i < 3; i++) g.update(0.016)
  g.renderer.render(g.scene, g.camera)
  window.__shot2 = g.renderer.domElement.toDataURL('image/png')
})
const d2 = await page.evaluate(() => window.__shot2 || '')
fs.writeFileSync('/home/z/my-project/download/v263_вертолёт.png', Buffer.from(d2.split(',')[1], 'base64'))
console.log('скрин вертолёта снят')
await browser.close()
