// v19 SMOKE: игрок за рулём не сломан после правок ИИ-водителей
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const pageErrors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)))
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

  // игрок садится в свободный джип и едет вперёд 4 с
  const r1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
    if (!veh) return { ok: false }
    pl.pos.set(veh.pos.x + 2, veh.pos.y, veh.pos.z)
    pl.setState('ground'); pl.grounded = true
    const ok = g.vehicles.enter(veh, pl)
    window.__vehId = veh.id
    return { ok, x: veh.pos.x.toFixed(0), z: veh.pos.z.toFixed(0) }
  })
  check('игрок: сел в джип', r1.ok, JSON.stringify(r1))
  if (r1.ok) {
    await page.keyboard.down('KeyW')
    await sleep(4000)
    const r2 = await page.evaluate(() => {
      const g = window.__gameRef.current
      const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
      return { speed: veh.speed, driving: g.player.driving, x: veh.pos.x, z: veh.pos.z }
    })
    await page.keyboard.up('KeyW')
    check('игрок: едет (≥ 4 м/с)', r2.speed >= 4, `speed=${r2.speed.toFixed(1)}`)
    check('игрок: за рулём', r2.driving === true)
    // выход
    const r3 = await page.evaluate(() => {
      const g = window.__gameRef.current
      const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
      g.vehicles.exitPlayer(veh, g.player)
      return { driving: g.player.driving, occupied: veh.occupied }
    })
    check('игрок: вышел из машины', r3.driving === false && r3.occupied === false)
    // в брошенную машину может сесть бот-водитель (ждём высадку)
    for (let i = 0; i < 45; i++) {
      const has = await page.evaluate(() =>
        window.__gameRef.current.bots.bots.some(b =>
          b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state)))
      if (has) break
      await sleep(2000)
    }
    const r4 = await page.evaluate(() => {
      const g = window.__gameRef.current
      const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
      const bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
      if (!bot) return { ok: false, why: 'нет бота на земле' }
      const ok = g.vehicles.enterBot(veh, bot)
      if (ok) bot.drivingVehicle = veh
      return { ok }
    })
    check('игрок: брошенная машина доступна боту', r4.ok, JSON.stringify(r4))
  }
  check('страница: ошибок нет', pageErrors.length === 0, pageErrors.length ? pageErrors[0] : 'чисто')
  const fails = results.filter(x => !x.ok)
  console.log(`\n=== ИТОГ: ${results.length - fails.length}/${results.length} ===`)
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
