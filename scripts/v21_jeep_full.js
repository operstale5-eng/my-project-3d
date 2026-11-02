// Джип через мост БЕЗ выхода бота (отключаем exitBot) — чистый тест физики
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

  const drive = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    // ТЕСТ: бот не выходит из машины (зона не прерывает заезд)
    g.vehicles.exitBot = () => {}
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
    const bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
    if (!veh || !bot) return { err: 'нет транспорта/бота' }
    const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
    const len = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
    veh.pos.set(A.x + ux * 62, 8.5, A.z + uz * 62)
    veh.yaw = Math.atan2(ux, uz)
    veh.speed = 12; veh.hp = 100
    g.vehicles.enterBot(veh, bot)
    bot.drivingVehicle = veh
    veh.botTarget.set(A.x + ux * 520, 0, A.z + uz * 520)
    const prof = []
    for (let i = 0; i < 240; i++) {
      await new Promise(r => setTimeout(r, 200))
      const d = (veh.pos.x + 520) * ux + (veh.pos.z - 480) * uz
      prof.push([+d.toFixed(1), +veh.pos.y.toFixed(3), +veh.speed.toFixed(1)])
      if (d > 505) break
    }
    g.debugSkipRender = false
    return { prof }
  })
  if (drive.err) { console.log(drive.err); await browser.close(); return }
  console.log('=== ДЖИП ЧЕРЕЗ ВЕСЬ МОСТ (бот не выходит) ===')
  let pj = 0, maxPj = 0
  for (let i = 1; i < drive.prof.length; i++) {
    const dy = Math.abs(drive.prof[i][1] - drive.prof[i - 1][1])
    const dd = Math.abs(drive.prof[i][0] - drive.prof[i - 1][0])
    if (dy > 0.4 && dd < 3) { pj++; maxPj = Math.max(maxPj, dy) }
  }
  for (let i = 0; i < drive.prof.length; i += 5) console.log(`d=${drive.prof[i][0]} y=${drive.prof[i][1]} v=${drive.prof[i][2]}`)
  const last = drive.prof[drive.prof.length - 1]
  console.log(`скачков Y>0.4: ${pj} (макс ${maxPj.toFixed(2)}); конец d=${last[0]} v=${last[2]} — ${last[0] > 490 ? 'ПРОЕХАЛ ВЕСЬ МОСТ ✓' : 'НЕ ДОЕХАЛ ✗'}`)
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
