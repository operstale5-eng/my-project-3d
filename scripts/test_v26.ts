// ============================================================
// v26 «СОСНА»: юнит-тесты санатория и мачете «ЛЕСНИК».
// Headless, без DOM. Запуск: bun scripts/test_v26.ts
//
// Проверяет:
//  1. МАЧЕТЕ: константы, лут-таблицы, 3D-модель, якоря,
//     поведение в слоте 4 (melee: не стреляет как оружие,
//     tryFire → замах; tryReload → false)
//  2. Террейн санатория: площадка 9, променад-терраса 3.2,
//     пляж к бухте, без обрывов вне парадной лестницы
//  3. Локация: TOWNS_LAYOUT[17] + ROAD_LINKS Р-18 + generateTowns
//     (4 здания на ровном полу, вне корпуса/пирса/беседки)
//  4. Коллайдеры (1:1 с блоком v26 в world.ts):
//     парадная лестница вниз, служебная двухмаршевая на крышу,
//     пирс над водой, парапет крыши с проёмом
// ============================================================

import * as THREE from 'three'
import { WEAPONS, LOOT_TABLES } from '../src/lib/game/constants'
import { terrainHeight, isWater, TOWNS_LAYOUT, generateTowns, ROAD_LINKS, SANATORIUM } from '../src/lib/game/world'
import { buildWeaponModel, weaponLength, hasFlash, ATT_ANCHORS } from '../src/lib/game/weapons3d'
import { PlayerController } from '../src/lib/game/player'
import { buildColliderGrid, resolveCollisions, floorHeight, clearColliderGrid } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'

// PlayerController нужен конструктору — без аудио-контекста headless
void PlayerController

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. МАЧЕТЕ «ЛЕСНИК»
// ============================================================
{
  const w = WEAPONS.machete
  check('ЛЕСНИК: cls melee, без патронов, тир common', !!w && w.cls === 'melee' && w.ammo === null && w.tier === 'common', w?.name ?? '—')
  check('ЛЕСНИК: урон 42, темп 0.62, дистанция 3.0',
    !!w && w.damage === 42 && w.rof === 0.62 && w.range === 3.0)
  check('ЛЕСНИК: сильнее и длиннее кулаков (42>18, 3.0>2.2)',
    !!w && WEAPONS.fists.damage === 18 && w.damage > WEAPONS.fists.damage && w.range > WEAPONS.fists.range)
  const com = LOOT_TABLES.common.find(e => e.kind === 'weapon' && e.id === 'machete')
  const mid = LOOT_TABLES.mid.find(e => e.kind === 'weapon' && e.id === 'machete')
  const mil = LOOT_TABLES.military.find(e => e.kind === 'weapon' && e.id === 'machete')
  check('ЛЕСНИК: лут common w6 / mid w3 / military НЕТ', !!com && com.weight === 6 && !!mid && mid.weight === 3 && !mil,
    `w=${com?.weight}/${mid?.weight}/${mil ? 'есть' : '—'}`)
  const model = buildWeaponModel('machete')
  let meshN = 0, maxZ = -99, minZ = 99
  model.updateMatrixWorld(true)
  model.traverse(o => { if ((o as THREE.Mesh).isMesh && o.name !== 'flash') { meshN++; const b = new THREE.Box3().setFromObject(o); if (b.min.z < minZ) minZ = b.min.z; if (b.max.z > maxZ) maxZ = b.max.z } })
  check('ЛЕСНИК: 3D-модель (склеенный меш)', meshN >= 1, `мешей=${meshN}`)
  check('ЛЕСНИК: габарит по Z −0.42..+0.24 (компакт, клинок вперёд)',
    minZ > -0.5 && minZ < -0.35 && maxZ > 0.15 && maxZ < 0.3, `z=${minZ.toFixed(2)}..${maxZ.toFixed(2)}`)
  check('ЛЕСНИК: weaponLength 0.62', weaponLength('machete') === 0.62)
  check('ЛЕСНИК: БЕЗ вспышки (не стреляет)', hasFlash('machete') === false)
  check('ЛЕСНИК: якорь модулей есть (несовместимы, для единообразия)', !!ATT_ANCHORS.machete)
}

