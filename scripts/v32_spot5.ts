// v32: точная площадка церкви (-30,-360) — высота, вода, бленд.
import { terrainHeight, isWater, TOWNS_LAYOUT } from '../src/lib/game/world'
import { detectBridges } from '../src/lib/game/bridges'

detectBridges()

const cx = -30, cz = -360
console.log('высота в центре:', terrainHeight(cx, cz).toFixed(2))
// рельеф по крестовине
for (const [dx, dz] of [[0, 0], [-40, 0], [40, 0], [0, -40], [0, 40], [-40, -40], [40, 40], [0, -60], [0, -80]]) {
  console.log(`  (${cx + dx},${cz + dz}): h=${terrainHeight(cx + dx, cz + dz).toFixed(1)} water=${isWater(cx + dx, cz + dz)}`)
}
// вода по направлениям (север = -Z? проверим юг/север)
let wN = 0, wS = 0
for (let r = 40; r <= 120; r += 10) {
  if (isWater(cx, cz - r)) wN++
  if (isWater(cx, cz + r)) wS++
}
console.log(`вода к СЕВЕРУ (-Z): ${wN}/9 шагов, к ЮГУ (+Z): ${wS}/9`)
// ближайшая вода по всем направлениям
for (const [name, fx, fz] of [['север', 0, -1], ['юг', 0, 1], ['запад', -1, 0], ['восток', 1, 0]] as const) {
  let first = -1
  for (let r = 30; r <= 200; r += 5) {
    if (isWater(cx + fx * r, cz + fz * r)) { first = r; break }
  }
  console.log(`  вода ${name}: ${first < 0 ? 'далее 200 м' : first + ' м'}`)
}
// дистанции flat-дисков (church flat=45)
const FLAT = 45
for (const t of TOWNS_LAYOUT) {
  const d = Math.hypot(t.x - cx, t.z - cz)
  if (d < t.flat + FLAT + 30) console.log(`  ${t.name}: d=${d.toFixed(0)} (нужно ≥ ${t.flat + FLAT}) ${d >= t.flat + FLAT ? '✓' : '✗'}`)
}
// трасса Луговое→церковь: профиль по прямой
const a = TOWNS_LAYOUT[7] // ЛУГОВОЕ
console.log(`\nЛуговое (${a.x},${a.z}) → церковь: ${Math.hypot(a.x - cx, a.z - cz).toFixed(0)} м`)
let wetRoad = 0, hmin = 99, hmax = -99
for (let s = 0; s <= 260; s += 5) {
  const k = s / 260
  const h = terrainHeight(a.x + (cx - a.x) * k, a.z + (cz - a.z) * k)
  hmin = Math.min(hmin, h); hmax = Math.max(hmax, h)
  if (isWater(a.x + (cx - a.x) * k, a.z + (cz - a.z) * k)) wetRoad++
}
console.log(`профиль прямой: h ${hmin.toFixed(1)}..${hmax.toFixed(1)}, мокрых ${wetRoad}/53`)
