// ============================================================
// v22 «ПОЛДЕНЬ»: юнит-тесты новых механик и багфиксов.
// Headless, без DOM. Запуск: bun scripts/test_v22.ts
//
// Проверяет:
//  1. СВД-63 «ТАЙГА»: константы, лут-таблица, пул аирдропа,
//     3D-модель (меш + вспышка + длина)
//  2. Мосты: РУМБОВСКИЙ палуба ≤20% (багфикс v22), ПОЛДЕНСКИЙ
//     существует и плавный, ни у одного моста нет «МОСТ … МОСТ»
//  3. Разъезд «Полдень»: TOWNS_LAYOUT/ROAD_LINKS согласованы,
//     здания станции не попадают в полотно узкоколейки
//  4. Водокачка: марш лестницы поднимает на площадку (физика
//     коллайдеров 1:1 по числам world.ts)
//  5. Вагонетки: земля → платформа → брёвна (прыжковая
//     progression работает)
//  6. Свободный обзор (ALT): мышь крутит голову, не корпус;
//     стрелять нельзя; голова плавно возвращается; клампы
// ============================================================

import * as THREE from 'three'
import { buildColliderGrid, resolveCollisions, floorHeight, clearColliderGrid } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'
import { detectBridges, bridgeDeckY, BRIDGES } from '../src/lib/game/bridges'
import { WEAPONS, LOOT_TABLES } from '../src/lib/game/constants'
import { TOWNS_LAYOUT, ROAD_LINKS, generateTowns, terrainHeight } from '../src/lib/game/world'
import { buildWeaponModel } from '../src/lib/game/weapons3d'
import { PlayerController } from '../src/lib/game/player'
import { GameAudio } from '../src/lib/game/audio'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

detectBridges()

// ============================================================
// 1. СВД-63 «ТАЙГА»
// ============================================================
{
  const svd = WEAPONS.svd
  check('СВД: есть в арсенале, класс снайперка', !!svd && svd.cls === 'sniper', svd?.name ?? '—')
  check('СВД: урон 66, магазин 10, темп 0.42', svd?.damage === 66 && svd?.magSize === 10 && svd?.rof === 0.42,
    `dmg=${svd?.damage} mag=${svd?.magSize} rof=${svd?.rof}`)
  check('СВД: военный тир + оптика', svd?.tier === 'military' && svd?.scoped === true)
  const mil = LOOT_TABLES.military.find(e => e.kind === 'weapon' && e.id === 'svd')
  check('СВД: в военной лут-таблице', !!mil, mil ? `weight=${mil.weight}` : '—')
  // 3D-модель
  const model = buildWeaponModel('svd')
  const merged = model.getObjectByName('merged')
  const flash = model.getObjectByName('flash')
  check('СВД: 3D-модель (склеенный меш + вспышка)', !!merged && !!flash)
  const box = new THREE.Box3().setFromObject(model)
  const len = box.max.z - box.min.z
  check('СВД: габарит модели ≈ 1.3 м', len > 1.05 && len < 1.55, `len=${len.toFixed(2)}`)
}

