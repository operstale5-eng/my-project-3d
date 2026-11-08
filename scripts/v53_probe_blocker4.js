// v53_probe_blocker4.js — скан в точке цикла: static + DYNAMIC
// (машины/двери) с вердиктами по y=30.66
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, setTimeout(r, ms)))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    g.player.takeDamage = () => 0
  })
  const out = await page.evaluate(() => {
    const X = -254.83, Z = -282.71, Y = 30.66
    const near = window.__cn(X, Z)
    const dyn = window.__dc || []
    const res = { staticNear: [], dynNear: [], dynAll: [] }
    for (const c of near) {
      if (Math.abs(X - c.cx) < 3 && Math.abs(Z - c.cz) < 3) {
        res.staticNear.push({ kind: c.kind, cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), hx: c.hx, hz: c.hz, r: c.r, stair: !!c.stair })
      }
    }
    for (const c of dyn) {
      const d = Math.hypot(X - c.cx, Z - c.cz)
      if (d < 6) res.dynNear.push({ kind: c.kind, cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), hx: c.hx, hz: c.hz, r: c.r, d: +d.toFixed(2), veh: !!c.vehicle })
    }
    // все dynamic в мире (сколько вообще)
    res.dynCount = dyn.length
    return res
  })
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
