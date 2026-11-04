// ============================================================
// v31 «ЗАСОВ»: юнит-тесты ТЮРЬМЫ «ЮЖНАЯ» и АРБАЛЕТА «ЕГЕРЬ».
// Headless, без DOM. Запуск: bun scripts/test_v31.ts
//
// Проверяет:
//  1. ПЛАТО: площадка 9 м ровная, сухая, бленд без обрывов
//  2. ПЕРИМЕТР: коллайдеры стен держат лучи со всех 4 сторон,
//     ворота — единственный проход (ширина 7.4 ≥ полотно Р-20)
//  3. ВЫШКИ: 4 лестницы — подъём 14×0.55 без провалов, выход
//     на платформу 7.86; пол платформы без дыр
//  4. Р-20: связь в ROAD_LINKS, вся трасса по суше, макроуклон
//     ≤ 40%, концы на площадках 6.5 / 9
//  5. КОРПУС КАМЕР: проход через северную дверь в коридор и
//     до торцевых дверей; решётки держат луч, проём камеры открыт
//  6. АРБАЛЕТ: константы (72/×2.2/1 болт/2.4 с/62 м/с), боезапас
//     'bolt', военный лут-тир, 3D-модель (габарит, дуга шире
//     ствола, БЕЗ вспышки), звук — класс crossbow
//  7. ЛУТ АРСЕНАЛА: forceId арбалет/болты + регресс v25/v26/v30
//  8. МИНИКАРТА-СЛОЙ: константы согласованы (ворота ≥ 7 м,
//     вышки внутри периметра, плац внутри)
// ============================================================

import * as THREE from 'three'
import { WEAPONS, LOOT_TABLES, AMMO_NAMES, AMMO_PACKS, AMMO_COLORS } from '../src/lib/game/constants'
import { terrainHeight, isWater, TOWNS_LAYOUT, ROAD_LINKS, PRISON } from '../src/lib/game/world'
import { buildWeaponModel, weaponLength, ATT_ANCHORS } from '../src/lib/game/weapons3d'
import { buildColliderGrid, resolveCollisions, floorHeight, raycastColliders, clearColliderGrid } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'
import { roadSurfaceY, detectBridges } from '../src/lib/game/bridges'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

detectBridges()

// ============================================================
// 1. ПЛАТО ТЮРЬМЫ
// ============================================================
{
  const P = PRISON
  check('плато: центр h=9', Math.abs(terrainHeight(P.x, P.z) - P.baseH) < 0.05,
    `h=${terrainHeight(P.x, P.z).toFixed(2)}`)
  // ровная зона: 16 углов, r 8..80 (периметр 41.7 + запас)
  let worst = 0
  for (let i = 0; i < 16; i++) {
    for (let r = 8; r <= 80; r += 7) {
      const h = terrainHeight(P.x + Math.cos(i / 16 * Math.PI * 2) * r, P.z + Math.sin(i / 16 * Math.PI * 2) * r)
      worst = Math.max(worst, Math.abs(h - P.baseH))
    }
  }
  check('плато ровное (16 углов, r 8..80, |h−9| < 0.4)', worst < 0.4, `макс.δ=${worst.toFixed(3)}`)
  // сухо в 85 м — весь диск флаттена (92) с блендом; море
  // начинается за ним (южный берег — тюрьма НА МЫСУ, намеренно)
  let wet = 0
  for (let i = 0; i < 12; i++) {
    if (isWater(P.x + Math.cos(i / 12 * Math.PI * 2) * 85, P.z + Math.sin(i / 12 * Math.PI * 2) * 85)) wet++
  }
  check('плато сухое в 85 м (весь диск флаттена)', wet === 0, `мокрых=${wet}`)
  // бленд без обрывов: радиальные лучи 2 м — только по суше
  let worstStep = 0
  for (let i = 0; i < 16; i++) {
    const dx = Math.cos(i / 16 * Math.PI * 2), dz = Math.sin(i / 16 * Math.PI * 2)
    let prev = terrainHeight(P.x, P.z)
    for (let r = 2; r <= 110; r += 2) {
      const h = terrainHeight(P.x + dx * r, P.z + dz * r)
      if (h < 0.5 || prev < 0.5) { prev = h; continue }
      worstStep = Math.max(worstStep, Math.abs(h - prev))
      prev = h
    }
  }
  check('бленд плато: без обрывов (|Δh| ≤ 2.0)', worstStep <= 2.0, `макс.δ=${worstStep.toFixed(2)}`)
  const t20 = TOWNS_LAYOUT[19]
  check('TOWNS_LAYOUT[19]: ТЮРЬМА, prison, military', !!t20 && t20.kind === 'prison' && t20.tier === 'military' && t20.name.includes('ТЮРЬМА'),
    t20?.name ?? '—')
  // flat-диски разъезда и тюрьмы не пересекаются (95+92=187 ≤ 190)
  const raz = TOWNS_LAYOUT[14]
  const dCenters = Math.hypot(raz.x - t20.x, raz.z - t20.z)
  check('flat-диски: разъезд (95) и тюрьма (92) не пересекаются', dCenters >= raz.flat + t20.flat,
    `${dCenters.toFixed(0)} ≥ ${raz.flat + t20.flat}`)
}

