// ============================================================
// v50_probe_grass.ts — ДИАГНОСТИКА «трава на трассе»:
// рельеф-МЕШ (билинейно по сетке 9.09 м / 7.69 м) против плит
// полотна (terrainHeight + roadLift 0.06..0.085, на мостах —
// палуба). Меш на выпуклостях хорд ВЫШЕ функции → зелёные
// проплешины поверх асфальта. Скрипт меряет poke = meshY − slabY
// вдоль ВСЕХ асфальтовых трасс (станции 1 м, латерали ±3.5).
// Запуск: bun scripts/v50_probe_grass.ts
// ============================================================
import { TOWNS_LAYOUT, ROAD_LINKS, terrainHeight, QUARRY } from '../src/lib/game/world'
import { roadSurfaceY } from '../src/lib/game/bridges'
import { MAP_SIZE } from '../src/lib/game/constants'

const GRIDS: { name: string; seg: number }[] = [
  { name: 'hi(176) step 9.09', seg: 176 },
  { name: 'ultra(208) step 7.69', seg: 208 },
]

function buildGrid(seg: number) {
  const gridStep = MAP_SIZE / seg
  const gridN = seg + 1
  const gridH = new Float32Array(gridN * gridN)
  for (let row = 0; row < gridN; row++) {
    const z = -MAP_SIZE / 2 + row * gridStep
    for (let col = 0; col < gridN; col++) {
      const x = -MAP_SIZE / 2 + col * gridStep
      gridH[row * gridN + col] = terrainHeight(x, z)
    }
  }
  return { gridStep, gridN, gridH }
}

function meshYAt(x: number, z: number, g: ReturnType<typeof buildGrid>): number {
  const fx = (x + MAP_SIZE / 2) / g.gridStep
  const fz = (z + MAP_SIZE / 2) / g.gridStep
  const cx = Math.max(0, Math.min(g.gridN - 2, Math.floor(fx)))
  const cz = Math.max(0, Math.min(g.gridN - 2, Math.floor(fz)))
  const tx = Math.min(1, Math.max(0, fx - cx))
  const tz = Math.min(1, Math.max(0, fz - cz))
  const h00 = g.gridH[cz * g.gridN + cx], h10 = g.gridH[cz * g.gridN + cx + 1]
  const h01 = g.gridH[(cz + 1) * g.gridN + cx], h11 = g.gridH[(cz + 1) * g.gridN + cx + 1]
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz
}

const LATS = [-3.5, -2.1, -0.7, 0.7, 2.1, 3.5]

for (const G of GRIDS) {
  const g = buildGrid(G.seg)
  type Spot = { link: number; s: number; lat: number; poke: number }
  const spots: Spot[] = []
  let stations = 0
  for (let k = 0; k < ROAD_LINKS.length; k++) {
    const a = TOWNS_LAYOUT[ROAD_LINKS[k][0]], b = TOWNS_LAYOUT[ROAD_LINKS[k][1]]
    const dx = b.x - a.x, dz = b.z - a.z
    const len = Math.hypot(dx, dz)
    const ux = dx / len, uz = dz / len
    const px = -uz, pz = ux // перпендикуляр
    const n = Math.ceil(len)
    for (let i = 0; i <= n; i++) {
      const s = i * (len / n)
      const cx = a.x + ux * s, cz = a.z + uz * s
      stations++
      // пропуск карьерной крышки-раковины (меш там −6 и накрыт
      // своей геометрией — не показатель)
      if (Math.hypot(cx - QUARRY.x, cz - QUARRY.z) < QUARRY.rimR + 30) continue
      for (const lat of LATS) {
        const x = cx + px * lat, z = cz + pz * lat
        const slab = roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06
        const mesh = meshYAt(x, z, g)
        const poke = mesh - slab
        if (poke > 0.02) spots.push({ link: k, s: Math.round(s), lat, poke })
      }
    }
  }
  console.log(`\n=== ${G.name}: станций ${stations}, проколов >2 см: ${spots.length}`)
  // агрегат по трассам
  const perLink = new Map<number, { cnt: number; max: number }>()
  for (const sp of spots) {
    const cur = perLink.get(sp.link) ?? { cnt: 0, max: 0 }
    cur.cnt++; if (sp.poke > cur.max) cur.max = sp.poke
    perLink.set(sp.link, cur)
  }
  const sorted = [...perLink.entries()].sort((A, B) => B[1].max - A[1].max)
  for (const [link, st] of sorted.slice(0, 14)) {
    const a = TOWNS_LAYOUT[ROAD_LINKS[link][0]], b = TOWNS_LAYOUT[ROAD_LINKS[link][1]]
    console.log(`  трасса #${link} ${a.name}→${b.name}: ${st.cnt} точек, max poke ${(st.max * 100).toFixed(1)} см`)
  }
  // худшие точки
  const worst = [...spots].sort((A, B) => B.poke - A.poke).slice(0, 8)
  for (const w of worst) {
    const a = TOWNS_LAYOUT[ROAD_LINKS[w.link][0]], b = TOWNS_LAYOUT[ROAD_LINKS[w.link][1]]
    console.log(`    worst: #${w.link} ${a.name}→${b.name} s=${w.s}м lat=${w.lat} poke=${(w.poke * 100).toFixed(1)} см`)
  }
}
