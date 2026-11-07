// ============================================================
// test_v48.ts — юнит-тесты v48 «ФАРВАТЕР»:
//  1. ШХЕРЫ: 3 островка в море — сухие вершины, вода вокруг,
//     подводный склон без обрывов, изоляция от флаттенов/дорог,
//     маршрут от пирса Каменки
//  2. ПАРАШЮТ: [W] под куполом теперь РАБОТАЕТ (было: вектор
//     нормализовался — с W и без одинаковый снос 9 м/с)
//  3. ПРОН у аттракционов: toggleProne с riding=true — запрет
//  4. МАГАЗИН ПРИ ВЫБРОСЕ: излишек сверх magSize (extmag 45)
//     возвращается в запас, лут несёт базовые 30 (было: 15
//     патронов испарялись при смене оружия)
//  5. ЛУТ: подбор только со своего этажа (dy ≤ 1.2, было 3.5 —
//     лутали сквозь перекрытие) + точка спавна выталкивается
//     из стен
// Запуск: npx tsx scripts/test_v48.ts
// ============================================================
import * as THREE from 'three'
import { ISLETS, TOWNS_LAYOUT, ROAD_AXES, terrainHeight, FISHING_SPOTS } from '../src/lib/game/world'
import { PlayerController } from '../src/lib/game/player'
import { LootManager } from '../src/lib/game/loot'
import { audio } from '../src/lib/game/audio'
import { buildColliderGrid, clearColliderGrid } from '../src/lib/game/physics'
import type { PlayerController as PC } from '../src/lib/game/player'

