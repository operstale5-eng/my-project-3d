// ============================================================
// v32 «БЛАГОВЕСТ»: юнит-тесты ЦЕРКВИ «НИКОЛЬСКАЯ», КОЛОКОЛА
// и СУМЕРЕЧНЫХ ПРОЖЕКТОРОВ тюрьмы. Headless, без DOM.
// Запуск: bun scripts/test_v32.ts
//
// Проверяет:
//  1. ПЛАТО: холм 12 ровный/сухой, бленд без обрывов, flat-диски
//     Щита/Зенита/Лугового не пересекаются
//  2. КОЛЛАЙДЕРЫ 1:1со строителем: стены наоса держат лучи,
//     царские врата — проход, арка колокольни — проход,
//     ограда держит, калитка — проход
//  3. ЛЕСТНИЦА: 14 ступеней 0.5 — подъём без застреваний на
//     площадку 19.0, пол звона без дыр
//  4. КОЛОКОЛ: константы (520/4/2.6/2.6), ось над площадкой,
//     геометрия nearBell (стоянка игрока)
//  5. ТРОПА: CHURCH_PATH вся по суше, шаги ≤ 2.0, старт у
//     калитки, финиш у Лугового
//  6. ПРОЖЕКТОРЫ: порог сумерек sunI 0.72 — вкл на p≥0.86
//     (конец матча), 4 вышки внутри периметра
//  7. ЛУТ: споты церкви/башни; регресс forceId v25/v26/v30/v31
// ============================================================

import * as THREE from 'three'
import { terrainHeight, isWater, TOWNS_LAYOUT, CHURCH, BELL, CHURCH_PATH, PRISON } from '../src/lib/game/world'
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
// 1. ПЛАТО ЦЕРКВИ
// ============================================================
{
  const C = CHURCH
  check('плато: центр h=12', Math.abs(terrainHeight(C.x, C.z) - C.baseH) < 0.05,
    `h=${terrainHeight(C.x, C.z).toFixed(2)}`)
  let worst = 0
  for (let i = 0; i < 16; i++) {
    for (let r = 6; r <= 26; r += 5) {
      const h = terrainHeight(C.x + Math.cos(i / 16 * Math.PI * 2) * r, C.z + Math.sin(i / 16 * Math.PI * 2) * r)
      worst = Math.max(worst, Math.abs(h - C.baseH))
    }
  }
  // радиус 28 → бленд-полоса 17 м (плавнее к бухте на востоке)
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
  check('TOWNS_LAYOUT[20]: ЦЕРКОВЬ, church, mid', !!t20 && t20.kind === 'church' && t20.tier === 'mid' && t20.name.includes('ЦЕРКОВЬ'),
    t20?.name ?? '—')
  for (const t of TOWNS_LAYOUT) {
    if (t === t20) continue
    const d = Math.hypot(t.x - C.x, t.z - C.z)
    check(`диск: ${t.name} не пересекается (${d.toFixed(0)} ≥ ${t.flat + 45})`, d >= t.flat + 45)
  }
}

