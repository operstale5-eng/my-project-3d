// v54: подбор места для НЕФТЕПРОМЫСЛА «ВЫМПЕЛ»
import { terrainHeight, TOWNS_LAYOUT, ROAD_AXES, DIRT_ROAD_PTS } from '../src/lib/game/world'
import { ISLAND_RADIUS } from '../src/lib/game/constants'

console.log('=== Кандидаты (сухо, высота, зазор до POI >= flat+свой flat) ===')
for (const [x, z] of [[-240, 340], [-260, 380], [-300, 420], [-300, 450], [-200, 300], [200, -400], [300, -200], [-350, 300]] as [number, number][]) {
  const h = terrainHeight(x, z)
  const near = TOWNS_LAYOUT.map(t => ({ n: t.name, d: Math.round(Math.hypot(x - t.x, z - t.z)), flat: t.flat }))
    .sort((a, b) => a.d - b.d).slice(0, 3)
  const roadD = Math.min(...ROAD_AXES.map(r => {
    const abx = r.bx - r.ax, abz = r.bz - r.az
    const L2 = abx * abx + abz * abz || 1e-9
    const t = Math.max(0, Math.min(1, ((x - r.ax) * abx + (z - r.az) * abz) / L2))
    return Math.hypot(x - (r.ax + abx * t), z - (r.az + abz * t))
  }))
  console.log(`(${x},${z}) h=${h.toFixed(1)} r=${Math.round(Math.hypot(x, z))} дорога=${Math.round(roadD)}м POI:`,
    near.map(p => `${p.n} ${p.d}/${p.flat}`).join(' | '))
}
console.log('ISLAND_RADIUS =', ISLAND_RADIUS)
