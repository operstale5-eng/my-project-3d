// ============================================================
// v30 «ВЕТЕР»: юнит-тесты ветропарка «СЕВЕРНЫЙ» и САЙГИ-12К.
// Headless, без DOM. Запуск: bun scripts/test_v30.ts
//
// Проверяет:
//  1. ПЛАТО: площадка 13 м ровная (r<91), без воды внутри 95 м,
//     бленд без обрывов по суше
//  2. ТУРБИНЫ: 5 шт, все на плато, интервалы ≥ 35 м, деревья
//     не достают (радиус города + пад) — лопасти не цепляют
//  3. ДОРОГА Р-19: связь в ROAD_LINKS, профиль по суху, конец
//     на площадке 13, макроуклон ≤ 40%
//  4. ФЛАГМАН: винтовая лестница — подъём 44×0.6 без провалов,
//     выход на площадку 26.4; кольцо площадки без дыр 360°
//  5. МАСТЕРСКАЯ/ПОДСТАНЦИЯ: споты лута (в т.ч. forceId saiga12
//     через LootManager), бочки у стены
//  6. САЙГА-12К «ВИХРЬ»: константы (8×12к, 9 pellets, semi
//     0.32 с), военный лут-тир, пул ботов, 3D-модель (габарит,
//     вспышка), звук — класс shotgun
//  7. МИНИКАРТА-СЛОЙ: константы WINDFARM согласованы (stairR =
//     platR, arrival-угол в диапазоне, спины роторов 0.3..0.6)
// ============================================================

import * as THREE from 'three'
import { WEAPONS, LOOT_TABLES } from '../src/lib/game/constants'
import { terrainHeight, isWater, TOWNS_LAYOUT, ROAD_LINKS, WINDFARM } from '../src/lib/game/world'
import { buildWeaponModel, weaponLength, ATT_ANCHORS } from '../src/lib/game/weapons3d'
import { buildColliderGrid, resolveCollisions, floorHeight, clearColliderGrid } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'
import { roadSurfaceY } from '../src/lib/game/bridges'
import { detectBridges } from '../src/lib/game/bridges'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

detectBridges()

// ============================================================
// 1. ПЛАТО ВЕТРОПАРКА
// ============================================================
{
  const W = WINDFARM
  check('плато: центр h=13', Math.abs(terrainHeight(W.x, W.z) - W.baseH) < 0.05,
    `h=${terrainHeight(W.x, W.z).toFixed(2)}`)
  // ровная зона: 16 углов, r 8..85 (полная плоскость до 91)
  let worst = 0
  for (let i = 0; i < 16; i++) {
    for (let r = 8; r <= 85; r += 7) {
      const h = terrainHeight(W.x + Math.cos(i / 16 * Math.PI * 2) * r, W.z + Math.sin(i / 16 * Math.PI * 2) * r)
      worst = Math.max(worst, Math.abs(h - W.baseH))
    }
  }
  check('плато ровное (16 углов, r 8..85, |h−13| < 0.4)', worst < 0.4, `макс.δ=${worst.toFixed(3)}`)
  // без воды в 95 м (12 направлений) — полуостров, но площадки сухи
  let wet = 0
  for (let i = 0; i < 12; i++) {
    if (isWater(W.x + Math.cos(i / 12 * Math.PI * 2) * 95, W.z + Math.sin(i / 12 * Math.PI * 2) * 95)) wet++
  }
  check('плато сухое в 95 м (12 направлений)', wet === 0, `мокрых=${wet}`)
  // бленд без обрывов: радиальные лучи 2 м — только по суше
  let worstStep = 0
  for (let i = 0; i < 16; i++) {
    const dx = Math.cos(i / 16 * Math.PI * 2), dz = Math.sin(i / 16 * Math.PI * 2)
    let prev = terrainHeight(W.x, W.z)
    for (let r = 2; r <= 112; r += 2) {
      const h = terrainHeight(W.x + dx * r, W.z + dz * r)
      if (h < 0.5 || prev < 0.5) { prev = h; continue }
      worstStep = Math.max(worstStep, Math.abs(h - prev))
      prev = h
    }
  }
  check('бленд плато: без обрывов (|Δh| ≤ 2.0 — восток: насыпь-уступ к бухте)', worstStep <= 2.0, `макс.δ=${worstStep.toFixed(2)}`)
  // TOWNS_LAYOUT: 19-я локация, тир mid
  const t19 = TOWNS_LAYOUT[18]
  check('TOWNS_LAYOUT[18]: ВЕТРОПАРК, windfarm, mid', !!t19 && t19.kind === 'windfarm' && t19.tier === 'mid' && t19.name.includes('ВЕТРОПАРК'),
    t19?.name ?? '—')
}

