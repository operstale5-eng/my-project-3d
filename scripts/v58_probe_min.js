const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text().slice(0, 200)) })
  console.log('goto...')
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  console.log('loaded, wait button...')
  await sleep(8000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  console.log('clicked, wait phase=plane...')
  let phase = ''
  for (let i = 0; i < 150; i++) {
    phase = await page.evaluate(() => window.__gameRef?.current?.phase ?? 'none')
    if (phase === 'plane') break
    await sleep(400)
  }
  console.log('phase =', phase, 'errs:', errs.length ? errs.slice(0, 3) : 'none')
  // прыжок + первые кадры
  if (phase === 'plane') {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.jumpFromPlane()
      const p = g.player
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      const t0 = performance.now()
      for (let i = 0; i < 100; i++) g.update()
      const ms = +(performance.now() - t0).toFixed(0)
      g.clock.getDelta = orig
      return { state: p.state, y: +p.pos.y.toFixed(0), vy: +p.ffVel.y.toFixed(1), ms100: ms }
    })
    console.log('после 100 апдейтов (5 с игры):', JSON.stringify(r), 'errs:', errs.length)
  }
  await browser.close()
}
main().catch(e => { console.error('CRASH:', String(e).slice(0, 300)); process.exit(2) })
