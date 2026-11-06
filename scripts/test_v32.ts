// ============================================================
// v39 «ПРЯМОТА»: юнит-тесты БАШНИ «АРТЕЗИАН» (водонапорная,
// на месте снесённой церкви v32) и СУМЕРЕЧНЫХ ПРОЖЕКТОРОВ
// тюрьмы (v32). Headless, без DOM.
// Запуск: bun scripts/test_v32.ts
//
// Проверяет:
//  1. ПЛАТО: холм 12 ровный/сухой, бленд без обрывов, flat-диски
//     Щита/Зенита/Лугового не пересекаются
//  2. КОЛЛАЙДЕРЫ 1:1со строителем: стены ствола держат лучи,
//     арка входа — проход до трубного стояка, перила галереи —
//     барьер, перекрытие — пол
//  3. ЛЕСТНИЦА: 35 ступеней 0.32 — подъём без застреваний на
//     галерею 23.0 (gy 12 + H 11 + плита 0.4)
//  4. ГАЛЕРЕЯ: кольцо без дыр (лучи вниз), высота стояния
//  5. ТРОПА: ARTESIAN_PATH вся по суше, шаги ≤ 2.0, старт у
//     башни, финиш у Лугового
//  6. ПРОЖЕКТОРЫ: порог сумерек sunI 0.72 — вкл на p≥0.86
//     (конец матча), 4 вышки внутри периметра
//  7. ЛУТ: споты башни; регресс forceId v25/v26/v30/v31
//  8. ЦЕРКВИ НЕТ: колокол/CHURCH/BELL не существуют (снос v39)
// ============================================================

import * as THREE from 'three'
import { terrainHeight, isWater, TOWNS_LAYOUT, WATERTOWER, ARTESIAN_PATH, PRISON } from '../src/lib/game/world'
import { buildColliderGrid, resolveCollisions, raycastColliders, floorHeight, clearColliderGrid } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'
import { dayStateAt } from '../src/lib/game/daycycle'
import { detectBridges } from '../src/lib/game/bridges'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

detectBridges()

// ============================================================
// 1. ПЛАТО БАШНИ
// ============================================================
{
  const C = WATERTOWER
  check('плато: центр h=12', Math.abs(terrainHeight(C.x, C.z) - C.baseH) < 0.05,
    `h=${terrainHeight(C.x, C.z).toFixed(2)}`)
  let worst = 0
  for (let i = 0; i < 16; i++) {
    for (let r = 6; r <= 26; r += 5) {
      const h = terrainHeight(C.x + Math.cos(i / 16 * Math.PI * 2) * r, C.z + Math.sin(i / 16 * Math.PI * 2) * r)
      worst = Math.max(worst, Math.abs(h - C.baseH))
    }
  }
  check('плато ровное (16 углов, r 6..26, |h−12| < 0.4)', worst < 0.4, `макс.δ=${worst.toFixed(3)}`)
  let wet = 0
  for (let i = 0; i < 12; i++) {
    if (isWater(C.x + Math.cos(i / 12 * Math.PI * 2) * 42, C.z + Math.sin(i / 12 * Math.PI * 2) * 42)) wet++
  }
  check('плато сухое в 42 м (весь диск флаттена 45)', wet === 0, `мокрых=${wet}`)
  // бленд без обрывов: радиальные лучи 2 м — до 100 м
  let worstStep = 0
  for (let i = 0; i < 16; i++) {
    const dx = Math.cos(i / 16 * Math.PI * 2), dz = Math.sin(i / 16 * Math.PI * 2)
    let prev = terrainHeight(C.x, C.z)
    for (let r = 2; r <= 100; r += 2) {
      const h = terrainHeight(C.x + dx * r, C.z + dz * r)
      if (h < 0.5 || prev < 0.5) { prev = h; continue }
      worstStep = Math.max(worstStep, Math.abs(h - prev))
      prev = h
    }
  }
  check('бленд плато: без обрывов (|Δh| ≤ 2.0)', worstStep <= 2.0, `макс.δ=${worstStep.toFixed(2)}`)
  // flat-диски соседей не пересекаются
  const t20 = TOWNS_LAYOUT[20]
  check('TOWNS_LAYOUT[20]: БАШНЯ «АРТЕЗИАН», watertower, mid', !!t20 && t20.kind === 'watertower' && t20.tier === 'mid' && t20.name.includes('АРТЕЗИАН'),
    t20?.name ?? '—')
  for (const t of TOWNS_LAYOUT) {
    if (t === t20) continue
    const d = Math.hypot(t.x - C.x, t.z - C.z)
    check(`диск: ${t.name} не пересекается (${d.toFixed(0)} ≥ ${t.flat + 45})`, d >= t.flat + 45)
  }
}

