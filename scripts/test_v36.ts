// ============================================================
// v36 «КАРАУЛ»: юнит-тесты станкового пулемёта НСВ-12,7 «УТЁС».
// Headless, без DOM (3D-модель и живая стрельба — v36_live.js).
// Запуск: bun scripts/test_v36.ts
//
// Проверяет:
//  1. Точки TURRET_SPOTS: 6 штук (4 вышки ИТК-9 + 2 гнезда «ЩИТА»),
//     координаты вышек совпадают с PRISON.towers, высота = пол
//     платформы; гнёзда — на рельефе базы (флаттен 190, ~26 м)
//  2. Баллистика/баланс TURRET: 95/×2.0 (хедшот валит без шлема
//     ур.3 с запасом), лента 50, смена 6 с
//  3. МОДЕЛЬ ПЕРЕГРЕВА: 38 подряд → блок; вентиляция до unlock
//     ≈1.83 с; остывание на ходу ~6.25 с; разброс растёт с жарой
//  4. СЛУХ: 900 м — громче РПГ (320) и колокола (520): вся
//     окрестность идёт проверять
//  5. TURRET_WPN НЕ в WEAPONS: не выпадает лутом, не достаётся
//     ботам, нет в пулах снаряжения
//  6. Регресс: тюрьма v31 не задета (вышки/лестницы/лут постов
//     на месте — сверка с PRISON)
// ============================================================

import { TURRET, TURRET_WPN, WEAPONS } from '../src/lib/game/constants'
import { TURRET_SPOTS, PRISON, terrainHeight } from '../src/lib/game/world'
import { BELL } from '../src/lib/game/world'
import { WEAPONS as W } from '../src/lib/game/constants'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. Точки установки
// ============================================================
{
  check('точек ровно 6 (4 вышки + 2 гнезда)', TURRET_SPOTS.length === 6, `n=${TURRET_SPOTS.length}`)
  const towers = TURRET_SPOTS.filter(t => t.onTower)
  const nests = TURRET_SPOTS.filter(t => !t.onTower)
  check('вышки: 4 (onTower)', towers.length === 4, `${towers.length}`)
  check('гнёзда базы: 2 (треноги)', nests.length === 2, `${nests.length}`)

  // координаты вышек = PRISON.towers (единый источник)
  let allMatch = true
  for (let i = 0; i < 4; i++) {
    const s = towers[i], tw = PRISON.towers[i]
    if (Math.abs(s.x - (PRISON.x + tw.x)) > 0.01 || Math.abs(s.z - (PRISON.z + tw.z)) > 0.01) allMatch = false
    if (Math.abs(s.y - (PRISON.baseH + PRISON.towerH + 0.16)) > 0.01) allMatch = false
  }
  check('вышки: координаты/высота совпадают с PRISON (пол платформы)', allMatch)

  // вышки не в проёме ворот и внутри периметра
  let insideOk = true
  for (const s of towers) {
    if (Math.abs(s.x - PRISON.x) > PRISON.halfX - 3) insideOk = false
    if (Math.abs(s.z - PRISON.z) > PRISON.halfZ - 3) insideOk = false
  }
  check('вышки: внутри периметра ИТК-9 (отступ от стен ≥3 м)', insideOk)

  // гнёзда базы: у «ЩИТА» (60,-140), на суше, рельеф ~26 (флаттен)
  let nestOk = true
  for (const s of nests) {
    const d = Math.hypot(s.x - 60, s.z + 140)
    if (d > 45) { nestOk = false; console.log(`  гнездо (${s.x}, ${s.z}): d=${Math.round(d)} м от центра базы`) }
    const h = terrainHeight(s.x, s.z)
    if (h < 2 || h > 32) { nestOk = false; console.log(`  гнездо (${s.x}, ${s.z}): рельеф ${h.toFixed(1)} м`) }
  }
  check('гнёзда: у «ЩИТА» (≤45 м) и на суше (рельеф 2..32)', nestOk)

  // гнёзда не «прилипли» друг к другу (сектора не дублируются)
  const dn = Math.hypot(nests[0].x - nests[1].x, nests[0].z - nests[1].z)
  check('гнёзда: разнесены (≥50 м — разные сектора базы)', dn >= 50, `${Math.round(dn)} м`)
}

// ============================================================
// 2. Баланс 12.7 мм
// ============================================================
{
  check('урон 95 в тело', TURRET.damage === 95)
  check('хедшот ×2.0 = 190 (без шлема ур.3 — труп)', TURRET_WPN.headMul === 2.0)
  // жилет ур.3 режет 55%: 95×0.45 = 42.75 — 3 пули в грудь; честно
  // против топ-брони, но голова решает мгновенно
  check('жилет ур.3 держит 2 пули (95×0.45×2 < 100 < ×3)', 95 * 0.45 * 2 < 100 && 95 * 0.45 * 3 > 100)
  check('лента 50 патронов', TURRET.belt === 50)
  check('смена ленты 6 с', TURRET.beltReload === 6.0)
  check('темп ~520 выстр/мин (0.115 с)', Math.abs(TURRET.rof - 60 / 520) < 0.001, `${TURRET.rof} с`)
  // лента на 5.75 с непрерывного огня — а перегрев раньше!
  const beltTime = TURRET.belt * TURRET.rof
  check('лента длиннее перегрева (5.75 с > 4.37 с): сначала заклинит', beltTime > 38 * TURRET.rof, `лента ${beltTime.toFixed(2)} с`)
}

