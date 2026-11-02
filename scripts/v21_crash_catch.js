// Ловец столкновения: патчим audio.crash, ловим место и обстреливаем лучами
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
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

  const result = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.vehicles.exitBot = () => {}
    const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
    const len = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
    const yaw = Math.atan2(ux, uz)

    // ЛОВЕЦ: при краше снимаем «снимок»best усилий
    let caught = null
    const origCrash = g.vehicles.audio.crash.bind(g.vehicles.audio)
    g.vehicles.audio.crash = function (intensity) {
      if (!caught && intensity > 4) {
        const vehs = g.vehicles.vehicles.filter(v => Math.abs(v.speed) > 1 || v.botDriver)
        const snap = { intensity, t: g.matchTime, vehs: [] }
        for (const v of vehs.slice(0, 4)) {
          snap.vehs.push({ kind: v.kind, x: +v.pos.x.toFixed(2), y: +v.pos.y.toFixed(2), z: +v.pos.z.toFixed(2), d: +((v.pos.x + 520) * ux + (v.pos.z - 480) * uz).toFixed(1), p: +((v.pos.x + 520) * -uz + (v.pos.z - 480) * ux).toFixed(1), speed: +v.speed.toFixed(1), hp: v.hp })
        }
        caught = snap
      }
      try { origCrash(intensity) } catch (e) { /* headless без звука */ }
    }

    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
    const bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
    if (!veh || !bot) return { err: 'нет транспорта/бота' }
    veh.pos.set(A.x + ux * 62, 8.5, A.z + uz * 62)
    veh.yaw = yaw
    veh.speed = 12; veh.hp = 100
    g.vehicles.enterBot(veh, bot)
    bot.drivingVehicle = veh
    veh.botTarget.set(A.x + ux * 520, 0, A.z + uz * 520)

    for (let i = 0; i < 200; i++) {
      await new Promise(r => setTimeout(r, 150))
      if (caught) break
      const d = (veh.pos.x + 520) * ux + (veh.pos.z - 480) * uz
      if (d > 500) break
    }
    // после краша: обстрел лучами вокруг точки
    const rays = {}
    if (caught) {
      const v = caught.vehs[0]
      if (v) {
        const yawV = yaw
        for (const [nm, oy] of [['h830', 8.3], ['h845', 8.45], ['h86', 8.6], ['h90', 9.0]]) {
          rays[nm + '_fwd'] = g.probeRay(v.x, oy, v.z, Math.sin(yawV), 0, Math.cos(yawV), 14)
          rays[nm + '_fwd2'] = g.probeRay(v.x + Math.sin(yawV) * 1.5, oy, v.z + Math.cos(yawV) * 1.5, Math.sin(yawV), 0, Math.cos(yawV), 12)
        }
        // вниз на носу
        rays.downNose = g.probeRay(v.x + Math.sin(yawV) * 1.5, 12, v.z + Math.cos(yawV) * 1.5, 0, -1, 0, 20)
        rays.downCenter = g.probeRay(v.x, 12, v.z, 0, -1, 0, 20)
      }
    }
    g.debugSkipRender = false
    return { caught, rays }
  })
  console.log(JSON.stringify(result, null, 1))
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
