import { terrainHeight, TOWNS_LAYOUT } from '../src/lib/game/world'
const cands: [number, number][] = [[60, 560], [80, 570], [40, 580], [90, 540], [-30, 590], [60, 545]]
for (const [x, z] of cands) {
  const h = terrainHeight(x, z)
  const tower = Math.hypot(x - 0, z - 500)
  let bad = ''
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(x - t.x, z - t.z)
    if (d < t.radius + 25 + 9) bad += ` ${t.name}=${Math.round(d)}(нужно≥${t.radius + 34})`
  }
  // сухо ±12?
  let dry = true
  for (let dx = -12; dx <= 12; dx += 6) for (let dz = -12; dz <= 12; dz += 6) if (terrainHeight(x + dx, z + dz) < 2) dry = false
  console.log(`(${x},${z}) h=${h.toFixed(1)} вышка3=${Math.round(tower)} м сухо±12=${dry}${bad ? ' | КОНФЛИКТ:' + bad : ' | чисто'}`)
}
