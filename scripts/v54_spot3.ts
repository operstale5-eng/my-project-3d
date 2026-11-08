import { terrainHeight, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'
const FLAT_SELF = 75   // свой флаттен-круг промысла
const ok: string[] = []
let best: { x: number; z: number; h: number; score: number } | null = null
for (let x = -600; x <= 600; x += 20) {
  for (let z = -600; z <= 600; z += 20) {
    const r = Math.hypot(x, z)
    if (r > 620) continue
    const h = terrainHeight(x, z)
    if (h < 2 || h > 34) continue
    // зазор до флаттенов POI
    let clear = true
    for (const t of TOWNS_LAYOUT) {
      const d = Math.hypot(x - t.x, z - t.z)
      if (d < t.flat + FLAT_SELF) { clear = false; break }
    }
    if (!clear) continue
    // не на асфальте (>= 15 м от оси)
    let roadD = Infinity
    for (const rd of ROAD_AXES) {
      const abx = rd.bx - rd.ax, abz = rd.bz - rd.az
      const L2 = abx * abx + abz * abz || 1e-9
      const t = Math.max(0, Math.min(1, ((x - rd.ax) * abx + (z - rd.az) * abz) / L2))
      const d = Math.hypot(x - (rd.ax + abx * t), z - (rd.az + abz * t))
      if (d < roadD) roadD = d
    }
    if (roadD < 15) continue
    const score = Math.min(h, 30) + Math.min(roadD, 80) * 0.1
    if (!best || score > best.score) best = { x, z, h, score }
    if (ok.length < 14) ok.push(`(${x},${z}) h=${h.toFixed(1)} дорога=${Math.round(roadD)}м r=${Math.round(r)}`)
  }
}
console.log(ok.join('\n'))
console.log('BEST:', best)
