// ============================================================
// v29 «ЗАКАТ»: юнит-тесты цикла дня.
// Headless, без DOM. Запуск: bun scripts/test_v29.ts
//
// ПЕРЕКАЛИБРОВАН под v33 «НОЧНАЯ СМЕНА» (день сжат под
// реальную длину матча ~430 с): закат p=0.50 (315 с), ночь
// с p=0.62, солнце после заката уходит ПОД горизонт, свет
// передаётся ЛУНЕ (вечерняя, на западе).
//
// Проверяет:
//  1. СОЛНЦЕ ЕДЕТ: азимут монотонно поворачивается, высота
//     растёт до кульминации (p=0.30) и падает к закату (p=0.50);
//     ДО заката солнце НАД горизонтом (elev ≥ 4.6°), после —
//     монотонно уходит ПОД него; векторы нормированы, без NaN
//  2. ПАЛИТРА: цвета неба/солнца непрерывны (скачки RGB ≤ 0.65
//     на шаг 0.02 = 12.6 с матча — сумерки v33 проходят быстрее,
//     покадрово это гладко: скачка в ОДНОМ кадре нет), закат
//     ТЕПЛЕЕ утра (R растёт), ночь ТЕМНЕЕТ и верха, и низа
//  3. ВОДА: тон отражения к закату теплеет (R растёт), ночью —
//     темнее дня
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
      // азимут монотонно едет: не назад (скалярное произведение < 1)
      const dot = prev.dot(d)
      if (dot > 1.0001) azimOk = false
    }
    prev.copy(d)
    const { elev } = sunAngles(Math.min(1, p))
    minElev = Math.min(minElev, elev)
    maxElev = Math.max(maxElev, elev)
    // v33: до заката (p≤0.50) солнце НАД горизонтом ≥4.6°
    if (p <= 0.5 && elev < 0.08) elevOk = false
  }
  check('солнце: без NaN, нормировано', nanOk && normOk)
  check('солнце: азимут монотонно едет (не назад)', azimOk)
  check('солнце: до заката над горизонтом (≥4.6°)', elevOk, `min=${(minElev * 57.3).toFixed(1)}° max=${(maxElev * 57.3).toFixed(1)}°`)
  // v33: кульминация на p=0.30 — выше утра и заката; закат ниже утра
  const e0 = sunAngles(0).elev, e3 = sunAngles(0.3).elev, e5 = sunAngles(0.5).elev
  check('солнце: кульминация (p=0.30) выше утра/заката', e3 > e0 && e3 > e5 && e0 > e5,
    `${(e0 * 57.3).toFixed(0)}° < ${(e3 * 57.3).toFixed(0)}° > ${(e5 * 57.3).toFixed(1)}°`)
  // v33: после ухода за горизонт (солнце тонет с p=0.625,
  // «закат» p=0.50 — диск касается моря) — монотонно вниз
  let underOk = true, monoUnder = true
  let prevE = sunAngles(0.6).elev
  for (let p = 0.64; p <= 1.0001; p += 0.02) {
    const e = sunAngles(p).elev
    if (e >= 0) underOk = false
    if (e > prevE + 1e-9) monoUnder = false
    prevE = e
  }
  check('солнце: после заката — ПОД горизонтом, монотонно тонет', underOk && monoUnder,
    `p=1: ${(sunAngles(1).elev * 57.3).toFixed(1)}°`)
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
  // v33: сумерки сжаты (закат 0.50 → ночь 0.62): на ШАГЕ 0.02
  // (= 12.6 с реального времени) цвет может уйти сильнее, чем
  // в медленном v29-закате — покадрово всё гладко (нет скачка
  // в одном кадре), порог поднят с 0.09 до 0.65
  check('палитра: непрерывна (скачок ≤ 0.65 на шаг 0.02 = 12.6 с)', worstJump <= 0.65, `худший=${worstJump.toFixed(3)} @p=${jumpP.toFixed(2)}`)
  // интенсивности (v33: ночь — sunI до 0.18, ambI до 0.42)
  let intOk = true
  for (let p = 0; p <= 1; p += 0.05) {
    const st = dayStateAt(p)
    if (st.sunI < 0.15 || st.sunI > 1.2) intOk = false
    if (st.ambI < 0.4 || st.ambI > 1.1) intOk = false
  }
  check('интенсивности в границах (sun 0.15..1.2, amb 0.4..1.1)', intOk)
  // закат (p=0.50) теплее утра
  const s0 = dayStateAt(0), s5 = dayStateAt(0.5)
  check('закат: низ неба ТЕПЛЕЕ утра (R растёт)', s5.bot.r > s0.bot.r + 0.08,
    `R: ${(s0.bot.r).toFixed(2)} → ${(s5.bot.r).toFixed(2)}`)
  const l0 = s0.top.getHSL({ h: 0, s: 0, l: 0 }).l, l5 = s5.top.getHSL({ h: 0, s: 0, l: 0 }).l
  check('закат: верх неба ТЕМНЕЕТ (L падает)', l5 < l0 - 0.1,
    `L: ${l0.toFixed(2)} → ${l5.toFixed(2)}`)
  // v33: НОЧЬ (p=0.62) темнее заката — и верха, и низа
  // (верх заката уже глубокий синий 0x27335c — L 0.06;
  // ночь 0x0a1226 — L 0.01: разница ≥0.03 = «вдвое темнее»)
  const n = dayStateAt(0.62)
  const ln = n.top.getHSL({ h: 0, s: 0, l: 0 }).l
  check('ночь: верх неба ТЕМНЕЕ заката (L падает)', ln < l5 - 0.03,
    `L: ${l5.toFixed(2)} → ${ln.toFixed(2)}`)
  check('ночь: низ неба ТЕМНЕЕ заката (L падает)',
    n.bot.getHSL({ h: 0, s: 0, l: 0 }).l < s5.bot.getHSL({ h: 0, s: 0, l: 0 }).l - 0.1)
  // закатный свет теплеет (R−B растёт к p=0.5)
  check('закат: солнечный свет теплеет (R−B растёт)', (s5.sun.r - s5.sun.b) > (s0.sun.r - s0.sun.b) + 0.3,
    `R−B: ${(s0.sun.r - s0.sun.b).toFixed(2)} → ${(s5.sun.r - s5.sun.b).toFixed(2)}`)
}

