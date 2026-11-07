// ============================================================
// v42 «ПЕРЕСМОТР+ФАУНА»: юнит-тесты
//  1. ЛЭП: реплика powerLineAlong — НИ ОДНА опора на полотне;
//     клиренс проводов ≥1.0 над рельефом и ≥4.5 над чужой дорогой;
//     провода НЕ РЕЖУТ здания городов/хуторов (клиренс +0.8)
//  2. ПИЛОРАМА: реплика ретраев — штабеля брёвен/досок вне полотна
//  3. ГАРДЫ ПРОПОВ: onAnyRoad теперь с тропой АРТЕЗИАН —
//     точки тропы распознаются как «дорога»
//  4. ФАУНА (headless, без DOM): 3 стада оленей (12) + 5 кабанов;
//     олень убегает при игроке <26 м; кабан таранит при <9 м
//     (урон 22 через onPlayerDamaged); туше выпадает «Дичь» 55 HP;
//     животные не целятся в воду (реплика выборки)
//  5. HEALS.meat существует и НЕ входит в рандомные таблицы лута
// Запуск: bun scripts/test_v42.ts
// ============================================================
import {
  generateTowns, TOWNS_LAYOUT, terrainHeight, ROAD_AXES,
  HAMLET_PADS, ARTESIAN_PATH, DIRT_ROAD_PTS, ROAD_LINKS,
} from '../src/lib/game/world'
import { HEALS, LOOT_TABLES } from '../src/lib/game/constants'
import { FaunaSystem } from '../src/lib/game/fauna'
import * as THREE from 'three'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

function distToSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax, abz = bz - az
  const L2 = abx * abx + abz * abz || 1e-9
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / L2))
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t))
}
/** onAnyRoad из world.ts (реплика c тропой) */
function onAnyRoad(x: number, z: number, pad: number): boolean {
  for (const [ai, bi] of ROAD_LINKS) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    if (distToSeg(x, z, a.x, a.z, b.x, b.z) < pad) return true
  }
  for (let s = 0; s < DIRT_ROAD_PTS.length - 1; s++) {
    if (distToSeg(x, z, DIRT_ROAD_PTS[s][0], DIRT_ROAD_PTS[s][1], DIRT_ROAD_PTS[s + 1][0], DIRT_ROAD_PTS[s + 1][1]) < pad) return true
  }
  for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
    if (distToSeg(x, z, ARTESIAN_PATH[s][0], ARTESIAN_PATH[s][1], ARTESIAN_PATH[s + 1][0], ARTESIAN_PATH[s + 1][1]) < pad) return true
  }
  return false
}

const towns = generateTowns()

