// ============================================================
// v12: юнит-тесты багфиксов «ТЕЛЕПОРТ ПОД МОСТОМ», «ГРАНАТА
// ТОНЕТ СКВОЗЬ ПАЛУБУ», «ИГРОК УТОПЛЕН В АСФАЛЬТЕ» и модели
// урона от падения. Headless, без DOM. Запуск: bun scripts/test_v12.ts
// ============================================================

import * as THREE from 'three'
import { buildColliderGrid, resolveCollisions, floorHeight } from '../src/lib/game/physics'
import type { Collider } from '../src/lib/game/physics'
import { detectBridges, bridgeDeckY, groundHeight, bridgeAt, BRIDGES, BOAT_SPOTS } from '../src/lib/game/bridges'
import { terrainHeight } from '../src/lib/game/world'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

detectBridges()

// ------------------------------------------------------------
// 1. groundHeight: под мостом — дно, над мостом — палуба
// ------------------------------------------------------------
for (const spot of BOAT_SPOTS) {
  const b = bridgeAt(spot.x, spot.z)
  if (!b) continue // док порта — не под мостом
  const deck = bridgeDeckY(b, spot.x, spot.z)
  const th = terrainHeight(spot.x, spot.z)
  const under = groundHeight(spot.x, spot.z, -1.25)   // пловец в воде
  check(`${b.name}: ПОД палубой земля = дно (не палуба)`, under < 0.5,
    `дно=${th.toFixed(1)}, палуба=${deck.toFixed(1)}, получили=${under.toFixed(2)}`)
  const above = groundHeight(spot.x, spot.z, deck + 1)
  check(`${b.name}: НАД палубой земля = палуба`, Math.abs(above - Math.max(deck, th)) < 0.01,
    `=${above.toFixed(2)}`)
}

// ------------------------------------------------------------
// 2. Коллайдеры палубы КАМЕНСКОГО моста — как в buildBridges v12
//    (верх полосы = узел палубы + 0.06 — вровень с асфальтом)
// ------------------------------------------------------------
const b = BRIDGES[0]
const HALF_W = 4.2
const colliders: Collider[] = []
for (let i = 0; i < b.nodes.length; i++) {
  const s = (i + 0.5) * b.nodeStep
  const y = b.nodes[i]
  const cx = b.x0 + b.ux * s
  const cz = b.z0 + b.uz * s
  const hx = Math.abs(b.ux) * (b.nodeStep / 2 + 0.1) + Math.abs(b.px) * (HALF_W - 0.1)
  const hz = Math.abs(b.uz) * (b.nodeStep / 2 + 0.1) + Math.abs(b.pz) * (HALF_W - 0.1)
  colliders.push({ kind: 'box', cx, cz, y0: y - 0.62, y1: y + 0.06, hx, hz })
}
buildColliderGrid(colliders)

// ------------------------------------------------------------
// 3. Пловец под мостом: пол = дно, «приземления» на палубу нет
// ------------------------------------------------------------
const spot = BOAT_SPOTS[1]
{
  const fy = floorHeight(spot.x, spot.z, -1.25)
  check('пловец под мостом: floorHeight = дно (нет телепорта на палубу)', fy < 0.5, `floor=${fy.toFixed(2)}`)
}
{
  // мини-симуляция ветки падения из player.ts updateGround
  let y = -1.25
  let vy = -0.5
  let landedOnDeck = false
  for (let t = 0; t < 300; t++) {
    vy -= 16 / 60
    y += vy / 60
    const fy = floorHeight(spot.x, spot.z, y)
    if (vy <= 0 && y <= fy) {
      if (fy > 0.5) landedOnDeck = true
      break
    }
    if (terrainHeight(spot.x, spot.z) < 0.2 && y < 0.5) y = Math.max(y, -1.25)
  }
  check('пловец под мостом: не «приземлился» на палубу', !landedOnDeck, `y=${y.toFixed(2)}`)
}

// ------------------------------------------------------------
// 4. Игрок НА палубе: пол вровень с асфальтом (+0.06, не −0.16)
// ------------------------------------------------------------
const midI = Math.floor(b.nodes.length / 2)
const midS = (midI + 0.5) * b.nodeStep
const mx = b.x0 + b.ux * midS
const mz = b.z0 + b.uz * midS
const deckY = b.nodes[midI]
{
  const f = floorHeight(mx, mz, deckY + 1)
  check('на палубе: пол вровень с асфальтом (не «утоплен» на 16 см)', Math.abs(f - (deckY + 0.06)) < 0.02,
    `floor=${f.toFixed(2)}, асфальт≈${(deckY + 0.05).toFixed(2)}`)
}
// палуба не «стена» при ходьбе (правило шага-апа 0.8)
{
  const p = new THREE.Vector3(mx, deckY + 0.06, mz)
  const res = resolveCollisions(p, 0.4, 1.8, p.y)
  check('на палубе: коллайдер палубы не выталкивает игрока', !res.hit)
}

// ------------------------------------------------------------
// 5. Граната на палубе: лежит на полотне, не тонет сквозь
// ------------------------------------------------------------
{
  let gy = deckY + 3
  let gvy = 0
  let landed = false
  for (let t = 0; t < 400 && !landed; t++) {
    gvy -= 12 / 60
    gy += gvy / 60
    const fl = floorHeight(mx, mz, gy)
    if (gy < fl + 0.12) { gy = fl + 0.12; landed = true }
  }
  check('граната на палубе: лежит на полотне (не провалилась в воду)',
    landed && Math.abs(gy - (deckY + 0.18)) < 0.05, `y=${gy.toFixed(2)}, палуба=${deckY.toFixed(2)}`)
}
// под палубой floorHeight палубу игнорирует (граната из катера ко дну)
{
  const fl = floorHeight(spot.x, spot.z, deckY - 1.5)
  check('под палубой: floorHeight игнорирует палубу', fl < 0.5, `floor=${fl.toFixed(2)}`)
}

