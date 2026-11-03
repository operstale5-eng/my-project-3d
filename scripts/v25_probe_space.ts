import { terrainHeight, TOWNS_LAYOUT } from '../src/lib/game/world'
// кандидаты для новой локации: макс. пустой карман
const cands: [number, number, string][] = [
  [150, -420, 'NNW interior (между Луговым/Дубками/Базой)'],
  [-600, 300, 'запад, между Каменкой и маяком'],
  [620, 320, 'восток, между Железногорском и Портом'],
  [250, -250, 'центр-север'],
  [-150, -420, 'запад-север'],
]
for (const [x, z, label] of cands) {
  let minD = Infinity, nearest = ''
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(t.x - x, t.z - z) - t.radius
    if (d < minD) { minD = d; nearest = t.name }
  }
  const h = terrainHeight(x, z)
  // вариативность рельефа в окрестности
  let mn = 99, mx = -99
  for (let dx = -80; dx <= 80; dx += 20) for (let dz = -80; dz <= 80; dz += 20) {
    const v = terrainHeight(x + dx, z + dz); mn = Math.min(mn, v); mx = Math.max(mx, v)
  }
  console.log(`${label}: (${x},${z}) h=${h.toFixed(1)} рельеф ${mn.toFixed(1)}..${mx.toFixed(1)}, до чужих границ ${minD.toFixed(0)} м (${nearest})`)
}
