// ============================================================
// v44_wireaudit.js — числовой аудит проводов: ЛЭП (LineSegments)
// и канатка против рельефа. ГРУНТ-ПРАВДА без VLM.
// Запуск: node scripts/v44_wireaudit.js
// ============================================================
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
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }

  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    const scene = g.scene
    const terr = window.__terr
    const out = { lines: [], cables: [] }
    // --- все LineSegments в сцене ---
    scene.traverse(o => {
      if (o.isLineSegments && o.geometry?.attributes?.position) {
        const pos = o.geometry.attributes.position
        const n = pos.count
        let minGap = Infinity, minAt = null
        const gaps = []
        for (let i = 0; i < n; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
          if (Math.abs(x) > 1600 || Math.abs(z) > 1600) continue
          const t = terr(x, z)
          const gap = y - t
          gaps.push(gap)
          if (gap < minGap) { minGap = gap; minAt = [x, y, z, t] }
        }
        // bounding box для понимания какая это линия
        o.geometry.computeBoundingBox()
        const bb = o.geometry.boundingBox
        out.lines.push({
          n, minGap: Math.round(minGap * 100) / 100,
          minAt: minAt ? minAt.map(v => Math.round(v * 10) / 10) : null,
          bb: {
            minX: Math.round(bb.min.x), maxX: Math.round(bb.max.x),
            minZ: Math.round(bb.min.z), maxZ: Math.round(bb.max.z),
            minY: Math.round(bb.min.y), maxY: Math.round(bb.max.y),
          },
          vis: o.visible,
        })
      }
    })
    return out
  })
  console.log('=== LineSegments (провода) ===')
  for (const l of res.lines) {
    console.log(
      `вершин ${l.n} | мин.просвет ${l.minGap} м @ ${JSON.stringify(l.minAt)} | ` +
      `bbox x[${l.bb.minX}..${l.bb.maxX}] z[${l.bb.minZ}..${l.bb.maxZ}] y[${l.bb.minY}..${l.bb.maxY}] | vis=${l.vis}`)
  }

  // --- канатка: трос ---
  const cable = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    if (!g.world?.cablecar) return out
    return out
  })
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
