// ============================================================
// test_v49.ts — юнит-тесты v49 «ВЕЕР»:
//  1. МЕТЕОСТАНЦИЯ «ВЕЕР»: локация в TOWNS_LAYOUT, плато 26.5
//     ровное, изоляция флаттенов (запас ≥3 м), дороги ≥26 м от
//     диска, пик холма не срезан, подъезд сухой
//  2. ФАУНА-ТЕАТР: 4 стада (16 оленей) + 6 кабанов; у каждой
//     вышки v11 — оленьи ≤130 м, у вышки 1 — кабан ≤80 м
//  3. ПРИЦЕЛ ЧЕСТНЫЙ: движение раздувает РЕАЛЬНЫЙ разброс (как
//     HUD, было: полоса врала); дробовик — базовый dir БЕЗ джиттера
//     (конус не двоится, дробины независимы)
//  4. ОРУЖИЕ: подбор сбрасывает перезарядку (+задержка экипировки);
//     prone за «УТЁСОМ» запрещён
//  5. ПАРАШЮТ: приводнение — посадка в плавание у поверхности
//     (не «на дно»)
//  6. ГАБАРИТЫ: OBB грузовика ловит пулю в борт за z=2.5 (раньше
//     6,6-м кузов пробивался навылет); лодка не ловит «воздух»
//     над палубой на 1.5 м
//  7. БОЧКИ: цепочка наследует авторство игрока (hitByPlayer)
//  8. ТИР: утка наклонена >30° — неуязвима (анимация, не флаг)
//  9. РЫБАЛКА: с воды не закидывается (dy 1.2, было 2.4 — телепорт
//     из глубокой воды на понтон)
// 10. КОНСТАНТЫ: 5,45×39 в common (АКС-74У больше не «холостой»),
//     дичь/рыба в HEALS
// Запуск: bun scripts/test_v49.ts
// ============================================================
import * as THREE from 'three'
import { METEO, TOWNS_LAYOUT, ROAD_AXES, terrainHeight, FISHING_SPOTS } from '../src/lib/game/world'
import { PlayerController } from '../src/lib/game/player'
import { LootManager } from '../src/lib/game/loot'
import { audio } from '../src/lib/game/audio'
import { raycastVehicle } from '../src/lib/game/vehicles'
import type { Vehicle } from '../src/lib/game/vehicles'
import { BarrelManager } from '../src/lib/game/barrels'
import { TirSystem } from '../src/lib/game/tir'
import { FishingSystem } from '../src/lib/game/fishing'
import { FaunaSystem } from '../src/lib/game/fauna'
import { LOOT_TABLES, HEALS } from '../src/lib/game/constants'

