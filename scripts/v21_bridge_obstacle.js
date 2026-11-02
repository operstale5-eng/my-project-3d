// Что на мосту у d=144? Скриншот с носа джипа + список коллайдеров рядом
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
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
  const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
  const len = Math.hypot(B.x - A.x, B.z - A.z)
  const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
  const yawFwd = Math.atan2(-ux, -uz)

  // стоим на палубе у d=140, смотрим вперёд (к Центральному)
  await page.evaluate(p => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    pl.pos.set(p.x, p.y, p.z)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = p.yaw; pl.pitch = -0.04
  }, { x: A.x + ux * 140, y: 8.9, z: A.z + uz * 140, yaw: yawFwd })
  await sleep(1000)
  await page.screenshot({ path: '/home/z/my-project/download/v21_bridge_d140.jpg', type: 'jpeg', quality: 82 })
  console.log('снимок: v21_bridge_d140.jpg (вид с d=140 вперёд)')

  // что за коллайдеры в полосе дороги d=138..160?
  const cols = await page.evaluate(() => {
    const g = window.__gameRef.current
    const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
    const len = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
    // через физику: коллайдеры рядом с точкой — collidersNear недоступен,
    // но рейкасты доступны через g? — используем player-обход:
    // просто проверим, что видит сам ИИ: усики из vehicles
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed)
    const out = { vehAt: null, rayT: [] }
    if (veh) {
      veh.pos.set(A.x + ux * 140, 8.25, A.z + uz * 140)
      veh.yaw = Math.atan2(ux, uz)
      out.vehAt = [veh.pos.x, veh.pos.y, veh.pos.z]
    }
    return out
  })
  console.log('vehicle set at', cols.vehAt)

  // усик вручную: физический рейкаст недоступен снаружи — поставим бота и понаблюдаем
  const stuck = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    // ждать бота
    let bot = null
    for (let i = 0; i < 100 && !bot; i++) {
      bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
      if (!bot) await new Promise(r => setTimeout(r, 1000))
    }
    if (!bot) return { err: 'нет бота' }
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
    if (!veh) return { err: 'нет джипа' }
    const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
    const len = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
    veh.pos.set(A.x + ux * 130, 8.25, A.z + uz * 130)
    veh.yaw = Math.atan2(ux, uz)
    veh.speed = 10; veh.hp = 100
    g.vehicles.enterBot(veh, bot)
    bot.drivingVehicle = veh
    veh.botTarget.set(A.x + ux * 500, 0, A.z + uz * 500)
    const log = []
    for (let i = 0; i < 90; i++) {
      await new Promise(r => setTimeout(r, 300))
      const d = (veh.pos.x + 520) * ux + (veh.pos.z - 480) * uz
      log.push([+d.toFixed(1), +veh.pos.y.toFixed(2), +veh.speed.toFixed(1), veh.pos.x.toFixed(1), veh.pos.z.toFixed(1), +veh.yaw.toFixed(2)])
    }
    g.debugSkipRender = false
    return { log }
  })
  if (stuck.err) console.log(stuck.err)
  else {
    console.log('=== заезд с d=130: путь джипа ===')
    for (const l of stuck.log.filter((_, i) => i % 2 === 0)) console.log(`d=${l[0]} y=${l[1]} v=${l[2]} x=${l[3]} z=${l[4]} yaw=${l[5]}`)
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
