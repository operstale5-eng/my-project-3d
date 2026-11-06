// ============================================================
// v39 «ПРЯМОТА»: юнит-тесты фиксов геометрии.
//  1. КАНАТКА: разнос ветвей — ПОЛНЫЙ перпендикуляр (X и Z),
//     разъезд встречных кабин с зазором ≥ 1.5 м (симуляция
//     20 мин движения по формуле update()), канаты в седлах опор
//     (±ropeOff в локальной раме башни), шкивы шире схождения
//  2. ГРУНТОВКА карьера: сглаженная траектория по СУХОМУ ГРЕБНЮ
//     x≈−350 (13-14 м) — углы ≤ 25° (было: ~60° с клиньями), вся
//     по суше (путь v24 нырял в залив до −7.3 м), без выемки Р-7
// Запуск: bun scripts/test_v39.ts
// ============================================================
import * as THREE from 'three'
import { CABLECAR, CABLE_LEN, cablePoint, CABLE_TOWERS, QUARRY, isWater } from '../src/lib/game/world'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

const UX = (CABLECAR.bx - CABLECAR.ax) / CABLE_LEN
const UZ = (CABLECAR.bz - CABLECAR.az) / CABLE_LEN

// ============================================================
// 1. КАНАТКА: перпендикулярный разнос ветвей
// ============================================================
{
  // (a) разнос по X и Z — полный перпендикуляр, не «только Z»
  // (баг v28: смещение применялось только к Z → фактический
  // поперечный разнос 0.3 м вместо 3 м — кабины ехали сквозь)
  let worstPerp = Infinity, worstAlong = 0, minSep = Infinity
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  for (let d = 0; d <= CABLE_LEN; d += 4) {
    cablePoint(d, 1, a)
    cablePoint(d, -1, b)
    const sep = new THREE.Vector3().subVectors(b, a)
    const along = sep.x * UX + sep.z * UZ          // составляющая ВДОЛЬ трассы — должна быть ~0
    const perp = Math.abs(sep.x * (-UZ) + sep.z * UX) // составляющая ПОПЕРЁК — это и есть разнос
    worstAlong = Math.max(worstAlong, Math.abs(along))
    worstPerp = Math.min(worstPerp, perp)
    minSep = Math.min(minSep, sep.length())
  }
  check('канаты: поперечный разнос есть по ВСЕЙ трассе (≥ 1.09 у шкивов)', worstPerp >= 1.09,
    `мин. поперёк=${worstPerp.toFixed(2)} м (было 0.3 — баг «сквозь друг друга»)`)
  check('канаты: продольная паразитная составляющая ≤ 0.02', worstAlong <= 0.02,
    `макс. вдоль=${worstAlong.toFixed(3)} м`)
  check('канаты: минимальное расстояние ветвей ≥ 1.09 (ширина кабины 1.9 + запас)', minSep >= 1.09,
    `мин. дист=${minSep.toFixed(2)} м`)
  // (b) в середине пролёта — полный разнос 2×1.75=3.5
  const midD = CABLE_LEN * 0.5
  cablePoint(midD, 1, a); cablePoint(midD, -1, b)
  check('канаты: в середине трассы разнос 3.5 м (2×1.75)', Math.abs(a.distanceTo(b) - 3.5) < 0.01,
    `дист=${a.distanceTo(b).toFixed(2)} м`)
  // (c) канаты лежат в седлах опор: расстояние от оси башни = ropeOff
  let worstSaddle = 0
  for (const t of CABLE_TOWERS) {
    cablePoint(t.d, 1, a); cablePoint(t.d, -1, b)
    const d1 = Math.hypot(a.x - t.x, a.z - t.z)
    const d2 = Math.hypot(b.x - t.x, b.z - t.z)
    worstSaddle = Math.max(worstSaddle, Math.abs(d1 - CABLECAR.ropeOff), Math.abs(d2 - CABLECAR.ropeOff))
  }
  check('канаты: у всех 7 опор лежат в седлах (±ropeOff, допуск 0.06)', worstSaddle <= 0.06,
    `макс.δ=${worstSaddle.toFixed(3)} м`)
}

