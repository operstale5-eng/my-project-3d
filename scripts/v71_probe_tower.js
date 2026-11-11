const fs = require('fs')
const LOG = '/tmp/v71_tower.log'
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
    return {
      platTop: +fh(-44, 398, 40).toFixed(2),
      platEdge: +fh(-44, 395.5, 40).toFixed(2),
      ground: +fh(-42.5, 383, 40).toFixed(2),
      stairLow: +fh(-42.5, 384.5, 40).toFixed(2),
      stairHigh: +fh(-42.5, 395, 40).toFixed(2),
      dbgT: typeof window.__rcDbg,
    }
  })
  log(JSON.stringify(r))
  console.log('tower:', JSON.stringify(r))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