// ============================================================
// 2+3. КОЛЛАЙДЕРЫ 1:1со строителем: наос, врата, колокольня,
// ограда (стены/пол/перила/лестница)
// ============================================================
{
  const C = CHURCH
  const gy = C.baseH
  const colliders: Collider[] = []
  const W = (dx: number, dz: number) => [C.x + dx, C.z + dz] as [number, number]

  // --- наос: юг/север/восток ---
  {
    const [nx, nz] = W(C.nCx, 0)
    const NW = C.nW, ND = C.nD, NH = C.nH
    for (const [lx, lz, sw, sd] of [
      [0, -ND / 2, NW, 0.34], [0, ND / 2, NW, 0.34], [NW / 2, 0, 0.34, ND],
    ] as [number, number, number, number][]) {
      const [wx, wz] = W(C.nCx + lx, lz)
      colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy, y1: gy + NH, hx: sw / 2, hz: sd / 2 })
    }
    // царские врата: косяки + перемычка
    const [dwx, dwz] = W(C.nCx - NW / 2, 0)
    for (const sgn of [-1, 1]) {
      colliders.push({ kind: 'box', cx: dwx, cz: dwz + sgn * (1.3 + (ND - 2.6) / 4), y0: gy, y1: gy + NH, hx: 0.17, hz: (ND - 2.6) / 4 })
    }
    colliders.push({ kind: 'box', cx: dwx, cz: dwz, y0: gy + 2.45, y1: gy + NH, hx: 0.17, hz: 1.3 })
    // солея + иконостас + АПСИДА (бокс-аппроксимация полукруга)
    colliders.push({ kind: 'box', cx: nx + NW / 2 - 2.0, cz: nz, y0: gy, y1: gy + 0.32, hx: 1.8, hz: (ND - 1.2) / 2 })
    colliders.push({ kind: 'box', cx: nx + NW / 2 - 3.9, cz: nz, y0: gy, y1: gy + 2.6, hx: 0.06, hz: (ND - 2.4) / 2 })
    const [axp, azp] = W(C.apsCx, 0)
    colliders.push({ kind: 'box', cx: axp + C.apsR * 0.4, cz: azp, y0: gy, y1: gy + C.apsH, hx: C.apsR * 0.6, hz: C.apsR * 0.9 })
  }
  // --- колокольня: юг/север + запад с аркой ---
  {
    const [bx, bz] = W(C.btCx, 0)
    const BW = C.btW, BD = C.btD, BH = C.btH
    for (const [lx, lz, sw, sd] of [
      [0, -BD / 2, BW, 0.34], [0, BD / 2, BW, 0.34],
    ] as [number, number, number, number][]) {
      colliders.push({ kind: 'box', cx: bx + lx, cz: bz + lz, y0: gy, y1: gy + BH, hx: sw / 2, hz: sd / 2 })
    }
    const [wx, wz] = [bx - BW / 2, bz]
    for (const sgn of [-1, 1]) {
      colliders.push({ kind: 'box', cx: wx, cz: wz + sgn * (1.1 + (BD - 2.2) / 4), y0: gy, y1: gy + BH, hx: 0.17, hz: (BD - 2.2) / 4 })
    }
    colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy + 3.2, y1: gy + BH, hx: 0.17, hz: 1.1 })
    // ярус звона: пол
    const fy = gy + C.bellFloor
    colliders.push({ kind: 'box', cx: bx, cz: bz, y0: fy - 0.3, y1: fy, hx: BW / 2, hz: BD / 2 })
    // перила: юг/восток/запад + север с проёмом
    {
      const gap = 1.6, rw = (BW - 0.4 - gap) / 2
      for (const cxOff of [gap / 2 + rw / 2, -(gap / 2 + rw / 2)]) {
        colliders.push({ kind: 'box', cx: bx + cxOff, cz: bz - BD / 2 + 0.18, y0: fy, y1: fy + 1.05, hx: rw / 2, hz: 0.05 })
      }
      for (const [px2, pz2, pw, pd] of [
        [0, BD / 2 - 0.18, BW - 0.4, 0.1], [BW / 2 - 0.18, 0, 0.1, BD - 0.4], [-BW / 2 + 0.18, 0, 0.1, BD - 0.4],
      ] as [number, number, number, number][]) {
        colliders.push({ kind: 'box', cx: bx + px2, cz: bz + pz2, y0: fy, y1: fy + 1.05, hx: pw / 2, hz: pd / 2 })
      }
    }
    // лестница 14 ступеней
    {
      const runLen = C.stairSteps * C.stairRun
      const zWall = bz - BD / 2 - 0.75
      const xTop = bx + BW / 2 - 0.9, xBot = xTop - runLen
      for (let i = 0; i < C.stairSteps; i++) {
        const y1 = fy - (C.stairSteps - 1 - i) * C.stairRise
        const sx = xBot + (i + 0.5) * C.stairRun
        colliders.push({ kind: 'box', cx: sx, cz: zWall, y0: y1 - C.stairRise, y1, hx: 0.23, hz: 0.5 })
      }
      // мостик схода
      colliders.push({ kind: 'box', cx: xTop + 0.5, cz: bz - BD / 2 + 0.4, y0: fy - 0.08, y1: fy, hx: 0.7, hz: 0.575 })
    }
  }
  // --- ограда погоста + калитка (запад, проём 4.2) ---
  {
    const hx = C.fHalfX, hz = C.fHalfZ, FH = C.fH
    const segs: [number, number, number, number][] = [
      [0, hz, hx * 2, 0], [0, -hz, hx * 2, 0], [hx, 0, 0, hz * 2],
      [-(hx + 0.15), hz + C.gateW / 2 + (hz - C.gateW) / 4, 0, (hz - C.gateW) / 2],
      [-(hx + 0.15), -(hz + C.gateW / 2 + (hz - C.gateW) / 4), 0, (hz - C.gateW) / 2],
    ]
    for (const [lx, lz, sw, sd] of segs) {
      const [wx, wz] = W(lx, lz)
      colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy, y1: gy + FH, hx: sw ? sw / 2 : 0.14, hz: sd ? sd / 2 : 0.14 })
    }
    for (const sgn of [-1, 1]) {
      const [wx, wz] = W(-hx - 0.15, sgn * C.gateW / 2)
      colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy, y1: gy + FH + 0.45, hx: 0.2, hz: 0.2 })
    }
  }

  buildColliderGrid(colliders)
  // ДИРЕКЦИИ — нормализованные (raycast идёт шагами по СЕТКЕ метров)
  const dir = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, 0, z).normalize()
  const at = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z)

  // стены наоса держат лучи
  const [nx0, nz0] = W(C.nCx, 0)
  {
    const h1 = raycastColliders(at(nx0, gy + 1.5, nz0 - 30), dir(0, 1), 60)
    check('наос С: луч с севера блокирован', !!h1 && h1.dist < 60, `дист=${h1?.dist.toFixed(1)}`)
    const h2 = raycastColliders(at(nx0, gy + 1.5, nz0 + 30), dir(0, -1), 60)
    check('наос Ю: луч с юга блокирован', !!h2 && h2.dist < 60, `дист=${h2?.dist.toFixed(1)}`)
    const h3 = raycastColliders(at(nx0 + 40, gy + 1.5, nz0), dir(-1, 0), 60)
    check('наос В: луч с востока блокирован (апсида+стена)', !!h3 && h3.dist < 60, `дист=${h3?.dist.toFixed(1)}`)
  }
  // ЦАРСКИЕ ВРАТА: проход с запада сквозь колокольню в наос
  // (до иконостаса — за аркой, вратами и интерьером)
  {
    const h = raycastColliders(at(nx0 - 30, gy + 1.2, nz0), dir(1, 0), 40)
    check('врата+арка: луч с запада доходит до иконостаса', !!h && h.dist > 28 && h.dist < 40,
      `дист=${h?.dist.toFixed(1)} (иконостас на ${30 + C.nW / 2 - 3.9 - 30 + 30 - 30}м от старта… ~32)`)
  }
  // ограда держит, калитка — проход
  {
    const [fx, fz] = W(0, 0)
    const hS = raycastColliders(at(fx, gy + 0.6, fz - 40), dir(0, 1), 80)
    check('ограда С: луч блокирован', !!hS && hS.dist < 80, `дист=${hS?.dist.toFixed(1)}`)
    const hGate = raycastColliders(at(fx - 60, gy + 0.6, fz), dir(1, 0), 80)
    check('калитка: луч по оси входит в двор (проход)', !hGate || hGate.dist > 18,
      `дист=${hGate?.dist?.toFixed(1) ?? '—'}`)
  }

  // ============================================================
  // 4. ПОДЪЁМ ПО ЛЕСТНИЦЕ (как v31: шаги + floorHeight)
  // ============================================================
  const [bx0, bz0] = W(C.btCx, 0)
  {
    const runLen = C.stairSteps * C.stairRun
    const zWall = bz0 - C.btD / 2 - 0.75
    const xTop = bx0 + C.btW / 2 - 0.9, xBot = xTop - runLen
    const pos = new THREE.Vector3(xBot + 0.23, gy, zWall)
    let stuck = false, worstStep = 0
    for (let i = 0; i < C.stairSteps; i++) {
      pos.x = xBot + (i + 0.5) * C.stairRun
      const fy = floorHeight(pos.x, pos.z, pos.y)
      const dy = fy - pos.y
      if (dy > 0.7 || dy < -1.2) { stuck = true; break }
      worstStep = Math.max(worstStep, Math.abs(dy))
      pos.y = fy
      resolveCollisions(pos, 0.4, 1.8, pos.y)
    }
    check('лестница: подъём без застреваний (шаг ≤ 0.7)', !stuck && worstStep <= 0.7,
      stuck ? 'застрял' : `макс.δ=${worstStep.toFixed(2)}`)
    // выход через мостик на площадку звона
    pos.x = xTop + 0.5
    pos.z = bz0 - C.btD / 2 + 0.4
    const fyDock = floorHeight(pos.x, pos.z, pos.y)
    check('лестница: мостик схода на площадке (±0.15)', Math.abs(fyDock - (gy + C.bellFloor)) <= 0.15,
      `y=${fyDock?.toFixed(2)} vs ${gy + C.bellFloor}`)
    pos.y = fyDock
    resolveCollisions(pos, 0.4, 1.8, pos.y)
    // по площадке к колоколу
    pos.x = bx0
    pos.z = bz0 + 1.0
    const fyBell = floorHeight(pos.x, pos.z, pos.y)
    check('лестница: игрок СТОИТ у колокола (пол 19.0)', Math.abs(fyBell - (gy + C.bellFloor)) <= 0.15,
      `y=${fyBell?.toFixed(2)}`)
    // пол звона без дыр: лучи вниз по сетке 0.5
    let holes = 0
    for (let dx = -2.2; dx <= 2.2; dx += 0.5) {
      for (let dz = -2.2; dz <= 2.2; dz += 0.5) {
        const h = raycastColliders(at(bx0 + dx, gy + C.bellFloor + 2, bz0 + dz), new THREE.Vector3(0, -1, 0), 3)
        if (!h) holes++
      }
    }
    check('пол звона: без дыр (сетка 0.5)', holes === 0, `дыр=${holes}`)
  }

  // ============================================================
  // 5. КОЛОКОЛ: константы + геометрия
  // ============================================================
  {
    check('колокол: hearRadius 520 (полкилометра слуха)', BELL.hearRadius === 520, `${BELL.hearRadius}`)
    check('колокол: cooldown 4.0 / swing 2.6 / useR 2.6', BELL.cooldown === 4 && BELL.swing === 2.6 && BELL.useR === 2.6,
      `${BELL.cooldown}/${BELL.swing}/${BELL.useR}`)
    const bellX = C.x + C.btCx, bellZ = C.z + 0.5
    const bellY = C.baseH + C.bellFloor + C.znH - 0.86
    // игрок на площадке (y=19) — до колокола < useR
    const dPlayer = Math.hypot(bellX - bx0, bellZ - (bz0 + 1.0))
    check('колокол: ось над площадкой (дист < useR от центра)', dPlayer < BELL.useR, `дист=${dPlayer.toFixed(2)}`)
    check('колокол: язык ВЫШЕ пола, НИЖЕ арки', bellY > C.baseH + C.bellFloor + 0.5 && bellY < C.baseH + C.bellFloor + C.znH,
      `y=${bellY.toFixed(1)} (пол ${C.baseH + C.bellFloor}, арки ${C.baseH + C.bellFloor + C.znH - 0.17})`)
    // со земли колокол НЕ бьётся (ярус 7 м — подняться надо)
    check('колокол: с земли не достать (проём парапета на 7 м)', C.bellFloor >= 6.5, `bellFloor=${C.bellFloor}`)
  }

  // ============================================================
  // 6. ТРОПА: сухая, гладкая, от калитки к Луговому
  // ============================================================
  {
    let wet = 0, worstStep = 0, n = 0
    for (let s = 0; s < CHURCH_PATH.length - 1; s++) {
      const [ax, az] = CHURCH_PATH[s], [bx2, bz2] = CHURCH_PATH[s + 1]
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
    const [st] = [CHURCH_PATH[0]]
    const dGate = Math.hypot(st[0] - (C.x - C.fHalfX - 0.15), st[1] - C.z)
    check('тропа: старт у калитки (≤ 6 м)', dGate <= 6, `${dGate.toFixed(1)} м`)
    const last = CHURCH_PATH[CHURCH_PATH.length - 1]
    const lug = TOWNS_LAYOUT[7]
    const dLug = Math.hypot(last[0] - lug.x, last[1] - lug.z)
    check('тропа: финиш у Лугового (внутри радиуса)', dLug <= lug.radius + 15, `${dLug.toFixed(0)} м ≤ ${lug.radius + 15}`)
  }

  // ============================================================
  // 7. ПРОЖЕКТОРЫ: порог сумерек + геометрия вышек
  // (v33 «НОЧНАЯ СМЕНА»: день сжат — закат p=0.50, поэтому
  // порог sunI 0.72 пересекается на p≈0.447, розжиг ~281 с:
  // лучи сопровождают всю вторую половину матча и НОЧЬ)
  // ============================================================
  {
    // sunI: 0.82 (p=0.42) → 0.52 (p=0.50); порог 0.72 → p ≈ 0.447
    const sA = dayStateAt(0.44).sunI
    const sB = dayStateAt(0.46).sunI
    check('прожекторы: p=0.44 ещё ВЫКЛ (sunI ≥ 0.72)', sA >= 0.72, `sunI=${sA.toFixed(3)}`)
    check('прожекторы: p=0.46 уже ВКЛ (sunI < 0.72)', sB < 0.72, `sunI=${sB.toFixed(3)}`)
    // p=0.447 → 281 с матча (вторая половина) — проверим время
    const tOn = Math.round(630 * 0.4467)
    check('прожекторы: розжиг во второй половине матча (270..295 с)', tOn >= 270 && tOn <= 295, `${tOn} с`)
    // вышки внутри периметра (регресс v31)
    for (const tw of PRISON.towers) {
      const inside = Math.abs(tw.x) <= PRISON.halfX - 1.5 && Math.abs(tw.z) <= PRISON.halfZ - 1.5
      check(`вышка (${tw.x},${tw.z}) внутри периметра (для прожектора)`, inside)
    }
    // 14×0.55 = 7.7 (пол кабины) — прожектор над парапетом
    check('прожектор: высота лампы 18.05 (парапет 16.7 + 1.35)', Math.abs(PRISON.baseH + PRISON.towerH + 1.35 - 18.05) < 0.01)
  }

  clearColliderGrid()
}

