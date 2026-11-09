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
  await sleep(1000)
  // ракурс с ЗАПАДА: видны боевая площадка, марш 2 (на север. стороне), ноги
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.setState('ground')
    p.pos.set(112, window.__terr(112, 522) + 0.05, 522)
    p.grounded = true; p.vel.set(0, 0, 0)
    p.yaw = -Math.PI / 2 + 0.25; p.pitch = 0.32   // на восток-юговосток, вверх
    p.hp = 100
  })
  await sleep(800)
  await page.screenshot({ path: `${OUT}/v58_вышка_запад.png` })
  // конус ветра на боевой — взгляд на северо-западный угол площадки
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(140.5, 33.55, 523.8)
    p.grounded = true; p.vel.set(0, 0, 0)
    p.yaw = Math.PI * 0.75; p.pitch = 0.5   // на северо-запад и вверх
    p.hp = 100
  })
  await sleep(700)
  await page.screenshot({ path: `${OUT}/v58_конус.png` })
  // мишень и маты на газоне — взгляд с юга
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(139, window.__terr(139, 540) + 0.05, 540)
    p.grounded = true; p.vel.set(0, 0, 0)
    p.yaw = 0; p.pitch = 0.1
    p.hp = 100
  })
  await sleep(700)
  await page.screenshot({ path: `${OUT}/v58_мишень.png` })
  await browser.close()
  console.log('DONE')
}
main().catch(e => { console.error('CRASH:', String(e).slice(0, 300)); process.exit(2) })