// ============================================================
// 2+3+5. КОЛЛАЙДЕРЫ 1:1со строителем: стены, вышки, камерный корпус
// ============================================================
{
  const P = PRISON
  const gy = P.baseH
  const colliders: Collider[] = []
  const W = (dx: number, dz: number) => [P.x + dx, P.z + dz] as [number, number]

  // --- периметр (как в строителе) ---
  const H = P.wallH, T = P.wallT
  const segs: [number, number, number, number][] = [
    [-(P.halfX - P.gateW / 2) / 2 - P.gateW / 2, -P.halfZ, P.halfX - P.gateW / 2, 0],
    [(P.halfX - P.gateW / 2) / 2 + P.gateW / 2, -P.halfZ, P.halfX - P.gateW / 2, 0],
    [0, P.halfZ, P.halfX * 2, 0],
    [-P.halfX, 0, 0, P.halfZ * 2 - T * 2],
    [P.halfX, 0, 0, P.halfZ * 2 - T * 2],
  ]
  for (const [lx, lz, sw, sd] of segs) {
    const [wx, wz] = W(lx, lz)
    colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy, y1: gy + H, hx: sw ? sw / 2 : T / 2, hz: sd ? sd / 2 : T / 2 })
  }
  // --- вышки: платформы + лестницы (как в строителе) ---
  for (const tw of P.towers) {
    const [tx, tz] = W(tw.x, tw.z)
    const th = P.towerH
    colliders.push({ kind: 'box', cx: tx, cz: tz, y0: gy + th, y1: gy + th + 0.16, hx: 1.8, hz: 1.8 })
    // парапет
    for (const [px2, pz2, pw, pd] of [
      [0, -1.62, 3.6, 0.14], [0, 1.62, 3.6, 0.14], [-1.62, 0, 0.14, 3.6], [1.62, 0, 0.14, 3.6],
    ] as [number, number, number, number][]) {
      colliders.push({ kind: 'box', cx: tx + px2, cz: tz + pz2, y0: gy + th + 0.16, y1: gy + th + 1.1, hx: pw / 2, hz: pd / 2 })
    }
    // лестница
    const ux = Math.cos(tw.stairA), uz = Math.sin(tw.stairA)
    const runLen = P.stairSteps * P.stairRun
    for (let i = 0; i < P.stairSteps; i++) {
      const d = 1.9 + runLen - (i + 0.5) * P.stairRun
      const sx = tx + ux * d, sz = tz + uz * d
      const y1 = gy + (i + 1) * P.stairRise
      colliders.push({ kind: 'box', cx: sx, cz: sz, y0: y1 - P.stairRise, y1, hx: ux !== 0 ? 0.23 : 0.52, hz: ux !== 0 ? 0.52 : 0.23 })
    }
  }
  // --- корпус камер (как в строителе) ---
  const [bx, bz] = W(P.blkX, P.blkZ)
  const BW = P.blkW, BD = P.blkD, BH = P.blkH
  const halfD = BD / 2
  {
    // северная стена: 2 сегмента + перемычка
    for (const [xa, xb] of [[-(BW / 2), -1.05], [1.05, BW / 2]] as [number, number][]) {
      colliders.push({ kind: 'box', cx: bx + (xa + xb) / 2, cz: bz - halfD, y0: gy, y1: gy + BH, hx: (xb - xa) / 2, hz: 0.2 })
    }
    colliders.push({ kind: 'box', cx: bx, cz: bz - halfD, y0: gy + 2.2, y1: gy + BH, hx: 1.05, hz: 0.2 })
    // южная
    colliders.push({ kind: 'box', cx: bx, cz: bz + halfD, y0: gy, y1: gy + BH, hx: BW / 2, hz: 0.2 })
    // торцы с дверями
    for (const side of [-1, 1]) {
      const ex = bx + side * BW / 2
      for (const [za, zb] of [[-halfD, -0.8], [0.8, halfD]] as [number, number][]) {
        colliders.push({ kind: 'box', cx: ex, cz: bz + (za + zb) / 2, y0: gy, y1: gy + BH, hx: 0.2, hz: (zb - za) / 2 })
      }
      colliders.push({ kind: 'box', cx: ex, cz: bz, y0: gy + 2.2, y1: gy + BH, hx: 0.2, hz: 0.8 })
    }
    // камеры: решётки (со проёмом-дверью), разделители
    const cellW = BW / P.cellsN
    const corrHalf = 0.95
    for (let c = 0; c < P.cellsN; c++) {
      for (const sideN of [-1, 1]) {
        const faceZ = bz + sideN * corrHalf
        if (c > 0) {
          const dxw = bx - BW / 2 + c * cellW
          colliders.push({ kind: 'box', cx: dxw, cz: bz + sideN * (corrHalf + halfD) / 2, y0: gy, y1: gy + BH - 0.3, hx: 0.14, hz: (halfD - corrHalf) / 2 })
        }
        const cx2 = bx - BW / 2 + c * cellW + cellW / 2
        const doorHalf = 0.45
        const doorShift = sideN === -1 ? -0.6 : 0.6
        for (const [xa, xb2] of [
          [cx2 - cellW / 2 + 0.14, cx2 + doorShift - doorHalf],
          [cx2 + doorShift + doorHalf, cx2 + cellW / 2 - 0.14],
        ] as [number, number][]) {
          if (xb2 - xa < 0.05) continue
          colliders.push({ kind: 'box', cx: (xa + xb2) / 2, cz: faceZ, y0: gy, y1: gy + 0.55, hx: (xb2 - xa) / 2, hz: 0.11 })
          colliders.push({ kind: 'box', cx: (xa + xb2) / 2, cz: faceZ, y0: gy, y1: gy + BH - 0.3, hx: (xb2 - xa) / 2, hz: 0.08 })
        }
      }
    }
  }
  buildColliderGrid(colliders)

  // ---- 2. ПЕРИМЕТР: лучи ----
  const yMid = gy + 1.5
  const hits = (ox: number, oz: number, dx: number, dz: number, dist: number) => {
    const hit = raycastColliders(new THREE.Vector3(ox, yMid, oz), new THREE.Vector3(dx, 0, dz), dist)
    return hit ? hit.dist : Infinity
  }
  check('стена С: блокирует луч (x=-90, снаружи на юг)', hits(P.x - 30, P.z - 40, 0, 1, 60) < 60,
    `дист=${hits(P.x - 30, P.z - 40, 0, 1, 60) === Infinity ? '∞' : hits(P.x - 30, P.z - 40, 0, 1, 60).toFixed(1)}`)
  check('стена С: блокирует луч (x=-30)', hits(P.x + 30, P.z - 40, 0, 1, 60) < 60)
  check('стена Ю: блокирует луч', hits(P.x, P.z + 40, 0, -1, 60) < 60)
  check('стена З: блокирует луч', hits(P.x - 50, P.z, 1, 0, 60) < 60)
  check('стена В: блокирует луч', hits(P.x + 50, P.z, -1, 0, 60) < 60)
  const gatePass = hits(P.x, P.z - 40, 0, 1, 20)
  check('ВОРОТА: луч по оси Р-20 входит внутрь (проход чист)', gatePass === Infinity, 'сквозь проём 7.4 м')
  check('ворота: ширина 7.4 ≥ полотно дороги 7 м', P.gateW >= 7, `${P.gateW} м`)

  // ---- 3. ВЫШКИ: подъём по лестницам ----
  let allOK = true, worstStep = 0, reachOK = true
  for (const tw of P.towers) {
    const [tx, tz] = W(tw.x, tw.z)
    const ux = Math.cos(tw.stairA), uz = Math.sin(tw.stairA)
    const runLen = P.stairSteps * P.stairRun
    // старт у нижней ступени
    const d0 = 1.9 + runLen - 0.5 * P.stairRun
    const pos = new THREE.Vector3(tx + ux * d0, gy, tz + uz * d0)
    let stuck = false
    for (let i = 0; i < P.stairSteps; i++) {
      const d = 1.9 + runLen - (i + 0.5) * P.stairRun
      pos.x = tx + ux * d
      pos.z = tz + uz * d
      const fy = floorHeight(pos.x, pos.z, pos.y)
      const dy = fy - pos.y
      if (dy > 0.7 || dy < -1.2) { stuck = true; break }
      worstStep = Math.max(worstStep, Math.abs(dy))
      pos.y = fy
      resolveCollisions(pos, 0.4, 1.8, pos.y)
    }
    if (stuck) allOK = false
    // выход на платформу: шаг с последней ступени (7.7) на палубу (7.86)
    pos.x = tx; pos.z = tz
    const fy = floorHeight(pos.x, pos.z, pos.y)
    if (Math.abs(fy - (gy + P.towerH + 0.16)) > 0.3) reachOK = false
    // палуба без дыр: 8 точек
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2
      const f = floorHeight(tx + Math.cos(a) * 1.2, tz + Math.sin(a) * 1.2, gy + P.towerH)
      if (f < gy + P.towerH - 0.05) reachOK = false
    }
  }
  check('вышки: 4 лестницы без застреваний', allOK)
  check('вышки: шаг ≤ 0.7 на ступень', worstStep <= 0.7, `макс.δ=${worstStep.toFixed(2)}`)
  check('вышки: выход на палубу 7.86, пол без дыр', reachOK)

  // ---- 5. КОРПУС КАМЕР: проходы ----
  // северная дверь → коридор → восточная торцевая дверь
  const walk = (from: THREE.Vector3, to: THREE.Vector3) => {
    const len = from.distanceTo(to)
    const n = Math.max(2, Math.ceil(len / 0.5))
    const pos = from.clone()
    for (let i = 1; i <= n; i++) {
      pos.lerpVectors(from, to, i / n)
      const fy = floorHeight(pos.x, pos.z, pos.y)
      if (fy - pos.y > 0.7 || fy < gy - 0.5) return false
      pos.y = fy
      resolveCollisions(pos, 0.4, 1.8, pos.y)
    }
    return Math.hypot(pos.x - to.x, pos.z - to.z) < 1.2
  }
  const [nbx, nbz] = W(P.blkX, P.blkZ - halfD - 1.5)
  check('камеры: вход через северную дверь в коридор', walk(new THREE.Vector3(nbx, gy, nbz), new THREE.Vector3(bx, gy, bz)))
  check('камеры: коридор до восточной торцевой двери', walk(new THREE.Vector3(bx, gy, bz), new THREE.Vector3(bx + BW / 2 + 1.5, gy, bz)))
  check('камеры: коридор до западной торцевой двери', walk(new THREE.Vector3(bx, gy, bz), new THREE.Vector3(bx - BW / 2 - 1.5, gy, bz)))
  // решётка держит луч из коридора в камеру (целимся в СЕГМЕНТ
  // решётки — между проёмами, не в дверной зазор)
  {
    const cellW = BW / P.cellsN
    const c = 1, sideN = -1
    const cx2 = bx - BW / 2 + c * cellW + cellW / 2
    const barred = raycastColliders(new THREE.Vector3(cx2 - 1.8, gy + 1.4, bz), new THREE.Vector3(0, 0, -1), 4)
    check('решётки: луч в камеру блокирован (стена решётки)', !!barred && barred.dist < 4, barred ? `дист=${barred.dist.toFixed(2)}` : 'проскочил')
    // проём-дверь камеры: проход внутрь
    const doorShift = -0.6
    const inX = cx2 + doorShift
    const inside = new THREE.Vector3(inX, gy, bz - halfD + 1.6)
    check('решётки: проём камеры проходной (дверь 0.9)', walk(new THREE.Vector3(inX, gy, bz), inside))
  }
  clearColliderGrid()
}

