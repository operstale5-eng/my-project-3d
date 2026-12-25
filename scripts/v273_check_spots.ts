#!/usr/bin/env node
// v273_check_spots.ts — проверка точек на суше/воде/рельефе
// bun scripts/v273_check_spots.ts
import { terrainHeight, waterSurfaceAt } from '../src/lib/game/world'

const pts: [number, number, string][] = [
  [268, 12, 'отбойник1'],
  [292, 18, 'отбойник2'],
  [316, 24, 'отбойник3'],
  [340, 30, 'отбойник4'],
  [392, 100, 'СТАРЫЙ (вода?)'],
  [465, 172, 'АЗС модель'],
  [176, 173, 'АЗС старая (Санаторий)'],
  [74, 350, 'качалка GLB'],
  [502, 120, 'кран порт'],
  [502, 88, 'башкран'],
  [213, 78, 'радиовышка'],
  [-36, 588, 'вышка тюрьмы'],
  [66, 200, 'дом ЗАРЕЧЬЕ'],
]
for (const [x, z, tag] of pts) {
  const h = terrainHeight(x, z)
  const w = waterSurfaceAt(x, z)
  console.log(`${tag.padEnd(22)} (${x},${z}): h=${h.toFixed(2)} ${w !== null ? 'ВОДА!' : 'суша'}`)
}
