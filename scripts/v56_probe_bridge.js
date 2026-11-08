// v56_probe_bridge.js — проверка теории «бот под мостом»:
// groundHeight(x,z, fy) сверху/снизу в точках входа ботов в воду
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await sleep(3000)
  const r = await page.evaluate(() => {
    const pts = [[-249.6, 236.5], [-195.8, 185], [-693, -133], [251, 268], [-700, -135]]
    return pts.map(([x, z]) => ({
      x, z,
      terr: +window.__terr(x, z).toFixed(2),
      ws: window.__waterAt(x, z),
      // «ноги» высоко (палуба?) vs «ноги» низко (дно?)
      ghHigh: +window.__gh(x, z, 30).toFixed(2),
      ghLow: +window.__gh(x, z, -5).toFixed(2),
    }))
  })
  for (const p of r) console.log(JSON.stringify(p))
  await browser.close()
}

main().catch(e => { console.error('FATAL:', e); process.exit(1) })
