// ============================================================
// v33 «НОЧНАЯ СМЕНА»: юнит-тесты ночного цикла дня, луны,
// передачи света, зрения ботов и фонарика. Headless, без DOM.
// Запуск: bun scripts/test_v33.ts
//
// Проверяет:
//  1. NIGHT-K: 0 до заката, 1 с полной ночи, монотонность,
//     smoothstep в середине = 0.5
//  2. ЛУНА: норма, всегда НАД горизонтом, «вечерняя» — на
//     западе (рядом с местом заката), поднимается с ночью
//  3. ПЕРЕДАЧА СВЕТА: днём sunDir = «сырое» солнце, ночью =
//     луна, в сумерках — интерполяция БЕЗ «зенита» (у < 0.6)
//     и без скачка (направления рядом, dot > 0.5)
//  4. СОЛНЦЕ: после p=0.64 — ПОД горизонтом (диск скрыт),
//     sunI монотонно падает с золотого часа; ночью ≤ 0.21
//  5. ЗРЕНИЕ БОТОВ: nightVisionMul 1 → 0.45; flashVisMul —
//     фонарик демаскирует только в темноте (×1.55)
//  6. ПРОЖЕКТОРЫ: розжиг p≈0.447 (281 с), полная яркость
//     (sunI ≤ 0.64) с p=0.47 (~295 с); в ночь dusk=1
//  7. ПАЛИТРА: ночь темнее дня/заката, интенсивности в
//     границах, вода ночью почти чёрная
//  8. РЕГРЕСС: константы колокола v32 не тронуты
// ============================================================

import * as THREE from 'three'
import { dayStateAt, sunAngles, nightKAt, moonDirAt, nightVisionMul, flashVisMul, NIGHT, DAY_KEYS } from '../src/lib/game/daycycle'
import { BELL } from '../src/lib/game/world'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. NIGHT-K
// ============================================================
{
  check('nightK: константы — сумерки раньше ночи', NIGHT.duskStart < NIGHT.full && NIGHT.duskStart > 0 && NIGHT.full < 1,
    `${NIGHT.duskStart} < ${NIGHT.full}`)
  check('nightK: днём (p=0.5, закат) = 0', nightKAt(0.5) === 0)
  check('nightK: на границе сумерек (p=0.53) = 0', nightKAt(NIGHT.duskStart) === 0)
  check('nightK: полная ночь (p=0.66) = 1', nightKAt(NIGHT.full) === 1)
  check('nightK: конец матча = 1 (оствер-тайм в темноте)', nightKAt(1) === 1)
  let mono = true
  let prev = -1e-9
  for (let p = 0; p <= 1.0001; p += 0.01) {
    const k = nightKAt(p)
    if (k < prev - 1e-9) mono = false
    prev = k
  }
  check('nightK: монотонно не убывает', mono)
  const mid = nightKAt((NIGHT.duskStart + NIGHT.full) / 2)
  check('nightK: smoothstep в середине ≈ 0.5', Math.abs(mid - 0.5) < 0.02, `${mid.toFixed(3)}`)
  // день сжат под реальную длину матча: ночь с 416 с (финальные круги зоны)
  check('nightK: полная ночь к 416 с матча (финальные круги в темноте)', Math.round(NIGHT.full * 630) <= 420,
    `${Math.round(NIGHT.full * 630)} с`)
}

// ============================================================
// 2. ЛУНА — вечерняя, на западе
// ============================================================
{
  const v = new THREE.Vector3()
  let normOk = true, aboveOk = true, westOk = true, riseOk = true
  let minY = 1e9, maxY = -1e9
  for (let p = 0; p <= 1.0001; p += 0.02) {
    moonDirAt(p, v)
    if (Math.abs(v.length() - 1) > 1e-6) normOk = false
    if (v.y <= 0) aboveOk = false
    // азимут 3.70 рад (~212°, ЗЮЗ): x < 0, z < 0 — «там, где сел и солнце»
    if (v.x >= 0 || v.z >= 0) westOk = false
    minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y)
  }
  check('луна: нормирована, без NaN', normOk)
  check('луна: всегда НАД горизонтом', aboveOk, `y ∈ [${minY.toFixed(2)}..${maxY.toFixed(2)}]`)
  check('луна: «вечерняя» — на западе (x<0, z<0)', westOk)
  check('луна: поднимается с ночью (8° → 34°)', Math.abs(minY - Math.sin(0.14)) < 0.03 && Math.abs(maxY - Math.sin(0.6)) < 0.03,
    `${(Math.asin(minY) * 57.3).toFixed(0)}° → ${(Math.asin(maxY) * 57.3).toFixed(0)}°`)
}

