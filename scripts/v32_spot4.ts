// v32: разведка-4 — узкие щели между дисками.
import { terrainHeight, isWater, TOWNS_LAYOUT } from '../src/lib/game/world'
import { detectBridges } from '../src/lib/game/bridges'

detectBridges()

const CANDS: [number, number, number, string][] = [
  [-40, -330, 45, 'центр-юг (Щит/Луговое/Зенит)'],
  [495, -255, 45, 'СВ коридор (Дубки/Аэродром)'],
  [-300, 520, 45, 'юг (Каменка↔Тюрьма)'],
  [-280, 480, 45, 'юг-2'],
  [-320, 490, 45, 'юг-3'],
  [-80, -330, 45, 'центр-юг-2'],
]

for (const [cx, cz, flat, label] of CANDS) {
  console.log(`\n=== (${cx},${cz}) flat=${flat} — ${label} ===`)
  let hmin = 99, hmax = -99, wet = 0, n = 0
  for (let dx = -38; dx <= 38; dx += 4) {
    for (let dz = -38; dz <= 38; dz += 4) {
      const h = terrainHeight(cx + dx, cz + dz)
      hmin = Math.min(hmin, h); hmax = Math.max(hmax, h)
      if (isWater(cx + dx, cz + dz)) wet++
      n++
    }
  }
  console.log(`  рельеф ±38м: h ${hmin.toFixed(1)}..${hmax.toFixed(1)}, мокрых ${wet}/${n}`)
  let bad = false
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(t.x - cx, t.z - cz)
    if (d < t.flat + flat) { console.log(`  ⚠ ${t.name}: ${d.toFixed(0)} < ${t.flat + flat}`); bad = true }
  }
  if (!bad) console.log(`  диски: ЧИСТО`)
}
