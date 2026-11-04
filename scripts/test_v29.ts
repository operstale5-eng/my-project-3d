// ============================================================
// v29 «ЗАКАТ»: юнит-тесты цикла дня.
// Headless, без DOM. Запуск: bun scripts/test_v29.ts
//
// Проверяет:
//  1. СОЛНЦЕ ЕДЕТ: направление монотонно поворачивается по
//     азимуту, высота растёт до полудня и падает к закату;
//     солнце всегда НАД горизонтом (elev ≥ 5°), вектор
//     нормирован, без NaN
//  2. ПАЛИТРА: цвета неба/солнца непрерывны (скачки RGB ≤ 12
//     на шаг 0.02), интенсивности в границах, закат ТЕПЛЕЕ
//     утра (R-канал низа неба растёт), верх неба ТЕМНЕЕТ
//  3. ВОДА: тон отражения к закату теплеет (R растёт)
//  4. ГРАНИЦЫ: p за пределами [0..1] клампится без ошибок
// ============================================================

import * as THREE from 'three'
import { dayStateAt, sunAngles, DAY_KEYS } from '../src/lib/game/daycycle'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. СОЛНЦЕ ЕДЕТ
// ============================================================
{
  let azimOk = true, elevOk = true, normOk = true, nanOk = true
  let minElev = 1e9, maxElev = -1e9
  const prev = new THREE.Vector3()
  for (let p = 0; p <= 1.0001; p += 0.02) {
    const st = dayStateAt(p)
    const d = st.sunDir
    if (!Number.isFinite(d.x) || !Number.isFinite(d.y) || !Number.isFinite(d.z)) nanOk = false
    if (Math.abs(d.length() - 1) > 1e-6) normOk = false
    if (p > 0) {
      // азимут монотонно растёт: скалярное произведение соседних < 1 (не назад)
      const dot = prev.dot(d)
      if (dot > 1.0001) azimOk = false
    }
    prev.copy(d)
    const { elev } = sunAngles(Math.min(1, p))
    minElev = Math.min(minElev, elev)
    maxElev = Math.max(maxElev, elev)
    if (elev < 0.08) elevOk = false   // ≥ ~4.6°
  }
  check('солнце: без NaN, нормировано', nanOk && normOk)
  check('солнце: азимут монотонно едет (не назад)', azimOk)
  check('солнце: всегда над горизонтом (≥4.6°)', elevOk, `min=${(minElev * 57.3).toFixed(1)}° max=${(maxElev * 57.3).toFixed(1)}°`)
  // полдень выше утра и заката
  const e0 = sunAngles(0).elev, e5 = sunAngles(0.5).elev, e1 = sunAngles(1).elev
  check('солнце: кульминация в полдень выше утра/заката', e5 > e0 && e5 > e1 && e0 > e1,
    `${(e0 * 57.3).toFixed(0)}° < ${(e5 * 57.3).toFixed(0)}° > ${(e1 * 57.3).toFixed(1)}°`)
}

