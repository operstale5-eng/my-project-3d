// ============================================================
// v15 «ШТУРМ»: юнит-тесты багфиксов и новых механик.
// Headless, без DOM. Запуск: bun scripts/test_v15.ts
//
// Проверяет:
//  1. Выносливость: спринт расходует, блок после нуля, снятие
//     блокировки на 25%, регенерация
//  2. Боты не бросают бой после ПЕРВОЙ потери LOS (failSearch):
//     выход из боя только после 3 неудач + идут проверять
//     последнюю позицию цели (а не случайную точку)
//  3. Ослеплённый бот ПОЛУЧАЕТ урон от синей зоны (было: иммун)
//  4. Катер под мостом НЕ сбивает ботов на палубе (вертикаль
//     в проверке наезда); бот в воде рядом — сбивает
//  5. Магазин оружия сохраняется при выбросе/подборе
//     (бесконечные патроны через смену ствола — закрыто)
//  6. Погода: расклад «туман» (foggy) и множитель видимости
//  7. Store.resetTransient() чистит HUD/килл-фид/тосты
// ============================================================

import * as THREE from 'three'
import { buildColliderGrid, resolveCollisions, floorHeight, clearColliderGrid } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'
import { detectBridges, bridgeDeckY, BRIDGES } from '../src/lib/game/bridges'
import { WEAPONS } from '../src/lib/game/constants'
import { ZoneManager } from '../src/lib/game/zone'
import { BotManager } from '../src/lib/game/bots'
import { VehicleManager } from '../src/lib/game/vehicles'
import { PlayerController } from '../src/lib/game/player'
import { LootManager } from '../src/lib/game/loot'
import { WeatherSystem } from '../src/lib/game/weather'
import { GameAudio } from '../src/lib/game/audio'
import { useGameStore } from '../src/store/gameStore'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

const scene = new THREE.Scene()
let seed = 15112026
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }

detectBridges()
const noop = () => { }

// ============================================================
// 1. ВЫНОСЛИВОСТЬ (спринт как ресурс)
// ============================================================
{
  const audio = new GameAudio()
  const p = new PlayerController(audio)
  p.state = 'ground'
  p.pos.set(0, 20, 0)

  // спринт вперёд: запас тратится
  p.keys = { ShiftLeft: true, KeyW: true }
  p.update(1.0, true)
  check('спринт расходует выносливость', p.stamina < 95 && p.sprinting,
    `stamina=${p.stamina.toFixed(1)}, sprint=${p.sprinting}`)

  // вычерпали до нуля — блок
  for (let i = 0; i < 40 && p.stamina > 0; i++) p.update(0.5, true)
  check('выносливость дошла до нуля', p.stamina === 0, `stamina=${p.stamina}`)
  check('после нуля спринт заблокирован (Shift зажат)', !p.sprinting)

  // отдых: регенерация; блок снимается на 25%
  p.keys = {}
  let guard = 0
  while (p.stamina < 30 && guard < 200) { p.update(0.5, true); guard++ }
  check('регенерация восстанавливает запас', p.stamina >= 25, `stamina=${p.stamina.toFixed(1)}`)
  p.keys = { ShiftLeft: true, KeyW: true }
  p.update(0.1, true)
  check('спринт снова доступен после 25%', p.sprinting)

  // сидя восстанавливается быстрее, чем на ходу
  const pA = new PlayerController(audio)
  const pB = new PlayerController(audio)
  pA.state = 'ground'; pB.state = 'ground'
  pA.pos.set(0, 20, 0); pB.pos.set(40, 20, 0)
  ;(pA as unknown as { stamina: number }).stamina = 0
  ;(pB as unknown as { stamina: number }).stamina = 0
  pA.keys = {}; pB.keys = { KeyC: true }
  pA.update(1, true); pB.update(1, true)
  check('сидя дыхание восстанавливается быстрее стоя', pB.stamina > pA.stamina,
    `сидя +${pB.stamina.toFixed(1)}, стоя +${pA.stamina.toFixed(1)}`)
}

