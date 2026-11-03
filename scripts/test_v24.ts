// ============================================================
// v24 «ГЛУБИНА»: юнит-тесты карьера, АС «ВАЛ», самосвала.
// Headless, без DOM. Запуск: bun scripts/test_v24.ts
//
// Проверяет:
//  1. Террейн карьера: уступы, затопленный котлован, серпантин,
//     проходимость стен (нет обрывов > шага)
//  2. Локация: TOWNS_LAYOUT + generateTowns + здания на берме
//     не попадают в котлован/серпантин
//  3. АС «ВАЛ»: константы, лут-таблица, модель, якоря модулей
//  4. Самосвал «БЕГЕМОТ»: модель (6 колёс, 2 поворотные),
//     TRUCK_SPOTS на суше, боты не садятся
//  5. Мостки: лестница вниз к барже проходима (шаг ≤ 0.65)
// ============================================================

import * as THREE from 'three'
import { WEAPONS, LOOT_TABLES } from '../src/lib/game/constants'
import { TOWNS_LAYOUT, generateTowns, terrainHeight, isWater, QUARRY, TRUCK_SPOTS, quarryTint } from '../src/lib/game/world'
import { buildWeaponModel, weaponLength, ATT_ANCHORS } from '../src/lib/game/weapons3d'
import { buildColliderGrid, resolveCollisions, floorHeight, clearColliderGrid } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. ТЕРРЕЙН КАРАЬЕРА
// ============================================================
{
  const Q = QUARRY
  const at = (r: number, phi = 0) => terrainHeight(Q.x + Math.cos(phi) * r, Q.z + Math.sin(phi) * r)
  check('карьер: дно затоплено (h=-9, вода)', Math.abs(at(0) + 9) < 0.2 && isWater(Q.x, Q.z))
  check('карьер: подводный откос (13 м)', Math.abs(at(Q.poolR - 8) + 4.5) < 1.2, `h=${at(Q.poolR - 8).toFixed(2)}`)
  check('карьер: уступ 2 — берег (3.4)', Math.abs(at(62) - Q.b2H) < 0.3, `h=${at(62).toFixed(2)}`)
  check('карьер: уступ 1 (8.2)', Math.abs(at(86) - Q.b1H) < 0.3, `h=${at(86).toFixed(2)}`)
  check('карьер: верхняя берма (13.5)', Math.abs(at(110) - Q.rimH) < 0.3, `h=${at(110).toFixed(2)}`)
  check('карьер: за кромкой рельеф возвращается (r+40)', Math.abs(at(Q.rimR + 40) - Q.rimH) > 1.5)

  // серпантин: дорога лежит на террейне (полотно ровное ±1.4 м).
  // v27: Р-8 пересекает серпантин (~φ0.81) — на перекрёстке коридор
  // Р-8 режет полотно (интерсекшн, заезд на террасу пандусом ≤28%)
  {
    const PHI0 = 0, PHI1 = 2.8, R0 = 108, R1 = 68, H0 = 13.4, H1 = 3.4
    const A8 = TOWNS_LAYOUT[8], B8 = TOWNS_LAYOUT[1]
    const abx = B8.x - A8.x, abz = B8.z - A8.z
    const abLen = Math.hypot(abx, abz)
    const distToP8 = (x: number, z: number) => {
      const tt = Math.max(0, Math.min(1, ((x - A8.x) * abx + (z - A8.z) * abz) / (abLen * abLen)))
      return Math.hypot(x - (A8.x + abx * tt), z - (A8.z + abz * tt))
    }
    let worst = 0
    for (let i = 0; i <= 40; i++) {
      const t = i / 40
      const phi = PHI0 + (PHI1 - PHI0) * t
      const r = R0 + (R1 - R0) * t
      const roadH = H0 + (H1 - H0) * t
      const x = Q.x + Math.cos(phi) * r, z = Q.z + Math.sin(phi) * r
      if (distToP8(x, z) < 12) continue   // зона перекрёстка Р-8
      worst = Math.max(worst, Math.abs(terrainHeight(x, z) - roadH))
    }
    check('серпантин: полотно совпадает с террейном (вне перекрёстка Р-8)', worst < 0.12, `макс.δ=${worst.toFixed(3)}`)
  }

  // проходимость: нет ступеней выше «шага» (0.65) на 0.25 м пробе
  {
    let maxStep = 0
    for (let phi = 0; phi < Math.PI * 2; phi += Math.PI / 24) {
      for (let r = 30; r < 130; r += 0.25) {
        const d = Math.abs(at(r + 0.25, phi) - at(r, phi))
        if (d > maxStep) maxStep = d
      }
    }
    check('стены уступов проходимы (шаг ≤ 0.65 на 0.25 м)', maxStep <= 0.651, `макс.шаг=${maxStep.toFixed(3)}`)
  }

  // окраска: котлован не зелёный
  {
    const t1 = quarryTint(Q.x + 86, Q.z) // уступ 1
    const t2 = quarryTint(Q.x + 600, Q.z)
    const greenish = t1 ? (t1[1] > t1[0] && t1[1] > t1[2]) : false
    check('окраска карьера — порода (не трава)', !!t1 && !!greenish === false && t2 === null,
      t1 ? `rgb(${t1.map(v => Math.round(v)).join(',')})` : '—')
  }
}

