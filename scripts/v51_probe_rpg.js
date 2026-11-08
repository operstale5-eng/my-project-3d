// Быстрый дебаг-проба B6: пинаем цель на месте каждый кадр
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => window.__gameRef.current.jumpFromPlane())
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
  })
  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    pl.pos.set(648, g.trike.pos.y + 0.02, -120); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = 0; pl.pitch = 0
    pl.inv.slots[0].weaponId = 'rpg7'; pl.inv.slots[0].mag = 2; pl.inv.activeSlot = 0
    pl.inv.ammo['rocket'] = 4
    const b = g.bots.bots.find(b => b.alive)
    const dir = pl.lookDir()
    const eye = pl.eyePos()
    const bt = { x: eye.x + dir.x * 30, y: eye.y - 0.9, z: eye.z + dir.z * 30 }
    b.pos.set(bt.x, bt.y, bt.z)
    b.state = 'roam'
    const f0 = pl.stats.shotsFired, h0 = pl.stats.shotsHit
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    pl.tryFire()
    let rockets = -1, botPos = null, rocketPos = null
    for (let i = 0; i < 40; i++) {
      // пин цели: бот стоит на месте как манекен
      b.pos.set(bt.x, bt.y, bt.z)
      g.update()
      rockets = g.rockets.length
      if (g.rockets[0]) rocketPos = { x: g.rockets[0].mesh.position.x, y: g.rockets[0].mesh.position.y, z: g.rockets[0].mesh.position.z }
    }
    botPos = { x: b.pos.x, y: b.pos.y, z: b.pos.z, alive: b.alive }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { fired: pl.stats.shotsFired - f0, hit: pl.stats.shotsHit - h0, rockets, botPos, rocketPos, eye: { y: eye.y } }
  })
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
