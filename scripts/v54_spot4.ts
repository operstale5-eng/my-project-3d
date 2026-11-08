import { terrainHeight, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'
const FLAT_SELF = 55
const res: { x: number; z: number; h: number; roadD: number }[] = []
for (let x = -620; x <= 620; x += 20) {
  for (let z = -620; z <= 620; z += 20) {
    const r = Math.hypot(x, z)
    if (r > 620) continue
    const h = terrainHeight(x, z)
    if (h < 4 || h > 33) continue
    let clear = true
    for (const t of TOWNS_LAYOUT) {
      if (Math.hypot(x - t.x, z - t.z) < t.flat + FLAT_SELF) { clear = false; break }
    }
    if (!clear) continue
    let roadD = Infinity
    for (const rd of ROAD_AXES) {
      const abx = rd.bx - rd.ax, abz = rd.bz - rd.az
      const L2 = abx * abx + abz * abz || 1e-9
      const t = Math.max(0, Math.min(1, ((x - rd.ax) * abx + (z - rd.az) * abz) / L2))
      const d = Math.hypot(x - (rd.ax + abx * t), z - (rd.az + abz * t))
      if (d < roadD) roadD = d
    }
    if (roadD < 15) continue
    res.push({ x, z, h, roadD })
  }
}
// кластеризуем грубо: уникальные по 60м
const seen = new Set<string>()
for (const p of res.sort((a, b) => b.h - a.h)) {
  const k = `${Math.round(p.x / 60)}_${Math.round(p.z / 60)}`
  if (seen.has(k)) continue
  seen.add(k)
  console.log(`(${p.x},${p.z}) h=${p.h.toFixed(1)} дорога=${Math.round(p.roadD)}м`)
  if (seen.size > 25) break
}
