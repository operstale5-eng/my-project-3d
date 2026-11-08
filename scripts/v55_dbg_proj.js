const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.addStyleTag({ content: 'div.z-\\[38\\] { display:none !important }' })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  // камера как в gate_overview, снимок + проекция ключевых точек
  const proj = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.matchTime = 630 * 0.26
    g.weather.active = false; g.weather.foggy = false
    if (g.weather.mesh) g.weather.mesh.visible = false
    for (const b of g.bots.bots) { b.pos.set(500, 10, -450); b.target = null }
    for (let i = 0; i < 40; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    const p = g.player
    p.state = 'ground'
    p.pos.set(-127, window.__terr(-127, 240) + 0.02, 240)
    p.yaw = -0.35
    p.pitch = 0.30
    p.hp = 100
    // стоп-кадр воды (без анимации волн) и проекция точек
    g.debugSkipRender = true
    g.clock.getDelta = () => 0.0001
    g.update()
    g.debugSkipRender = false
    g.camera.updateMatrixWorld(true)
    g.camera.matrixWorldInverse.copy(g.camera.matrixWorld).invert()
    const cam = g.camera
    const project = (x, y, z) => {
      // ручная проекция: view-projection из матриц камеры
      const m = cam.matrixWorldInverse.elements // view
      const pm = cam.projectionMatrix.elements
      const vx = m[0]*x + m[4]*y + m[8]*z + m[12]
      const vy = m[1]*x + m[5]*y + m[9]*z + m[13]
      const vz = m[2]*x + m[6]*y + m[10]*z + m[14]
      const cx = pm[0]*vx + pm[4]*vy + pm[8]*vz + pm[12]
      const cy = pm[1]*vx + pm[5]*vy + pm[9]*vz + pm[13]
      const cw = pm[3]*vx + pm[7]*vy + pm[11]*vz + pm[15]
      return { sx: Math.round((cx/cw + 1) / 2 * 1280), sy: Math.round((1 - cy/cw) / 2 * 720), w: cw.toFixed(2) }
    }
    const pts = {}
    pts.sheetTop = project(-119, 8.6, 204.9)
    pts.s8 = project(-119, 8.0, 205.1)
    pts.s6 = project(-119, 6.0, 205.7)
    pts.s4 = project(-119, 4.0, 206.3)
    pts.s2 = project(-119, 2.0, 206.9)
    pts.s05 = project(-119, 0.5, 207.7)
    pts.sheetMid = project(-119, 3.4, 206.7)
    pts.sheetWaterline = project(-119, 0.0, 207.4)
    pts.sheetBottom = project(-119, -1.8, 207.9)
    pts.foamCenter = project(-119, 0.15, 211.6)
    pts.camPos = { x: p.pos.x, y: p.pos.y + 1.6, z: p.pos.z }
    return pts
  })
  console.log(JSON.stringify(proj, null, 2))
  await sleep(800)
  await page.screenshot({ path: '/home/z/my-project/download/v55/v55_gate_proj2.jpg', quality: 90, type: 'jpeg' })
  // читаем пиксели вдоль вертикали листа
  const px = await page.evaluate(async (pts) => {
    // grab с канваса игры
    const cv = document.querySelector('canvas')
    const c2 = cv.getContext('webgl2') || cv.getContext('webgl')
    // canvas может быть другого размера — берём буфер через 2D-копию нельзя;
    // вместо этого читаем скриншот на диске позже
    return null
  }, proj)
  fs.writeFileSync('/tmp/v55_proj.json', JSON.stringify(proj))
  await browser.close()
  console.log('saved')
}
main().catch(e => { console.error(e); process.exit(1) })
