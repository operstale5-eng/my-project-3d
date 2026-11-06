// дебаг: оставшиеся 22 точки «рельеф над полотном» у Центрального
import { generateTowns, terrainHeight, ROAD_LINKS, TOWNS_LAYOUT } from '../src/lib/game/world'
import { roadSurfaceY, detectBridges } from '../src/lib/game/bridges'

generateTowns()
detectBridges(generateTowns())
const roadY = (x: number, z: number) => roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06

const hot: { x: number; z: number; d: number; link: number }[] = []
ROAD_LINKS.forEach(([ai, bi], linkIdx) => {
  const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const n = Math.max(2, Math.ceil(len / 3.5))
  const ux = (b.x - a.x) / n, uz = (b.z - a.z) / n
  for (let i = 0; i < n; i++) {
    const x0 = a.x + ux * i, z0 = a.z + uz * i
    const x1 = a.x + ux * (i + 1), z1 = a.z + uz * (i + 1)
    const dx = x1 - x0, dz = z1 - z0
    const L = Math.hypot(dx, dz) || 1e-6
    const px = -dz / L, pz = dx / L
    const corn: [number, number][] = [
      [x0 - px * 3.5, z0 - pz * 3.5], [x0 + px * 3.5, z0 + pz * 3.5],
      [x1 + px * 3.5, z1 + pz * 3.5], [x1 - px * 3.5, z1 - pz * 3.5],
    ]
    const hs = corn.map(c => roadY(c[0], c[1]))
    for (let a2 = 0; a2 <= 4; a2++) {
      for (let b2 = 0; b2 <= 2; b2++) {
        const u = a2 / 4, v = b2 / 2
        const sx = (corn[0][0] * (1 - u) + corn[3][0] * u) * (1 - v) + (corn[1][0] * (1 - u) + corn[2][0] * u) * v
        const sz = (corn[0][1] * (1 - u) + corn[3][1] * u) * (1 - v) + (corn[1][1] * (1 - u) + corn[2][1] * u) * v
        const py = hs[0] * (1 - u) * (1 - v) + hs[3] * u * (1 - v) + hs[1] * (1 - u) * v + hs[2] * u * v
        const terr = terrainHeight(sx, sz)
        if (terr > py + 0.02 && terr > 0.6) hot.push({ x: sx, z: sz, d: terr - py, link: linkIdx })
      }
    }
  }
})
console.log(`точек=${hot.length}`)
for (const p of hot.slice(0, 25)) {
  const [ai, bi] = ROAD_LINKS[p.link]
  console.log(`  (${p.x.toFixed(1)},${p.z.toFixed(1)}) Δ=${p.d.toFixed(2)} дорога Р-${p.link + 1} ${TOWNS_LAYOUT[ai].name}→${TOWNS_LAYOUT[bi].name}`)
  // ближайшие дороги к точке
  for (let k = 0; k < ROAD_LINKS.length; k++) {
    const [a2, b2] = ROAD_LINKS[k]
    const A = TOWNS_LAYOUT[a2], B = TOWNS_LAYOUT[b2]
    const abx = B.x - A.x, abz = B.z - A.z
    const L2 = abx * abx + abz * abz
    const t = Math.max(0, Math.min(1, ((p.x - A.x) * abx + (p.z - A.z) * abz) / L2))
    const d = Math.hypot(p.x - (A.x + abx * t), p.z - (A.z + abz * t))
    if (d < 6) console.log(`      Р-${k + 1} на ${d.toFixed(2)} м (ось в (${(A.x + abx * t).toFixed(1)},${(A.z + abz * t).toFixed(1)}))`)
  }
}
