// v71_probe_map.ts — карта: ГДЕ ПУСТО? Сетка 20 м по острову:
//  сухо, расстояние до ближайшего POI (центр+flat) — ищем самые
//  широкие пустые карманы для новой локации v71
import { TOWNS_LAYOUT, terrainHeight, isWater } from '../src/lib/game/world'
import type { TownLayout } from '../src/lib/game/world'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('OK ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('FAIL ' + n + (e ? ' — ' + e : '')))
}

// сетка
const S = 20
const cells: { x: number; z: number; d: number; h: number; slope: number }[] = []
for (let x = -700; x <= 700; x += S) {
  for (let z = -700; z <= 700; z += S) {
    if (isWater(x, z) || terrainHeight(x, z) < 1.2) continue   // только суша
    // расстояние до ближайшего POI (центр или его flat-диск)
    let d = 1e9
    for (const p of TOWNS_LAYOUT) {
      const dd = Math.hypot(x - p.x, z - p.z) - Math.max(p.flat * 0.5, p.radius * 0.6)
      d = Math.min(d, dd)
    }
    const h = terrainHeight(x, z)
    // локальный уклон (для «плоского пятна» локации)
    const h2 = terrainHeight(x + 10, z), h3 = terrainHeight(x, z + 10)
    cells.push({ x, z, d, h, slope: Math.max(Math.abs(h2 - h), Math.abs(h3 - h)) })
  }
}
check('сетка снята', cells.length > 3000, `${cells.length} сухих клеток`)

// кандидаты: далёкие от POI, сухие, ровные (slope ≤ 2 м/10 м)
const cand = cells.filter(c => c.d >= 70 && c.slope <= 2.2 && c.h >= 3 && c.h <= 16)
check('кандидатов-клеток ≥ 30', cand.length >= 30, `${cand.length}`)

// кластеризация жадная: клетка + соседи ≤ 30 м
const used = new Set<string>()
const clusters: { x: number; z: number; n: number; d: number; h: number }[] = []
for (const c of cand) {
  const key = `${Math.round(c.x)},${Math.round(c.z)}`
  if (used.has(key)) continue
  // BFS по соседям-кандидатам
  const q = [c]; used.add(key)
  let n = 0, sx = 0, sz = 0, sd = 0, sh = 0
  while (q.length) {
    const k = q.pop()!
    n++; sx += k.x; sz += k.z; sd += k.d; sh += k.h
    for (const m of cand) {
      const mk = `${Math.round(m.x)},${Math.round(m.z)}`
      if (used.has(mk)) continue
      if (Math.hypot(m.x - k.x, m.z - k.z) <= 32) { used.add(mk); q.push(m) }
    }
  }
  clusters.push({ x: +(sx / n).toFixed(0), z: +(sz / n).toFixed(0), n, d: +(sd / n).toFixed(0), h: +(sh / n).toFixed(1) })
}
clusters.sort((a, b) => b.n * b.d - a.n * a.d)
console.log('\n=== ТОП-10 ПУСТЫХ КАРМАНОВ (клетка 20 м; n×d — «вес») ===')
for (const c of clusters.slice(0, 10)) {
  const near = TOWNS_LAYOUT.reduce((best, p) => {
    const dd = Math.hypot(c.x - p.x, c.z - p.z)
    return dd < best.d ? { d: +dd.toFixed(0), name: p.name } : best
  }, { d: 1e9, name: '' })
  console.log(`  (${c.x},${c.z}) h≈${c.h} м · клеток ${c.n} · пустота d≈${c.d} м · рядом: ${near.name} ${near.d} м`)
}
check('найден карман ≥ 8 клеток (20м) — есть место под локацию', clusters[0]?.n >= 8,
  clusters[0] ? `(${clusters[0].x},${clusters[0].z}) n=${clusters[0].n}` : 'нет')

// компактность: у топ-кластера соседние сухие РОВНЫЕ клетки (без d-фильтра)
const top = clusters[0]
if (top) {
  const flat = cells.filter(c => Math.hypot(c.x - top.x, c.z - top.z) <= 60 && c.slope <= 2.2)
  check('топ-кармане: ровное сухо ≥ 90×90 м зоны (соседи без d-фильтра)', flat.length >= 20,
    `${flat.length} клеток в радиусе 60 м от (${top.x},${top.z})`)
}
console.log(`\n=== ИТОГ: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
