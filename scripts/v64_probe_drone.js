// v64_probe_drone.js — диагностика флaky L-проверки v63_live:
// воспроизводим последовательность D→J→L (запуск/разряд/перезапуск)
// и печатаем СООБЩЕНИЕ toggleDrone + все гейт-состояния игрока.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    p.pos.set(-327, window.__terr(-327, -203) + 2, -203)
    g.matchTime = 210
  })
  await sleep(2500)

  // === D: запуск ===
  const d = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.inv.drones = 1
    g.player.inv.droneCharge = 75
    const msg = g.toggleDrone()
    return { msg, active: g.drone.active }
  })
  console.log('D launch:', JSON.stringify(d))

  // короткий полёт 3 с (как в живом тесте до отзыва)
  await sleep(3000)

  // === I: отзыв ===
  const i = await page.evaluate(() => {
    const g = window.__gameRef.current
    const before = g.player.inv.droneCharge
    const msg = g.toggleDrone()
    return { msg, active: g.drone.active, before, charge: g.player.inv.droneCharge }
  })
  console.log('I recall:', JSON.stringify(i))

  // === J: разряд ===
  const j = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.player.inv.droneCharge = 1.5
    const msg = g.toggleDrone()
    await new Promise(r => setTimeout(r, 2600))
    return { msg, active: g.drone.active, drones: g.player.inv.drones, charge: g.player.inv.droneCharge }
  })
  console.log('J dead:', JSON.stringify(j))

  // === K-подобная пауза (слот + прицел) ===
  await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.player.inv.slots[2] = { weaponId: 'p92', mag: 15, att: [] }
    g.player.inv.ammo['9mm'] = 90
    g.player.switchSlot(2)
    await new Promise(r => setTimeout(r, 700))
    g.player.firing = true
    g.player.tryFire()
    g.player.firing = false
  })
  await sleep(1700)

  // === L: перезапуск + ВСЕ гейты ===
  const l = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const p = g.player
    p.inv.drones = 1
    p.inv.droneCharge = 75
    const gates = {
      phase: g.phase,
      state: p.state,
      driving: p.driving, manning: p.manning, freeLook: p.freeLook, riding: p.riding,
      drezina: g.drezina.riding, zipline: g.zipline.riding, trike: g.trike.riding,
      fishing: g.fishing.active,
      drones: p.inv.drones, charge: p.inv.droneCharge,
    }
    const msg = g.toggleDrone()
    await new Promise(r => setTimeout(r, 600))
    return { gates, msg, active: g.drone.active, vm: p.viewModel.visible }
  })
  console.log('L relaunch:', JSON.stringify(l, null, 1))
  console.log('pageerrors:', errors.length, errors.slice(0, 2))
  await browser.close()
}
main().catch(e => { console.log('ERR ' + e.message); process.exit(1) })
