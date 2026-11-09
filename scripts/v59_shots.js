// v59_shots.js — скриншоты для VLM-проверки v59 «СТРЕЛА-2»:
//  1. ВЕЛОСИПЕД «СТРЕЛА» у стойки проката в парке «ЛУЧ»
//  2. сломанный велосипед — лежит на боку (крен 1.35)
//  3. СВАЛКА «ОТВАЛ»: ворота + знак «ПРИЁМ ЛОМА» + забор из плит
//  4. козловой кран с магнитом (портал над террасами лома)
//  5. джип на палубе моста (v54-регресс: вид от водителя)
//  6. бумажная карта — пиктограмма-кран «ОТВАЛ» на западе
//  7. веломастерская свалки + велосипед у входа
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/home/z/my-project/download/v59'
require('fs').mkdirSync(OUT, { recursive: true })

// yaw игрока для взгляда в направлении (fx, fz): forward = (−sin, −cos)
const yawTo = (fx, fz) => Math.atan2(-fx, -fz)

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  // чистая комната + мягкая посадка
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.zone.state = 'final'; g.zone.radius = 9999; g.zone.center.set(0, 0)
    g.zone.updateRed = () => {}
    for (const b of g.bots.bots) if (b.alive) { b.pos.set(500, 40, 500); b.state = 'roam'; b.target = null; b.stateTimer = 999 }
    g.debugSkipRender = false
  })
  await sleep(1200)

  const look = async (x, z, fx, fz, pitch = 0, eyeUp = 1.7) => {
    await page.evaluate(({ x, z, yaw, pitch, eyeUp }) => {
      const g = window.__gameRef.current
      const p = g.player
      p.state = 'ground'
      p.pos.set(x, window.__terr(x, z) + 0.1, z)
      p.yaw = yaw
      p.pitch = pitch
      p.hp = 100
    }, { x, z, yaw: yawTo(fx, fz), pitch, eyeUp })
    await sleep(900)
  }

  // ---- 1. велосипед в парке ----
  await look(135, 469, 0.6, 0.8, -0.06)
  await page.screenshot({ path: `${OUT}/v59_велосипед_парк.png` })
  console.log('shot 1 (велосипед в парке) done')

  // ---- 2. сломанный велосипед на боку (свалка) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const bike = g.vehicles.vehicles.find(v => v.kind === 'bike' && Math.hypot(v.pos.x + 607, v.pos.z - 80) < 8)
    if (bike) {
      bike.hp = 0
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 12; i++) g.update()
      g.clock.getDelta = orig
    }
  })
  await look(-612, 76, 0.55, 0.83, -0.05)
  await page.screenshot({ path: `${OUT}/v59_сломанный.png` })
  console.log('shot 2 (сломанный на боку) done')

  // ---- 3. ворота свалки: знак + забор, вид с востока ----
  await look(-560, 99, -1, -0.15, 0.02)
  await page.screenshot({ path: `${OUT}/v59_ворота.png` })
  console.log('shot 3 (ворота/знак) done')

  // ---- 4. козловой кран крупно ----
  await look(-605, 118, 0, -1, 0.12)
  await page.screenshot({ path: `${OUT}/v59_кран.png` })
  console.log('shot 4 (кран) done')

  // ---- 5. джип на палубе моста ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.botDriver)
    let deck = null
    for (let dx = -280; dx <= -220 && !deck; dx += 4) {
      for (let dz = 220; dz <= 260 && !deck; dz += 4) {
        const gh = window.__gh(dx, dz, 30)
        if (window.__waterAt(dx, dz) === 0 && gh > 2) deck = { x: dx, z: dz, y: gh }
      }
    }
    if (jeep && deck) {
      jeep.pos.set(deck.x, deck.y + 0.05, deck.z)
      jeep.yaw = Math.atan2(-40, 20)
      jeep.speed = 6
      jeep.occupied = false
      g.vehicles.enter(jeep, p)
      p.state = 'ground'
      p.keys['KeyW'] = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 30; i++) g.update()
      p.keys['KeyW'] = false
      g.clock.getDelta = orig
      p.pitch = 0.04
    }
  })
  await sleep(900)
  await page.screenshot({ path: `${OUT}/v59_джип_мост.png` })
  console.log('shot 5 (джип на мосту) done')
  // выйти из джипа
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && v.occupied)
    if (jeep) g.vehicles.exitPlayer(jeep, g.player)
  })

  // ---- 6. веломастерская свалки (западный двор) ----
  await look(-620, 74, 0.35, 0.94, 0.0)
  await page.screenshot({ path: `${OUT}/v59_веломастерская.png` })
  console.log('shot 6 (веломастерская) done')

  // ---- 7. бумажная карта: «ОТВАЛ» на западе ----
  await page.keyboard.press('KeyM')
  await sleep(1000)
  await page.screenshot({ path: `${OUT}/v59_карта.png` })
  await page.keyboard.press('KeyM')
  console.log('shot 7 (карта) done')

  await browser.close()
  console.log('ALL SHOTS DONE')
}

main().catch(e => { console.error('CRASH:', e); process.exit(2) })
