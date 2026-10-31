// Анализ: где дороги пересекают воду (для строительства мостов)
const { createNoise2D } = require('/home/z/my-project/node_modules/simplex-noise/dist/cjs/simplex-noise.js')

const MAP_SIZE = 2400, ISLAND_RADIUS = 1100
const noise2D = createNoise2D(() => 999)

const TOWNS = [
  { name: 'КАМЕНКА', x: -520, z: 480, flat: 130, baseH: 8, radius: 85 },
  { name: 'ПРИМОРСК', x: -430, z: -380, flat: 150, baseH: 10, radius: 105 },
  { name: 'ДУБКИ', x: 430, z: -430, flat: 130, baseH: 14, radius: 90 },
  { name: 'ЖЕЛЕЗНОГОРСК', x: 350, z: 380, flat: 160, baseH: 12, radius: 110 },
  { name: 'ЦЕНТРАЛЬНЫЙ', x: 0, z: 0, flat: 170, baseH: 22, radius: 115 },
  { name: 'ФЕРМА ЗАРЕЧЬЕ', x: 40, z: 180, flat: 100, baseH: 18, radius: 70 },
  { name: 'БАЗА «ЩИТ»', x: 60, z: -140, flat: 190, baseH: 26, radius: 120 },
  { name: 'ЛУГОВОЕ', x: -180, z: -160, flat: 120, baseH: 16, radius: 80 },
  { name: 'ПИЛОРАМА «ЛЕСНАЯ»', x: -380, z: 120, flat: 120, baseH: 14, radius: 85 },
  { name: 'ПОРТ «ЗАТОН»', x: 540, z: 100, flat: 140, baseH: 6, radius: 100 },
  { name: 'РУИНЫ «СТАРЫЙ ФОРТ»', x: -250, z: -560, flat: 110, baseH: 12, radius: 75 },
]

function terrainHeight(x, z) {
  const dist = Math.sqrt(x * x + z * z)
  const falloff = Math.max(0, 1 - Math.pow(dist / ISLAND_RADIUS, 3))
  let h = 0
  h += noise2D(x * 0.0016, z * 0.0016) * 26
  h += noise2D(x * 0.006 + 100, z * 0.006 + 100) * 7
  h += noise2D(x * 0.02 + 500, z * 0.02 + 500) * 1.6
  h = h * falloff
  h += falloff * 6
  h -= (1 - falloff) * 3.6
  if (h < 2.2 && h > 0) h = Math.min(h, 2.2 * Math.max(0, h / 2.2 + 0.15))
  for (const t of TOWNS) {
    const d = Math.sqrt((x - t.x) ** 2 + (z - t.z) ** 2)
    if (d < t.flat) {
      const band = Math.max(14, t.flat - t.radius)
      const k = Math.min(1, Math.max(0, (t.flat - d) / band))
      h = h * (1 - k) + t.baseH * k
    }
  }
  return h
}

const ROAD_LINKS = [[0,4],[1,4],[2,4],[3,4],[5,4],[6,4],[7,4],[8,1],[9,2],[9,3],[10,1],[7,8]]

console.log('=== Пересечения дорог с водой (terrainHeight < 0.5) ===')
ROAD_LINKS.forEach(([ai, bi], k) => {
  const a = TOWNS[ai], b = TOWNS[bi]
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
  const STEP = 2
  let intervals = []
  let cur = null
  for (let d = 0; d <= len; d += STEP) {
    const x = a.x + ux * d, z = a.z + uz * d
    const h = terrainHeight(x, z)
    const wet = h < 0.5
    if (wet && !cur) cur = { d0: d, minH: h }
    if (wet) cur.minH = Math.min(cur.minH, h)
    if (!wet && cur) { cur.d1 = d; intervals.push(cur); cur = null }
  }
  if (cur) { cur.d1 = len; intervals.push(cur) }
  const big = intervals.filter(i => i.d1 - i.d0 > 8)
  if (big.length) {
    console.log(`Р-${k+1} ${a.name.slice(0,12)} → ${b.name.slice(0,12)} (len=${len.toFixed(0)}):`)
    for (const i of big) {
      const h0 = terrainHeight(a.x + ux * Math.max(0, i.d0 - 8), a.z + uz * Math.max(0, i.d0 - 8))
      const h1 = terrainHeight(a.x + ux * Math.min(len, i.d1 + 8), a.z + uz * Math.min(len, i.d1 + 8))
      console.log(`   вода ${i.d0.toFixed(0)}–${i.d1.toFixed(0)} м (${(i.d1 - i.d0).toFixed(0)} м), мин. глубина ${i.minH.toFixed(1)}, берега: ${h0.toFixed(1)} / ${h1.toFixed(1)}`)
    }
  }
})