// ============================================================
// 2. ЛОКАЦИЯ И ЗДАНИЯ
// ============================================================
{
  const towns = generateTowns()
  const q = towns.find(t => t.kind === 'quarry')
  check('локация «КАРЬЕР „ГЛУБИНЫЙ“» генерируется', !!q && q.name.includes('ГЛУБИНЫЙ'))
  check('здания карьера: 3 шт на берме', q?.buildings.length === 3, `n=${q?.buildings.length}`)
  let bad = 0
  for (const b of q?.buildings ?? []) {
    const r = Math.hypot(b.cx - QUARRY.x, b.cz - QUARRY.z)
    // берма: 99..118, вне серпантина (φ -0.35..-1.0)
    if (r < 99 || r > 118) bad++
    const phi = Math.atan2(b.cz - QUARRY.z, b.cx - QUARRY.x)
    const inSpiral = phi > -0.15 && phi < 2.95
    if (inSpiral) bad++
    // пол здания — ровная берма
    if (Math.abs(terrainHeight(b.cx, b.cz) - QUARRY.rimH) > 0.3) bad++
  }
  check('здания на берме (не в котловане/серпантине, пол ровный)', bad === 0, `ошибок=${bad}`)
  // земля у зданий не проваливается под воду
  check('миникарта/город: terrainHeight deterministic', generateTowns().find(t => t.kind === 'quarry')?.buildings.length === 3)
}

// ============================================================
// 3. АС «ВАЛ»
// ============================================================
{
  const val = WEAPONS.val
  check('ВАЛ: есть, класс ar, патроны 9х39', !!val && val.cls === 'ar' && val.ammo === '939', val?.name ?? '—')
  check('ВАЛ: урон 40, магазин 20, темп 0.092', val?.damage === 40 && val?.magSize === 20 && val?.rof === 0.092)
  check('ВАЛ: интегрированный глушитель + military', val?.silenced === true && val?.tier === 'military')
  const mil = LOOT_TABLES.military.find(e => e.kind === 'weapon' && e.id === 'val')
  const others = (['common', 'mid'] as const).filter(t =>
    LOOT_TABLES[t].some(e => e.kind === 'weapon' && e.id === 'val'))
  check('ВАЛ: только в военной лут-таблице', !!mil && others.length === 0, mil ? `weight=${mil.weight}` : '—')
  // 3D-модель
  const model = buildWeaponModel('val')
  const merged = model.getObjectByName('merged')
  const flash = model.getObjectByName('flash')
  check('ВАЛ: 3D-модель (склеенный меш + вспышка)', !!merged && !!flash)
  const box = new THREE.Box3().setFromObject(model)
  const len = box.max.z - box.min.z
  check('ВАЛ: габарит ≈ 0.9 м (компакт)', len > 0.7 && len < 1.05, `len=${len.toFixed(2)}`)
  check('ВАЛ: weaponLength 0.9', weaponLength('val') === 0.9)
  check('ВАЛ: якоря модулей (коллиматор/4x/магазин+)', !!ATT_ANCHORS.val && ATT_ANCHORS.val.muzzleZ === -0.41)
}

