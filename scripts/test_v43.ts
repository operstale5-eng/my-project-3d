// ============================================================
// test_v43.ts — юнит-тесты v43 «ПОСТУПЬ+ГАЗОН»:
//  1. ВОРОТА: транзит Р-3 через угол базы (восток z≈−155 у
//     Дубковского моста, юг x≈45); НИ ОДНОЙ панели забора
//     ниже 2.85 м над полотном/мостом (КПП-балка 2.95 — не блокатор)
//  2. ГАЗОН: рельеф не торчит над плитами полотна (эмуляция
//     билинейных плит на сетке сэмплов карвинга, 5×3 сэмплов)
//  3. ФАУНА: 7 зайцев, спавны валидны; заяц: бегство <15 м,
//     зигзаг (смена направления), 30 HP, килл с одного болта+
//     рейкаст по сфере; анимация: ноги в РАЗНЫХ фазах на шагу,
//     галоп — подпрыгивание корпуса, хвост-«флаг» при бегстве,
//     пастьба — голова вниз, детёныш догоняет мать
//  4. МОСТЫ: те же 8 мостов, длины в допуске (Р-11 ФОРТОВЫЙ на месте)
// Запуск: bun scripts/test_v43.ts
// ============================================================
import * as THREE from 'three'
import {
  planFence, roadGates, terrainHeight, ROAD_LINKS, TOWNS_LAYOUT, ROAD_AXES,
} from '../src/lib/game/world'
import type { FenceGate } from '../src/lib/game/world'
import { bridgeAt, roadSurfaceY, detectBridges, BRIDGES } from '../src/lib/game/bridges'
import { FaunaSystem } from '../src/lib/game/fauna'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

detectBridges(generateTownsSafe())
function generateTownsSafe() {
  // generateTowns ленив и дорог только в первый раз
  const mod = require('../src/lib/game/world')
  return mod.generateTowns()
}

// ---------- 1. ВОРОТА ----------
{
  const MIL = { x: 60, z: -140, R: 95 }
  const FARM = { x: 40, z: 180, R: 52 }
  const milGates: FenceGate[] = [
    { side: 0, at: MIL.x, w: 12 },
    { side: 2, at: MIL.x, w: 12 },
    ...roadGates(MIL.x, MIL.z, MIL.R, 12),
  ]
  const farmGates: FenceGate[] = [
    { side: 2, at: FARM.x, w: 4 },
    ...roadGates(FARM.x, FARM.z, FARM.R, 10),
  ]
  const milRG = roadGates(MIL.x, MIL.z, MIL.R, 12)
  const r3e = milRG.find(g => g.side === 1 && Math.abs(g.at - -155) < 1)
  const r3s = milRG.filter(g => g.side === 2).find(g => Math.abs(g.at - 45) < 1)
  check('1a. Р-3 транзит: восток базы z≈−155 (у Дубковского моста)', !!r3e, r3e ? `z=${r3e.at.toFixed(1)} w=${r3e.w}` : 'нет')
  check('1b. Р-3 транзит: юг базы x≈45', !!r3s, r3s ? `x=${r3s.at.toFixed(1)} w=${r3s.w}` : 'нет')

  // ни одной панели ниже 2.85 над землёй на полотне/мосту
  function roadGap(x: number, z: number): number {
    let best = Infinity
    for (const r of ROAD_AXES) {
      const abx = r.bx - r.ax, abz = r.bz - r.az
      const L2 = abx * abx + abz * abz || 1e-9
      const t = Math.max(0, Math.min(1, ((x - r.ax) * abx + (z - r.az) * abz) / L2))
      const d = Math.hypot(x - (r.ax + abx * t), z - (r.az + abz * t)) - r.hw
      if (d < best) best = d
    }
    return best
  }
  for (const [name, segs] of [['база', planFence(MIL.x, MIL.z, MIL.R, 'concrete', milGates)], ['ферма', planFence(FARM.x, FARM.z, FARM.R, 'wood', farmGates)]] as [string, ReturnType<typeof planFence>][]) {
    let blockers = 0, onBridge = 0
    for (const s of segs) {
      if (!s.col) continue
      const reach = Math.max(s.col.hx, s.col.hz)
      const ground = terrainHeight(s.x, s.z)
      const low = s.col.y0 < ground + 2.85
      if (low && roadGap(s.x, s.z) < reach) blockers++
      if (low) {
        for (const b of BRIDGES) {
          const dx = s.x - b.x0, dz = s.z - b.z0
          const along = dx * b.ux + dz * b.uz
          const across = dx * b.px + dz * b.pz
          if (along > -reach && along < b.len + reach && Math.abs(across) < b.halfW + 0.4 + reach) { onBridge++; break }
        }
      }
    }
    check(`1c. забор ${name}: 0 блокаторов на полотне`, blockers === 0, `${blockers} шт`)
    check(`1d. забор ${name}: 0 блокаторов на мостах`, onBridge === 0, `${onBridge} шт`)
  }
  // ферма: как раньше — 3 дороги-ворота (Р-5, Р-18) + калитка
  check('1e. ферма: ворота без изменений (Р-18 восток z≈179)', !!roadGates(FARM.x, FARM.z, FARM.R, 10).find(g => g.side === 1 && Math.abs(g.at - 179) < 0.3))
}

