// v24: замер ВИДИМОЙ поверхности (рейкаст вниз) на стене карьера
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' })
    if (ok) break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }

  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    // ищем крышку: меш, чьи вершины лежат у (-455, -75)
    let cap = null
    let candidates = []
    g.scene.traverse(o => {
      if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.position) {
        const pos = o.geometry.attributes.position
        if (pos.count < 1000 || pos.count > 8000) return
        const arr = pos.array
        // центр масс первых 100 вершин
        let sx = 0, sy = 0, sz = 0
        const n = Math.min(100, pos.count)
        for (let i = 0; i < n; i++) { sx += arr[i * 3]; sy += arr[i * 3 + 1]; sz += arr[i * 3 + 2] }
        const cx = sx / n, cz = sz / n
        const d = Math.hypot(cx + 455, cz + 75)
        candidates.push({ verts: pos.count, d: +d.toFixed(0) })
        if (d < 60) cap = o
      }
    })
    if (!cap) return { error: 'cap not found near quarry', candidates: candidates.slice(0, 10) }
    const pos = cap.geometry.attributes.position
    const arr = pos.array
    const phi = -1.2
    const out = {}
    for (const r of [0, 40, 55, 70, 73, 75, 77, 80, 90, 95, 99, 110, 125, 145, 148, 153]) {
      const x = -455 + Math.cos(phi) * r, z = -75 + Math.sin(phi) * r
      let best = 1e9, by = 0
      for (let i = 0; i < pos.count; i++) {
        const vx = arr[i * 3], vy = arr[i * 3 + 1], vz = arr[i * 3 + 2]
        const d = (vx - x) ** 2 + (vz - z) ** 2
        if (d < best) { best = d; by = vy }
      }
      out['r' + r] = { y: +by.toFixed(2), dist: +Math.sqrt(best).toFixed(1) }
    }
    return { capVerts: pos.count, out }
  })
  console.log(JSON.stringify(res, null, 1))
  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