// ============================================================
// 4. ДОРОГА Р-20 (Тюрьма ↔ Разъезд)
// ============================================================
{
  const link = ROAD_LINKS.find(([ai, bi]) => (ai === 19 && bi === 14) || (ai === 14 && bi === 19))
  check('Р-20: связь Тюрьма(19) ↔ Разъезд(14) в ROAD_LINKS', !!link)
  if (link) {
    const a = TOWNS_LAYOUT[link[0]], b = TOWNS_LAYOUT[link[1]]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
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
    check('Р-20: макроуклон ≤ 40%', worstMacro <= 40, `макс=${worstMacro.toFixed(0)}%`)
    check('Р-20: вся трасса по суше (мостов не нужно)', waterPairs === 0, `водных пар=${waterPairs}`)
    const hA = terrainHeight(a.x, a.z), hB = terrainHeight(b.x, b.z)
    check('Р-20: конец Тюрьма на плато 9', Math.abs(hA - 9) < 0.3, `h=${hA.toFixed(1)}`)
    check('Р-20: конец Разъезд на площадке 6.5', Math.abs(hB - 6.5) < 0.3, `h=${hB.toFixed(1)}`)
    // трасса приходит строго с севера (та же долгота) → в ворота
    check('Р-20: ось ворот = долгота тюрьмы (въезд по центру)', Math.abs(a.x - b.x) < 1e-6, `Δx=${Math.abs(a.x - b.x).toFixed(2)}`)
  }
}

