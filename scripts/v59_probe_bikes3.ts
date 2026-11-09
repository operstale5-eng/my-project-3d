import { terrainHeight, waterSurfaceAt } from '../src/lib/game/world'
const cand: [string, number, number][] = [
  ['Метео — у домика', -265, -290],
  ['Метео — тропа ниже', -252, -288],
  ['Метео — площадка', -270, -302],
]
for (const [n, x, z] of cand) {
  const h = terrainHeight(x, z)
  const ws = waterSurfaceAt(x, z)
  console.log(`${n}: (${x},${z}) h=${h.toFixed(2)} ws=${ws === null ? 'сухо' : ws.toFixed(2)} ${h > 1.5 && ws === null ? 'OK' : 'FAIL'}`)
}
