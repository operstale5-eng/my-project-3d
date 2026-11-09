import { RAILWAY, RAIL_LEN, terrainHeight, waterSurfaceAt } from '../src/lib/game/world'
const { sx, sz } = RAILWAY
const ex = 92, ez = 283
const rlen = Math.hypot(ex - sx, ez - sz)
const rux = (ex - sx) / rlen, ruz = (ez - sz) / rlen
const rpx = -ruz, rpz = rux
console.log('RAILWAY sx/sz:', sx, sz, 'len', rlen.toFixed(1), 'RAIL_LEN', RAIL_LEN)
// где начинается вода по оси
let firstWater = -1
for (let s = 150; s <= 212; s += 1) {
  const x = sx + rux * s, z = sz + ruz * s
  if (waterSurfaceAt(x, z) !== null) { firstWater = s; break }
}
console.log('первая вода по оси: s =', firstWater)
// высоты вдоль предполагаемого запасного пути (s 22..60, офсет 4.6)
for (let s = 22; s <= 60; s += 4) {
  const x = sx + rux * s + rpx * 4.6, z = sz + ruz * s + rpz * 4.6
  console.log(`siding s=${s}: x=${x.toFixed(1)} z=${z.toFixed(1)} h=${terrainHeight(x, z).toFixed(2)} ws=${waterSurfaceAt(x, z)}`)
}
// ось в этих местах
for (let s = 22; s <= 60; s += 8) {
  const x = sx + rux * s, z = sz + ruz * s
  console.log(`main s=${s}: h=${terrainHeight(x, z).toFixed(2)} ws=${waterSurfaceAt(x, z)}`)
}
// дистанция от вагонов (офсет 4.6) до водокачки (sx+16, sz-32)
const tw = { x: sx + 16, z: sz - 32 }
for (const s of [38, 42.4, 46.8]) {
  const x = sx + rux * s + rpx * 4.6, z = sz + ruz * s + rpz * 4.6
  console.log(`вагон s=${s} до водокачки: ${Math.hypot(x - tw.x, z - tw.z).toFixed(1)} м`)
}
