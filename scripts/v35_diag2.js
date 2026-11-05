// Физ-диагностика: почему «БАРС» теряет скорость — пробуем на Р-20 (сухой асфальт)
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
  const r = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const gh = (x, z, y) => window.__ghProbe ? window.__ghProbe(x, z, y) : null
    // экспортируем groundHeight из мира через скрипт нельзя — используем позиции:
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && x.pos.z > 590)
    // ставим на асфальт Р-20 прямо перед воротами (дорога к тюрьме, y от рельефа)
    const y = v.pos.y
    v.pos.set(-60, y, 560); v.speed = 0
    v.mesh.position.copy(v.pos)
    v.collider.cx = -60; v.collider.cz = 560; v.collider.y0 = y; v.collider.y1 = y + 2.45
    const pl = g.player
    pl.pos.set(-60, y + 0.1, 562); pl.grounded = true; pl.yaw = Math.PI
    pl.state = 'ground'
    g.vehicles.enter(v, pl)
    pl.driving = true
    // 1) принудительная скорость 20 — как гаснет
    v.speed = 20
    const samples = []
    for (let i = 0; i < 6; i++) {
      await new Promise(r2 => setTimeout(r2, 500))
      samples.push(+v.speed.toFixed(1))
    }
    // 2) едем своим ходом
    v.speed = 0
    g.player.keys['KeyW'] = true
    await new Promise(r2 => setTimeout(r2, 3000))
    g.player.keys['KeyW'] = false
    return { samples, w3s: { speed: +v.speed.toFixed(1), z: +v.pos.z.toFixed(1) }, occ: v.occupied, drv: pl.driving }
  })
  console.log('Р-20:', JSON.stringify(r))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
