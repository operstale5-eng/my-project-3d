// v59: точки спавна велосипедов — рельеф/вода/сухость
import { terrainHeight, waterSurfaceAt } from '../src/lib/game/world'
const cand: [string, number, number][] = [
  ['Парк ЛУЧ — у входа (юг)', 120, 535],
  ['Парк ЛУЧ — аллея запад', 88, 492],
  ['Парк ЛУЧ — у тира', 148, 470],
  ['Каменка — у дороги', -540, 462],
  ['Каменка — центр', -520, 470],
  ['Санаторий — променад', 160, 205],
  ['Санаторий — у дач', 125, 160],
  ['Разъезд — вокзал юг', -60, 442],
  ['Метеостанция — у домика', 320, -345],
  ['ГЭС — у машинного зала', -84, 218],
]
for (const [n, x, z] of cand) {
  const h = terrainHeight(x, z)
  const ws = waterSurfaceAt(x, z)
  console.log(`${n}: (${x},${z}) h=${h.toFixed(2)} ws=${ws === null ? 'сухо' : ws.toFixed(2)} ${h > 1.5 && ws === null ? 'OK' : 'FAIL'}`)
}
