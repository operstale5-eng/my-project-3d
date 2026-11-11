const fs = require('fs')
const LOG = '/tmp/v71_stairs.log'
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
    const fh = window.__fh
    const out = {}
    for (let z = 383.5; z <= 396.5; z += 0.5) out['z' + z] = fh(-42.5, z, 40).toFixed(2)
    // и по Х на середине марша
    for (let x = -44; x <= -41; x += 0.5) out['x' + x] = fh(x, 390, 40).toFixed(2)
    return out
  })
  log(JSON.stringify(r))
  console.log(JSON.stringify(r))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
