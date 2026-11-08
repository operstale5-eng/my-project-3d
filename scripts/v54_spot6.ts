import { terrainHeight, TOWNS_LAYOUT } from '../src/lib/game/world'
const cands: [number, number][] = [[60, 360], [50, 370], [70, 350], [75, 330], [40, 380]]
for (const [x, z] of cands) {
  console.log(`ПАД (${x},${z}): h=${terrainHeight(x, z).toFixed(1)}`)
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(x - t.x, z - t.z)
    if (d < t.flat + 60) console.log(`   ${t.name}: d=${Math.round(d)} flat=${t.flat} baseH=${t.baseH} (запас d-flat=${Math.round(d - t.flat)})`)
  }
}
console.log('\nТрасса грунтовки от Разъезда к (60,360): высоты по точкам')
const path: [number, number][] = [[-44, 412], [-20, 405], [0, 398], [16, 390], [32, 380], [46, 372], [56, 365]]
for (const [x, z] of path) console.log(`  (${x},${z}) h=${terrainHeight(x, z).toFixed(1)}`)
console.log('\nВода рядом с падом:')
for (const [x, z] of [[100, 340], [110, 350], [90, 380], [120, 380], [60, 300], [80, 300]]) {
  console.log(`  (${x},${z}) h=${terrainHeight(x, z).toFixed(1)}`)
}
