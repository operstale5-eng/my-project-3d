// Подбор точек спавна катеров: глубина -6..-1.5, возле порта и мостов
const { createNoise2D } = require('/home/z/my-project/node_modules/simplex-noise/dist/cjs/simplex-noise.js')
const ISLAND_RADIUS = 1100
const noise2D = createNoise2D(() => 999)

const TOWNS = [
  { name: 'КАМЕНКА', x: -520, z: 480 }, { name: 'ПРИМОРСК', x: -430, z: -380 },
  { name: 'ДУБКИ', x: 430, z: -430 }, { name: 'ЖЕЛЕЗНОГОРСК', x: 350, z: 380 },
  { name: 'ЦЕНТРАЛЬНЫЙ', x: 0, z: 0 }, { name: 'ФЕРМА', x: 40, z: 180 },
  { name: 'БАЗА', x: 60, z: -140 }, { name: 'ЛУГОВОЕ', x: -180, z: -160 },
  { name: 'ПИЛОРАМА', x: -380, z: 120 }, { name: 'ПОРТ', x: 540, z: 100 },
  { name: 'ФОРТ', x: -250, z: -560 },
]
const FLAT = { 0: [130, 8, 85], 1: [150, 10, 105], 2: [130, 14, 90], 3: [160, 12, 110], 4: [170, 22, 115], 5: [100, 18, 70], 6: [190, 26, 120], 7: [120, 16, 80], 8: [120, 14, 85], 9: [140, 6, 100], 10: [110, 12, 75] }

function terrainHeight(x, z) {
  const dist = Math.sqrt(x * x + z * z)
  const falloff = Math.max(0, 1 - Math.pow(dist / ISLAND_RADIUS, 3))
  let h = 0
  h += noise2D(x * 0.0016, z * 0.0016) * 26
  h += noise2D(x * 0.006 + 100, z * 0.006 + 100) * 7
  h += noise2D(x * 0.02 + 500, z * 0.02 + 500) * 1.6
  h = h * falloff + falloff * 6 - (1 - falloff) * 3.6
  if (h < 2.2 && h > 0) h = Math.min(h, 2.2 * Math.max(0, h / 2.2 + 0.15))
  TOWNS.forEach((t, i) => {
    const d = Math.hypot(x - t.x, z - t.z)
    const [flat, baseH, radius] = FLAT[i]
    if (d < flat) {
      const band = Math.max(14, flat - radius)
      const k = Math.min(1, Math.max(0, (flat - d) / band))
      h = h * (1 - k) + baseH * k
    }
  })
  return h
}

// кандидаты: у дока порта и у середин мостов (перпендикулярный сдвиг 35 м)
const cands = []
// док порта: (688..714, 90), вода восточнее
for (const [x, z] of [[724, 90], [718, 112], [712, 66], [740, 100]]) cands.push(['порт-док', x, z])
// Р-1: Каменка->Центр, вода 110-446
{
  const a = TOWNS[0], b = TOWNS[4]
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
  const px = -uz, pz = ux
  for (const s of [35, -35]) {
    const d = 278
    cands.push(['Р-1 мост', a.x + ux * d + px * s, a.z + uz * d + pz * s])
  }
}
// Р-3: Дубки->Центр, вода 112-306
{
  const a = TOWNS[2], b = TOWNS[4]
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
  const px = -uz, pz = ux
  for (const s of [35, -35]) {
    const d = 209
    cands.push(['Р-3 мост', a.x + ux * d + px * s, a.z + uz * d + pz * s])
  }
}
// Р-9: Порт->Дубки, вода 258-430
{
  const a = TOWNS[9], b = TOWNS[2]
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
  const px = -uz, pz = ux
  for (const s of [35, -35]) {
    const d = 344
    cands.push(['Р-9 мост', a.x + ux * d + px * s, a.z + uz * d + pz * s])
  }
}
// Р-12 второй мост (вода 160-240) — для рыбаков
{
  const a = TOWNS[7], b = TOWNS[8]
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
  const px = -uz, pz = ux
  for (const s of [30, -30]) {
    const d = 200
    cands.push(['Р-12 мост', a.x + ux * d + px * s, a.z + uz * d + pz * s])
  }
}

console.log('=== Кандидаты на спавн катеров ===')
for (const [tag, x, z] of cands) {
  const h = terrainHeight(x, z)
  const ok = h < -1.5 && h > -6.5
  console.log(`${ok ? '✓' : '✗'} ${tag}: (${x.toFixed(0)}, ${z.toFixed(0)}) глубина ${h.toFixed(1)} ${ok ? '— ГОДЕН' : ''}`)
}
