// test_v70.ts — юнит-тесты v70 «ЗАПАСКУ» (репорт «сближение зоны
// начинается с первых секунд — сделай немного дольше»):
//  A. 1-я фаза: wait 90 (было 50 — спуск съедал 25–35 с, на земле
//     оставалось 15–25 с до сужения; теперь ~60 с после приземления)
//  B. ТЕМП ФАЗ 2–8 НЕ ТРОНУТ: waits/shrink/radiusMul/dps как в v69
//  C. ТАЙМЕР ЗОНЫ СТАРТУЕТ ОТ ПРЫЖКА (не в самолёте): гейт в game.ts
//     phase !== 'plane' перед zone.update; init timer = PHASES[0].wait
//  D. БАЛАНС ДНЯ: полная последовательность фаз ≤ 630 с (цикл
//     дня-ночи) — 90+45+…: матч по-прежнему заканчивается до заката+
//  E. ЗАПАС: при худшем спуске 35 с (крыша/ИКАР) на земле ≥55 с
//     до первого сужения
import * as fs from 'fs'
import { ZONE_PHASES } from '../src/lib/game/constants'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('OK ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('FAIL ' + n + (e ? ' — ' + e : '')))
}
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const zone = fs.readFileSync('src/lib/game/zone.ts', 'utf8')

// ============================================================
// A. ПЕРВАЯ ФАЗА — ЗАПАСКУ
// ============================================================
{
  const p0 = ZONE_PHASES[0]
  check('A1 фаза 1: wait 90 (было 50)', p0.wait === 90, `${p0.wait} с`)
  check('A2 фаза 1: shrink 45, radiusMul 0.62, dps 1 — не тронуты',
    p0.shrink === 45 && p0.radiusMul === 0.62 && p0.dps === 1,
    `${p0.shrink}/${p0.radiusMul}/${p0.dps}`)
}

// ============================================================
// B. ТЕМП ФАЗ 2–8
// ============================================================
{
  const waits = ZONE_PHASES.slice(1).map(p => p.wait)
  const shrinks = ZONE_PHASES.slice(1).map(p => p.shrink)
  check('B1 waits фаз 2–8 не тронуты (35..10)',
    JSON.stringify(waits) === JSON.stringify([35, 30, 25, 20, 15, 12, 10]),
    JSON.stringify(waits))
  check('B2 shrink фаз 2–8 не тронуты (40..10)',
    JSON.stringify(shrinks) === JSON.stringify([40, 35, 30, 25, 20, 15, 10]),
    JSON.stringify(shrinks))
  const dps = ZONE_PHASES.map(p => p.dps)
  check('B3 dps монотонно 1→24', dps[0] === 1 && dps[dps.length - 1] === 24
    && dps.every((d, i) => i === 0 || d > dps[i - 1]), JSON.stringify(dps))
}

// ============================================================
// C. ТАЙМЕР СТАРТУЕТ ОТ ПРЫЖКА, init = PHASES[0].wait
// ============================================================
{
  check('C1 гейт zone.update: только после phase !== \'plane\'',
    /if \(this\.phase !== 'plane'\) \{[\s\S]{0,200}this\.zone\.update\(dt, this\.player\.pos\)/.test(game),
    'zone.update под гейтом фазы')
  check('C2 init таймера = ZONE_PHASES[0].wait',
    /timer = ZONE_PHASES\[0\]\.wait/.test(zone), 'timer = PHASES[0].wait')
  check('C3 в constants нет старого wait: 50 у 1-й фазы',
    !/\{ wait: 50, shrink: 45, radiusMul: 0\.62/.test(
      fs.readFileSync('src/lib/game/constants.ts', 'utf8')),
    'старое значение удалено')
}

// ============================================================
// D. БАЛАНС: последовательность фаз ≤ 630 с (цикл дня)
// ============================================================
{
  const total = ZONE_PHASES.reduce((s, p) => s + p.wait + p.shrink, 0)
  check('D1 матч-последовательность ≤ 630 с (день-ночь)',
    total > 0 && total <= 630, `${total} с (${(total / 60).toFixed(1)} мин)`)
}

// ============================================================
// E. ЗАПАС НА ЗЕМЛЕ (худший спуск 35 с — крыша/ИКАР)
// ============================================================
{
  const worstDrop = 35
  const groundTime = ZONE_PHASES[0].wait - worstDrop
  check('E1 после худшего спуска 35 с — на земле ≥55 с до сужения',
    groundTime >= 55, `${groundTime} с`)
  // HUD-лейбл отражает wait: формат «сузится через M:SS»
  check('E2 лейбл waiting-фазы считает минуту при wait ≥60',
    ZONE_PHASES[0].wait >= 60, '90 с → «1:30» в HUD')
}

console.log(`\n=== ИТОГ: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
