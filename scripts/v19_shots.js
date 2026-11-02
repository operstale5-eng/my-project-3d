// Скриншоты v19 «ПЕРЕКАТ»: бот за рулём (джип в движении, пыль),
// вид от игрока на дороге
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
    g.jumpFromPlane()
  })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  // ждём первого бота на земле (высадка ~40-60 с)
  for (let i = 0; i < 60; i++) {
    const has = await page.evaluate(() =>
      window.__gameRef.current.bots.bots.some(b =>
        b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state)))
    if (has) break
    await sleep(2000)
  }

  // сцена: джип с ботом едет по прямой к игроку, стоящему у дороги
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    // игрок на открытом месте у ЦЕНТРАЛЬНОГО
    pl.pos.set(30, 22.5, 90); pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = Math.PI; pl.pitch = -0.06 // смотрим на север, на дорогу

    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
    const bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
    // джип в 120 м севернее, курс на юг — прямо на игрока
    veh.pos.set(30, veh.pos.y, -30)
    veh.yaw = Math.PI // нос на юг (+Z)
    veh.speed = 14
    veh.hp = Math.max(veh.hp, 80)
    g.vehicles.enterBot(veh, bot)
    bot.drivingVehicle = veh
    // цель — точка за спиной игрока: проедет мимо
    veh.botTarget.set(30, 0, 200)
    window.__vehId = veh.id
  })
  // ждём, пока машина приблизится (120 м при 14 м/с ≈ 7 с; снимаем на подлёте)
  await sleep(4500)
  await page.screenshot({ path: 'download/v19_bot_jeep_far.jpg', quality: 80, type: 'jpeg' })
  console.log('✓ v19_bot_jeep_far.jpg')
  await sleep(2200)
  await page.screenshot({ path: 'download/v19_bot_jeep_close.jpg', quality: 80, type: 'jpeg' })
  console.log('✓ v19_bot_jeep_close.jpg')
  // пыль в кадре
  await sleep(500)
  await page.screenshot({ path: 'download/v19_bot_jeep_dust.jpg', quality: 80, type: 'jpeg' })
  console.log('✓ v19_bot_jeep_dust.jpg')
  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
