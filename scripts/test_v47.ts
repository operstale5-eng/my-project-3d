// ============================================================
// test_v47.ts — юнит-тесты v47 «СТАЯ»:
//  1. ФАУНА: корпус ВПЕРЁД ПО +Z (репорт «животные бегут в бок»):
//     шея/голова на +Z, хвост на −Z, ноги по Z; ГОЛОВА ВПЕРЕДИ
//     корпуса по ходу (мир-матрица, не формулы); пастьба — голова
//     НИЖЕ плеч; туша падает НА БОК (не на нос)
//  2. ПТИЦЫ: 16 (8 чаек над водой + 8 ворон над сушей); клюв
//     на +Z, крылья по X; высота полёта > рельефа+4; отстрел
//     (сфера → падение кувырком → тушка на боку); alert сажает
//     на взлёт; чайка садится на воду (симуляция 240 с)
//  3. БАБОЧКИ: 10 шт., у дома, испуг от игрока
//  4. СТОГА: все 6 мест валидны (дороги/здания/хуторы/суша)
//  5. ПЛЯЖ: пропсы вне коридора пирса, на полосе пляжа
// Запуск: bun scripts/test_v47.ts
// ============================================================
import * as THREE from 'three'
import {
  terrainHeight, generateTowns, HAMLET_PADS, ROAD_AXES, SANATORIUM,
} from '../src/lib/game/world'
import { FaunaSystem } from '../src/lib/game/fauna'
import { BirdSystem, ButterflySystem } from '../src/lib/game/birds'

let pass = 0, fail = 0
function check(name: string, ok: boolean, extra = '') {
  if (ok) pass++
  else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
// детерминированный rand (mulberry32)
function mkRand(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax, abz = bz - az
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / (abx * abx + abz * abz || 1e-9)))
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t))
}
function onRoadTest(x: number, z: number, pad: number): boolean {
  for (const rd of ROAD_AXES) {
    if (segDist(x, z, rd.ax, rd.az, rd.bx, rd.bz) < pad) return true
  }
  return false
}

// ------------------------------------------------------------
// 1. ФАУНА v47: КОРПУС ПО КУРСУ (репорт «животные бегут в бок —
//    как если бы машина ехала боком»)
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const fauna = new FaunaSystem(scene, mkRand(4711))
  const deer = fauna.animals.filter(a => a.kind === 'deer')[0]
  const boar = fauna.animals.find(a => a.kind === 'boar')!
  const hare = fauna.animals.find(a => a.kind === 'hare')!

  // геометрия: шея/голова на +Z, хвост на −Z
  check('1a. олень: шея на +Z (морда вперёд)', deer.neck!.position.z > 0.4, `z=${deer.neck!.position.z}`)
  check('1b. олень: хвост на −Z', deer.tail!.position.z < -0.4, `z=${deer.tail!.position.z}`)
  check('1c. олень: передние ноги впереди (z>0), задние сзади',
    deer.legs[0].position.z > 0.2 && deer.legs[2].position.z < -0.2,
    `front=${deer.legs[0].position.z} hind=${deer.legs[2].position.z}`)
  check('1d. кабан: голова на +Z', boar.headPivot!.position.z > 0.3, `z=${boar.headPivot!.position.z}`)
  check('1e. заяц: голова на +Z', hare.headPivot!.position.z > 0.1, `z=${hare.headPivot!.position.z}`)

  // ГОЛОВА ВПЕРЕДИ КОРПУСА ПО ХОДУ — через мир-матрицу (ловит
  // старую модель вдоль X: там голова была бы ПОПЕРЁК курса)
  {
    // пугаем оленя: игрок вплотную
    const pClose = deer.pos.clone()
    let checked = 0, ahead = 0
    for (let i = 0; i < 90; i++) {
      fauna.update(1 / 30, pClose, true, true)
      if (deer.state === 'flee' && deer.speed > 4) {
        deer.group.updateMatrixWorld(true)
        const neckW = new THREE.Vector3()
        deer.neck!.getWorldPosition(neckW)
        const fwd = new THREE.Vector3(Math.sin(deer.yaw), 0, Math.cos(deer.yaw))
        const off = neckW.clone().sub(deer.pos)
        off.y = 0
        if (off.length() > 0.2) {
          checked++
          if (off.clone().normalize().dot(fwd) > 0.7) ahead++
        }
      }
    }
    check('1f. ГОЛОВА ВПЕРЕДИ КОРПУСА по курсу (≥90% кадров)', checked > 0 && ahead / checked > 0.9,
      `${ahead}/${checked}`)
  }

  // пастьба: голова НИЖЕ плеч (мировая высота — ловит знак наклона)
  {
    const deer2 = fauna.animals.filter(a => a.kind === 'deer')[1]
    const far = deer2.pos.clone().add(new THREE.Vector3(100, 0, 0))
    let headY = -1, shoulderY = -1
    for (let i = 0; i < 1600; i++) {
      fauna.update(0.05, far, true, true)
      if (deer2.state === 'graze') {
        deer2.group.updateMatrixWorld(true)
        const neckW = new THREE.Vector3()
        deer2.neck!.getWorldPosition(neckW)
        shoulderY = neckW.y - deer2.pos.y
        headY = deer2.neck!.localToWorld(new THREE.Vector3(0, 0.18, 0.58)).y - deer2.pos.y
      }
    }
    check('1g. пастьба: голова НИЖЕ плеч (морда к траве)', headY > 0 && shoulderY > 0 && headY < shoulderY - 0.25,
      `голова=${headY.toFixed(2)} плечо=${shoulderY.toFixed(2)}`)
  }

  // смерть: туша на БОКУ (rotation.z → −π/2, rotation.x ≈ 0)
  {
    const h = fauna.animals.find(a => a.kind === 'hare')!
    fauna.damage(h, 100)
    for (let i = 0; i < 60; i++) fauna.update(1 / 60, new THREE.Vector3(900, 10, 900), true, true)
    check('1h. туша на боку: rot.z→−π/2', Math.abs(h.group.rotation.z + Math.PI / 2) < 0.1,
      `z=${h.group.rotation.z.toFixed(2)}`)
    check('1i. туша НЕ носом: rot.x≈0', Math.abs(h.group.rotation.x) < 0.05,
      `x=${h.group.rotation.x.toFixed(2)}`)
  }
}

