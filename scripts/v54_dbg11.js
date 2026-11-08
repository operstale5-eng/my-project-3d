const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
  })
  // кадр А: взгляд на факел
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.matchTime = 505
    p.pos.set(103, 7.0, 362); p.vel.set(0, 0, 0); p.state = 'ground'
    p.yaw = 1.02; p.pitch = 0.3
    g.clock.getDelta = () => 0.05
    g.update()
  })
  await page.screenshot({ path: '/tmp/v54_a.png' })
  // кадр B: разворот на 180°
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.yaw = 1.02 + Math.PI
    g.clock.getDelta = () => 0.05
    g.update()
  })
  await page.screenshot({ path: '/tmp/v54_b.png' })
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
