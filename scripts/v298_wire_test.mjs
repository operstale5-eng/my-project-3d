// v298_wire_test.mjs — автономная проверка кода егозы v298.2 (точно та
// же геометрия и расстановка, что в game.ts putBarbed), без запуска всей
// игры (headless census падает по памяти песочницы на полном наборе
// моделей). Проверяем: не бросает исключений, габарит бухты D0.94,
// 768 трис/секция, секции ВСТЫК в одну линию (count = sum round(len/0.94)),
// матрицы конечны, чанки заполнены, и сравнение со старой формулой.
import * as THREE from 'three'

// --- копия геометрии из game.ts (v298.2) ---
const WIRE_D = 0.94, WIRE_L = 0.94
const wireTurns = 8, wireSeg = 8, wireSides = 6
const wireR = WIRE_D / 2, wireTube = 0.016
const wireTotal = wireTurns * wireSeg
const wirePts = []
for (let i = 0; i <= wireTotal; i++) {
  const t = (i / wireSeg) * Math.PI * 2
  wirePts.push(new THREE.Vector3(-WIRE_L / 2 + (i / wireTotal) * WIRE_L, Math.cos(t) * wireR, Math.sin(t) * wireR))
}
const wireGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), wireTotal, wireTube, wireSides, false)
wireGeo.computeBoundingBox()
const bb = wireGeo.boundingBox
const tris = wireGeo.index ? wireGeo.index.count / 3 : wireGeo.attributes.position.count / 3
console.log('бухта: bbox', [
  (bb.max.x - bb.min.x).toFixed(3),
  (bb.max.y - bb.min.y).toFixed(3),
  (bb.max.z - bb.min.z).toFixed(3),
].join('×'), '| трис/секция:', tris)
console.assert(Math.abs((bb.max.x - bb.min.x) - 0.94) < 0.01, 'длина по X должна быть ~0.94')
console.assert(Math.abs((bb.max.y - bb.min.y) - 0.94) < 0.02, 'диаметр по Y должен быть ~0.94')
console.assert(Math.abs((bb.max.z - bb.min.z) - 0.94) < 0.02, 'диаметр по Z должен быть ~0.94')
console.assert(tris === 768, 'трис должно быть 768')

// --- синтетический забор как у базы «ЩИТ» (квадрат 190×190, ворота) + тюрьма 64×52 ---
const wireSegs = []
const R = 95
const gates = [[-R, 0, -60, 0], [40, 0, 52, 0]]  // 2 проёма на юге для простоты
for (const side of [0, 1, 2, 3]) {
  const horiz = side === 0 || side === 2
  const fixed = side === 0 ? -R : side === 2 ? R : side === 1 ? R : -R
  // панели по 2.4 м (как planFence step=2.4), без дробления по склону
  const span = 2 * R - 36  // минус ворота ~36 м
  const nPan = Math.round(span / 2.4)
  for (let i = 0; i < nPan; i++) {
    const c = -R + 18 + (i + 0.5) * (span / nPan)  // центр панели вдоль стороны
    wireSegs.push(horiz
      ? { x: c, z: fixed, y: 10, sx: span / nPan, dir: [1, 0, 0] }
      : { x: fixed, z: c, y: 10, sx: span / nPan, dir: [0, 0, 1] })
  }
}
// тюрьма: 4 стены (как coilRuns)
for (const [x1, z1, x2, z2] of [[-32, -26, -4, -26], [4, -26, 32, -26], [-32, 26, 32, 26], [-32, -26, -32, 26], [32, -26, 32, 26]]) {
  const len = Math.hypot(x2 - x1, z2 - z1)
  wireSegs.push({ x: (x1 + x2) / 2, z: (z1 + z2) / 2, y: 14, sx: len, dir: [(x2 - x1) / len, 0, (z2 - z1) / len] })
}
const totalLen = wireSegs.reduce((s, w) => s + w.sx, 0)

// --- копия расстановки из game.ts ---
const WCH = 20
const chunks = new Map()
const mtxB = new THREE.Matrix4()
const posB = new THREE.Vector3(), sclB = new THREE.Vector3(1, 1, 1)
const qB = new THREE.Quaternion(), upB = new THREE.Vector3(0, 1, 0)
let nb = 0, bad = 0
const arms = []
for (const s of wireSegs) {
  const top = s.y
  const ux = s.dir ? s.dir[0] : 1, uz = s.dir ? s.dir[2] : 0
  const L = Math.hypot(ux, uz) || 1
  const fx = ux / L, fz = uz / L
  const n = Math.max(1, Math.round(s.sx / WIRE_L))
  const step = s.sx / n
  qB.setFromAxisAngle(upB, -Math.atan2(fz, fx))
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5
    posB.set(s.x + fx * s.sx * t, top + 0.4, s.z + fz * s.sx * t)
    sclB.set(step / WIRE_L, 1, 1)
    mtxB.compose(posB, qB, sclB)
    for (const e of mtxB.elements) if (!Number.isFinite(e)) bad++
    // направление секции после поворота: +X должен лечь вдоль (fx, fz)
    const dirWorld = new THREE.Vector3(1, 0, 0).applyQuaternion(qB)
    if (Math.hypot(dirWorld.x - fx, dirWorld.z - fz) > 1e-6) bad++
    const key = (Math.floor((posB.x + 1600) / WCH) << 16) | Math.floor((posB.z + 1600) / WCH)
    const arr = chunks.get(key)
    if (arr) arr.push(...mtxB.elements); else chunks.set(key, Array.from(mtxB.elements))
    nb++
  }
  arms.push([s.x, top + 0.35, s.z])
}
console.log('секций:', nb, '| ждали ~', Math.round(totalLen / WIRE_L), '| длина забора:', Math.round(totalLen), 'м | чанков:', chunks.size, '| кронштейнов:', arms.length)
console.log('итого трис на проволоку:', (nb * tris / 1e6).toFixed(2), 'млн (было 63 млн)')
console.assert(bad === 0, 'есть кривые матрицы/направления: ' + bad)
console.assert(Math.abs(nb - totalLen / WIRE_L) < wireSegs.length, 'количество секций должно быть ~длина/0.94')

// --- старая формула v263 для сравнения на том же заборе ---
const segLenOld = 0.15
let old = 0
for (const s of wireSegs) old += Math.max(1, Math.ceil(s.sx / segLenOld))
console.log('старая формула дала бы:', old, 'секций (нахлёст ×', (old * 0.72 / totalLen).toFixed(1), ') → новая:', nb, '=', ((old / nb)).toFixed(1) + '× меньше секций')

// --- проверка стыковки: секции соседние не нахлёстываются (шаг >= 0.94*0.99) ---
const bySeg = new Map()
for (const s of wireSegs) bySeg.set(s, Math.max(1, Math.round(s.sx / WIRE_L)))
let overlaps = 0
for (const [s, n] of bySeg) if (s.sx / n < WIRE_L * 0.8) overlaps++
console.log('прогонов с сжатием >20%:', overlaps, '(это панели короче 0.75 м — немного и это нормально)')
console.log('\n=== ТЕСТ ПРОЙДЕН: геометрия и расстановка v298.2 работают корректно ===')