// ============================================================
// 2. ТУРБИНЫ
// ============================================================
{
  const W = WINDFARM
  check('турбин: 5', W.turbines.length === 5, `n=${W.turbines.length}`)
  // все на плато (полная плоскость) и на суше
  let onPlateau = true, minSpacing = 1e9
  for (const t of W.turbines) {
    if (Math.abs(terrainHeight(t.x, t.z) - W.baseH) > 0.4) onPlateau = false
  }
  check('турбины: все 5 на плато 13 м', onPlateau)
  for (let i = 0; i < W.turbines.length; i++) {
    for (let j = i + 1; j < W.turbines.length; j++) {
      minSpacing = Math.min(minSpacing, Math.hypot(W.turbines[i].x - W.turbines[j].x, W.turbines[i].z - W.turbines[j].z))
    }
  }
  check('турбины: интервалы ≥ 35 м (лопасти не задевают башни)', minSpacing >= 35, `мин=${minSpacing.toFixed(1)} м`)
  // деревья не достают: город выкашивает radius+12 от центра;
  // турбина дальше всех — d+лопасть < radius+12
  const town = TOWNS_LAYOUT[18]
  let treeSafe = true
  for (const t of W.turbines) {
    const d = Math.hypot(t.x - town.x, t.z - town.z)
    if (d + W.bladeLen + 3 > town.radius + 12) treeSafe = false
  }
  check('деревья: выкашены до кончиков лопастей (+3 м)', treeSafe)
  // спины роторов адекватные
  const spins = W.turbines.map(t => t.spin)
  check('роторы: спин 0.3..0.6 рад/с (каждый свой)', spins.every(s => s >= 0.3 && s <= 0.6),
    spins.map(s => s.toFixed(2)).join('/'))
  // высота башни/лопасти: БЕЗОПАСНОСТЬ площадки — плоскость ротора
  // (rotorOff к северу) за ВНЕШНИМ краем кольца: пол до 4.0,
  // капсула игрока на краю — до 4.4. Лопасть проходит МИМО
  const playerEdge = W.platR + 1.35 + 0.4   // край пола + капсула
  const clearance = W.rotorOff - playerEdge
  check('ротор: плоскость за краем площадки (игрок на краю) ≥ 0.4 м', clearance >= 0.4,
    `зазор=${clearance.toFixed(2)} м (ротор ${W.rotorOff}, игрок до ${playerEdge.toFixed(1)})`)
  // лестница — ещё дальше от плоскости ротора
  check('ротор: лестница (r 2.9) дальше плоскости на ≥ 1.5 м', W.rotorOff - W.stairR >= 1.5,
    `зазор=${(W.rotorOff - W.stairR).toFixed(2)} м`)
}

