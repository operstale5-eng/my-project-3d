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
    const cn = window.__cn, fh = window.__fh, gh = window.__gh
    const full = (x, z) => cn(x, z).filter(c => {
      const inside = c.kind === 'box'
        ? Math.abs(x - c.cx) < (c.hx ?? 0) && Math.abs(z - c.cz) < (c.hz ?? 0)
        : Math.hypot(x - c.cx, z - c.cz) < (c.r ?? 0)
      return inside && c.y1 > 6.5
    }).map(c => ({ cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(1), y1: +c.y1.toFixed(1), r: c.r, hx: c.hx, hz: c.hz, k: c.kind }))
    return {
      mystery: full(-587.5, -117.6),
      cornerSE: full(-580, -91),
      rampPt: full(-589.5, -106),
      benchPt: full(-587.2, -110.6),
      fhRamp: +fh(-589.5, -106, 20).toFixed(2),
      fhBench: +fh(-587.2, -110.6, 20).toFixed(2),
      ghRamp: +gh(-589.5, -106, 20).toFixed(2),
      ghMystery: +gh(-587.5, -117.6, 20).toFixed(2),
    }
  })
  console.log(JSON.stringify(r, null, 1))
  fs.writeFileSync('/tmp/v71_diag2.log', JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1) })
