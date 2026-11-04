// v31: скан побережья по кругу — ищем сухие площадки 120×120
// для тюрьмы (вдали от локаций и их flat-дисков).
import { terrainHeight, isWater, TOWNS_LAYOUT } from '../src/lib/game/world'
import { detectBridges } from '../src/lib/game/bridges'

detectBridges()

const found: { x: number; z: number; hmin: number; hmax: number }[] = []
for (let angDeg = 0; angDeg < 360; angDeg += 4) {
  const a = angDeg * Math.PI / 180
  for (const r of [560, 590, 620]) {
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    // центр на суше?
    if (isWater(x, z)) continue
    // квадрат ±55 м: сухо?
    let wet = 0, hmin = 99, hmax = -99, n = 0
    for (let dx = -55; dx <= 55; dx += 11) {
      for (let dz = -55; dz <= 55; dz += 11) {
        const h = terrainHeight(x + dx, z + dz)
        hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); n++
        if (isWater(x + dx, z + dz)) wet++
      }
    }
    if (wet === 0) {
      // расстояние до flat-дисков локаций (flat), а не до центров
      const dFlat = TOWNS_LAYOUT.map(t => Math.hypot(t.x - x, t.z - z) - t.flat)
      const minDFlat = Math.min(...dFlat)
      found.push({ x: Math.round(x), z: Math.round(z), hmin, hmax })
      const near = TOWNS_LAYOUT
        .map((t, i) => ({ name: t.name, d: Math.hypot(t.x - x, t.z - z) }))
        .sort((p, q) => p.d - q.d).slice(0, 2)
        .map(t => `${t.name}=${t.d.toFixed(0)}`).join(', ')
      console.log(
        `(${Math.round(x)},${Math.round(z)}) r=${r} угол=${angDeg}° h ${hmin.toFixed(1)}..${hmax.toFixed(1)} Δ=${(hmax - hmin).toFixed(1)} | запас от flat-дисков: ${minDFlat.toFixed(0)}м | ${near}`
      )
    }
  }
}
console.log(`\nитого: ${found.length}`)
