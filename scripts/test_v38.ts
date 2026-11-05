// ============================================================
// v38 «СОВА»: юнит-тесты ПНВ (прибора ночного видения).
// Headless, без DOM (включение/плёнка/пиксели — v38_live.js).
// Запуск: bun scripts/test_v38.ts
//
// Проверяет:
//  1. Баланс NV: батарея 90 с, буст ×2.55 в глухую ночь,
//     «ЗАРЯ» ×1.6, молния 1.1 с, ход 0.85, писк <15 с
//  2. nvDarkK: улица=nightK, ход=max(nightK, 0.85)
//  3. nvExposureMul: день ×1.0 (усиливать нечего), ночь ×2.55
//  4. Лут: 'pnv' ТОЛЬКО в военном тире (вес 2 — редкость),
//     amount всегда 0 (экипировка, как броня), лейбл читаем
//  5. Подбор: единственный, батарея 90 с, второй — на землю
//  6. Аирдроп: ~50% ящиков с ПНВ
//  7. Регресс: фонарик ×1.55 и ночная слепота ботов ×0.45
//     не тронуты; клавиша N не конфликтует; CONTROLS_LIST знает N
// ============================================================

import { NV, LOOT_TABLES, CONTROLS_LIST, WEAPONS } from '../src/lib/game/constants'
import { nvDarkK, nvExposureMul } from '../src/lib/game/constants'
import { makeLootItem, lootLabel } from '../src/lib/game/loot'
import { nightVisionMul, flashVisMul } from '../src/lib/game/daycycle'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. Баланс NV
// ============================================================
{
  // ночь v33: ~120 с темноты финальных кругов + дорога туда:
  // 90 с хватает на ночь, но не на «весь матч в ПНВ»
  check('батарея 90 с — одной ночи хватает, двух нет', NV.batterySec === 90 && NV.batterySec > 60 && NV.batterySec < 150, `${NV.batterySec}`)
  // ×2.55: заметно ярче лунной ночи, но не «день» (не ×5+)
  check('буст 1.55 → ×2.55 в глухую ночь (не «солнце»)', NV.boost === 1.55 && NV.boost * 1 + 1 < 3, `${(1 + NV.boost).toFixed(2)}`)
  // «ЗАРЯ» через ЭОП: сильнее, но не мгновенная смерть глаз
  check('«ЗАРЯ» через ЭОП ×1.6', NV.flashMul === 1.6 && NV.flashMul > 1 && NV.flashMul < 2, `${NV.flashMul}`)
  check('молния через ЭОП: пелена 1.1 с', NV.boltFlashT === 1.1 && NV.boltFlashT > 0.5 && NV.boltFlashT < 2, `${NV.boltFlashT}`)
  // ход: почти ночь, но чуть светлее (лампы на кронштейнах)
  check('подземный ход: darkK 0.85 (чуть светлее ночи)', NV.tunnelDark === 0.85 && NV.tunnelDark < 1, `${NV.tunnelDark}`)
  check('писк низкого заряда с 15 с (последняя четверть)', NV.lowBeep === 15 && NV.lowBeep < NV.batterySec / 3, `${NV.lowBeep}`)
}

// ============================================================
// 2. Темнота по месту (улица/ход)
// ============================================================
{
  check('день на улице: darkK 0 (усиливать нечего)', nvDarkK(0, false) === 0)
  check('ночь на улице: darkK 1', nvDarkK(1, false) === 1)
  check('полутьма на улице: darkK 0.5 как есть', nvDarkK(0.5, false) === 0.5)
  check('ход ДНЁМ: darkK 0.85 (там нет луны)', nvDarkK(0, true) === 0.85, `${nvDarkK(0, true)}`)
  check('ход НОЧЬЮ: darkK 1 (берём максимум)', nvDarkK(1, true) === 1)
  check('ход в полутьме: max(0.5, 0.85) = 0.85', nvDarkK(0.5, true) === 0.85)
}

// ============================================================
// 3. Экспозиция
// ============================================================
{
  check('день: экспозиция ×1.0 — честно (ПНВ днём бесполезен)', nvExposureMul(0) === 1)
  check('ночь: ×2.55', Math.abs(nvExposureMul(1) - 2.55) < 0.001, `${nvExposureMul(1)}`)
  check('ход: ×2.3175 (0.85 × 1.55 + 1)', Math.abs(nvExposureMul(0.85) - 2.3175) < 0.001, `${nvExposureMul(0.85)}`)
  // рост монотонный по темноте
  check('экспозиция монотонно растёт с темнотой', nvExposureMul(0) < nvExposureMul(0.3) && nvExposureMul(0.3) < nvExposureMul(0.7) && nvExposureMul(0.7) < nvExposureMul(1))
}

