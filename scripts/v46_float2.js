// ============================================================
// v46_float2.js — ЧИСЛЕННЫЙ аудит «висящих» (v2):
//   * шаг сетки высот — из реального шага вершин терраина
//   * анализ на уровне TOP-LEVEL групп сцены (прикреплённые
//     к заземлённым группам дети — роторы ветряков, кабинки
//     колеса, лошадки — пропускаются автоматически)
//   * машины — клиренс отдельно
// Запуск: node scripts/v46_float2.js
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
    // ---- терраин (НЕ вода: размах ≤1700 и вариация высот >1) ----
    let terrain = null, bestArea = 0
    scene.traverse(o => {
      const m = o
      if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return
      const pos = m.geometry.attributes.position
      if (pos.count < 4000) return
      const e = m.matrixWorld.elements
      const P = pos.array, n = pos.count
      const w = i => ({
        x: e[0]*P[i*3] + e[4]*P[i*3+1] + e[8]*P[i*3+2] + e[12],
        y: e[1]*P[i*3] + e[5]*P[i*3+1] + e[9]*P[i*3+2] + e[13],
        z: e[2]*P[i*3] + e[6]*P[i*3+1] + e[10]*P[i*3+2] + e[14],
      })
      const a = w(0), b = w(n - 1)
      const spanX = Math.abs(b.x - a.x), spanZ = Math.abs(b.z - a.z)
      if (Math.max(spanX, spanZ) > 1700 || Math.min(spanX, spanZ) < 1000) return // вода 3200 отпадает
      // вариация высот: вода — плоскость y≈const
      let vmin = Infinity, vmax = -Infinity
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 500))) {
        const y = w(i).y
        if (y < vmin) vmin = y; if (y > vmax) vmax = y
      }
      if (vmax - vmin < 1) return
      const area = spanX * spanZ
      if (area > bestArea) { bestArea = area; terrain = m }
    })
    if (!terrain) return { error: 'terrain not found' }
    const e = terrain.matrixWorld.elements
    const P = terrain.geometry.attributes.position.array
    const n = terrain.geometry.attributes.position.count
    const wp = i => ({
      x: e[0]*P[i*3] + e[4]*P[i*3+1] + e[8]*P[i*3+2] + e[12],
      y: e[1]*P[i*3] + e[5]*P[i*3+1] + e[9]*P[i*3+2] + e[13],
      z: e[2]*P[i*3] + e[6]*P[i*3+1] + e[10]*P[i*3+2] + e[14],
    })
    const p0 = wp(0), p1 = wp(1), pN = wp(n - 1)
    const MINX = p0.x, MAXX = pN.x, MINZ = Math.min(p0.z, p1.z), MAXZ = Math.max(p0.z, p1.z)
    // шаг сетки: между соседними вершинами строки
    let step = 0
    if (Math.abs(p1.x - p0.x) > 1e-6) step = Math.abs(p1.x - p0.x)
    else step = Math.abs(p1.z - p0.z)
    if (!isFinite(step) || step <= 0 || step > 100) return { error: 'bad step ' + step }
    const H = new Map()
    for (let i = 0; i < n; i++) {
      const p = wp(i)
      const gx = Math.round((p.x - MINX) / step)
      const gz = Math.round((p.z - MINZ) / step)
      H.set(gx + '_' + gz, p.y)
    }
    const hAt = (x, z) => {
      const gx = Math.round((x - MINX) / step), gz = Math.round((z - MINZ) / step)
      const h00 = H.get(gx + '_' + gz), h10 = H.get((gx + 1) + '_' + gz)
      const h01 = H.get(gx + '_' + (gz + 1)), h11 = H.get((gx + 1) + '_' + (gz + 1))
      const cnt = (h00 !== undefined) + (h10 !== undefined) + (h01 !== undefined) + (h11 !== undefined)
      if (!cnt) return -Infinity
      return (h00 + h10 + h01 + h11) / cnt
    }
    // ---- bbox Object3D (полный обход детей, без THREE) ----
    const bbOf = obj => {
      let minx = Infinity, miny = Infinity, minz = Infinity
      let maxx = -Infinity, maxy = -Infinity, maxz = -Infinity
      obj.traverse(ch => {
        const m = ch
        if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return
        const e2 = m.matrixWorld.elements
        const A = m.geometry.attributes.position.array
        const cnt = A.length / 3
        const stride = Math.max(1, Math.floor(cnt / 33))
        for (let i = 0; i < cnt; i += stride) {
          const lx = A[i*3], ly = A[i*3+1], lz = A[i*3+2]
          const wx = e2[0]*lx + e2[4]*ly + e2[8]*lz + e2[12]
          const wy = e2[1]*lx + e2[5]*ly + e2[9]*lz + e2[13]
          const wz = e2[2]*lx + e2[6]*ly + e2[10]*lz + e2[14]
          if (wx < minx) minx = wx; if (wx > maxx) maxx = wx
          if (wy < miny) miny = wy; if (wy > maxy) maxy = wy
          if (wz < minz) minz = wz; if (wz > maxz) maxz = wz
        }
      })
      if (minx === Infinity) return null
      return { minx, miny, minz, maxx, maxy, maxz }
    }

    // ---- топ-уровневые объекты сцены ----
    const floating = []
    let nTop = 0, nGrounded = 0
    for (const child of scene.children) {
      if (child.isMesh || (child.children && child.children.length)) {
        const bb = bbOf(child)
        if (!bb) continue
        nTop++
        const sx = bb.maxx - bb.minx, sy = bb.maxy - bb.miny, sz = bb.maxz - bb.minz
        if (sx > 500 || sz > 500) continue // вода/небо
        const cx = (bb.minx + bb.maxx) / 2, cz = (bb.minz + bb.maxz) / 2
        const th = hAt(cx, cz)
        if (th === -Infinity) continue
        const gap = bb.miny - th
        // заземлённые контейнеры (в т.ч. bake-чанки) и вода-объекты
        if (gap < 1.2) { nGrounded++; continue }
        // большие bake-чанки: центр-выборка на склонах врёт — пропускаем >90 м
        if (Math.max(sx, sz) > 90 || sy > 60) continue
        if (bb.miny < 60) {
          floating.push({
            x: +cx.toFixed(1), y: +bb.miny.toFixed(1), z: +cz.toFixed(1),
            gap: +gap.toFixed(2), size: +Math.max(sx, sy, sz).toFixed(1),
            meshes: (() => { let c = 0; child.traverse(o => { if (o.isMesh) c++ }); return c })(),
          })
        }
      }
    }
    // ---- машины ----
    const vehicles = []
    for (const v of g.vehicles.vehicles) {
      const th = hAt(v.pos.x, v.pos.z)
      vehicles.push({ kind: v.kind, x: +v.pos.x.toFixed(1), y: +v.pos.y.toFixed(1), z: +v.pos.z.toFixed(1), gap: th === -Infinity ? null : +(v.pos.y - th).toFixed(2) })
    }
    // ---- сетка полноты ----
    const gridOK = { step: +step.toFixed(2), cells: H.size, expect: (Math.round((MAXX - MINX) / step) + 1) * (Math.round((MAXZ - MINZ) / step) + 1) }
    return { nTop, nGrounded, floating, vehicles, gridOK }
  })

  if (res.error) console.log('ERROR: ' + res.error)
  else {
    console.log('grid:', JSON.stringify(res.gridOK), '| top objects:', res.nTop, 'grounded:', res.nGrounded)
    console.log('--- FLOATING: ' + res.floating.length)
    for (const f of res.floating) console.log(JSON.stringify(f))
    console.log('--- VEHICLES:')
    for (const v of res.vehicles) console.log(JSON.stringify(v))
  }
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