// ============================================================
// 6. АРБАЛЕТ «ЕГЕРЬ»
// ============================================================
{
  const w = WEAPONS.crossbow
  check('арбалет: определён (id/класс/болты)', !!w && w.cls === 'crossbow' && w.ammo === 'bolt')
  check('арбалет: 1 болт, цикл 1.15 с, перезарядка 2.4 с', w.magSize === 1 && Math.abs(w.rof - 1.15) < 1e-9 && Math.abs(w.reloadTime - 2.4) < 1e-9,
    `mag=${w.magSize}, rof=${w.rof}, reload=${w.reloadTime}`)
  check('арбалет: урон 72 / ×2.2 / скорость 62', w.damage === 72 && w.headMul === 2.2 && w.bulletSpeed === 62)
  check('арбалет: тир military (арсенал)', w.tier === 'military')
  check('арбалет: НЕ «silenced»-флаг — тихость через hearRadius 24', !w.silenced)
  // боезапас
  check('болты: AMMO_NAMES/AMMO_COLORS/AMMO_PACKS', AMMO_NAMES['bolt']?.includes('Болт') && !!AMMO_COLORS['bolt'] && AMMO_PACKS['bolt'][0] === 3 && AMMO_PACKS['bolt'][1] === 8)
  // баланс: залп слабее снайперки, тише всего арсенала
  check('арбалет: 72 < АВМ 105 (не перекрывает снайперки)', w.damage < WEAPONS.awm.damage)
  // военный лут
  const mil = LOOT_TABLES.military
  check('лут: «ЕГЕРЬ» в военном тире (w3)', mil.some(e => e.kind === 'weapon' && e.id === 'crossbow' && e.weight === 3))
  check('лут: болты в военном тире (w6)', mil.some(e => e.kind === 'ammo' && e.id === 'bolt' && e.weight === 6))
  // 3D-модель
  const model = buildWeaponModel('crossbow')
  check('модель: строится, длина ≈ 0.99', Math.abs(weaponLength('crossbow') - 0.99) < 0.01,
    `L=${weaponLength('crossbow')}`)
  const flash = model.getObjectByName('flash')
  check('модель: БЕЗ вспышки (тетива, не порох)', !(flash instanceof THREE.Mesh))
  const anchor = ATT_ANCHORS.crossbow
  check('модель: якоря модулей заданы', !!anchor && anchor.muzzleZ < -0.4)
  // габарит: дуга ШИРЕ ствола (силуэт читается) + длина по Z
  const bbox = new THREE.Box3().setFromObject(model)
  const size = new THREE.Vector3(); bbox.getSize(size)
  check('модель: дуга шире ложи (X ≥ 0.6)', size.x >= 0.6, `X=${size.x.toFixed(2)}`)
  check('модель: габарит Z ≈ 1.0 (как карабин)', size.z > 0.85 && size.z < 1.15, `Z=${size.z.toFixed(2)}`)
  // звук: класс crossbow (не default)
  const audioSrc = (await import('node:fs')).readFileSync(
    (await import('node:path')).join(import.meta.url.replace('file://', ''), '..', '..', 'src', 'lib', 'game', 'audio.ts'), 'utf8')
  check('звук: класс crossbow в gunshot (тук тетивы)', audioSrc.includes("case 'crossbow'"))
}