let pass = 0, fail = 0
function check(name: string, ok: boolean, extra = '') {
  if (ok) pass++
  else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ------------------------------------------------------------
// 1. МЕТЕОСТАНЦИЯ «ВЕЕР»
// ------------------------------------------------------------
{
  const mt = TOWNS_LAYOUT.find(t => t.kind === 'meteo')
  check('метео: локация в TOWNS_LAYOUT', !!mt, mt ? `${mt.x},${mt.z}` : 'нет')
  if (mt) {
    check('метео: имя и тир', mt.name === 'МЕТЕОСТАНЦИЯ «ВЕЕР»' && mt.tier === 'mid')
    check('метео: позиция = константе METEO', mt.x === METEO.x && mt.z === METEO.z && mt.baseH === METEO.baseH, `${METEO.x},${METEO.z}`)
    check('метео: flat 30 / radius 16 / buildingCount 0', mt.flat === 30 && mt.radius === 16 && mt.buildingCount === 0)
    // плато ровное
    let flatOk = true, worst = 0
    for (let a = 0; a < 16; a++) {
      for (const r of [5, 10, 15]) {
        const h = terrainHeight(METEO.x + Math.cos(a / 16 * 6.283) * r, METEO.z + Math.sin(a / 16 * 6.283) * r)
        const d = Math.abs(h - METEO.baseH)
        if (d > worst) worst = d
        if (d > 0.02) flatOk = false
      }
    }
    check('метео: плато d≤15 ровно 26.5', flatOk, `макс откл ${worst.toFixed(3)}`)
    // за флаттеном — естественный холм: в сторону пика высота РАСТЁТ
    // (бленд закончился, живёт исходный рельеф 29 м)
    const beyondPeakDir = terrainHeight(METEO.x - 23.8, METEO.z + 25.3)
    check('метео: за диском (r=36 к пику) — холм поднимается (≥ 27.5)', beyondPeakDir >= 27.5, beyondPeakDir.toFixed(1))
    // изоляция флаттенов
    let townMin = Infinity, townName = ''
    for (const t of TOWNS_LAYOUT) {
      if (t === mt) continue
      const d = Math.hypot(t.x - METEO.x, t.z - METEO.z) - t.flat - mt.flat
      if (d < townMin) { townMin = d; townName = t.name }
    }
    check('метео: изоляция флаттенов ≥ 3 м (прецедент АРТЕЗИАН 3–4)', townMin >= 3, `${townMin.toFixed(1)} (${townName})`)
    // дороги: диск не задевает полотно
    let roadMin = Infinity
    for (const ax of ROAD_AXES) {
      const abx = ax.bx - ax.ax, abz = ax.bz - ax.az
      const L2 = abx * abx + abz * abz || 1e-9
      const t = Math.max(0, Math.min(1, ((METEO.x - ax.ax) * abx + (METEO.z - ax.az) * abz) / L2))
      const d = Math.hypot(METEO.x - (ax.ax + abx * t), METEO.z - (ax.az + abz * t)) - ax.hw
      if (d < roadMin) roadMin = d
    }
    check('метео: до осей дорог ≥ 30 м (диск флаттена не трогает полотно)', roadMin >= 30, roadMin.toFixed(0))
    // пик холма не срезан
    const peak = terrainHeight(-280, -280)
    check('метео: пик холма (-280,-280) жив (≥ 27, не «яма»)', peak >= 27, peak.toFixed(1))
    // подъезд сухой
    let dry = true
    for (let a = 0; a < 16; a++) {
      const h = terrainHeight(METEO.x + Math.cos(a / 16 * 6.283) * 34, METEO.z + Math.sin(a / 16 * 6.283) * 34)
      if (h < 1.5) dry = false
    }
    check('метео: кольцо r=34 сухое (подъезд с Р-3 без воды)', dry)
  }
}

// ------------------------------------------------------------
// 2. ФАУНА — охотничий театр (стада под вышками v11)
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  let seed = 42
  const rand = () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const fauna = new FaunaSystem(scene, rand)
  const deer = fauna.animals.filter(a => a.kind === 'deer')
  const boars = fauna.animals.filter(a => a.kind === 'boar')
  check('фауна: 4 стада — 16 оленей', deer.length === 16, `${deer.length}`)
  check('фауна: 6 кабанов (шестой — у вышки 1)', boars.length === 6, `${boars.length}`)
  const stands: [number, number, number][] = [[-150, -325, 1], [200, 75, 2], [0, 500, 3]]
  for (const [sx, sz, n] of stands) {
    let minD = Infinity
    for (const d of deer) minD = Math.min(minD, Math.hypot(d.pos.x - sx, d.pos.z - sz))
    check(`фауна: у вышки ${n} (${sx},${sz}) — стадо ≤ 130 м`, minD <= 130, `${minD.toFixed(0)} м`)
  }
  let boarD = Infinity
  for (const b of boars) boarD = Math.min(boarD, Math.hypot(b.pos.x + 150, b.pos.z + 325))
  check('фауна: кабан у вышки 1 ≤ 80 м', boarD <= 80, `${boarD.toFixed(0)} м`)
  check('фауна: все на суше (h≥2)', fauna.animals.every(a => terrainHeight(a.pos.x, a.pos.z) >= 2))
  check('фауна: все вне городов (r+25)', fauna.animals.every(a =>
    TOWNS_LAYOUT.every(t => Math.hypot(a.pos.x - t.x, a.pos.z - t.z) > t.radius + 25)))
}