// ---- поведение в руках (PlayerController) ----
{
  const { GameAudio } = await import('../src/lib/game/audio')
  const audio = new GameAudio()
  const pc = new PlayerController(audio)
  pc.setState('ground')
  // мачете в слот 4 (как кулаки)
  pc.inv.slots[3] = { weaponId: 'machete', mag: 0, att: [] }
  pc.inv.activeSlot = 3
  let meleeCalls = 0
  pc.onMelee = () => { meleeCalls++ }
  pc.fireCooldown = 0
  const fired = pc.tryFire()
  check('ЛЕСНИК: tryFire → замах (melee-путь, onMelee)', fired === true && meleeCalls === 1)
  check('ЛЕСНИК: темп замаха 0.62 (fireCooldown)', Math.abs(pc.fireCooldown - 0.62) < 1e-9, `cd=${pc.fireCooldown}`)
  check('ЛЕСНИК: tryReload → false (нет магазина)', pc.tryReload() === false)
  // подбор: мачете кладётся в слот 4, кулаки вытесняются
  const { LootManager } = await import('../src/lib/game/loot')
  const scene = new THREE.Scene()
  const lm = new LootManager(scene, () => 0.42)
  lm.spawn({ kind: 'weapon', id: 'machete', amount: 0 }, 0, 5, 0)
  const pc2 = new PlayerController(audio)
  pc2.setState('ground')
  pc2.inv.slots[3].weaponId = 'fists'
  const res = pc2.pickup(lm.entities[0]!, lm)
  check('ЛЕСНИК: подбор → слот 4 (melee), имя в тосте',
    pc2.inv.slots[3].weaponId === 'machete' && res === 'МАЧЕТЕ «ЛЕСНИК»')
  // санити: кулаки в том же слоте всё ещё бьют
  const pc3 = new PlayerController(audio)
  pc3.setState('ground')
  pc3.inv.activeSlot = 3
  pc3.fireCooldown = 0
  let fistCalls = 0
  pc3.onMelee = () => { fistCalls++ }
  check('САНТИТИ: кулаки в слоте 4 всё ещё бьют', pc3.tryFire() === true && fistCalls === 1)
}

