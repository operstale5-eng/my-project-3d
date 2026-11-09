import { terrainHeight, waterSurfaceAt } from '../src/lib/game/world'
const cand: [string, number, number][] = [
  ['Метео — у забора', 250, -300],
  ['Метео — тропинка', 235, -330],
  ['ГЭС — гребень у лестницы', -128, 195],
  ['ГЭС — верх western', -132, 205],
  ['ГЭС — двор Зала', -90, 200],
  ['Порт ЗАТОН — у складов', 540, 80],
  ['Дубки — центр', 430, -425],
]
for (const [n, x, z] of cand) {
  const h = terrainHeight(x, z)
  const ws = waterSurfaceAt(x, z)
  console.log(`${n}: (${x},${z}) h=${h.toFixed(2)} ws=${ws === null ? 'сухо' : ws.toFixed(2)} ${h > 1.5 && ws === null ? 'OK' : 'FAIL'}`)
}
