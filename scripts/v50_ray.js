// v50_ray.js — вершины terrainMesh возле худших точек: есть ли «арка»
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, setTimeout, 0) || 0) // noop
const wait = ms => new Promise(r => setTimeout(r, ms))

const CASES = [
  { label: 'R3 s=350 ось', x: 113, z: 123, road: 12.56 },
  { label: 'R3 s=350 +3.5', x: 114.5, z: 124.5, road: 12.56 },
  { label: 'R17 s=55 ось', x: 90, z: 179, road: 9.66 },
  { label: 'R2 s=357 ось', x: 178, z: -178, road: 16.22 },
]

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await wait(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await wait(400)
  }
  await page.evaluate(() => window.__gameRef.current.jumpFromPlane())
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await wait(300)
  }
  const out = await page.evaluate((cases) => {
    const g = window.__gameRef.current
    const tm = g.world.terrainMesh
    const p = tm.geometry.attributes.position
    const arr = p.array
    const n = p.count
    const res = { vertCount: n, cases: [] }
    for (const c of cases) {
      let cnt = 0, ymin = 1e9, ymax = -1e9
      for (let i = 0; i < n; i++) {
        const x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2]
        if (Math.abs(x - c.x) < 1.2 && Math.abs(z - c.z) < 1.2) {
          cnt++
          if (y < ymin) ymin = y
          if (y > ymax) ymax = y
        }
      }
      res.cases.push({ label: c.label, road: c.road, cnt, ymin: cnt ? +ymin.toFixed(2) : null, ymax: cnt ? +ymax.toFixed(2) : null, poke: cnt ? +(ymax - c.road).toFixed(2) : null })
    }
    return res
  }, CASES)
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
