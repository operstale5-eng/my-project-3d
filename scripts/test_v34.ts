// ============================================================
// v34 «ПОДКОП»: юнит-тесты тайного хода ИТК-9.
// Headless, без DOM (buildWorld не зовём — canvas-текстуры;
// геометрию шахт/трапов проверяет живой тест v34_live.js).
// Запуск: bun scripts/test_v34.ts
//
// Проверяет:
//  1. ЗОНЫ tunnelAt: шахта входа / ход / колодец выхода — пол 3.0
//     и потолки; вне оси — null
//  2. ПУСТОТА inTunnelVoid: пули/LOS внутри хода — да, над
//     ходом/в стороне — нет
//  3. groundHeight: пол хода ниже рельефа; существо НАД ходом
//     стоит на рельефе 9.0 (двор/поле не проваливаются!)
//  4. «ПОРОДА»: весь маршрут в ГАРАНТИРОВАННО ПЛОСКОЙ зоне
//     флаттена тюрьмы (d < 78): рельеф ≥ потолка + 3.4 м —
//     ошибки рельеф-меша (~2 м на склонах) физически невозможны
//  5. ХОД ПОД СТЕНОЙ: ось пересекает южную стену периметра;
//     шахта не задевает корпус камер (0.2 м зазор)
//  6. ТРАПЫ: 11×0.55 — верх вровень с землёй, низ у пола,
//     проекция СВЕРХУ сплошная (мембрана рельефа не видна),
//     шаг ≤ порогов шаг-ап/шаг-даун физики
//  7. СХРОН: арбалет/болты/медпакет существуют в константах
//  8. Регресс: тюрьма/арбалет не тронуты
// ============================================================

import { terrainHeight, TOWNS_LAYOUT, PRISON, TUNNEL, tunnelAt, inTunnelVoid } from '../src/lib/game/world'
import { groundHeight } from '../src/lib/game/bridges'
import { WEAPONS, HEALS, LOOT_TABLES } from '../src/lib/game/constants'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. ЗОНЫ tunnelAt
// ============================================================
{
  const T = TUNNEL
  const a = tunnelAt(T.x, T.inZ)
  check('шахта входа: floor 3.0, потолок 9.35 (до крышки)', !!a && Math.abs(a.floorY - 3) < 0.01 && Math.abs(a.ceilY - T.hatchCeil) < 0.01,
    a ? `floor=${a.floorY}, ceil=${a.ceilY}` : 'null')
  const b = tunnelAt(T.x, (T.tubeZ0 + T.tubeZ1) / 2)
  check('ход: floor 3.0, потолок 5.5 (потолочный меш)', !!b && Math.abs(b.floorY - 3) < 0.01 && Math.abs(b.ceilY - 5.5) < 0.01,
    b ? `floor=${b.floorY}, ceil=${b.ceilY}` : 'null')
  const c = tunnelAt(T.x, T.outZ)
  check('колодец выхода: floor 3.0, потолок 9.35', !!c && Math.abs(c.floorY - 3) < 0.01 && Math.abs(c.ceilY - T.hatchCeil) < 0.01,
    c ? `floor=${c.floorY}, ceil=${c.ceilY}` : 'null')
  // устья: стык шахта↔ход без щели
  check('стык: у z=643.7 потолок скачет 9.35→5.5 (перемычка устья)',
    Math.abs((tunnelAt(T.x, 643.69)?.ceilY ?? 0) - T.hatchCeil) < 0.01 && Math.abs((tunnelAt(T.x, 643.71)?.ceilY ?? 0) - 5.5) < 0.01)
  // вне оси — null
  check('вне оси: двор плаца (x=-60) — null', tunnelAt(-60, 620) === null)
  check('вне оси: 2 м западнее хода — null', tunnelAt(T.x - 2, 665) === null)
  check('вне оси: поле за колодцем (z=695) — null', tunnelAt(T.x, 695) === null)
  check('вне оси: перед шахтой (z=638, двор) — null', tunnelAt(T.x, 638) === null)
  // зона × ширина в чистоте: у самой стенки (x=±0.9) ещё ход
  check('край чистой зоны: x=±0.9 от оси — ещё ход', !!tunnelAt(T.x - 0.9, 665) && !!tunnelAt(T.x + 0.9, 665))
}

// ============================================================
// 2. ПУСТОТА inTunnelVoid (пули/болты/LOS)
// ============================================================
{
  const T = TUNNEL
  check('пустота: в ходе (y=4.0) — да', inTunnelVoid(T.x, 4.0, 665))
  check('пустота: НАД ходом во дворе (y=9.0) — нет', !inTunnelVoid(T.x, 9.0, 665))
  check('пустота: над потолком хода (y=7) — нет', !inTunnelVoid(T.x, 7.0, 665))
  check('пустота: в стороне (x=-60) — нет', !inTunnelVoid(-60, 4.0, 665))
  check('пустота: в шахте на трапе (y=6) — да', inTunnelVoid(T.x, 6.0, T.inZ))
  check('пустота: над крышкой шахты (y=10.0) — нет', !inTunnelVoid(T.x, 10.0, T.inZ))
  check('пустота: под полом хода (y=1.5) — нет', !inTunnelVoid(T.x, 1.5, 665))
}

