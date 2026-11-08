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
    const flame = g.world.oilAnim.flame
    const v = flame.position.clone().project(g.camera)
    const sx = Math.round((v.x + 1) / 2 * 1280), sy = Math.round((1 - v.y) / 2 * 720)
    g.renderer.render(g.scene, g.camera)
    // readPixels: буфер может быть меньше CSS (renderScale)
    const cv = g.renderer.domElement
    const gl = cv.getContext('webgl2') || cv.getContext('webgl')
    const buf = new Uint8Array(4)
    const scale = cv.width / 1280
    const bx = Math.round(sx * scale), by = Math.round((720 - sy) * scale)
    gl.readPixels(bx, by, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf)
    // и область 8×8 вокруг
    const region = []
    for (let dy = -4; dy <= 4; dy += 2) for (let dx = -4; dx <= 4; dx += 2) {
      const b2 = new Uint8Array(4)
      gl.readPixels(bx + dx, by + dy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b2)
      region.push([dx, dy, b2[0], b2[1], b2[2]])
    }
    return { sx, sy, buf: [buf[0], buf[1], buf[2]], region, canvasSize: [cv.width, cv.height], scale }
  })
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
