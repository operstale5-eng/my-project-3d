// Поиск места для маяка: прибрежные возвышенности (мысы)
import { createNoise2D } from 'simplex-noise'
const noise2D = createNoise2D(() => 999)
const ISLAND_RADIUS = 900
const TOWNS_LAYOUT = [
  { name: 'КАМЕНКА', x: -520, z: 480, radius: 85 },
  { name: 'ПРИМОРСК', x: -430, z: -380, radius: 105 },
  { name: 'ДУБКИ', x: 430, z: -430, radius: 90 },
  { name: 'ЖЕЛЕЗНОГОРСК', x: 350, z: 380, radius: 110 },
  { name: 'ЦЕНТРАЛЬНЫЙ', x: 0, z: 0, radius: 115 },
  { name: 'ФЕРМА ЗАРЕЧЬЕ', x: 40, z: 180, radius: 70 },
  { name: 'БАЗА «ЩИТ»', x: 60, z: -140, radius: 120 },
  { name: 'ЛУГОВОЕ', x: -180, z: -160, radius: 80 },
  { name: 'ПИЛОРАМА', x: -380, z: 120, radius: 85 },
  { name: 'ПОРТ «ЗАТОН»', x: 540, z: 100, radius: 100 },
  { name: 'СТАРЫЙ ФОРТ', x: -250, z: -560, radius: 75 },
  { name: 'РАДИОСТАНЦИЯ', x: 225, z: 50, radius: 55 },
  { name: 'АЭРОДРОМ «БЕРЁЗА»', x: 560, z: -80, radius: 135 },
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
  for (const t of TOWNS_LAYOUT) {
    const d = Math.sqrt((x - t.x) ** 2 + (z - t.z) ** 2)
    if (d < (t.name === 'РАДИОСТАНЦИЯ' ? 85 : t.name === 'АЭРОДРОМ' ? 150 : t.flat ?? t.radius + 45)) {
      const band = Math.max(14, (t.flat ?? t.radius + 45) - t.radius)
      const k = Math.min(1, Math.max(0, ((t.flat ?? t.radius + 45) - d) / band))
      h = h * (1 - k) + (t.baseH ?? 12) * k
    }
  }
  return h
}
// сканируем кольцо берега: ищем «мыс» — возвышенность 6-14 м рядом с водой,
// подальше от городов, с водой минимум в 2 направлениях
const cands = []
for (let ang = 0; ang < 360; ang += 2) {
  const rad = ang * Math.PI / 180
  // ищем вдоль луча от центра: последняя суша перед водой
  let best = null
  for (let r = 780; r > 300; r -= 4) {
    const x = Math.cos(rad) * r, z = Math.sin(rad) * r
    const h = terrainHeight(x, z)
    if (h > 1.0) { best = { x: +x.toFixed(0), z: +z.toFixed(0), h: +h.toFixed(1), r } ; break }
  }
  if (!best || best.h < 6 || best.h > 15) continue
  let nearTown = 0
  for (const t of TOWNS_LAYOUT) nearTown = Math.max(nearTown, 1 - Math.hypot(best.x - t.x, best.z - t.z) / 200)
  cands.push({ ...best, ang, nearTown: +nearTown.toFixed(2) })
}
// сортируем: высокая точка + далеко от городов
cands.sort((a, b) => (b.h - b.nearTown * 30) - (a.h - a.nearTown * 30))
console.log('ТОП-10 мысов для маяка:')
for (const c of cands.slice(0, 10)) {
  const water = [0, 45, 90, 135, 180, 225, 270, 315].map(da => {
    const a = (c.ang + da) * Math.PI / 180
    return terrainHeight(Math.cos(a) * (c.r + 30), Math.sin(a) * (c.r + 30)) < 0.5 ? 1 : 0
  }).reduce((a, b) => a + b, 0)
  console.log(`(${c.x}, ${c.z}) h=${c.h} угол=${c.ang}° вода вокруг=${water}/8 близостьКГороду=${c.nearTown}`)
}