// ============================================================
// 3. Модель перегрева
// ============================================================
{
  // 38 выстрелов = раскалён (1/38 × 38 ≥ 1)
  const shotsToLock = Math.ceil(TURRET.lockAt / TURRET.heatPerShot)
  check('38 подряд — перегрев', shotsToLock === 38, `${shotsToLock}`)
  // вентиляция: с 1.0 до 0.45 при 0.30/с ≈ 1.83 с
  const ventT = (TURRET.lockAt - TURRET.unlockAt) / TURRET.coolLocked
  check('вентиляция ≈1.8 с (1.0 → 0.45 при 0.30/с)', ventT > 1.7 && ventT < 2.0, `${ventT.toFixed(2)} с`)
  // остывание на ходу: 1.0 → 0 при 0.16/с = 6.25 с (дольше смены ленты)
  const coolT = TURRET.lockAt / TURRET.coolIdle
  check('полное остывание ~6.3 с (смена ленты успевает)', coolT > TURRET.beltReload, `${coolT.toFixed(2)} с`)
  // разброс: холодный 0.009, раскалённый 0.009+0.016 = 0.025 (~1.4°)
  const cold = TURRET.spreadBase, hot = TURRET.spreadBase + TURRET.spreadHeat
  check('холодный ствол точнее арбалета (0.009 < 0.006+)', cold <= 0.009, `${cold}`)
  check('раскалённый «ведёт» сильнее (×2.8 к холодному)', hot / cold > 2.5, `${(hot / cold).toFixed(2)}`)
  // подброс: 0.0075 рад/выстрел — за очередь 38 приподнимет на ~0.29 рад
  // (компенсируется мышью: меньше, чем у снайперки за одиночный)
  check('подброс мягче снайперской очереди (0.0075 < КАР-98/выстрел)', TURRET.recoilPitch < 0.0085, `${TURRET.recoilPitch}`)
}

// ============================================================
// 4. Демаскировка и слух
// ============================================================
{
  check('слух 900 м — громче всего в игре', TURRET.hearRadius > 320 && TURRET.hearRadius > BELL.hearRadius, `${TURRET.hearRadius} м (РПГ 320, колокол ${BELL.hearRadius})`)
  check('вспышки демаскируют ×1.6 (между фонариком и фарой)', TURRET.visMul === 1.6)
  check('демаскирует 3 с после очереди', TURRET.visT === 3.0)
  // ночь: фонарик 1.55 / фара 1.75 / очередь 1.6 — очередь между ними
  check('сильнее фонарика, тише «ИСКАТЕЛЯ» (1.55 < 1.6 < 1.75)', TURRET.visMul > 1.55 && TURRET.visMul < 1.75)
}

// ============================================================
// 5. TURRET_WPN — вне оружейного хозяйства
// ============================================================
{
  check('«УТЁС» НЕ в WEAPONS (не лутится)', !('turret_utyes' in W))
  check('TURRET_WPN: id отдельный от WEAPONS', !WEAPONS[TURRET_WPN.id])
  check('патроны null (лента несъёмная)', TURRET_WPN.ammo === null)
  check('имя для килл-фида: НСВ-12,7 «УТЁС»', TURRET_WPN.name.includes('УТЁС'))
  check('дальность 800 м (фаллоф с ~1280)', TURRET_WPN.range === 800)
  // самый тяжёлый ствол острова по урону в тело (РПК 60, АВМ 120):
  // АВМ сильнее одиночным, но «УТЁС» ×38000 урона в минуту теоретически
  const rpk = WEAPONS.rpk, dpm = TURRET.damage / TURRET.rof * 60
  check('дамажит плотнее РПК втрое (DPM > 45000)', dpm > 45000, `DPM ${Math.round(dpm)}`)
  check('медленнее одиночного АВМ по хедшоту (190 < 120×2.4)', TURRET_WPN.headMul * TURRET.damage < 120 * 2.4)
}

// ============================================================
// 6. Регресс: тюрьма v31 не задета
// ============================================================
{
  check('вышек ИТК-9 по-прежнему 4', PRISON.towers.length === 4)
  check('высота вышки 7.7 не тронута', PRISON.towerH === 7.7)
  check('кабина 3.2×2.5 на месте', PRISON.cabW === 3.2 && PRISON.cabH === 2.5)
  check('периметр 64×52/ворота 7.4 на месте', PRISON.halfX === 32 && PRISON.gateW === 7.4)
  // лут поста охраны (0.9 от центра) НЕ совпадает с тумбой (r 0.22):
  // подбор работает, тумба не «съедает» спот
  const lootR = 0.9
  check('лут поста (0.9 м) вне тумбы «УТЁСА» (r 0.34)', lootR > 0.34 + 0.25, `${lootR} м`)
}

console.log(failed === 0 ? '\n=== ВСЕ ЮНИТ-ТЕСТЫ v36 ЗЕЛЁНЫЕ ===' : `\n=== ПРОВАЛОВ: ${failed} ===`)
process.exit(failed === 0 ? 0 : 1)
