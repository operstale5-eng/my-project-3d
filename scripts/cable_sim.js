// ============================================================
// Симуляция встреч кабин канатки «ЗАРЯ» (v39).
// Точная копия математики: speedAt + ropeOffAt + флип на концах.
// Ищем: min зазор между ЛЮБОЙ парой кабин за длительное время
// при разных ropeOff / stationGap. Кабина: W=1.9 (поперёк), D=1.6.
// Встреча «визуальна», если |di−dj| < 2.6 (длина корпуса+запас)
// → тогда нужен боковой зазор ≥ 0.15 м.
// Запуск: node scripts/cable_sim.js
// ============================================================
const CABLE_LEN = Math.hypot(-105 - 105, -385 - 245) // 664.08
const SPEED = 6.2, SPEED_ST = 1.4, ST_ZONE = 16
const CAB_W = 1.9, CAB_D = 1.6
const PER_ROPE = 3

function speedAt(d) {
  const near = Math.min(Math.abs(d), Math.abs(CABLE_LEN - d))
  if (near >= ST_ZONE) return SPEED
  const k = Math.max(0.12, near / ST_ZONE)
  return SPEED_ST + (SPEED - SPEED_ST) * k * k
}

// параметризуемая геометрия разнеса
function makeRopeOff(mid, gap) {
  return d => {
    const t = Math.min(d, CABLE_LEN - d)
    if (t >= 12) return mid
    const k = Math.max(0, (t - 1.5) / 10.5)
    const s = k * k * (3 - 2 * k)
    return gap + (mid - gap) * s
  }
}

function simulate(ropeOffAt, minutes = 12) {
  // старт как в конструкторе CableCarSystem
  const cabs = []
  for (let i = 0; i < 6; i++) {
    const side = i < PER_ROPE ? 1 : -1
    const k = i % PER_ROPE
    const d = CABLE_LEN * (k + 0.5) / PER_ROPE
    cabs.push({ d, side, dir: side })
  }
  let minGap = Infinity, minGapAt = null, minT = 0
  const dt = 0.05
  let t = 0
  const T = minutes * 60
  while (t < T) {
    for (const c of cabs) {
      const v = speedAt(c.d) * c.dir
      c.d += v * dt
      if (c.d >= CABLE_LEN) { c.d = CABLE_LEN; c.side = -1; c.dir = -1 }
      if (c.d <= 0) { c.d = 0; c.side = 1; c.dir = 1 }
    }
    // попарные проверки
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
      const A = cabs[a], B = cabs[b]
      const dd = Math.abs(A.d - B.d)
      if (dd < CAB_D + 1.0) { // корпуса могут визуально пересечься
        const sep = ropeOffAt((A.d + B.d) / 2) * (A.side === B.side ? 0 : 2)
        // боковой зазор между корпусами
        const gap = sep - CAB_W
        if (gap < minGap) { minGap = gap; minGapAt = { dA: A.d, dB: B.d, sideA: A.side, sideB: B.side }; minT = t }
      }
    }
    t += dt
  }
  return { minGap, minGapAt, minT }
}

console.log('CABLE_LEN =', CABLE_LEN.toFixed(2))
for (const [mid, gap, mins] of [[1.75, 1.05, 60], [1.75, 0.55, 60]]) {
  const r = simulate(makeRopeOff(mid, gap), mins)
  console.log(`mid=${mid} gap=${gap} ${mins}мин: минимальный зазор кабин = ${r.minGap.toFixed(2)} м @ t=${r.minT.toFixed(1)} с, ${JSON.stringify(r.minGapAt)}`)
}
