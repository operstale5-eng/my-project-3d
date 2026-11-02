// Диагностика профиля палубы мостов: ищем крутизну > 0.1 м / 0.5 м
import { detectBridges, bridgeDeckY, BRIDGES } from '../src/lib/game/bridges'
import { terrainHeight } from '../src/lib/game/world'

detectBridges()
for (const b of BRIDGES) {
  let maxStep = 0
  let maxAt = 0
  let prev = bridgeDeckY(b, b.x0, b.z0)
  for (let s = 0.5; s <= b.len; s += 0.5) {
    const y = bridgeDeckY(b, b.x0 + b.ux * s, b.z0 + b.uz * s)
    if (Math.abs(y - prev) > maxStep) { maxStep = Math.abs(y - prev); maxAt = s }
    prev = y
  }
  const slope = (maxStep / 0.5 * 100).toFixed(1)
  console.log(`${b.name.padEnd(22)} len=${b.len.toFixed(0).padStart(4)} ramp=${b.rampLen.toFixed(0)} deckY=${b.deckY.toFixed(1)} h0=${b.h0.toFixed(1)} h1=${b.h1.toFixed(1)} maxStep=${maxStep.toFixed(3)}@${maxAt.toFixed(1)} (${slope}%)`)
  if (maxStep > 0.1) {
    // распечатать профиль вокруг проблемного места
    console.log('  узлы вокруг:')
    const i = Math.floor(maxAt / b.nodeStep - 0.5)
    for (let k = Math.max(0, i - 4); k <= Math.min(b.nodes.length - 1, i + 4); k++) {
      const s = (k + 0.5) * b.nodeStep
      const t = terrainHeight(b.x0 + b.ux * s, b.z0 + b.uz * s)
      console.log(`    node[${k}] s=${s.toFixed(1)} y=${b.nodes[k].toFixed(2)} terrain=${t.toFixed(2)} ${t > b.nodes[k] ? '<<< TERRAIN ABOVE' : ''}`)
    }
  }
}
