// Поиск места для РАДИОСТАНЦИИ «ГОРИЗОНТ»: холм h>24, подальше от городов
import { terrainHeight, TOWNS_LAYOUT } from '../src/lib/game/world'

let best: { x: number; z: number; h: number; minD: number } | null = null
for (let x = -700; x <= 700; x += 25) {
  for (let z = -700; z <= 700; z += 25) {
    const h = terrainHeight(x, z)
    if (h < 20 || h > 38) continue
    if (Math.hypot(x, z) > 620) continue
    let minD = Infinity
    for (const t of TOWNS_LAYOUT) {
      const d = Math.hypot(x - t.x, z - t.z)
      if (d < minD) minD = d
    }
    if (minD < 200) continue
    if (!best || minD > best.minD) best = { x, z, h, minD }
  }
}
console.log('Лучшее место:', best)
// кандидаты для дороги: расстояния до соседей
if (best) {
  for (const t of TOWNS_LAYOUT) {
    console.log(`  до ${t.name}: ${Math.hypot(best.x - t.x, best.z - t.z).toFixed(0)} м`)
  }
}
