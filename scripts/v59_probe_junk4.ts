import { terrainHeight, waterSurfaceAt, TOWNS_LAYOUT } from '../src/lib/game/world'
const cands: [number, number][] = [
  [250, -520], [280, -530], [300, -500], [230, -540], [260, -480],
  [300, -450], [320, -430], [220, -500], [270, -450], [310, -480],
  [180, -520], [200, -560], [240, -560],
]
for (const [x, z] of cands) {
  const h = terrainHeight(x, z), ws = waterSurfaceAt(x, z)
  let minGap = 1e9, who = ''
  for (const t of TOWNS_LAYOUT) {
    const g = Math.hypot(t.x - x, t.z - z) - t.flat
    if (g < minGap) { minGap = g; who = t.name }
  }
  console.log(`(${x},${z}) h=${h.toFixed(1)} ws=${ws === null ? 'сухо' : ws.toFixed(1)} gap=${minGap.toFixed(0)} (${who}) ${h > 3 && ws === null && minGap > 70 ? 'OK' : ''}`)
}
