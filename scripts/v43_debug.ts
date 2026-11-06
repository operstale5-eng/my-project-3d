// дебаг: почему рельеф торчит над плитой на Р-9 у (527,40)
import { generateTowns, terrainHeight, ROAD_LINKS, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'
import { roadSurfaceY, detectBridges } from '../src/lib/game/bridges'

generateTowns()
detectBridges(generateTowns())

const roadY = (x: number, z: number) => roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06

// Р-9: Порт(540,100) → Дубки(430,-430)
const a = TOWNS_LAYOUT[9], b = TOWNS_LAYOUT[2]
const len = Math.hypot(b.x - a.x, b.z - a.z)
const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
const px = -uz, pz = ux
console.log(`Р-9 длина=${len.toFixed(1)}, ось из (${a.x},${a.z}) в (${b.x},${b.z})`)

// ищем вдоль дороги кусок 60..90 м от Порта (около z=40)
for (let s = 40; s <= 100; s += 2) {
  const cx = a.x + ux * s, cz = a.z + uz * s
  // плита 14 м: узлы s-7..s+7
  const x0 = a.x + ux * (s - 7), z0 = a.z + uz * (s - 7)
  const x1 = a.x + ux * (s + 7), z1 = a.z + uz * (s + 7)
  const cor: [number, number][] = [
    [x0 - px * 3.5, z0 - pz * 3.5], [x0 + px * 3.5, z0 + pz * 3.5],
    [x1 + px * 3.5, z1 + pz * 3.5], [x1 - px * 3.5, z1 + pz * 3.5],
  ]
  const hs = cor.map(c => roadY(c[0], c[1]))
  // центр плиты
  const terrC = terrainHeight(cx, cz)
  const plateC = (hs[0] + hs[1] + hs[2] + hs[3]) / 4
  if (Math.abs(terrC - plateC) > 0.15 || Math.max(...hs) - Math.min(...hs) > 0.5) {
    console.log(`s=${s}: (${cx.toFixed(1)},${cz.toFixed(1)}) терр=${terrC.toFixed(2)} плита-билин=${plateC.toFixed(2)} Δ=${(terrC - plateC).toFixed(2)}`)
    console.log(`   углы: ${hs.map(h => h.toFixed(2)).join(' ')}  (${cor.map(c => `${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(' | ')})`)
    // детали рельефа поперёк
    for (const off of [-3.5, -1.75, 0, 1.75, 3.5]) {
      const tx = cx + px * off, tz = cz + pz * off
      console.log(`   поперёк off=${off}: терр=${terrainHeight(tx, tz).toFixed(2)} roadY=${roadY(tx, tz).toFixed(2)}`)
    }
  }
}

// и профиль сэмплов вдоль (шаг 3.5)
console.log('\nпрофиль вдоль Р-9 (сэмплы terrainHeight на оси):')
let prev = 0
for (let s = 30; s <= 110; s += 3.5) {
  const h = terrainHeight(a.x + ux * s, a.z + uz * s)
  console.log(`  s=${s} h=${h.toFixed(2)} Δ=${(h - prev).toFixed(2)}`)
  prev = h
}
