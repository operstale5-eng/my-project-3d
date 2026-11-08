const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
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
    const rc = window.__rc2
    const rows = []
    // fy: точные вершины ступеней маршa 1: 8.6+0.32k
    for (let k = 8; k <= 11; k++) {
      const fy = 8.6 + 0.32 * k
      let row = `fy=${fy.toFixed(2)}: `
      for (let z = 362.0; z >= 358.6; z -= 0.2) {
        const pt = { x: 60, y: 0, z }
        const before = pt.z
        const r = rc(pt, 0.4, 1.8, fy)
        const dz = pt.z - before
        row += Math.abs(dz) > 0.001 ? (dz > 0 ? 'S' : 'N') : '.'
      }
      rows.push(row + '   (z 362.0→358.6, шаг 0.2; S=пуш юг, N=пуш север)')
    }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return rows
  })
  console.log(out.join('\n'))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