let pass = 0, fail = 0
function check(name: string, ok: boolean, extra = '') {
  if (ok) pass++
  else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ------------------------------------------------------------
// 1. ШХЕРЫ
// ------------------------------------------------------------
{
  check('шхеры: ровно 3 островка', ISLETS.length === 3, `${ISLETS.length}`)
  for (const isl of ISLETS) {
    const top = terrainHeight(isl.x, isl.z)
    check(`«${isl.name}»: вершина сухая и ровная (${isl.h})`, Math.abs(top - isl.h) < 0.01, `${top.toFixed(2)}`)
    // вода вокруг: кольцо 1.5r — под уровнем покоя (прибой ±1.4
    // реально «дышит» по кромке — это серф, не баг)
    let minRing = Infinity
    for (let a = 0; a < 16; a++) {
      const px = isl.x + Math.cos(a / 16 * Math.PI * 2) * isl.r * 1.5
      const pz = isl.z + Math.sin(a / 16 * Math.PI * 2) * isl.r * 1.5
      minRing = Math.min(minRing, terrainHeight(px, pz))
    }
    check(`«${isl.name}»: кольцо 1.5r — под водой покоя (≤ −0.3)`, minRing <= -0.3, `мин ${minRing.toFixed(2)}`)
    // за блендом (2r) — сплошная глубина
    let maxDeep = -Infinity
    for (let a = 0; a < 12; a++) {
      const px = isl.x + Math.cos(a / 12 * Math.PI * 2) * isl.r * 2.0
      const pz = isl.z + Math.sin(a / 12 * Math.PI * 2) * isl.r * 2.0
      maxDeep = Math.max(maxDeep, terrainHeight(px, pz))
    }
    check(`«${isl.name}»: за блендом 2r — открытая вода (≤ −1.5)`, maxDeep <= -1.5, `макс ${maxDeep.toFixed(2)}`)
    // подводный склон: 24 сэмпла по лучу — монотонный спад к дну, шаг ≤ 1.3 м
    let maxStep = 0, mono = true
    let prev = terrainHeight(isl.x, isl.z)
    for (let i = 1; i <= 24; i++) {
      const px = isl.x - isl.r * 1.7 * i / 24   // луч на запад
      const pz = isl.z
      const h = terrainHeight(px, pz)
      if (h > prev + 0.35) mono = false
      maxStep = Math.max(maxStep, Math.abs(h - prev))
      prev = h
    }
    check(`«${isl.name}»: склон к дну без обрывов (шаг ≤ 1.3, монотонно вниз)`, maxStep <= 1.3 && mono, `шаг ${maxStep.toFixed(2)}`)
    // изоляция от флаттенов
    let townMin = Infinity, townName = ''
    for (const t of TOWNS_LAYOUT) {
      const d = Math.hypot(t.x - isl.x, t.z - isl.z) - t.flat
      if (d < townMin) { townMin = d; townName = t.name }
    }
    check(`«${isl.name}»: изоляция от флаттенов ≥ 20 м`, townMin >= 20, `${townMin.toFixed(0)} (${townName})`)
    // дороги
    let roadMin = Infinity
    for (const ax of ROAD_AXES) {
      const abx = ax.bx - ax.ax, abz = ax.bz - ax.az
      const L2 = abx * abx + abz * abz || 1e-9
      const t = Math.max(0, Math.min(1, ((isl.x - ax.ax) * abx + (isl.z - ax.az) * abz) / L2))
      const d = Math.hypot(isl.x - (ax.ax + abx * t), isl.z - (ax.az + abz * t)) - ax.hw
      roadMin = Math.min(roadMin, d)
    }
    check(`«${isl.name}»: до осей дорог ≥ 30 м`, roadMin >= 30, `${roadMin.toFixed(0)}`)
  }
  // маршрут: от головки пирса Каменки (headX+0.4=−659.6, 477 — v46;
  // FISHING_SPOTS пуст без buildWorld — координаты из генератора пирса)
  const pierX = -659.6, pierZ = 477
  const b = ISLETS[0]
  const dist = Math.hypot(pierX - b.x, pierZ - b.z)
  check('маршрут: пирс Каменки → «Беляк» ≈ 110–140 м (одна ходка катером)', dist > 110 && dist < 140, dist.toFixed(0) + ' м')
  // триминг-маячок Губастого не в воде: вершина ≥ 3.5
  check('«Губастый»: вершина ≥ 3.5 (сухой камень)', terrainHeight(ISLETS[1].x, ISLETS[1].z) >= 3.5, terrainHeight(ISLETS[1].x, ISLETS[1].z).toFixed(2))
}

// ------------------------------------------------------------
// 2. ПАРАШЮТ: W под куполом
// ------------------------------------------------------------
{
  const mk = () => {
    const p = new PlayerController(audio)
    p.pos.set(-700, 120, 500)   // открытое море — пол ниже воды, не приземлимся
    p.yaw = -Math.PI / 2        // forward = (1, 0): летим на восток
    p.pitch = 0
    p.setState('parachute')
    return p
  }
  const run = (p: PC, sec: number) => { for (let i = 0; i < sec * 20; i++) p.update(0.05, false) }
  // с W
  const pw = mk(); (pw as unknown as { keys: Record<string, boolean> }).keys['KeyW'] = true
  run(pw, 2)
  const dxW = pw.pos.x - (-700)
  // без клавиш
  const pn = mk()
  run(pn, 2)
  const dxN = pn.pos.x - (-700)
  check('парашют: [W] даёт ход > 15 м за 2 с (было равно без W)', dxW > 15, dxW.toFixed(1) + ' м')
  check('парашют: без клавиш — тихий дрейф ≤ 10 м (было всегда 9 м/с)', dxN > 0 && dxN < 10, dxN.toFixed(1) + ' м')
  check('парашют: W быстрее дрейфа в ≥1.6 раза', dxW > dxN * 1.6, `${dxW.toFixed(1)} против ${dxN.toFixed(1)}`)
  // A/D — боковая тяга
  const pd = mk(); (pd as unknown as { keys: Record<string, boolean> }).keys['KeyD'] = true
  run(pd, 2)
  const dzD = pd.pos.z - 500
  check('парашют: [D] сносит вправо (боковая тяга работает)', Math.abs(dzD) > 5 && Math.abs(dzD) < 14, dzD.toFixed(1) + ' м')
  // не приземлились за тест
  check('парашют: высота не потеряна (state=parachute)', pw.state === 'parachute' && pn.state === 'parachute')
}

// ------------------------------------------------------------
// 3. PRONE у аттракционов
// ------------------------------------------------------------
{
  const p = new PlayerController(audio)
  p.setState('ground')
  p.riding = true
  p.toggleProne()
  check('prone: на колесе обозрения лечь НЕЛЬЗЯ (riding-гейт)', p.prone === false)
  p.riding = false
  p.toggleProne()
  check('prone: пешком — можно', p.prone === true)
}

// ------------------------------------------------------------
// 4. МАГАЗИН ПРИ ВЫБРОСЕ (extmag-излишек не испаряется)
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const loot = new LootManager(scene, () => 0.42)
  const p = new PlayerController(audio)
  p.setState('ground')
  p.pos.set(100, 20, 100)      // в стороне от коллайдеров теста
  // ОБА слота заняты — подбор АКМ ВЫТЕСНЯЕТ M416 из активного
  // (если слот 1 пуст — pickup просто займёт его без выброса)
  p.inv.slots[0] = { weaponId: 'm416', mag: 45, att: ['extmag'] }
  p.inv.slots[1] = { weaponId: 'ump', mag: 20, att: [] }
  p.inv.activeSlot = 0
  p.inv.ammo['556'] = 10
  // подбираем АКМ — M416 выбрасывается
  const e = loot.spawn({ kind: 'weapon', id: 'akm', amount: 0 }, 100.6, 20.2, 100.6)
  const msg = p.pickup(e, loot)
  const ammoNow = p.inv.ammo['556']
  check('выброс: АКМ занял АКТИВНЫЙ слот 0 (вытеснил M416)', msg !== null && p.inv.slots[0].weaponId === 'akm', msg ?? 'null')
  check('выброс: 15 патронов сверх базового магазина ВОЗВРАЩЕНЫ в запас (было −15)', ammoNow === 25, `${ammoNow} (было 10 → ждём 25)`)
  const dropped = loot.entities.find(en => en.alive && en.item.kind === 'weapon' && en.item.id === 'm416')
  check('выброс: лут несёт mag=30 (базовая ёмкость)', !!dropped && (dropped.item as { mag?: number }).mag === 30)
  // и подбор обратно не дуэпит: оба слота снова заняты (akm+ump),
  // m416 вытесняет АКМ из АКТИВНОГО слота 0, магазин — честные 30
  if (dropped) {
    const back = p.pickup(dropped, loot)
    const ammoAfter = p.inv.ammo['556']
    check('обратный подбор: магазин честно вернулся (30 в стволе), запас не тронут', back !== null && p.inv.slots[0].weaponId === 'm416' && p.inv.slots[0].mag === 30 && ammoAfter === 25, `ствол ${p.inv.slots[0].mag}, запас ${ammoAfter}`)
  }
}

