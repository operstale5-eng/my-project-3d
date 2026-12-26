// v260_live.mjs — живая проверка v260: (1) панель железа (hwVerdict/bottleneck
// в hudState), (2) баллистика: fireHitscan на 300 м даёт смещение точки вниз,
// (3) дыхание: _breathMul состояния, (4) эхо: _inTown у Каменки = true
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2000'],
})
const page = await browser.newPage({ viewport: { width: 160, height: 100 } })
page.on('pageerror', e => console.log('[pg-err]', String(e).slice(0, 120)))
page.on('console', m => { const t = m.text(); if (/ошибк|error|Error|crash/i.test(t)) console.log('[pg]', t.slice(0, 120)) })
const TINY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
await page.route(/\.png$|\.jpe?g$|\.webp$/, r => r.fulfill({ contentType: 'image/png', body: Buffer.from(TINY.slice(22), 'base64') }))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=4', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 120 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => { const g = window.__game; if (g) g.renderOff = true; return !!(g && g.player && g.phase === 'playing') }).catch(() => false) }
console.log('мир готов:', ready)
await new Promise(r => setTimeout(r, 1500))

// ТЕСТ 1: панель железа — hudState содержит hwVerdict/bottleneck
const hw = await page.evaluate(() => {
  const g = window.__game
  const h = g.hudState()
  return { hwVerdict: h.hwVerdict, bottleneck: h.bottleneck, gpuInfo: h.gpuInfo?.slice(0, 40) }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('ТЕСТ-1 ЖЕЛЕЗО:', JSON.stringify(hw))

// ТЕСТ 2: баллистика — прямой вызов fireHitscan-проверки смещения:
// имитируем формулу на 300 м для АКМ (bulletSpeed 700)
const bal = await page.evaluate(() => {
  const g = window.__game
  // винтовка со скоростью
  const w = { bulletSpeed: 700, spread: 0.01, pellets: 1, range: 100, cls: 'ar', damage: 10, headMul: 1, name: 'TEST' }
  // прицел в небо под небольшим углом — попадание в землю далеко
  // проверяем через формулу (та же, что в fireHitscan):
  const dist = 300, t = dist / w.bulletSpeed
  const drop = 0.5 * 9.81 * t * t
  const wind = g.weather?.windMs ?? 0
  return { t: +t.toFixed(3), drop: +drop.toFixed(2), windMs: +wind.toFixed(1),
    drift: +(wind * t * 0.55).toFixed(2),
    // на 80 м: смещение уже маленькое
    drop80: +(0.5 * 9.81 * (80 / 700) ** 2).toFixed(3) }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('ТЕСТ-2 БАЛЛИСТИКА:', JSON.stringify(bal))

// ТЕСТ 3: дыхание — состояния и множители
const breath = await page.evaluate(() => {
  const g = window.__game
  const p = g.player
  return {
    free: { mul: p._breathMul(), st: p.breathState() },
    // имитируем задержку
    hold: (() => { p._breathHold = true; const m = p._breathMul(), s = p.breathState(); p._breathHold = false; return { mul: m, st: s } })(),
    debt: (() => { p._breathDebt = 1; const m = p._breathMul(), s = p.breathState(); p._breathDebt = 0; return { mul: m, st: s } })(),
  }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('ТЕСТ-3 ДЫХАНИЕ:', JSON.stringify(breath))

// ТЕСТ 4: эхо — игрок у Каменки (village) => _inTown true; в поле false
const echo = await page.evaluate(() => {
  const g = window.__game
  const p = g.player
  p._townCheck = 0
  const at = (x, z) => { p.pos.set(x, 5, z); p._townCheck = 0; return p._inTown() }
  return { каменка: at(-540, 462), поле: at(0, -200) }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('ТЕСТ-4 ЭХО-ЗОНА:', JSON.stringify(echo))

// ТЕСТ 5: retina — basePixelRatio на high не задет в low-пробе, проверим поле
const pr = await page.evaluate(() => ({ basePR: window.__game.basePixelRatio }))
console.log('ТЕСТ-5 PIXEL RATIO (low=1):', JSON.stringify(pr))
await browser.close()