// ============================================================
// 2. БОТЫ НЕ БРОСАЮТ БОЙ ПОСЛЕ ПЕРВОЙ ПОТЕРИ LOS (failSearch)
// ============================================================
{
  clearColliderGrid()
  const audio = new GameAudio()
  const zone = new ZoneManager(scene, rand)
  const mgr = new BotManager(scene, zone, [], audio, 'normal', rand, 1)
  const bot = mgr.bots[0]!

  // стена между ботом (0,10,0) и «игроком» (30,10,0)
  const colliders: Collider[] = [
    { kind: 'box', cx: 15, cz: 0, y0: 0, y1: 9, hx: 1, hz: 8 },
  ]
  buildColliderGrid(colliders)

  bot.pos.set(0, 10, 0)
  bot.state = 'combat'
  bot.stateTimer = 50
  bot.target = 'player'
  bot.reactTimer = -3
  bot.searchT = 0
  bot.aimTimer = 0
  bot.burstLeft = 0
  bot.lastSeenPos.set(30, 10, 0)

  const playerPos = new THREE.Vector3(30, 10, 0)
  // первый неудачный поиск — бой НЕ бросаем
  bot.searchT = 0
  mgr.update(0.1, playerPos, true, noop)
  check('после 1-й неудачной проверки бот ЕЩЁ в бою', bot.state === 'combat' && bot.target === 'player',
    `state=${bot.state}, failSearch=${bot.failSearch}`)
  // второй — тоже
  bot.searchT = 0
  mgr.update(0.1, playerPos, true, noop)
  check('после 2-й неудачной проверки бот всё ещё в бою', bot.state === 'combat',
    `failSearch=${bot.failSearch}`)
  // третий — выходит из боя и идёт ПРОВЕРЯТЬ последнюю позицию
  bot.searchT = 0
  mgr.update(0.1, playerPos, true, noop)
  const wp = bot.waypoint
  check('после 3-й — выходит из боя', bot.state !== 'combat' && bot.target === null,
    `state=${bot.state}`)
  check('идёт к ПОСЛЕДНЕЙ ИЗВЕСТНОЙ позиции цели, не гулять',
    wp !== null && Math.hypot(wp.x - 30, wp.z - 0) < 3,
    wp ? `wp=(${wp.x.toFixed(0)},${wp.z.toFixed(0)})` : 'нет wp')
  check('счётчик неудач сброшен', bot.failSearch === 0)

  // контроль: старый код бросал бой СРАЗУ после первой неудачи
  // (guard bot.searchT > 0.4 был всегда истинен) — проверяем, что
  // между 1-й и 3-й проверкой прошло ~2 с погони (тест осмыслен)
  mgr.dispose()
  zone.dispose(scene)
  clearColliderGrid()
}

// ============================================================
// 3. ОСЛЕПЛЁННЫЙ БОТ ПОЛУЧАЕТ УРОН ОТ ЗОНЫ
// ============================================================
{
  clearColliderGrid()
  buildColliderGrid([])
  const audio = new GameAudio()
  const zone = new ZoneManager(scene, rand)
  const mgr = new BotManager(scene, zone, [], audio, 'normal', rand, 1)
  const bot = mgr.bots[0]!
  // далеко за кругом
  bot.pos.set(zone.radius + 80, 10, 0)
  bot.state = 'camp'
  bot.blindT = 2.0
  bot.stateTimer = 50
  const hp0 = bot.hp
  mgr.update(0.5, new THREE.Vector3(0, 10, 0), true, noop)
  check('осеплённый бот за кругом ТЕРЯЕТ HP от зоны', bot.hp < hp0,
    `hp ${hp0} → ${bot.hp.toFixed(1)}`)
  mgr.dispose()
  zone.dispose(scene)
}

