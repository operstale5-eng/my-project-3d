// ============================================================
// v25 «ЗЕНИТ»: юнит-тесты обсерватории, АКС-74У, бинокля, бот-дропов.
// Headless, без DOM. Запуск: bun scripts/test_v25.ts
//
// Проверяет:
//  1. Террейн обсерватории: плато 16.5, холм, сухо в 70 м
//  2. Локация: TOWNS_LAYOUT[16] + ROAD_LINKS Р-17 + generateTowns,
//     здания вне купола/галереи/коридора лестницы
//  3. АКС-74У «КСЮХА»: константы, лут-таблицы (w4/w8/—, 545),
//     3D-модель (компакт), якоря модулей
//  4. Бинокль «ЗЕНИТ-10»: константы, лут (только mid w4), модель
//  5. Бинокль НЕ стреляет и НЕ перезаряжается (PlayerController)
//  6. Лут forceId: гарантированный бинокль без рандома
//  7. Боты: 29 дропов на суше, никто не с биноклем (2 seed)
//  8. Лестница обсерватории: подъём на галерею, кольцо без дыр
//     (коллайдеры 1:1 с блоком v25 в world.ts)
// ============================================================

import * as THREE from 'three'
import { WEAPONS, LOOT_TABLES, AMMO_NAMES, AMMO_PACKS, AMMO_COLORS } from '../src/lib/game/constants'
import { terrainHeight, isWater, TOWNS_LAYOUT, generateTowns, OBSERVATORY, ROAD_LINKS } from '../src/lib/game/world'
import { buildWeaponModel, weaponLength, ATT_ANCHORS } from '../src/lib/game/weapons3d'
import { buildColliderGrid, resolveCollisions, floorHeight, clearColliderGrid } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. ТЕРРЕЙН ОБСЕРВАТОРИИ
// ============================================================
{
  const O = OBSERVATORY
  const at = (r: number, phi: number) => terrainHeight(O.x + Math.cos(phi) * r, O.z + Math.sin(phi) * r)
  check('обсерватория: центр плато h=16.5', Math.abs(terrainHeight(O.x, O.z) - 16.5) < 0.3,
    `h=${terrainHeight(O.x, O.z).toFixed(2)}`)
  // плато ровное: 16 углов, r=8..44 шаг 6
  let worst = 0
  for (let i = 0; i < 16; i++) {
    for (let r = 8; r <= 44; r += 6) {
      worst = Math.max(worst, Math.abs(at(r, i / 16 * Math.PI * 2) - 16.5))
    }
  }
  check('плато ровное (16 углов, r 8..44, |h-16.5| < 0.35)', worst < 0.35, `макс.δ=${worst.toFixed(3)}`)
  // холм выделяется: на 150 м во все 4 стороны рельеф НИЖЕ плато
  // v25: юг (+z, к Луговому/центру острова) = 14.22 — выравнивание
  // ЛУГОВОГО (flat 120) достаёт сюда с 114 м + естественный подъём
  // к центру острова; порог 15: плато всё равно выше ВСЕХ четырёх
  // точек минимум на 2.2 м (запад 4.5 / север 3.8 / восток 9.4)
  const hs = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map(d => at(150, d))
  check('холм выделяется (150 м, 4 направления < 15)', hs.every(h => h < 15),
    hs.map(h => h.toFixed(1)).join('/'))
  // нет воды в 70 м: 12 направлений
  let wet = 0
  for (let i = 0; i < 12; i++) {
    if (isWater(O.x + Math.cos(i / 12 * Math.PI * 2) * 70, O.z + Math.sin(i / 12 * Math.PI * 2) * 70)) wet++
  }
  check('сухо в радиусе 70 м (12 направлений)', wet === 0, `мокрых: ${wet}`)
}

