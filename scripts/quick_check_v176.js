// Быстрая проверка v176: только консоль-логи загрузки + скриншот колеса.
// Без телепортов/долгих ожиданий — максимум 3 минуты.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('node:fs')
fs.mkdirSync('/tmp/shots_v176', { recursive: true })

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const logs = []
  page.on('console', m => {
    const t = m.text()
    if (/\[props\]|\[nature\]|колесо|Припять|фотореал|cab|fail/i.test(t)) logs.push(t.slice(0, 200))
  })
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 30000 })
  // ждём появления ключевых логов (максимум 100 с)
  const t0 = Date.now()
  let wheelOk = null, natureOk = null
  while (Date.now() - t0 < 100000) {
    await page.waitForTimeout(5000)
    wheelOk = logs.find(l => /колесо «Припять» установлено/.test(l))
    natureOk = logs.find(l => /фотореал-кит/.test(l))
    if (wheelOk && natureOk) break
  }
  console.log('=== ЛОГИ ЗАГРУЗКИ ===')
  logs.forEach(l => console.log(' ', l))
  console.log('=== КОЛЕСО:', wheelOk || 'НЕ ЗАГРУЗИЛОСЬ (лога нет)')
  console.log('=== ПРИРОДА:', natureOk || 'нет лога кита')
  // проверка сцены: кабинок в parkAnim
  try {
    const info = await page.evaluate(() => {
      const g = window.__gameRef?.current
      if (!g) return null
      const pa = g.world.parkAnim
      return {
        gondolas: pa.gondolas.length,
        wheelY: +pa.wheel.position.y.toFixed(2),
        wheelRotZ: +pa.wheel.rotation.z.toFixed(4),
        spinKids: pa.wheel.children.length,
      }
    })
    console.log('=== СЦЕНА:', JSON.stringify(info))
    // вращение за 4 с
    await page.waitForTimeout(4000)
    const rot2 = await page.evaluate(() => window.__gameRef?.current?.world.parkAnim.wheel.rotation.z.toFixed(4))
    console.log('=== ВРАЩЕНИЕ:', info && rot2, '→', rot2 !== undefined && info && +rot2 > info.wheelRotZ ? 'КРУТИТСЯ ✓' : 'НЕ КРУТИТСЯ ✗')
    // телепорт к колесу + скриншот
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(120, 30, 485)
      g.player.vel.set(0, 0, 0)
      g.player.setState('ground')
      g.player.yaw = Math.PI
    })
    await page.waitForTimeout(2500)
    await page.screenshot({ path: '/tmp/shots_v176/wheel.png' })
    console.log('=== СКРИНШОТ: /tmp/shots_v176/wheel.png')
  } catch (e) {
    console.log('СЦЕНА-ОШИБКА:', String(e).slice(0, 150))
  }
  await browser.close()
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 200)); process.exit(2) })