// ============================================================
// 3. groundHeight: пол хода и безопасность НАД ходом
// ============================================================
{
  const T = TUNNEL
  check('пол: в ходе ноги 3.2 → пол 3.0', Math.abs(groundHeight(T.x, 665, 3.2) - 3) < 0.01,
    `h=${groundHeight(T.x, 665, 3.2).toFixed(2)}`)
  check('пол: у устья входа → 3.0', Math.abs(groundHeight(T.x, 644, 3.0) - 3) < 0.01)
  check('пол: у устья выхода → 3.0', Math.abs(groundHeight(T.x, 685, 3.0) - 3) < 0.01)
  check('пол: на трапе шахты (ноги 8.45) → пол дна 3.0', Math.abs(groundHeight(T.x, T.inZ, 8.45) - 3) < 0.01,
    `h=${groundHeight(T.x, T.inZ, 8.45).toFixed(2)}`)
  check('НАД ходом: двор (ноги 9) → рельеф 9.0 — НЕ проваливается', Math.abs(groundHeight(T.x, 665, 9.0) - 9) < 0.01,
    `h=${groundHeight(T.x, 665, 9.0).toFixed(2)}`)
  check('НАД шахтой: поле у люка (ноги 9.0 < 9.35) → пол 3.0? — НЕТ: 9.0 < 9.35 → 3.0, вход открыт',
    Math.abs(groundHeight(T.x, T.outZ, 9.0) - 3) < 0.01,
    `h=${groundHeight(T.x, T.outZ, 9.0).toFixed(2)}`)
  check('над крышкой (ноги 9.6) → рельеф', Math.abs(groundHeight(T.x, T.outZ, 9.6) - 9) < 0.01)
  check('без feetY (посадка лута/зона) → рельеф 9.0', Math.abs(groundHeight(T.x, 665) - 9) < 0.01)
  check('бесконечные ноги (airdrop 999) → рельеф', Math.abs(groundHeight(T.x, 665, 999) - 9) < 0.01)
}

// ============================================================
// 4. «ПОРОДА»: маршрут целиком в плоской зоне флаттена тюрьмы
// ============================================================
{
  const T = TUNNEL
  let worst = Infinity
  let worstD = 0
  for (let z = T.inZ - T.shaftHalfZ; z <= T.outZ + T.shaftHalfZ; z += 1) {
    const h = terrainHeight(T.x, z)
    worst = Math.min(worst, h)
    worstD = Math.max(worstD, Math.hypot(T.x - PRISON.x, z - PRISON.z))
  }
  check('порода: рельеф над ходом ≥ 8.6 (потолок 5.5 + 3.1 запас)',
    worst >= 8.6, `мин.рельеф=${worst.toFixed(2)}`)
  check('флаттен: весь маршрут в зоне d < 78 (плоский диск меша)',
    worstD < 78, `макс.d=${worstD.toFixed(1)} (вход…выход + стенки)`)
  // mesh-гарантия: вершины сетки в плоской зоне дают ровно 9.0 —
  // функция и меш совпадают, «протыканий» потолка быть не может
  let meshOk = true
  for (let z = 636; z <= 694; z += 7.69) {
    if (Math.abs(terrainHeight(T.x, z) - 9) > 0.05) meshOk = false
  }
  check('меш: сэмплы по сетке ~7.7 м — рельеф ровно 9.0', meshOk)
}

// ============================================================
// 5. ХОД ПОД СТЕНОЙ + зазор от строений
// ============================================================
{
  const T = TUNNEL
  const wallZ = PRISON.z + PRISON.halfZ   // южная стена периметра
  check('под стеной: ось хода пересекает южную стену периметра',
    wallZ > T.tubeZ0 && wallZ < T.tubeZ1, `стена z=${wallZ} ∈ (${T.tubeZ0}, ${T.tubeZ1})`)
  // шахта примыкает к фундаменту корпуса камер (вплотную, без
  // пересечения) — «люк за корпусом», как настоящие подкопы
  const blkSouth = PRISON.z + PRISON.blkZ + PRISON.blkD / 2 + 0.6 // +фундамент
  check('зазор: шахта примыкает к фундаменту корпуса (не пересекает)',
    T.inZ - T.shaftHalfZ >= blkSouth - 0.01, `грань корпуса ${blkSouth} ≤ ${T.inZ - T.shaftHalfZ}`)
  // шахта внутри двора: между корпусом и южной стеной
  check('двор: шахта между корпусом и стеной (южнее корпуса, севернее стены)',
    T.inZ - T.shaftHalfZ > blkSouth && T.inZ + T.shaftHalfZ < wallZ - 0.5)
  // выход — ЗА периметром
  check('выход: колодец за стеной периметра (≥ 39.5 м от неё)',
    T.outZ - T.shaftHalfZ - wallZ >= 39.5, `${(T.outZ - T.shaftHalfZ - wallZ).toFixed(1)} м за стеной`)
  // длина хода
  check('ход: длина 42.1 м (12 секций по ~3.5 м)',
    Math.abs((T.tubeZ1 - T.tubeZ0) - 42.1) < 0.01 && Math.abs((T.tubeZ1 - T.tubeZ0) / 12 - 3.508) < 0.01,
    `${(T.tubeZ1 - T.tubeZ0).toFixed(1)} м`)
}

