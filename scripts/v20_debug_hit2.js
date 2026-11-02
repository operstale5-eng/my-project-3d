// v20 DEBUG 2: почему условие наезда ложно — печатаем ВСЕ компоненты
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
    for (const b of g.bots.bots) { if (b.target === 'player') b.target = null }
    const z = g.zone
    z.center.set(820, 820); z.radius = 140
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
    veh.botTarget.set(655, 0, 100)
    window.__vehId = veh.id
    window.__hits = []
    const h = g.vehicles.hooks
    const orig = h.onPlayerRunOver
    h.onPlayerRunOver = (dmg, killer, dx, dz) => { window.__hits.push({ dmg: Math.round(dmg), killer }); return orig(dmg, killer, dx, dz) }
  })
  for (let i = 0; i < 16; i++) {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
      const pl = g.player
      const dx = pl.pos.x - veh.pos.x
      const dz = pl.pos.z - veh.pos.z
      return {
        v: Math.abs(veh.speed).toFixed(1),
        occ: veh.occupied, cd: veh.runHitCd.toFixed(2),
        pst: pl.state, drv: pl.driving, hp: pl.hp.toFixed(0),
        d2: (dx * dx + dz * dz).toFixed(1),
        dy: Math.abs(pl.pos.y - veh.pos.y).toFixed(1),
        carZ: veh.pos.z.toFixed(0), plZ: pl.pos.z.toFixed(0),
        hits: window.__hits.length,
        botDrv: !!veh.botDriver,
      }
    })
    console.log(`${i}: v=${r.v} occ=${r.occ} cd=${r.cd} pst=${r.pst} drv=${r.drv} hp=${r.hp} d²=${r.d2} dy=${r.dy} carZ=${r.carZ} plZ=${r.plZ} hits=${r.hits} botDrv=${r.botDrv}`)
    await sleep(500)
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