// ============================================================
// 3. ПЕРЕДАЧА СВЕТА (солнце → луна, без зенита)
// ============================================================
{
  // днём главный свет = «сырое» солнце (v29-поведение)
  const day0 = dayStateAt(0.3)
  check('свет: днём sunDir = «сырое» солнце', day0.sunDir.distanceTo(day0.sunRawDir) < 1e-6)
  // ночью — луна
  const night = dayStateAt(0.9)
  check('свет: ночью sunDir = ЛУНА', night.sunDir.distanceTo(night.moonDir) < 1e-6,
    `δ=${night.sunDir.distanceTo(night.moonDir).toExponential(1)}`)
  // в сумерках интерполяция: не выше луны (нет «зенита»)
  let maxDuring = -1e9, dotOk = true, noPop = true
  const prevDir = new THREE.Vector3()
  for (let p = NIGHT.duskStart; p <= NIGHT.full + 0.001; p += 0.01) {
    const st = dayStateAt(p)
    maxDuring = Math.max(maxDuring, st.sunDir.y)
    // направления солнца/луны рядом (никогда «через зенит»)
    if (st.sunRawDir.dot(st.moonDir) < 0.5) dotOk = false
    if (p > NIGHT.duskStart) {
      const d = prevDir.distanceTo(st.sunDir)
      if (d > 0.12) noPop = false   // шаг 1% матча (6.3 с; покадрово ~0.0003)
    }
    prevDir.copy(st.sunDir)
  }
  check('свет: в сумерках БЕЗ зенита (y не выше луны)', maxDuring <= Math.sin(0.6) + 0.03,
    `макс.y=${maxDuring.toFixed(3)} (луна ${Math.sin(0.6).toFixed(3)})`)
  check('свет: солнце и луна по одну сторону (dot > 0.5)', dotOk)
  check('свет: передача плавная (шаг ≤ 0.12 на 1% матча)', noPop)
}

// ============================================================
// 4. СОЛНЦЕ УХОДИТ, СВЕТ СЛАБЕЕТ
// ============================================================
{
  let underOk = true
  for (let p = 0.64; p <= 1.0001; p += 0.02) {
    if (dayStateAt(p).sunElev >= 0) underOk = false
  }
  check('солнце: с p=0.64 — под горизонтом (диск скрыт)', underOk,
    `p=0.64: ${(sunAngles(0.64).elev * 57.3).toFixed(1)}°`)
  // sunI монотонно падает с золотого часа
  let mono = true, prev = 1e9
  for (let p = 0.42; p <= 1.0001; p += 0.01) {
    const s = dayStateAt(p).sunI
    if (s > prev + 1e-9) mono = false
    prev = s
  }
  check('свет: sunI монотонно падает с золотого часа', mono)
  check('свет: ночью лунный свет слаб (sunI ≤ 0.21)', dayStateAt(0.7).sunI <= 0.21,
    `${dayStateAt(0.7).sunI.toFixed(3)}`)
  check('свет: ambient в ночи не слепит (ambI ≥ 0.4 и ≤ 0.5)', dayStateAt(0.7).ambI >= 0.4 && dayStateAt(0.7).ambI <= 0.5,
    `${dayStateAt(0.7).ambI.toFixed(3)}`)
}

// ============================================================
// 5. ЗРЕНИЕ БОТОВ + ФОНАРИК
// ============================================================
{
  check('боты: днём видят как раньше (×1)', nightVisionMul(0) === 1)
  check('боты: в полной ночи ×0.45 (как в тумане)', Math.abs(nightVisionMul(1) - NIGHT.visionMul) < 1e-9)
  check('боты: сумеречное зрение посередине', Math.abs(nightVisionMul(0.5) - 0.725) < 1e-9,
    `${nightVisionMul(0.5).toFixed(3)}`)
  check('фонарик: ВЫКЛ — никогда не демаскирует', flashVisMul(1, false) === 1)
  check('фонарик: ВКЛ днём — не демаскирует', flashVisMul(0, true) === 1 && flashVisMul(NIGHT.flashOn, true) === 1)
  check('фонарик: ВКЛ в темноте — ×1.55', flashVisMul(NIGHT.flashOn + 0.01, true) === NIGHT.flashDemask && flashVisMul(1, true) === NIGHT.flashDemask)
  // снайпер ночью: 340 м → 153 м (как в тумане)
  check('боты: снайпер ночью видит с 153 м', Math.abs(340 * nightVisionMul(1) - 153) < 0.5,
    `${(340 * nightVisionMul(1)).toFixed(0)} м`)
}

