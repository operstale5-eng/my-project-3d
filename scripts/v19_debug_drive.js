// v19 DEBUG: траектория бота-водителя (куда реально едет машина)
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
  // ждём бота на земле
  for (let i = 0; i < 60; i++) {
    const has = await page.evaluate(() =>
      window.__gameRef.current.bots.bots.some(b =>
        b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state)))
    if (has) break
    await sleep(2000)
  }

  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    pl.pos.set(-700, 20, -700); pl.setState('ground'); pl.grounded = true
    const z = g.zone
    z.center.set(-650, -650)
    z.radius = 260
    z.prevCenter.copy(z.center)
    z.phaseIndex = Math.max(z.phaseIndex, 1)
    z.state = 'waiting'
    z.timer = 999
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
    const bot = g.bots.bots.find(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state))
    bot.pos.set(veh.pos.x + 8, veh.pos.y, veh.pos.z)
    bot.mesh.position.copy(bot.pos)
    bot.state = 'roam'
    bot.stateTimer = 1
    bot.target = null
    window.__botName = bot.name
    window.__vehId = veh.id
  })
  // ждём посадки
  for (let i = 0; i < 20; i++) {
    const r = await page.evaluate(() => {
      const bot = window.__gameRef.current.bots.bots.find(b => b.name === window.__botName)
      return !!bot.drivingVehicle
    })
    if (r) break
    await sleep(500)
  }
  console.log('посажен, следим 14 с:')
  for (let i = 0; i < 14; i++) {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
      const z = g.zone
      const d = Math.hypot(veh.pos.x - z.center.x, veh.pos.z - z.center.y)
      const fwd = [Math.sin(veh.yaw), Math.cos(veh.yaw)]
      const toT = [veh.botTarget.x - veh.pos.x, veh.botTarget.z - veh.pos.z]
      const err = Math.atan2(toT[0], toT[1]) - veh.yaw
      const errW = ((err + Math.PI * 3) % (Math.PI * 2)) - Math.PI
      return {
        x: veh.pos.x.toFixed(0), z: veh.pos.z.toFixed(0),
        speed: veh.speed.toFixed(1), yaw: veh.yaw.toFixed(2),
        err: errW.toFixed(2), dist: d.toFixed(0),
        stuck: veh.stuckT.toFixed(1), unstuck: veh.unstuckT.toFixed(1),
        hp: veh.hp.toFixed(0), tgt: veh.botTarget.x.toFixed(0) + ',' + veh.botTarget.z.toFixed(0),
      }
    })
    console.log(`${i}\t x=${r.x} z=${r.z} v=${r.speed} yaw=${r.yaw} err=${r.err} d=${r.dist} stuck=${r.stuck}/${r.unstuck} hp=${r.hp} tgt=${r.tgt}`)
    await sleep(1000)
  }
  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
