// v56: зонд рельефа для подъездной грунтовки к пирсу ГЭС + острова
import { terrainHeight, waterSurfaceAt, RESERVOIR, GES } from '../src/lib/game/world'

console.log('--- Р-1 (Каменка→Центральный) около озера ---')
for (const t of [0.74, 0.76, 0.78, 0.80]) {
  const x = -520 + 520 * t, z = 480 - 480 * t
  console.log(`t=${t} (${x.toFixed(0)},${z.toFixed(0)}) h=${terrainHeight(x, z).toFixed(2)} ws=${waterSurfaceAt(x, z)}`)
}
console.log('--- кандидат подъезда: от Р-1 к пирсу (-96,133) ---')
const path: [number, number][] = [
  [-118, 102], [-113, 107], [-109, 112], [-105, 117], [-101, 122], [-98, 127], [-96, 131],
]
for (const [x, z] of path) {
  console.log(`(${x},${z}) h=${terrainHeight(x, z).toFixed(2)} ws=${waterSurfaceAt(x, z)}`)
}
console.log('--- поперечный профиль северного берега (x=-100) ---')
for (const z of [100, 105, 110, 115, 120, 124, 128, 132, 136, 140, 150, 164]) {
  console.log(`z=${z} h=${terrainHeight(-100, z).toFixed(2)} ws=${waterSurfaceAt(-100, z)}`)
}
console.log('--- центр озера / будущий остров ---')
for (const [x, z] of [[-104, 164], [-104, 156], [-104, 172], [-110, 164], [-98, 164], [-104, 148], [-104, 180]]) {
  console.log(`(${x},${z}) h=${terrainHeight(x, z).toFixed(2)} ws=${waterSurfaceAt(x, z)}`)
}
console.log('--- место вёсельной лодки (запад пирса) ---')
for (const [x, z] of [[-98.7, 137.6], [-99, 136], [-98, 139]]) {
  console.log(`(${x},${z}) h=${terrainHeight(x, z).toFixed(2)} ws=${waterSurfaceAt(x, z)}`)
}
console.log('--- рыбный спот: заброс с пирса (yaw≈0 → +Z) ---')
console.log(`castTo (−96.5, 144.7) h=${terrainHeight(-96.5, 144.7).toFixed(2)} ws=${waterSurfaceAt(-96.5, 144.7)}`)
console.log('--- остров, точка спота рыбалки (запад) ---')
console.log(`(−110,164) h=${terrainHeight(-110, 164).toFixed(2)} ws=${waterSurfaceAt(-110, 164)}`)
console.log(`castTo (−117.5,164) h=${terrainHeight(-117.5, 164).toFixed(2)} ws=${waterSurfaceAt(-117.5, 164)}`)
