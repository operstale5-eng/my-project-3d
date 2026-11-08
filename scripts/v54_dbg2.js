const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 150)))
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
    // Точка застревания: с шага 8 идём на север
    const rc = window.__rc2
    const mk = (x, y, z) => ({ x, y, z })
    const res = []
    for (const [z, fy, label] of [
      [361.2, 11.48, 'на шаге 8'],
      [361.0, 11.48, 'ближе к шагу 9'],
      [360.8, 11.48, 'на шаге 9 (низ)'],
      [360.8, 11.80, 'на шаге 9'],
      [360.5, 11.80, 'ближе к шагу 10'],
      [360.3, 12.12, 'на шаге 10'],
    ]) {
      const pt = mk(60, 0, z)
      const r = rc(pt, 0.4, 1.8, fy)
      res.push(`${label}: hit=${r.hit} posAfter=(${pt.x.toFixed(2)}, ${pt.z.toFixed(2)}) pushΔz=${(pt.z - z).toFixed(3)}`)
    }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return res
  })
  console.log(out.join('\n'))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