// ============================================================
// 2. ТЕРРЕЙН САНАТОРИЯ (площадка 5.5, полка 3.2 у пирса)
// ============================================================
{
  const S = SANATORIUM
  // площадка корпуса: 5 точек по контуру + центр — ровно 5.5
  let worst = 0
  for (const [px, pz] of [[S.corpsX, S.corpsZ], [125.5, 188.5], [150.5, 188.5], [125.5, 201.5], [150.5, 201.5]] as [number, number][]) {
    worst = Math.max(worst, Math.abs(terrainHeight(px, pz) - 5.5))
  }
  check('корпус: площадка ровная (5 точек, |h-5.5| < 0.05)', worst < 0.05, `макс.δ=${worst.toFixed(3)}`)
  // променад-полка: ровно 3.2 по центру (x 196..208, z=195)
  worst = 0
  for (let x = 196; x <= 208; x += 2) worst = Math.max(worst, Math.abs(terrainHeight(x, 195) - 3.2))
  check('променад: полка ровная 3.2 (x 196..208, z=195)', worst < 0.05, `макс.δ=${worst.toFixed(3)}`)
  // пляж: монотонный спуск к воде, вода не раньше x=215
  let monotone = true, firstWater = 999
  for (let x = 210; x <= 226; x += 1) {
    const h = terrainHeight(x, 195)
    if (isWater(x, 195)) { firstWater = Math.min(firstWater, x); break }
    if (h > terrainHeight(x - 1, 195) + 0.35) { monotone = false; break }
  }
  check('пляж: спуск монотонный, вода с x ≥ 215', monotone && firstWater >= 215, `вода с x=${firstWater === 999 ? '—' : firstWater}`)
  // сухо на всех постройках
  const dryPts: [number, number][] = [
    [S.corpsX, S.corpsZ], [S.stairX0, S.stairZ0], [S.gazeboX, S.gazeboZ],
    [S.pierX, S.pierZ], [S.shelfX, S.shelfZ], [160, 158], [110, 205], [120, 168], [166, 209],
  ]
  check('постройки: сухо (корпус/лестница/беседка/пирс/дачи/полка)',
    dryPts.every(([px, pz]) => !isWater(px, pz)))
  // пирс уходит в воду: конец над глубиной
  check('пирс: конец над водой (глубина ≥ 3 м)', terrainHeight(S.pierX + S.pierLen - 2, S.pierZ) < -3,
    `h=${terrainHeight(S.pierX + S.pierLen - 2, S.pierZ).toFixed(1)}`)
  // лодка: глубокая вода
  check('лодка: точка спавна в воде (глубина ≥ 2 м)', isWater(S.boatX, S.boatZ) && terrainHeight(S.boatX, S.boatZ) < -2,
    `h=${terrainHeight(S.boatX, S.boatZ).toFixed(1)}`)
  // бленд-кольцо полки: без СТЕН — крутые откосы 1:1 допустимы,
  // ищем только неприступные (>1.6 м на 0.25 м пути)
  let cliff = 0, cliffAt = ''
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2
    let prev = terrainHeight(S.shelfX + Math.cos(a) * (S.shelfRX + 8.25), S.shelfZ + Math.sin(a) * ((S.shelfRX + 8.25) * S.shelfRZ / S.shelfRX))
    for (let rr = S.shelfRX + 8; rr >= 0; rr -= 0.25) {
      const px = S.shelfX + Math.cos(a) * rr, pz = S.shelfZ + Math.sin(a) * (rr * S.shelfRZ / S.shelfRX)
      // пропускаем сектор парадной лестницы (запад, |z-195| < 6)
      if (Math.abs(pz - 195) < 6 && px < S.shelfX) { prev = terrainHeight(px, pz); continue }
      const h = terrainHeight(px, pz)
      if (Math.abs(h - prev) > 1.6) { cliff++; cliffAt = `(${px.toFixed(0)},${pz.toFixed(0)}): δ=${(h - prev).toFixed(1)}`; break }
      prev = h
    }
  }
  check('полка: бленд без стен > 1.6 м/0.25 м (16 лучей, вне лестницы)', cliff === 0, cliff ? `обрыв @${cliffAt}` : '')
  // v26 ГЛАВНОЕ: ЖЕЛЕЗНЫЙ МОСТ (Р-4) высаживается на площадку —
  // у въезда НЕ должно быть ямы/бугра (урок первого дизайна)
  {
    const bx = 183.34, bz = 199.06
    const h1 = terrainHeight(bx, bz)
    check('мост: въезд на уровне площадки (5.5 ± 0.3)', Math.abs(h1 - 5.5) < 0.3, `h=${h1.toFixed(2)}`)
    // аппарель на восток: рельеф ниже профиля палубы — без бугров
    // (грубая проверка: не выше 5.9 в первые 20 м)
    let bump = 0
    for (let t = 2; t <= 20; t += 2) {
      bump = Math.max(bump, terrainHeight(bx + 0.676 * t, bz + 0.735 * t))
    }
    check('мост: аппарель без бугров (рельеф ≤ 5.9 в 20 м)', bump <= 5.9, `макс=${bump.toFixed(2)}`)
  }
}

