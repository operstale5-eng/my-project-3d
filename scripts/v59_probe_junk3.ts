import { terrainHeight, waterSurfaceAt, TOWNS_LAYOUT } from '../src/lib/game/world'
const cands: [number, number][] = [
  [350, -60], [330, -90], [370, -40], [320, -110], [350, -100],
  [300, -70], [380, -20], [310, -130], [330, -45], [290, -100],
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
