// Проба лучей «усиков» с носа джипа у d=144 — что за призрачное препятствие?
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
    // «нос» джипа у d=144, высота +1.1, курс к Центральному
    const yaw = Math.atan2(ux, uz)
    const nose = { x: A.x + ux * 144, y: 8.25 + 1.1, z: A.z + uz * 144 }
    const res = {}
    res.center = g.probeRay(nose.x, nose.y, nose.z, Math.sin(yaw), 0, Math.cos(yaw), 24)
    res.plus = g.probeRay(nose.x, nose.y, nose.z, Math.sin(yaw + 0.55), 0, Math.cos(yaw + 0.55), 18)
    res.minus = g.probeRay(nose.x, nose.y, nose.z, Math.sin(yaw - 0.55), 0, Math.cos(yaw - 0.55), 18)
    // и горизонтальный луч пониже (бампер)
    res.bumper = g.probeRay(nose.x, 8.25 + 0.55, nose.z, Math.sin(yaw), 0, Math.cos(yaw), 24)
    // вертикальный луч вниз — что под дорогой?
    res.down = g.probeRay(nose.x, 12, nose.z, 0, -1, 0, 24)
    // вперёд с d=130 (где начал тормозить)
    const nose2 = { x: A.x + ux * 130, y: 8.25 + 1.1, z: A.z + uz * 130 }
    res.from130 = g.probeRay(nose2.x, nose2.y, nose2.z, Math.sin(yaw), 0, Math.cos(yaw), 24)
    return res
  })
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
