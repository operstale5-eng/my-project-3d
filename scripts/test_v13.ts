// ============================================================
// v13 «ЗАРЯ»: юнит-тесты — радиовышка ГОРИЗОНТ (проходимость),
// новые оружия, светошумовая в лут-таблицах, локация на карте.
// Headless, без DOM. Запуск: bun scripts/test_v13.ts
// ============================================================

import * as THREE from 'three'
import { buildColliderGrid, resolveCollisions, floorHeight } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'
import { detectBridges, BRIDGES } from '../src/lib/game/bridges'
import { terrainHeight, TOWNS_LAYOUT, ROAD_LINKS } from '../src/lib/game/world'
import { WEAPONS, LOOT_TABLES } from '../src/lib/game/constants'
import { makeLootItem } from '../src/lib/game/loot'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ============================================================
// 1. НОВОЕ ОРУЖИЕ: С-1897 «ПОЛЕВОЙ» и «ВОРОН» .45
// ============================================================
{
  const s = WEAPONS.s1897
  check('С-1897 «ПОЛЕВОЙ»: помповый дробовик 12к', s.cls === 'shotgun' && s.ammo === '12g')
  check('С-1897: 5 патронов, 9 дробин, медленный темп', s.magSize === 5 && s.pellets === 9 && s.rof >= 0.9,
    `${s.magSize} патр, ${s.pellets} дробин, темп ${s.rof} с`)
  const v = WEAPONS.voron
  check('«ВОРОН» .45: тяжёлый пистолет', v.cls === 'pistol' && v.ammo === '45acp')
  check('«ВОРОН»: мощный (55), 7 патронов', v.damage === 55 && v.magSize === 7,
    `${v.damage} урона, ${v.magSize} патр`)
  // оба должны выпадать из лут-таблиц (С-1897 — common, ВОРОН — mid)
  const hasS = LOOT_TABLES.common.some(e => e.kind === 'weapon' && e.id === 's1897')
  const hasV = LOOT_TABLES.mid.some(e => e.kind === 'weapon' && e.id === 'voron')
  check('С-1897 (common) и ВОРОН (mid) есть в лут-таблицах', hasS && hasV, `С-1897: ${hasS}, ВОРОН: ${hasV}`)
}

// ============================================================
// 2. «ЗАРЯ» в лут-таблицах и генераторе лута
// ============================================================
{
  const tiersWithFlash = (['common', 'mid', 'military'] as const).filter(t =>
    LOOT_TABLES[t].some(e => e.kind === 'flash'))
  check('«ЗАРЯ» выпадает во всех трёх тирах', tiersWithFlash.length === 3, tiersWithFlash.join(','))
  // генератор: за 200 бросков common должна хоть раз выпасть «ЗАРЯ»
  let flashDrops = 0
  let seed = 42
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  for (let i = 0; i < 200; i++) {
    const item = makeLootItem('common', rand)
    if (item.kind === 'flash') flashDrops++
  }
  check('makeLootItem выдаёт «ЗАРЯ» (200 бросков)', flashDrops >= 3, `выпало ${flashDrops}`)
}

// ============================================================
// 3. ЛОКАЦИЯ «РАДИОСТАНЦИЯ „ГОРИЗОНТ“» на карте
// ============================================================
{
  const radio = TOWNS_LAYOUT.find(t => t.kind === 'radio')
  check('локация ГОРИЗОНТ в TOWNS_LAYOUT', !!radio, radio ? `${radio.name} (${radio.x}, ${radio.z})` : '')
  check('ГОРИЗОНТ — военный тир лута', radio?.tier === 'military')
  check('ГОРИЗОНТ: площадка выровнена (flat 85)', radio?.flat === 85)
  const h = terrainHeight(radio!.x, radio!.z)
  check('рельеф под вышкой ровный ~20.5', Math.abs(h - 20.5) < 0.6, `h=${h.toFixed(2)}`)
  // дорога Р-13 к Центральному
  const hasRoad = ROAD_LINKS.some(([a, b]) => (a === 11 && b === 4) || (a === 4 && b === 11))
  check('дорога Р-13 ГОРИЗОНТ → ЦЕНТРАЛЬНЫЙ', hasRoad)
  // путь не пересекает воду (мост не нужен)
  detectBridges()
  const radioBridge = BRIDGES.filter(b => b.route === 'Р-13')
  check('Р-13 сухая — мост не строится', radioBridge.length === 0)
  // холм: верхняя площадка (30.98) выше любой городской площадки
  const maxTownH = Math.max(...TOWNS_LAYOUT.map(t => t.baseH))
  check('верх вышки (≈30.98) выше любой городской площадки', h + 10.48 > maxTownH + 2,
    `верх ${ (h + 10.48).toFixed(1)} против макс города ${maxTownH}`)
}

