// ============================================================
// v11: юнит-тест физики ЛЕСТНИЦ (2 этаж) и ПАНДУСОВ мостов.
// Headless: коллайдеры строятся по числам world.ts, физика —
// реальный physics.ts. Запуск: bun scripts/test_stairs.ts
// ============================================================

import * as THREE from 'three'
import { buildColliderGrid, resolveCollisions, floorHeight } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'
import { detectBridges, bridgeDeckY, groundHeight, BRIDGES } from '../src/lib/game/bridges'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ------------------------------------------------------------
// 1. Двухэтажка: коллайдеры 1:1 по числам world.ts (buildHouse)
// Точка (60,60): рельеф там РОВНО 22.0 (внутри зоны ЦЕНТРАЛЬНОГО,
// вне зоны выравнивания военной базы — проверено отдельным зондом)
// ------------------------------------------------------------
const baseY = 22
const cx = 60, cz = 60
const w = 10, d = 9, h = 6.4
const T = 0.35
const doorW = 1.6
const colliders: Collider[] = []

// 4 стены, дверь на юге (как doorSide=2)
const wall = (cxw: number, czw: number, hx: number, hz: number) =>
  colliders.push({ kind: 'box', cx: cxw, cz: czw, y0: baseY, y1: baseY + h, hx, hz })
wall(cx, cz - d / 2, w / 2, T / 2)                     // север
wall(cx + w / 2, cz, T / 2, d / 2)                     // восток
wall(cx - w / 2, cz, T / 2, d / 2)                     // запад
// юг с проёмом двери
const segW = (w - doorW) / 2
wall(cx - (doorW / 2 + segW / 2), cz + d / 2, segW / 2, T / 2)
wall(cx + (doorW / 2 + segW / 2), cz + d / 2, segW / 2, T / 2)

// лестница (addStairs, 10 ступеней, dir 'n')
const stairX = cx - w / 2 + 0.7
const stairZ = cz + d / 2 - 0.5
for (let i = 0; i < 10; i++) {
  const y1 = baseY + 0.32 * (i + 1)
  const zoff = -(0.25 + i * 0.5)
  colliders.push({ kind: 'box', cx: stairX, cz: stairZ + zoff, y0: y1 - 0.32, y1, hx: 0.575, hz: 0.25 })
}
// перекрытие 2 этажа (v11: плиты внахлёст, без щели)
const floorY = baseY + 3.2
colliders.push({ kind: 'box', cx: cx + 0.55, cz, y0: floorY - 0.125, y1: floorY + 0.125, hx: (w - 1.3) / 2, hz: d / 2 })
const slab2len = d - 5.5
colliders.push({ kind: 'box', cx: cx - w / 2 + 0.7, cz: cz - d / 2 + slab2len / 2, y0: floorY - 0.125, y1: floorY + 0.125, hx: 0.78, hz: slab2len / 2 })

buildColliderGrid(colliders)

// ------------------------------------------------------------
// Симуляция игрока: точная копия updateGround (v11) из player.ts
// ------------------------------------------------------------
interface P { pos: THREE.Vector3; velY: number; grounded: boolean }
function step(p: P, dt: number, dirX: number, dirZ: number, speed: number) {
  const dist = speed * dt
  const steps = Math.max(1, Math.min(24, Math.ceil(dist / 0.22)))
  for (let s = 0; s < steps; s++) {
    p.pos.x += dirX * dist / steps
    p.pos.z += dirZ * dist / steps
    resolveCollisions(p.pos, 0.4, 1.8, p.pos.y)
  }
  const fy = floorHeight(p.pos.x, p.pos.z, p.pos.y)
  if (p.grounded) {
    const dy = fy - p.pos.y
    if (dy >= -0.65) p.pos.y = fy
    else { p.grounded = false; p.velY = 0 }
  }
  if (!p.grounded) {
    p.velY -= 16 * dt
    p.pos.y += p.velY * dt
    if (p.velY <= 0 && p.pos.y <= fy) {
      p.pos.y = fy; p.velY = 0; p.grounded = true
    }
  }
}

