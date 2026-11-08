// ============================================================
// v52_probe_zip.ts — выбор трассы ТРОСОВОГО СПУСКА «СТРЕЛА»
// (v52): от МЕТЕО «ВЕЕР» (высшая точка 27.6) вниз. Критерии:
//   1) клиренс троса над рельефом ≥ 4 м (деревья до ~10 м —
//      старт/финиш выбираем по факту, трос считается от башни);
//   2) посадочная площадка ровная (разброс высот ≤ 1.5 м в
//      радиусе 6 м);
//   3) трасса не проходит сквозь флаттены зданий (проверка
//      изоляции от TOWNS_LAYOUT.flat).
// Запуск: npx tsx scripts/v52_probe_zip.ts
// ============================================================
import { TOWNS_LAYOUT, METEO, terrainHeight } from '../src/lib/game/world'

const START = { x: METEO.x, z: METEO.z, y: METEO.baseH }

const CANDIDATES = [
  { name: 'ЛУГОВОЕ поле', x: -180, z: -160 },
  { name: 'ЛУГОВОЕ север', x: -195, z: -195 },
  { name: 'ПРИМОРСК вост', x: -340, z: -330 },
  { name: 'ОБСЕРВАТОРИЯ', x: -150, z: -420 },
  { name: 'АРТЕЗИАН', x: -30, z: -360 },
]

console.log('=== СТАРТ: МЕТЕО «ВЕЕР»', START, '===')
for (const c of CANDIDATES) {
  const dist = Math.hypot(c.x - START.x, c.z - START.z)
  // профиль рельефа вдоль линии
  let minH = Infinity, maxH = -Infinity, minAt = ''
  for (let t = 0.05; t <= 0.95; t += 0.05) {
    const x = START.x + (c.x - START.x) * t
    const z = START.z + (c.z - START.z) * t
    const h = terrainHeight(x, z)
    if (h < minH) { minH = h; minAt = `t=${t.toFixed(2)} (${x.toFixed(0)},${z.toFixed(0)})` }
    if (h > maxH) maxH = h
  }
  // посадочная площадка: ровность
  let spread = 0
  const baseY = terrainHeight(c.x, c.z)
  for (let a = 0; a < 8; a++) {
    const px = c.x + Math.cos(a * Math.PI / 4) * 6
    const pz = c.z + Math.sin(a * Math.PI / 4) * 6
    spread = Math.max(spread, Math.abs(terrainHeight(px, pz) - baseY))
  }
  // изоляция от чужих флаттенов (вдоль линии, станции)
  let isolation = Infinity
  for (const t of [0, 0.5, 1]) {
    const x = START.x + (c.x - START.x) * t
    const z = START.z + (c.z - START.z) * t
    for (const tw of TOWNS_LAYOUT) {
      if (tw.kind === 'meteo') continue
      const d = Math.hypot(x - tw.x, z - tw.z) - tw.flat
      if (d < isolation) isolation = d
    }
  }
  console.log(
    `${c.name.padEnd(16)} dist=${dist.toFixed(0)}м  финишY=${baseY.toFixed(1)}  перепад=${(START.y - baseY).toFixed(1)}м (${((START.y - baseY) / dist * 100).toFixed(1)}%)`,
  )
  console.log(
    `   рельеф по трассе: min=${minH.toFixed(1)} (${minAt}) max=${maxH.toFixed(1)}  посадка-разброс=${spread.toFixed(2)}м  изоляция-флаттен=${isolation.toFixed(0)}м`,
  )
}

// детальный профиль лучшего (ЛУГОВОЕ поле) — клиренс троса
// (прямой трос от башни 27.6+3.5=31.1 до финиша)
console.log('\n=== ПРОФИЛЬ «ЛУГОВОЕ поле»: клиренс прямого троса от башни h=+3.5 ===')
const FIN = { x: -180, z: -160 }
const TOWER_H = 3.5
const y0 = START.y + TOWER_H
const y1 = terrainHeight(FIN.x, FIN.z) + 2.0
const dist = Math.hypot(FIN.x - START.x, FIN.z - START.z)
for (let i = 0; i <= 20; i++) {
  const t = i / 20
  const x = START.x + (FIN.x - START.x) * t
  const z = START.z + (FIN.z - START.z) * t
  const cableY = y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * 1.2  // лёгкий провис 1.2 м
  const groundY = terrainHeight(x, z)
  console.log(`t=${t.toFixed(2)} (${x.toFixed(0)}, ${z.toFixed(0)})  трос=${cableY.toFixed(1)}  земля=${groundY.toFixed(1)}  клиренс=${(cableY - groundY).toFixed(1)}`)
}
