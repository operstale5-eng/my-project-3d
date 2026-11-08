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
  const out = await page.evaluate(async () => {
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
    // камера на факел
    p.pos.set(60, 8.32, 344); p.yaw = 0; p.pitch = 0.75   // СЕВЕР: факел в z=334 < 344
    g.clock.getDelta = () => 0.1
    for (let i = 0; i < 3; i++) g.update()
    g.clock.getDelta = orig
    const flame = g.world.oilAnim.flame
    const info = {
      flamePos: { x: flame.position.x, y: flame.position.y, z: flame.position.z },
      flameVisible: flame.visible,
      flameChildren: flame.children.length,
      inScene: g.scene.children.includes(flame),
      scale: { x: flame.scale.x, y: flame.scale.y },
      lightOn: g.world.oilAnim.light.intensity > 0,
      lightDist: g.world.oilAnim.light.distance,
      // проекция в экран
      ndc: (() => {
        const v = flame.position.clone().project(g.camera)
        return { x: (v.x + 1) / 2 * 1280, y: (1 - v.y) / 2 * 720, z: v.z }
      })(),
      camPos: { x: g.camera.position.x, y: g.camera.position.y, z: g.camera.position.z },
    }
    return info
  })
  console.log(JSON.stringify(out, null, 1))
  // скрин для сверки
  await sleep(600)
  await page.screenshot({ path: '/tmp/v54_flare_px.png' })
  // читаем пиксель в проекции
  const px = await page.evaluate(async pt => {
    const g = window.__gameRef.current
    const cv = g.renderer.domElement
    const ctx = cv.getContext('webgl2') || cv.getContext('webgl')
    // прочитать через 2D-копию нельзя; рендерим кадр и читаем toDataURL
    const data = cv.toDataURL('image/png')
    return { len: data.length, hasData: data.startsWith('data:image/png') , pt }
  }, out.ndc)
  console.log('px probe:', JSON.stringify(px))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