const DT = 1 / 60
// WALK (5.5 м/с), SPRING (8.6), CROUCH (3.1) — все должны подняться
for (const [label, speed] of [['шагом', 5.5], ['бегом', 8.6], ['вползеприсев', 3.1]] as [string, number][]) {
  const p: P = { pos: new THREE.Vector3(stairX, baseY, cz + d / 2 - 0.6), velY: 0, grounded: true }
  let minY = Infinity
  let maxFrameDrop = 0
  let prevY = p.pos.y
  let climbed = false
  let frames = 0
  while (p.pos.z > cz - d / 2 + 1 && frames < 60 * 30) {
    step(p, DT, 0, -1, speed)
    if (p.pos.y > baseY + 0.3) climbed = true
    if (climbed) minY = Math.min(minY, p.pos.y)
    maxFrameDrop = Math.max(maxFrameDrop, prevY - p.pos.y)
    prevY = p.pos.y
    frames++
  }
  const onFloor2 = Math.abs(p.pos.y - (floorY + 0.125)) < 0.01
  check(`подъём на 2 этаж ${label} (${speed} м/с)`, onFloor2,
    `y=${p.pos.y.toFixed(2)} (этаж2=${(floorY + 0.125).toFixed(2)}), z=${p.pos.z.toFixed(2)}, кадров=${frames}`)
  check(`  без провалов ниже ступеней ${label}`, minY > baseY + 0.3, `minY=${minY === Infinity ? '—' : minY.toFixed(2)}`)
  check(`  без дёрганья ${label}`, maxFrameDrop < 0.7, `макс. спуск/кадр=${maxFrameDrop.toFixed(2)}`)
}

// спуск с 2 этажа: по лестнице до нижней ступени, затем вбок — на пол
{
  const p: P = { pos: new THREE.Vector3(stairX, floorY + 0.125, cz - 2.5), velY: 0, grounded: true }
  let frames = 0
  let maxFrameDrop = 0
  let prevY = p.pos.y
  while (frames < 60 * 30) {
    step(p, DT, 0, 1, 5.5)
    maxFrameDrop = Math.max(maxFrameDrop, prevY - p.pos.y)
    prevY = p.pos.y
    frames++
    if (p.pos.z > cz + d / 2 - 1.7) break // упёрлись в южную стену над нижней ступенью
  }
  // сход вбок с нижней ступени (она у стены — выходим через восток)
  while (frames < 60 * 30) {
    step(p, DT, 1, 0, 5.5)
    prevY = p.pos.y
    frames++
    if (p.pos.y <= baseY + 0.01) break
  }
  check('спуск с 2 этажа до 1', Math.abs(p.pos.y - baseY) < 0.01, `y=${p.pos.y.toFixed(2)}`)
  check('  спуск плавный (без свободного падения)', maxFrameDrop < 0.7, `макс. спуск/кадр=${maxFrameDrop.toFixed(2)}`)
}

// стойка на стыке «верхняя ступень ↔ перекрытие» (раньше — щель 0.1 м)
{
  const p: P = { pos: new THREE.Vector3(stairX, baseY + 3.2, cz + d / 2 - 5.25), velY: 0, grounded: true }
  for (let f = 0; f < 120; f++) step(p, DT, 0, 0, 0) // стоим 2 секунды
  check('стойка на стыке ступень/перекрытие — не проваливается', p.pos.y > baseY + 2.5, `y=${p.pos.y.toFixed(2)}`)
}

// переход через стык плит slab2→slab1 (восток)
{
  const p: P = { pos: new THREE.Vector3(cx - w / 2 + 0.7, floorY + 0.125, cz - 2), velY: 0, grounded: true }
  let minY = p.pos.y
  for (let f = 0; f < 200; f++) {
    step(p, DT, 1, 0, 5.5)
    minY = Math.min(minY, p.pos.y)
    if (p.pos.x > cx + 2) break
  }
  check('переход плита-над-лестницей → пол 2 этажа', p.pos.x > cx + 2 && minY > floorY, `x=${p.pos.x.toFixed(2)}, minY=${minY.toFixed(2)}`)
}