// ------------------------------------------------------------
// 3. ПРИЦЕЛ ЧЕСТНЫЙ (движение в реальном разбросе + дробовик)
// ------------------------------------------------------------
{
  const mk = () => {
    const p = new PlayerController(audio)
    p.setState('ground')
    p.pos.set(100, 20, 100)
    p.yaw = 0; p.pitch = 0
    return p
  }
  // 3a. дробовик: базовый dir — РОВНО lookDir (джиттер только per-pellet)
  {
    const p = mk()
    p.inv.slots[0] = { weaponId: 's686', mag: 2, att: [] }
    p.inv.activeSlot = 0
    const look = p.lookDir().clone()
    let got: THREE.Vector3 | null = null
    ;(p as unknown as { onShot: (w: unknown, dir: THREE.Vector3) => void }).onShot = (_w, dir) => { got = dir.clone() }
    p.tryFire()
    check('дробовик: базовый dir без джиттера (конус НЕ двоится)', !!got && got!.angleTo(look) < 1e-9, got ? got!.angleTo(look).toFixed(6) : 'нет выстрела')
  }
  // 3b. пистолет: одиночный джиттер ЕСТЬ
  {
    const p = mk()
    p.inv.slots[0] = { weaponId: 'p92', mag: 500, att: [] }
    p.inv.activeSlot = 0
    const look = p.lookDir().clone()
    let anyDev = false
    ;(p as unknown as { onShot: (w: unknown, dir: THREE.Vector3) => void }).onShot = (_w, dir) => { if (dir.angleTo(look) > 1e-6) anyDev = true }
    for (let i = 0; i < 20; i++) { p.tryFire(); (p as unknown as { fireCooldown: number }).fireCooldown = 0 }
    check('пистолет: одиночный джиттер присутствует', anyDev)
  }
  // 3c. движение: разброс ~×1.9 (как HUD), было ×1.0
  {
    const measure = (move: number) => {
      const p = mk()
      p.inv.slots[0] = { weaponId: 'p92', mag: 2000, att: [] }
      p.inv.activeSlot = 0
      ;(p as unknown as { moveBlend: number }).moveBlend = move
      let sum = 0, n = 0
      // база для сравнения — look ДО выстрела (в tryFire dir строится
      // по нему; подброс камеры отдачей НЕ должен попадать в замер)
      let curLook = p.lookDir().clone()
      ;(p as unknown as { onShot: (w: unknown, dir: THREE.Vector3) => void }).onShot = (_w, dir) => { sum += dir.angleTo(curLook); n++ }
      for (let i = 0; i < 800; i++) {
        curLook = p.lookDir().clone()
        p.tryFire()
        ;(p as unknown as { fireCooldown: number }).fireCooldown = 0
      }
      return sum / Math.max(1, n)
    }
    const still = measure(0)
    const moving = measure(1)
    const ratio = moving / (still || 1e-9)
    check('движение: реальный разброс ×1.5–2.3 от стоячего (HUD больше не врёт)', ratio > 1.5 && ratio < 2.3, `×${ratio.toFixed(2)} (${still.toFixed(4)} → ${moving.toFixed(4)})`)
  }
}

