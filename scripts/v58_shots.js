// v58_shots.js — скриншоты для VLM-проверки v58 «ДЕСАНТ»:
//  1. купол-крыло в полёте (вид от первого лица, взгляд вверх)
//  2. фаза «наполнение» (купол раскрывается + стример)
//  3. вышка «ПРЫЖОК» с газона (марши/площадки/конус)
//  4. вид с боевой площадки (мишень на газоне, перила, конус)
//  5. бумажная карта (значок «ВЫШКА»)
//  6. HUD-панель парашютиста (высота/скорости/подсказка фларе)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/home/z/my-project/download/v58'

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
  // чистая комната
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

  // ---- 1. купол в полёте (взгляд вверх) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.setState('parachute')
    p.chutePhase = 'flying'
    p.flareT = -1
    p.chVy = -5; p.chVel.set(0, 0)
    p.pos.set(120, 200, 470)
    p.yaw = 0; p.pitch = 0.85   // взгляд вверх — купол в кадре
    p.hp = 100
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 20; i++) g.update()
    g.clock.getDelta = orig
  })
  await sleep(700)
  await page.screenshot({ path: `${OUT}/v58_купол_полёт.png` })
  console.log('shot 1 (купол) done')

  // ---- 2. «наполнение» — купол наполовину + стример ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(120, 260, 470)
    p.ffVel.set(0, -30, 0)
    p.setState('parachute')
    p.chutePhase = 'inflate'
    p.chuteT = 0.35
    p.flareT = -1
    p.yaw = 0; p.pitch = 0.9
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 3; i++) g.update()
    g.clock.getDelta = orig
  })
  await sleep(500)
  await page.screenshot({ path: `${OUT}/v58_наполнение.png` })
  console.log('shot 2 (наполнение) done')

  // ---- 3. вышка с газона (южная точка, взгляд на север) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.setState('ground')
    p.pos.set(139, window.__terr(139, 549) + 0.05, 549)
    p.grounded = true
    p.vel.set(0, 0, 0)
    p.yaw = 0.12; p.pitch = 0.24   // чуть на северо-восток и вверх
    p.hp = 100
  })
  await sleep(800)
  await page.screenshot({ path: `${OUT}/v58_вышка.png` })
  console.log('shot 3 (вышка) done')

  // ---- 4. с боевой площадки (взгляд на юг, к мишени) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(139, 33.55, 523.0)
    p.grounded = true
    p.vel.set(0, 0, 0)
    p.yaw = Math.PI; p.pitch = -0.5   // на юг и вниз
    p.hp = 100
  })
  await sleep(700)
  await page.screenshot({ path: `${OUT}/v58_с_боевой.png` })
  console.log('shot 4 (с боевой) done')

  // ---- 5. бумажная карта ----
  await page.keyboard.press('KeyM')
  await sleep(900)
  await page.screenshot({ path: `${OUT}/v58_карта.png` })
  await page.keyboard.press('KeyM')
  console.log('shot 5 (карта) done')

  // ---- 6. HUD парашютиста у земли (подсказка ФЛАРЕ) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(120, 12, 470)
    p.setState('parachute')
    p.chutePhase = 'flying'
    p.flareT = -1
    p.chVy = -5; p.chVel.set(0, 0)
    p.yaw = 0; p.pitch = -0.35   // чуть вниз: HUD сверху + земля в кадре
    p.hp = 100
  })
  await sleep(700)
  await page.screenshot({ path: `${OUT}/v58_hud_фларе.png` })
  console.log('shot 6 (hud) done')

  await browser.close()
  console.log('ALL SHOTS DONE')
}

main().catch(e => { console.error('CRASH:', String(e).slice(0, 300)); process.exit(2) })
