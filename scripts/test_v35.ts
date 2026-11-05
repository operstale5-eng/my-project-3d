// ============================================================
// v35 «ИСКАТЕЛЬ»: юнит-тесты армейского пикапа «БАРС».
// Headless, без DOM (3D-модель и прожектор — живой тест).
// Запуск: bun scripts/test_v35.ts
//
// Проверяет:
//  1. Точки спавна PICKUP_SPOTS: 3 машины, все на суше
//     (рельеф > 2 м), в границах острова, у «военных» локаций
//  2. Демаскировка spotVisMul: днём 1, ночью ×1.75, выкл — 1;
//     сильнее фонарика (1.75 > 1.55); порог — как у фонарика
//  3. Константы NIGHT: новый множитель на месте
//  4. Регресс: фонарик/зрение ночи v33 не тронуты
// ============================================================

import { PICKUP_SPOTS, TOWNS_LAYOUT, terrainHeight } from '../src/lib/game/world'
import { NIGHT, spotVisMul, flashVisMul, nightVisionMul } from '../src/lib/game/daycycle'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. Точки спавна
// ============================================================
{
  check('спавны: ровно 3 «БАРСА»', PICKUP_SPOTS.length === 3, `n=${PICKUP_SPOTS.length}`)
  let onLand = 0, inBounds = 0
  for (const s of PICKUP_SPOTS) {
    const h = terrainHeight(s.x, s.z)
    if (h > 2) onLand++
    if (Math.abs(s.x) < 800 && Math.abs(s.z) < 800) inBounds++
  }
  check('спавны: все на суше (рельеф > 2 м)', onLand === 3, `на суше ${onLand}/3`)
  check('спавны: в границах острова', inBounds === 3)
  // двор тюрьмы: внутри периметра ИТК-9 (64×52 вокруг (-60,620))
  const prison = PICKUP_SPOTS[0]
  const inYard = Math.abs(prison.x + 60) < 32 && Math.abs(prison.z - 620) < 26
  check('тюрьма: «БАРС» стоит в дворе ИТК-9', inYard, `(${prison.x}, ${prison.z})`)
  // база «ЩИТ» (60,-140) и аэродром «БЕРЁЗА» (560,-80): до 70 м от центра
  const base = PICKUP_SPOTS[1], air = PICKUP_SPOTS[2]
  check('база: «БАРС» у «ЩИТА» (≤ 70 м)', Math.hypot(base.x - 60, base.z + 140) <= 70, `d=${Math.round(Math.hypot(base.x - 60, base.z + 140))} м`)
  check('аэродром: «БАРС» у «БЕРЁЗЫ» (≤ 80 м — стоянка ангаров)', Math.hypot(air.x - 560, air.z + 80) <= 80, `d=${Math.round(Math.hypot(air.x - 560, air.z + 80))} м`)
  // машина не в проёме ворот (открытие 7.4 м: |x+60| > 3.7) и не мешает стенду КПП
  check('тюрьма: не в проёме ворот (|x+60| > 3.7)', Math.abs(prison.x + 60) > 3.7, `offset=${Math.abs(prison.x + 60)} м`)
}

// ============================================================
// 2. Демаскировка прожектором
// ============================================================
{
  check('ночь, вкл: ×1.75', Math.abs(spotVisMul(1, true) - 1.75) < 0.001, `${spotVisMul(1, true)}`)
  check('ночь, выкл: 1', spotVisMul(1, false) === 1)
  check('день, вкл: 1 (не демаскирует)', spotVisMul(0, true) === 1)
  // порог как у фонарика: чуть ниже flashOn — уже не демаскирует
  check('порог: на nightK=0.24 (чуть ниже 0.25) — 1', spotVisMul(0.24, true) === 1)
  check('порог: на nightK=0.26 — уже ×1.75', Math.abs(spotVisMul(0.26, true) - 1.75) < 0.001)
  // сильнее фонарика
  check('сильнее фонарика: 1.75 > 1.55', NIGHT.spotDemask > NIGHT.flashDemask, `${NIGHT.spotDemask} > ${NIGHT.flashDemask}`)
}

// ============================================================
// 3. Регресс ночи v33
// ============================================================
{
  check('фонарик: ×1.55 не тронут', Math.abs(flashVisMul(1, true) - 1.55) < 0.001)
  check('зрение ботов ночью: ×0.45 не тронут', Math.abs(nightVisionMul(1) - 0.45) < 0.001)
  check('NIGHT: ночь с p=0.66 не тронута', NIGHT.full === 0.66)
}

console.log(failed ? `\n✗ С ОТКАЗАМИ: ${failed}` : '\nИТОГ: все зелёные')
process.exit(failed ? 1 : 0)
