import { terrainHeight, waterSurfaceAt, TOWNS_LAYOUT } from '../src/lib/game/world'
const cands: [number, number][] = [
  [400, -300], [420, -300], [440, -320], [400, -340], [430, -350],
  [460, -300], [380, -280], [410, -270], [450, -260], [370, -320],
  [430, -280], [390, -310], [415, -325], [445, -335],
]
for (const [x, z] of cands) {
  const h = terrainHeight(x, z), ws = waterSurfaceAt(x, z)
  let minGap = 1e9, who = ''
  for (const t of TOWNS_LAYOUT) {
    const g = Math.hypot(t.x - x, t.z - z) - t.flat
    if (g < minGap) { minGap = g; who = t.name }
  }
  console.log(`(${x},${z}) h=${h.toFixed(1)} ws=${ws === null ? 'сухо' : ws.toFixed(1)} gap=${minGap.toFixed(0)} (${who}) ${h > 2 && ws === null && minGap > 70 ? 'OK' : ''}`)
}