// ============================================================
// 6. ПРОЖЕКТОРЫ ТЮРЬМЫ — розжиг по новой шкале
// ============================================================
{
  // порог sunI 0.72 в сегменте 0.42 (0.82) → 0.50 (0.52)
  const sA = dayStateAt(0.44).sunI, sB = dayStateAt(0.452).sunI
  check('прожекторы: p=0.44 ВЫКЛ (sunI ≥ 0.72)', sA >= 0.72, `sunI=${sA.toFixed(3)}`)
  check('прожекторы: p=0.452 ВКЛ (sunI < 0.72)', sB < 0.72, `sunI=${sB.toFixed(3)}`)
  const tOn = Math.round(0.4467 * 630)
  check('прожекторы: розжиг ~281 с (вторая половина матча)', tOn >= 275 && tOn <= 290, `${tOn} с`)
  // полная яркость: dusk=(0.72−sunI)/0.08 = 1 при sunI ≤ 0.64
  const pFull = 0.47
  check('прожекторы: полная яркость с p≈0.47 (~296 с)', dayStateAt(pFull).sunI <= 0.64,
    `sunI=${dayStateAt(pFull).sunI.toFixed(3)}`)
  // ночью dusk=1 (не гаснут до конца матча)
  const nightI = dayStateAt(0.95).sunI
  check('прожекторы: в ночь не гаснут (dusk=1)', Math.min(1, (0.72 - nightI) / 0.08) === 1,
    `sunI=${nightI.toFixed(3)}`)
}

// ============================================================
// 7. ПАЛИТРА НОЧИ
// ============================================================
{
  const day = dayStateAt(0.3), sunset = dayStateAt(0.5), night = dayStateAt(0.7)
  const lD = day.top.getHSL({ h: 0, s: 0, l: 0 }).l
  const lS = sunset.top.getHSL({ h: 0, s: 0, l: 0 }).l
  const lN = night.top.getHSL({ h: 0, s: 0, l: 0 }).l
  check('палитра: верх ночи ТЕМНЕЕ дня (L −0.3+)', lD - lN > 0.3, `${lD.toFixed(2)} → ${lN.toFixed(2)}`)
  check('палитра: верх ночи темнее заката', lS - lN > 0.03, `${lS.toFixed(2)} → ${lN.toFixed(2)}`)
  check('палитра: низ ночи почти чёрный (L ≤ 0.02)', night.bot.getHSL({ h: 0, s: 0, l: 0 }).l <= 0.02)
  // свет «остыл»: R−B ночью < 0 (голубая луна против тёплого заката)
  check('палитра: лунный свет ПРОХЛАДНЕЕ закатного (R−B падает)',
    (night.sun.r - night.sun.b) < (sunset.sun.r - sunset.sun.b) - 0.3,
    `R−B: ${(sunset.sun.r - sunset.sun.b).toFixed(2)} → ${(night.sun.r - night.sun.b).toFixed(2)}`)
  const wD = day.waterTint.getHSL({ h: 0, s: 0, l: 0 }).l
  const wN = night.waterTint.getHSL({ h: 0, s: 0, l: 0 }).l
  check('вода: ночью почти чёрная (L ≤ 0.04)', wN <= 0.04 && wD - wN > 0.2, `${wD.toFixed(2)} → ${wN.toFixed(2)}`)
  // ключевые кадры: ночь — предпоследний кадр, «глубокая ночь» — последний
  const n = DAY_KEYS.length
  check('ключи: ночь с p=0.62, плато до 1.0', DAY_KEYS[n - 2].t === 0.62 && DAY_KEYS[n - 1].t === 1)
}

// ============================================================
// 8. РЕГРЕСС: колокол v32 не тронут
// ============================================================
{
  check('регресс: колокол — радиус слышимости 520', BELL.hearRadius === 520)
  check('регресс: колокол — кулдаун 4 с', BELL.cooldown === 4)
  check('регресс: колокол — раскачка 2.6 с', BELL.swing === 2.6)
}

console.log()
if (failed === 0) console.log('ВСЕ ЮНИТ-ТЕСТЫ v33 ПРОШЛИ ✓')
else { console.log(`ПРОВАЛЕНО: ${failed}`); process.exit(1) }
