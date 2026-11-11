const fs = require('fs')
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
    const cn = window.__cn
    const list = cn(-42.5, 390)
    const stairs = list.filter(c => c.stair === true)
    return {
      total: list.length,
      stairCount: stairs.length,
      sample: stairs.slice(0, 3).map(c => ({ cx: c.cx, cz: c.cz, y0: c.y0, y1: c.y1, hx: c.hx, hz: c.hz })),
      nearTower: cn(-44, 397).length,
    }
  })
  console.log(JSON.stringify(r))
  fs.writeFileSync('/tmp/v71_cn.log', JSON.stringify(r))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1) })
