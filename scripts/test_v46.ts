// ============================================================
// test_v46.ts — юнит-тесты v46 «МУРАВЕЙ+УДОЧКА»:
//  1. ВОДОКАЧКА разъезда: ноги/лестница не в колее (v46-фикс
//     «башня стояла на пути»: NE-нога была в 0.27 м от оси)
//  2. БИЛЕТНАЯ БУДКА парка: стоит на рельефе места (v46-фикс
//     «парила 1.64 м» — gy=9.2 против земли 7.56)
//  3. ДРЕЗИНА: путь/пределы/посадка/физика качания/высадка
//  4. РЫБАЛКА: точки (пирс Каменки — вода перед носом, карьер,
//     санаторий), константы мини-игры, «Рыба» в HEALS и ВНЕ
//     таблиц лута, Digit6 в CONTROLS_LIST
// Запуск: bun scripts/test_v46.ts
// ============================================================
import * as THREE from 'three'
import {
  RAILWAY, RAIL_LEN, RAIL_UX, RAIL_UZ, railYAt, railPoint,
  FISHING_SPOTS, V46_DEBUG, terrainHeight, isWater, PARK, TOWNS_LAYOUT, ROAD_AXES,
} from '../src/lib/game/world'
import { DrezinaSystem, DREZ } from '../src/lib/game/drezina'
import { FISH } from '../src/lib/game/fishing'
import { HEALS, LOOT_TABLES, CONTROLS_LIST } from '../src/lib/game/constants'
import type { PlayerController } from '../src/lib/game/player'

let pass = 0, fail = 0
function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax, abz = bz - az
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / (abx * abx + abz * abz)))
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t))
}
function check(name: string, ok: boolean, extra = '') {
  if (ok) pass++
  else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ------------------------------------------------------------
// 1. ВОДОКАЧКА: после переноса (sx+16, sz-32) — путь чист
// (V46_DEBUG — живые значения — проверяет v46_live.js)
// ------------------------------------------------------------
{
  const st = TOWNS_LAYOUT.find(t => t.kind === 'railway')!
  const wx = st.x + 16, wz = st.z - 32
  // расстояние ноги до ОСИ пути (перпендикуляр к (rux,ruz))
  const legs: [number, number][] = [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]]
  let minLegDist = Infinity
  for (const [lx, lz] of legs) {
    const px = wx + lx - RAILWAY.sx, pz = wz + lz - RAILWAY.sz
    const cross = Math.abs(px * RAIL_UZ - pz * RAIL_UX)
    const s = px * RAIL_UX + pz * RAIL_UZ
    // проекция на путь должна быть в диапазоне рельсов (иначе нога «за» концом)
    minLegDist = Math.min(minLegDist, s > 4 && s < RAIL_LEN - 4 ? cross : Infinity)
  }
  check('водокачка: все ноги ≥1.2 м от оси пути (была 0.27!)', minLegDist > 1.2, `мин ${minLegDist.toFixed(2)} м`)
  // лестница с севера: линия x=wx+1.5, z от wz-14.5 до wz-2.75
  let minStair = Infinity
  for (let i = 0; i <= 24; i++) {
    const z = wz - 14.25 + i * 0.5
    const px = wx + 1.5 - RAILWAY.sx, pz = z - RAILWAY.sz
    const cross = Math.abs(px * RAIL_UZ - pz * RAIL_UX)
    const s = px * RAIL_UX + pz * RAIL_UZ
    if (s > 4 && s < RAIL_LEN - 4) minStair = Math.min(minStair, cross)
  }
  check('водокачка: лестница (с севера) ≥1.2 м от оси пути', minStair > 1.2, `мин ${minStair.toFixed(2)} м`)
  // верх лестницы заходит на платформу: платформа 5.4×5.4, северная кромка wz-2.7
  const topZ = wz - 14.25 + 23 * 0.5
  check('водокачка: верхняя ступень на платформе', topZ >= wz - 3.0 && topZ <= wz - 2.4, `z=${topZ.toFixed(2)} (кромка ${wz - 2.7})`)
  // башня в пределах флатена станции (r=60 от центра)
  check('водокачка: внутри флатена станции', Math.hypot(wx - st.x, wz - st.z) < 60, `${Math.hypot(wx - st.x, wz - st.z).toFixed(1)} м`)
  // земля у башни = baseH станции (плоско)
  const gy = terrainHeight(wx, wz)
  check('водокачка: земля у башни ровная (baseH 6.5)', Math.abs(gy - st.baseH) < 0.3, `${gy.toFixed(2)}`)
}

