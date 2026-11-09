const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  const r = await page.evaluate(() => {
    // новая ось марша: z 524.6 (колонна 524.0..525.2); старая: 525.0 (524.4..525.6)
    return {
      z5246: window.__fh(148.25, 524.6, 40),
      z5250: window.__fh(148.25, 525.0, 40),
      z5254: window.__fh(148.25, 525.4, 40),   // новая: 9.2 (вне колонны), старая: 15.92
      z5238: window.__fh(148.25, 523.8, 40),   // новая: 9.2, старая: 9.2
    }
  })
  console.log(JSON.stringify(r))
  await browser.close()
}
main().catch(e => { console.error('CRASH:', String(e).slice(0, 200)); process.exit(2) })
