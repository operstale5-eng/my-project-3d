// v55: точный профиль места ГЭС «ПРИЛИВ»
import { terrainHeight, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'

function distToRoad(x: number, z: number): number {
  let best = Infinity
  for (const r of ROAD_AXES) {
    const abx = r.bx - r.ax, abz = r.bz - r.az
    const L2 = abx * abx + abz * abz || 1e-9
    const t = Math.max(0, Math.min(1, ((x - r.ax) * abx + (z - r.az) * abz) / L2))
    best = Math.min(best, Math.hypot(x - (r.ax + abx * t), z - (r.az + abz * t)) - r.hw)
  }
  return best
}

console.log('=== линия плотины z=252, x -220..-30 (шаг 5) ===')
let row = ''
for (let x = -220; x <= -30; x += 5) row += `x${x}:${terrainHeight(x, 252).toFixed(1)} `
console.log(row)

console.log('\n=== чашка водохранилища: высоты (z 170..270, x -190..-40, шаг 10) ===')
for (let z = 170; z <= 270; z += 10) {
  let r = `z${String(z).padStart(3)} `
  for (let x = -190; x <= -40; x += 10) r += terrainHeight(x, z).toFixed(0).padStart(4)
  console.log(r)
}

console.log('\n=== вода в estuарии (границы h<0.15 по z) ===')
for (let z = 220; z <= 620; z += 20) {
  let minX = NaN, maxX = NaN
  for (let x = -260; x <= -20; x += 5) {
    if (terrainHeight(x, z) < 0.15) { if (isNaN(minX)) minX = x; maxX = x }
  }
  console.log(`z=${z}: вода x ${isNaN(minX) ? '—' : minX}..${isNaN(maxX) ? '' : maxX}`)
}

console.log('\n=== изоляция чаши/дамбы от флаттенов и дорог ===')
const pts: [number, number, string][] = [
  [-120, 215, 'центр чаши'],
  [-70, 200, 'ВВ угол чаши'],
  [-170, 250, 'западный устой'],
  [-95, 250, 'восточный устой'],
  [-120, 262,'машзал (низ дамбы)'],
]
for (const [x, z, name] of pts) {
  const parts: string[] = []
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(x - t.x, z - t.z)
    if (d < t.flat + 30) parts.push(`${t.name} ${d.toFixed(0)}<${t.flat + 30}`)
  }
  console.log(`${name} (${x},${z}): h=${terrainHeight(x, z).toFixed(1)} дорога ${distToRoad(x, z).toFixed(0)}м ${parts.length ? 'КОНФЛИКТ: ' + parts.join(', ') : 'чисто'}`)
}