// ============================================================
// 2. ЛОКАЦИЯ
// ============================================================
{
  const L = TOWNS_LAYOUT[16]
  check('TOWNS_LAYOUT[16]: ОБСЕРВАТОРИЯ (-150,-420)', !!L && L.x === -150 && L.z === -420 && L.kind === 'observatory')
  check('TOWNS_LAYOUT[16]: radius 46, flat 85, baseH 16.5, tier mid',
    !!L && L.radius === 46 && L.flat === 85 && L.baseH === 16.5 && L.tier === 'mid')
  check('ROAD_LINKS: Р-17 обсерватория → Руины «Старый Форт» [16,10]',
    ROAD_LINKS.some(([a, b]) => a === 16 && b === 10))
  const towns = generateTowns()
  const o = towns.find(t => t.kind === 'observatory')
  check('generateTowns: обсерватория «ЗЕНИТ», ровно 3 здания',
    !!o && o.name.includes('ЗЕНИТ') && o.buildings.length === 3,
    o ? `${o.name}, n=${o.buildings.length}` : 'нет города')
  let bad = 0
  for (const b of o?.buildings ?? []) {
    // пол здания — ровное плато
    if (Math.abs(terrainHeight(b.cx, b.cz) - 16.5) > 0.35) bad++
    // не задевает купол + галерею (8.4 = galleryR 7.7 + перила 0.72)
    const dist = Math.hypot(b.cx - OBSERVATORY.x, b.cz - OBSERVATORY.z)
    if (dist <= 8.4 + Math.max(b.w, b.d) / 2 + 1) bad++
    // не в коридоре северной лестницы (16 ступеней, z −20.4..−7.6)
    if (Math.abs(b.cx - OBSERVATORY.x) < 2.2 && b.cz - OBSERVATORY.z > -21 && b.cz - OBSERVATORY.z < -6) bad++
  }
  check('здания: пол ровный, вне купола/галереи/лестницы', bad === 0, `ошибок=${bad}`)
}

// ============================================================
// 3. АКС-74У «КСЮХА»
// ============================================================
{
  const w = WEAPONS.aks74u
  check('КСЮХА: cls ar, патроны 545, тир mid', !!w && w.cls === 'ar' && w.ammo === '545' && w.tier === 'mid', w?.name ?? '—')
  check('КСЮХА: урон 39, магазин 30, темп 0.1, перезарядка 2.4',
    !!w && w.damage === 39 && w.magSize === 30 && w.rof === 0.1 && w.reloadTime === 2.4)
  const com = LOOT_TABLES.common.find(e => e.kind === 'weapon' && e.id === 'aks74u')
  const mid = LOOT_TABLES.mid.find(e => e.kind === 'weapon' && e.id === 'aks74u')
  const mil = LOOT_TABLES.military.find(e => e.kind === 'weapon' && e.id === 'aks74u')
  check('КСЮХА: лут common w4 / mid w8 / military НЕТ', com?.weight === 4 && mid?.weight === 8 && !mil,
    `w=${com?.weight ?? '—'}/${mid?.weight ?? '—'}`)
  const com545 = LOOT_TABLES.common.find(e => e.kind === 'ammo' && e.id === '545')
  const mid545 = LOOT_TABLES.mid.find(e => e.kind === 'ammo' && e.id === '545')
  const mil545 = LOOT_TABLES.military.find(e => e.kind === 'ammo' && e.id === '545')
  check('патроны 545: common w6 (v49: «холостой» АКС-74У подкормлен) / mid w14 / military w12',
    com545?.weight === 6 && mid545?.weight === 14 && mil545?.weight === 12,
    `common w=${com545?.weight ?? '—'}`)
  check('545: AMMO_NAMES + AMMO_PACKS [10,30] + AMMO_COLORS',
    !!AMMO_NAMES['545'] && AMMO_PACKS['545']?.[0] === 10 && AMMO_PACKS['545']?.[1] === 30 && !!AMMO_COLORS['545'])
  // 3D-модель
  const model = buildWeaponModel('aks74u')
  check('КСЮХА: 3D-модель (склеенный меш + вспышка)',
    !!model.getObjectByName('merged') && !!model.getObjectByName('flash'))
  const bbox = new THREE.Box3().setFromObject(model)
  const len = bbox.max.z - bbox.min.z
  check('КСЮХА: компакт — габарит Z 0.55..0.8', len > 0.55 && len < 0.8, `len=${len.toFixed(2)}`)
  check('КСЮХА: weaponLength 0.68', weaponLength('aks74u') === 0.68)
  check('КСЮХА: якорь дула muzzleZ = -0.29', ATT_ANCHORS.aks74u?.muzzleZ === -0.29)
}