// ============================================================
// 3. ЛОКАЦИЯ
// ============================================================
{
  const S = SANATORIUM
  const L = TOWNS_LAYOUT[17]
  check('TOWNS_LAYOUT[17]: САНАТОРИЙ «СОСНОВЫЙ» (145,178)', !!L && L.x === 145 && L.z === 178 && L.kind === 'sanatorium')
  check('TOWNS_LAYOUT[17]: flat 56, baseH 5.5, radius 44, tier mid',
    !!L && L.flat === 56 && L.baseH === 5.5 && L.radius === 44 && L.tier === 'mid')
  check('ROAD_LINKS: Р-18 санаторий → Ферма «Заречье» [17,5]',
    ROAD_LINKS.some(([a, b]) => a === 17 && b === 5))
  const towns = generateTowns()
  const s = towns.find(t => t.kind === 'sanatorium')
  check('generateTowns: санаторий, ровно 4 здания', !!s && s.buildings.length === 4,
    s ? `${s.name}, n=${s.buildings.length}` : 'нет города')
  let bad = 0
  for (const b of s?.buildings ?? []) {
    // пол ровный 5.5
    if (Math.abs(terrainHeight(b.cx, b.cz) - 5.5) > 0.35) bad++
    // не задевает главный корпус (x 125..151, z 188..202) с запасом 2
    if (Math.abs(b.cx - S.corpsX) < S.corpsW / 2 + b.w / 2 + 2 && Math.abs(b.cz - S.corpsZ) < S.corpsD / 2 + b.d / 2 + 2) bad++
    // не в зоне променада-полки (высота < 5)
    if (terrainHeight(b.cx, b.cz) < 5) bad++
    // не на пирсе/пляже (x ≥ 212 — пляжная зона у пирса)
    if (b.cx > 212) bad++
    // не в беседке
    if (Math.hypot(b.cx - S.gazeboX, b.cz - S.gazeboZ) < 2.6 + Math.max(b.w, b.d) / 2 + 1) bad++
    // не на служебной лестнице (x 118..125, z 188..204)
    if (b.cx + b.w / 2 > 116 && b.cx - b.w / 2 < 126 && b.cz + b.d / 2 > 186 && b.cz - b.d / 2 < 204) bad++
    // v26: не на трассе Р-4 (прямая Железногорск↔Центральный через площадку:
    // |0.735·x − 0.676·z − 131.96| — полоса ±7 м)
    if (Math.abs(0.735 * b.cx - 0.676 * b.cz - 131.96) < 7 + Math.max(b.w, b.d) / 2) bad++
  }
  check('здания: пол ровный, вне корпуса/полки/пирса/беседки/лестницы/Р-4', bad === 0, `ошибок=${bad}`)
}

