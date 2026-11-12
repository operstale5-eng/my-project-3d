// зонд: тикает ли matchTime в headless и меняются ли огоньки
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'playing') break
    await sleep(300)
  }
  await page.evaluate(() => { window.__gameRef.current.weather.seed = 1 })
  await page.evaluate(() => { const g = window.__gameRef.current; g.matchTime = 340; g.update() })
  await sleep(2000)
  for (let k = 0; k < 3; k++) {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        mt: Math.round(g.matchTime * 100) / 100,
        ops: g.world.fireflies.map(f => Math.round(f.mat.opacity * 1000) / 1000),
        paused: !!g.player,
      }
    })
    console.log(JSON.stringify(r))
    await sleep(1200)
  }
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
