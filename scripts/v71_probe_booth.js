const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  const r = await page.evaluate(() => ({
    booth: +window.__fh(165, 480, 40).toFixed(2),
    beside: +window.__fh(168.5, 480, 40).toFixed(2),
    terrBooth: +window.__gh(165, 480, 40).toFixed(2),
  }))
  console.log('booth:', JSON.stringify(r))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1) })
