// v48: разведка акватории под островки-«шхеры» и стоянку катера
import { terrainHeight, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'

const W = (x: number, z: number) => terrainHeight(x, z)

// 1) где вода достаточно глубока у пирса Каменки (головка -660,477)?
console.log('— глубина у пирса Каменки —')
for (const [dx, dz] of [[-5, 0], [-15, 0], [-30, 0], [-60, 0], [-100, 0], [-140, 0]]) {
  console.log(`  пирс+(${dx},${dz}) → (${-660 + dx},${477 + dz}) h=${W(-660 + dx, 477 + dz).toFixed(2)}`)
}

// 2) кандидаты в островки: вода по кругу, изоляция от флаттенов/дорог
function probe(name: string, x: number, z: number, r: number) {
  let minH = Infinity, maxH = -Infinity
  let bad = ''
  for (let a = 0; a < 16; a++) {
    for (const rr of [r, r * 1.45, r * 1.8]) {
      const px = x + Math.cos(a / 16 * Math.PI * 2) * rr
      const pz = z + Math.sin(a / 16 * Math.PI * 2) * rr
      const h = W(px, pz)
      if (h < minH) minH = h
      if (h > maxH) maxH = h
    }
  }
  // изоляция от флаттенов городов (d < flat → влияние)
  let townMin = Infinity, townName = ''
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(t.x - x, t.z - z) - t.flat
    if (d < townMin) { townMin = d; townName = t.name }
  }
  // оси дорог
  let roadMin = Infinity
  for (const ax of ROAD_AXES) {
    const abx = ax.bx - ax.ax, abz = ax.bz - ax.az
    const L2 = abx * abx + abz * abz || 1e-9
    const t = Math.max(0, Math.min(1, ((x - ax.ax) * abx + (z - ax.az) * abz) / L2))
    const d = Math.hypot(x - (ax.ax + abx * t), z - (ax.az + abz * t)) - ax.hw
    if (d < roadMin) roadMin = d
  }
  if (townMin < 20) bad += ` флаттен ${townName}=${townMin.toFixed(0)}`
  if (roadMin < 30) bad += ` дорога=${roadMin.toFixed(0)}`
  if (maxH > -0.6) bad += ` мель maxH=${maxH.toFixed(2)}`
  console.log(`  ${name} (${x},${z}) r=${r}: вода по кругу [${minH.toFixed(1)}, ${maxH.toFixed(1)}],` +
    ` до чужих флаттенов ${townMin.toFixed(0)} (${townName}), до дорог ${roadMin.toFixed(0)}${bad ? '  ⚠' + bad : '  ✓'}`)
}

console.log('— кандидаты островков —')
probe('A1 юго-запад Каменки', -800, 545, 22)
probe('A2 запад Каменки', -820, 470, 22)
probe('A3 юг Каменки', -750, 590, 22)
probe('B1 СЗ маяка', -880, -75, 20)
probe('B2 запад маяка', -880, -200, 20)
probe('B3 юго-запад маяка', -850, -260, 20)
probe('C1 север Приморска', -430, -520, 20)
probe('D1 юг парка', -60, 660, 20)

// 3) маршрут катера Каменка→маяк: глубины вдоль западного берега
console.log('— фарватер вдоль западного берега (x по берегу) —')
for (const z of [400, 300, 200, 100, 0, -100]) {
  // ищем первую точку с запада, где глубина < -1.5
  let found = ''
  for (let x = -1000; x < -500; x += 10) {
    if (W(x, z) < -1.5) { found = `x=${x} h=${W(x, z).toFixed(1)}`; break }
  }
  console.log(`  z=${z}: ${found}`)
}