// ---------- 2. ГАЗОН (рельеф над плитами) ----------
{
  const roadY = (x: number, z: number) => roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06
  let poke = 0, worst = 0
  ROAD_LINKS.forEach(([ai, bi]) => {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const n = Math.max(2, Math.ceil(len / 3.5))
    const ux = (b.x - a.x) / n, uz = (b.z - a.z) / n
    for (let i = 0; i < n; i++) {
      const x0 = a.x + ux * i, z0 = a.z + uz * i
      const x1 = a.x + ux * (i + 1), z1 = a.z + uz * (i + 1)
      const dx = x1 - x0, dz = z1 - z0
      const L = Math.hypot(dx, dz) || 1e-6
      const px = -dz / L, pz = dx / L
      const h0 = roadY(x0, z0), h1 = roadY(x1, z1)
      for (let a2 = 0; a2 <= 4; a2++) {
        for (let b2 = 0; b2 <= 2; b2++) {
          const u = a2 / 4, v = b2 / 2
          const sx = (x0 - px * 3.5) * (1 - u) * (1 - v) + (x0 + px * 3.5) * (1 - u) * v + (x1 + px * 3.5) * u * v + (x1 - px * 3.5) * u * (1 - v)
          const sz = (z0 - pz * 3.5) * (1 - u) * (1 - v) + (z0 + pz * 3.5) * (1 - u) * v + (z1 + pz * 3.5) * u * v + (z1 - pz * 3.5) * u * (1 - v)
          const py = h0 * (1 - u) + h1 * u
          const terr = terrainHeight(sx, sz)
          // перекрёсток: точка в полосе другой дороги — её плиты закрывают
          let covered = false
          for (const r of ROAD_AXES) {
            const abx = r.bx - r.ax, abz = r.bz - r.az
            const L2 = abx * abx + abz * abz || 1e-9
            const t = Math.max(0, Math.min(1, ((sx - r.ax) * abx + (sz - r.az) * abz) / L2))
            if (Math.hypot(sx - (r.ax + abx * t), sz - (r.az + abz * t)) < 3.4) { covered = true; break }
          }
          if (!covered && terr > py + 0.02 && terr > 0.6) { poke++; worst = Math.max(worst, terr - py) }
        }
      }
    }
  })
  check('2a. рельеф выше полотна: ≤2 точек (было 411)', poke <= 2, `точек=${poke}, худшая=${worst.toFixed(2)} м`)
}

