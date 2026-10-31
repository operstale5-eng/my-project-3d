// Проверка детекции мостов: запускаем реальный bridges.ts через bun
import { BRIDGES, detectBridges, bridgeAt, bridgeDeckY, groundHeight, roadSurfaceY, BOAT_SPOTS } from '../src/lib/game/bridges'
import { terrainHeight } from '../src/lib/game/world'

detectBridges()

console.log(`=== Найдено мостов: ${BRIDGES.length} ===\n`)
for (const b of BRIDGES) {
  const jump = Math.max(...b.nodes.slice(1).map((y, i) => Math.abs(y - b.nodes[i])))
  const minDeck = Math.min(...b.nodes)
  console.log(`${b.name} (${b.route})`)
  console.log(`  ось: (${b.x0.toFixed(0)},${b.z0.toFixed(0)}) → (${b.x1.toFixed(0)},${b.z1.toFixed(0)}), длина ${b.len.toFixed(0)} м`)
  console.log(`  вода: ${b.water0.toFixed(0)}–${b.water1.toFixed(0)} м, палуба deckY=${b.deckY.toFixed(1)}, берега ${b.h0.toFixed(1)}/${b.h1.toFixed(1)}, пандус ${b.rampLen.toFixed(0)} м`)
  console.log(`  узлов: ${b.nodes.length}, макс.скачок ${jump.toFixed(2)} м, мин.палуба ${minDeck.toFixed(2)} м`)
}

// sanity: точки на мостах
console.log('\n=== Санити-проверки ===')
for (const b of BRIDGES) {
  const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2
  const at = bridgeAt(mx, mz)
  const gh = groundHeight(mx, mz)
  const th = terrainHeight(mx, mz)
  const off = bridgeAt(mx + b.px * 30, mz + b.pz * 30) // 30 м сбоку — воды нет моста
  console.log(`${b.name}: центр на мосту=${!!at}, ground=${gh.toFixed(1)} (рельеф там ${th.toFixed(1)}), 30 м сбоку=${!!off}`)
}

// дороги на мосту: непрерывность высот вдоль трассы Р-1
console.log('\n=== Профиль Р-1 вдоль дороги (шаг 7 м) ===')
const b = BRIDGES.find(x => x.route === 'Р-1')!
let prev = -999
let maxStep = 0
for (let s = -14; s <= b.len + 14; s += 7) {
  const x = b.x0 + b.ux * s, z = b.z0 + b.uz * s
  const y = roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06
  if (prev > -900) maxStep = Math.max(maxStep, Math.abs(y - prev))
  prev = y
}
console.log(`максимальный перепад полотна между 7-м сегментами: ${maxStep.toFixed(2)} м`)
console.log(`boat spots: ${BOAT_SPOTS.length}, все в глубокой воде: ${BOAT_SPOTS.every(s => terrainHeight(s.x, s.z) < -1.2)}`)
