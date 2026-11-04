import { terrainHeight } from '../src/lib/game/world'
// детальный рельеф вокруг обсерватории (-150,-420)
const cx = -150, cz = -420
console.log('профиль по X (z=-420):')
for (let x = -280; x <= -20; x += 20) console.log(`  x=${x}: h=${terrainHeight(x, cz).toFixed(1)}`)
console.log('профиль по Z (x=-150):')
for (let z = -560; z <= -280; z += 20) console.log(`  z=${z}: h=${terrainHeight(cx, z).toFixed(1)}`)
console.log('радиальный максимум/минимум в круге 90м:')
let mx = -99, mnp = 99
for (let r = 0; r <= 90; r += 6) for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
  const h = terrainHeight(cx + Math.cos(a) * r, cz + Math.sin(a) * r)
  mx = Math.max(mx, h); mnp = Math.min(mnp, h)
}
console.log(`  ${mnp.toFixed(1)} .. ${mx.toFixed(1)}`)
