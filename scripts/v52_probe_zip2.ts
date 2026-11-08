// ============================================================
// v52_probe_zip2.ts — точный выбор трассы «СТРЕЛА» (v52):
// реальные следы зданий (generateTowns) вокруг посадки +
// профиль клиренса троса от башни 6 м.
// Запуск: npx tsx scripts/v52_probe_zip2.ts
// ============================================================
import { generateTowns, METEO, terrainHeight } from '../src/lib/game/world'

const START = { x: METEO.x, z: METEO.z, y: METEO.baseH }
const towns = generateTowns()

const nearestBuilding = (x: number, z: number) => {
  let best = Infinity, name = ''
  for (const t of towns) for (const b of t.buildings) {
    const d = Math.hypot(b.cx - x, b.cz - z) - Math.max(b.w, b.d) / 2
    if (d < best) { best = d; name = `${t.name} ${b.type} (${b.cx.toFixed(0)},${b.cz.toFixed(0)})` }
  }
  return { d: best, name }
}

// кандидаты посадки: кромка флаттена Лугового (внутри — ровно),
// но ВНЕ застройки с запасом
const LANDING = [
  { name: 'ЛУГОВОЕ-СВ', x: -152, z: -188 },
  { name: 'ЛУГОВОЕ-В', x: -140, z: -158 },
  { name: 'ЛУГОВОЕ-ЮВ', x: -152, z: -130 },
  { name: 'ЛУГОВОЕ-поле(центр)', x: -180, z: -160 },
]
const TOWER_H = 6.0
console.log('=== БАШНЯ СТАРТА: +', TOWER_H, 'м над плато', START.y, '===')
for (const c of LANDING) {
  const gy = terrainHeight(c.x, c.z)
  const nb = nearestBuilding(c.x, c.z)
  // ровность посадки r=6
  let spread = 0
  for (let a = 0; a < 8; a++) {
    spread = Math.max(spread, Math.abs(terrainHeight(c.x + Math.cos(a * Math.PI / 4) * 6, c.z + Math.sin(a * Math.PI / 4) * 6) - gy))
  }
  const dist = Math.hypot(c.x - START.x, c.z - START.z)
  console.log(`${c.name.padEnd(20)} (${c.x},${c.z}) Y=${gy.toFixed(1)} dist=${dist.toFixed(0)}м grade=${((START.y + TOWER_H - gy) / dist * 100).toFixed(1)}% ровность=${spread.toFixed(2)} до-здания=${nb.d.toFixed(0)}м [${nb.name}]`)
}

// лучший кандидат: профиль клиренса
const FIN = { x: -152, z: -188 }
const y0 = START.y + TOWER_H
const y1 = terrainHeight(FIN.x, FIN.z) + 1.6
console.log(`\n=== ПРОФИЛЬ до (${FIN.x},${FIN.z}): трос y0=${y0.toFixed(1)} y1=${y1.toFixed(1)} ===`)
let minClr = Infinity, minAt = ''
for (let i = 0; i <= 40; i++) {
  const t = i / 40
  const x = START.x + (FIN.x - START.x) * t
  const z = START.z + (FIN.z - START.z) * t
  const cableY = y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * 1.4
  const clr = cableY - terrainHeight(x, z)
  if (clr < minClr && t > 0.03) { minClr = clr; minAt = `t=${t.toFixed(2)} (${x.toFixed(0)},${z.toFixed(0)})` }
}
console.log(`мин. клиренс троса: ${minClr.toFixed(1)} м в ${minAt}; ноги (−1.45): ${(minClr - 1.45).toFixed(1)} м`)
console.log('здания в полосе трассы (±8 м от линии):')
for (const t of towns) for (const b of t.buildings) {
  // расстояние точки здания до ЛИНИИ старт-финиш
  const ax = START.x, az = START.z, bx = FIN.x, bz = FIN.z
  const abx = bx - ax, abz = bz - az
  const L = Math.hypot(abx, abz)
  const tt = ((b.cx - ax) * abx + (b.cz - az) * abz) / (L * L)
  if (tt < 0.02 || tt > 0.98) continue
  const px = ax + abx * tt, pz = az + abz * tt
  const d = Math.hypot(b.cx - px, b.cz - pz)
  if (d < 8 + Math.max(b.w, b.d) / 2) console.log(`  !! ${t.name} ${b.type} (${b.cx.toFixed(0)},${b.cz.toFixed(0)}) h=${b.h} d=${d.toFixed(1)}`)
}
console.log('(пусто = чисто)')
