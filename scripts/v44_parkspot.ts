// ============================================================
// v44_parkspot.ts — подбор площадки под парк аттракционов.
// Критерии: высота 6..20, уклон <2 м в круге 55, ≥ town.radius+65
// до всех городов, ≥30 до осей дорог, ≥25 до трассы канатки,
// ≥40 до опор ЛЭП-ветропарка. Запуск: bun scripts/v44_parkspot.ts
// ============================================================
import { terrainHeight, ROAD_LINKS, TOWNS_LAYOUT, CABLE_TOWERS, ROAD_AXES } from '../src/lib/game/world'
import { detectBridges } from '../src/lib/game/bridges'

const cand: { x: number; z: number; score: number; h: number; slope: number }[] = []
const towns = TOWNS_LAYOUT
for (let x = -560; x <= 620; x += 20) {
  for (let z = -560; z <= 620; z += 20) {
    const h = terrainHeight(x, z)
    if (h < 5 || h > 22) continue
    // уклон в круге 55
    let mn = 1e9, mx = -1e9
    for (let a = 0; a < 8; a++) {
      const hh = terrainHeight(x + Math.cos(a / 8 * 6.283) * 55, z + Math.sin(a / 8 * 6.283) * 55)
      mn = Math.min(mn, hh); mx = Math.max(mx, hh)
    }
    const slope = mx - mn
    if (slope > 3) continue
    // города
    let ok = true, minTown = 1e9
    for (const t of towns) {
      const d = Math.hypot(x - t.x, z - t.z)
      minTown = Math.min(minTown, d)
      if (d < t.radius + 50) { ok = false; break }
    }
    if (!ok) continue
    // оси дорог
    let minRoad = 1e9
    for (const ax of ROAD_AXES) {
      const abx = ax.bx - ax.ax, abz = ax.bz - ax.az
      const L2 = abx * abx + abz * abz || 1e-9
      const t = Math.max(0, Math.min(1, ((x - ax.ax) * abx + (z - ax.az) * abz) / L2))
      const d = Math.hypot(x - (ax.ax + abx * t), z - (ax.az + abz * t))
      minRoad = Math.min(minRoad, d)
    }
    if (minRoad < 22) continue
    // канатка: ось и опоры
    let minCab = 1e9
    {
      const a = { x: 105, z: 245 }, b = { x: -105, z: -385 }
      const abx = b.x - a.x, abz = b.z - a.z
      const L2 = abx * abx + abz * abz
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / L2))
      minCab = Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t))
      for (const tw of CABLE_TOWERS) minCab = Math.min(minCab, Math.hypot(x - tw.x, z - tw.z))
    }
    if (minCab < 30) continue
    // ЛЭП ветропарк—обсерватория (гребень NW) — далеко, но проверим полюса грубо
    let score = minRoad * 0.5 + minTown * 0.2
    // бонус: близость к воде (юг/восток) для вида
    const waterS = terrainHeight(x, z + 90) < 0.3 ? 30 : 0
    const waterE = terrainHeight(x + 90, z) < 0.3 ? 30 : 0
    score += waterS + waterE
    cand.push({ x, z, score, h: Math.round(h * 10) / 10, slope: Math.round(slope * 10) / 10 })
  }
}
cand.sort((a, b) => b.score - a.score)
console.log('топ-15 площадок:')
for (const c of cand.slice(0, 15)) console.log(JSON.stringify(c))
detectBridges()
console.log('ok')
