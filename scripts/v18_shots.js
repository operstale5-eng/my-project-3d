// Скриншоты v18 «БАРРАЖ»: красная зона (warn/barrage), взрывы,
// транспортник аирдропа, компас с красной меткой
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

  // игрок на ВПП аэродрома «Берёза» — красиво и пусто
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(655, 12.1, -60); pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = 0.4; pl.pitch = 0.12
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    // красная зона прямо на игрока — видно купол и виньетку
    const z = g.zone
    z.redActive = true
    z.redStage = 'barrage'
    z.redTimer = 20
    z.redCenter.set(640, -40)
    z.redRadius = 55
    z.redMesh.visible = true
    z.redMesh.position.set(640, 100, -40)
    z.redMesh.scale.set(55, 1, 55)
  })
  await sleep(3200)
  await page.screenshot({ path: 'download/v18_redzone_boom.jpg', quality: 80, type: 'jpeg' })
  console.log('✓ v18_redzone_boom.jpg')

  // крупный план: взрыв рядом (ждём снаряд)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.redBombTimer = 0.1
  })
  await sleep(1400)
  await page.screenshot({ path: 'download/v18_explosion.jpg', quality: 80, type: 'jpeg' })
  console.log('✓ v18_explosion.jpg')

  // карта: красный круг на большой карте (M)
  await page.keyboard.press('KeyM')
  await sleep(800)
  await page.screenshot({ path: 'download/v18_map_red.jpg', quality: 80, type: 'jpeg' })
  await page.keyboard.press('KeyM')
  await sleep(300)
  console.log('✓ v18_map_red.jpg')

  // чистим зону, включаем аирдроп с транспортником
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const z = g.zone
    z.redActive = false; z.redStage = 'idle'; z.redMesh.visible = false
    g.zone.phaseIndex = Math.max(g.zone.phaseIndex, 2)
    const pl = g.player
    pl.pos.set(655, 12.1, -60); pl.setState('ground'); pl.grounded = true
    pl.yaw = -1.2; pl.pitch = 0.35 // смотрим на небо юго-запад
  })
  await sleep(5000)
  await page.screenshot({ path: 'download/v18_cargo_plane.jpg', quality: 80, type: 'jpeg' })
  console.log('✓ v18_cargo_plane.jpg')

  // ящик на парашюте (после сброса)
  await sleep(9000)
  await page.screenshot({ path: 'download/v18_airdrop_chute.jpg', quality: 80, type: 'jpeg' })
  console.log('✓ v18_airdrop_chute.jpg')

  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