// ------------------------------------------------------------
// 5. ЛУТ: этаж и стены
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const loot = new LootManager(scene, () => 0.5)
  // 5a. подбор только со своего этажа
  loot.spawn({ kind: 'ammo', id: '9mm', amount: 10 }, 0, 4.0, 0)     // «этажом выше»
  loot.spawn({ kind: 'ammo', id: '9mm', amount: 20 }, 2, 1.0, 0)     // рядом, тот же уровень
  const above = loot.nearest(0, 0, 2.6, 1.0)
  const near = loot.nearest(1.5, 0, 2.6, 1.0)
  check('лут: предмет на 3 м ВЫШЕ не подбирается (dy ≤ 1.2, было 3.5)', above === null || above.pos.y < 2.2)
  check('лут: предмет на своём уровне — находится', near !== null && near.item.amount === 20)
  // 5b. спавн в стену — выталкивается
  clearColliderGrid()
  buildColliderGrid([{ kind: 'box', cx: 0, cz: 0, y0: 0, y1: 3, hx: 1, hz: 1 }])
  const e2 = loot.spawn({ kind: 'ammo', id: '9mm', amount: 5 }, 0.4, 0.3, 0.4)
  const out = Math.max(Math.abs(e2.mesh.position.x), Math.abs(e2.mesh.position.z))
  check('лут: спавн ВНУТРИ стены — вытолкнут за грань+0.3 (≥ 1.25)', out >= 1.25, `${out.toFixed(2)}`)
  clearColliderGrid()
}

// ------------------------------------------------------------
console.log('')
console.log(fail === 0 ? `ALL OK: ${pass} прошло, 0 упало` : `ЕСТЬ ПРОВАЛЫ: ${pass} ок, ${fail} упало`)
process.exit(fail === 0 ? 0 : 1)
