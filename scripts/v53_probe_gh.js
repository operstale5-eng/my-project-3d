// v53_probe_gh.js — groundHeight по высотам ног в точке цикла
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
    const X = -254.83, Z = -282.71
    const res = []
    for (const fy of [26.0, 29.0, 30.46, 30.66, 30.7, 31.0, 32.0]) {
      res.push({ fy, gh: +window.__gh(X, Z, fy).toFixed(2), fh: +window.__fh(X, Z, fy).toFixed(2) })
    }
    return res
  })
  for (const r of out) console.log(JSON.stringify(r))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