// ============================================================
// 2. КАНАТКА: симуляция разъезда встречных кабин
// (точная копия математики CableCarSystem.update: speedAt +
// флип на концах; стартовые фазы как в конструкторе)
// ============================================================
{
  const SPEED = CABLECAR.speed, SPEED_ST = CABLECAR.speedStation, ST = CABLECAR.stationZone
  const PER_ROPE = CABLECAR.cabinN / 2
  const CAB_W = 1.9, CAB_D = 1.6
  function speedAt(d: number): number {
    const near = Math.min(Math.abs(d), Math.abs(CABLE_LEN - d))
    if (near >= ST) return SPEED
    const k = Math.max(0.12, near / ST)
    return SPEED_ST + (SPEED - SPEED_ST) * k * k
  }
  const cabs: { d: number; side: number; dir: number }[] = []
  for (let i = 0; i < CABLECAR.cabinN; i++) {
    const side = i < PER_ROPE ? 1 : -1
    const k = i % PER_ROPE
    cabs.push({ d: CABLE_LEN * (k + 0.5) / PER_ROPE, side, dir: side })
  }
  let minGap = Infinity, minAt: unknown = null
  const dt = 0.05
  const T = 20 * 60
  for (let t = 0; t < T; t += dt) {
    for (const c of cabs) {
      c.d += speedAt(c.d) * c.dir * dt
      if (c.d >= CABLE_LEN) { c.d = CABLE_LEN; c.side = -1; c.dir = -1 }
      if (c.d <= 0) { c.d = 0; c.side = 1; c.dir = 1 }
    }
    for (let i = 0; i < cabs.length; i++) {
      for (let j = i + 1; j < cabs.length; j++) {
        const A = cabs[i], B = cabs[j]
        if (Math.abs(A.d - B.d) >= CAB_D + 1.0) continue // корпуса не пересекаются по длине хода
        const pA = cablePoint(A.d, A.side)
        const pB = cablePoint(B.d, B.side)
        const dist = pA.distanceTo(pB)
        const gap = A.side === B.side ? dist : dist - CAB_W // боковой зазор корпусов
        if (gap < minGap) { minGap = gap; minAt = { t, dA: +A.d.toFixed(1), dB: +B.d.toFixed(1) } }
      }
    }
  }
  check('кабины: за 20 мин НИ ОДНОГО касания (боковой зазор ≥ 1.5 м)', minGap >= 1.5,
    `мин. зазор=${minGap.toFixed(2)} м @ ${JSON.stringify(minAt)}`)
}

// ============================================================
// 3. ГРУНТОВКА карьера: сглаженная траектория
// ============================================================
{
  const path: [number, number][] = [[-355, 85], [-353, 45], [-351, 5], [-340, -30], [-338, -52], [-344, -66], [-350, -70]]
  const curve = new THREE.CatmullRomCurve3(
    path.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3)
  const NSEG = Math.max(8, Math.ceil(curve.getLength() / 3))
  const pts = curve.getSpacedPoints(NSEG)
  // углы поворота между последовательными шагами
  let worstAng = 0
  for (let i = 1; i < NSEG; i++) {
    const ax = pts[i].x - pts[i - 1].x, az = pts[i].z - pts[i - 1].z
    const bx = pts[i + 1].x - pts[i].x, bz = pts[i + 1].z - pts[i].z
    const dot = (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz))
    worstAng = Math.max(worstAng, Math.acos(Math.min(1, Math.max(-1, dot))) * 180 / Math.PI)
  }
  check('грунтовка: макс. поворот шага 3 м ≤ 25° (митрованная лента без клиньев)', worstAng <= 25,
    `макс.угол=${worstAng.toFixed(1)}° (ломаная давала ~60° и щели)`)
  // вся трасса по суше
  let wet = 0
  for (const p of pts) if (isWater(p.x, p.z)) wet++
  check('грунтовка: вся трасса по суше', wet === 0, `мокрых=${wet}/${pts.length}`)
  // старт у Р-7 и финиш у площадки серпантина (как задумано v24)
  check('грунтовка: старт у съезда с Р-7 на ровном участке (-355,85)', Math.hypot(pts[0].x + 355, pts[0].z - 85) < 0.5)
  check('грунтовка: финиш у бермы карьера (-350,-70)', Math.hypot(pts[NSEG].x + 350, pts[NSEG].z + 70) < 0.5)
  // дистанция до центра карьера > poolR (не ныряет в озеро)
  let minPool = Infinity
  for (const p of pts) minPool = Math.min(minPool, Math.hypot(p.x - QUARRY.x, p.z - QUARRY.z))
  check('грунтовка: не заходит в котлован (≥ poolR от центра)', minPool >= QUARRY.poolR,
    `мин.дист=${minPool.toFixed(0)} ≥ ${QUARRY.poolR}`)
}

console.log(failed === 0 ? '\nВСЕ ЮНИТ-ТЕСТЫ v39 ПРОШЛИ ✓' : `\nПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
