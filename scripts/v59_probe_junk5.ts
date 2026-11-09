import { terrainHeight, waterSurfaceAt, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'
console.log('--- рельеф площадки (-640..-580, 60..150) ---')
for (const x of [-660, -640, -620, -600, -580]) {
  let row = `x=${x}: `
  for (const z of [60, 80, 100, 120, 140]) {
    const h = terrainHeight(x, z), ws = waterSurfaceAt(x, z)
    row += `z${z}=${ws !== null ? '~' : h.toFixed(0)}  `
  }
  console.log(row)
}
console.log('--- оси дорог рядом? ---')
let minRoad = 1e9
for (const r of ROAD_AXES) {
  // расстояние точка-отрезок
  const dx = r.bx - r.ax, dz = r.bz - r.az
  const l2 = dx * dx + dz * dz
  let t = ((-620 - r.ax) * dx + (100 - r.az) * dz) / l2
  t = Math.max(0, Math.min(1, t))
  const d = Math.hypot(-620 - (r.ax + dx * t), 100 - (r.az + dz * t))
  if (d < minRoad) minRoad = d
}
console.log('ближайшая ось дороги:', minRoad.toFixed(0), 'м (полотно ±3.5)')
console.log('--- изоляция от ШХЕР ---')
for (const [n, ix, iz] of [['Беляк', -740, 570], ['Губастый', -740, 168], ['Румбовская', -740, -260]] as [string, number, number][]) {
  console.log(`${n}: ${Math.hypot(ix + 620, iz - 100).toFixed(0)} м`)
}
