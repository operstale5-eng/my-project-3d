// v31: поиск места под 20-ю локацию (тюрьма) — probing terrain.
// Headless. Запуск: bun scripts/v31_spot.ts
import { terrainHeight, isWater, TOWNS_LAYOUT } from '../src/lib/game/world'
import { detectBridges } from '../src/lib/game/bridges'

detectBridges()

const spots: { name: string; x: number; z: number }[] = [
  { name: 'S-центр побережья', x: -300, z: 500 },
  { name: 'S-центр глубже', x: -280, z: 430 },
  { name: 'SE побережье', x: 560, z: 280 },
  { name: 'SE глубже', x: 520, z: 300 },
  { name: 'NE мыс', x: 250, z: -650 },
  { name: 'NE мыс 2', x: 380, z: -560 },
  { name: 'SW побережье', x: -600, z: 250 },
  { name: 'SW глубже', x: -560, z: 200 },
  { name: 'E-юг', x: 620, z: 200 },
  { name: 'S-запад', x: -420, z: 420 },
]

for (const s of spots) {
  // высоты в квадрате 140x140 (габарит тюрьмы со стенами)
  let hmin = 99, hmax = -99, wet = 0, n = 0
  for (let dx = -70; dx <= 70; dx += 14) {
    for (let dz = -70; dz <= 70; dz += 14) {
      const x = s.x + dx, z = s.z + dz
      const h = terrainHeight(x, z)
      hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); n++
      if (isWater(x, z)) wet++
    }
  }
  // ближайшие локации
  const near = TOWNS_LAYOUT
    .map((t, i) => ({ i, name: t.name, d: Math.hypot(t.x - s.x, t.z - s.z) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map(t => `${t.name}=${t.d.toFixed(0)}м`)
    .join(', ')
  const r = Math.hypot(s.x, s.z)
  console.log(
    `${s.name.padEnd(18)} (${s.x},${s.z}) r=${r.toFixed(0)} | h ${hmin.toFixed(1)}..${hmax.toFixed(1)} Δ=${(hmax - hmin).toFixed(1)} | мокрых=${wet}/${n} | рядом: ${near}`
  )
}