// ------------------------------------------------------------
// 2. ПТИЦЫ
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const birds = new BirdSystem(scene, mkRand(4712))
  const gulls = birds.birds.filter(b => b.kind === 'gull')
  const crows = birds.birds.filter(b => b.kind === 'crow')
  check('2a. птиц 16 (8 чаек + 8 ворон)', birds.birds.length === 16 && gulls.length === 8 && crows.length === 8,
    `${birds.birds.length}= ${gulls.length}+${crows.length}`)
  check('2b. якоря чаек над водой', gulls.every(b => terrainHeight(b.anchor.x, b.anchor.z) < -1),
    `дно: ${gulls.map(b => terrainHeight(b.anchor.x, b.anchor.z).toFixed(0)).join('/')}`)
  check('2c. якоря ворон над сушей', crows.every(b => terrainHeight(b.anchor.x, b.anchor.z) > 2))

  // модель: клюв на +Z (children[3] — beak), крылья по X
  const g0 = gulls[0]
  const beak = g0.group.children[3]
  const wingR = g0.group.children[4] as THREE.Group
  check('2d. клюв на +Z (модель по курсу)', beak.position.z > 0.2, `z=${beak.position.z}`)
  check('2e. крылья по X (размах в стороны)',
    Math.abs(wingR.children[0].position.x) > 0.2 && Math.abs(wingR.children[0].position.z) < 0.05,
    `x=${wingR.children[0].position.x}`)

  // симуляция: высота полёта (только soar — снижение к посадке
  // легитимно опускается) и посадка
  const far = new THREE.Vector3(900, 10, 900)
  let minClear = Infinity, landed = 0, gullOnWater = 0
  for (let i = 0; i < 2400; i++) {
    birds.update(0.1, far)
    if (i % 20 === 0) {
      for (const b of birds.birds) {
        if (b.state === 'soar') {
          minClear = Math.min(minClear, b.pos.y - terrainHeight(b.pos.x, b.pos.z))
        }
        if (b.state === 'ground') {
          landed++
          if (b.kind === 'gull' && b.pos.y < 0.6) gullOnWater++
        }
      }
    }
  }
  check('2f. полёт выше рельефа ≥4 м (лес не задевают)', minClear > 4, `мин=${minClear.toFixed(1)} м`)
  check('2g. птицы садятся (есть кадры на земле/воде)', landed > 0, `кадров=${landed}`)
  check('2h. чайка садится НА ВОДУ (y<0.6)', gullOnWater > 0, `кадров=${gullOnWater}`)

  // взлёт от игрока
  {
    const crow = birds.birds.find(b => b.kind === 'crow' && b.state === 'ground')
    if (crow) {
      const near = crow.pos.clone()
      birds.update(0.1, near)
      const stI = crow.state as string
      check('2i. ворона взлетает от игрока <18 м', stI === 'takeoff' || stI === 'soar', stI)
    } else {
      // все в воздухе — садим руками: state=ground и тикаем
      const c2 = crows[0]
      c2.state = 'ground'; c2.stateT = 0; c2.pos.y = terrainHeight(c2.pos.x, c2.pos.z)
      birds.update(0.1, c2.pos.clone())
      const stI = c2.state as string
      check('2i. ворона взлетает от игрока <18 м', stI === 'takeoff' || stI === 'soar', stI)
    }
  }

  // alert: птицы на земле снимаются
  {
    const g = gulls[0]
    g.state = 'ground'; g.stateT = 0
    birds.alert(g.pos.x + 50, g.pos.z)
    const stJ = g.state as string
    check('2j. выстрел в 50 м поднимает птицу с земли', stJ === 'takeoff', stJ)
  }

  // отстрел: сфера → кувырок → тушка на боку
  {
    const g = gulls[1]
    g.state = 'soar'
    const origin = g.pos.clone().add(new THREE.Vector3(0, 0, -10))
    const dir = new THREE.Vector3(0, 0, 1)
    const hit = birds.raycastHit(origin, dir, 30)
    check('2k. рейкаст находит птицу (сфера 0.42)', !!hit && hit.bird === g, hit ? `d=${hit.dist.toFixed(1)}` : 'мимо')
    if (hit) {
      const res = birds.damage(g, 100)
      const stL = g.state as string
      check('2l. урон 100 кладёт птицу (12 HP)', res.killed && stL === 'falling')
      for (let i = 0; i < 400; i++) birds.update(0.05, far)
      const floor = Math.max(terrainHeight(g.pos.x, g.pos.z), -0.05)
      const stM = g.state as string
      check('2m. упала до земли/воды', stM === 'dead' && g.pos.y <= floor + 0.2,
        `y=${g.pos.y.toFixed(1)} дно=${floor.toFixed(1)} state=${stM}`)
      check('2n. тушка на боку (rot.z=π/2)', Math.abs(Math.abs(g.group.rotation.z) - Math.PI / 2) < 0.1,
        `z=${g.group.rotation.z.toFixed(2)}`)
    }
  }
}