// ============================================================
// 7. ЛУТ АРСЕНАЛА (forceId — как v25/v26/v30 + новое: патроны)
// ============================================================
{
  const { LootManager } = await import('../src/lib/game/loot')
  const lm = new LootManager(new THREE.Scene(), () => 0.42)
  lm.spawnAll([{ x: 0, y: 5, z: 0, tier: 'military', inside: true, guaranteed: true, forceId: 'crossbow' }])
  check('forceId: АРБАЛЕТ заспавнен на стойке арсенала (kind weapon)',
    lm.entities.length === 1 && lm.entities[0]?.item.kind === 'weapon' && lm.entities[0]?.item.id === 'crossbow',
    `n=${lm.entities.length}, id=${lm.entities[0]?.item.id}`)
  const lm2 = new LootManager(new THREE.Scene(), () => 0.42)
  lm2.spawnAll([{ x: 0, y: 5, z: 0, tier: 'military', inside: true, guaranteed: true, forceId: 'bolt' }])
  const boltEnt = lm2.entities[0]?.item
  check('forceId: БОЛТЫ на верстаке (kind ammo, полная пачка 8)',
    lm2.entities.length === 1 && boltEnt?.kind === 'ammo' && boltEnt?.id === 'bolt' && boltEnt?.amount === 8,
    `n=${lm2.entities.length}, amount=${boltEnt?.amount}`)
  // регресс: старые forceId работают
  const lm3 = new LootManager(new THREE.Scene(), () => 0.42)
  lm3.spawnAll([{ x: 0, y: 5, z: 0, tier: 'mid', inside: true, guaranteed: true, forceId: 'saiga12' }])
  check('регресс: forceId «ВИХРЬ» (v30) работает', lm3.entities.length === 1 && lm3.entities[0]?.item.id === 'saiga12')
  const lm4 = new LootManager(new THREE.Scene(), () => 0.42)
  lm4.spawnAll([{ x: 0, y: 5, z: 0, tier: 'mid', inside: true, guaranteed: true, forceId: 'binoc' }])
  check('регресс: forceId бинокль (v25) работает', lm4.entities.length === 1 && lm4.entities[0]?.item.id === 'binoc')
}