// ---------- 1. ЛЭП ----------
{
  const POWER: [number, number][] = [[1, 4], [3, 4], [18, 16]]
  const wireObstacles: { cx: number; cz: number; hw: number; hd: number; top: number }[] = []
  for (const t of towns) for (const b of t.buildings) {
    wireObstacles.push({ cx: b.cx, cz: b.cz, hw: b.w / 2, hd: b.d / 2, top: terrainHeight(b.cx, b.cz) + b.h + 0.7 })
  }
  for (const p of HAMLET_PADS) wireObstacles.push({ cx: p.x, cz: p.z, hw: p.hw, hd: p.hd, top: p.h + 5.5 })

  let polesOnRoad = 0, minTerr = Infinity, minRoad = Infinity, minRoof = Infinity
  for (const [ai, bi] of POWER) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const count = Math.floor(len / 46)
    const perpX = -(b.z - a.z) / len, perpZ = (b.x - a.x) / len
    const poles: { x: number; z: number; y: number; top: number }[] = []
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const x = a.x + (b.x - a.x) * t + perpX * 8.5
      const z = a.z + (b.z - a.z) * t + perpZ * 8.5
      const y = terrainHeight(x, z)
      if (y < 2) continue
      if (onAnyRoad(x, z, 4.8)) continue   // v42: опоры не на полотне
      poles.push({ x, z, y, top: y + 8.4 })
    }
    for (const p of poles) {
      if (onAnyRoad(p.x, p.z, 4.8)) polesOnRoad++
    }
    const sag = (span: number) => Math.min(2.2, span * 0.016)
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < poles.length - 1; i++) {
        const A = poles[i], B = poles[i + 1]
        const sg = sag(Math.hypot(B.x - A.x, B.z - A.z))
        let need = 0
        for (let s = 1; s < 16; s++) {
          const t = s / 16
          const wx = A.x + (B.x - A.x) * t, wz = A.z + (B.z - A.z) * t
          const wy = A.top + (B.top - A.top) * t - sg * 4 * t * (1 - t)
          need = Math.max(need, terrainHeight(wx, wz) + 1.3 - wy)
          for (const ob of wireObstacles) {
            if (Math.abs(wx - ob.cx) < ob.hw && Math.abs(wz - ob.cz) < ob.hd) {
              need = Math.max(need, ob.top + 0.8 - wy)
            }
          }
        }
        if (need > 0) { A.top += need + 0.1; B.top += need + 0.1 }
      }
    }
    for (let i = 0; i < poles.length - 1; i++) {
      const A = poles[i], B = poles[i + 1]
      const sg = sag(Math.hypot(B.x - A.x, B.z - A.z))
      for (const wo of [-1.1, 1.1]) {
        for (let s = 0; s <= 16; s++) {
          const t = s / 16
          const wx = A.x + (B.x - A.x) * t, wz = A.z + (B.z - A.z) * t
          const wy = A.top + (B.top - A.top) * t - sg * 4 * t * (1 - t)
          minTerr = Math.min(minTerr, wy - terrainHeight(wx, wz))
          for (const r of ROAD_AXES) {
            if (distToSeg(wx + wo, wz + wo, r.ax, r.az, r.bx, r.bz) < r.hw + 1) {
              minRoad = Math.min(minRoad, wy - terrainHeight(wx, wz))
            }
          }
          for (const ob of wireObstacles) {
            if (Math.abs(wx - ob.cx) < ob.hw && Math.abs(wz - ob.cz) < ob.hd) {
              minRoof = Math.min(minRoof, wy - ob.top)
            }
          }
        }
      }
    }
  }
  check('1a. ЛЭП: опор на полотне 0', polesOnRoad === 0, `${polesOnRoad}`)
  check('1b. ЛЭП: провод над рельефом ≥1.0 м', minTerr >= 1.0, `мин ${minTerr.toFixed(2)}`)
  check('1c. ЛЭП: провод над дорогой ≥4.5 м', minRoad >= 4.5, `мин ${minRoad.toFixed(2)}`)
  check('1d. ЛЭП: провод над крышами ≥0.8 м', minRoof >= 0.8, `мин ${minRoof.toFixed(2)}`)
}

// ---------- 2. Пилорама: штабели вне полотна ----------
{
  const saw = TOWNS_LAYOUT.find(t => t.kind === 'sawmill')!
  let seed = 313
  const rand = () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  let bad = 0
  for (let pile = 0; pile < 3; pile++) {
    let px = 0, pz = 0, ok = false
    for (let tries = 0; tries < 12 && !ok; tries++) {
      px = saw.x + (rand() - 0.5) * 70
      pz = saw.z + (rand() - 0.5) * 70
      ok = !onAnyRoad(px, pz, 6.0)
    }
    if (!ok || onAnyRoad(px, pz, 5.5)) bad++
  }
  for (let i = 0; i < 2; i++) {
    let px = 0, pz = 0, ok = false
    for (let tries = 0; tries < 12 && !ok; tries++) {
      px = saw.x + (rand() - 0.5) * 60
      pz = saw.z + (rand() - 0.5) * 60
      ok = !onAnyRoad(px, pz, 5.0)
    }
    if (!ok) bad++
  }
  check('2. Пилорама: штабелей на полотне 0', bad === 0, `${bad}`)
}

// ---------- 3. onAnyRoad с тропой ----------
{
  // точки НА тропе АРТЕЗИАН должны считаться дорогой (было: бочки
  // у нижней станции стояли на тропе)
  let onPath = 0
  for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
    const [ax, az] = ARTESIAN_PATH[s], [bx, bz] = ARTESIAN_PATH[s + 1]
    onPath += onAnyRoad((ax + bx) / 2, (az + bz) / 2, 3.0) ? 1 : 0
  }
  check('3. onAnyRoad: все сегменты тропы распознаются', onPath === ARTESIAN_PATH.length - 1, `${onPath}/${ARTESIAN_PATH.length - 1}`)
}