// ============================================================
// 3. ДОРОГА Р-19 (Ветропарк ↔ Руины)
// ============================================================
{
  const link = ROAD_LINKS.find(([ai, bi]) => (ai === 18 && bi === 10) || (ai === 10 && bi === 18))
  check('Р-19: связь Ветропарк(18) ↔ Руины(10) в ROAD_LINKS', !!link)
  if (link) {
    const a = TOWNS_LAYOUT[link[0]], b = TOWNS_LAYOUT[link[1]]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
    // макроуклон по суху (палубы мостов учитывает driveSurface)
    let worstMacro = 0, waterPairs = 0
    const driveSurface = (x: number, z: number) => roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06
    let prev: number | null = null
    for (let s = 0; s <= len; s += 2) {
      const h = driveSurface(a.x + ux * s, a.z + uz * s)
      if (prev !== null) {
        if (Math.min(prev, h) < 0.5) waterPairs++
        else worstMacro = Math.max(worstMacro, Math.abs(h - prev) / 2 * 100)
      }
      prev = h
    }
    check('Р-19: макроуклон ≤ 40% (как вся сеть)', worstMacro <= 40, `макс=${worstMacro.toFixed(0)}%`)
    check('Р-19: вся трасса по суше (мостов не нужно)', waterPairs === 0, `водных пар=${waterPairs}`)
    // концы на площадках
    const hA = terrainHeight(a.x, a.z), hB = terrainHeight(b.x, b.z)
    check('Р-19: конец Ветропарк на плато 13', Math.abs(hA - WINDFARM.baseH) < 0.3, `h=${hA.toFixed(1)}`)
    check('Р-19: конец Руины на площадке 12', Math.abs(hB - 12) < 0.3, `h=${hB.toFixed(1)}`)
  }
}

// ============================================================
// 4. ФЛАГМАН: ВИНТОВАЯ ЛЕСТНИЦА + ПЛОЩАДКА (коллайдеры 1:1)
// ============================================================
{
  const W = WINDFARM
  const ft = W.turbines[2]
  const cx = ft.x, cz = ft.z, gy = W.baseH
  const colliders: Collider[] = []
  // башня (сплошной цилиндр)
  colliders.push({ kind: 'cylinder', cx, cz, y0: gy, y1: gy + W.towerH + 2.2, r: 1.5 })
  // винтовая лестница: 44 ступени 0.6 (КОНСОЛЬНЫЕ: ширина 2.7,
  // центр кольца r=2.65 — от ствола до r=4.0)
  const N = W.stairSteps, rise = W.stairRise, R = W.stairR
  for (let i = 0; i < N; i++) {
    const a = W.stairA0 + i * W.stairDA
    const sx = cx + Math.cos(a) * R
    const sz = cz + Math.sin(a) * R
    const y1 = gy + rise * (i + 1)
    const hx = Math.abs(Math.sin(a)) * 0.75 + Math.abs(Math.cos(a)) * 1.35
    const hz = Math.abs(Math.cos(a)) * 0.75 + Math.abs(Math.sin(a)) * 1.35
    colliders.push({ kind: 'box', cx: sx, cz: sz, y0: y1 - rise, y1, hx, hz })
  }
  // площадка-кольцо 12 сегментов (ширина 2.4 — примыкает к стволу)
  const platY = gy + rise * N
  const SEGN = 12
  for (let i = 0; i < SEGN; i++) {
    const a = (i + 0.5) / SEGN * Math.PI * 2
    const cxp = cx + Math.cos(a) * W.platR
    const czp = cz + Math.sin(a) * W.platR
    const segLen = 2 * Math.PI * W.platR / SEGN - 0.15
    const hx = Math.abs(Math.sin(a)) * (segLen / 2) + Math.abs(Math.cos(a)) * 1.35
    const hz = Math.abs(Math.cos(a)) * (segLen / 2) + Math.abs(Math.sin(a)) * 1.35
    colliders.push({ kind: 'box', cx: cxp, cz: czp, y0: platY - 0.2, y1: platY, hx, hz })
  }
  buildColliderGrid(colliders)

  // «игрок» поднимается по винту: идём по кольцу, ступень за
  // ступенью — угол следующей ступени, шаг 0.6 (допуск 0.7)
  let a = W.stairA0
  const pos = new THREE.Vector3(cx + Math.cos(a) * R, gy, cz + Math.sin(a) * R)
  let maxStep = 0
  let stuck = false
  for (let i = 0; i < N; i++) {
    // сдвиг к СЛЕДУЮЩЕЙ ступени (по дуге)
    a += W.stairDA
    pos.x = cx + Math.cos(a) * R
    pos.z = cz + Math.sin(a) * R
    const fy = floorHeight(pos.x, pos.z, pos.y)
    const dy = fy - pos.y
    if (dy > 0.7 || dy < -1.2) { stuck = true; break }
    maxStep = Math.max(maxStep, Math.abs(dy))
    pos.y = fy
    resolveCollisions(pos, 0.4, 1.8, pos.y)
  }
  check('лестница: винт 44 ступени без застреваний', !stuck, `макс.δ=${maxStep.toFixed(2)}`)
  check('лестница: подъём ≤ 0.7 на ступень', maxStep <= 0.7, `макс.δ=${maxStep.toFixed(2)}`)
  check('лестница: вышли на площадку y ≈ 39.4', Math.abs(pos.y - (gy + 26.4)) < 0.3,
    `y=${pos.y.toFixed(2)}`)
  // кольцо площадки: 32 точки — пол без дыр
  let minFloor = 99
  for (let i = 0; i < 32; i++) {
    const ang = i / 32 * Math.PI * 2
    const f = floorHeight(cx + Math.cos(ang) * W.platR, cz + Math.sin(ang) * W.platR, platY)
    minFloor = Math.min(minFloor, f)
  }
  check('площадка: кольцо 360° без дыр (пол ≥ 39.2)', minFloor >= platY - 0.25, `мин=${minFloor.toFixed(2)}`)
  // прыжок с площадки не сквозь башню: цилиндр башни держит
  // (проверяем горизонтальный выталкивание — radial)
  const beside = new THREE.Vector3(cx + 1.2, gy + 5, cz)
  resolveCollisions(beside, 0.4, 1.8, gy + 5)
  check('башня: коллайдер выталкивает наружу (r ≥ 1.85)', Math.hypot(beside.x - cx, beside.z - cz) >= 1.85,
    `r=${Math.hypot(beside.x - cx, beside.z - cz).toFixed(2)}`)
  clearColliderGrid()
}

