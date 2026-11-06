// ============================================================
// v40 «ЗАБОР»: аудит заборов до фикса.
// Проходит по периметрам военной базы и фермы РОВНО так,
// как это делает генератор (те же сегменты/шаги/пропуски),
// и считает: дыры (skip), ступени между сегментами,
// перепад высот внутри сегмента (эффект «висит/утонул»).
// Запуск: bun scripts/fence_audit.ts
// ============================================================
import { terrainHeight } from '../src/lib/game/world'

const MIL = { x: 60, z: -140, R: 95 }     // ВОЕННАЯ БАЗА «ЩИТ»
const FARM = { x: 40, z: 180, FR: 52 }    // ФЕРМА «ЗАРЕЧЬЕ»

function auditMil() {
  let holes = 0, segs = 0
  let maxStep = 0, maxDip = 0, minY = Infinity, maxY = -Infinity
  let prevFy: number | null = null
  const steps: number[] = []
  for (let side = 0; side < 4; side++) {
    for (let seg = -MIL.R; seg < MIL.R; seg += 6) {
      if ((side === 0 || side === 2) && Math.abs(seg + 3) < 7) continue // ворота
      const horiz = side === 0 || side === 2
      const fx = side === 1 ? MIL.x + MIL.R : side === 3 ? MIL.x - MIL.R : MIL.x + seg + 3
      const fz = side === 0 ? MIL.z - MIL.R : side === 2 ? MIL.z + MIL.R : MIL.z + seg + 3
      const fy = terrainHeight(fx, fz)
      // перепад ВНУТРИ сегмента: края сегмента длиной 6 м
      const e1 = horiz ? terrainHeight(fx - 3, fz) : terrainHeight(fx, fz - 3)
      const e2 = horiz ? terrainHeight(fx + 3, fz) : terrainHeight(fx, fz + 3)
      const dip = Math.max(Math.abs(e1 - fy), Math.abs(e2 - fy))
      if (fy < 1) { holes++; continue }
      segs++
      maxY = Math.max(maxY, fy); minY = Math.min(minY, fy)
      maxDip = Math.max(maxDip, dip)
      if (prevFy !== null) { const s = Math.abs(fy - prevFy); maxStep = Math.max(maxStep, s); steps.push(s) }
      prevFy = fy
    }
    prevFy = null
  }
  console.log('=== ВОЕННАЯ БАЗА (R=95, слэбы 6 м, 2.4 м) ===')
  console.log(`сегментов: ${segs}, ДЫР (fy<1 → continue): ${holes}`)
  console.log(`высоты: ${minY.toFixed(2)} .. ${maxY.toFixed(2)} м`)
  console.log(`макс. ступень между соседями: ${maxStep.toFixed(2)} м`)
  console.log(`макс. перепад внутри сегмента (центр vs край): ${maxDip.toFixed(2)} м → низ плиты висит/топит`)
}

function auditFarm() {
  let holes = 0, segs = 0
  let maxStep = 0, maxDip = 0, minY = Infinity, maxY = -Infinity
  let prevFy: number | null = null
  for (let side = 0; side < 4; side++) {
    for (let seg = -FARM.FR; seg < FARM.FR; seg += 3) {
      if ((side === 0 || side === 2) && Math.abs(seg + 1.5) < 4) continue // ворота
      const horiz = side === 0 || side === 2
      const fx = side === 1 ? FARM.x + FARM.FR : side === 3 ? FARM.x - FARM.FR : FARM.x + seg + 1.5
      const fz = side === 0 ? FARM.z - FARM.FR : side === 2 ? FARM.z + FARM.FR : FARM.z + seg + 1.5
      const fy = terrainHeight(fx, fz)
      const e1 = horiz ? terrainHeight(fx - 1.5, fz) : terrainHeight(fx, fz - 1.5)
      const e2 = horiz ? terrainHeight(fx + 1.5, fz) : terrainHeight(fx, fz + 1.5)
      const dip = Math.max(Math.abs(e1 - fy), Math.abs(e2 - fy))
      if (fy < 1.5) { holes++; continue }
      segs++
      maxY = Math.max(maxY, fy); minY = Math.min(minY, fy)
      maxDip = Math.max(maxDip, dip)
      if (prevFy !== null) maxStep = Math.max(maxStep, Math.abs(fy - prevFy))
      prevFy = fy
    }
    prevFy = null
  }
  console.log('=== ФЕРМА (FR=52, рельсы 3 м × 1.05, БЕЗ столбов) ===')
  console.log(`сегментов: ${segs}, ДЫР (fy<1.5 → continue): ${holes}`)
  console.log(`высоты: ${minY.toFixed(2)} .. ${maxY.toFixed(2)} м`)
  console.log(`макс. ступень между соседями: ${maxStep.toFixed(2)} м`)
  console.log(`макс. перепад внутри сегмента: ${maxDip.toFixed(2)} м`)
}

// углы: насколько флаттен не дотягивает (k<1 → природный рельеф подмешан)
function auditCorners() {
  console.log('=== УГЛЫ (флаттен-бленд) ===')
  const pts: [string, number, number][] = [
    ['база СЗ', MIL.x - MIL.R, MIL.z - MIL.R], ['база СВ', MIL.x + MIL.R, MIL.z - MIL.R],
    ['база ЮЗ', MIL.x - MIL.R, MIL.z + MIL.R], ['база ЮВ', MIL.x + MIL.R, MIL.z + MIL.R],
    ['ферма СЗ', FARM.x - FARM.FR, FARM.z - FARM.FR], ['ферма СВ', FARM.x + FARM.FR, FARM.z - FARM.FR],
    ['ферма ЮЗ', FARM.x - FARM.FR, FARM.z + FARM.FR], ['ферма ЮВ', FARM.x + FARM.FR, FARM.z + FARM.FR],
  ]
  for (const [n, x, z] of pts) console.log(`${n}: h=${terrainHeight(x, z).toFixed(2)} (ожидание плоских ${n.startsWith('база') ? 26 : 18})`)
}

auditMil()
auditFarm()
auditCorners()
