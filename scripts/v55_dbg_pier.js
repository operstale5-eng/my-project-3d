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
    // пол пирса: floorHeight над водой должен быть 6.95 (настил)
    const fh = window.__fh(-96, 130, 6.2)      // конец настила
    const fh2 = window.__fh(-96, 124, 6.2)     // середина
    const fh3 = window.__fh(-93.4, 131.9, 6.0) // лодка (борта 6.92)
    const terr = window.__terr(-96, 130)
    // сцена: есть ли деревянный настил (материал 0x6e5236) в staticRoot?
    let pierMeshes = 0
    g.scene.traverse(o => {
      const m = o
      if (m.material && m.material.color && m.material.color.getHex && m.material.color.getHex() === 0x6e5236) pierMeshes++
    })
    return { fh: fh.toFixed(2), fh2: fh2.toFixed(2), fh3: fh3.toFixed(2), terr: terr.toFixed(2), pierMeshes }
  })
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
