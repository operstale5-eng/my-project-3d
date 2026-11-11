// v71_probe_elev.js — проверка: лут элеватора «КОЛОС» (military на
// галерее силосов y≈31) жив? (v64_live пишет FAIL из-за отсутствия
// tier в строке — возможен тест-баг, а не игровой)
const fs = require('fs')
const LOG = '/tmp/v71_elev.log'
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
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane(); g.debugSkipRender = true
  })
  await sleep(1200)
  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.loot.entities
      .filter(l => Math.hypot(l.pos.x - 370, l.pos.z - 30) < 26)
      .map(l => ({ tier: l.tier, kind: l.item.kind, id: l.item.id, y: +l.pos.y.toFixed(1) }))
  })
  log(JSON.stringify(out, null, 1))
  const mil = out.filter(l => l.tier === 'military')
  log(`military всего: ${mil.length}; на галерее y>25: ${mil.filter(l => l.y > 25).length}`)
  console.log(`military: ${mil.length}, из них y>25: ${mil.filter(l => l.y > 25).length}`)
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
