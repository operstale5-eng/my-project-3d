// ============================================================
// v34 «ПОДКОП»: разведка рельефа вокруг тюрьмы «ЮЖНАЯ» ИТК-9.
// Цель: куда копать тоннель от двора (вход-шахта за корпусом
// камер) и где портал наружу. Критерии:
//  1) вдоль всего подземного хода terrainHeight ≥ потолка+0.4
//     (потолок = floorY 3.0 + 2.3 = 5.3) — кроме устья;
//  2) у устья — естественный склон 3.5..7 м (портал-«копанка»
//     или шахта-выход с приставной лестницей);
//  3) не задеть флаттен-диски других городов/площадок.
// Запуск: bun scripts/v34_probe.ts
// ============================================================
import { terrainHeight, TOWNS_LAYOUT } from '../src/lib/game/world'

const PX = -60, PZ = 620   // центр тюрьмы (плац)

console.log('=== А. КОЛЬЦО высот вокруг тюрьмы (r 78..134, шаг 15°) ===')
console.log('углы: 0°=север(-z), 90°=восток(+x), 180°=юг(+z), 270°=запад(-x)')
for (let a = 0; a < 360; a += 15) {
  const rad = (a * Math.PI) / 180
  const parts: string[] = []
  for (let r = 78; r <= 134; r += 8) {
    const x = PX + Math.sin(rad) * r
    const z = PZ + Math.cos(rad) * r
    parts.push(`r${r}:${terrainHeight(x, z).toFixed(1)}`)
  }
  console.log(`${String(a).padStart(3)}° ${parts.join('  ')}`)
}

console.log('\n=== Б. ЮГ: профиль вдоль x=-60 (z 640..712, шаг 4) ===')
for (let z = 640; z <= 712; z += 4) {
  const h = terrainHeight(PX, z)
  const d = Math.hypot(PX + 0 - PX, z - PZ)
  console.log(`z=${z}  d=${d.toFixed(0)}  h=${h.toFixed(2)}  ${h < 5.7 ? (h < 3.4 ? '<<< НИЖЕ ПОЛА' : '<<< НИЖЕ ПОТОЛКА') : ''}`)
}

console.log('\n=== В. ВОСТОК: профиль вдоль z=620 (x -30..+60, шаг 4) ===')
for (let x = -30; x <= 60; x += 4) {
  const h = terrainHeight(x, PZ)
  console.log(`x=${x}  h=${h.toFixed(2)}  ${h < 5.7 ? (h < 3.4 ? '<<< НИЖЕ ПОЛА' : '<<< НИЖЕ ПОТОЛКА') : ''}`)
}

console.log('\n=== Г. ВОСТОК-ЮГ (диагональ 135°): профиль (шаг 4, r 78..120) ===')
{
  const rad = Math.PI * 0.75 // юго-восток
  for (let r = 78; r <= 120; r += 4) {
    const x = PX + Math.sin(rad) * r, z = PZ + Math.cos(rad) * r
    console.log(`r=${r}  (${x.toFixed(0)},${z.toFixed(0)})  h=${terrainHeight(x, z).toFixed(2)}`)
  }
}

console.log('\n=== Д. ЗАПАД: профиль вдоль z=620 (x -132..-56, шаг 4) ===')
for (let x = -132; x <= -56; x += 4) {
  const h = terrainHeight(x, PZ)
  console.log(`x=${x}  h=${h.toFixed(2)}  ${h < 5.7 ? (h < 3.4 ? '<<< НИЖЕ ПОЛА' : '<<< НИЖЕ ПОТОЛКА') : ''}`)
}

console.log('\n=== Е. ФЛАТТЕН-ДИСКИ поблизости (r диска+бленд от тюрьмы) ===')
for (const t of TOWNS_LAYOUT) {
  const d = Math.hypot(t.x - PX, t.z - PZ)
  if (d < 400) console.log(`${t.name.padEnd(24)} d=${d.toFixed(0)}  flat=${t.flat}  baseH=${t.baseH}  radius=${t.radius}`)
}

console.log('\n=== Ж. ЗАНАНДРОШЕННОСТЬ: чекер «коридор x=const, z от стены до r» ===')
// коридор строго на юг от шахты (двор, локальный x=0 → глобальный x=-60)
for (const [name, cx] of [['юг x=-60', -60], ['юг x=-52', -52], ['юг x=-68', -68]] as [string, number][]) {
  let firstBad = -1
  for (let z = PZ + 18; z <= PZ + 100; z += 2) {
    if (terrainHeight(cx, z) < 5.7) { firstBad = z; break }
  }
  console.log(`${name}: потолок 5.3 вскрывается на z=${firstBad} (локально ${firstBad - PZ})`)
}