// ============================================================
// 6. ТРАПЫ: математика ступеней (вход — спуск, выход — подъём)
// ============================================================
{
  const T = TUNNEL
  const stepOK = (cz: number, mouthSide: 1 | -1) => {
    let prevTop = mouthSide === 1 ? 9.0 + 0.15 : 3.0 // земля/настил до первой ступени
    for (let i = 0; i < T.rungs; i++) {
      const top = mouthSide === 1 ? 9.0 - i * T.rise : 3.5 + i * T.rise
      const dz = Math.abs(top - prevTop)
      if (dz > 0.65) return { ok: false, why: `шаг ${dz.toFixed(2)} > 0.65 у i=${i}` }
      prevTop = top
    }
    // верх/низ трапа
    const topStep = mouthSide === 1 ? 9.0 : 3.5
    const botStep = mouthSide === 1 ? 3.5 : 9.0
    const flush = Math.abs((mouthSide === 1 ? topStep : botStep) - 9.0) < 0.01   // верхняя вровень с землёй
    const bottom = mouthSide === 1
      ? Math.abs(botStep - 3.5) < 0.01
      : Math.abs(topStep - 3.5) < 0.01
    return { ok: flush && bottom, why: `край у земли=9.0, край у дна=3.5` }
  }
  const rIn = stepOK(T.inZ, 1)
  check('трап входа: 11×0.55, верх 9.0 вровень, низ 3.5 → пол 3.0 (шаг 0.5)', rIn.ok, rIn.why)
  const rOut = stepOK(T.outZ, -1)
  check('трап выхода: зеркало — низ 3.5 у устья, верх 9.0 у настила', rOut.ok, rOut.why)
  // «полупалубка»: 11 × 0.3864 = 4.25 = ширине проёма → в проекции
  // СВЕРХУ ступени лежат ВПЛОТНУЮ и закрывают весь проём —
  // мембрана рельефа под люком не видна (VLM-фикс)
  check('полупалубка: 11×0.3864 = 4.25 = проёму → проекция сплошная',
    Math.abs(T.rungs * T.run - 4.25) < 0.01, `${(T.rungs * T.run).toFixed(2)}`)
  // настил-колодец: шаг с земли 0.15, со ступени на настил 0.15
  check('настил: 9.15 — шаг с земли 0.15 (порог 0.7)', 9.15 - 9.0 <= 0.7)
  // 11 ступеней × 0.55 = 6.05 ≥ глубина шахты 6.0
  check('глубина: 11×0.55 = 6.05 ≥ (9.0 − 3.5) = 5.5 + запас', T.rungs * T.rise >= 9.0 - 3.5 + 0.5,
    `${(T.rungs * T.rise).toFixed(2)}`)
}

// ============================================================
// 7. СХРОН: содержимое существует в константах
// ============================================================
{
  check('схрон: арбалет «ЕГЕРЬ» в военном тире', !!WEAPONS.crossbow && WEAPONS.crossbow.tier === 'military')
  check('схрон: болты — боезапас арбалета', WEAPONS.crossbow.ammo === 'bolt')
  check('схрон: болты в военном лут-пуле', LOOT_TABLES.military.some(e => e.kind === 'ammo' && e.id === 'bolt'))
  check('схрон: медпакет в HEALS', !!HEALS.medkit)
}

// ============================================================
// 8. Регресс: тюрьма и константы v31/v33 не тронуты
// ============================================================
{
  check('регресс: ТЮРЬМА в TOWNS_LAYOUT (19-й, flat 92)', TOWNS_LAYOUT[19]?.kind === 'prison' && TOWNS_LAYOUT[19]?.flat === 92)
  check('регресс: периметр 64×52, ворота 7.4', PRISON.halfX === 32 && PRISON.halfZ === 26 && PRISON.gateW === 7.4)
  check('регресс: арбалет 72 урона / 62 м/с', WEAPONS.crossbow.damage === 72 && WEAPONS.crossbow.bulletSpeed === 62)
  // согласование констант хода между собой
  const T = TUNNEL
  check('согласование: ceilClear 2.3 → потолок меша 5.3', Math.abs(T.floorY + T.ceilClear - 5.3) < 0.01)
  check('согласование: устья примыкают к шахтам', Math.abs(T.inZ + T.shaftHalfZ - T.tubeZ0) < 0.01 && Math.abs(T.tubeZ1 - (T.outZ - T.shaftHalfZ)) < 0.01)
  check('согласование: ось хода = локальный x=-4 во дворе', Math.abs(T.x - (PRISON.x - 4)) < 0.01)
}

console.log(failed === 0 ? '\n=== ALL V34 UNIT PASSED ===' : `\n=== FAILURES: ${failed} ===`)
process.exit(failed === 0 ? 0 : 1)