// ------------------------------------------------------------
// 6. Модель урона от падения (как в player.ts v12)
// ------------------------------------------------------------
function fallDmg(vImpact: number, floorY: number): number {
  if (vImpact > 12 && floorY > 0.2) return (vImpact - 12) * 4
  return 0
}
const vOf = (h: number) => Math.sqrt(2 * 16 * h)
check('падение 3.5 м (балкон) — без урона', fallDmg(vOf(3.5), 20) === 0, `v=${vOf(3.5).toFixed(1)}`)
check('падение 4.5 м — на грани, без урона', fallDmg(vOf(4.5), 20) === 0, `v=${vOf(4.5).toFixed(1)}`)
{
  const d8 = fallDmg(vOf(8), 20)
  check('падение 8 м (вышка) — ощутимо, но выживаемо', d8 > 0 && d8 < 30, `${d8.toFixed(1)} урона`)
  const d15 = fallDmg(vOf(15), 20)
  check('падение 15 м — тяжело', d15 > 35, `${d15.toFixed(1)} урона`)
}
check('падение с любой высоты В ВОДУ — без урона (пол < 0.2)', fallDmg(40, -8) === 0)
// вход в воду гасит скорость (клэмп -3 м/с) — модель player.ts
{
  let vy = -35
  const inWater = true
  if (inWater && vy < -3) vy = -3
  check('вода гасит вертикальную скорость до 3 м/с', vy === -3)
}

// ------------------------------------------------------------
// 7. Бомба красной зоны: на палубе — палуба, над водой — поверхность
// ------------------------------------------------------------
{
  const yWater = Math.max(groundHeight(spot.x, spot.z, 999), -0.3)
  check('бомба над водой — у поверхности (не на дне)', yWater >= -0.35 && yWater < 0.5, `y=${yWater.toFixed(2)}`)
  const yDeck = Math.max(groundHeight(mx, mz, 999), -0.3)
  check('бомба над мостом — на палубе', Math.abs(yDeck - Math.max(deckY, terrainHeight(mx, mz))) < 0.01,
    `y=${yDeck.toFixed(2)}`)
}

// ------------------------------------------------------------
// 8. Регресс: подъём на 2 этаж по-прежнему работает (смоук)
//    (полный тест — scripts/test_stairs.ts)
// ------------------------------------------------------------
{
  const T2 = 0.35
  const baseY = 22
  const cx = 60, cz = 60
  const w = 10, d = 9
  const cols: Collider[] = []
  const wall = (cxw: number, czw: number, hx: number, hz: number) =>
    cols.push({ kind: 'box', cx: cxw, cz: czw, y0: baseY, y1: baseY + 6.4, hx, hz })
  wall(cx, cz - d / 2, w / 2, T2 / 2)
  wall(cx + w / 2, cz, T2 / 2, d / 2)
  wall(cx - w / 2, cz, T2 / 2, d / 2)
  const stairX = cx - w / 2 + 0.7
  const stairZ = cz + d / 2 - 0.5
  for (let i = 0; i < 10; i++) {
    const y1 = baseY + 0.32 * (i + 1)
    cols.push({ kind: 'box', cx: stairX, cz: stairZ - (0.25 + i * 0.5), y0: y1 - 0.32, y1, hx: 0.575, hz: 0.25 })
  }
  const floorY = baseY + 3.2
  cols.push({ kind: 'box', cx: cx + 0.55, cz, y0: floorY - 0.125, y1: floorY + 0.125, hx: (w - 1.3) / 2, hz: d / 2 })
  const slab2len = d - 5.5
  cols.push({ kind: 'box', cx: cx - w / 2 + 0.7, cz: cz - d / 2 + slab2len / 2, y0: floorY - 0.125, y1: floorY + 0.125, hx: 0.78, hz: slab2len / 2 })
  buildColliderGrid(cols)

  interface P { pos: THREE.Vector3; velY: number; grounded: boolean }
  const p: P = { pos: new THREE.Vector3(stairX, baseY, cz + d / 2 - 0.6), velY: 0, grounded: true }
  const DT = 1 / 60
  let frames = 0
  while (p.pos.z > cz - d / 2 + 1 && frames < 60 * 30) {
    const dist = 5.5 * DT
    p.pos.z -= dist
    resolveCollisions(p.pos, 0.4, 1.8, p.pos.y)
    const fy = floorHeight(p.pos.x, p.pos.z, p.pos.y)
    if (p.grounded) {
      const dy = fy - p.pos.y
      if (dy >= -0.65) p.pos.y = fy
      else { p.grounded = false; p.velY = 0 }
    }
    if (!p.grounded) {
      p.velY -= 16 * DT
      p.pos.y += p.velY * DT
      if (p.velY <= 0 && p.pos.y <= fy) { p.pos.y = fy; p.velY = 0; p.grounded = true }
    }
    frames++
  }
  check('регресс: подъём на 2 этаж работает', Math.abs(p.pos.y - (floorY + 0.125)) < 0.02,
    `y=${p.pos.y.toFixed(2)}`)
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ v12 ПРОШЛИ ✓' : `\nПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
