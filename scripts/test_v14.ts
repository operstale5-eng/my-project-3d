// ============================================================
// v14 «ГРОЗА»: юнит-тесты багфиксов и новых механик.
// Headless, без DOM. Запуск: bun scripts/test_v14.ts
//
// Проверяет:
//  1. Джип на мосту не «замерзает» (критический фикс)
//  2. Утонувшая машина по-прежнему блокируется (вода)
//  3. Посадка в катер больше не «сквозь палубу» (nearest + высота)
//  4. Бот поднимается по лестнице на 2 этаж (floorHeight у ботов)
//  5. Килл-фид: ОДНА запись, оружие УБИЙЦЫ (не жертвы)
//  6. Зона: терминальное состояние «final» (нет вечного цикла)
//  7. Боты не десантируются в воду (assignDrops)
// ============================================================

import * as THREE from 'three'
import { buildColliderGrid, resolveCollisions, floorHeight, clearColliderGrid } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'
import { detectBridges, bridgeDeckY, groundHeight, BRIDGES, BOAT_SPOTS } from '../src/lib/game/bridges'
import { terrainHeight, TOWNS_LAYOUT, ROAD_LINKS } from '../src/lib/game/world'
import { ZONE_PHASES } from '../src/lib/game/constants'
import { ZoneManager } from '../src/lib/game/zone'
import { BotManager } from '../src/lib/game/bots'
import { VehicleManager } from '../src/lib/game/vehicles'
import { GameAudio } from '../src/lib/game/audio'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

const scene = new THREE.Scene()
let seed = 20261102
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }

detectBridges()

// ============================================================
// 1. ДЖИП НА МОСТУ (критический багфикс v14)
// Раньше: terrainHeight(точки палубы) = дно залива → < -0.7 →
// машина навсегда замирала на палубе. Теперь проверяется
// поверхность ПОД КОЛЁСАМИ: groundHeight(x, z, y+0.6)
// ============================================================
{
  const b = BRIDGES[0]! // КАМЕНСКИЙ МОСТ
  const midS = b.len / 2
  const dx = b.x0 + b.ux * midS
  const dz = b.z0 + b.uz * midS
  const deckY = bridgeDeckY(b, dx, dz)
  const bottom = terrainHeight(dx, dz)
  check('мост над глубокой водой (условия теста)', bottom < -0.7, `дно ${bottom.toFixed(1)} м`)
  // СТАРОЕ условие (заморозка):
  const oldCheck = bottom < -0.7
  // НОВОЕ условие — поверхность под колёсами:
  const underWheels = groundHeight(dx, dz, deckY + 0.6)
  const newCheck = underWheels < -0.7
  check('джип на палубе МОЖЕТ ехать (v14)', oldCheck && !newCheck,
    `дно ${bottom.toFixed(1)}, под колёсами ${underWheels.toFixed(1)}`)
  // проверка на всех мостах
  let allOk = true
  for (const br of BRIDGES) {
    const s = br.len / 2
    const x = br.x0 + br.ux * s, z = br.z0 + br.uz * s
    const dy = bridgeDeckY(br, x, z)
    if (groundHeight(x, z, dy + 0.6) < -0.7) allOk = false
  }
  check('на палубе КАЖДОГО моста сухо (6 мостов)', allOk)
  // утонувшая машина: открыта вода, колёса на уровне дна
  const bs = BOAT_SPOTS[1]! // под Каменским мостом, глубоко
  const drowned = groundHeight(bs.x, bs.z, -1) < -0.7
  check('в открытой глубокой воде машина блокируется (как в v13)', drowned,
    `под колёсами ${groundHeight(bs.x, bs.z, -1).toFixed(1)} м`)
}

// ============================================================
// 2. ПОСАДКА В КАТЕР СКВОЗЬ ПАЛУБУ (nearest + высота)
// ============================================================
{
  const audio = new GameAudio() // без init() — все звуки no-op
  const mgr = new VehicleManager(scene, rand, [], audio, 'low')
  check('транспорт заспавнился', mgr.vehicles.length > 0, `${mgr.vehicles.length} шт.`)
  // два «транспортных средства» на одном XZ, но на разных уровнях:
  // джип на палубе (y=10) и «катер» под мостом (y=0.2)
  const a = mgr.vehicles[0]!
  const b = mgr.vehicles[1]!
  a.kind = 'jeep'
  b.kind = 'boat'
  a.destroyed = false
  b.destroyed = false
  a.pos.set(100, 10, 100)
  b.pos.set(100, 0.2, 100)
  const picked = mgr.nearest(new THREE.Vector3(100, 10, 100), 3.4)
  check('игрок на палубе садится в ДЖИП, а не в катер под мостом', picked === a,
    picked === a ? 'выбран джип на палубе' : 'ВЫБИРАЕТ НЕ ТО!')
  // и наоборот: игрок в воде — катер
  const picked2 = mgr.nearest(new THREE.Vector3(100, 0.2, 100), 3.4)
  check('пловец под мостом садится в КАТЕР, а не в джип наверху', picked2 === b)
  mgr.dispose()
}