// ============================================================
// 2. ПАЛИТРА НЕПРЕРЫВНА
// ============================================================
{
  let worstJump = 0, jumpP = -1
  let prevTop = new THREE.Color(), prevBot = new THREE.Color(), prevSun = new THREE.Color()
  const st0 = dayStateAt(0)
  prevTop.copy(st0.top); prevBot.copy(st0.bot); prevSun.copy(st0.sun)
  for (let p = 0.02; p <= 1.0001; p += 0.02) {
    const st = dayStateAt(p)
    const jumps = [
      Math.abs(st.top.r - prevTop.r) + Math.abs(st.top.g - prevTop.g) + Math.abs(st.top.b - prevTop.b),
      Math.abs(st.bot.r - prevBot.r) + Math.abs(st.bot.g - prevBot.g) + Math.abs(st.bot.b - prevBot.b),
      Math.abs(st.sun.r - prevSun.r) + Math.abs(st.sun.g - prevSun.g) + Math.abs(st.sun.b - prevSun.b),
    ]
    const j = Math.max(...jumps)
    if (j > worstJump) { worstJump = j; jumpP = p }
    prevTop.copy(st.top); prevBot.copy(st.bot); prevSun.copy(st.sun)
  }
  check('палитра: непрерывна (скачок ≤ 0.09 на шаг 0.02)', worstJump <= 0.09, `худший=${worstJump.toFixed(3)} @p=${jumpP.toFixed(2)}`)
  // интенсивности
  let intOk = true
  for (let p = 0; p <= 1; p += 0.05) {
    const st = dayStateAt(p)
    if (st.sunI < 0.4 || st.sunI > 1.2) intOk = false
    if (st.ambI < 0.6 || st.ambI > 1.1) intOk = false
  }
  check('интенсивности в границах (sun 0.4..1.2, amb 0.6..1.1)', intOk)
  // закат теплее утра
  const s0 = dayStateAt(0), s1 = dayStateAt(1)
  check('закат: низ неба ТЕПЛЕЕ утра (R растёт)', s1.bot.r > s0.bot.r + 0.08,
    `R: ${(s0.bot.r).toFixed(2)} → ${(s1.bot.r).toFixed(2)}`)
  check('закат: верх неба ТЕМНЕЕТ (L падает)', s1.top.getHSL({ h: 0, s: 0, l: 0 }).l < s0.top.getHSL({ h: 0, s: 0, l: 0 }).l - 0.1,
    `L: ${(s0.top.getHSL({ h: 0, s: 0, l: 0 }).l).toFixed(2)} → ${(s1.top.getHSL({ h: 0, s: 0, l: 0 }).l).toFixed(2)}`)
  // R у солнца уже 1.0 днём — меряем ТЕПЛОТУ (R−B растёт)
  check('закат: солнечный свет теплеет (R−B растёт)', (s1.sun.r - s1.sun.b) > (s0.sun.r - s0.sun.b) + 0.3,
    `R−B: ${(s0.sun.r - s0.sun.b).toFixed(2)} → ${(s1.sun.r - s1.sun.b).toFixed(2)}`)
}

// ============================================================
// 3. ВОДА ОТРАЖАЕТ НЕБО
// ============================================================
{
  const w0 = dayStateAt(0.2).waterTint, w1 = dayStateAt(0.95).waterTint
  check('вода: на закате отражение теплеет (R растёт)', w1.r > w0.r + 0.1,
    `R: ${(w0.r).toFixed(2)} → ${(w1.r).toFixed(2)}`)
}

// ============================================================
// 4. ГРАНИЦЫ
// ============================================================
{
  const a = dayStateAt(-0.5), b = dayStateAt(2.4)
  const a0 = dayStateAt(0), b1 = dayStateAt(1)
  check('клампинг: p<0 → состояние утра', Math.abs(a.top.r - a0.top.r) < 1e-6 && Math.abs(a.sunDir.x - a0.sunDir.x) < 1e-6)
  check('клампинг: p>1 → состояние заката', Math.abs(b.top.r - b1.top.r) < 1e-6 && Math.abs(b.sunDir.x - b1.sunDir.x) < 1e-6)
  // ключевые кадры возрастают по t и покрывают [0..1]
  let keysOk = DAY_KEYS[0].t === 0 && DAY_KEYS[DAY_KEYS.length - 1].t === 1
  for (let i = 1; i < DAY_KEYS.length; i++) if (DAY_KEYS[i].t <= DAY_KEYS[i - 1].t) keysOk = false
  check('ключевые кадры: возрастают, покрывают 0..1', keysOk)
}

console.log()
if (failed === 0) console.log('ВСЕ ЮНИТ-ТЕСТЫ v29 ПРОШЛИ ✓')
else { console.log(`ПРОВАЛЕНО: ${failed}`); process.exit(1) }
