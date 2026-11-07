// v50_coords.ts — координаты+yaw для визуальной пробы худших «трава на трассе»
import { TOWNS_LAYOUT, ROAD_LINKS, terrainHeight } from '../src/lib/game/world'

const spots: { link: number; s: number; label: string }[] = [
  { link: 3, s: 350, label: 'R3-Железногорск' },
  { link: 2, s: 357, label: 'R2-Дубки' },
  { link: 11, s: 0, label: 'R11-Луговое-Пилорама' },
  { link: 17, s: 0, label: 'R17-Санаторий-Ферма' },
  { link: 1, s: 0, label: 'R1-Приморск' },
]
for (const sp of spots) {
  const a = TOWNS_LAYOUT[ROAD_LINKS[sp.link][0]], b = TOWNS_LAYOUT[ROAD_LINKS[sp.link][1]]
  const dx = b.x - a.x, dz = b.z - a.z
  const len = Math.hypot(dx, dz)
  const ux = dx / len, uz = dz / len
  let s = sp.s
  if (s === 0) {
    // худшая станция по глубокому карвингу: max |terrainH(lat±9) − terrainH(lat0)|
    let best = 0
    for (let i = 1; i < len; i += 2) {
      const cx = a.x + ux * i, cz = a.z + uz * i
      const px = -uz, pz = ux
      const h0 = terrainHeight(cx, cz)
      const d = Math.max(
        Math.abs(terrainHeight(cx + px * 9, cz + pz * 9) - h0),
        Math.abs(terrainHeight(cx - px * 9, cz - pz * 9) - h0),
      )
      if (d > best) { best = d; s = i }
    }
    console.log(`${sp.label}: худший карвинг ${best.toFixed(1)} м на s=${s.toFixed(0)}`)
  }
  const cx = a.x + ux * s, cz = a.z + uz * s
  const standS = Math.max(0, s - 22)
  const sx = a.x + ux * standS, sz = a.z + uz * standS
  const yaw = Math.atan2(-ux, -uz)
  console.log(`  ${sp.label}: stand=(${sx.toFixed(1)}, ${terrainHeight(sx, sz).toFixed(1)}, ${sz.toFixed(1)}) yaw=${yaw.toFixed(3)} цель s=${s.toFixed(0)} (${cx.toFixed(0)},${cz.toFixed(0)})`)
}