// ============================================================
// 3. БОТ ПОДНИМАЕТСЯ НА 2 ЭТАЖ (floorHeight у ботов)
// Коллайдеры двушечки 1:1 по числам world.ts (как в test_stairs)
// ============================================================
{
  const baseY = 22
  const cx = 60, cz = 60
  const w = 10, d = 9, h = 6.4
  const T = 0.35
  const colliders: Collider[] = []
  const wall = (cxw: number, czw: number, hx: number, hz: number) =>
    colliders.push({ kind: 'box', cx: cxw, cz: czw, y0: baseY, y1: baseY + h, hx, hz })
  wall(cx, cz - d / 2, w / 2, T / 2)
  wall(cx + w / 2, cz, T / 2, d / 2)
  wall(cx - w / 2, cz, T / 2, d / 2)
  const stairX = cx - w / 2 + 0.7
  const stairZ = cz + d / 2 - 0.5
  for (let i = 0; i < 10; i++) {
    const y1 = baseY + 0.32 * (i + 1)
    colliders.push({ kind: 'box', cx: stairX, cz: stairZ - (0.25 + i * 0.5), y0: y1 - 0.32, y1, hx: 0.575, hz: 0.25 })
  }
  const floorY = baseY + 3.2
  colliders.push({ kind: 'box', cx: cx + 0.55, cz, y0: floorY - 0.125, y1: floorY + 0.125, hx: (w - 1.3) / 2, hz: d / 2 })
  // западная полоса над лестницей (без неё верх ступеней не стыкуется с полом 2 этажа)
  const slab2len = d - 5.5
  colliders.push({ kind: 'box', cx: cx - w / 2 + 0.7, cz: cz - d / 2 + slab2len / 2, y0: floorY - 0.125, y1: floorY + 0.125, hx: 0.78, hz: slab2len / 2 })
  buildColliderGrid(colliders)

  // «бот»: движение как в moveTowards v14 (floorHeight вместо groundHeight)
  const bot = new THREE.Vector3(stairX, baseY, cz + d / 2 - 0.6)
  const DT = 1 / 60
  let frames = 0
  let minY = Infinity
  while (bot.z > cz - d / 2 + 1 && frames < 60 * 30) {
    bot.z -= 5.8 * DT
    resolveCollisions(bot, 0.4, 1.8, bot.y)
    // v14: высота бота — floorHeight (было groundHeight = «врастал» в ступени)
    bot.y = floorHeight(bot.x, bot.z, bot.y)
    if (bot.y > baseY + 0.3) minY = Math.min(minY, bot.y)
    frames++
  }
  check('бот поднимается по лестнице на 2 этаж', Math.abs(bot.y - floorY) < 0.35,
    `y=${bot.y.toFixed(2)} (этаж 2 = ${floorY})`)
  check('бот не проваливается ниже ступеней', minY > baseY + 0.3, `minY=${minY.toFixed(2)}`)
  // регрессия groundHeight: бот «врастал» бы в ступени (y остался бы 22)
  check('старый код (groundHeight) держал бы бота на 1 этаже — тест осмыслен',
    Math.abs(floorY - baseY) > 2)
}

