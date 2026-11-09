// v59: hunt NaN in bot positions during descent/landing
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const bad = []
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) {
      g.update()
      if (i % 50 === 0) {
        for (const b of g.bots.bots) {
          if (!b.alive) continue
          if (!isFinite(b.pos.x) || !isFinite(b.pos.y) || !isFinite(b.pos.z)) {
            bad.push(`tick${i} ${b.name} (${b.pos.x},${b.pos.y},${b.pos.z}) st=${b.state}`)
          }
        }
      }
    }
    // финальный полный чек
    for (const b of g.bots.bots) {
      if (b.alive && (!isFinite(b.pos.x) || !isFinite(b.pos.y) || !isFinite(b.pos.z))) {
        bad.push(`final ${b.name} st=${b.state}`)
      }
    }
    const p = g.player
    const pBad = !isFinite(p.pos.x) || !isFinite(p.pos.y) || !isFinite(p.pos.z)
    g.clock.getDelta = orig
    return { bad: bad.slice(0, 10), pBad, n: bad.length, pState: p.state, eye: `${p.pos.x.toFixed(1)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(1)}` }
  })
  console.log('NaN bots:', r.n, JSON.stringify(r.bad, null, 1))
  console.log('player bad:', r.pBad, 'state:', r.pState, 'pos:', r.eye)
  console.log('pageerrors:', errs.slice(0, 5))
  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