// ============================================================
// 4. БИНОКЛЬ «ЗЕНИТ-10»
// ============================================================
{
  const w = WEAPONS.binoc
  check('БИНОКЛЬ: cls binocular, без патронов, урон 0, магазин 0',
    !!w && w.cls === 'binocular' && w.ammo === null && w.damage === 0 && w.magSize === 0, w?.name ?? '—')
  check('БИНОКЛЬ: ADS 9х, scoped, тир mid',
    !!w && w.adsZoom === 9 && w.scoped === true && w.tier === 'mid')
  const mid = LOOT_TABLES.mid.find(e => e.kind === 'weapon' && e.id === 'binoc')
  const others = (['common', 'military'] as const).filter(t =>
    LOOT_TABLES[t].some(e => e.kind === 'weapon' && e.id === 'binoc'))
  check('БИНОКЛЬ: лут только в mid (w4)', mid?.weight === 4 && others.length === 0,
    mid ? `weight=${mid.weight}` : '—')
  const model = buildWeaponModel('binoc')
  check('БИНОКЛЬ: 3D-модель (склеенный меш, БЕЗ вспышки — не стреляет)',
    !!model.getObjectByName('merged') && !model.getObjectByName('flash'))
  check('БИНОКЛЬ: weaponLength 0.17', weaponLength('binoc') === 0.17)
}

// ============================================================
// 5. БИНОКЛЬ НЕ СТРЕЛЯЕТ (PlayerController headless)
// ============================================================
{
  const { PlayerController } = await import('../src/lib/game/player')
  const { GameAudio } = await import('../src/lib/game/audio')
  const audio = new GameAudio()
  const p = new PlayerController(audio)
  p.setState('ground') // старт «в самолёте» — сразу на земле
  p.inv.slots[0] = { weaponId: 'binoc', mag: 0, att: [] }
  p.inv.activeSlot = 0
  check('бинокль в активном слоте', p.activeWeapon().id === 'binoc')
  check('бинокль: tryFire → false (не стреляет)', p.tryFire() === false)
  check('бинокль: без «клаца» — fireCooldown 0', p.fireCooldown === 0)
  check('бинокль: tryReload → false (нет магазина)', p.tryReload() === false)
  // sanity: боевой автомат из того же слота стреляет
  p.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
  p.fireCooldown = 0
  check('санити: АКМ из того же слота стреляет', p.tryFire() === true)
}

// ============================================================
// 6. ЛУТ forceId (гарантированный «фирменный» предмет)
// ============================================================
{
  const { LootManager } = await import('../src/lib/game/loot')
  const scene = new THREE.Scene()
  const lm = new LootManager(scene, () => 0.42)
  lm.spawnAll([{ x: 0, y: 5, z: 0, tier: 'mid', inside: false, guaranteed: true, forceId: 'binoc' }])
  check('forceId: ровно 1 сущность', lm.entities.length === 1, `n=${lm.entities.length}`)
  const it = lm.entities[0]?.item
  check('forceId: это БИНОКЛЬ (kind weapon)', it?.id === 'binoc' && it?.kind === 'weapon')
  // обычный (не фирменный) спот — лут есть, roll по таблице
  const lm2 = new LootManager(new THREE.Scene(), () => 0.9)
  lm2.spawnAll([{ x: 0, y: 5, z: 0, tier: 'mid', inside: false }])
  check('обычный спот: лут заспавнен (≥1)', lm2.entities.length >= 1, `n=${lm2.entities.length}`)
}

// ============================================================
// 7. БОТЫ НЕ ТОНУТ И НЕ С БИНОКЛЕМ (два разных seed)
// ============================================================
{
  const { BotManager } = await import('../src/lib/game/bots')
  const { ZoneManager } = await import('../src/lib/game/zone')
  const { GameAudio } = await import('../src/lib/game/audio')
  const scene = new THREE.Scene()
  const towns = TOWNS_LAYOUT.map(t => ({ x: t.x, z: t.z, radius: t.radius }))
  const mkRand = (s0: number) => {
    let s = s0
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
  }
  for (const [label, seed] of [['LCG-1', 20261102], ['LCG-2', 987654321]] as [string, number][]) {
    const rand = mkRand(seed)
    const audio = new GameAudio()
    const zone = new ZoneManager(scene, rand)
    const mgr = new BotManager(scene, zone, [], audio, 'normal', rand, 29)
    mgr.assignDrops(towns, rand)
    let wet = 0
    let binocs = 0
    for (const b of mgr.bots) {
      if (terrainHeight(b.landingSpot.x, b.landingSpot.z) < 1.5) wet++
      if (b.weaponId === 'binoc') binocs++
    }
    check(`боты (${label}): все 29 дропов на суше`, wet === 0, `мокрых: ${wet}/29`)
    check(`боты (${label}): никто не держит бинокль`, binocs === 0, `с биноклем: ${binocs}`)
    mgr.dispose()
    zone.dispose(scene)
  }
}

