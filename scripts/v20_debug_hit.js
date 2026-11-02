// v20 DEBUG: почему наезд на игрока не срабатывает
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
    g.debugSkipRender = true
    g.jumpFromPlane()
  })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }
  for (let i = 0; i < 60; i++) {
    const has = await page.evaluate(() =>
      window.__gameRef.current.bots.bots.some(b =>
        b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state)))
    if (has) break
    await sleep(2000)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    g.zone.center.set(800, 800); g.zone.radius = 300
    // ставим игрока на РЕАЛЬНЫЙ рельеф в точке (0,100)
    const th = g.vehicles.vehicles.length ? null : null
    pl.pos.set(0, 30, 100); pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100; pl.yaw = 0
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
    const bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
    veh.pos.set(0, veh.pos.y, 72); veh.yaw = 0
    veh.speed = 8; veh.hp = 100
    g.vehicles.enterBot(veh, bot)
    bot.drivingVehicle = veh
    veh.botTarget.set(0, 0, 300)
    window.__vehId = veh.id
  })
  for (let i = 0; i < 10; i++) {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
      const pl = g.player
      return {
        car: veh.pos.x.toFixed(1) + ',' + veh.pos.y.toFixed(1) + ',' + veh.pos.z.toFixed(1),
        speed: veh.speed.toFixed(1),
        drv: !!veh.botDriver,
        pl: pl.pos.x.toFixed(1) + ',' + pl.pos.y.toFixed(1) + ',' + pl.pos.z.toFixed(1),
        st: pl.state, hp: pl.hp.toFixed(0),
        d: Math.hypot(veh.pos.x - pl.pos.x, veh.pos.z - pl.pos.z).toFixed(1),
        dy: Math.abs(veh.pos.y - pl.pos.y).toFixed(1),
      }
    })
    console.log(`${i}: car(${r.car}) v=${r.speed} drv=${r.drv} | pl(${r.pl}) st=${r.st} hp=${r.hp} | d=${r.d} dy=${r.dy}`)
    await sleep(500)
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