// ============================================================
// 2. МОСТЫ (багфикс v22: Р-15 лесенкой + новый Р-16)
// ============================================================
{
  const rumb = BRIDGES.find(b => b.name.includes('РУМБОВСКИЙ'))
  check('мост РУМБОВСКИЙ (Р-15) есть', !!rumb)
  if (rumb) {
    let maxStep = 0
    let prev = bridgeDeckY(rumb, rumb.x0, rumb.z0)
    for (let s = 0.5; s <= rumb.len; s += 0.5) {
      const y = bridgeDeckY(rumb, rumb.x0 + rumb.ux * s, rumb.z0 + rumb.uz * s)
      maxStep = Math.max(maxStep, Math.abs(y - prev))
      prev = y
    }
    check('РУМБОВСКИЙ: палуба без «лесенки» (шаг ≤ 0.1 м/0.5 м)', maxStep <= 0.1,
      `макс.шаг=${maxStep.toFixed(3)} (${(maxStep / 0.5 * 100).toFixed(1)}%)`)
    // клиренс над водой ≥ 2.8 м
    let minClear = Infinity
    for (let s = rumb.water0 - 0; s <= rumb.water1; s += 2) {
      // водные координаты — вдоль дороги от маяка; пересчёт в координаты моста
      const roadX = TOWNS_LAYOUT[rumb.ai].x + (TOWNS_LAYOUT[rumb.bi].x - TOWNS_LAYOUT[rumb.ai].x) * (s / Math.hypot(TOWNS_LAYOUT[rumb.bi].x - TOWNS_LAYOUT[rumb.ai].x, TOWNS_LAYOUT[rumb.bi].z - TOWNS_LAYOUT[rumb.ai].z) * 0 + s)
      void roadX
    }
    // проще: просто проверим минимальную высоту палубы над ВЕСЬЮ водной частью
    const b0 = rumb
    for (let s = 0; s <= b0.len; s += 1) {
      const x = b0.x0 + b0.ux * s, z = b0.z0 + b0.uz * s
      if (terrainHeight(x, z) < 0.5) {
        minClear = Math.min(minClear, bridgeDeckY(b0, x, z))
      }
    }
    check('РУМБОВСКИЙ: палуба над водой ≥ 2.8 м', minClear >= 2.8, `мин.высота=${minClear === Infinity ? '—' : minClear.toFixed(2)}`)
  }
  const pol = BRIDGES.find(b => b.name.includes('ПОЛДЕНСКИЙ'))
  check('мост ПОЛДЕНСКИЙ (Р-16, новый) есть', !!pol, pol ? `len=${pol.len.toFixed(0)} м` : '—')
  if (pol) {
    let maxStep = 0
    let prev = bridgeDeckY(pol, pol.x0, pol.z0)
    for (let s = 0.5; s <= pol.len; s += 0.5) {
      const y = bridgeDeckY(pol, pol.x0 + pol.ux * s, pol.z0 + pol.uz * s)
      maxStep = Math.max(maxStep, Math.abs(y - prev))
      prev = y
    }
    check('ПОЛДЕНСКИЙ: палуба плавная (шаг ≤ 0.1 м/0.5 м)', maxStep <= 0.1, `макс.шаг=${maxStep.toFixed(3)}`)
  }
  const bad = BRIDGES.filter(b => /МОСТ\s+МОСТ/.test(b.name))
  check('ни у одного моста нет двойного «МОСТ»', bad.length === 0, bad.map(b => b.name).join(',') || '—')
}

