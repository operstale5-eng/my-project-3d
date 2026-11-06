import { terrainHeight } from '../src/lib/game/world'
// чистая КРИВИЗНА полотна: |h(mid) - (h(a)+h(b))/2| на периметрах
const perims: [string, number, number, number, number][] = [
  ['база', 60, -140, 95, 6], ['база3', 60, -140, 95, 3], ['ферма', 40, 180, 52, 3],
]
for (const [n, cx, cz, R, step] of perims) {
  let worst = 0, wx = 0, wz = 0
  for (let side = 0; side < 4; side++) {
    for (let s = -R; s < R; s += step) {
      const horiz = side === 0 || side === 2
      const a = horiz ? [cx + s, cz + (side === 0 ? -R : R)] : [cx + (side === 1 ? R : -R), cz + s]
      const b = horiz ? [cx + s + step, cz + (side === 0 ? -R : R)] : [cx + (side === 1 ? R : -R), cz + s + step]
      const ha = terrainHeight(a[0], a[1]), hb = terrainHeight(b[0], b[1])
      const hm = terrainHeight((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      const c = Math.abs(hm - (ha + hb) / 2)
      if (c > worst) { worst = c; wx = a[0]; wz = a[1] }
    }
  }
  console.log(`${n} (шаг ${step}): макс. кривизна = ${worst.toFixed(3)} м @ (${wx},${wz})`)
}
