// ============================================================
// Проверка направления взгляда: lookDir() vs камера (v12)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0 })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const ok = await page.evaluate(() => !!(window.__gameRef && window.__gameRef.current))
    if (ok) break
    await page.waitForTimeout(500)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.clock.getDelta = () => 1 / 60
    g.phase = 'playing'
    g.player.setState('ground')
    const out = []
    for (const pitch of [0.5, -0.5, 0]) {
      g.player.yaw = 0
      g.player.pitch = pitch
      g.update()
      g.camera.updateMatrixWorld(true)
      const look = g.player.lookDir()
      // мировой «вперёд» камеры = -(столбец Z матрицы matrixWorld)
      const e = g.camera.matrixWorld.elements
      const camF = { x: -e[8], y: -e[9], z: -e[10] }
      out.push({
        pitch,
        lookDirY: +look.y.toFixed(3),
        camForwardY: +camF.y.toFixed(3),
        lookDir: { x: +look.x.toFixed(3), y: +look.y.toFixed(3), z: +look.z.toFixed(3) },
        camForward: { x: +camF.x.toFixed(3), y: +camF.y.toFixed(3), z: +camF.z.toFixed(3) },
      })
    }
    return out
  })
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