// ------------------------------------------------------------
// 4. ОРУЖИЕ: подбор сбрасывает перезарядку; prone за турелью
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const loot = new LootManager(scene, () => 0.42)
  const p = new PlayerController(audio)
  p.setState('ground')
  p.pos.set(200, 20, 200)
  p.inv.slots[0] = { weaponId: 'ump', mag: 10, att: [] }
  p.inv.slots[1] = { weaponId: 'm416', mag: 10, att: [] }
  p.inv.activeSlot = 0
  ;(p as unknown as { reloadTimer: number }).reloadTimer = 2.0   // «недоигранная» перезарядка UMP
  const e = loot.spawn({ kind: 'weapon', id: 'akm', amount: 0 }, 200.6, 20.2, 200.6)
  p.pickup(e, loot)
  const rl = (p as unknown as { reloadTimer: number }).reloadTimer
  const sw = (p as unknown as { switchTimer: number }).switchTimer
  check('подбор: перезарядка прошлого ствола СБРОШЕНА (было: доигрывалась на новом)', rl === 0, `reloadTimer=${rl}`)
  check('подбор: задержка экипировки 0.45 (как switchSlot)', Math.abs(sw - 0.45) < 1e-9, `switchTimer=${sw}`)
  // prone за «УТЁСОМ»
  const p2 = new PlayerController(audio)
  p2.setState('ground')
  p2.manning = true
  p2.toggleProne()
  check('prone: за станковым пулемётом лечь НЕЛЬЗЯ (manning-гейт)', p2.prone === false)
  p2.manning = false
  p2.toggleProne()
  check('prone: пешком — можно', p2.prone === true)
}

// ------------------------------------------------------------
// 5. ПАРАШЮТ: приводнение — посадка в плавание
// ------------------------------------------------------------
{
  const p = new PlayerController(audio)
  p.pos.set(-700, 6, 500)     // открытое море (дно −3.6)
  p.yaw = 0; p.pitch = 0
  p.setState('parachute')
  for (let i = 0; i < 60; i++) p.update(0.05, false)
  check('парашют: приводнение у ПОВЕРХНОСТИ (y ≥ −1.35, было — на дне −3.6)', p.pos.y >= -1.35, `y=${p.pos.y.toFixed(2)}`)
  check('парашют: после воды — state ground (плавание)', p.state === 'ground', p.state)
}

// ------------------------------------------------------------
// 6. ГАБАРИТЫ МАШИН: OBB грузовика/лодки
// ------------------------------------------------------------
{
  const truck = { kind: 'truck', pos: new THREE.Vector3(0, 0, 0), yaw: 0 } as unknown as Vehicle
  // луч параллельно X на z=2.5: вне старых «джиповых» 1.7, внутри 3.15
  const hit = raycastVehicle(truck, new THREE.Vector3(-6, 1.2, 2.5), new THREE.Vector3(1, 0, 0))
  check('грузовик: пуля в борт z=2.5 ЛОВИТСЯ (6,6-м кузов, было навылет)', hit !== null && hit > 3 && hit < 6, hit ? `t=${hit.toFixed(2)}` : 'промах')
  const boat = { kind: 'boat', pos: new THREE.Vector3(0, 0, 0), yaw: 0 } as unknown as Vehicle
  // луч на высоте 1.5 над палубой: старый OBB ловил «воздух» до 1.8
  const air = raycastVehicle(boat, new THREE.Vector3(-5, 1.5, 0), new THREE.Vector3(1, 0, 0))
  check('лодка: луч на 1.5 м над палубой — МИМО (OBB больше не ловит воздух)', air === null, air ? `t=${air.toFixed(2)}` : 'мимо')
  const hull = raycastVehicle(boat, new THREE.Vector3(-5, 0.6, 0), new THREE.Vector3(1, 0, 0))
  check('лодка: в корпус на 0.6 м — попадание', hull !== null && hull > 2 && hull < 5, hull ? `t=${hull.toFixed(2)}` : 'промах')
}