// ============================================================
// 4. САМОСВАЛ «БЕГЕМОТ»
// ============================================================
{
  // модель напрямую через кэш прототипов не экспортирована —
  // проверяем через VehicleManager (сцена без рендера)
  const { VehicleManager } = await import('../src/lib/game/vehicles')
  const { GameAudio } = await import('../src/lib/game/audio')
  const scene = new THREE.Scene()
  const audio = new GameAudio()
  const towns = generateTowns()
  const rand = () => 0.42
  const mgr = new VehicleManager(scene, rand, towns, audio, 'high')
  // truck нет в road-спавне:
  const roadTrucks = mgr.vehicles.filter(v => v.kind === 'truck').length
  check('самосвалы не спавнятся вдоль трасс (только сценарно)', roadTrucks === 0, `n=${roadTrucks}`)
  // сценарный спавн
  const v = mgr.spawnAt('truck', TRUCK_SPOTS[0].x, TRUCK_SPOTS[0].z, TRUCK_SPOTS[0].yaw, rand)
  check('spawnAt: самосвал создан', v.kind === 'truck' && !v.destroyed)
  check('БЕГЕМОТ: 6 колёс, 2 поворотных', v.wheels.length === 6 && v.frontSteer.length === 2,
    `${v.wheels.length}/${v.frontSteer.length}`)
  check('БЕГЕМОТ: 200 HP, 16.5 м/с, колёса r=0.62', v.hp === 200 && v.maxSpeed === 16.5 && v.wheelR === 0.62)
  check('БЕГЕМОТ: коллайдер крупный (hx 1.3, hz 3.15)', v.collider.hx === 1.3 && v.collider.hz === 3.15)
  check('БЕГЕМОТ: стоит на берме (y=13.5)', Math.abs(v.pos.y - QUARRY.rimH) < 0.4, `y=${v.pos.y.toFixed(2)}`)
  const seat = mgr.seatWorld(v)
  check('БЕГЕМОТ: сиденье высоко (~2.05 над землёй)', Math.abs(seat.y - v.pos.y - 2.05) < 0.01)
  // боты не садятся за руль самосвала
  const fakeBot = { name: 'Тест', pos: new THREE.Vector3(v.pos.x, v.pos.y, v.pos.z) } as never
  check('боты не садятся в самосвал', mgr.enterBot(v, fakeBot) === false)
  // оба спота на суше
  let okSpots = 0
  for (const ts of TRUCK_SPOTS) if (terrainHeight(ts.x, ts.z) > 2) okSpots++
  check('TRUCK_SPOTS: оба на суше', okSpots === TRUCK_SPOTS.length)
}

// ============================================================
// 5. МОСТКИ К БАРЖЕ: спуск-лестница (числа 1:1 world.ts)
// ============================================================
{
  const colliders: Collider[] = []
  const px = -451
  const shoreZ = -146
  const deckY0 = terrainHeight(px, shoreZ)
  const segs = 12
  const segLen = 2.667
  for (let i = 0; i < segs; i++) {
    const cz = shoreZ + (i + 0.5) * segLen
    const top = deckY0 - (i + 1) * (deckY0 - 0.79) / segs
    colliders.push({ kind: 'box', cx: px, cz, y0: top - 0.6, y1: top, hx: 1.0, hz: segLen / 2 })
  }
  // баржа: корпус
  colliders.push({ kind: 'box', cx: -451, cz: -108, y0: -0.55, y1: 0.45, hx: 1.8, hz: 6.0 })
  buildColliderGrid(colliders)

  // «игрок» спускается по мосткам: шаг не проваливается
  // (направление: от берега z=-146 К барже z=-108, т.е. +z)
  const pos = new THREE.Vector3(px, deckY0, shoreZ - 0.4)
  let maxDrop = 0
  let fell = false
  for (let step = 0; step < 60; step++) {
    pos.z += 0.55
    const fy = floorHeight(pos.x, pos.z, pos.y)
    const dy = pos.y - fy
    if (dy > 0.66) { fell = true; break }
    maxDrop = Math.max(maxDrop, dy)
    pos.y = fy
    resolveCollisions(pos, 0.4, 1.8, pos.y)
  }
  check('мостки: спуск без провалов (шаг ≤ 0.65)', !fell && maxDrop <= 0.651, `макс.δ=${maxDrop.toFixed(2)}`)
  // дошли до палубы баржи (z ≈ -114)
  check('мостки: вышли на палубу баржи (y ≈ 0.45)', Math.abs(pos.y - 0.45) < 0.15 && pos.z > -116 && pos.z < -104,
    `z=${pos.z.toFixed(1)}, y=${pos.y.toFixed(2)}`)
  // обратный подъём (шаг 0.3: стены 4 м — круче, реальный кадр ~0.2 м)
  let climbFail = false
  for (let step = 0; step < 140; step++) {
    pos.z -= 0.3
    const fy = floorHeight(pos.x, pos.z, pos.y)
    if (fy - pos.y > 0.66) { climbFail = true; break }
    pos.y = fy
    resolveCollisions(pos, 0.4, 1.8, pos.y)
  }
  check('мостки: обратный подъём на берег', !climbFail && pos.z < -144 && pos.y > 3.0,
    `z=${pos.z.toFixed(1)}, y=${pos.y.toFixed(2)}`)
  clearColliderGrid()
}