// ---------- 3. ФАУНА ----------
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
{
  const scene = new THREE.Scene()
  const fauna = new FaunaSystem(scene, mulberry32(777))
  const hares = fauna.animals.filter(a => a.kind === 'hare')
  check('3a. зайцев 7', hares.length === 7, `${hares.length}`)
  check('3b. зайцы на суше (h≥2)', hares.every(a => terrainHeight(a.pos.x, a.pos.z) >= 2))
  check('3c. зайцы вне городов (r+25)', hares.every(a => {
    for (const t of TOWNS_LAYOUT) if (Math.hypot(a.pos.x - t.x, a.pos.z - t.z) < t.radius + 25) return false
    return true
  }))
  check('3d. зайцы вне полотна (≥7)', hares.every(a => {
    for (const r of ROAD_AXES) {
      const abx = r.bx - r.ax, abz = r.bz - r.az
      const L2 = abx * abx + abz * abz || 1e-9
      const t = Math.max(0, Math.min(1, ((a.pos.x - r.ax) * abx + (a.pos.z - r.az) * abz) / L2))
      if (Math.hypot(a.pos.x - (r.ax + abx * t), a.pos.z - (r.az + abz * t)) < 7) return false
    }
    return true
  }))
  check('3e. заяц: 30 HP', hares.every(a => a.hp === 30 && a.maxHp === 30))

  // бегство игрока < 15 м + ЗИГЗАГ (смена направления)
  const h0 = hares[0]
  const p = h0.pos.clone()
  for (let i = 0; i < 30; i++) fauna.update(1 / 60, p, true, true)
  check('3f. заяц бежит при игроке <15 м', h0.state === 'flee', h0.state)
  // ЗИГЗАГ: zigDir переворачивается (курс виляет); трек пути — не прямая
  let flips = 0
  let lastZig = h0.zigDir
  const track: THREE.Vector3[] = [h0.pos.clone()]
  for (let i = 0; i < 420; i++) {
    fauna.update(1 / 60, p, true, true)
    if (h0.zigDir !== lastZig) { flips++; lastZig = h0.zigDir }
    if (i % 60 === 59) track.push(h0.pos.clone())
  }
  check('3g. заяц бежит ЗИГЗАГОМ (переворотов курса ≥2)', flips >= 2, `${flips} переворотов`)
  // виляние курса: сэмплы yaw каждые 0.1 с — развёртка ±2π, размах и смены
  {
    const raw: number[] = []
    const pp = h0.pos.clone()
    for (let i = 0; i < 600; i++) {
      // игрок «гонится» в 2 м позади — заяц всё время в бегстве
      // (вектор бегства не нулевой; иначе убежит >90 м и успокоится)
      pp.set(h0.pos.x + 2, 0, h0.pos.z)
      fauna.update(1 / 60, pp, true, true)
      if (i % 6 === 0) raw.push(h0.yaw)
    }
    const yaws: number[] = raw.slice()
    for (let i = 1; i < yaws.length; i++) {
      let d = yaws[i] - yaws[i - 1]
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      yaws[i] = yaws[i - 1] + d
    }
    let range = 0, swings = 0
    for (let i = 0; i < yaws.length; i++) {
      for (const j of [i + 2, i + 5]) {
        if (j >= yaws.length) continue
        range = Math.max(range, Math.abs(yaws[j] - yaws[i]))
      }
    }
    for (let i = 2; i + 2 < yaws.length; i++) {
      const d1 = yaws[i] - yaws[i - 2], d2 = yaws[i + 2] - yaws[i]
      if (Math.abs(d1) > 0.06 && Math.abs(d2) > 0.06 && Math.sign(d1) !== Math.sign(d2)) swings++
    }
    check('3g₂. курс виляет (размах ≥0.4 рад, ≥4 смен)', range >= 0.4 && swings >= 4, `размах=${range.toFixed(2)} рад, смен=${swings}`)
  }
  check('3h. заяц набирает скорость (не телепортом)', h0.speed > 3 && h0.speed <= 9.6, `v=${h0.speed.toFixed(1)}`)

  // килл с одного выстрела + рейкаст по сфере тела
  const origin = new THREE.Vector3(h0.pos.x + 4, h0.pos.y + 0.35, h0.pos.z)
  const dir = new THREE.Vector3(-1, 0, 0).normalize()
  const hit = fauna.raycastHit(origin, dir, 10)
  check('3i. рейкаст находит зайца (сфера 0.32·scale)', !!hit && hit.animal === h0, hit ? `dist=${hit.dist.toFixed(2)}` : 'мимо')
  if (hit) {
    const res = fauna.damage(h0, 60)
    check('3j. урон 60 убивает зайца (30 HP)', res.killed === true && !h0.alive)
  }
  // туша падает
  for (let i = 0; i < 60; i++) fauna.update(1 / 60, p, true, true)
  check('3k. туша упала на бок (rot.z→−π/2)', Math.abs(h0.group.rotation.z + Math.PI / 2) < 0.1, `z=${h0.group.rotation.z.toFixed(2)}`)

  // alert → заяц в 60 м от выстрела бежит
  const h1 = hares[1]
  fauna.alert(h1.pos.x + 50, h1.pos.z)
  check('3l. выстрел в 50 м — заяц бежит', h1.state === 'flee', h1.state)

  // АНИМАЦИЯ: ноги в разных фазах на шагу (4-тактный аллюр оленя)
  {
    const deer = fauna.animals.filter(a => a.kind === 'deer')[0]
    // игрок в 100 м: ближе радиуса видимости 420 (анимация тикает),
    // дальше радиуса испуга 26 (олень спокоен)
    const near = deer.pos.clone().add(new THREE.Vector3(100, 0, 0))
    // дождаться фазы wander с ходьбой и снять углы ног
    let legUniq = -1
    for (let i = 0; i < 1600 && legUniq < 0; i++) {
      fauna.update(0.05, near, true, true)
      if (deer.state === 'wander' && deer.speed > 0.8) {
        const rots = deer.legs.map(l => Number(l.rotation.x.toFixed(4)))
        const uniq = new Set(rots).size
        if (uniq >= 3) legUniq = uniq
        else if (i > 1200) legUniq = uniq // «что есть» к концу
      }
    }
    check('3m. олень: ноги в РАЗНЫХ фазах (≥3 уникальных углов)', legUniq >= 3, `${legUniq} из 4`)
    // пастьба: шея опущена (анимация видна с 100 м)
    // v47: модель перестроена вперёд по +Z — наклон шеи на оси X
    let grazeNeck = -1
    for (let i = 0; i < 1600; i++) {
      fauna.update(0.05, near, true, true)
      if (deer.state === 'graze' && deer.neck) grazeNeck = deer.neck.rotation.x
    }
    check('3n. пастьба: шея опущена (rot.x > 0.6)', grazeNeck > 0.6, `x=${grazeNeck.toFixed(2)}`)
    // хвост-«флаг» при бегстве
    const pClose = deer.pos.clone()
    for (let i = 0; i < 40; i++) fauna.update(0.05, pClose, true, true)
    const flagZ = deer.tail ? deer.tail.rotation.x : 0
    check('3o. хвост-«флаг» поднят при бегстве (rot.x > 0.6)', flagZ > 0.6, `x=${flagZ.toFixed(2)}`)
    // галоп: корпус подпрыгивает (torso.position.y > 0 в какой-то кадр)
    let bobbed = false
    for (let i = 0; i < 60; i++) {
      fauna.update(1 / 30, pClose, true, true)
      if (deer.torso.position.y > 0.01) bobbed = true
    }
    check('3p. галоп: корпус подпрыгивает (torso.y > 0)', bobbed)
    // скорость разгоняется плавно: за 0.5 с не больше 5.5 м/с
    const deer2 = fauna.animals.filter(a => a.kind === 'deer')[1]
    const v0 = deer2.speed
    for (let i = 0; i < 10; i++) fauna.update(0.05, deer2.pos.clone(), true, true)
    const v1 = deer2.speed
    check('3q. разгон плавный (≤5.5 м/с за 0.5 с)', v1 - v0 <= 5.5, `v0=${v0.toFixed(1)} v1=${v1.toFixed(1)}`)
  }

  // детёныш следует за матерью
  {
    const fawn = fauna.animals.find(a => a.kind === 'deer' && a.mother)
    check('3r. детёныш привязан к матери', !!fawn && !!fawn.mother!.alive)
    if (fawn) {
      const mother = fawn.mother!
      const farAway = new THREE.Vector3(800, 10, 800)
      for (let i = 0; i < 1200; i++) fauna.update(0.05, farAway, true, true)
      const d = fawn.pos.distanceTo(mother.pos)
      check('3s. детёныш держится у матери (≤14 м в wander)', d <= 14, `d=${d.toFixed(1)}`)
    }
  }

  // кабан: таран — голова низко + корпус подан вперёд
  {
    const boar = fauna.animals.find(a => a.kind === 'boar')!
    const pb = boar.pos.clone().add(new THREE.Vector3(0, 1, 0))
    for (let i = 0; i < 60; i++) fauna.update(1 / 30, pb, true, true)
    const headZ = boar.headPivot ? boar.headPivot.rotation.x : 0
    check('3t. кабан в таране: голова низко (rot.x ≈ 0.16±0.1)', Math.abs(headZ - 0.16) < 0.1, `x=${headZ.toFixed(2)}`)
  }
}

// ---------- 4. МОСТЫ ----------
{
  const expected: Record<string, number> = {
    'КАМЕНСКИЙ МОСТ': 366, 'ДУБКОВСКИЙ МОСТ': 224, 'ЖЕЛЕЗНЫЙ МОСТ': 124,
    'ЗАТОНСКИЙ МОСТ': 156, 'ФОРТОВЫЙ МОСТ': 54, 'ЛУГОВО-ЛЕСНОЙ МОСТ': 148,
    'РУМБОВСКИЙ МОСТ': 76, 'ПОЛДЕНСКИЙ МОСТ': 74,
  }
  check('4a. мостов 9 (8 старых + v44 ЛУЧЕЗАРНЫЙ на Р-21)', BRIDGES.length === 9, `${BRIDGES.length}`)
  for (const [name, want] of Object.entries(expected)) {
    const b = BRIDGES.find(x => x.name === name)
    check(`4b. ${name}: длина ≈${want} (±6)`, !!b && Math.abs(b.len - want) <= 6, b ? `len=${b.len.toFixed(0)}` : 'нет')
  }
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ v43 ПРОЙДЕНЫ' : `\nПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