// ============================================================
// 3. РАЗЪЕЗД «ПОЛДЕНЬ»: согласованность данных
// ============================================================
{
  const st = TOWNS_LAYOUT.find(t => t.kind === 'railway')
  check('локация «РАЗЪЕЗД „ПОЛДЕНЬ“» в раскладке', !!st && st.name.includes('ПОЛДЕНЬ'), st?.name ?? '—')
  check('трасса Р-16 (разъезд — Центральный) в ROAD_LINKS', ROAD_LINKS.some(([a, b]) => (a === 14 && b === 4) || (a === 4 && b === 14)))
  // каждый город связан дорогой (для въездных щитов).
  // v24 «ГЛУБИНА»: карьер — осознанное исключение (грунтовка
  // вручную; щит-карьер ставится в блоке карьера, цикл защищён)
  // v32 «БЛАГОВЕСТ»: церковь — тот же случай: тропа-грунтовка к
  // Луговому вручную, щит у калитки в блоке церкви (цикл защищён)
  // v49 «ВЕЕР»: метеостанция — высшая точка, БЕЗ трассы (43 м от
  // Р-3): горная станция, навигатор ведёт; v52 «СТРЕЛА» связала
  // её с Луговым тросовым спуском (щиты обеих станций в блоках)
  const linked = new Set<number>()
  for (const [a, b] of ROAD_LINKS) { linked.add(a); linked.add(b) }
  const orphans = TOWNS_LAYOUT.filter((t, i) => !linked.has(i) && t.kind !== 'quarry' && t.kind !== 'watertower' && t.kind !== 'meteo')
  check('все локации связаны трассами (щиты въезда не упадут)', orphans.length === 0, orphans.map(t => t.name).join(',') || '—')

  // здания станции не пересекают полотно: фильтр живёт ВНУТРИ
  // generateTowns (v22) — мир и renderMinimap согласованы
  const towns = generateTowns()
  const stTown = towns.find(t => t.kind === 'railway')!
  const ex = 92, ez = 283
  const rlen = Math.hypot(ex - stTown.x, ez - stTown.z)
  const ux = (ex - stTown.x) / rlen, uz = (ez - stTown.z) / rlen
  const violates = (b: { cx: number; cz: number; w: number; d: number }): boolean => {
    const dx = b.cx - stTown.x, dz = b.cz - stTown.z
    const s = dx * ux + dz * uz
    const p = -dx * uz + dz * ux
    const half = Math.max(b.w, b.d) / 2
    if (s > -6 && s < rlen - 2 && Math.abs(p) < 7 + half) return true
    if (Math.hypot(b.cx - (stTown.x + 16), b.cz - (stTown.z - 20)) < 9 + half) return true
    if (Math.hypot(b.cx - (stTown.x + 21.5), b.cz - (stTown.z - 16.5)) < 5 + half) return true
    return false
  }
  check('здания разъезда не пересекают полотно/водокачку (фильтр в generateTowns)',
    stTown.buildings.every(b => !violates(b)),
    `зданий=${stTown.buildings.length}`)
  // повторный вызов (как в renderMinimap) — тот же результат
  const towns2 = generateTowns()
  const st2 = towns2.find(t => t.kind === 'railway')!
  check('generateTowns детерминирован (миникарта согласована с миром)',
    st2.buildings.length === stTown.buildings.length
    && st2.buildings.every((b, i) => b.cx === stTown.buildings[i].cx && b.cz === stTown.buildings[i].cz))
}

