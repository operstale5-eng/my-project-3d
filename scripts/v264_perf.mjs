// v264_perf.mjs — замер производительности + скрины исправлений
// (колючка на «ЩИТЕ», отбойники на мосту, снегопад)
import fs from 'node:fs'
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=1900'],
})
const page = await browser.newPage({ viewport: { width: 320, height: 200 } })
const logs = []
page.on('console', m => logs.push(m.text()))
const TINY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
await page.route(/\.png$|\.jpe?g$|\.webp$/, r => r.fulfill({ contentType: 'image/png', body: Buffer.from(TINY.slice(22), 'base64') }))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=6', { waitUntil: 'domcontentloaded', timeout: 90000 })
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
console.log('ЛОГИ:', logs.filter(l => l.includes('v263') || l.includes('егоз') || l.includes('отбойник') || l.includes('ми-8')).slice(0, 6).join(' || ') || '—')

// ---- ЗАМЕР: один рендер-кадр для draw calls + логика без рендера ----
const perf = await page.evaluate(() => {
  const g = window.__game
  g.renderOff = false
  g.update(0.016)
  g.renderer.render(g.scene, g.camera)
  const calls = g.renderer.info.render.calls
  const tris = g.renderer.info.render.triangles
  g.renderOff = true
  return { drawCalls: calls, trisK: Math.round(tris / 1000), geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures, programs: g.renderer.info.programs?.length ?? null }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('РЕНДЕР:', JSON.stringify(perf))

// ---- СКРИН 1: КОЛЮЧКА на «ЩИТЕ» (забор ПО-2, юго-восточный угол) ----
await page.evaluate(() => {
  const g = window.__game
  g.renderOff = false
  g.camera.position.set(60 + 40, 26 + 3, -140 + 36)
  g.camera.lookAt(60 + 33, 26 + 1.5, -140 + 33)
  for (let i = 0; i < 3; i++) g.update(0.016)
  g.renderer.render(g.scene, g.camera)
  window.__s1 = g.renderer.domElement.toDataURL('image/png')
  g.renderOff = true
}).catch(() => {})
const d1 = await page.evaluate(() => window.__s1 || '').catch(() => '')
if (d1) fs.writeFileSync('/home/z/my-project/download/v264_колючка_щит.png', Buffer.from(d1.split(',')[1], 'base64'))
console.log('скрин колючки:', d1 ? 'ок' : 'нет')

// ---- СКРИН 2: МОСТ с отбойниками (мост Р-16 у разъезда Полдень) ----
await page.evaluate(() => {
  const g = window.__game
  const B = window.__game ? (g.constructor, null) : null
  // найти ближайший мост: BRIDGES не экспортирован в window — телепорт по
  // известной географии: мост Р-16 «Разъезд Полдень → Центральный» через бухту
  g.renderOff = false
  // мост Р-16 ПОЛДЕНЬ→ЦЕНТРАЛЬНЫЙ над бухтой: середина оси
  g.camera.position.set(-45, 16, 230)
  g.camera.lookAt(-30, 9, 215)
  for (let i = 0; i < 3; i++) g.update(0.016)
  g.renderer.render(g.scene, g.camera)
  window.__s2 = g.renderer.domElement.toDataURL('image/png')
  g.renderOff = true
}).catch(() => {})
const d2 = await page.evaluate(() => window.__s2 || '').catch(() => '')
if (d2) fs.writeFileSync('/home/z/my-project/download/v264_мост_отбойники.png', Buffer.from(d2.split(',')[1], 'base64'))
console.log('скрин моста:', d2 ? 'ок' : 'нет')
await browser.close()
