// v59: зонд площадки под СВАЛКУ «ОТВАЛ» — рельеф/вода/изоляция флаттенов
import { terrainHeight, waterSurfaceAt, TOWNS_LAYOUT } from '../src/lib/game/world'
const C = { x: 350, z: -220 }
console.log('--- площадка ---')
for (const [dx, dz] of [[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30], [40, 40], [-40, -40], [50, -20]]) {
  const x = C.x + dx, z = C.z + dz
  const h = terrainHeight(x, z), ws = waterSurfaceAt(x, z)
  console.log(`(${x},${z}) h=${h.toFixed(2)} ws=${ws === null ? 'сухо' : ws.toFixed(2)}`)
}
console.log('--- изоляция флаттенов (до краёв дисков) ---')
for (const t of TOWNS_LAYOUT) {
  const d = Math.hypot(t.x - C.x, t.z - C.z)
  const gap = d - t.flat
  console.log(`${t.name}: dist=${d.toFixed(0)} flat=${t.flat} зазор=${gap.toFixed(0)} ${gap >= 75 ? 'OK' : 'МАЛО'}`)
}
