// v31: детальный поиск площадки под тюрьму — сетка по SE сектору.
import { terrainHeight, isWater, TOWNS_LAYOUT } from '../src/lib/game/world'
import { detectBridges } from '../src/lib/game/bridges'

detectBridges()

// ищем сухой квадрат ~130×130 с малым Δh
const cands: { x: number; z: number }[] = []
for (let x = 440; x <= 600; x += 20) {
  for (let z = 180; z <= 380; z += 20) {
    let hmin = 99, hmax = -99, wet = 0, n = 0
    for (let dx = -60; dx <= 60; dx += 12) {
      for (let dz = -60; dz <= 60; dz += 12) {
        const h = terrainHeight(x + dx, z + dz)
        hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); n++
        if (isWater(x + dx, z + dz)) wet++
      }
    }
    if (wet === 0 && hmax - hmin < 9) {
      cands.push({ x, z })
      console.log(`OK  (${x},${z}) h ${hmin.toFixed(1)}..${hmax.toFixed(1)} Δ=${(hmax - hmin).toFixed(1)}`)
    }
  }
}
console.log(`\nитого кандидатов: ${cands.length}`)
// для каждого — расстояния до всех локаций (мин 2)
for (const c of cands) {
  const near = TOWNS_LAYOUT
    .map(t => ({ name: t.name, d: Math.hypot(t.x - c.x, t.z - c.z) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map(t => `${t.name}=${t.d.toFixed(0)}`)
    .join(', ')
  console.log(`(${c.x},${c.z}): ${near}`)
}
