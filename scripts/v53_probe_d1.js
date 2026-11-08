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
    // что рядом со стеной мастерской в точке подхода
    const near = window.__cn(2, -532.5)
    const list = []
    for (const c of near) {
      if (Math.abs(c.cx - 2) < 6 && Math.abs(c.cz + 531.5) < 4) {
        list.push({ kind: c.kind, cx: +c.cx.toFixed(2), cz: +c.cz.toFixed(2), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), hx: c.hx, hz: c.hz, stair: !!c.stair })
      }
    }
    // реальный resolveCollisions: шаг к стене
    const pos = { x: 2, y: 13.02, z: -532.5 }
    const res = window.__rc2(pos, 0.4, 1.8, 13.02)
    return { list, res: { hit: res.hit, pos: [+pos.x.toFixed(2), +pos.z.toFixed(2)] }, nearCount: near.length }
  })
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