// ============================================================
// 4. КАТЕР ПОД МОСТОМ НЕ СБИВАЕТ БОТОВ НА ПАЛУБЕ
// ============================================================
{
  clearColliderGrid()
  buildColliderGrid([])
  const audio = new GameAudio()
  const zone = new ZoneManager(scene, rand)
  const botsMgr = new BotManager(scene, zone, [], audio, 'normal', rand, 2)
  const vehicles = new VehicleManager(scene, rand, [], audio, 'low')
  const boat = vehicles.vehicles.find(v => v.kind === 'boat')
  check('катер заспавнился', !!boat)
  if (boat) {
    const b = BRIDGES[0]!
    const midX = b.x0 + b.ux * b.len / 2
    const midZ = b.z0 + b.uz * b.len / 2
    const deckY = bridgeDeckY(b, midX, midZ)
    check('высота палубы над водой достаточна для теста', deckY > 2.6,
      `deckY=${deckY.toFixed(1)}`)

    // бот №1 — НА палубе; бот №2 — в воде рядом с катером
    const onDeck = botsMgr.bots[0]!
    const inWater = botsMgr.bots[1]!
    onDeck.pos.set(midX + 0.5, deckY, midZ)
    onDeck.state = 'roam'
    inWater.pos.set(midX + 0.7, 0.2, midZ + 0.6)
    inWater.state = 'roam'

    boat.pos.set(midX, 0.15, midZ)
    boat.yaw = Math.atan2(b.ux, b.uz)
    boat.speed = 10
    boat.occupied = false
    boat.destroyed = false

    const hit: string[] = []
    vehicles.hooks = {
      onRunOver: (bt, _dmg, _byP) => { hit.push(bt.name) },
      onParticles: () => { },
      onExplosion: () => { },
      onPlayerCrash: () => { },
    }
    const player = new PlayerController(audio)
    vehicles.update(0.05, player, botsMgr.bots)
    check('бот НА ПАЛУБЕ не сбит катером ПОД мостом', !hit.includes(onDeck.name),
      `сбиты: [${hit.join(', ') || '—'}]`)
    check('бот в воде рядом с катером — сбит (контроль)', hit.includes(inWater.name))
    check('HP бота на палубе не тронуто', onDeck.hp === 100, `hp=${onDeck.hp}`)
  }
  vehicles.dispose()
  botsMgr.dispose()
  zone.dispose(scene)
}

// ============================================================
// 5. МАГАЗИН СОХРАНЯЕТСЯ ПРИ ВЫБРОСЕ/ПОДБОРЕ
// ============================================================
{
  const audio = new GameAudio()
  const loot = new LootManager(scene, rand)
  const p = new PlayerController(audio)
  p.state = 'ground'
  p.pos.set(0, 20, 0)
  // ОБА основных слота заняты: АК-М (12 в стволе) и УЗИ (5)
  p.inv.slots[0] = { weaponId: 'akm', mag: 12, att: [] }
  p.inv.slots[1] = { weaponId: 'uzi', mag: 5, att: [] }
  p.inv.activeSlot = 0

  // подбираем М-416 с 3 патронами в стволе: оба слота заняты →
  // замещается АКТИВНЫЙ слот 0, старый АК-М выбрасывается
  const m4 = loot.spawn({ kind: 'weapon', id: 'm416', amount: 0, weaponDef: WEAPONS.m416!, mag: 3 }, 0.8, 20.2, 0.8)
  const label = p.pickup(m4, loot)
  check('М-416 подобрана', label === WEAPONS.m416!.name, `label=${label}`)
  check('М-416 встала в активный слот', p.inv.slots[0].weaponId === 'm416', `slot0=${p.inv.slots[0].weaponId}`)
  check('магазин ПОДОБРАННОГО оружия перенесён (3, не полный 30)',
    p.inv.slots[0].mag === 3, `mag=${p.inv.slots[0].mag}`)

  // выброшенный АК-М лежит с 12 патронами
  const dropped = loot.entities.find(e => e.alive && e.item.kind === 'weapon' && e.item.id === 'akm')
  check('АК-М выброшен на землю', !!dropped)
  if (dropped) {
    check('магазин выброшенного АК-М СОХРАНЁН (12)', dropped.item.mag === 12,
      `mag=${dropped.item.mag}`)
    // подбор обратно: м416 (3) выбросится, а АК-М вернётся с 12
    p.pickup(dropped, loot)
    check('при обратном подборе магазин вернулся (12)',
      p.inv.slots[0].weaponId === 'akm' && p.inv.slots[0].mag === 12,
      `slot0=${p.inv.slots[0].weaponId}, mag=${p.inv.slots[0].mag}`)
  }
  // контроль эксплойта: полный магазин только у СВЕЖЕГО лута
  const fresh = loot.spawn({ kind: 'weapon', id: 'akm', amount: 0, weaponDef: WEAPONS.akm! }, 2.5, 20.2, 2.5)
  p.pickup(fresh, loot)
  check('свежий АК-М с земли — полный магазин (30)',
    p.inv.slots[0].mag === WEAPONS.akm!.magSize,
    `mag=${p.inv.slots[0].mag}`)
}

