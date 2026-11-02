// v20 DEBUG 3: лог руля/усиков — кто уводит машину с курса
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
    // шпион руля
    window.__steer = []
    const mgr = g.vehicles
    const orig = mgr.botDriveControls.bind(mgr)
    mgr.botDriveControls = (v, dt) => {
      const res = orig(v, dt)
      if (v.id === window.__vehId) {
        window.__steer.push({ st: +res.steer.toFixed(2), th: +res.throttle.toFixed(2), yaw: +v.yaw.toFixed(2), x: +v.pos.x.toFixed(1) })
      }
      return res
    }
  })
  for (let i = 0; i < 20; i++) {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
      const st = window.__steer
      return { carX: veh.pos.x.toFixed(1), carZ: veh.pos.z.toFixed(0), yaw: veh.yaw.toFixed(3),
               steer: st.length ? st[st.length - 1].st : '-', thr: st.length ? st[st.length - 1].th : '-',
               firstSteers: st.slice(0, 4).map(s => s.st).join(',') }
    })
    console.log(`${i}: x=${r.carX} z=${r.carZ} yaw=${r.yaw} steer=${r.steer} thr=${r.thr} | первые: ${r.firstSteers}`)
    await sleep(500)
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
