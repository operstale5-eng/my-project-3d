// v31: ASCII-карта острова — вода/суша + локации + дороги.
import { terrainHeight, isWater, TOWNS_LAYOUT, ROAD_LINKS } from '../src/lib/game/world'
import { detectBridges } from '../src/lib/game/bridges'

detectBridges()

// сетка 80×44 (мировые координаты ±800/±800)
const W = 84, H = 46
const sy = new Map<string, string>()
// дороги — сэмплы по прямым между городами
for (const [ai, bi] of ROAD_LINKS) {
  const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  for (let s = 0; s <= len; s += 4) {
    const x = a.x + (b.x - a.x) * s / len
    const z = a.z + (b.z - a.z) * s / len
    const key = `${Math.round((z + 800) / 1600 * (H - 1))}:${Math.round((x + 800) / 1600 * (W - 1))}`
    if (!isWater(x, z)) sy.set(key, '·')
  }
}
const marks: [number, number, string][] = TOWNS_LAYOUT.map((t, i) => {
  const letters = 'ABCDEFGHIJKLMNOPQRST'
  return [t.x, t.z, letters[i]] as [number, number, string]
})
// кандидаты тюрьмы
marks.push([20, 560, '1'], [-108, 611, '2'], [-606, 129, '3'], [-577, 123, '4'], [500, 313, '5'])

let out = ''
const legend = TOWNS_LAYOUT.map((t, i) => `${'ABCDEFGHIJKLMNOPQRST'[i]}=${t.name}`).join('\n  ')
for (let r = H - 1; r >= 0; r--) {
  let line = ''
  for (let c = 0; c < W; c++) {
    const x = -800 + c / (W - 1) * 1600
    const z = -800 + r / (H - 1) * 1600
    const h = terrainHeight(x, z)
    let ch: string
    if (h <= 0.15) ch = h < -4 ? ' ' : '~'
    else if (h < 2.5) ch = '.'
    else if (h < 8) ch = '-'
    else if (h < 14) ch = '+'
    else ch = '^'
    const road = sy.get(`${r}:${c}`)
    if (road) ch = '·'
    for (const [mx, mz, m] of marks) {
      const mc = Math.round((mx + 800) / 1600 * (W - 1))
      const mr = Math.round((mz + 800) / 1600 * (H - 1))
      if (mc === c && mr === r) ch = m
    }
    line += ch
  }
  out += line + '\n'
}
console.log(out)
console.log(legend)
console.log('  1=(20,560) 2=(-108,611) 3=(-606,129) 4=(-577,123) 5=(500,313) — кандидаты тюрьмы')
