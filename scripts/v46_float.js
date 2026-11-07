// ============================================================
// v46_float.js — ЧИСЛЕННЫЙ аудит висящих объектов (без THREE в
// window: ручная математика matrixWorld + AABB по 8 углам).
// Терраин: сетка высот из geometry.attributes.position через
// matrixWorld меша земли; билинейная интерполяция.
// Запуск: node scripts/v46_float.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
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
    // ---- 1. найти меш терраина: самый большой по площади, низкий ----
    let terrain = null, bestArea = 0
    scene.traverse(o => {
      const m = o
      if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return
      if (!m.matrixWorld) return
      const e = m.matrixWorld.elements
      const pos = m.geometry.attributes.position
      if (pos.count < 4000) return // терраин — большой грид
      // грубая площадь по первым/последним вершинам
      const p0 = pos.array, n = pos.count
      const w = (i) => ({
        x: e[0]*p0[i*3] + e[4]*p0[i*3+1] + e[8]*p0[i*3+2] + e[12],
        y: e[1]*p0[i*3] + e[5]*p0[i*3+1] + e[9]*p0[i*3+2] + e[13],
        z: e[2]*p0[i*3] + e[6]*p0[i*3+1] + e[10]*p0[i*3+2] + e[14],
      })
      const a = w(0), b = w(n - 1)
      const area = Math.abs((b.x - a.x) * (b.z - a.z))
      if (area > bestArea) { bestArea = area; terrain = m }
    })
    if (!terrain) return { error: 'terrain not found' }

    // ---- 2. сетка высот из вершин терраина ----
    const e = terrain.matrixWorld.elements
    const pos = terrain.geometry.attributes.position
    const n = pos.count
    const pts = []
    for (let i = 0; i < n; i++) {
      const lx = pos.array[i*3], ly = pos.array[i*3+1], lz = pos.array[i*3+2]
      pts.push({
        x: e[0]*lx + e[4]*ly + e[8]*lz + e[12],
        y: e[1]*lx + e[5]*ly + e[9]*lz + e[13],
        z: e[2]*lx + e[6]*ly + e[10]*lz + e[14],
      })
    }
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z)
    const MINX = Math.min(...xs), MAXX = Math.max(...xs)
    const MINZ = Math.min(...zs), MAXZ = Math.max(...zs)
    // индекс по округлённой сетке
    const step = (MAXX - MINX) / 256
    const cell = new Map()
    for (const p of pts) {
      const key = Math.round((p.x - MINX) / step) + '_' + Math.round((p.z - MINZ) / step)
      cell.set(key, p.y)
    }
    const hAt = (x, z) => {
      const gx = Math.round((x - MINX) / step), gz = Math.round((z - MINZ) / step)
      const h00 = cell.get(gx + '_' + gz), h10 = cell.get((gx+1) + '_' + gz)
      const h01 = cell.get(gx + '_' + (gz+1)), h11 = cell.get((gx+1) + '_' + (gz+1))
      const cnt = (h00!==undefined) + (h10!==undefined) + (h01!==undefined) + (h11!==undefined)
      if (!cnt) return -Infinity
      return (h00 + h10 + h01 + h11) / cnt
    }

    // ---- 3. AABB каждого меша вручную ----
    const bbOf = m => {
      const geo = m.geometry
      if (!geo.attributes || !geo.attributes.position) return null
      geo.computeBoundingBox()
      const b = geo.boundingBox
      const e2 = m.matrixWorld.elements
      const P = geo.attributes.position.array
      let minx = Infinity, miny = Infinity, minz = Infinity
      let maxx = -Infinity, maxy = -Infinity, maxz = -Infinity
      const stride = Math.max(1, Math.floor(P.length / 3 / 44)) // сэмпл 44 точки для скорости
      for (let i = 0; i < P.length / 3; i += stride) {
        const lx = P[i*3], ly = P[i*3+1], lz = P[i*3+2]
        const wx = e2[0]*lx + e2[4]*ly + e2[8]*lz + e2[12]
        const wy = e2[1]*lx + e2[5]*ly + e2[9]*lz + e2[13]
        const wz = e2[2]*lx + e2[6]*ly + e2[10]*lz + e2[14]
        if (wx < minx) minx = wx; if (wx > maxx) maxx = wx
        if (wy < miny) miny = wy; if (wy > maxy) maxy = wy
        if (wz < minz) minz = wz; if (wz > maxz) maxz = wz
      }
      return { minx, miny, minz, maxx, maxy, maxz }
    }

    const PARK_PORTAL = { x: 145.3, z: 477.9 }
    const floating = []
    let nMeshes = 0
    scene.traverse(o => {
      const m = o
      if (!m.isMesh || !m.geometry) return
      const bb = bbOf(m)
      if (!bb) return
      nMeshes++
      const sx = bb.maxx - bb.minx, sy = bb.maxy - bb.miny, sz = bb.maxz - bb.minz
      if (sx > 400 || sz > 400) return // вода/небо/терраин
      if (sx > 60 || sz > 60 || sy > 40) return // bake-чанки и крупные постройки-объединения
      if (sy < 0.06) return
      const cx = (bb.minx + bb.maxx) / 2, cz = (bb.minz + bb.maxz) / 2
      if (Math.hypot(cx - PARK_PORTAL.x, cz - PARK_PORTAL.z) < 12 && bb.miny > 6) return // шары
      const th = hAt(cx, cz)
      if (th === -Infinity) return
      const gap = bb.miny - th
      if (gap > 0.8 && bb.miny < 55) {
        floating.push({ x: +cx.toFixed(1), y: +bb.miny.toFixed(1), z: +cz.toFixed(1), gap: +gap.toFixed(2), size: +Math.max(sx, sy, sz).toFixed(1) })
      }
    })
    // уникализация
    const seen = new Set()
    const uq = floating.filter(f => {
      const k = (f.x | 0) + '_' + (f.z | 0)
      if (seen.has(k)) return false
      seen.add(k); return true
    })
    // машины
    const vehicles = []
    for (const v of g.vehicles.vehicles) {
      const th = hAt(v.pos.x, v.pos.z)
      vehicles.push({ kind: v.kind, x: +v.pos.x.toFixed(1), y: +v.pos.y.toFixed(1), z: +v.pos.z.toFixed(1), gap: +(v.pos.y - th).toFixed(2) })
    }
    return { nMeshes, floating: uq, vehicles }
  })

  if (res.error) { console.log('ERROR: ' + res.error); }
  else {
    console.log('meshes scanned:', res.nMeshes)
    console.log('--- FLOATING: ' + res.floating.length)
    for (const f of res.floating.slice(0, 50)) console.log(JSON.stringify(f))
    console.log('--- VEHICLES:')
    for (const v of res.vehicles) console.log(JSON.stringify(v))
  }
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
