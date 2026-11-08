import { terrainHeight, TOWNS_LAYOUT } from '../src/lib/game/world'
// грубая карта суши/воды/высот: шаг 80 м
const N = 21
let out = ''
for (let iz = 0; iz < N; iz++) {
  const z = -800 + iz * 80
  let row = ''
  for (let ix = 0; ix < N; ix++) {
    const x = -800 + ix * 80
    const h = terrainHeight(x, z)
    const r = Math.hypot(x, z)
    if (r > 730) { row += '  '; continue }
    row += h < 0.2 ? '~~' : h < 8 ? '. ' : h < 20 ? '+ ' : h < 32 ? '# ' : '^ '
  }
  out += row + '\n'
}
console.log(out)
// подписи POI на сетке
for (const t of TOWNS_LAYOUT) {
  const ix = Math.round((t.x + 800) / 80), iz = Math.round((t.z + 800) / 80)
  console.log(`${t.kind.padEnd(12)} (${String(t.x).padStart(4)},${String(t.z).padStart(4)}) сетка [${ix},${iz}] h=${terrainHeight(t.x, t.z).toFixed(1)}`)
}