// ------------------------------------------------------------
// 7. БОЧКИ: цепочка наследует авторство
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const bm = new BarrelManager(scene, [{ x: 0, z: 0 }, { x: 2.5, z: 0.5 }], () => 0.5)
  const b1 = bm.barrels[0], b2 = bm.barrels[1]
  bm.chainFrom(new THREE.Vector3(b1.x, b1.y + 0.7, b1.z), 8, true)
  check('бочки: цепочка наследует авторство игрока (hitByPlayer)', b2.hitByPlayer === true)
  check('бочки: задержка детонации назначена (волна)', b2.chainT >= 0.12 && b2.chainT <= 0.55, `chainT=${b2.chainT.toFixed(2)}`)
  let exploded: { byPlayer: boolean } | null = null
  ;(bm as unknown as { hooks: { onExplode: (p: THREE.Vector3, byPlayer: boolean) => void; onParticles: () => void } }).hooks = {
    onExplode: (_p, byPlayer) => { exploded = { byPlayer } },
    onParticles: () => { },
  }
  bm.damage(b1, 999, true)
  check('бочки: подожжённая игроком рванула ПОД его авторством', exploded !== null && (exploded as { byPlayer: boolean }).byPlayer === true)
}

// ------------------------------------------------------------
// 8. ТИР: утка следует за АНИМАЦИЕЙ, не за флагом
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const tir = new TirSystem(scene, false)
  const ducks = (tir as unknown as { ducks: { group: THREE.Group; center: THREE.Vector3; up: boolean; knocked: boolean }[] }).ducks
  check('тир: утки построены', ducks.length === 5, `${ducks.length}`)
  const duck = ducks[0]
  duck.knocked = false
  // прицеливаемся точно в центр утки (10 м по горизонтали от цели)
  const aim = duck.center.clone().sub(new THREE.Vector3(0, 0, 10))
  const dir = duck.center.clone().sub(aim).normalize()
  duck.up = false                      // флаг «спрятана»…
  duck.group.rotation.x = 0            // …но модель ещё ВЕРТИКАЛЬНА
  const hitWhileUp = tir.raycastHit(aim, dir, 60)
  check('тир: флаг «спрятана», но модель вертикальна — ПОРАЖАЕТСЯ', hitWhileUp !== null && hitWhileUp.idx === 0, hitWhileUp ? `t=${hitWhileUp.dist.toFixed(2)}` : 'мимо')
  duck.group.rotation.x = -0.8         // наклонена >30° — за бермой
  const hitWhileDown = tir.raycastHit(aim, dir, 60)
  check('тир: модель наклонена (−0.8 рад) — НЕ поражается', hitWhileDown === null, hitWhileDown ? 'поразилась' : 'мимо')
  duck.group.rotation.x = 0
}

// ------------------------------------------------------------
// 9. РЫБАЛКА: с воды не закидывается
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const loot = new LootManager(scene, () => 0.5)
  const fs = new FishingSystem(scene, false, audio, loot, () => 0.5)
  FISHING_SPOTS.push({ name: 'ТЕСТ', x: 300, z: 300, y: 0.9, yaw: 0 })
  const fromWater = fs.nearSpot(new THREE.Vector3(300, -1.25, 300))
  check('рыбалка: из воды (dy 2.15) — НЕ начинается (было: телепорт на понтон)', fromWater === null)
  const fromDeck = fs.nearSpot(new THREE.Vector3(300, 0.85, 300))
  check('рыбалка: с настила (dy 0.05) — начинается', fromDeck !== null)
  FISHING_SPOTS.length = 0
}

// ------------------------------------------------------------
// 10. КОНСТАНТЫ
// ------------------------------------------------------------
{
  const has545 = LOOT_TABLES.common.some(e => e.kind === 'ammo' && e.id === '545')
  check('лут: 5,45×39 теперь в common (АКС-74У не «холостой»)', has545)
  check('лечение: дичь 55 / рыба 45 в HEALS', HEALS.meat.value === 55 && HEALS.fish.value === 45)
}

// ------------------------------------------------------------
console.log('')
console.log(fail === 0 ? `ALL OK: ${pass} прошло, 0 упало` : `ЕСТЬ ПРОВАЛЫ: ${pass} ок, ${fail} упало`)
process.exit(fail === 0 ? 0 : 1)