// ============================================================
// 8. ЛЕСТНИЦА ОБСЕРВАТОРИИ (числа 1:1 с блоком v25 в world.ts):
//    16 ступеней с севера + галерея-кольцо 12 сегментов + купол
// ============================================================
{
  const O = OBSERVATORY
  const ox = O.x, oz = O.z, gy = O.baseH
  const colliders: Collider[] = []
  // купол: сплошной цилиндр до верха (r 7, y 16.5..28.7)
  colliders.push({ kind: 'cylinder', cx: ox, cz: oz, y0: gy, y1: gy + O.domeH + O.domeR, r: O.domeR })
  // галерея-кольцо: 12 сегментов (тангенциальная ориентация — v25)
  const SEGN = 12
  for (let i = 0; i < SEGN; i++) {
    const a = (i + 0.5) / SEGN * Math.PI * 2
    const cx = ox + Math.cos(a) * O.galleryR
    const cz = oz + Math.sin(a) * O.galleryR
    const segLen = 2 * Math.PI * O.galleryR / SEGN - 0.15
    const hx = Math.abs(Math.sin(a)) * (segLen / 2) + Math.abs(Math.cos(a)) * 0.8
    const hz = Math.abs(Math.cos(a)) * (segLen / 2) + Math.abs(Math.sin(a)) * 0.8
    colliders.push({ kind: 'box', cx, cz, y0: gy + O.domeH - 0.18, y1: gy + O.domeH, hx, hz })
  }
  // лестница: 16 сплошных ступеней с севера (подъём 0.325/ступень)
  const STEPS = 16
  const rise = O.domeH / STEPS
  for (let i = 0; i < STEPS; i++) {
    const cz = oz - 20.4 + (i + 0.5) * 0.8
    colliders.push({ kind: 'box', cx: ox, cz, y0: gy, y1: gy + (i + 1) * rise, hx: 0.75, hz: 0.4 })
  }
  buildColliderGrid(colliders)

  // «игрок» поднимается по лестнице: от подножия (oz-21) к галерее
  const pos = new THREE.Vector3(ox, gy, oz - 21)
  let maxStep = 0
  let fell = false
  for (let step = 0; step < 40 && pos.z < oz - 8.0; step++) {
    pos.z += 0.5
    const fy = floorHeight(pos.x, pos.z, pos.y)
    const dy = fy - pos.y
    if (dy > 0.66 || dy < -0.66) { fell = true; break }
    maxStep = Math.max(maxStep, Math.abs(dy))
    pos.y = fy
    resolveCollisions(pos, 0.4, 1.8, pos.y)
  }
  check('лестница: подъём без провалов/ступеней > 0.66', !fell && maxStep <= 0.66,
    `макс.δ=${maxStep.toFixed(2)}`)
  check('лестница: вышли на галерею (y ≈ 21.7, z ≈ oz-8.2)',
    Math.abs(pos.y - 21.7) < 0.25 && Math.abs(pos.z - (oz - 8.2)) < 0.7,
    `z=${pos.z.toFixed(1)}, y=${pos.y.toFixed(2)}`)
  // кольцо галереи: 32 точки по кругу — пол без дыр (не провалиться)
  let minFloor = 99
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * Math.PI * 2
    const f = floorHeight(ox + Math.cos(a) * O.galleryR, oz + Math.sin(a) * O.galleryR, gy + O.domeH)
    minFloor = Math.min(minFloor, f)
  }
  check('галерея: кольцо 360° без дыр (мин. пол ≥ 21.4)', minFloor >= 21.4, `мин=${minFloor.toFixed(2)}`)
  clearColliderGrid()
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ v25 ПРОШЛИ ✓' : `\n✗ ПРОВАЛОВ: ${failed}`)
process.exit(failed > 0 ? 1 : 0)
