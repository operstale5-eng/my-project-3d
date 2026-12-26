import fs from 'node:fs'
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=1900'],
})
const page = await browser.newPage({ viewport: { width: 64, height: 40 } })
const logs = []
page.on('console', m => logs.push(m.text()))
const TINY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
await page.route(/\.png$|\.jpe?g$|\.webp$/, r => r.fulfill({ contentType: 'image/png', body: Buffer.from(TINY.slice(22), 'base64') }))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=6', { waitUntil: 'domcontentloaded', timeout: 90000 })
// клик по кнопке (надёжный паттерн)
let clicked = false
for (let i = 0; i < 40 && !clicked; i++) {
  await new Promise(r => setTimeout(r, 2000))
  clicked = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(e => e.textContent?.includes('НАЧАТЬ'))
    if (b) { b.click(); return true }
    return false
  }).catch(() => false)
}
console.log('клик меню:', clicked)
let ready = false
for (let i = 0; i < 120 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => !!(window.__game && window.__game.player && window.__game.phase === 'playing')).catch(() => false) }
console.log('мир готов:', ready)
await page.evaluate(() => { window.__game.renderOff = true }).catch(() => {})
await new Promise(r => setTimeout(r, 4000))
const KEY = ['v263', 'егоза', 'отбойник', 'модель готова', 'ми-8', 'retrofit', 'паспорт']
console.log('ЛОГИ:', logs.filter(l => KEY.some(k => l.includes(k))).slice(0, 10).join(' || ') || '—')

// ВЕРТ: взлёт-тест кратко
const heli = await page.evaluate(() => {
  const g = window.__game, h = g.heli
  if (!h) return { err: 'нет' }
  // без board (аудио в headless не виновато — проверяем физику):
  h.riding = true
  const p = g.player
  p.driving = true
  let air = false, maxA = 0
  for (let i = 0; i < 110; i++) { p.keys['ShiftLeft'] = true; g.update(0.016); air = air || h.isAirborne; maxA = Math.max(maxA, h.pos.y) }
  p.keys['ShiftLeft'] = false
  h.riding = false
  p.driving = false
  return { loaded: h.loaded, взлетел: air, maxAlt: +maxA.toFixed(1), винты: !!(h.rotor && h.tailRotor) }
}).catch(e => ({ err: String(e).slice(0, 100) }))
console.log('ВЕРТ:', JSON.stringify(heli))

// РАДИО: bbox через position/scale группы
const radio = await page.evaluate(() => {
  const g = window.__game
  let out = null
  g.scene.traverse(o => {
    if (out || !o.name) return
    const n = String(o.name)
    if (n.includes('rbmstation')) {
      out = { name: n, scale: +o.scale.y.toFixed(3), h: +(24.3 * o.scale.y).toFixed(1), w: +(32.8 * o.scale.x).toFixed(1), pos: [+o.position.x.toFixed(0), +o.position.z.toFixed(0)] }
    }
  })
  return out
}).catch(e => ({ err: String(e).slice(0, 100) }))
console.log('РАДИО:', JSON.stringify(radio))

// СКРИН: гаражи + верт (render on, кадр вручную)
await page.evaluate(() => {
  const g = window.__game
  g.renderOff = false
  const h = g.heli
  g.camera.position.set(-598, 9.5, -110)
  g.camera.lookAt(-618, 8.5, -110)
  for (let i = 0; i < 3; i++) g.update(0.016)
  g.renderer.render(g.scene, g.camera)
  window.__s1 = g.renderer.domElement.toDataURL('image/png')
})
const d1 = await page.evaluate(() => window.__s1 || '')
fs.writeFileSync('/home/z/my-project/download/v263_гаражи_новые.png', Buffer.from(d1.split(',')[1], 'base64'))
console.log('скрин верт снят')
await browser.close()
