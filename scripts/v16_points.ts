// ============================================================
// v16: вычислить контрольные точки для живого аудита —
// ось каждого моста и здания с лестницами (2 этаж).
// Запуск: bun scripts/v16_points.ts
// ============================================================
import { generateTowns, terrainHeight } from '../src/lib/game/world'
import { detectBridges, BRIDGES } from '../src/lib/game/bridges'

generateTowns()
detectBridges()

console.log('=== МОСТЫ ===')
for (const b of BRIDGES) {
  // точки: въезд, 25%, середина, 75%, выезд (вдоль оси, центр палубы)
  const pts: [number, number, number][] = []
  for (const f of [0.02, 0.25, 0.5, 0.75, 0.98]) {
    const s = b.len * f
    pts.push([b.x0 + b.ux * s, b.z0 + b.uz * s, s])
  }
  console.log(`${b.name} [${b.route}] len=${b.len.toFixed(0)} deckY=${b.deckY.toFixed(2)} h0=${b.h0.toFixed(2)} h1=${b.h1.toFixed(2)} ramp=${b.rampLen.toFixed(0)}`)
  for (const [x, z, s] of pts) console.log(`  s=${s.toFixed(0)} x=${x.toFixed(1)} z=${z.toFixed(1)} terrain=${terrainHeight(x, z).toFixed(2)}`)
}

console.log('\n=== ЗДАНИЯ С 2 ЭТАЖОМ (первые 8) ===')
const towns = generateTowns()
let n = 0
for (const t of towns) {
  for (const b of t.buildings) {
    if (b.type !== 'twostory' && b.type !== 'townhouse') continue
    const baseY = terrainHeight(b.cx, b.cz)
    // лестница: stairX = cx - w/2 + 0.7, stairZ = cz + d/2 - 0.5, подъём на север
    const stairX = b.cx - b.w / 2 + 0.7
    const stairZ = b.cz + b.d / 2 - 0.5
    console.log(`${t.name} ${b.type} cx=${b.cx.toFixed(1)} cz=${b.cz.toFixed(1)} w=${b.w.toFixed(1)} d=${b.d.toFixed(1)} baseY=${baseY.toFixed(2)} лестница=(${stairX.toFixed(1)}, ${stairZ.toFixed(1)}) дверь=${b.doorSide}`)
    if (++n >= 8) break
  }
  if (n >= 8) break
}

console.log('\n=== ГАЗСТАНЦИЯ/ПРОМЗОНЫ (кандидаты для взрывных бочек) ===')
for (const t of towns) {
  console.log(`${t.name} kind=${t.kind} x=${t.x} z=${t.z} radius=${t.radius} buildings=${t.buildings.length}`)
}
