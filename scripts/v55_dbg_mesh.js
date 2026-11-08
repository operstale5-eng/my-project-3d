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
    const mesh = g.world.terrainMesh
    const pos = mesh.geometry.attributes.position
    // вершины в прямоугольнике ковша (x -142..-106, z 205..214)
    let n = 0, minY = 99, maxY = -99, below = 0
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
      if (x > -142 && x < -106 && z > 205 && z < 214) {
        n++
        minY = Math.min(minY, y); maxY = Math.max(maxY, y)
        if (y < -0.2) below++
      }
    }
    // и сетка шагов в зоне (утончение?)
    const steps = new Set()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i)
      if (x > -130 && x < -110 && z > 205 && z < 214) steps.add(x.toFixed(1) + ',' + z.toFixed(1))
    }
    return { n, minY: minY.toFixed(2), maxY: maxY.toFixed(2), below, uniquePts: steps.size }
  })
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