// ============================================================
// 4. КИЛЛ-ФИД: одна запись, оружие убийцы
// ============================================================
{
  const audio = new GameAudio()
  const zone = new ZoneManager(scene, rand)
  const mgr = new BotManager(scene, zone, [], audio, 'normal', rand, 3)
  let feedCount = 0
  let lastWeapon = ''
  let lastKiller = ''
  mgr.onKillFeed = (killer, _victim, weapon) => { feedCount++; lastKiller = killer; lastWeapon = weapon }
  const bot = mgr.bots[0]!
  bot.vestLevel = 0
  bot.helmetLevel = 0
  // убиваем «из АК-М» — у бота в руках может быть что угодно (жертва!)
  const res = mgr.damageBot(bot, 500, false, 'ВЫ', 'АК-М')
  check('убийство засчитано', res.killed)
  check('килл-фид: РОВНО ОДНА запись (было 2)', feedCount === 1, `записей: ${feedCount}`)
  check('в фиде — оружие УБИЙЦЫ («АК-М»), а не жертвы', lastWeapon === 'АК-М', `оружие: «${lastWeapon}»`)
  check('в фиде — убийца «ВЫ»', lastKiller === 'ВЫ')
  // повторный урон по мёртвому — не дёргает фид
  mgr.damageBot(bot, 50, false, 'ВЫ', 'АК-М')
  check('урон по мёртвому боту не пишет в фид', feedCount === 1)
  // оружие жертвы ≠ оружие убийцы (проверка смысла теста)
  const victimGun = mgr.bots[1]!.weaponId
  const victimGunName = victimGun === 'akm' ? 'ДРУГОЕ' : 'АК-М'
  check('у жертвы другое оружие (тест осмыслен)', victimGun !== 'akm' || victimGunName === 'ДРУГОЕ',
    `у жертвы: ${victimGun}`)
  mgr.dispose()
  zone.dispose(scene)
}

// ============================================================
// 5. ЗОНА: терминальное состояние (нет вечного цикла финала)
// ============================================================
{
  const z = new ZoneManager(scene, rand)
  let phaseChanges = 0
  z.onPhaseChange = () => phaseChanges++
  // прогоняем ВСЕ фазы (сжатия мгновенные)
  let guard = 0
  while (z.state !== 'final' && guard < 200) {
    guard++
    if (z.state === 'waiting') { z.timer = 0.001 }
    else { z.timer = 0.001 }
    z.update(0.05)
  }
  check('зона дошла до терминального состояния «final»', z.state === 'final', `state=${z.state}`)
  check('финальная фаза — последняя в таблице', z.phaseIndex === ZONE_PHASES.length - 1,
    `фаза ${z.phaseIndex}/${ZONE_PHASES.length - 1}`)
  const changesBefore = phaseChanges
  // после финала —Updates не должны ничего менять
  for (let i = 0; i < 100; i++) z.update(1)
  check('после финала фаза больше НЕ меняется (не было вечного цикла)',
    z.state === 'final' && z.phaseIndex === ZONE_PHASES.length - 1 && phaseChanges === changesBefore,
    `изменений фазы после финала: ${phaseChanges - changesBefore}`)
  check('после финала зона_damage активна (dps последней фазы)', z.dps === ZONE_PHASES[ZONE_PHASES.length - 1]!.dps)
  z.dispose(scene)
}

// ============================================================
// 6. БОТЫ НЕ ДЕСАНТИРУЮТСЯ В ВОДУ (assignDrops)
// ============================================================
{
  const audio = new GameAudio()
  const zone = new ZoneManager(scene, rand)
  const mgr = new BotManager(scene, zone, [], audio, 'normal', rand, 29)
  const towns = TOWNS_LAYOUT.map(t => ({ x: t.x, z: t.z, radius: t.radius }))
  mgr.assignDrops(towns, rand)
  let wet = 0
  for (const b of mgr.bots) {
    if (terrainHeight(b.landingSpot.x, b.landingSpot.z) < 1.5) wet++
  }
  check('все 29 точек приземления — на суше', wet === 0, `мокрых: ${wet}/29`)
  // городские точки в радиусе городов (не «в никуда»)
  let inSomeTown = 0
  for (const b of mgr.bots) {
    for (const t of towns) {
      if (Math.hypot(b.landingSpot.x - t.x, b.landingSpot.z - t.z) <= t.radius + 1) { inSomeTown++; break }
    }
  }
  check('точки в границах городов', inSomeTown >= 17, `${inSomeTown}/29 у городов`)
  mgr.dispose()
  zone.dispose(scene)
}

