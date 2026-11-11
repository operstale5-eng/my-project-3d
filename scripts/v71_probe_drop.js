const fs = require('fs')
const LOG = '/tmp/v71_drop.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current, pl = g.player
    g.jumpFromPlane(); g.debugSkipRender = true
    pl.hp = 10000
    pl.pos.set(-44, 40, 398); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = false
    pl.driving = false; pl.riding = false; pl.manning = false
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const trace = []
    for (let i = 0; i < 120; i++) {
      g.update()
      if (i % 6 === 0) trace.push(+pl.pos.y.toFixed(1))
      if (pl.grounded) break
    }
    g.clock.getDelta = orig
    return { trace: trace.join(','), endY: +pl.pos.y.toFixed(2), grounded: pl.grounded, st: pl.state }
  })
  log(JSON.stringify(r))
  console.log('drop:', JSON.stringify(r))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