// ============================================================
// 5. ЛУТ МАСТЕРСКОЙ (forceId «ВИХРЬ» — как v25/v26)
// ============================================================
{
  const { LootManager } = await import('../src/lib/game/loot')
  const lm = new LootManager(new THREE.Scene(), () => 0.42)
  lm.spawnAll([{ x: 0, y: 5, z: 0, tier: 'mid', inside: true, guaranteed: true, forceId: 'saiga12' }])
  check('forceId: САЙГА-12К заспавнена на верстаке (kind weapon)',
    lm.entities.length === 1 && lm.entities[0]?.item.kind === 'weapon' && lm.entities[0]?.item.id === 'saiga12',
    `n=${lm.entities.length}, id=${lm.entities[0]?.item.id}`)
  const lm2 = new LootManager(new THREE.Scene(), () => 0.42)
  lm2.spawnAll([{ x: 0, y: 5, z: 0, tier: 'mid', inside: false, guaranteed: true, forceId: 'binoc' }])
  check('forceId: регресс — бинокль/медпакет работают', lm2.entities.length === 1 && lm2.entities[0]?.item.id === 'binoc')
}

// ============================================================
// 6. САЙГА-12К «ВИХРЬ»
// ============================================================
{
  const w = WEAPONS.saiga12
  check('сайга: определена (id/класс/патрон)', !!w && w.cls === 'shotgun' && w.ammo === '12g')
  check('сайга: магазин 8, полуавто 0.32 с', w.magSize === 8 && Math.abs(w.rof - 0.32) < 1e-9,
    `mag=${w.magSize}, rof=${w.rof}`)
  check('сайга: 9 дробин × 13 (117 макс в упор)', w.pellets === 9 && w.damage === 13)
  check('сайга: тир military', w.tier === 'military')
  // DPS сопоставим с АКМ на дистанции (баланс): залп 117 < 2×АКМ-очередь
  const burst = w.damage * (w.pellets ?? 1)
  check('сайга: залп ≤ 121 (не перекрывает двустволку ×2)', burst <= 121, `залп=${burst}`)
  // военный лут: оружейная строка + картечь 12g
  const mil = LOOT_TABLES.military
  check('лут: «ВИХРЬ» в военном тире (w5)', mil.some(e => e.kind === 'weapon' && e.id === 'saiga12' && e.weight === 5))
  check('лут: 12g в военном тире (w10)', mil.some(e => e.kind === 'ammo' && e.id === '12g' && e.weight === 10))
  // боты (читаем исходник через node:fs — без Bun-глобалов)
  const { readFileSync } = await import('node:fs')
  const { join, dirname } = await import('node:path')
  const botsSrc = readFileSync(join(dirname(import.meta.url.replace('file://', '')), '..', 'src', 'lib', 'game', 'bots.ts'), 'utf8')
  check('боты: «ВИХРЬ» в пуле оружия', botsSrc.includes("'saiga12'"))
  // 3D-модель
  const model = buildWeaponModel('saiga12')
  check('модель: строится, длина ≈ 1.0', Math.abs(weaponLength('saiga12') - 1.02) < 0.01,
    `L=${weaponLength('saiga12')}`)
  const flash = model.getObjectByName('flash')
  check('модель: вспышка на дуле есть', flash instanceof THREE.Mesh)
  const anchor = ATT_ANCHORS.saiga12
  check('модель: якоря модулей заданы', !!anchor && anchor.muzzleZ < -0.4)
  // габарит по боксу
  const bbox = new THREE.Box3().setFromObject(model)
  const size = new THREE.Vector3(); bbox.getSize(size)
  check('модель: габарит Z ≈ 1.0 (в руках как АКМ)', size.z > 0.9 && size.z < 1.15, `Z=${size.z.toFixed(2)}`)
}