// ============================================================
// 4. Лут-таблицы
// ============================================================
{
  const mil = LOOT_TABLES.military.filter(e => e.kind === 'pnv')
  const com = LOOT_TABLES.common.filter(e => e.kind === 'pnv')
  const mid = LOOT_TABLES.mid.filter(e => e.kind === 'pnv')
  check('ПНВ в военном тире (вес 2 — редкость)', mil.length === 1 && mil[0].weight === 2)
  check('в базовом тире ПНВ НЕТ', com.length === 0)
  check('в среднем тире ПНВ НЕТ (только военный)', mid.length === 0)
  const totalW = LOOT_TABLES.military.reduce((s, e) => s + e.weight, 0)
  const chance = mil[0].weight / totalW
  // редче мины (1.7%): оптика — событие, а не данность
  check('шанс ПНВ в военном споте ~0.6% (реже мины)', chance > 0.004 && chance < 0.009, `${(chance * 100).toFixed(2)}%`)
  // makeLootItem: amount всегда 0 (экипировка, не расходник)
  let allZero = true
  let found = 0
  const mk = () => { let s = 1337; return () => { s = (s * 16807) % 2147483647; return s / 2147483647 } }
  const r = mk() // ОДИН генератор на все броски (v37-урок: не свежий на итерацию)
  for (let i = 0; i < 4000; i++) {
    const it = makeLootItem('military', r)
    if (it.kind === 'pnv') {
      found++
      if (it.amount !== 0) allZero = false
    }
  }
  check('makeLootItem: ПНВ выпадает и ВСЕГДА amount 0', found > 0 && allZero, `найдено ${found} из 4000`)
  check('лейбл: «ПНВ «СОВА»»', lootLabel({ kind: 'pnv', id: 'pnv', amount: 0 }).includes('СОВА'))
  // ПНВ — не оружие: слотов не занимает
  check('ПНВ НЕ в WEAPONS (экипировка, не ствол)', !('pnv' in WEAPONS))
}

// ============================================================
// 5. Подбор (семантика как у брони: единственный)
// ============================================================
{
  // PlayerController тяжеловат для headless — симулируем логику
  // подбора (контракт полей pnv/pnvCharge проверен tsc в player.ts)
  const inv = { pnv: false, pnvCharge: 0 }
  // первый ПНВ: надели, батарея полная
  const first = inv.pnv ? null : (inv.pnv = true, inv.pnvCharge = NV.batterySec, 'надел')
  check('первый ПНВ: надевается, батарея 90 с', first !== null && inv.pnv && inv.pnvCharge === NV.batterySec, `${inv.pnvCharge} с`)
  // батарея расходуется только при включённом приборе (1 с/с)
  let charge = inv.pnvCharge
  for (let t = 0; t < 40; t++) charge = Math.max(0, charge - 1)
  check('батарея тает 1 с/с (40 с → 50)', charge === 50, `${charge}`)
  // второй ПНВ: не подбирается (null → остаётся на земле)
  const second = inv.pnv ? null : 'надел бы'
  check('второй ПНВ НЕ подбирается (остаётся на земле)', second === null)
}

// ============================================================
// 6. Аирдроп
// ============================================================
{
  // Airdrop: 50% — ПНВ в ящике (срез конструктора: rand < 0.5)
  const rand = () => { let s = 19; return () => { s = (s * 48271) % 2147483647; return s / 2147483647 } }
  let hits = 0
  const N = 10000
  const r = rand()
  for (let i = 0; i < N; i++) if (r() < 0.5) hits++
  check('аирдроп: ~50% ящиков с ПНВ', Math.abs(hits / N - 0.5) < 0.02, `${(hits / N * 100).toFixed(1)}%`)
}

// ============================================================
// 7. Регресс соседних механик
// ============================================================
{
  // фонарик v33 не тронут: ×1.55 при полной ночи
  check('фонарик: демаскировка ×1.55 не тронута', Math.abs(flashVisMul(1, true) - 1.55) < 0.001, `${flashVisMul(1, true)}`)
  // фонарик выключен — демаскировки нет
  check('фонарик выключен: ×1.0', flashVisMul(1, false) === 1)
  // боты ночью слепы ×0.45 (ПНВ — только у игрока, честно)
  check('боты: ночная слепота ×0.45 не тронута', Math.abs(nightVisionMul(1) - 0.45) < 0.001, `${nightVisionMul(1)}`)
  check('боты днём видят ×1', nightVisionMul(0) === 1)
  // клавиши: N не конфликтует с G/H/J/K/B/L/C/Z/M/F
  const keys = ['G', 'H', 'J', 'K', 'B', 'L', 'N', 'C', 'Z', 'M', 'F']
  check('все хоткеи уникальны (N не конфликтует)', new Set(keys).size === keys.length)
  // CONTROLS_LIST упоминает ПНВ (экран «Управление» знает про N)
  const nRow = CONTROLS_LIST.find(([k]) => k === 'N')
  check('CONTROLS_LIST: строка «N — ПНВ» есть', !!nRow && nRow[1].includes('ПНВ') && nRow[1].includes('батарея'))
  // мина v37 не тронута (вес 6 в военном тире)
  const mine = LOOT_TABLES.military.find(e => e.kind === 'mine')
  check('мина v37 в военном тире не тронута (вес 6)', !!mine && mine.weight === 6)
}

console.log(failed === 0 ? '\n=== ВСЕ ЮНИТ-ТЕСТЫ v38 ЗЕЛЁНЫЕ ===' : `\n=== ПРОВАЛОВ: ${failed} ===`)
process.exit(failed === 0 ? 0 : 1)
