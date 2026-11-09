import { terrainHeight, waterSurfaceAt, TOWNS_LAYOUT } from '../src/lib/game/world'
for (const [x, z] of [[-560, 135], [-555, 142], [-565, 128], [-550, 150], [-570, 145]]) {
  let ok = true, who = ''
  for (const t of TOWNS_LAYOUT) {
    if (Math.hypot(t.x - x, t.z - z) < t.radius + 30) { ok = false; who = t.name; break }
  }
  const h = terrainHeight(x, z), ws = waterSurfaceAt(x, z)
  console.log(`(${x},${z}) h=${h.toFixed(1)} ws=${ws === null ? 'сухо' : ws.toFixed(1)} вне r+30: ${ok} ${who}`)
}
