// v32: разведка места под ЦЕРКОВЬ — кандидаты, рельеф/вода/дистанции.
import { terrainHeight, isWater, TOWNS_LAYOUT } from '../src/lib/game/world'
import { detectBridges } from '../src/lib/game/bridges'

detectBridges()

const CANDS: [number, number, string][] = [
  [-250, 560, 'юж. побережье (между Тюрьмой и Каменкой)'],
  [-330, -240, 'зап. лес (Луговое/Пилорама/Приморск)'],
  [150, 450, 'ЮВ промежуток (Санаторий/Железногорск/Тюрьма)'],
  [-160, 330, 'юг центра (Разъезд/Каменка)'],
  [260, 200, 'восток (Железногорск/Порт)'],
]

const FLAT = 60 // ханский диск флаттена под церковь+двор

for (const [cx, cz, label] of CANDS) {
  console.log(`\n=== (${cx},${cz}) — ${label} ===`)
  // рельеф в квадрате ±45
  let hmin = 99, hmax = -99, wet = 0, n = 0
  for (let dx = -45; dx <= 45; dx += 5) {
    for (let dz = -45; dz <= 45; dz += 5) {
      const h = terrainHeight(cx + dx, cz + dz)
      hmin = Math.min(hmin, h); hmax = Math.max(hmax, h)
      if (isWater(cx + dx, cz + dz)) wet++
      n++
    }
  }
  console.log(`  рельеф ±45м: h ${hmin.toFixed(1)}..${hmax.toFixed(1)}, мокрых ${wet}/${n}`)
  // вода вокруг (церковь на ХОЛМЕ у воды = вид с колокольни)
  for (const r of [80, 120, 160]) {
    let w = 0
    for (let i = 0; i < 16; i++) {
      if (isWater(cx + Math.cos(i / 16 * 6.283) * r, cz + Math.sin(i / 16 * 6.283) * r)) w++
    }
    console.log(`  вода в ${r}м: ${w}/16 сторон`)
  }
  // дистанции до локаций (flat-диски не пересекаются)
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(t.x - cx, t.z - cz)
    if (d < t.flat + FLAT + 25) console.log(`  ⚠ ${t.name}: ${d.toFixed(0)} м (нужно ≥ ${t.flat + FLAT})`)
  }
  // близкие дороги: мин. дистанция до отрезков ROAD_LINKS — грубо:
  // сэмплы вдоль связок
  const LINKS: [number, number][] = [[0, 4], [19, 14], [14, 4], [17, 5], [3, 4]]
  for (const [ai, bi] of LINKS) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    let best = 1e9
    for (let s = 0; s <= 40; s++) {
      const k = s / 40
      const d = Math.hypot(a.x + (b.x - a.x) * k - cx, a.z + (b.z - a.z) * k - cz)
      best = Math.min(best, d)
    }
    if (best < 130) console.log(`  дорога ${a.name.slice(0, 12)}↔${b.name.slice(0, 12)}: ${best.toFixed(0)} м`)
  }
}
