// v32: разведка-2 — ЮВ угол и север.
import { terrainHeight, isWater, TOWNS_LAYOUT } from '../src/lib/game/world'
import { detectBridges } from '../src/lib/game/bridges'

detectBridges()

const CANDS: [number, number, string][] = [
  [200, 560, 'ЮВ угол'],
  [230, 540, 'ЮВ угол-2'],
  [240, -520, 'сев. побережье (Ветропарк/Дубки)'],
  [180, -540, 'сев. побережье-2'],
  [100, -620, 'крайний север'],
]

for (const [cx, cz, label] of CANDS) {
  console.log(`\n=== (${cx},${cz}) — ${label} ===`)
  let hmin = 99, hmax = -99, wet = 0, n = 0
  for (let dx = -45; dx <= 45; dx += 5) {
    for (let dz = -45; dz <= 45; dz += 5) {
      const h = terrainHeight(cx + dx, cz + dz)
      hmin = Math.min(hmin, h); hmax = Math.max(hmax, h)
      if (isWater(cx + dx, cz + dz)) wet++
      n++
    }
  }
  console.log(`  рельеф ±45м: h ${hmin.toFixed(1)}..${hmax.toFixed(1)}, мокрых ${wet}/${n}`)
  for (const r of [80, 120]) {
    let w = 0
    for (let i = 0; i < 16; i++) {
      if (isWater(cx + Math.cos(i / 16 * 6.283) * r, cz + Math.sin(i / 16 * 6.283) * r)) w++
    }
    console.log(`  вода в ${r}м: ${w}/16`)
  }
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(t.x - cx, t.z - cz)
    if (d < t.flat + 85) console.log(`  ⚠ ${t.name}: ${d.toFixed(0)} м (нужно ≥ ${t.flat + 60})`)
  }
}