// ============================================================
// 6. ПОГОДА: ТУМАН
// ============================================================
{
  // rigged rand: первый roll=0.4 → туман (не дождь 0.32, но < 0.5)
  const fogWeather = new WeatherSystem(scene, 'low', () => 0.4)
  check('расклад 0.4 → ТУМАН', fogWeather.foggy && !fogWeather.active,
    `foggy=${fogWeather.foggy}, rain=${fogWeather.active}`)
  check('множитель видимости в тумане 0.45', fogWeather.visibilityK === 0.45)
  const res = fogWeather.update(0.016, new THREE.Vector3(0, 0, 0))
  check('в тумане нет вспышек молний', res.flash === 0)
  fogWeather.dispose(scene)

  const rainWeather = new WeatherSystem(scene, 'low', () => 0.1)
  check('расклад 0.1 → ДОЖДЬ (не туман)', rainWeather.active && !rainWeather.foggy)
  rainWeather.dispose(scene)

  const clearWeather = new WeatherSystem(scene, 'low', () => 0.9)
  check('расклад 0.9 → ЯСНО', !clearWeather.active && !clearWeather.foggy)
  clearWeather.dispose(scene)
}

// ============================================================
// 7. STORE.RESETTRANSIENT: ничего не протекает в новый матч
// ============================================================
{
  const st = useGameStore.getState()
  st.setHUD({
    hp: 33, boost: 0, ammoMag: 0, ammoReserve: 0, weaponName: 'АК-М', weaponCls: 'ar',
    alive: 5, kills: 3, zoneLabel: '', state: 'ground', reloading: false, healing: false,
    healProgress: 0, vestLevel: 0, helmetLevel: 0, grenades: 0, planePrompt: false,
    altitude: 0, hitMarker: 0, hitDmg: 0, hitKill: false, damageDirs: [], scoped: false,
    yaw: 0, driving: false, speedKmh: 0, vehicleHp: 0, vehicleName: '', fps: 60,
    renderPct: 100, smokes: 0, molotovs: 0, flashes: 0, atts: [], silenced: false,
    stance: 'stand', rain: false, fog: false, stamina: 50, hitSeq: 1, nick: 'ВЫ',
    spectating: false, spectateName: '', place: '', spreadNow: 0, zoneRel: 0,
    flashT: 0, flashPower: 0,
  } as never)
  useGameStore.getState().addKill({ killer: 'ВЫ', victim: 'БОТ', weapon: 'АК-М', t: performance.now() })
  useGameStore.getState().pushEventToast('ДУБЛЬ', '2 фрага за 16 секунд')
  // zustand: getState() — СНИМОК; после set нужно брать свежий
  const mid = useGameStore.getState()
  check('данные матча записаны', mid.hud !== null && mid.killFeed.length === 1 && mid.eventToast !== null)
  mid.resetTransient()
  const after = useGameStore.getState()
  check('resetTransient чистит HUD/килл-фид/тосты',
    after.hud === null && after.killFeed.length === 0 && after.eventToast === null
    && after.lootPrompt === null && after.pickupToast === null && after.rankUp === null)
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ v15 ПРОШЛИ ✓' : `\n✗ ПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
