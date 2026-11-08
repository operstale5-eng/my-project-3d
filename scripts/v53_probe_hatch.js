const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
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
  const out = await page.evaluate(() => {
    const cx = -253.979, cz = -285.497
    const res = []
    // скан по кругу r=1.25 у arrival: есть ли палуба (y1=32.5)?
    for (let deg = 0; deg < 360; deg += 10) {
      const a = deg * Math.PI / 180
      const X = cx + Math.cos(a) * 1.25, Z = cz + Math.sin(a) * 1.25
      const near = window.__cn(X, Z)
      let deck = false
      for (const c of near) {
        if (c.kind === 'box' && Math.abs(c.y1 - 32.5) < 0.05 && Math.abs(X - c.cx) < c.hx && Math.abs(Z - c.cz) < c.hz) deck = true
      }
      res.push({ deg, deck })
    }
    return res
  })
  const gaps = out.filter(r => !r.deck).map(r => r.deg)
  console.log('deckless degrees:', JSON.stringify(gaps))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