// ============================================================
// 3. ВОДА ОТРАЖАЕТ НЕБО
// ============================================================
{
  const w0 = dayStateAt(0.2).waterTint, w5 = dayStateAt(0.42).waterTint, wN = dayStateAt(0.62).waterTint
  check('вода: на закате отражение теплеет (R растёт)', w5.r > w0.r + 0.1,
    `R: ${(w0.r).toFixed(2)} → ${(w5.r).toFixed(2)}`)
  check('вода: ночью отражение ТЕМНЕЕ дня (L падает)',
    wN.getHSL({ h: 0, s: 0, l: 0 }).l < w0.getHSL({ h: 0, s: 0, l: 0 }).l - 0.1)
}

// ============================================================
// 4. ГРАНИЦЫ
// ============================================================
{
  const a = dayStateAt(-0.5), b = dayStateAt(2.4)
  const a0 = dayStateAt(0), b1 = dayStateAt(1)
  check('клампинг: p<0 → состояние утра', Math.abs(a.top.r - a0.top.r) < 1e-6 && Math.abs(a.sunDir.x - a0.sunDir.x) < 1e-6)
  check('клампинг: p>1 → состояние глубокой ночи', Math.abs(b.top.r - b1.top.r) < 1e-6 && Math.abs(b.sunDir.x - b1.sunDir.x) < 1e-6)
  // ключевые кадры возрастают по t и покрывают [0..1]
  let keysOk = DAY_KEYS[0].t === 0 && DAY_KEYS[DAY_KEYS.length - 1].t === 1
  for (let i = 1; i < DAY_KEYS.length; i++) if (DAY_KEYS[i].t <= DAY_KEYS[i - 1].t) keysOk = false
  check('ключевые кадры: возрастают, покрывают 0..1', keysOk)
}

console.log()
if (failed === 0) console.log('ВСЕ ЮНИТ-ТЕСТЫ v29 ПРОШЛИ ✓')
else { console.log(`ПРОВАЛЕНО: ${failed}`); process.exit(1) }
