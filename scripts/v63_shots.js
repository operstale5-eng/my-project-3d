// v63_shots.js: скриншоты v63 «ФИЛИН» — лагерь «ВЁСНА», FPV дрона,
// миникарта с лагерем, цифры урона. Паттерн v62_shots: логика на
// полной скорости, рендер включаем на миг снимка.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => { const g = window.__gameRef.current; g.jumpFromPlane(); g.player.pitch = -0.9 })
  await sleep(3500)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(-330, 22.2, -110)   // северный край лагеря
    p.hp = 100
    g.debugSkipRender = true
    g.matchTime = 210 // день (цикл 630 c, p≈0.33)
  })
  await sleep(900)
  await page.evaluate(() => {
    const c = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => c, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })

  // 1. ЛАГЕРЬ с севера: корпуса слева, столовая справа, линейка с флагом
  // (игрок к северу от лагеря: смотрит на −Z = yaw 0)
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(-330, 22.2, -108)
      p.yaw = 0; p.pitch = -0.05 // на юг — в глубину лагеря
      g.debugSkipRender = false
    })
    await sleep(2600)
    await page.screenshot({ path: 'download/v63/v63_camp_north.jpg', quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot 1: camp from north')
  }

  // 2. СТОЛОВАЯ крупно: веранда, столы, труба, вывеска (дрон внутри)
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(-300, 22.2, -200)
      const dx = -326 - p.pos.x, dz = -202 - p.pos.z
      p.yaw = Math.atan2(-dx, -dz); p.pitch = -0.02
      g.debugSkipRender = false
    })
    await sleep(2600)
    await page.screenshot({ path: 'download/v63/v63_canteen.jpg', quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot 2: canteen')
  }

  // 3. FPV ДРОНА: запускаем, поднимаем — лагерь с высоты птичьего
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.inv.drones = 1
      g.player.inv.droneCharge = 75
      g.toggleDrone()
      // поднять борт и навести на лагерь
      g.drone.pos.set(-330, 34, -180)
      g.drone.pitch = -0.55
      g.debugSkipRender = false
    })
    await sleep(2800)
    await page.screenshot({ path: 'download/v63/v63_drone_fpv.jpg', quality: 82, type: 'jpeg' })
    console.log('shot 3: drone FPV (HUD панель + уголки)')
  }

  // 4. FPV: дрон пониже у столовой (корпуса/флаг в кадре)
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      // навести борт на линейку с флагом P(22,6) → (−308,−174)
      g.drone.pos.set(-316, 27, -196)
      const fdx = -308 - g.drone.pos.x, fdz = -174 - g.drone.pos.z
      g.drone.yaw = Math.atan2(-fdx, -fdz)
      g.drone.pitch = -0.22
    })
    await sleep(2600)
    await page.screenshot({ path: 'download/v63/v63_drone_low.jpg', quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot 4: drone low over camp')
  }

  // 5. МИНИКАРТА (клавиша М): лагерь «ВЁСНА» + пиктограмма-костёр
  {
    await page.evaluate(() => { window.__gameRef.current.toggleDrone() })
    await page.keyboard.press('KeyM')
    await sleep(500)
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
    await sleep(2400)
    await page.screenshot({ path: 'download/v63/v63_map.jpg', quality: 82, type: 'jpeg' })
    await page.keyboard.press('KeyM')
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot 5: big map')
  }

  // 6. ЦИФРЫ УРОНА: пистолет, бот перед прицелом, выстрел
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      g.player.inv.slots[2] = { weaponId: 'p92', mag: 15, att: [] }
      g.player.inv.ammo['9mm'] = 90
      g.player.switchSlot(2)
    })
    await sleep(800)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.pos.set(-330, 22.2, -150)
      const b = g.bots.bots.find(x => x.alive)
      b.pos.set(-330, 22.2, -140)
      b.hp = 100; b.state = 'roam'; b.target = null
      p.pitch = 0.02
      p.yaw = Math.atan2(-(b.pos.x - p.pos.x), -(b.pos.z - p.pos.z))
      g.debugSkipRender = false
    })
    await sleep(2400)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.firing = true
      g.player.tryFire()
      g.player.firing = false
    })
    await sleep(350) // цифра всплывает
    await page.screenshot({ path: 'download/v63/v63_dmgnum.jpg', quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot 6: damage number')
  }

  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
