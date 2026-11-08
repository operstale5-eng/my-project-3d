const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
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
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.matchTime = 505
    p.pos.set(103, 0.2, 362); p.vel.set(0, 0, 0)
    p.yaw = 1.02; p.pitch = 0.3
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.1
    for (let i = 0; i < 10; i++) g.update()
    g.clock.getDelta = orig
  })
  await sleep(1100)
  await page.screenshot({ path: '/tmp/v54_night2.png' })
  const probe = await page.evaluate(() => {
    const g = window.__gameRef.current
    const flame = g.world.oilAnim.flame
    const v = flame.position.clone().project(g.camera)
    return {
      screen: { x: (v.x + 1) / 2 * 1280, y: (1 - v.y) / 2 * 720, z: v.z },
      camPos: { x: g.camera.position.x, y: g.camera.position.y, z: g.camera.position.z },
      camRot: { x: g.camera.rotation.x, y: g.camera.rotation.y },
      playerState: g.player.state,
      flameScale: flame.scale.x,
    }
  })
  console.log(JSON.stringify(probe, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
