// ============================================================
// v14: скриншоты новых фич (Playwright)
//  1. Болт молнии в дождливом матче (новая страница на попытку)
//  2. Джип едет по палубе Каменского моста
// Запуск: bun scripts/shots_v14.js
// ============================================================

const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const URL = 'http://localhost:3000'
const OUT = '/home/z/my-project/download'

async function main() {
  const browser = await chromium.launch({ headless: true })

  // ---------- 1. МОЛНИЯ (ищем дождливый матч) ----------
  let shot = false
  for (let attempt = 0; attempt < 6 && !shot; attempt++) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
    await page.addInitScript(() => { window.requestAnimationFrame = () => 0 })
    try {
      await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await page.waitForTimeout(2500)
      await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 15000 })
      let g = null
      for (let i = 0; i < 90; i++) {
        g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
        if (g) break
        await page.waitForTimeout(500)
      }
      if (!g) throw new Error('игра не создалась')
      const active = g.weather && g.weather.active
      if (!active) {
        console.log(`матч ${attempt + 1}: без дождя — новая попытка`)
        await page.close()
        continue
      }
      console.log('матч с дождём найден')
      await page.evaluate(() => {
        const g = window.__gameRef.current
        g.debugSkipRender = true
        g.clock.getDelta = () => 1 / 60
        g.phase = 'playing'
        g.player.setState('ground')
        g.player.hp = 100
        g.zone.radius = 5000
        g.zone.state = 'waiting'
        g.zone.timer = 999
        g.player.pos.set(0, 22.02, 0)
        g.player.grounded = true
        // камеру — на глаз игрока, болт спавним относительно неё
        g.camera.position.set(g.player.pos.x, g.player.pos.y + 1.62, g.player.pos.z)
        const w = g.weather
        w.boltT = 0.01
        w.update(0.05, g.camera.position)
      })
      const boltMid = await page.evaluate(() => {
        const g = window.__gameRef.current
        const pos = g.weather.boltCore.geometry.attributes.position
        const i = 7 * 2
        return {
          x: (pos.getX(i) + pos.getX(i + 1)) / 2,
          y: pos.getY(i),
          z: (pos.getZ(i) + pos.getZ(i + 1)) / 2,
        }
      })
      await page.evaluate(boltMid => {
        const g = window.__gameRef.current
        g.weather.update(0.016, g.camera.position)
        g.camera.lookAt(boltMid.x, boltMid.y, boltMid.z)
        g.ambientLight.intensity = g.ambientBase * 1.9
        g.renderer.render(g.scene, g.camera)
      }, boltMid)
      await page.screenshot({ path: `${OUT}/v14_lightning.png` })
      console.log('✓ v14_lightning.png — болт молнии с дождём')
      shot = true
    } catch (e) {
      console.log(`попытка ${attempt + 1} не удалась: ${String(e).slice(0, 100)}`)
    }
    await page.close().catch(() => { })
  }
  if (!shot) console.log('~ дождливый матч не выпал за 6 попыток — пропускаю молнию')

  // ---------- 2. ДЖИП НА МОСТУ (отдельный браузер — тяжёлые сцены) ----------
  {
    const browser2 = await chromium.launch({ headless: true })
    const page = await browser2.newPage({ viewport: { width: 1600, height: 900 } })
    await page.addInitScript(() => { window.requestAnimationFrame = () => 0 })
    await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(2500)
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 15000 })
    let g = null
    for (let i = 0; i < 90; i++) {
      g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
      if (g) break
      await page.waitForTimeout(500)
    }
    if (g) {
      await page.evaluate(() => {
        const g = window.__gameRef.current
        g.debugSkipRender = false
        g.clock.getDelta = () => 1 / 60
        g.phase = 'playing'
        g.player.setState('ground')
        g.player.hp = 100
        g.zone.radius = 5000
        g.zone.state = 'waiting'
        g.zone.timer = 999
        const v = g.vehicles.vehicles.find(v2 => v2.kind === 'jeep' && !v2.destroyed)
        v.pos.set(-315, 50, 290.8)
        v.yaw = 2.316
        v.speed = 0
        for (let i = 0; i < 200; i++) g.update()
        v.occupied = true
        g.player.driving = true
        g.player.keys['KeyW'] = true
        for (let i = 0; i < 150; i++) g.update()
        g.player.keys['KeyW'] = false
        for (let i = 0; i < 20; i++) g.update()
      })
      await page.screenshot({ path: `${OUT}/v14_jeep_bridge.png` })
      const r = await page.evaluate(() => {
        const g = window.__gameRef.current
        const v = g.vehicles.vehicles.find(v2 => v2.occupied)
        return { y: v.pos.y, speed: v.speed }
      })
      console.log(`✓ v14_jeep_bridge.png — джип на палубе: y=${r.y.toFixed(1)}, ${r.speed.toFixed(1)} м/с`)
    }
    await page.close().catch(() => { })
    await browser2.close()
  }

  await browser.close()
}

main().catch(e => { console.error(e); process.exit(1) })
