// v55: выбор места ГЭС — сетка высот + изоляция от флаттенов/дорог
import { terrainHeight, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'

function distToRoad(x: number, z: number): number {
  let best = Infinity
  for (const r of ROAD_AXES) {
    const abx = r.bx - r.ax, abz = r.bz - r.az
    const L2 = abx * abx + abz * abz || 1e-9
    const t = Math.max(0, Math.min(1, ((x - r.ax) * abx + (z - r.az) * abz) / L2))
    const dx = x - (r.ax + abx * t), dz = z - (r.az + abz * t)
    best = Math.min(best, Math.hypot(dx, dz) - r.hw)
  }
  return best
}
function flatMin(x: number, z: number): { d: number; name: string } {
  let best = Infinity, name = ''
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(x - t.x, z - t.z) - t.flat
    if (d < best) { best = d; name = t.name }
  }
  return { d: best, name }
}

function ascii(x0: number, x1: number, z0: number, z1: number, step: number, label: string) {
  console.log(`\n=== ${label} (x ${x0}..${x1}, z ${z0}..${z1}, шаг ${step}) ===`)
  const chars = ' .:-=+*#%@'
  for (let z = z1; z >= z0; z -= step) {
    let row = `z${String(z).padStart(4)} `
    for (let x = x0; x <= x1; x += step) {
      const h = terrainHeight(x, z)
      // 0.4м вода .. 30м вершина
      const idx = Math.max(0, Math.min(9, Math.floor((h + 2) / 3.4)))
      row += chars[idx]
    }
    console.log(row)
  }
}

// кандидат A: юго-центр (-100,330)
ascii(-220, 60, 200, 620, 20, 'A юг-центр')
// кандидат B: запад (-450,300)
ascii(-660, -300, 160, 440, 20, 'B запад')

// изоляция ключевых точек
const pts: [number, number, string][] = [
  [-100, 330, 'A-центр водохранилища'],
  [-100, 430, 'A-плотина (юг)'],
  [-115, 520, 'A-канал'],
  [-115, 590, 'A-устье'],
  [-450, 300, 'B-центр водохранилища'],
  [-530, 300, 'B-плотина (запад)'],
  [-580, 300, 'B-канал'],
  [-630, 300, 'B-устье'],
]
console.log('\n=== изоляция ===')
for (const [x, z, name] of pts) {
  const f = flatMin(x, z), r = distToRoad(x, z)
  const h = terrainHeight(x, z)
  console.log(`${name} (${x},${z}): h=${h.toFixed(1)} флаттен ${f.name} ${f.d.toFixed(0)}м дорога ${r.toFixed(0)}м`)
}

// где вода начинается на юге/западе от кандидатов
console.log('\n=== кромка воды ===')
for (const [x, z, dx, dz, name] of [[-100, 430, 0, 1, 'A юг'], [-530, 300, -1, 0, 'B запад']] as [number, number, number, number, string][]) {
  let px = x, pz = z
  for (let i = 0; i < 60; i++) {
    if (terrainHeight(px, pz) < 0.2) { console.log(`${name}: вода в ${Math.hypot(px - x, pz - z).toFixed(0)} м от (${x},${z}) → (${px.toFixed(0)},${pz.toFixed(0)})`); break }
    px += dx * 10; pz += dz * 10
  }
}