// ------------------------------------------------------------
// 3. БАБОЧКИ
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const bfs = new ButterflySystem(scene, mkRand(4713))
  check('3a. бабочек 10', bfs.butterflies.length === 10, `${bfs.butterflies.length}`)
  const far = new THREE.Vector3(900, 10, 900)
  for (let i = 0; i < 200; i++) bfs.update(0.05, far)
  const nearHome = bfs.butterflies.every(b =>
    Math.hypot(b.pos.x - b.home.x, b.pos.z - b.home.z) < 16)
  check('3b. порхают у дома (≤16 м)', nearHome)
  // испуг: игрок в 2 м — скорость > 2
  const bf = bfs.butterflies[0]
  const v0 = bf.speed
  for (let i = 0; i < 5; i++) bfs.update(0.05, bf.pos.clone())
  check('3c. вспархивает от игрока (скорость >2)', bf.speed > 2, `v=${bf.speed.toFixed(1)} (было ${v0.toFixed(1)})`)
  for (let i = 0; i < 200; i++) bfs.update(0.05, far)
}

// ------------------------------------------------------------
// 4. СТОГА (реплика предохранителя buildWorld — hayOk+спираль)
// ------------------------------------------------------------
{
  const towns = generateTowns()
  const hayOk = (x: number, z: number): boolean => {
    if (onRoadTest(x, z, 5)) return false
    if (terrainHeight(x, z) < 2) return false
    for (const t of towns) {
      for (const b of t.buildings) {
        if (Math.abs(x - b.cx) < b.w / 2 + 3.2 && Math.abs(z - b.cz) < b.d / 2 + 3.2) return false
      }
    }
    for (const p of HAMLET_PADS) {
      if (Math.abs(x - p.x) < p.hw + 3.2 && Math.abs(z - p.z) < p.hd + 3.2) return false
    }
    return true
  }
  const haySpots: { x: number; z: number }[] = [
    { x: -270, z: -111 }, { x: -248, z: -114 }, { x: -266, z: -124 },
    { x: 8, z: 236 }, { x: 24, z: 246 }, { x: 10, z: 260 },
  ]
  let placed = 0
  const placedAt: [number, number][] = []
  for (const sp of haySpots) {
    let x = sp.x, z = sp.z
    let ok = hayOk(x, z)
    for (let r = 4; !ok && r <= 12; r += 4) {
      for (let a = 0; a < 8 && !ok; a++) {
        const cx2 = sp.x + Math.cos(a * Math.PI / 4) * r
        const cz2 = sp.z + Math.sin(a * Math.PI / 4) * r
        if (hayOk(cx2, cz2)) { x = cx2; z = cz2; ok = true }
      }
    }
    if (ok) { placed++; placedAt.push([x, z]) }
  }
  check('4a. все 6 стогов находят место (дороги/строения/хуторы/суша)', placed === 6, `${placed}/6`)
  const onField = placedAt.filter(([x, z]) => x < -240 && z > -130 && z < -100).length
  check('4b. 3 стога на пшеничном поле', onField === 3, `${onField}`)
  const nearFarm = placedAt.filter(([x, z]) => Math.hypot(x - 40, z - 180) < 110).length
  check('4c. 3 стога у Фермы «Заречье»', nearFarm === 3, `${nearFarm}`)
}