// ============================================================
// 6. ЗАЕЗД ПО СЕРПАНТИНУ реальной физикой машины (headless,
//    живой браузер гонять не нужно — физика детерминированная)
// ============================================================
{
  const { VehicleManager } = await import('../src/lib/game/vehicles')
  const { GameAudio } = await import('../src/lib/game/audio')
  const scene = new THREE.Scene()
  const audio = new GameAudio()
  const towns = generateTowns()
  const rand = () => 0.42
  const mgr = new VehicleManager(scene, rand, towns, audio, 'high')
  const v = mgr.spawnAt('truck', TRUCK_SPOTS[0].x, TRUCK_SPOTS[0].z, TRUCK_SPOTS[0].yaw, rand)
  // «игрок» за рулём: минимальный интерфейс, который использует update()
  const fakePlayer = {
    state: 'ground',
    driving: true,
    crouched: false,
    keys: { KeyW: true } as Record<string, boolean>,
    hp: 100,
    pos: new THREE.Vector3(0, -400, 0),
    cancelActions() { /* no-op */ },
  }
  check('заезд: игрок сел за руль', mgr.enter(v, fakePlayer as never))

  // путевые точки серпантина (формула world.ts)
  const wps: { x: number; z: number }[] = []
  for (let i = 0; i <= 18; i++) {
    const t = i / 18
    const phi = 2.8 * t
    const r = 108 + (68 - 108) * t
    wps.push({ x: QUARRY.x + Math.cos(phi) * r, z: QUARRY.z + Math.sin(phi) * r })
  }
  let wi = 0
  let maxSpeed = 0
  let frames = 0
  const DT = 1 / 30
  for (; frames < 4500; frames++) {
    const wp = wps[Math.min(wi, wps.length - 1)]
    const dx = wp.x - v.pos.x, dz = wp.z - v.pos.z
    if (Math.hypot(dx, dz) < 7 && wi < wps.length - 1) wi++
    const want = Math.atan2(dx, dz)
    let d = want - v.yaw
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    v.yaw += Math.max(-0.05, Math.min(0.05, d))
    mgr.update(DT, fakePlayer as never, [])
    maxSpeed = Math.max(maxSpeed, Math.abs(v.speed))
    if (wi >= wps.length - 1 && Math.hypot(dx, dz) < 7) break
  }
  const gameSec = frames * DT
  // выравнивание вертикали (y следует за землёй с запаздыванием dt*9):
  // докручиваем 2 игровые секунды накатом без газа
  fakePlayer.keys['KeyW'] = false
  for (let f = 0; f < 60; f++) mgr.update(DT, fakePlayer as never, [])
  check('заезд: серпантин пройден до берега озера', v.pos.y < 4.0 && v.pos.y > 2.6,
    `y=${v.pos.y.toFixed(2)}, ${(gameSec).toFixed(0)} игровых с, vmax=${maxSpeed.toFixed(1)} м/с`)
  check('заезд: машина не разбилась (HP > 150)', v.hp > 150 && !v.destroyed, `hp=${v.hp.toFixed(0)}`)
  check('заезд: без застреваний (скорость росла)', maxSpeed > 6)
  // дистанция от дна серпантина до центра озера — берег
  const rEnd = Math.hypot(v.pos.x - QUARRY.x, v.pos.z - QUARRY.z)
  check('заезд: финишировал на 2-м уступе (r≈68)', rEnd > 60 && rEnd < 76, `r=${rEnd.toFixed(1)}`)
  clearColliderGrid()
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ v24 ПРОШЛИ ✓' : `\n✗ ПРОВАЛОВ: ${failed}`)
process.exit(failed > 0 ? 1 : 0)
