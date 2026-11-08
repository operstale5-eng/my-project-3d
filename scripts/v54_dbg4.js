const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 150)))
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
    const rc = window.__rc2
    const hits = []
    for (const [z, fy, label] of [
      [361.0, 11.48, 'точка A'],
      [360.6, 11.48, 'точка B'],
      [360.4, 11.48, 'точка C'],
      [360.2, 11.48, 'точка D'],
    ]) {
      const pt = { x: 60, y: 0, z }
      const before = pt.z
      rc(pt, 0.4, 1.8, fy)
      const pushed = window.__rcDbg.map(c => `box(${c.cx.toFixed(1)},${c.cz.toFixed(1)}) y=${c.y0.toFixed(2)}..${c.y1.toFixed(2)} hx=${c.hx} hz=${c.hz}${c.stair ? ' stair' : ''}${c.door ? ' DOOR' : ''}${c.vehicle ? ' VEH' : ''}`)
      hits.push(`${label} z=${z} fy=${fy}: Δz=${(pt.z - before).toFixed(2)} ← ${pushed.join(' || ')}`)
    }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return hits
  })
  console.log(out.join('\n'))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
