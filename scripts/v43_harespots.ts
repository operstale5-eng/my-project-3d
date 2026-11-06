// поиск валидных точек спавна зайцев (луга: h≥2.5, вне городов+25, дорога≥7)
import { terrainHeight, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'

function distToAxis(x: number, z: number, r: { ax: number; az: number; bx: number; bz: number }) {
  const abx = r.bx - r.ax, abz = r.bz - r.az
  const L2 = abx * abx + abz * abz || 1e-9
  const t = Math.max(0, Math.min(1, ((x - r.ax) * abx + (z - r.az) * abz) / L2))
  return Math.hypot(x - (r.ax + abx * t), z - (r.az + abz * t))
}
function ok(x: number, z: number): boolean {
  if (terrainHeight(x, z) < 2.5) return false
  for (const t of TOWNS_LAYOUT) {
    if (Math.hypot(x - t.x, z - t.z) < t.radius + 25) return false
  }
  for (const r of ROAD_AXES) {
    if (distToAxis(x, z, r) < 7) return false
  }
  // окно ±10 м тоже сухое (заяц прыгает вокруг)
  for (const [dx, dz] of [[10, 0], [-10, 0], [0, 10], [0, -10]]) {
    if (terrainHeight(x + dx, z + dz) < 1.5) return false
  }
  return true
}
const want: { x: number; z: number; name: string }[] = [
  { x: -140, z: -60, name: 'луг у Лугового' },
  { x: -20, z: 120, name: 'поля к Ферме' },
  { x: 120, z: 220, name: 'парк санатория' },
  { x: -80, z: 370, name: 'луговина разъезда' },
  { x: -640, z: -60, name: 'западный луг Маяка' },
  { x: 300, z: 200, name: 'восточное нагорье' },
  { x: -240, z: 40, name: 'холмы Пилорамы' },
]
for (const w of want) {
  let best: { x: number; z: number; d: number } | null = null
  for (let dx = -70; dx <= 70; dx += 5) {
    for (let dz = -70; dz <= 70; dz += 5) {
      const x = w.x + dx, z = w.z + dz
      if (!ok(x, z)) continue
      const d = Math.hypot(dx, dz)
      if (!best || d < best.d) best = { x, z, d }
    }
  }
  if (best) console.log(`{ x: ${best.x}, z: ${best.z} },   // ${w.name} (сдвиг ${best.d.toFixed(0)} м, h=${terrainHeight(best.x, best.z).toFixed(1)})`)
  else console.log(`// ${w.name}: НЕ НАЙДЕНО`)
}
