import { terrainHeight, waterSurfaceAt, TOWNS_LAYOUT } from '../src/lib/game/world'
// ищем все сухие площадки с зазором ≥70 м от чужих флаттенов, сгруппированные
const hits: string[] = []
for (let x = -720; x <= 720; x += 40) {
  for (let z = -720; z <= 720; z += 40) {
    const h = terrainHeight(x, z), ws = waterSurfaceAt(x, z)
    if (ws !== null || h < 4) continue
    let minGap = 1e9, who = ''
    for (const t of TOWNS_LAYOUT) {
      const g = Math.hypot(t.x - x, t.z - z) - t.flat
      if (g < minGap) { minGap = g; who = t.name }
    }
    if (minGap >= 70) hits.push(`(${x},${z}) h=${h.toFixed(0)} gap=${minGap.toFixed(0)} (${who})`)
  }
}
// грубая кластеризация: печатаем только каждое 4-е, чтобы не захламлить
for (const h of hits) console.log(h)
console.log('total cells:', hits.length)