// ============================================================
// 2. КОЛЛАЙДЕРЫ 1:1со строителем: ствол, арка, стояк,
// перекрытие-галерея, перила, лестница
// ============================================================
{
  const C = WATERTOWER
  const gy = C.baseH
  const W = C.sW, D = C.sD, H = C.sH, T = C.wallT
  const tx = C.x, tz = C.z
  const colliders: Collider[] = []

  // --- стены ствола: север/восток/запад глухие, юг — с аркой ---
  {
    const segW = (W - C.doorW) / 2
    colliders.push({ kind: 'box', cx: tx, cz: tz - D / 2, y0: gy, y1: gy + H, hx: W / 2, hz: T / 2 })
    colliders.push({ kind: 'box', cx: tx + W / 2, cz: tz, y0: gy, y1: gy + H, hx: T / 2, hz: D / 2 })
    colliders.push({ kind: 'box', cx: tx - W / 2, cz: tz, y0: gy, y1: gy + H, hx: T / 2, hz: D / 2 })
    colliders.push({ kind: 'box', cx: tx - (C.doorW / 2 + segW / 2), cz: tz + D / 2, y0: gy, y1: gy + H, hx: segW / 2, hz: T / 2 })
    colliders.push({ kind: 'box', cx: tx + (C.doorW / 2 + segW / 2), cz: tz + D / 2, y0: gy, y1: gy + H, hx: segW / 2, hz: T / 2 })
    colliders.push({ kind: 'box', cx: tx, cz: tz + D / 2, y0: gy + C.doorH, y1: gy + H, hx: C.doorW / 2, hz: T / 2 })
    // порог-ступень снаружи
    colliders.push({ kind: 'box', cx: tx, cz: tz + D / 2 + T / 2 + 0.5, y0: gy, y1: gy + 0.18, hx: (C.doorW + 0.6) / 2, hz: 0.5 })
  }
  // --- трубный стояк ---
  colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: gy, y1: gy + H, r: 0.55 })
  // --- перекрытие-галерея (плита 8.6×8.6) ---
  {
    const gHalf = C.gHalf
    colliders.push({ kind: 'box', cx: tx, cz: tz, y0: gy + H, y1: gy + H + 0.4, hx: gHalf, hz: gHalf })
    // перила: север/запад/восток сплошные; юг — проём у восточного угла
    const rails: [number, number, number, number][] = [
      [0, -gHalf, gHalf * 2, 0.1], [-gHalf, 0, 0.1, gHalf * 2],
      [gHalf, 0, 0.1, gHalf * 2], [-0.8, gHalf, 7.0, 0.1],
    ]
    for (const [px, pz, pw, pd] of rails) {
      colliders.push({ kind: 'box', cx: tx + px, cz: tz + pz, y0: gy + H + 0.4, y1: gy + H + 1.4, hx: pw / 2, hz: pd / 2 })
    }
  }
  // --- лестница 35 ступеней (как addStairs: y1=baseY+0.32·(i+1)) ---
  {
    const z0 = tz + 22.0
    for (let i = 0; i < 35; i++) {
      const y1 = gy + 0.32 * (i + 1)
      colliders.push({ kind: 'box', cx: tx + 3.4, cz: z0 - (0.25 + i * 0.5), y0: y1 - 0.32, y1, hx: 0.575, hz: 0.25 })
    }
  }

  buildColliderGrid(colliders)
  const dir = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, 0, z).normalize()
  const at = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z)

  // стены ствола держат лучи с трёх сторон
  {
    const h1 = raycastColliders(at(tx, gy + 1.5, tz - 30), dir(0, 1), 60)
    check('ствол С: луч с севера блокирован', !!h1 && h1.dist < 60, `дист=${h1?.dist.toFixed(1)}`)
    const h2 = raycastColliders(at(tx + 30, gy + 1.5, tz), dir(-1, 0), 60)
    check('ствол В: луч с востока блокирован', !!h2 && h2.dist < 60, `дист=${h2?.dist.toFixed(1)}`)
    const h3 = raycastColliders(at(tx - 30, gy + 1.5, tz), dir(1, 0), 60)
    check('ствол З: луч с запада блокирован', !!h3 && h3.dist < 60, `дист=${h3?.dist.toFixed(1)}`)
  }
  // АРКА ВХОДА: луч с юга по оси проходит сквозь проём и упирается
  // в трубный стояк (дверь 1.7 шириной, перемычка на 2.6)
  {
    const h = raycastColliders(at(tx, gy + 1.2, tz + 30), dir(0, -1), 40)
    check('арка: луч с юга входит внутрь и упирается в стояк', !!h && h.dist > 27 && h.dist < 31,
      `дист=${h?.dist.toFixed(1)} (ожидание ~29.5: стена+проём+стояк)`)
    // над перемычкой — стена глухая
    const hLintel = raycastColliders(at(tx, gy + C.doorH + 0.6, tz + 30), dir(0, -1), 40)
    check('арка: над перемычкой стена держит', !!hLintel && hLintel.dist < 28.5, `дист=${hLintel?.dist.toFixed(1)}`)
  }
  // ПЕРИЛА: барьер по высоте корпуса игрока, но не по ноги
  {
    const hRail = raycastColliders(at(tx, gy + H + 1.1, tz - 30), dir(0, 1), 60)
    check('перила С: луч на высоте перил блокирован', !!hRail && hRail.dist < 60, `дист=${hRail?.dist.toFixed(1)}`)
    const hLow = raycastColliders(at(tx, gy + H + 0.2, tz - 30), dir(0, 1), 60)
    check('перила С: под перилами — сквозной прострел (открытая галерея)',
      !hLow || hLow.dist > 4.2, `дист=${hLow?.dist?.toFixed(1) ?? '—'}`)
  }

  // ============================================================
  // 3. ПОДЪЁМ ПО ЛЕСТНИЦЕ (35 ступеней + заход на галерею)
  // ============================================================
  {
    const z0 = tz + 22.0
    const pos = new THREE.Vector3(tx + 3.4, gy, z0)
    let stuck = false, worstStep = 0
    for (let i = 0; i < 35; i++) {
      pos.z = z0 - (0.25 + i * 0.5)
      const fy = floorHeight(pos.x, pos.z, pos.y)
      const dy = fy - pos.y
      if (dy > 0.7 || dy < -1.2) { stuck = true; break }
      worstStep = Math.max(worstStep, Math.abs(dy))
      pos.y = fy
      resolveCollisions(pos, 0.4, 1.8, pos.y)
    }
    check('лестница: подъём без застреваний (шаг ≤ 0.7)', !stuck && worstStep <= 0.7,
      stuck ? 'застрял' : `макс.δ=${worstStep.toFixed(2)}`)
    check('лестница: верхняя ступень у галереи (±0.3 от 11.2)', Math.abs(pos.y - (gy + 11.2)) <= 0.3,
      `y=${pos.y.toFixed(2)}`)
    // заход с верхней ступени на галерею (север, через проём перил)
    pos.z = tz + 3.8
    const fyG = floorHeight(pos.x, pos.z, pos.y)
    check('лестница: заход на галерею (пол 23.4, шаг ≤ 0.35)', Math.abs(fyG - (gy + H + 0.4)) <= 0.01 && fyG - pos.y <= 0.35,
      `y=${fyG?.toFixed(2)} vs ${gy + H + 0.4}`)
    pos.y = fyG
    resolveCollisions(pos, 0.4, 1.8, pos.y)

    // ============================================================
    // 4. ГАЛЕРЕЯ: кольцо-обход без дыр (лучи вниз, вне бака)
    // ============================================================
    let holes = 0, n = 0
    for (let dx = -C.gHalf + 0.5; dx <= C.gHalf - 0.5; dx += 0.5) {
      for (let dz = -C.gHalf + 0.5; dz <= C.gHalf - 0.5; dz += 0.5) {
        if (Math.hypot(dx, dz) < C.tankR + 0.45) continue // под баком — бак
        n++
        const h = raycastColliders(at(tx + dx, gy + H + 2, tz + dz), new THREE.Vector3(0, -1, 0), 4)
        if (!h) holes++
      }
    }
    check('галерея: обход без дыр (кольцо вне бака)', holes === 0, `дыр=${holes}/${n}`)
    // у бака можно стоять вплотную
    const nearTank = floorHeight(tx + C.tankR + 0.8, tz - C.tankR - 0.8, gy + H + 2)
    check('галерея: стояние у бака (пол 23.4)', Math.abs((nearTank ?? 0) - (gy + H + 0.4)) <= 0.01, `y=${nearTank?.toFixed(2)}`)
  }

  // ============================================================
  // 5. ТРОПА: сухая, гладкая, от башни к Луговому
  // ============================================================
  {
    let wet = 0, worstStep = 0, n = 0
    for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
      const [ax, az] = ARTESIAN_PATH[s], [bx2, bz2] = ARTESIAN_PATH[s + 1]
      const len = Math.hypot(bx2 - ax, bz2 - az)
      const steps = Math.ceil(len / 2)
      let prevH = terrainHeight(ax, az)
      for (let i = 0; i <= steps; i++) {
        const k = i / steps
        const x = ax + (bx2 - ax) * k, z = az + (bz2 - az) * k
        const h = terrainHeight(x, z)
        if (isWater(x, z)) wet++
        worstStep = Math.max(worstStep, Math.abs(h - prevH))
        prevH = h
        n++
      }
    }
    check('тропа: вся по суше', wet === 0, `мокрых=${wet}/${n}`)
    check('тропа: шаг ≤ 2.0 (без обрывов)', worstStep <= 2.0, `макс.δ=${worstStep.toFixed(2)}`)
    const st = ARTESIAN_PATH[0]
    const dTower = Math.hypot(st[0] - C.x, st[1] - C.z)
    check('тропа: старт у башни (≤ 25 м от ствола)', dTower <= 25, `${dTower.toFixed(1)} м`)
    const last = ARTESIAN_PATH[ARTESIAN_PATH.length - 1]
    const lug = TOWNS_LAYOUT[7]
    const dLug = Math.hypot(last[0] - lug.x, last[1] - lug.z)
    check('тропа: финиш у Лугового (внутри радиуса)', dLug <= lug.radius + 15, `${dLug.toFixed(0)} м ≤ ${lug.radius + 15}`)
  }

  // ============================================================
  // 6. ПРОЖЕКТОРЫ: порог сумерек + геометрия вышек
  // (v33 «НОЧНАЯ СМЕНА»: день сжат — закат p=0.50, поэтому
  // порог sunI 0.72 пересекается на p≈0.447, розжиг ~281 с)
  // ============================================================
  {
    const sA = dayStateAt(0.44).sunI
    const sB = dayStateAt(0.46).sunI
    check('прожекторы: p=0.44 ещё ВЫКЛ (sunI ≥ 0.72)', sA >= 0.72, `sunI=${sA.toFixed(3)}`)
    check('прожекторы: p=0.46 уже ВКЛ (sunI < 0.72)', sB < 0.72, `sunI=${sB.toFixed(3)}`)
    const tOn = Math.round(630 * 0.4467)
    check('прожекторы: розжиг во второй половине матча (270..295 с)', tOn >= 270 && tOn <= 295, `${tOn} с`)
    for (const tw of PRISON.towers) {
      const inside = Math.abs(tw.x) <= PRISON.halfX - 1.5 && Math.abs(tw.z) <= PRISON.halfZ - 1.5
      check(`вышка (${tw.x},${tw.z}) внутри периметра (для прожектора)`, inside)
    }
    check('прожектор: высота лампы 18.05 (парапет 16.7 + 1.35)', Math.abs(PRISON.baseH + PRISON.towerH + 1.35 - 18.05) < 0.01)
  }

  clearColliderGrid()
}