// ============================================================
// 4. КОЛЛАЙДЕРЫ (числа 1:1 с блоком v26 в world.ts):
//    корпус + парадная лестница + служебные марши + крыша + пирс
// ============================================================
{
  const S = SANATORIUM
  const gy = S.baseH, FH = S.floorH
  const cx = S.corpsX, cz = S.corpsZ
  const W = S.corpsW, D = S.corpsD
  const x0 = cx - W / 2, x1 = cx + W / 2
  const z0 = cz - D / 2, z1 = cz + D / 2
  const roofY = gy + 3 * FH
  const closedX1 = x1 - 4.5
  const colliders: Collider[] = []
  const box = (bcx: number, bcz: number, y0: number, y1: number, hx: number, hz: number) =>
    colliders.push({ kind: 'box', cx: bcx, cz: bcz, y0, y1, hx, hz })
  // верхний массив + полы
  box(cx, cz, gy + FH, gy + 3 * FH, W / 2, D / 2)
  box((x0 + closedX1) / 2, cz, gy, gy + 0.25, (closedX1 - x0) / 2, D / 2)
  box((closedX1 + x1) / 2, cz, gy, gy + 0.25, (x1 - closedX1) / 2, D / 2)
  // стены цоколя (дверные проёмы: z 191.95..193.05 и 196.95..198.05)
  box(x0 + 0.15, cz, gy + 0.25, gy + FH, 0.15, D / 2)
  box((x0 + closedX1) / 2, z0 + 0.15, gy + 0.25, gy + FH, (closedX1 - x0) / 2, 0.15)
  box((x0 + closedX1) / 2, z1 - 0.15, gy + 0.25, gy + FH, (closedX1 - x0) / 2, 0.15)
  box(closedX1 + 0.15, (z0 + 191.95) / 2, gy + 0.25, gy + FH, 0.15, (191.95 - z0) / 2)
  box(closedX1 + 0.15, cz, gy + 0.25, gy + FH, 0.15, (196.95 - 193.05) / 2)
  box(closedX1 + 0.15, (198.05 + z1) / 2, gy + 0.25, gy + FH, 0.15, (z1 - 198.05) / 2)
  for (const doorC of [191.95 + 0.55, 196.95 + 0.55]) box(closedX1 + 0.15, doorC, gy + 0.25 + 2.15, gy + FH, 0.15, 0.55)
  // колонны галереи
  for (let i = 0; i < 7; i++) colliders.push({ kind: 'cylinder', cx: x1 - 0.8, cz: cz - 6 + i * 2, y0: gy, y1: gy + FH, r: 0.36 })
  for (const pz of [z0 + 0.8, z1 - 0.8]) for (const px of [x1 - 0.8, x1 - 2.9]) colliders.push({ kind: 'cylinder', cx: px, cz: pz, y0: gy, y1: gy + FH, r: 0.36 })
  // ступени входа
  for (let i = 0; i < 2; i++) box(x1 + 0.75 + i * 0.4, cz, gy, gy + 0.125 * (i + 1), 1.6, (D + 0.2 - i * 0.3) / 2)
  // крыша-терраса + парапет
  box(cx, cz, roofY, roofY + 0.2, W / 2 + 0.25, D / 2 + 0.25)
  box(x1 + 0.1, cz, roofY + 0.2, roofY + 1.25, 0.11, D / 2)
  box(cx, z0 - 0.1, roofY + 0.2, roofY + 1.25, W / 2, 0.11)
  box(cx, z1 + 0.1, roofY + 0.2, roofY + 1.25, W / 2, 0.11)
  box(x0 - 0.1, (z0 + z1 - 3.6) / 2, roofY + 0.2, roofY + 1.25, 0.11, (z1 - 3.6 - z0) / 2)
  // служебная лестница: 2 марша + площадкa + мостик
  const rise = (FH * 3) / 32
  for (let i = 0; i < 16; i++) box(x0 - 1.7, z1 - 0.5 - (i + 0.5) * 0.78, gy, gy + (i + 1) * rise, 0.75, 0.39)
  box(x0 - 1.7, z0 + 1.1, gy, gy + 16 * rise, 0.75, 1.1)
  for (let i = 0; i < 16; i++) box(x0 - 3.4, z0 + 0.5 + (i + 0.5) * 0.78, gy + 16 * rise, gy + 16 * rise + (i + 1) * rise, 0.75, 0.39)
  box(x0 - 1.6, z1 - 1.6, roofY - 0.2, roofY, 1.45, 0.7)
  // парадная лестница (ступени «по рельефу» — как в блоке v26)
  {
    const N = S.stairN, tread = S.stairTread
    for (let i = 0; i < N; i++) {
      const px = S.stairX0 + (i + 0.5) * tread
      const top = Math.max(S.shelfH + 0.14, Math.min(gy, terrainHeight(px, S.stairZ0) + 0.14))
      box(px, S.stairZ0, S.shelfH, top, tread / 2, 4)
    }
  }
  // пирс
  const PY = S.pierY
  for (let px = S.pierX + 2.1; px < S.pierX + S.pierLen - 2; px += 4.2) box(px, S.pierZ, PY - 0.22, PY, 2.1, 1.8)
  const headX = S.pierX + S.pierLen - 2
  box(headX, S.pierZ, PY - 0.22, PY, 1.9, 3.5)
  // фонтан
  colliders.push({ kind: 'cylinder', cx: S.stairX0 - 7, cz: S.stairZ0, y0: gy, y1: gy + 0.75, r: 2.7 })
  buildColliderGrid(colliders)

  // ---- 4а. вход в галерею по колоннаде (с востока) ----
  {
    const pos = new THREE.Vector3(x1 + 3, gy, cz)
    let ok = true, maxStep = 0
    for (let i = 0; i < 12; i++) {
      pos.x -= 0.5
      const fy = floorHeight(pos.x, pos.z, pos.y)
      const dy = fy - pos.y
      if (dy > 0.66) { ok = false; break }
      maxStep = Math.max(maxStep, Math.abs(dy))
      pos.y = fy
      resolveCollisions(pos, 0.4, 1.8, pos.y)
    }
    check('колоннада: вход по 2 ступеням в галерею (y=gy+0.25)', ok && Math.abs(pos.y - (gy + 0.25)) < 0.06,
      `y=${pos.y.toFixed(2)}, макс.δ=${maxStep.toFixed(2)}`)
  }
  // ---- 4б. двери в кабинеты из галереи (шаг 0.25 м — как в игре) ----
  {
    // через дверной проём (z=192.5 — центр северной двери)
    const pos = new THREE.Vector3(x0 + 2, gy + 0.25, 192.5)
    for (let i = 0; i < 190; i++) {
      pos.x += 0.25
      resolveCollisions(pos, 0.4, 1.8, pos.y)
    }
    check('кабинеты: сквозь дверной проём → галерея → улица (z=192.5)',
      pos.x > x1 + 2 && Math.abs(pos.z - 192.5) < 1.0,
      `x=${pos.x.toFixed(1)}, z=${pos.z.toFixed(1)}`)
    // а СКВОЗЬ СТЕНУ (z=195 — середина сегмента) — НЕ пройти
    const wpos = new THREE.Vector3(x0 + 2, gy + 0.25, cz)
    for (let i = 0; i < 190; i++) {
      wpos.x += 0.25
      resolveCollisions(wpos, 0.4, 1.8, wpos.y)
    }
    check('кабинеты: сквозь стену НЕ пройти (z=195 — блок)',
      wpos.x < closedX1 - 0.3, `x=${wpos.x.toFixed(1)} (стена @${closedX1})`)
  }
  // ---- 4в. служебная лестница на крышу (двухмаршевая) ----
  {
    const pos = new THREE.Vector3(x0 - 1.7, gy, z1 - 0.3)
    let fell = false, maxStep = 0
    // марш А: юг → север
    for (let step = 0; step < 30 && pos.z > z0 + 1.6; step++) {
      pos.z -= 0.5
      const fy = floorHeight(pos.x, pos.z, pos.y)
      const dy = fy - pos.y
      if (dy > 0.66 || dy < -0.66) { fell = true; break }
      maxStep = Math.max(maxStep, Math.abs(dy))
      pos.y = fy
    }
    check('марш А: подъём gy→gy+4.8 без провалов', !fell && Math.abs(pos.y - (gy + 16 * rise)) < 0.1,
      `y=${pos.y.toFixed(2)}, макс.δ=${maxStep.toFixed(2)}`)
    // переход на марш Б (север → юг)
    pos.x = x0 - 3.4
    pos.z = z0 + 0.6
    fell = false
    for (let step = 0; step < 40 && pos.z < z1 - 1.4; step++) {
      pos.z += 0.5
      const fy = floorHeight(pos.x, pos.z, pos.y)
      const dy = fy - pos.y
      if (dy > 0.66 || dy < -0.66) { fell = true; break }
      maxStep = Math.max(maxStep, Math.abs(dy))
      pos.y = fy
    }
    check('марш Б: подъём gy+4.8→roofY (уровень крыши)', !fell && Math.abs(pos.y - roofY) < 0.1,
      `y=${pos.y.toFixed(2)}`)
    // мостик → крыша
    pos.x = x0 - 1.6
    pos.z = z1 - 1.6
    for (let i = 0; i < 6; i++) {
      pos.x += 0.5
      pos.y = floorHeight(pos.x, pos.z, pos.y)
    }
    check('мостик: вышли на крышу-террасу (y ≈ roofY+0.2)', Math.abs(pos.y - (roofY + 0.2)) < 0.1,
      `y=${pos.y.toFixed(2)}`)
    // крыша: пол без дыр (сетка 5×3)
    let minF = 99
    for (let dx = -10; dx <= 10; dx += 5) for (let dz = -4; dz <= 4; dz += 2) {
      minF = Math.min(minF, floorHeight(cx + dx, cz + dz, roofY + 0.2))
    }
    check('крыша: пол сплошной (мин. пол ≥ roofY+0.19)', minF >= roofY + 0.19, `мин=${minF.toFixed(2)}`)
    // парапет держит: с крыши НЕ пройти на восток (за колоннаду)
    const p2 = new THREE.Vector3(cx, roofY + 0.2, cz)
    for (let i = 0; i < 40; i++) {
      p2.x += 0.5
      resolveCollisions(p2, 0.4, 1.8, p2.y)
    }
    check('парапет: с крыши не пройти на восток (стена у грани)', p2.x < x1 + 0.5,
      `x=${p2.x.toFixed(1)} (грань ${x1})`)
  }
  // ---- 4г. парадная лестница вниз + променад-полка ----
  {
    const pos = new THREE.Vector3(S.stairX0 - 2, gy, S.stairZ0)
    let fell = false, maxStep = 0
    for (let step = 0; step < 40 && pos.x < S.stairX0 + S.stairN * S.stairTread + 4; step++) {
      pos.x += 0.5
      const fy = floorHeight(pos.x, pos.z, pos.y)
      const dy = fy - pos.y
      if (dy < -0.66) { fell = true; break }
      maxStep = Math.max(maxStep, Math.abs(dy))
      pos.y = fy
    }
    check('парадная: спуск 5.5→3.2 без падений (ступени ≤ 0.66)', !fell && Math.abs(pos.y - S.shelfH) < 0.2,
      `y=${pos.y.toFixed(2)}, макс.δ=${maxStep.toFixed(2)}`)
  }
  // ---- 4д. пирс: выход с пляжа на настил (старт на СУХОМ песке) ----
  {
    const startX = S.pierX - 3
    const pos = new THREE.Vector3(startX, terrainHeight(startX, S.pierZ), S.pierZ)
    let ok = true
    for (let i = 0; i < 20; i++) {
      pos.x += 2
      const fy = floorHeight(pos.x, pos.z, pos.y)
      if (fy - pos.y > 0.66) { ok = false; break }
      if (fy >= S.pierY - 0.3) pos.y = fy   // вышли на настил
      resolveCollisions(pos, 0.4, 1.8, pos.y)
    }
    check('пирс: прошли до головки (y ≈ 2.0, дек над волнами)', ok && Math.abs(pos.y - S.pierY) < 0.1 && pos.x > headX - 2.5,
      `x=${pos.x.toFixed(1)}, y=${pos.y.toFixed(2)}`)
  }
  clearColliderGrid()
}

