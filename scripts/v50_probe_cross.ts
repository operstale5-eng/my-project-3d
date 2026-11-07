// v50_probe_cross.ts — поперечный разрез рельефа в худших точках:
// как выглядит функция (карвинг) vs МЕШ (билинейно) поперёк дороги
import { TOWNS_LAYOUT, ROAD_LINKS, terrainHeight, QUARRY } from '../src/lib/game/world'
import { roadSurfaceY } from '../src/lib/game/bridges'
import { MAP_SIZE } from '../src/lib/game/constants'

const seg = 176
const gridStep = MAP_SIZE / seg
const gridN = seg + 1
const gridH = new Float32Array(gridN * gridN)
for (let row = 0; row < gridN; row++) {
  const z = -MAP_SIZE / 2 + row * gridStep
  for (let col = 0; col < gridN; col++) {
    gridH[row * gridN + col] = terrainHeight(-MAP_SIZE / 2 + col * gridStep, z)
  }
}
function meshYAt(x: number, z: number): number {
  const fx = (x + MAP_SIZE / 2) / gridStep, fz = (z + MAP_SIZE / 2) / gridStep
  const cx = Math.max(0, Math.min(gridN - 2, Math.floor(fx))), cz = Math.max(0, Math.min(gridN - 2, Math.floor(fz)))
  const tx = Math.min(1, Math.max(0, fx - cx)), tz = Math.min(1, Math.max(0, fz - cz))
  const h00 = gridH[cz * gridN + cx], h10 = gridH[cz * gridN + cx + 1]
  const h01 = gridH[(cz + 1) * gridN + cx], h11 = gridH[(cz + 1) * gridN + cx + 1]
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz
}

const CASES: { link: number; s: number; label: string }[] = [
  { link: 3, s: 350, label: 'ЖЕЛЕЗНОГОРСК→ЦЕНТРАЛЬНЫЙ худший (poke 7.3 м)' },
  { link: 2, s: 0, label: 'ДУБКИ→ЦЕНТРАЛЬНЫЙ' },
  { link: 8, s: 0, label: 'ПОРТ→ДУБКИ' },
]
// для #2 и #8 найдём худшую станцию
function worstStation(link: number): number {
  const a = TOWNS_LAYOUT[ROAD_LINKS[link][0]], b = TOWNS_LAYOUT[ROAD_LINKS[link][1]]
  const dx = b.x - a.x, dz = b.z - a.z
  const len = Math.hypot(dx, dz)
  const ux = dx / len, uz = dz / len
  const px = -uz, pz = ux
  let best = 0, bestS = 0
  for (let i = 0; i <= Math.ceil(len); i++) {
    const s = (i * len) / Math.ceil(len)
    const cx = a.x + ux * s, cz = a.z + uz * s
    if (Math.hypot(cx - QUARRY.x, cz - QUARRY.z) < QUARRY.rimR + 30) continue
    for (const lat of [-3.5, 0, 3.5]) {
      const x = cx + px * lat, z = cz + pz * lat
      const slab = roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06
      const poke = meshYAt(x, z) - slab
      if (poke > best) { best = poke; bestS = s }
    }
  }
  return bestS
}

for (const C of CASES) {
  let s = C.s
  if (s === 0) s = worstStation(C.link)
  const a = TOWNS_LAYOUT[ROAD_LINKS[C.link][0]], b = TOWNS_LAYOUT[ROAD_LINKS[C.link][1]]
  const dx = b.x - a.x, dz = b.z - a.z
  const len = Math.hypot(dx, dz)
  const ux = dx / len, uz = dz / len
  const px = -uz, pz = ux
  const cx = a.x + ux * s, cz = a.z + uz * s
  console.log(`\n=== ${C.label} — трасса #${C.link}, станция s=${s.toFixed(0)} м (центр ${cx.toFixed(0)}, ${cz.toFixed(0)})`)
  console.log('lat(м)   terrainH(функция)  meshY(билинейно)  poke(меш−функция)')
  for (const lat of [0, 2, 3.4, 3.6, 4.5, 5.5, 6.5, 7.5, 9, 11, 13, 17, 22, -3.4, -4.5, -6.5, -9, -13, -22]) {
    const x = cx + px * lat, z = cz + pz * lat
    const th = terrainHeight(x, z)
    const m = meshYAt(x, z)
    console.log(`${lat.toFixed(1).padStart(6)}  ${th.toFixed(2).padStart(14)}  ${m.toFixed(2).padStart(14)}  ${(m - th).toFixed(2).padStart(14)}`)
  }
}
