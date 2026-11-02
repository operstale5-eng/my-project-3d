// Досъём v18: компас-метка (взгляд в центр круга) + транспортник
// в прицеле камеры
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
  })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  // игрок на ВПП, красная зона на северо-запад от него; смотрим ТОЧНО
  // в её центр — красный ромб встанет в центр компаса
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(700, 12.1, 10); pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    const z = g.zone
    z.redActive = true
    z.redStage = 'warn'
    z.redTimer = 8
    z.redCenter.set(600, -90)
    z.redRadius = 55
    z.redMesh.visible = true
    z.redMesh.position.set(600, 100, -90)
    z.redMesh.scale.set(55, 1, 55)
    // взгляд в центр круга: dir = (−sin,−cos) → yaw = atan2(−dx, −dz)
    const dx = 600 - pl.pos.x, dz = -90 - pl.pos.z
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = 0.02
  })
  await sleep(1200)
  await page.screenshot({ path: 'download/v18_compass_red.jpg', quality: 80, type: 'jpeg' })
  console.log('✓ v18_compass_red.jpg (компас с красным ромбом + купол по курсу)')

  // транспортник: форсим аирдроп, целимся в него камерой
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const z = g.zone
    z.redActive = false; z.redStage = 'idle'; z.redMesh.visible = false
    g.zone.phaseIndex = Math.max(g.zone.phaseIndex, 2)
  })
  // ждём появления транспортника и наводим камеру на него каждый кадр
  for (let i = 0; i < 60; i++) {
    const aimed = await page.evaluate(() => {
      const g = window.__gameRef.current
      if (!g.cargoPlane) return false
      const pl = g.player
      const cp = g.cargoPlane.mesh.position
      const dx = cp.x - pl.eyePos().x, dy = cp.y - pl.eyePos().y, dz = cp.z - pl.eyePos().z
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = Math.atan2(dy, Math.hypot(dx, dz))
      return true
    })
    if (aimed) break
    await sleep(500)
  }
  await sleep(1500)
  await page.screenshot({ path: 'download/v18_plane_aimed.jpg', quality: 80, type: 'jpeg' })
  console.log('✓ v18_plane_aimed.jpg (транспортник в прицеле)')

  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
