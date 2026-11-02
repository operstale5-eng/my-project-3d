// v20 DEBUG 4: полная картина — все удары, все машины рядом, позиции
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
    pl.zoneDamage = () => {}
    pl.takeDamage = () => 0
    g.bots.detectMul = 0
    const z = g.zone
    z.center.set(655, 1000); z.radius = 140
    z.prevCenter.copy(z.center)
    z.phaseIndex = Math.max(z.phaseIndex, 1)
    z.state = 'waiting'; z.timer = 9999
    z.bombing = false
    pl.pos.set(655, 24, -100); pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100; pl.yaw = Math.PI
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
    const bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
    veh.pos.set(655, veh.pos.y, -160); veh.yaw = 0
    veh.speed = 8; veh.hp = 100
    g.vehicles.enterBot(veh, bot)
    bot.drivingVehicle = veh
    veh.botTarget.set(655, 0, 800)
    window.__vehId = veh.id
    window.__hits = []
    const h = g.vehicles.hooks
    const orig = h.onPlayerRunOver
    h.onPlayerRunOver = (dmg, killer, dx, dz) => { window.__hits.push({ dmg: Math.round(dmg), killer }); return orig(dmg, killer, dx, dz) }
    window.__shake0 = g.shakeCount
    window.__drv1 = bot.name
  })
  for (let i = 0; i < 22; i++) {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
      const pl = g.player
      // все машины в 8 м от игрока
      const near = g.vehicles.vehicles.filter(v => !v.destroyed &&
        Math.hypot(v.pos.x - pl.pos.x, v.pos.z - pl.pos.z) < 8)
        .map(v => `${v.kind}#${v.id}@${v.pos.x.toFixed(0)},${v.pos.z.toFixed(0)} v=${v.speed.toFixed(0)} drv=${v.botDriver ? v.botDriver.name : '-'}`)
      return {
        plz: pl.pos.z.toFixed(1), ply: pl.pos.y.toFixed(1), hp: pl.hp.toFixed(0),
        carZ: veh.pos.z.toFixed(0), carX: veh.pos.x.toFixed(1), carV: veh.speed.toFixed(1),
        shake: g.shakeCount - window.__shake0,
        hits: window.__hits.length,
        near: near.join(' ; '),
      }
    })
    console.log(`${i}: pl(z=${r.plz},y=${r.ply},hp=${r.hp}) car(${r.carX},${r.carZ},v=${r.carV}) shake=+${r.shake} hits=${r.hits} near=[${r.near}]`)
    await sleep(400)
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
