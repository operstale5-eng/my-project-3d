// v62_diag.js — быстрая диагностика коллайдеров у ФАКЕЛ/полигона
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    const cols = g.world.colliders
    const near = cols.filter(c => Math.hypot(c.cx - 505, c.cz + 235) < 30)
    const park = cols.filter(c => c.cx > 124 && c.cx < 148 && c.cz > 459 && c.cz < 492)
    return {
      total: cols.length,
      nearFakel: near.length,
      nearFakelSample: near.slice(0, 6).map(c => ({ k: c.kind, cx: c.cx, cz: c.cz, y0: c.y0, y1: c.y1, stair: !!c.stair })),
      parkNear: park.length,
      parkSample: park.slice(0, 8).map(c => ({ k: c.kind, cx: c.cx, cz: c.cz, y0: c.y0, y1: c.y1 })),
      terr: window.__terr(505, -235),
    }
  })
  console.log(JSON.stringify(res, null, 1))
  await browser.close()
}
main().catch(e => { console.error('DIAG FAIL:', e); process.exit(1) })
