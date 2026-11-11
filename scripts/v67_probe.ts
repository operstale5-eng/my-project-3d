// v67_probe.ts — разведка трасс для СЕТИ ЗИПЛАЙНОВ (5 линий).
// Проверяем: клиренс троса над рельефом (кабель ≥ 2 м над землёй
// на всём пути), воду под трассой (финиш — только на суше),
// расстояние до осей дорог (финишные столбы не на полотне),
// ровность площадок финиша.
import { terrainHeight, isWater, ROAD_AXES, TOWNS_LAYOUT } from '../src/lib/game/world'

const W = terrainHeight

// Кандидаты линий (A=анкер, B=финишный брус):
// L1 «СТРЕЛА» (v52, эталон): МЕТЕО башня → ЛУГОВОЕ
// L2 «ВЁСНА»: МЕТЕО башня (2-й анкер СЗ) → линейка лагеря «ВЁСНА»
// L3 «МАГИСТРАЛЬ»: ВЫСОТКА крыша (СВ угол) → юго-восток ЧАСОВНИ
// L4 «ФАКЕЛ»: кабина вышки ФАКЕЛ (восточный парапет) → юг АЭРОДРОМА
// L5 «СЕВЕР»: площадка флагмана ВЕТРОПАРКА (запад) → восток РУИН
const LINES = [
  { name: 'L1 СТРЕЛА (эталон)', ax: -252.1, ay: 33.25, az: -283.7, bx: -152, by: 17.7, bz: -188, sag: 1.4 },
  { name: 'L2 ВЁСНА', ax: -255.2, ay: 33.25, az: -283.2, bx: -306, by: 23.7, bz: -190, sag: 1.4 },
  { name: 'L3 МАГИСТРАЛЬ', ax: 488.3, ay: 102.3, az: 421.4, bx: 384, by: 13.2, bz: 42, sag: 3.5 },
  { name: 'L4 ФАКЕЛ', ax: 498.4, ay: 26.7, az: -235.2, bx: 555, by: 13.7, bz: -130, sag: 1.6 },
  { name: 'L5 СЕВЕР', ax: 36.7, ay: 41.2, az: -548, bx: -160, by: 13.7, bz: -553, sag: 2.2 },
]

for (const L of LINES) {
  const dLen = Math.hypot(L.bx - L.ax, L.bz - L.az)
  const yaw = Math.atan2(L.bx - L.ax, L.bz - L.az)
  const cab = (t: number) =>
    L.ay + (L.by - L.ay) * t - L.sag * Math.sin(Math.PI * t)
  let minClr = Infinity, minClrAt = 0, wet = 0, n = 0
  const H = 120
  for (let i = 0; i <= H; i++) {
    const t = i / H
    const x = L.ax + (L.bx - L.ax) * t
    const z = L.az + (L.bz - L.az) * t
    const cy = cab(t)
    const gy = W(x, z)
    const clr = cy - gy
    if (clr < minClr) { minClr = clr; minClrAt = t }
    if (isWater(x, z)) wet++
    n++
  }
  // дорога: ближайшая ось к трассе и к финишу
  let roadMin = Infinity
  for (const seg of ROAD_AXES) {
    const L2 = (seg.bx - seg.ax) ** 2 + (seg.bz - seg.az) ** 2 || 1e-9
    for (let i = 0; i <= 40; i++) {
      const t = i / 40
      const x = L.ax + (L.bx - L.ax) * t
      const z = L.az + (L.bz - L.az) * t
      const tt = Math.max(0, Math.min(1, ((x - seg.ax) * (seg.bx - seg.ax) + (z - seg.az) * (seg.bz - seg.az)) / L2))
      const d = Math.hypot(x - (seg.ax + (seg.bx - seg.ax) * tt), z - (seg.az + (seg.bz - seg.az) * tt))
      if (d < roadMin) roadMin = d
    }
  }
  console.log(`${L.name}: L=${dLen.toFixed(0)} м, уклон ${(((L.by - L.ay) / dLen) * 100).toFixed(1)}%, ` +
    `клиренс min ${minClr.toFixed(1)} м (t=${minClrAt.toFixed(2)}), вода ${wet}/${n}, дорога ${roadMin.toFixed(0)} м`)
}

console.log('\n=== ФИНИШНЫЕ ПЛОЩАДКИ (ровность/суша) ===')
for (const [name, x, z] of [
  ['L2 финиш (линейка ВЁСНА)', -306, -190],
  ['L3 финиш (ЮВ ЧАСОВНИ)', 384, 42],
  ['L4 финиш (юг АЭРОДРОМА)', 555, -130],
  ['L5 финиш (восток РУИН)', -160, -553],
] as [string, number, number][]) {
  let minH = Infinity, maxH = -Infinity, wet = 0
  for (let a = 0; a < 16; a++) {
    for (const r of [0, 2, 4]) {
      const px = x + Math.cos(a / 16 * Math.PI * 2) * r
      const pz = z + Math.sin(a / 16 * Math.PI * 2) * r
      const h = W(px, pz)
      minH = Math.min(minH, h); maxH = Math.max(maxH, h)
      if (isWater(px, pz)) wet++
    }
  }
  let roadMin = Infinity
  for (const seg of ROAD_AXES) {
    const L2 = (seg.bx - seg.ax) ** 2 + (seg.bz - seg.az) ** 2 || 1e-9
    const t = Math.max(0, Math.min(1, ((x - seg.ax) * (seg.bx - seg.ax) + (z - seg.az) * (seg.bz - seg.az)) / L2))
    const d = Math.hypot(x - (seg.ax + (seg.bx - seg.ax) * t), z - (seg.az + (seg.bz - seg.az) * t))
    if (d < roadMin) roadMin = d
  }
  console.log(`${name} (${x},${z}): рельеф ${minH.toFixed(1)}..${maxH.toFixed(1)} (Δ${(maxH - minH).toFixed(1)}), вода=${wet}, дорога ${roadMin.toFixed(0)} м`)
}

console.log('\n=== ПЕРЕСЕЧЕНИЯ ТРАСС С ЧУЖИМИ КРУГАМИ (флаттен-специфика) ===')
for (const L of LINES.slice(1)) {
  const hits: string[] = []
  for (const t of TOWNS_LAYOUT) {
    // ближайшее расстояние от отрезка AB до центра t
    const abx = L.bx - L.ax, abz = L.bz - L.az
    const L2 = abx * abx + abz * abz || 1e-9
    let minD = Infinity
    for (let i = 0; i <= 60; i++) {
      const tt = i / 60
      const x = L.ax + abx * tt, z = L.az + abz * tt
      minD = Math.min(minD, Math.hypot(t.x - x, t.z - z))
    }
    if (minD < t.radius + 8) hits.push(`${t.name} (d=${minD.toFixed(0)}<r${t.radius}+8)`)
  }
  console.log(`${L.name}: ${hits.length ? hits.join(' | ') : 'чисто'}`)
}