// ------------------------------------------------------------
// 5. ПЛЯЖ САНАТОРИЯ (дизайн-координаты пропсов v47)
// ------------------------------------------------------------
{
  const umbrellas: [number, number][] = [
    [219.2, 188.2], [219.8, 190.8], [219.4, 199.4], [219.9, 201.6], [218.6, 203.2],
  ]
  const loungers: [number, number][] = [
    [217.6, 187.4], [218.3, 189.6], [220.3, 192.4],
    [217.9, 198.2], [218.6, 200.6], [220.2, 201.8], [218.0, 203.4],
  ]
  const props = [...umbrellas, ...loungers, [219.4, 191.6], [218.2, 189.8]]
  // коридор пирса: x ≥ 213, |z−pierZ| ≤ 1.6
  const pierZ = SANATORIUM.pierZ
  const inPier = props.filter(([x, z]) => x >= 213 && Math.abs(z - pierZ) <= 1.6)
  check('5a. пропсы не в коридоре пирса', inPier.length === 0, `задетых: ${inPier.length}`)
  // все на сухой полосе пляжа x ∈ [217, 220.8]
  const inBand = props.every(([x]) => x >= 217 && x <= 220.8)
  check('5b. пропсы на полосе пляжа (x 217..220.8)', inBand)
  // высота опоры: бенч/спуск 0.1..3.5 (не в воде и не в обрыве);
  // пляжная полоса v41 вшита в terrainHeight — функция точна здесь
  let minY = Infinity, maxY = -Infinity
  for (const [x, z] of props) {
    const h = terrainHeight(x, z)
    minY = Math.min(minY, h); maxY = Math.max(maxY, h)
  }
  check('5c. опоры на песке (meshHeight 0.1..3.5)', minY > 0.1 && maxY < 3.5,
    `min=${minY.toFixed(2)} max=${maxY.toFixed(2)}`)
  // лодочный сарай (S.pierX−4, S.pierZ−10) не задет (≥3 м)
  const shed = [SANATORIUM.pierX - 4, SANATORIUM.pierZ - 10]
  const nearShed = props.filter(([x, z]) => Math.hypot(x - shed[0], z - shed[1]) < 4.2)
  check('5d. не задет лодочный сарай', nearShed.length === 0, `близких: ${nearShed.length}`)
}

console.log(`\n${fail === 0 ? '✓ ALL OK' : '✗ ЕСТЬ ПРОБЛЕМЫ'}: ${pass} прошло, ${fail} упало`)
if (fail > 0) process.exit(1)