// ============================================================
// 4. ВЫШКА: коллайдеры как в world.ts — проверка ПОЛНОГО подъёма
//    (марш 1 → L1 → вынос → марш 2 → L2) без дыр и без «стен»
// ============================================================
{
  const radio = TOWNS_LAYOUT.find(t => t.kind === 'radio')!
  const tx = radio.x, tz = radio.z
  const by = terrainHeight(tx, tz)
  const L1Z = tz, L2Z = tz - 7.9
  const PLAT = 4.6
  const C: Collider[] = []

  // площадки
  C.push({ kind: 'box', cx: tx, cz: L1Z, y0: by + 4.94, y1: by + 5.24, hx: PLAT / 2, hz: PLAT / 2 })
  C.push({ kind: 'box', cx: tx, cz: L2Z, y0: by + 10.18, y1: by + 10.48, hx: PLAT / 2, hz: PLAT / 2 })
  // ноги
  for (const [ox, oz] of [[-1.7, -10.1], [1.7, -10.1], [-1.7, 2.1], [1.7, 2.1]] as [number, number][]) {
    C.push({ kind: 'cylinder', cx: tx + ox, cz: tz + oz, y0: by, y1: by + 10.6, r: 0.22 })
  }
  // перила
  const rail = (cz: number, x0: number, x1: number, topY: number) =>
    C.push({ kind: 'box', cx: tx + (x0 + x1) / 2, cz, y0: topY, y1: topY + 1.0, hx: (x1 - x0) / 2, hz: 0.04 })
  rail(L1Z + PLAT / 2 - 0.06, -2.3, 2.3, by + 5.24)
  rail(L1Z - PLAT / 2 + 0.06, -2.0, 2.3, by + 5.24)
  rail(L2Z + PLAT / 2 - 0.06, -2.3, 2.3, by + 10.48)
  rail(L2Z - PLAT / 2 + 0.06, -2.3, 2.3, by + 10.48)
  // марши (как addStairs 'n': шаг 0.5 м к северу, подъём 0.32)
  const addStairsN = (x: number, z: number, baseY: number, steps: number) => {
    for (let i = 0; i < steps; i++) {
      C.push({ kind: 'box', cx: x, cz: z - 0.25 - i * 0.5, y0: baseY + 0.32 * i, y1: baseY + 0.32 * (i + 1), hx: 0.575, hz: 0.25 })
    }
  }
  addStairsN(tx + 2.6, tz + 5.8, by, 16)
  addStairsN(tx - 2.6, tz - 2.05, by + 5.24, 16)
  // посадочный вынос L1 (северо-запад)
  C.push({ kind: 'box', cx: tx - 2.2, cz: tz - 2.0, y0: by + 4.92, y1: by + 5.22, hx: 0.8, hz: 0.8 })
  // тарелки и генератор
  C.push({ kind: 'cylinder', cx: tx - 9, cz: tz + 6, y0: terrainHeight(tx - 9, tz + 6), y1: terrainHeight(tx - 9, tz + 6) + 3.4, r: 1.7 })
  C.push({ kind: 'cylinder', cx: tx + 10, cz: tz + 9, y0: terrainHeight(tx + 10, tz + 9), y1: terrainHeight(tx + 10, tz + 9) + 3.4, r: 1.7 })
  C.push({ kind: 'box', cx: tx - 8, cz: tz - 4, y0: terrainHeight(tx - 8, tz - 4), y1: terrainHeight(tx - 8, tz - 4) + 1.5, hx: 1.2, hz: 0.65 })

  buildColliderGrid(C)

  // --- 4.1 цепочка полов по всему маршруту подъёма ---
  const path: [number, number, number, string][] = [
    [tx + 2.6, tz + 5.5, by, 'низ марша 1'],
    [tx + 2.6, tz + 3.0, by + 0.32 * 6, 'середина марша 1'],
    [tx + 2.6, tz + 0.5, by + 0.32 * 11, 'верх марша 1'],
    [tx + 2.0, L1Z, by + 5.24, 'площадка L1'],
    [tx - 0.5, L1Z, by + 5.24, 'центр L1'],
    [tx - 2.2, tz - 2.0, by + 5.22, 'вынос (вход на марш 2)'],
    [tx - 2.6, tz - 2.8, by + 5.56, 'низ марша 2'],
    [tx - 2.6, tz - 4.5, by + 6.6, 'середина марша 2'],
    [tx - 2.6, tz - 7.0, by + 8.2, 'верхняя часть марша 2'],
    [tx - 2.6, tz - 9.8, by + 10.36, 'верх марша 2'],
    [tx, L2Z, by + 10.48, 'площадка L2 (верха)'],
  ]
  let holes = 0
  for (const [x, z, wantY, label] of path) {
    const fy = floorHeight(x, z, wantY + 0.1)
    const ok = fy >= wantY - 0.35 && fy <= wantY + 0.5
    if (!ok) holes++
    check(`пол на «${label}»`, ok, `ожидали ≈${wantY.toFixed(2)}, floor=${fy.toFixed(2)}`)
  }
  check('ИТОГ: маршрут подъёма без дыр', holes === 0, `дыр: ${holes}`)

  // --- 4.2 нет «выбрасываний»: игрок стоит на каждом участке,
  //        коллизии не телепортируют его вбок ---
  let maxPush = 0
  for (const [x, z, y] of path.map(p => [p[0], p[1], p[2]] as [number, number, number])) {
    const pos = new THREE.Vector3(x, y, z)
    const before = pos.clone()
    resolveCollisions(pos, 0.4, 1.8, y)
    const push = Math.hypot(pos.x - before.x, pos.z - before.z)
    maxPush = Math.max(maxPush, push)
  }
  check('коллизии не выбрасывают игрока (≤0.35 м)', maxPush <= 0.35, `макс сдвиг ${maxPush.toFixed(2)} м`)

  // --- 4.3 под плитой L2 на марше 2 голова не «протыкает» плиту:
  //        на худшей точке (z≈42.5, ноги 29.4) толчок мал ---
  {
    const pos = new THREE.Vector3(tx - 2.45, by + 8.9, tz - 7.5)
    const before = pos.clone()
    resolveCollisions(pos, 0.4, 1.8, by + 8.9)
    const push = Math.hypot(pos.x - before.x, pos.z - before.z)
    check('под навесом L2 не выталкивает с лестницы', push <= 0.3, `сдвиг ${push.toFixed(2)} м`)
  }

  // --- 4.4 с верхней площадки виден холм выше Центрального ---
  check('L2 на высоте ~10.5 м над землёй', Math.abs(floorHeight(tx, L2Z, by + 11) - (by + 10.48)) < 0.05)
}

// ============================================================
// 5. Пул оружия ботов: новое оружие в руках у ботов
//    (реплика распределения из bots.ts)
// ============================================================
{
  const weaponPool = ['p92', 's686', 'uzi', 'voron', 'ump', 'akm', 'm416', 's1897', 'sks', 'kar98', 'rpk', 'vss']
  const allKnown = weaponPool.every(id => !!WEAPONS[id])
  check('пул оружия ботов валиден (вкл. ВОРОН и С-1897)', allKnown)
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ v13 ПРОШЛИ ✓' : `\n✗ ПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