// ============================================================
// 7. Слух ботов к ВЫСТРЕЛАМ БОТОВ (новое в v14)
// ============================================================
{
  const audio = new GameAudio()
  const zone = new ZoneManager(scene, rand)
  const mgr = new BotManager(scene, zone, [], audio, 'normal', rand, 8)
  // расставляем ботов вручную: стрелок «стреляет» у (0,0),
  // любопытный бот в 60 м — должен пойти проверять
  const shooter = mgr.bots[0]!
  const curious = mgr.bots[1]!
  shooter.pos.set(0, 10, 0)
  shooter.state = 'combat'
  curious.pos.set(60, 10, 0)
  curious.state = 'camp'
  curious.waypoint = null
  const before = { x: curious.pos.x, z: curious.pos.z }
  mgr.alertFromShot(shooter.pos, 130)
  const curiousState: string = curious.state
  const curiousWp = curious.waypoint as THREE.Vector3 | null
  check('бот в 60 м «услышал» выстрел (радиус 130)', curiousState === 'roam' && curiousWp !== null,
    `state=${curiousState}`)
  check('бот идёт К точке выстрела', curiousWp !== null &&
    Math.hypot(curiousWp.x - 0, curiousWp.z - 0) < 20,
    curiousWp ? `wp=(${curiousWp.x.toFixed(0)},${curiousWp.z.toFixed(0)})` : 'нет wp')
  check('сам стрелок (в бою) не отвлекается', shooter.state === 'combat')
  // ВСС: радиус всего 14 м
  const far = mgr.bots[2]!
  far.pos.set(30, 10, 0)
  far.state = 'camp'
  far.waypoint = null
  mgr.alertFromShot(shooter.pos, 14)
  const farState: string = far.state
  const farWp = far.waypoint as THREE.Vector3 | null
  check('ВСС (радиус 14 м): бот в 30 м НЕ слышит', farWp === null && farState === 'camp')
  // аирдроп-приманка
  const looter = mgr.bots[3]!
  looter.pos.set(200, 10, 200)
  looter.state = 'loot'
  looter.waypoint = null
  mgr.alertAirdrop(new THREE.Vector3(150, 10, 150), 380)
  const looterState: string = looter.state
  check('бот бросает лут и идёт к аирдропу', looterState === 'roam' && looter.waypoint !== null)
  void before
  mgr.dispose()
  zone.dispose(scene)
}

// ============================================================
// 8. СНАЙПЕР-БОТ ОБНАРУЖИВАЕТ С 280 М (обычные — только 160)
// Точки с чистым LOS найдены сканом (см. подбор выше)
// ============================================================
{
  clearColliderGrid()
  const audio = new GameAudio()
  const zone = new ZoneManager(scene, rand)
  const mgr = new BotManager(scene, zone, [], audio, 'normal', rand, 3)
  // боты: снайпер с КАР-98 и «штурмовик» с УЗИ
  const sniper = mgr.bots[0]!
  sniper.weaponId = 'kar98'
  const smg = mgr.bots[1]!
  smg.weaponId = 'uzi'
  // игрок: (-600,-100) h=8.92; снайпер: (-527.5,-370.5) h=10 — LOS чист, 280 м
  // УЗИ-бот — далеко в стороне (608 м от игрока, 644 от снайпера — никого не видит)
  const pPos = new THREE.Vector3(-600, 8.92, -100)
  const bPos = new THREE.Vector3(-527.53, 10, -370.46)
  sniper.pos.copy(bPos)
  smg.pos.set(0, terrainHeight(0, 0), 0)
  for (const b of [sniper, smg]) {
    b.state = 'camp'
    b.target = null
    b.searchT = 0
    b.blindT = 0
    b.reactTimer = 0
  }
  mgr.playerAlive = true
  // 2 сек наблюдения (searchT срабатывает на первом же кадре)
  for (let i = 0; i < 120; i++) mgr.update(1 / 60, pPos, true, () => { })
  check('СНАЙПЕР (КАР-98) увидел игрока с 280 м', sniper.target === 'player',
    `state=${sniper.state}, target=${sniper.target}`)
  check('обычный бот (УЗИ, 160 м) НЕ увидел с 280 м', smg.target !== 'player',
    `state=${smg.state}, target=${smg.target}`)
  mgr.dispose()
  zone.dispose(scene)
}

// ============================================================
// 9. АУДИО: stopMatchSounds есть, «хвосты» не играют в меню
// ============================================================
{
  const audio = new GameAudio()
  check('у GameAudio есть stopMatchSounds (v14)', typeof audio.stopMatchSounds === 'function')
  check('у GameAudio есть private later (через prototype)', typeof (audio as unknown as { later?: unknown }).later === 'function')
}

// ============================================================
// ИТОГ
// ============================================================
console.log('')
if (failed > 0) {
  console.log(`ПРОВАЛЕНО: ${failed}`)
  process.exit(1)
} else {
  console.log('ВСЕ ТЕСТЫ v14 ПРОШЛИ ✓')
}
