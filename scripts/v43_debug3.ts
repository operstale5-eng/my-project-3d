// дебаг 3: детальный дамп плиты Р-13 узлы 3..4
import { generateTowns, terrainHeight, ROAD_LINKS, TOWNS_LAYOUT } from '../src/lib/game/world'
import { roadSurfaceY, detectBridges } from '../src/lib/game/bridges'

generateTowns()
detectBridges(generateTowns())
const roadY = (x: number, z: number) => roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06

// Р-13: индекс 11 в ROAD_LINKS = [11,4]
const k = 12
const [ai, bi] = ROAD_LINKS[k]
const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
const len = Math.hypot(b.x - a.x, b.z - a.z)
const n = Math.max(2, Math.ceil(len / 3.5))
const ux = (b.x - a.x) / n, uz = (b.z - a.z) / n
console.log(`Р-13: ${a.name}→${b.name}, len=${len.toFixed(2)}, n=${n}, узел3=(${(a.x + ux * 3).toFixed(2)},${(a.z + uz * 3).toFixed(2)})`)

const pxd = -uz / Math.hypot(ux, uz), pzd = ux / Math.hypot(ux, uz)
console.log(`перпендикуляр=(${pxd.toFixed(3)},${pzd.toFixed(3)})`)

// плита узел 3 → 4
for (const i of [60, 61, 62, 63, 64]) {
  const x0 = a.x + ux * i, z0 = a.z + uz * i
  const x1 = a.x + ux * (i + 1), z1 = a.z + uz * (i + 1)
  console.log(`\nплита ${i}→${i + 1}: (${x0.toFixed(2)},${z0.toFixed(2)}) → (${x1.toFixed(2)},${z1.toFixed(2)})`)
  for (const off of [-3.5, -1.75, 0, 1.75, 3.5]) {
    const line: string[] = []
    for (let t = 0; t <= 1.001; t += 0.25) {
      const sx = x0 + (x1 - x0) * t + pxd * off
      const sz = z0 + (z1 - z0) * t + pzd * off
      line.push(terrainHeight(sx, sz).toFixed(2))
    }
    console.log(`  off=${off.toFixed(2)}: терр вдоль t=0..1: ${line.join(' ')}  roadY углы: ${roadY(x0 + pxd * off, z0 + pzd * off).toFixed(2)} → ${roadY(x1 + pxd * off, z1 + pzd * off).toFixed(2)}`)
  }
}

// сетка сэмплов карвинга: что реально лежит в ROAD_PTS?
// (воспроизводим разбивку carvePolyline)
console.log('\nузлы карвинга (шаг узла):')
for (let i = 58; i <= 66; i++) {
  console.log(`  узел ${i}: (${(a.x + ux * i).toFixed(2)},${(a.z + uz * i).toFixed(2)}) h=${terrainHeight(a.x + ux * i, a.z + uz * i).toFixed(2)}`)
}
