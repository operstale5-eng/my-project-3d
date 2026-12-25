import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2000'],
})
const page = await browser.newPage({ viewport: { width: 160, height: 100 } })
const logs = []
page.on('console', m => logs.push(m.text()))
const TINY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
await page.route(/\.png$|\.jpe?g$|\.webp$/, r => r.fulfill({ contentType: 'image/png', body: Buffer.from(TINY.slice(22), 'base64') }))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=6', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 120 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => !!(window.__game && window.__game.player && window.__game.phase === 'playing')).catch(() => false) }
await page.evaluate(() => { window.__game.renderOff = true }).catch(() => {})
let loaded = false
for (let i = 0; i < 10 && !loaded; i++) {
  await new Promise(r => setTimeout(r, 2000))
  loaded = await page.evaluate(() => window.__game?.heli?.loaded).catch(() => false)
}
console.log('ми-8 модель загружена:', loaded)
const st = await page.evaluate(() => {
  const g = window.__game
  const h = g.heli
  // посадка и полный цикл: газ вверх до отрыва
  const p = g.player
  p.pos.set(h.pos.x + 2, h.pos.y + 1, h.pos.z)
  const msg = h.board(p)
  // симулировать SHIFT 2.5 с (шаг до 1.0 → отрыв)
  for (let i = 0; i < 200; i++) {
    p.keys['ShiftLeft'] = true
    g.update(0.016)
  }
  return {
    msg: msg.slice(0, 40),
    boardable: h.boardable(p.pos),
    riding: h.riding,
    loaded: h.loaded,
    engineOn: h.engineOn,
    collective: +h.gasPct.toFixed(0),
    airborne: h.isAirborne,
    alt: +h.alt.toFixed(1),
    pos: [+h.pos.x.toFixed(0), +h.pos.y.toFixed(1), +h.pos.z.toFixed(0)],
  }
}).catch(e => ({ err: String(e).slice(0, 150) }))
console.log('ВЕРТОЛЁТ:', JSON.stringify(st))
console.log('МИ-8 ЛОГ:', logs.filter(l => l.includes('mi8')).join(' | ') || 'нет лога')
await browser.close()