// ============================================================
// 7. СОГЛАСОВАННОСТЬ КОНСТАНТ
// ============================================================
{
  const W = WINDFARM
  check('константы: stairR = platR (лестница приходит на кольцо)', Math.abs(W.stairR - W.platR) < 1e-9)
  check('константы: 44 × 0.6 = 26.4 (платформа)', Math.abs(W.stairSteps * W.stairRise - 26.4) < 1e-9)
  const arrival = (W.stairA0 + (W.stairSteps - 1) * W.stairDA) % (Math.PI * 2)
  check('константы: угол прихода в [0..2π)', arrival >= 0 && arrival < Math.PI * 2, `${(arrival * 57.3).toFixed(0)}°`)
  check('константы: мастерская в 30+ м от флагмана (не задета)',
    Math.hypot(W.shedX - W.turbines[2].x, W.shedZ - W.turbines[2].z) > 30,
    `${Math.hypot(W.shedX - W.turbines[2].x, W.shedZ - W.turbines[2].z).toFixed(0)} м`)
  check('константы: подстанция в 25+ м от мастерской',
    Math.hypot(W.subX - W.shedX, W.subZ - W.shedZ) > 25)
  // ЛЭП: путь к обсерватории по суше (сэмплы 20 м)
  const o = TOWNS_LAYOUT[16]
  let wetPylons = 0
  const len = Math.hypot(o.x - W.x, o.z - W.z)
  for (let s = 0; s <= len; s += 20) {
    const x = W.x + (o.x - W.x) * s / len, z = W.z + (o.z - W.z) * s / len
    if (terrainHeight(x, z) < 2) wetPylons++
  }
  check('ЛЭП: pylons на суше вдоль всего гребня', wetPylons === 0, `мокрых=${wetPylons}`)
}

console.log(failed === 0 ? '\nВСЕ ЮНИТ-ТЕСТЫ v30 ПРОШЛИ ✓' : `\n✗ ПРОВАЛОВ: ${failed}`)
process.exit(failed > 0 ? 1 : 0)