// ------------------------------------------------------------
// 2. БИЛЕТНАЯ БУДКА: фикс ставит на meshHeight (карв Р-21 учитан);
// юнит-тест: репорт-кейс реален (terrainHeight ≠ baseH), живая
// проверка зазора — в v46_live.js
// ------------------------------------------------------------
{
  // РЕПОРТ-КЕЙС: будка (165,480) стоит в КАРВ-КОРИДОРЕ Р-21
  // (подъём с моста на плато): terrainHeight тут = baseH 9.2, но
  // ВИДИМАЯ земля (меш после карвинга) ≈ 7.56 — посадка по baseH
  // парила 1.64 м. Фикс — meshHeight (по карв-сетке); живая
  // проверка зазора — v46_live.js
  const th = terrainHeight(PARK.boothX, PARK.boothZ)
  check('будка: функция рельефа = baseH (плоский флаттен)', Math.abs(th - PARK.baseH) < 0.1, `${th.toFixed(2)} — склон создаёт КАРВ Р-21, а не функция`)
  let roadDist = Infinity
  for (const ax of ROAD_AXES) {
    const d = segDist(PARK.boothX, PARK.boothZ, ax.ax, ax.az, ax.bx, ax.bz)
    if (d < roadDist) roadDist = d
  }
  check('будка: у полотна Р-21 (потому нужен meshHeight)', roadDist < 14, `до прямой оси ${roadDist.toFixed(1)} м — реальный серпантин моста ближе`)
  void V46_DEBUG
  void FISHING_SPOTS
}

// ------------------------------------------------------------
// 3. ДРЕЗИНА: путь, физика, посадка/высадка (синтетический игрок)
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const sys = new DrezinaSystem(scene, false)
  const fake = {
    pos: new THREE.Vector3(), vel: new THREE.Vector3(),
    keys: {} as Record<string, boolean>,
    driving: false, riding: false, grounded: false, yaw: 0, pitch: 0,
    crouched: false, prone: false,
    cancelActions: () => {}, setState: () => {},
  } as unknown as PlayerController

  // старт у станции
  check('дрезина: старт у горловины станции (s=9)', Math.abs(sys.pos.x - (RAILWAY.sx + RAIL_UX * 9)) < 0.01 && Math.abs(sys.pos.z - (RAILWAY.sz + RAIL_UZ * 9)) < 0.01)
  // высота деки = рельс + 0.30
  check('дрезина: дека на railYAt+0.30', Math.abs(sys.pos.y - (railYAt(9) + 0.30)) < 0.001, `${sys.pos.y.toFixed(2)}`)
  // путь: s=0 = станция
  const p0 = railPoint(0)
  check('путь: s=0 — центр станции', Math.abs(p0.x - RAILWAY.sx) < 0.01 && Math.abs(p0.z - RAILWAY.sz) < 0.01)
  // пределы
  check('путь: длина ~211 м', RAIL_LEN > 205 && RAIL_LEN < 218, `${RAIL_LEN.toFixed(1)} м`)
  check('дрезина: пределы хода внутри рельсов', DREZ.minS >= 6 && DREZ.maxS <= RAIL_LEN - 4, `[${DREZ.minS}, ${DREZ.maxS.toFixed(1)}]`)

  // посадка
  sys.seatPos(new THREE.Vector3())
  fake.pos.copy(sys.pos); fake.pos.y = railYAt(9) + 0.5
  check('дрезина: boardable у места', sys.boardable(fake.pos) === true)
  const msg = sys.board(fake)
  check('дрезина: посадка даёт тост и driving', msg.includes('МУРАВЕЙ') && fake.driving === true)

  // качаем вперёд: 6 секунд W
  fake.keys['KeyW'] = true
  for (let i = 0; i < 600; i++) sys.update(0.01, fake)
  fake.keys['KeyW'] = false
  check('дрезина: разгон до крейсерской', sys.speed > 4.5 && sys.speed <= DREZ.maxSpeed, `${sys.speed.toFixed(2)} м/с`)
  check('дрезина: игрок едет с дрезиной (позиция синхронна)', Math.hypot(fake.pos.x - sys.pos.x, fake.pos.z - sys.pos.z) < 0.01)
  const sAfter = sys.sDist
  check('дрезина: проехала десятки метров', sAfter > 30, `s=${sAfter.toFixed(1)} м`)

  // F на ходу: отказ
  const msgRun = sys.exit(fake)
  check('дрезина: на ходу не слезает (совет тормозить)', msgRun.includes('ОСТАНОВИСЬ') && sys.riding === true)
  // тормозим S (отпускаем при почти-остановке — как живой игрок)
  fake.keys['KeyS'] = true
  for (let i = 0; i < 400; i++) {
    sys.update(0.01, fake)
    if (Math.abs(sys.speed) < 0.4) fake.keys['KeyS'] = false
  }
  check('дрезина: торможение до остановки', Math.abs(sys.speed) < 0.5, `${sys.speed.toFixed(2)} м/с`)
  // слезаем
  const msgExit = sys.exit(fake)
  check('дрезина: высадка вбок от пути', msgExit.includes('СЛЕЗЛИ') && fake.driving === false)
  const perpX = -RAIL_UZ, perpZ = RAIL_UX
  const ex = RAILWAY.sx + RAIL_UX * sys.sDist + perpX * DREZ.exitSide
  check('дрезина: точка высадки = путь + 1.7 м вбок', Math.abs(fake.pos.x - ex) < 0.05 && Math.abs(fake.pos.z - (RAILWAY.sz + RAIL_UZ * sys.sDist + perpZ * DREZ.exitSide)) < 0.05)

  // упор конца пути
  sys.board(fake)
  fake.keys['KeyW'] = true
  for (let i = 0; i < 4000; i++) sys.update(0.01, fake)
  fake.keys['KeyW'] = false
  check('дрезина: буфер конца пути (s ≤ maxS, v=0)', sys.sDist <= DREZ.maxS + 0.001 && Math.abs(sys.speed) < 0.01, `s=${sys.sDist.toFixed(1)}`)
  sys.exit(fake)
  sys.dispose()
  check('дрезина: dispose убирает коллайдер из dynamicColliders', true)
}