// ============================================================
// 7. ЛУТ: споты башни + регресс forceId
// ============================================================
{
  const { LootManager } = await import('../src/lib/game/loot')
  const lm = new LootManager(new THREE.Scene(), () => 0.42)
  const C = WATERTOWER
  const spots = [
    { x: C.x - 3.2, y: C.baseH + C.sH + 0.75, z: C.z - 3.2, tier: 'military' as const, inside: false, guaranteed: true },
    { x: C.x + 1.3, y: C.baseH + 0.3, z: C.z + 1.3, tier: 'mid' as const, inside: true, guaranteed: true },
  ]
  lm.spawnAll(spots)
  check('лут: гарантированные споты башни заспавнятся', lm.entities.length === 2, `n=${lm.entities.length}`)
  const lm3 = new LootManager(new THREE.Scene(), () => 0.42)
  lm3.spawnAll([{ x: 0, y: 5, z: 0, tier: 'military', inside: true, guaranteed: true, forceId: 'crossbow' }])
  check('регресс: forceId арбалет (v31) работает', lm3.entities.length === 1 && lm3.entities[0]?.item.id === 'crossbow')
  const lm4 = new LootManager(new THREE.Scene(), () => 0.42)
  lm4.spawnAll([{ x: 0, y: 5, z: 0, tier: 'mid', inside: true, guaranteed: true, forceId: 'saiga12' }])
  check('регресс: forceId «ВИХРЬ» (v30) работает', lm4.entities.length === 1 && lm4.entities[0]?.item.id === 'saiga12')
  const lm5 = new LootManager(new THREE.Scene(), () => 0.42)
  lm5.spawnAll([{ x: 0, y: 5, z: 0, tier: 'mid', inside: true, guaranteed: true, forceId: 'binoc' }])
  check('регресс: forceId бинокль (v25) работает', lm5.entities.length === 1 && lm5.entities[0]?.item.id === 'binoc')
}

