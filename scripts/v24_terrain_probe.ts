// v24: быстрая проверка профиля карьера
import { terrainHeight, isWater, QUARRY } from '../src/lib/game/world'

const Q = QUARRY
const at = (r: number, phi = 0) => terrainHeight(Q.x + Math.cos(phi) * r, Q.z + Math.sin(phi) * r)

const checks: [string, number, number, number][] = [
  ['дно центра (floor)', 0, Q.floorH, 0.3],
  ['подводный откос середина', Q.poolR - 8, -2.9, 1.2],
  ['берег b2 (склон)', Q.poolR - 3.5, 1.9, 1.0],
  ['уступ 2 плато', Q.b2R - 10, Q.b2H, 0.25],
  ['стена 2 середина', Q.b2R, 5.8, 0.6],
  ['уступ 1 плато', Q.b1R - 10, Q.b1H, 0.25],
  ['стена 1 середина', Q.b1R, 10.85, 0.6],
  ['верхняя берма', Q.b1R + 15, Q.rimH, 0.25],
  ['кромка', Q.rimR, Q.rimH, 0.4],
  ['за кромкой +20', Q.rimR + 20, NaN, 0], // просто печатаем
]
let fail = 0
for (const [name, r, exp, tol] of checks) {
  const h = at(r)
  const ok = Number.isNaN(exp) || Math.abs(h - exp) < tol
  if (!ok) fail++
  console.log(`${ok ? '✓' : '✗'} ${name} r=${r}: h=${h.toFixed(2)}${Number.isNaN(exp) ? '' : ` (ожидалось ${exp}±${tol})`}`)
}

// серпантин: высота дороги на её оси
const pts: number[] = []
const PHI0 = 0, PHI1 = 2.8, R0 = 108, R1 = 68, H0 = 13.4, H1 = 3.4
for (let i = 0; i <= 20; i++) {
  const t = i / 20
  const phi = PHI0 + (PHI1 - PHI0) * t
  const r = R0 + (R1 - R0) * t
  const h = H0 + (H1 - H0) * t
  pts.push(Q.x + Math.cos(phi) * r, Q.z + Math.sin(phi) * r, h)
}
let roadFail = 0
for (let i = 0; i < pts.length; i += 3) {
  const th = terrainHeight(pts[i], pts[i + 1])
  if (Math.abs(th - pts[i + 2]) > 0.12) { roadFail++; console.log(`✗ серпантин t=${i / 3}: террейн ${th.toFixed(2)} vs дорога ${pts[i + 2].toFixed(2)}`) }
}
console.log(roadFail === 0 ? '✓ серпантин: 21 точка дороги лежит на террейне' : `✗ серпантин: ${roadFail} расхождений`)

// вода в котловане
const w1 = isWater(Q.x, Q.z)
const w2 = isWater(Q.x + 40, Q.z + Math.sin(0) * 0)
const w3 = !isWater(Q.x + 70, Q.z)
console.log(`${w1 && w2 && w3 ? '✓' : '✗'} вода: центр=${w1} r40=${w2} берег(70)=${!w3}`)

// максимальный уклон стен (проходимость) — по нескольким лучам
let maxSlope = 0, msAt = ''
for (let phi = 0; phi < Math.PI * 2; phi += Math.PI / 12) {
  for (let r = 30; r < 130; r += 0.25) {
    const h0 = at(r, phi), h1 = at(r + 0.25, phi)
    const slope = Math.abs(h1 - h0) / 0.25
    if (slope > maxSlope) { maxSlope = slope; msAt = `phi=${(phi * 180 / Math.PI).toFixed(0)}° r=${r}` }
  }
}
console.log(`максимальный уклон профиля: ${(Math.atan(maxSlope) * 180 / Math.PI).toFixed(0)}° в ${msAt} (порог проходимости ~45°)`)

// производительность
const t0 = performance.now()
for (let i = 0; i < 200000; i++) terrainHeight((Math.random() - 0.5) * 1600, (Math.random() - 0.5) * 1600)
console.log(`200k вызовов terrainHeight: ${(performance.now() - t0).toFixed(0)} мс`)
process.exit(fail + roadFail > 0 ? 1 : 0)
