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
    // проба: floorHeight по линии лестницы
    const pts = []
    for (let i = 0; i <= 19; i++) {
      const x = -171.5 + (i + 0.5) * (13.2 / 19)
      const z = 198.6 + (i + 0.5) * (2.6 / 19)
      const terr = window.__terr(x, z)
      const fh = window.__fh(x, z, terr + 0.5)
      pts.push({ i, x: x.toFixed(1), z: z.toFixed(1), terr: terr.toFixed(2), fh: fh.toFixed(2) })
    }
    // и по оси гребня
    const crest = []
    for (const x of [-160, -155, -150, -100, -70, -62]) {
      crest.push({ x, fh: window.__fh(x, 203, 8).toFixed(2) })
    }
    return { pts, crest }
  })
  console.log('ЛЕСТНИЦА (террен / floorHeight при feetY=terr+0.5):')
  for (const p of r.pts) console.log(`  #${p.i} x=${p.x} z=${p.z} terr=${p.terr} fh=${p.fh}`)
  console.log('ГРЕБЕНЬ floorHeight(feetY=8):', JSON.stringify(r.crest))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
