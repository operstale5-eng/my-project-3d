const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    const out = []
    for (const sh of g.world.gesAnim.sheets) {
      sh.updateMatrixWorld()
      const bb = sh.geometry.boundingBox
      // локальный бокс: y -5.4..5.4; мировая y = pos.y + y*cos(r) ..
      out.push({
        pos: sh.position.x.toFixed(1) + ',' + sh.position.y.toFixed(1) + ',' + sh.position.z.toFixed(1),
        rotX: sh.rotation.x.toFixed(2),
        localH: sh.geometry.parameters.height,
        worldBottomY: (sh.position.y - sh.geometry.parameters.height / 2 * Math.cos(sh.rotation.x)).toFixed(2),
        worldBottomZ: (sh.position.z - sh.geometry.parameters.height / 2 * Math.sin(sh.rotation.x)).toFixed(2),
        visible: sh.visible,
        opacity: sh.material.opacity,
        mapOffset: sh.material.map ? sh.material.map.offset.y.toFixed(2) : 'нет',
      })
    }
    const foamOut = []
    for (const f of g.world.gesAnim.foam) {
      f.updateMatrixWorld()
      foamOut.push({ y: f.position.y.toFixed(2), z: f.position.z.toFixed(1), r: f.geometry.parameters.radius })
    }
    // где реально вода (море) у оси водослива: луч вниз от y=5
    return { sheets: out, foam: foamOut }
  })
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
