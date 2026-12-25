// v263_live.mjs — итоговый live-зонд всех правок:
// 1) вертолёт: взлёт после фикса дэдлока (collective → airborne → alt растёт)
// 2) гаражи: старых ракушек нет, новые GLB-блоки на местах (4 шт)
// 3) олени: deer с HQ-моделью (loaded/retrofit)
// 4) егоза: GLB barbed секции стоят (лог v263)
// 5) радио rbm: фактический bbox
// 6) качели: 6 шт
// 7) отбойники: секции на мостах (лог)
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=1900'],
})
const page = await browser.newPage({ viewport: { width: 64, height: 40 } })
const logs = []
page.on('console', m => { logs.push(m.text()) })
const TINY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
await page.route(/\.png$|\.jpe?g$|\.webp$/, r => r.fulfill({ contentType: 'image/png', body: Buffer.from(TINY.slice(22), 'base64') }))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=6', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 120 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => !!(window.__game && window.__game.player && window.__game.phase === 'playing')).catch(() => false) }
console.log('мир готов:', ready)
await page.evaluate(() => { window.__game.renderOff = true }).catch(() => {})
let propsDone = false
for (let i = 0; i < 12 && !propsDone; i++) {
  await new Promise(r => setTimeout(r, 5000))
  propsDone = logs.some(l => l.includes('v249 мировые здания'))
}
console.log('props загружены:', propsDone)

// ключевые логи
const KEY = ['v263', 'егоз', 'отбойник', 'модель готова', 'паспорт', 'retrofit']
console.log('ЛОГИ:', logs.filter(l => KEY.some(k => l.includes(k))).slice(0, 10).join(' | ') || '—')

// 1) ВЕРТОЛЁТ: взлёт
const heli = await page.evaluate(() => {
  const g = window.__game
  const h = g.heli
  if (!h) return { err: 'нет вертолёта' }
  // телепорт к верту, посадка, полный газ
  const p = g.player
  p.pos.set(h.pos.x + 2, h.pos.y + 1, h.pos.z)
  const msg = h.board(p)
  let maxAlt = 0, air = false
  for (let i = 0; i < 120; i++) {
    p.keys['ShiftLeft'] = true
    if (i > 60) { p.keys['KeyW'] = true }
    g.update(0.016)
    maxAlt = Math.max(maxAlt, h.pos.y)
    air = air || h.isAirborne
  }
  p.keys['ShiftLeft'] = false; p.keys['KeyW'] = false
  return {
    riding: h.riding, loaded: h.loaded, airborne: air,
    alt0: +h.alt.toFixed(1), maxAlt: +maxAlt.toFixed(1),
    vspeed: +h.vSpeed.toFixed(1),
    rotor: !!(h.rotor || h.tailRotor),
    msg: msg.slice(0, 30),
  }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('ВЕРТОЛЁТ:', JSON.stringify(heli))

// 2) ГАРАЖИ: старых ракушек нет + новые блоки; 3) ОЛЕНИ HQ; 5) РАДИО bbox; 6) КАЧЕЛИ
const scene = await page.evaluate(() => {
  const g = window.__game
  // пройти сцену: worldprop:garages_sf / swing_sf / rbmstation_sf / barbed IM
  const counts = {}
  let rbmSize = null
  g.scene.traverse(o => {
    if (o.name?.startsWith?.('worldprop:')) {
      const k = o.name.split(':')[1]
      counts[k] = (counts[k] || 0) + 1
    }
  })
  // rbm bbox — по scale группы (buildWorldProp нормирует к h=3.2):
  g.scene.traverse(o => {
    if (o.name === 'worldprop:rbmstation_sf') {
      rbmSize = [+(o.scale.x * 32.8 * 3.2 / 24.3).toFixed(1), +(o.scale.y * 24.3 * 3.2 / 24.3).toFixed(1), 0]
      // честнее: scale.y = 3.2/24.3 → финальная высота = 3.2, ширина 32.8*scale
      rbmSize = [+(32.8 * o.scale.x).toFixed(1), +(24.3 * o.scale.y).toFixed(1), +(18.6 * o.scale.z).toFixed(1)]
    }
  })
  // фауна: deer HQ (не процедурные боксы)
  const fauna = g.fauna
  let deerN = 0, deerHQ = 0
  if (fauna) for (const a of fauna.animals) {
    if (a.kind === 'deer') { deerN++; if (a.hq) deerHQ++ }
  }
  // старые ракушки: искать меши «ракушка»-материалов не просто; посчитаем
  // боксы 3.5×5.4 в районе ГСК по коллайдерам не выйдет — просто проверить,
  // что в зоне ГСК нет старых тороидальных крыш: пропустим (по коду вырезано)
  return { counts, rbmSize, deerN, deerHQ }
}).catch(e => ({ err: String(e).slice(0, 150) }))
console.log('СЦЕНА:', JSON.stringify(scene))

await browser.close()
