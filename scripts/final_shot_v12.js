// ============================================================
// v12: финальный смоук-скриншот — игрок с оружием на мосту,
// виден динамический прицел, компас с меткой зоны, HUD
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0 })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const ok = await page.evaluate(() => !!(window.__gameRef && window.__gameRef.current))
    if (ok) break
    await page.waitForTimeout(500)
  }

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.clock.getDelta = () => 1 / 60
    g.phase = 'playing'
    g.player.setState('ground')
    // выдаём АК-М с патронами
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: ['reddot', 'compensator'] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['762'] = 120
    g.player.pos.set(-315, 6.6, 291)   // палуба Каменского моста
    g.player.yaw = 2.4                 // взгляд вдоль моста
    g.player.pitch = 0.06
    g.zone.radius = 260               // зона близко — метка на компасе будет видна
    g.zone.center.set(-500, 400)
    g.zone.state = 'waiting'
    g.zone.timer = 999
  })
  // пара кадров для HUD + накачка moveBlend (бег) — прицел разойдётся
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.keys['KeyW'] = true
    g.player.keys['ShiftLeft'] = true
    for (let i = 0; i < 45; i++) g.update()
    g.player.keys['KeyW'] = false
    g.player.keys['ShiftLeft'] = false
    g.debugSkipRender = false
    g.update()
    g.camera.updateMatrixWorld(true)
  })
  await page.waitForTimeout(400)
  await page.screenshot({ path: '/tmp/v12_final_gameplay.png' })

  // вид с 2 этажа таунхауса (проверка этажности + городской вид)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    // телепорт в Центральный: ищем таунхаус через лут-споты? просто стоим на месте 2 этажа дома (60,60)
    g.player.pos.set(60, 25.34, 56)
    g.player.yaw = Math.PI
    g.player.pitch = 0.15
    g.debugSkipRender = false
    g.update()
    g.camera.updateMatrixWorld(true)
  })
  await page.waitForTimeout(300)
  await page.screenshot({ path: '/tmp/v12_final_floor2.png' })

  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  console.log('скриншоты сняты, ошибок:', errors.length)
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