// прыжок на 2 этаже — приземляемся обратно, не улетаем сквозь
{
  const p: P = { pos: new THREE.Vector3(cx + 1.5, floorY + 0.125, cz), velY: 5.8, grounded: false }
  let frames = 0
  while (!p.grounded && frames < 200) { step(p, DT, 0, 0, 0); frames++ }
  check('прыжок на 2 этаже — приземление на пол', p.grounded && Math.abs(p.pos.y - (floorY + 0.125)) < 0.01,
    `y=${p.pos.y.toFixed(2)}, кадров=${frames}`)
}

// сходим с края 2 этажа в лестничный проём → падение на ступени, не сквозь пол
{
  const p: P = { pos: new THREE.Vector3(stairX, floorY + 0.125, cz + d / 2 - 4.0), velY: 0, grounded: true }
  let frames = 0
  while (frames < 90) { step(p, DT, 0, 1, 0); frames++ }  // «падаем» 1.5 с без движения
  const landed = p.grounded && p.pos.y > baseY + 1
  check('падение с 2 этажа на ступени (не сквозь)', landed, `y=${p.pos.y.toFixed(2)}, grounded=${p.grounded}`)
}

// ------------------------------------------------------------
// 2. Мосты: пандусы плавные (интерполяция), ходьба/езда ровная
// ------------------------------------------------------------
detectBridges()
check('мосты обнаружены', BRIDGES.length >= 5, `мостов: ${BRIDGES.length}`)

for (const b of BRIDGES) {
  // непрерывность профиля палубы: шаг высоты между точками 0.5 м
  let maxStep = 0
  let prev = bridgeDeckY(b, b.x0, b.z0)
  for (let s = 0.5; s <= b.len; s += 0.5) {
    const y = bridgeDeckY(b, b.x0 + b.ux * s, b.z0 + b.uz * s)
    maxStep = Math.max(maxStep, Math.abs(y - prev))
    prev = y
  }
  check(`${b.name}: палуба без «ступеней» (шаг ≤ 0.1 м/0.5 м)`, maxStep <= 0.1, `макс.шаг=${maxStep.toFixed(3)}`)
}

// прогулка по самому длинному мосту (КАМЕНСКИЙ): с юга на север
{
  const b = BRIDGES.reduce((a, c) => (c.len > a.len ? c : a), BRIDGES[0])
  const p: P = { pos: new THREE.Vector3(b.x0 + b.ux * 1, groundHeight(b.x0 + b.ux * 1, b.z0 + b.uz * 1), b.z0 + b.uz * 1), velY: 0, grounded: true }
  let minY = p.pos.y
  let airborneFrames = 0
  let frames = 0
  while (frames < 60 * 90) {
    step(p, DT, b.ux, b.uz, 8.6)   // бег вдоль оси
    if (!p.grounded) airborneFrames++
    minY = Math.min(minY, p.pos.y - 0.001)
    frames++
    const s = (p.pos.x - b.x0) * b.ux + (p.pos.z - b.z0) * b.uz
    if (s >= b.len - 1) break
  }
  const reached = (p.pos.x - b.x0) * b.ux + (p.pos.z - b.z0) * b.uz >= b.len - 1.2
  check(`${b.name}: пробежка по пандусу до конца (${b.len.toFixed(0)} м)`, reached,
    `s=${((p.pos.x - b.x0) * b.ux + (p.pos.z - b.z0) * b.uz).toFixed(1)} / ${b.len.toFixed(1)}`)
  check('  палуба не «встряхивает» (в воздухе ≤ 3 кадров подряд)', airborneFrames <= 3, `кадров в воздухе: ${airborneFrames}`)
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ ПРОШЛИ ✓' : `\nПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