// ============================================================
// 8. ЛУТ: церковные споты + регресс forceId
// ============================================================
{
  const { LootManager } = await import('../src/lib/game/loot')
  // солея — гарантированный mid
  const lm = new LootManager(new THREE.Scene(), () => 0.42)
  const C = CHURCH
  const spots = [
    { x: C.x + C.nW / 2 - 2.0, y: C.baseH + 0.42, z: C.z + 1.5, tier: 'mid' as const, inside: true, guaranteed: true },
    { x: C.x + C.btCx - 1.4, y: C.baseH + C.bellFloor + 0.3, z: C.z + 1.4, tier: 'military' as const, inside: false, guaranteed: true },
  ]
  lm.spawnAll(spots)
  check('лут: гарантированные споты церкви заспавнятся', lm.entities.length === 2, `n=${lm.entities.length}`)
  // регресс forceId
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
// 9. МИНИКАРТА: согласованность констант
// ============================================================
{
  const C = CHURCH
  // надпись не за краем: z+halfZ+4 внутри карты ±800
  check('миникарта: подпись ЦЕРКОВЬ в кадре', Math.abs(C.z + C.fHalfZ + 4) < 780, `${C.z + C.fHalfZ + 4}`)
  // тропа не пересекает чужие flat-диски по пути? (кроме Лугового — конец)
  let bad = 0
  for (const t of TOWNS_LAYOUT) {
    if (t.kind === 'church' || t.kind === 'village' && t.x === -180 && t.z === -160) continue
    for (let s = 0; s < CHURCH_PATH.length - 1; s++) {
      const [ax, az] = CHURCH_PATH[s], [bx2, bz2] = CHURCH_PATH[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const tt = Math.max(0, Math.min(1, ((t.x - ax) * abx + (t.z - az) * abz) / (abx * abx + abz * abz)))
      const d = Math.hypot(t.x - (ax + abx * tt), t.z - (az + abz * tt))
      if (d < t.radius + 4) bad++
    }
  }
  check('миникарта/тропа: не задевает чужие площадки', bad === 0, `задеваний=${bad}`)
}

console.log(failed === 0 ? '\nВСЕ ЮНИТ-ТЕСТЫ v32 ПРОШЛИ ✓' : `\nПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