// ---- фирменный лут санатория: forceId МЕДПАКЕТ (v26: + медикаменты) ----
{
  const { LootManager } = await import('../src/lib/game/loot')
  const lm = new LootManager(new THREE.Scene(), () => 0.42)
  lm.spawnAll([{ x: 0, y: 5, z: 0, tier: 'mid', inside: false, guaranteed: true, forceId: 'medkit' }])
  check('forceId: МЕДПАКЕТ заспавнен (kind heal)', lm.entities.length === 1 && lm.entities[0]?.item.kind === 'heal' && lm.entities[0]?.item.id === 'medkit',
    `n=${lm.entities.length}, id=${lm.entities[0]?.item.id}`)
  // бинокль по-прежнему работает (регресс v25)
  const lm2 = new LootManager(new THREE.Scene(), () => 0.42)
  lm2.spawnAll([{ x: 0, y: 5, z: 0, tier: 'mid', inside: false, guaranteed: true, forceId: 'binoc' }])
  check('forceId: бинокль по-прежнему спавнится (регресс v25)', lm2.entities.length === 1 && lm2.entities[0]?.item.id === 'binoc')
}

console.log()
if (failed > 0) { console.log(`ПРОВАЛЕНО: ${failed}`); process.exit(1) }
console.log('ВСЕ ТЕСТЫ v26 ПРОШЛИ ✓')
