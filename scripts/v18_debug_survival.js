// Диагностика: что убивает игрока при долгом ожидании (зона?)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
  })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }
  console.log('t=0: приземлился')
  for (let i = 0; i < 12; i++) {
    await sleep(15000)
    const s = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      const z = g.zone
      const dist = Math.hypot(pl.pos.x - z.cx, pl.pos.z - z.cz)
      return {
        t: Math.round(g.matchTime), hp: Math.round(pl.hp), state: pl.state, phase: g.phase,
        zoneR: Math.round(z.radius ?? 0), dist: Math.round(dist),
        pos: [pl.pos.x.toFixed(0), pl.pos.y.toFixed(0), pl.pos.z.toFixed(0)],
        endscreen: !!document.querySelector('[class*=endScreen], [class*=EndScreen]'),
        buttons: Array.from(document.querySelectorAll('button')).map(b => (b.textContent || '').slice(0, 24)).slice(0, 8),
      }
    })
    console.log(JSON.stringify(s))
  }
  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
