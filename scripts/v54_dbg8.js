const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && p.state !== 'ground'; i++) g.update()
    g.matchTime = 505
    g.clock.getDelta = () => 0.1
    for (let i = 0; i < 10; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    p.pos.set(103, 6.6, 362); p.vel.set(0, 0, 0)
    p.yaw = 1.02; p.pitch = 0.3
    g.clock.getDelta = () => 0.1
    for (let i = 0; i < 3; i++) g.update()
    g.clock.getDelta = orig
    // ручной рендер и подсчёт draw calls с/без пламени
    const flame = g.world.oilAnim.flame
    g.renderer.render(g.scene, g.camera)
    const callsWith = g.renderer.info.render.calls
    flame.visible = false
    g.renderer.render(g.scene, g.camera)
    const callsWithout = g.renderer.info.render.calls
    flame.visible = true
    // проекция
    const v = flame.position.clone().project(g.camera)
    // дистанция камеры до пламени
    const d = g.camera.position.distanceTo(flame.position)
    return {
      callsWith, callsWithout,
      screen: { x: (v.x + 1) / 2 * 1280, y: (1 - v.y) / 2 * 720, z: v.z },
      dist: d,
      camY: g.camera.position.y,
      fov: g.camera.fov,
      nightK: g._dayState.nightK,
    }
  })
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
