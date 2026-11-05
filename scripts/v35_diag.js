// Диагностика: почему «БАРС» не едет — пробуем машины в разных местах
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
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0; g.player.zoneDamage = () => {}
    g.matchTime = 100
  })
  // перегоняем машину у базы на открытую площадку и едем
  const r = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && Math.abs(x.pos.x - 52) < 6 && Math.abs(x.pos.z + 128) < 6)
    // переносим на РАВНИНУ у дороги (60,-60) носом на север
    v.pos.set(60, 0, -60); v.vel?.set?.(0, 0, 0); v.speed = 0
    v.mesh.position.copy(v.pos)
    v.collider.cx = 60; v.collider.cz = -60
    const pl = g.player
    pl.pos.set(60, 0.1, -58); pl.grounded = true; pl.yaw = 0
    g.vehicles.enter(v, pl)
    const x0 = v.pos.x, z0 = v.pos.z
    g.player.keys['KeyW'] = true
    await new Promise(r2 => setTimeout(r2, 3000))
    g.player.keys['KeyW'] = false
    g.update()
    return { speed: +v.speed.toFixed(1), dist: +Math.hypot(v.pos.x - x0, v.pos.z - z0).toFixed(1), kind: v.kind, occ: v.occupied }
  })
  console.log('движение на РАВНИНЕ:', JSON.stringify(r))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
