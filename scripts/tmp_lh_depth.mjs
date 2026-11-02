import { createNoise2D } from 'simplex-noise'
const noise2D = createNoise2D(() => 999)
const ISLAND_RADIUS = 900
function terrainHeight(x, z) {
  const dist = Math.sqrt(x * x + z * z)
  const falloff = Math.max(0, 1 - Math.pow(dist / ISLAND_RADIUS, 3))
  let h = 0
  h += noise2D(x * 0.0016, z * 0.0016) * 26
  h += noise2D(x * 0.006 + 100, z * 0.006 + 100) * 7
  h += noise2D(x * 0.02 + 500, z * 0.02 + 500) * 1.6
  h = h * falloff
  h += falloff * 6
  h -= (1 - falloff) * 3.6
  if (h < 2.2 && h > 0) h = Math.min(h, 2.2 * Math.max(0, h / 2.2 + 0.15))
  return h
}
// профиль на запад от мыса (-768,-135)
console.log('запад от мыса:')
for (let d = 0; d <= 90; d += 6) {
  const x = -768 - d, z = -135
  console.log(`  d=${d} (${x},${z}) h=${terrainHeight(x, z).toFixed(1)}`)
}
// и дорога Луговое → Маяк: вода на линии?
const A = { x: -180, z: -160 }, B = { x: -768, z: -135 }
const len = Math.hypot(B.x - A.x, B.z - A.z)
console.log(`дорога Луговое→Маяк: ${len.toFixed(0)} м, профиль:`)
let minH = 99
for (let t = 0; t <= 1.0001; t += 0.05) {
  const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t
  const h = terrainHeight(x, z)
  minH = Math.min(minH, h)
  console.log(`  t=${t.toFixed(2)} (${x.toFixed(0)},${z.toFixed(0)}) h=${h.toFixed(1)}`)
}
console.log('минимум по трассе:', minH.toFixed(1))
