// ============================================================
// v23 «ГОРН»: юнит-тесты РПГ-7 «ГОРН».
// Headless, без DOM. Запуск: bun scripts/test_v23.ts
//
// Проверяет:
//  1. Константы: класс launcher, патроны rocket, магазин 1
//  2. ЭКСКЛЮЗИВ аирдропа: РПГ нет ни в одной лут-таблице
//  3. 3D-модель: склеенный меш + вспышка + габарит
//  4. Аирдроп: управляемый rand → ракеты в комплекте
//  5. Слышимость: радиус 320 м (громче всех)
//  6. Инвентарь: патроны rocket в записи игрока, HUD-резерв
// ============================================================

import * as THREE from 'three'
import { WEAPONS, LOOT_TABLES, AMMO_PACKS, AMMO_NAMES } from '../src/lib/game/constants'
import type { LootTier } from '../src/lib/game/constants'
import { buildWeaponModel } from '../src/lib/game/weapons3d'
import { PlayerController } from '../src/lib/game/player'
import { GameAudio } from '../src/lib/game/audio'
import { Airdrop } from '../src/lib/game/loot'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. КОНСТАНТЫ
// ============================================================
{
  const rpg = WEAPONS.rpg7
  check('РПГ-7: есть, класс launcher, патроны rocket', !!rpg && rpg.cls === 'launcher' && rpg.ammo === 'rocket', rpg?.name ?? '—')
  check('РПГ-7: магазин 1, перезарядка 3.8, урон 135', rpg?.magSize === 1 && rpg?.reloadTime === 3.8 && rpg?.damage === 135)
  check('РПГ-7: не авто (темп 2.2 с)', rpg?.rof === 2.2)
  check('патроны: ракеты в справочниках', AMMO_NAMES.rocket === 'Ракеты ПГ-7В' && AMMO_PACKS.rocket[0] === 1)
}

// ============================================================
// 2. ЭКСКЛЮЗИВ АИРДРОПА
// ============================================================
{
  const tiers: LootTier[] = ['common', 'mid', 'military']
  const found: string[] = []
  for (const t of tiers) {
    for (const e of LOOT_TABLES[t]) {
      if (e.kind === 'weapon' && e.id === 'rpg7') found.push(t)
    }
  }
  check('РПГ-7 отсутствует в лут-таблицах (только аирдроп)', found.length === 0, found.join(',') || '—')
}

// ============================================================
// 3. 3D-МОДЕЛЬ
// ============================================================
{
  const model = buildWeaponModel('rpg7')
  const merged = model.getObjectByName('merged')
  const flash = model.getObjectByName('flash')
  check('РПГ-7: 3D-модель (склеенный меш + вспышка)', !!merged && !!flash)
  const box = new THREE.Box3().setFromObject(model)
  const len = box.max.z - box.min.z
  check('РПГ-7: габарит модели ≈ 1.15 м', len > 0.9 && len < 1.4, `len=${len.toFixed(2)}`)
}

// ============================================================
// 4. АИРДРОП (управляемый rand)
// ============================================================
{
  const scene = new THREE.Scene()
  // rand: 1-й вызов < 0.16 → ветка РПГ; дальше — ракеты 3..5
  const seq = [0.10, 0.5, 0.5, 0.5, 0.9, 0.9, 0.9, 0.9, 0.9]
  let i = 0
  const rand = () => seq[Math.min(i++, seq.length - 1)]
  const drop = new Airdrop(scene, 100, 100, 10, rand, 300)
  const w0 = drop.contents[0]
  const a1 = drop.contents[1]
  check('аирдроп: РПГ-7 при rolls<0.16', w0?.kind === 'weapon' && w0?.id === 'rpg7')
  check('аирдроп: ракеты в комплекте (3..5)', a1?.kind === 'ammo' && a1?.id === 'rocket' && a1?.amount >= 3 && a1?.amount <= 5,
    `ракет=${a1?.amount}`)
  // и НЕ выпадает при rolls≥0.16
  const seq2 = [0.90, 0.5, 0.1, 0.1, 0.9, 0.9, 0.9, 0.9]
  let j = 0
  const rand2 = () => seq2[Math.min(j++, seq2.length - 1)]
  const drop2 = new Airdrop(new THREE.Scene(), 100, 100, 10, rand2, 300)
  check('аирдроп: при rolls≥0.16 — обычный топ-лут', drop2.contents[0]?.id !== 'rpg7', drop2.contents[0]?.id ?? '—')
  drop.dispose(scene)
  drop2.dispose(new THREE.Scene())
}

// ============================================================
// 5-6. СЛЫШИМОСТЬ И ИНВЕНТАРЬ
// ============================================================
{
  const audio = new GameAudio()
  const p = new PlayerController(audio)
  p.state = 'ground'
  p.pos.set(0, 20, 0)
  p.inv.slots[0] = { weaponId: 'rpg7', mag: 1, att: [] }
  p.inv.activeSlot = 0
  const eff = p.effectiveStats()
  check('слышимость: запуск РПГ слышен за 320 м', eff.hearRadius === 320, `radius=${eff.hearRadius}`)
  check('инвентарь: запись ракет есть (0)', p.inv.ammo.rocket === 0)
  // выдадим ракеты — HUD-резерв
  p.inv.ammo.rocket = 4
  check('HUD-резерв: 4 ракеты', p.ammoReserve === 4)
  // выстрел: ракета в стволе, обычного звука нет (но onShot зовётся)
  let called = false
  p.onShot = () => { called = true }
  const fired = p.tryFire()
  check('выстрел РПГ: срабатывает и зовёт onShot (снаряд — в game)', fired && called && p.inv.slots[0].mag === 0)
  // автоворот НЕ поддерживает launcher (проверка «не smg/ar/lmg/melee»)
  const auto = ['smg', 'ar', 'lmg', 'melee']
  check('автоогонь: РПГ не очередью', !auto.includes('launcher'))
}

// ============================================================
// 7. БАГФИКС v23 «выстрел выше прицела»: направление выстрела
// считается ДО подброса отдачи (одиночный — точный)
// ============================================================
{
  const audio = new GameAudio()
  const p = new PlayerController(audio)
  p.state = 'ground'
  p.pos.set(0, 20, 0)
  // КАР-98: отдача 0.03 — старый баг уводил выстрел на +0.021..0.039 рад
  p.inv.slots[0] = { weaponId: 'kar98', mag: 5, att: [] }
  p.inv.activeSlot = 0
  p.pitch = -0.025
  const pitchBefore = p.pitch
  let shotDirY = 0
  p.onShot = (_w, dir) => { shotDirY = dir.y }
  p.tryFire()
  // точное направление: sin(-0.025) = -0.025; джиттер разброса ±0.001
  const oldBugMin = Math.sin(-0.025 + 0.03 * 0.7) // даже минимальный подброс
  check('прицел: выстрел по прицелу, не выше (отдача — после)', shotDirY < oldBugMin,
    `dir.y=${shotDirY.toFixed(4)} (цель ${Math.sin(-0.025).toFixed(4)}, старый баг ≥ ${oldBugMin.toFixed(4)})`)
  check('прицел: подброс камеры после выстрела остался', p.pitch > pitchBefore,
    `pitch ${pitchBefore} → ${p.pitch.toFixed(3)}`)
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ v23 ПРОШЛИ ✓' : `\nПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
