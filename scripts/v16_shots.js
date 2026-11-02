// ============================================================
// v16 СКРИНШОТЫ: бочки, мотоцикл, БИЗОН в руках, АЗС
// Запуск: bun scripts/v16_shots.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const URL = 'http://localhost:3000'

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 300)))
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) break
    await page.waitForTimeout(500)
  }

  // быстрая высадка
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
    g.player.pos.set(465, 8, 175)
    g.player.setState('parachute')
  })
  await page.waitForTimeout(3000)
  await page.evaluate(() => { window.__gameRef.current.player.setState('ground') })

  // ---- 1. БИЗОН в руках (у АЗС) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    g.player.pos.set(465, 5.9, 177)
    g.player.setState('ground')
    g.player.grounded = true
    g.player.hp = 100
    g.player.inv.slots[0] = { weaponId: 'bizon', mag: 64, att: ['reddot'] }
    g.player.inv.activeSlot = 0
    g.player.yaw = Math.PI * 0.75
    g.player.pitch = -0.04
  })
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'download/v16_bizon.png' })

  // ---- 2. НАГАД в руках ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.inv.slots[2] = { weaponId: 'nagant', mag: 7, att: [] }
    g.player.inv.activeSlot = 2
  })
  await page.waitForTimeout(700)
  await page.screenshot({ path: 'download/v16_nagant.png' })

  // ---- 3. АЗС со стороны дороги (пилон + навес) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.inv.activeSlot = 0
    g.player.pos.set(487, 6.2, 186)
    g.player.setState('ground')
    g.player.grounded = true
    const dx = 465 - 487, dz = 172 - 186
    g.player.yaw = Math.atan2(-dx, -dz)
    g.player.pitch = -0.02
  })
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'download/v16_gas_road.png' })

  // ---- 4. Бочки на АЗС (восточный ряд) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(476, 5.9, 170.5)
    g.player.setState('ground')
    g.player.grounded = true
    const dx = 471.8 - 476, dz = 169.4 - 170.5
    g.player.yaw = Math.atan2(-dx, -dz)
    g.player.pitch = -0.02
  })
  await page.waitForTimeout(700)
  await page.screenshot({ path: 'download/v16_barrels.png' })

  // ---- 5. Взрыв бочки (кадр в процессе) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.barrels.barrels.find(x => !x.destroyed)
    g.player.pos.set(b.x + 8, b.y, b.z)
    g.player.setState('ground')
    g.player.grounded = true
    g.player.hp = 300
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['762'] = 90
    g.player.switchTimer = 0
    const dx = b.x - g.player.pos.x, dz = b.z - g.player.pos.z
    g.player.yaw = Math.atan2(-dx, -dz)
    g.player.pitch = Math.atan2(-1.07, Math.hypot(dx, dz))
  })
  await page.evaluate(() => { window.__gameRef.current.player.tryFire() })
  await page.waitForTimeout(160)
  await page.screenshot({ path: 'download/v16_boom.png' })

  // ---- 6. Мотоцикл крупно ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const m = g.vehicles.vehicles.find(v => v.kind === 'moto')
    m.pos.set(460, 5.75, 174)
    m.yaw = 0.8
    m.collider.cx = 460; m.collider.cz = 174
    g.player.pos.set(455, 5.9, 170)
    g.player.setState('ground')
    g.player.grounded = true
    const dx = 460 - 455, dz = 174 - 170
    g.player.yaw = Math.atan2(-dx, -dz)
    g.player.pitch = -0.06
  })
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'download/v16_moto.png' })

  // ---- 7. Миникарта с АЗС ----
  await page.keyboard.press('KeyM')
  await page.waitForTimeout(700)
  await page.screenshot({ path: 'download/v16_map.png' })
  await page.keyboard.press('KeyM')

  await browser.close()
  console.log('✓ скриншоты сняты')
}

main().catch(e => { console.error('FATAL', e); process.exit(2) })