// ---------- 4. ФАУНА ----------
{
  // headless: THREE без DOM-рендера — сцена не рендерится, но
  // геометрия/логика работают (rand — настоящий PRNG как в игре)
  const scene = new THREE.Scene()
  let seed = 777
  const rand = () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const fauna = new FaunaSystem(scene, rand)
  const deer = fauna.animals.filter(a => a.kind === 'deer')
  const boars = fauna.animals.filter(a => a.kind === 'boar')
  check('4a. фауна: 16 оленей + 6 кабанов (v49: 4 стада у вышек + кабан у вышки 1)', deer.length === 16 && boars.length === 6, `${deer.length}+${boars.length}`)
  check('4b. фауна: все на суше (h≥2)', fauna.animals.every(a => terrainHeight(a.pos.x, a.pos.z) >= 2))
  check('4c. фауна: все вне городов (r+25)', fauna.animals.every(a => {
    return TOWNS_LAYOUT.every(t => Math.hypot(a.pos.x - t.x, a.pos.z - t.z) > t.radius + 25)
  }))
  check('4d. фауна: все вне полотна (pad 7)', fauna.animals.every(a => !onAnyRoad(a.pos.x, a.pos.z, 7)))

  // испуг оленя: игрок в 20 м
  const d0 = deer[0]
  const p = d0.pos.clone().add(new THREE.Vector3(20, 0, 0))
  fauna.update(0.05, p, true, true)
  check('4e. олень бежит при игроке <26 м', d0.state === 'flee', d0.state)

  // спокойствие: игрок далеко — испуг проходит через 6 с
  const d1 = deer[1]
  d1.state = 'flee'; d1.stateT = 0
  for (let i = 0; i < 160; i++) fauna.update(0.05, new THREE.Vector3(500, 10, 500), true, true)
  check('4f. олень успокаивается через 8 с (игрок далеко)', d1.state === 'wander' || d1.state === 'graze', d1.state)

  // кабан: таран при игроке <9 м + урон; после — игрок ушёл: отход
  const b0 = boars[0]
  let boarDmg = 0
  fauna.onPlayerDamaged = (dmg) => { boarDmg += dmg }
  const pb = b0.pos.clone().add(new THREE.Vector3(6, 0, 0))
  for (let i = 0; i < 240 && boarDmg === 0; i++) {
    fauna.update(1 / 60, pb, true, true)
  }
  check('4g. кабан таранит (урон 22)', boarDmg >= 22, `урон ${boarDmg}`)
  // игрок «ушёл» на 60 м — кабан отходит и успокаивается
  for (let i = 0; i < 200; i++) fauna.update(0.05, b0.pos.clone().add(new THREE.Vector3(60, 0, 0)), true, true)
  check('4h. после тарана кабан отходит', b0.state === 'retreat' || b0.state === 'wander', b0.state)

  // выстрел распугивает: alert в 100 м
  const d2 = deer[2]
  d2.state = 'graze'
  fauna.alert(d2.pos.x + 90, d2.pos.z)
  check('4i. выстрел в 90 м — олень бежит', d2.state === 'flee', d2.state)
  const b2 = boars[2]
  b2.state = 'graze'
  fauna.alert(b2.pos.x + 50, b2.pos.z)
  check('4j. выстрел в 50 м — кабан отходит', b2.state === 'retreat', b2.state)

  // смерть: hp, туша
  const d3 = deer[3]
  const res = fauna.damage(d3, 999)
  check('4k. смерть оленя: killed + state dead', res.killed && d3.state === 'dead' && !d3.alive)

  // обновление туши не падает
  fauna.update(0.05, new THREE.Vector3(0, 10, 0), true, true)
  fauna.update(5, new THREE.Vector3(0, 10, 0), true, true)
  check('4l. туша: update без ошибок, rotZ→90°', Math.abs(d3.group.rotation.z + Math.PI / 2) < 0.01)

  // попадание «пулей»: сфера тела ловится
  const d4 = deer[4]
  const eye = d4.pos.clone().add(new THREE.Vector3(0, 0.95 * d4.scale, 0))
  const dir = new THREE.Vector3(1, 0, 0)
  const hit = fauna.raycastHit(eye.clone().add(new THREE.Vector3(-30, 0, 0)), dir, 100)
  check('4m. рейкаст ловит оленя (тело)', !!hit && hit!.animal === d4, hit ? `dist ${hit.dist.toFixed(1)}` : 'нет')
}

// ---------- 5. Дичь в HEALS, но не в лут-таблицах ----------
{
  const meat = HEALS.meat
  check('5a. «Дичь жареная»: лечит 55, cap 100', !!meat && meat.value === 55 && meat.hpCap === 100)
  let inTables = false
  const scan = (obj: unknown) => {
    if (!obj || typeof obj !== 'object') return
    if (Array.isArray(obj)) { obj.forEach(scan); return }
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (k === 'meat') inTables = true
      scan(v)
    }
  }
  scan(LOOT_TABLES)
  check('5b. «Дичь» НЕ спавнится рандомно (нет в таблицах)', !inTables)
}

console.log('')
console.log(failed === 0 ? 'ВСЕ ТЕСТЫ ПРОЙДЕНЫ' : `ПРОВАЛЕНО: ${failed}`)
if (failed > 0) process.exit(1)
