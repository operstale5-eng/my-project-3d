// ============================================================
// v52_probe_zip3.ts — ФИНАЛЬНАЯ трасса «СТРЕЛА» (v52):
// башня P(11,10.5) на плато МЕТЕО → посадка ЛУГОВОЕ-СВ.
// Проверки: клиренс троса над рельефом, дороги у посадки,
// пересечения трассы с полотнами (трос выше ≥ 5 м).
// Запуск: npx tsx scripts/v52_probe_zip3.ts
// ============================================================
import { METEO, terrainHeight, ROAD_LINKS, TOWNS_LAYOUT } from '../src/lib/game/world'

const A = { x: METEO.x + 11, z: METEO.z + 10.5, y: METEO.baseH + 6.0 }
const B = { x: -152, z: -188, y: terrainHeight(-152, -188) + 1.7 }
const SAG = 1.4
const cableY = (t: number) => A.y + (B.y - A.y) * t - SAG * Math.sin(Math.PI * t)

console.log(`A(башня)=(${A.x},${A.z}) y=${A.y}  B(финиш)=(${B.x},${B.z}) y=${B.y}`)
const L = Math.hypot(B.x - A.x, B.z - A.z)
console.log(`длина ${L.toFixed(0)} м, уклон ${((A.y - B.y) / L * 100).toFixed(1)}%`)

let minClr = Infinity, minAt = ''
for (let i = 3; i < 55; i++) {
  const t = i / 60
  const x = A.x + (B.x - A.x) * t
  const z = A.z + (B.z - A.z) * t
  const clr = cableY(t) - terrainHeight(x, z)
  if (clr < minClr) { minClr = clr; minAt = `t=${t.toFixed(2)} (${x.toFixed(0)},${z.toFixed(0)})` }
}
console.log(`мин. клиренс троса по трассе (t 0.02..0.98): ${minClr.toFixed(1)} м @ ${minAt} → ноги(−1.45): ${(minClr - 1.45).toFixed(1)} м`)

// дороги: расстояние от посадки + пересечения трассы
const segDist = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
  const abx = bx - ax, abz = bz - az
  const L2 = abx * abx + abz * abz
  let t = ((px - ax) * abx + (pz - az) * abz) / L2
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t))
}
let roadNearLanding = Infinity, roadName = ''
let crossings = 0
const segs = ROAD_LINKS.map(([ia, ib], i) => ({
  name: `Р${i}`,
  ax: TOWNS_LAYOUT[ia].x, az: TOWNS_LAYOUT[ia].z,
  bx: TOWNS_LAYOUT[ib].x, bz: TOWNS_LAYOUT[ib].z,
}))
for (const r of segs) {
  const dLand = segDist(B.x, B.z, r.ax, r.az, r.bx, r.bz)
  if (dLand < roadNearLanding) { roadNearLanding = dLand; roadName = r.name }
  // пересечение линии трассы с дорогой: мин. расстояние между отрезками
  for (let i = 0; i <= 20; i++) {
    const t = i / 20
    const x = A.x + (B.x - A.x) * t
    const z = A.z + (B.z - A.z) * t
    const d = segDist(x, z, r.ax, r.az, r.bx, r.bz)
    if (d < 4.2) {
      crossings++
      console.log(`  пересечение с ${r.name} @ t=${t.toFixed(2)} (${x.toFixed(0)},${z.toFixed(0)}) — клиренс троса ${(cableY(t) - terrainHeight(x, z)).toFixed(1)} м`)
      break
    }
  }
}
console.log(`посадка: до ближайшего полотна (${roadName}) ${roadNearLanding.toFixed(0)} м; пересечений трассы с дорогами: ${crossings}`)

// ровность посадки r=5 и высота
const gy = terrainHeight(B.x, B.z)
let spread = 0
for (let a = 0; a < 8; a++) spread = Math.max(spread, Math.abs(terrainHeight(B.x + Math.cos(a * Math.PI / 4) * 5, B.z + Math.sin(a * Math.PI / 4) * 5) - gy))
console.log(`посадка Y=${gy.toFixed(2)}, разброс r5=${spread.toFixed(2)}`)