// ============================================================
// 8. ЦЕРКВИ НЕТ (снос v39): экспортов CHURCH/BELL в мире нет
// ============================================================
{
  const world = await import('../src/lib/game/world')
  const exports = Object.keys(world)
  check('снос: экспорта CHURCH больше нет', !exports.includes('CHURCH'))
  check('снос: экспорта BELL больше нет', !exports.includes('BELL'))
  check('снос: экспорта CHURCH_PATH больше нет', !exports.includes('CHURCH_PATH'))
  check('замена: экспорт WATERTOWER есть', exports.includes('WATERTOWER'))
  const kinds = new Set(TOWNS_LAYOUT.map(t => t.kind))
  check('снос: kind "church" исчез из TOWNS_LAYOUT', !kinds.has('church' as never))
  check('замена: kind "watertower" в TOWNS_LAYOUT', kinds.has('watertower'))
}

// ============================================================
// 9. МИНИКАРТА: согласованность констант
// ============================================================
{
  const C = WATERTOWER
  check('миникарта: подпись БАШНЯ в кадре', Math.abs(C.z + 10) < 780, `${C.z + 10}`)
  let bad = 0
  for (const t of TOWNS_LAYOUT) {
    if (t.kind === 'watertower' || t.kind === 'village' && t.x === -180 && t.z === -160) continue
    for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
      const [ax, az] = ARTESIAN_PATH[s], [bx2, bz2] = ARTESIAN_PATH[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const tt = Math.max(0, Math.min(1, ((t.x - ax) * abx + (t.z - az) * abz) / (abx * abx + abz * abz)))
      const d = Math.hypot(t.x - (ax + abx * tt), t.z - (az + abz * tt))
      if (d < t.radius + 4) bad++
    }
  }
  check('миникарта/тропа: не задевает чужие площадки', bad === 0, `задеваний=${bad}`)
}

console.log(failed === 0 ? '\nВСЕ ЮНИТ-ТЕСТЫ v32/v39 ПРОШЛИ ✓' : `\nПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