// ============================================================
// 8. СОГЛАСОВАННОСТЬ КОНСТАНТ
// ============================================================
{
  const P = PRISON
  // вышки внутри периметра (кабина 3.6 + запас до стены)
  let inside = true
  for (const tw of P.towers) {
    if (Math.abs(tw.x) + 1.8 > P.halfX - 0.5 || Math.abs(tw.z) + 1.8 > P.halfZ - 0.5) inside = false
  }
  check('вышки: все 4 внутри периметра', inside)
  // лестницы не выходят за периметр и не пересекают корпус
  let stairsIn = true
  for (const tw of P.towers) {
    const ux = Math.cos(tw.stairA), uz = Math.sin(tw.stairA)
    const baseD = 1.9 + P.stairSteps * P.stairRun + 0.3
    const bx2 = tw.x + ux * baseD, bz2 = tw.z + uz * baseD
    if (Math.abs(bx2) > P.halfX - 1 || Math.abs(bz2) > P.halfZ - 1) stairsIn = false
    // корпус камер: южная половина z 9.5..18.5 — лестницы СВ/ЮЗ вдоль z=±22... 
    if (bz2 > P.blkZ - P.blkD / 2 - 1 && bz2 < P.blkZ + P.blkD / 2 + 1 && Math.abs(bx2 - P.blkX) < P.blkW / 2 + 1) stairsIn = false
  }
  check('лестницы: основания внутри периметра, не в корпусе', stairsIn)
  check('константы: 14 × 0.55 = 7.7 (пол кабины)', Math.abs(P.stairSteps * P.stairRise - 7.7) < 1e-9)
  // арсенал/столовая/КПП не пересекаются с корпусом и друг с другом
  const rects: [string, number, number, number, number][] = [
    ['корпус', P.blkX, P.blkZ, P.blkW, P.blkD],
    ['столовая', P.cantX, P.cantZ, P.cantW, P.cantD],
    ['арсенал', P.armX, P.armZ, P.armW, P.armD],
    ['КПП', P.kppX, P.kppZ, P.kppW, P.kppD],
  ]
  let noOverlap = true
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const [, x1, z1, w1, d1] = rects[i]
      const [, x2, z2, w2, d2] = rects[j]
      if (Math.abs(x1 - x2) < (w1 + w2) / 2 + 1.5 && Math.abs(z1 - z2) < (d1 + d2) / 2 + 1.5) noOverlap = false
    }
  }
  check('здания: корпус/столовая/арсенал/КПП не пересекаются', noOverlap)
  // все здания внутри периметра
  let bldIn = true
  for (const [, x, z, w, d] of rects) {
    if (Math.abs(x) + w / 2 > P.halfX - 1.5 || Math.abs(z) + d / 2 > P.halfZ - 1.5) bldIn = false
  }
  check('здания: все внутри периметра', bldIn)
  // КПП у ворот (север, восточнее проёма)
  check('КПП: у северной стены, восточнее ворот', P.kppZ + P.kppD / 2 < -P.halfZ + 8 && P.kppX - P.kppW / 2 > P.gateW / 2 + 0.5)
}

console.log(failed === 0 ? '\nВСЕ ЮНИТ-ТЕСТЫ v31 ПРОШЛИ ✓' : `\n✗ ПРОВАЛОВ: ${failed}`)
process.exit(failed > 0 ? 1 : 0)