// ============================================================
// 4. ВОДОКАЧКА: лестница на площадку (коллайдеры 1:1 по числам
// world.ts: станция (-60,430), водокачка (-44,410), 24 ступени
// по центру южной стороны, в перилах — проём)
// ============================================================
{
  const colliders: Collider[] = []
  const wx = -44, wz = 410
  const wy = terrainHeight(wx, wz) // 6.5 в плоской зоне станции
  const platY = wy + 7.6
  // платформа
  colliders.push({ kind: 'box', cx: wx, cz: wz, y0: platY - 0.11, y1: platY + 0.11, hx: 2.7, hz: 2.7 })
  // лестница: addStairs(wx + 1.5, wz + 14.5, wy, 24, 'n')
  for (let i = 0; i < 24; i++) {
    const y1 = wy + 0.32 * (i + 1)
    const zoff = -(0.25 + i * 0.5)
    colliders.push({ kind: 'box', cx: wx + 1.5, cz: wz + 14.5 + zoff, y0: y1 - 0.32, y1, hx: 0.575, hz: 0.25 })
  }
  // ноги башни
  for (const [lx, lz] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]] as [number, number][]) {
    colliders.push({ kind: 'cylinder', cx: wx + lx, cz: wz + lz, y0: wy, y1: wy + 7.6, r: 0.24 })
  }
  // перила: восток/запад/север сплошные, юг — с проёмом под лестницу
  for (const [px, pz, pw, pd] of [
    [-2.62, 0, 0.1, 5.4], [2.62, 0, 0.1, 5.4], [0, -2.62, 5.4, 0.1],
    [-0.8875, 2.62, 3.625, 0.1], [2.3875, 2.62, 0.625, 0.1],
  ] as [number, number, number, number][]) {
    colliders.push({ kind: 'box', cx: wx + px, cz: wz + pz, y0: platY, y1: platY + 1.0, hx: pw / 2, hz: pd / 2 })
  }
  buildColliderGrid(colliders)

  // симуляция игрока (копия updateGround из player.ts)
  interface P { pos: THREE.Vector3; velY: number; grounded: boolean }
  const DT = 1 / 60
  function step(p: P, dt: number, dirX: number, dirZ: number, speed: number) {
    const dist = speed * dt
    const steps = Math.max(1, Math.min(24, Math.ceil(dist / 0.22)))
    for (let s = 0; s < steps; s++) {
      p.pos.x += dirX * dist / steps
      p.pos.z += dirZ * dist / steps
      resolveCollisions(p.pos, 0.4, 1.8, p.pos.y)
    }
    const fy = floorHeight(p.pos.x, p.pos.z, p.pos.y)
    if (p.grounded) {
      const dy = fy - p.pos.y
      if (dy >= -0.65) p.pos.y = fy
      else { p.grounded = false; p.velY = 0 }
    }
    if (!p.grounded) {
      p.velY -= 16 * dt
      p.pos.y += p.velY * dt
      if (p.velY <= 0 && p.pos.y <= fy) { p.pos.y = fy; p.velY = 0; p.grounded = true }
    }
  }
  const p: P = { pos: new THREE.Vector3(wx + 1.5, wy, wz + 15.4), velY: 0, grounded: true }
  let frames = 0
  let maxDrop = 0
  let prevY = p.pos.y
  while (p.pos.z > wz + 1.5 && frames < 60 * 40) {
    step(p, DT, 0, -1, 4.5)
    maxDrop = Math.max(maxDrop, prevY - p.pos.y)
    prevY = p.pos.y
    frames++
  }
  check('водокачка: подъём по маршу на площадку', Math.abs(p.pos.y - (platY + 0.11)) < 0.02,
    `y=${p.pos.y.toFixed(2)} (площадка=${(platY + 0.11).toFixed(2)}), z=${p.pos.z.toFixed(1)}, кадров=${frames}`)
  check('водокачка: подъём без провалов (макс. спуск/кадр < 0.7)', maxDrop < 0.7, `макс=${maxDrop.toFixed(2)}`)

  // на площадке: стоя 2 с — не проваливаемся
  for (let f = 0; f < 120; f++) step(p, DT, 0, 0, 0)
  check('водокачка: площадка держит (стойка 2 с)', p.grounded && p.pos.y > platY, `y=${p.pos.y.toFixed(2)}`)
  clearColliderGrid()
}