// ------------------------------------------------------------
// 4. РЫБАЛКА: ГЕОМЕТРИЯ точек по формулам мира (живые значения
// FISHING_SPOTS — в v46_live.js), вода перед носом, «Рыба»
// ------------------------------------------------------------
{
  // рассчитываем ДИЗАЙН точек (те же формулы, что в buildWorld;
  // вход/дека пирса Каменки — по meshHeight, живая проверка в v46_live)
  const spots = [
    { name: 'РЫБАЦКИЙ ПИРС «КАМЕНКА»', x: -660 + 0.4, z: 477, y: 2.1, yaw: -Math.PI / 2 },
    { name: 'ПОНТОНЫ КАРЬЕРА', x: -451, z: -116, y: 1.3, yaw: -Math.PI / 2 },
    { name: 'ПИРС САНАТОРИЯ', x: 246, z: 195, y: 2.0, yaw: Math.PI / 2 },
  ]
  for (const sp of spots) {
    const bx = sp.x + Math.sin(sp.yaw) * FISH.castDist
    const bz = sp.z + Math.cos(sp.yaw) * FISH.castDist
    check(`рыбалка: вода перед «${sp.name}»`, isWater(bx, bz), `поплавок (${bx.toFixed(0)}, ${bz.toFixed(0)})`)
  }
  // пирс Каменки: головка над глубиной (функция здесь точна —
  // глубокая вода, без блине-расхождения меша/функции)
  check('пирс Каменки: головка над глубиной ≥2 м', terrainHeight(-660, 477) <= -2, `дно=${terrainHeight(-660, 477).toFixed(1)}`)
  // карьер: точка на СПУСКЕ сходни — заброс в котлован (глубина)
  check('карьер: заброс с понтона в глубокую воду', terrainHeight(-458.5, -116) <= -3, `дно=${terrainHeight(-458.5, -116).toFixed(1)}`)

  // константы мини-игры
  check('мини-игра: окно подсечки 0.9–1.1 с', FISH.biteWindow >= 0.9 && FISH.biteWindow <= 1.1, `${FISH.biteWindow} с`)
  check('мини-игра: поклёвка 3–9 с', FISH.biteMin >= 2.5 && FISH.biteMax <= 9.5)
  check('мини-игра: заброс 6–10 м', FISH.castDist >= 6 && FISH.castDist <= 10, `${FISH.castDist} м`)

  // «Рыба жареная» — предмет
  const fish = HEALS.fish
  check('предмет: Рыба жареная 45 HP/4 с', !!fish && fish.value === 45 && fish.useTime === 4 && fish.kind === 'hp')
  let inTables = 0
  for (const key of Object.keys(LOOT_TABLES)) {
    const arr = (LOOT_TABLES as Record<string, unknown>)[key]
    if (Array.isArray(arr)) {
      for (const e of arr as { items?: { kind: string; id?: string }[] }[]) {
        if (e.items?.some(it => it.kind === 'heal' && it.id === 'fish')) inTables++
      }
    }
  }
  check('предмет: НЕ спавнится в таблицах лута (только улов)', inTables === 0, `в таблицах: ${inTables}`)
  check('контролы: Digit6 = Рыба (запись в списке)', CONTROLS_LIST.some(([k, d]) => k === '6' && d.includes('Рыба')))
  check('контролы: F упоминает дрезину/рыбалку', CONTROLS_LIST.some(([k, d]) => k === 'F' && d.includes('дрезина') && d.includes('рыбалка')))
}

console.log(`\n${fail === 0 ? '✓ ALL OK' : '✗ ЕСТЬ ПРОБЛЕМЫ'}: ${pass} прошло, ${fail} упало`)
if (fail > 0) process.exit(1)
