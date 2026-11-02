// Проба лучей у d=258 — что столкнуло джип на d≈264?
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }
  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
    const len = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
    const yaw = Math.atan2(ux, uz)
    const res = {}
    // лучи с разных позиций вдоль моста на высоте носа джипа
    for (const d of [250, 256, 258, 260, 262, 264, 266, 268]) {
      const x = A.x + ux * d, z = A.z + uz * d
      res['c' + d] = g.probeRay(x, 9.35, z, Math.sin(yaw), 0, Math.cos(yaw), 20)
    }
    // ниже (бампер) на d=260
    const x260 = A.x + ux * 260, z260 = A.z + uz * 260
    res.bumper260 = g.probeRay(x260, 8.7, z260, Math.sin(yaw), 0, Math.cos(yaw), 20)
    // вниз с d=264 (что под/над дорогой)
    const x264 = A.x + ux * 264, z264 = A.z + uz * 264
    res.down264 = g.probeRay(x264, 13, z264, 0, -1, 0, 20)
    return res
  })
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