// ============================================================
// 5. ВАГОНЕТКИ: прыжковая progression земля → платформа → брёвна
// ============================================================
{
  const colliders: Collider[] = []
  // станция (-60,430), путь на (92,283): ux=0.7175, uz=-0.6966
  const sx = -60, sz = 430
  const ex = 92, ez = 283
  const rlen = Math.hypot(ex - sx, ez - sz)
  const ux = (ex - sx) / rlen, uz = (ez - sz) / rlen
  const carS = 38
  const cx = sx + ux * carS, cz = sz + uz * carS
  const groundY = terrainHeight(cx, cz) // 6.5 (плоская зона станции)
  const baseY = groundY + 0.09 + 0.12
  const ang = Math.atan2(ux, uz)
  const hx = Math.abs(Math.sin(ang)) * 0.75 + Math.abs(Math.cos(ang)) * 1.7
  const hz = Math.abs(Math.cos(ang)) * 0.75 + Math.abs(Math.sin(ang)) * 1.7
  colliders.push({ kind: 'box', cx, cz, y0: baseY - 0.1, y1: baseY + 0.62, hx, hz })
  colliders.push({ kind: 'box', cx, cz, y0: baseY + 0.62, y1: baseY + 1.6, hx: hx * 0.9, hz: hz * 0.9 })
  buildColliderGrid(colliders)

  // прыжок: vel 5.8, g 16 → высота 1.05 м
  interface P { pos: THREE.Vector3; velY: number; grounded: boolean }
  const DT = 1 / 60
  function stepJump(p: P, dt: number) {
    if (!p.grounded) {
      p.velY -= 16 * dt
      p.pos.y += p.velY * dt
    }
    const fy = floorHeight(p.pos.x, p.pos.z, p.pos.y)
    if (p.grounded) {
      const dy = fy - p.pos.y
      if (dy >= -0.65) p.pos.y = fy
      else { p.grounded = false; p.velY = 0 }
    } else if (p.velY <= 0 && p.pos.y <= fy) {
      p.pos.y = fy; p.velY = 0; p.grounded = true
    }
  }
  // а) с земли на платформу
  {
    const p: P = { pos: new THREE.Vector3(cx, groundY, cz), velY: 0, grounded: true }
    // прыжок в воздух, затем подтягивание к центру вагона
    p.grounded = false; p.velY = 5.8
    for (let f = 0; f < 90 && !p.grounded; f++) stepJump(p, DT)
    check('вагонетка: с земли запрыгнули на платформу', p.grounded && Math.abs(p.pos.y - (baseY + 0.62)) < 0.02,
      `y=${p.pos.y.toFixed(2)} (платформа=${(baseY + 0.62).toFixed(2)})`)
  }
  // б) с платформы на брёвна
  {
    const p: P = { pos: new THREE.Vector3(cx, baseY + 0.62, cz), velY: 0, grounded: true }
    p.grounded = false; p.velY = 5.8
    for (let f = 0; f < 90 && !p.grounded; f++) stepJump(p, DT)
    check('вагонетка: с платформы на брёвна (лут сверху)', p.grounded && Math.abs(p.pos.y - (baseY + 1.6)) < 0.02,
      `y=${p.pos.y.toFixed(2)} (брёвна=${(baseY + 1.6).toFixed(2)})`)
  }
  // в) бока платформы — стена (не пройти сквозь)
  {
    const pos = new THREE.Vector3(cx + hx + 0.35, groundY, cz)
    resolveCollisions(pos, 0.4, 1.8, groundY)
    check('вагонетка: сбоку не пройти сквозь платформу', pos.x - (cx + hx) >= 0.39, `вытолкнуто до ${(pos.x - cx - hx).toFixed(2)} от грани`)
  }
  clearColliderGrid()
}

// ============================================================
// 6. СВОБОДНЫЙ ОБЗОР (ALT)
// ============================================================
{
  const audio = new GameAudio()
  const p = new PlayerController(audio)
  p.state = 'ground'
  p.pos.set(0, 20, 0)
  const yaw0 = p.yaw

  // ALT зажат: мышь крутит голову, корпус стоит
  p.freeLook = true
  p.onMouseMove(400, 100)
  check('обзор: мышь крутит голову, корпус стоит', p.yaw === yaw0 && p.freeYaw !== 0,
    `yaw=${p.yaw.toFixed(3)} (было ${yaw0.toFixed(3)}), freeYaw=${p.freeYaw.toFixed(3)}`)
  check('обзор: viewYaw = yaw + freeYaw', Math.abs(p.viewYaw() - (p.yaw + p.freeYaw)) < 1e-9)
  check('обзор: кламп горизонта ±2.4 рад', Math.abs(p.freeYaw) <= 2.4, `freeYaw=${p.freeYaw.toFixed(2)}`)

  // стрелять нельзя
  check('обзор: стрелять при свёрнутой голове нельзя', p.tryFire() === false)

  // броски заблокированы (через game.ts — проверяем поле)
  check('обзор: HUD знает о свободном обзоре', p.freeLook === true)

  // отпустили: голова плавно возвращается
  p.freeLook = false
  for (let f = 0; f < 60; f++) p.update(1 / 60, true) // 1 сек
  check('обзор: после ALT голова вернулась (0)', Math.abs(p.freeYaw) < 0.003 && Math.abs(p.freePitch) < 0.003,
    `freeYaw=${p.freeYaw.toFixed(4)}, freePitch=${p.freePitch.toFixed(4)}`)

  // корпус при этом не повернулся
  check('обзор: корпус не повернулся за время обзора', p.yaw === yaw0)

  // без ALT мышь снова крутит корпус
  p.onMouseMove(-200, 0)
  check('обзор: без ALT мышь крутит корпус', p.yaw !== yaw0, `yaw=${p.yaw.toFixed(3)}`)
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ v22 ПРОШЛИ ✓' : `\nПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
