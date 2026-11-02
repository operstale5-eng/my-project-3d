// Оффлайн-анализ: точная реплика terrainHeight + профиль моста
// (geometry offline — без браузера)
import * as THREE from 'three'
import { createNoise2D } from 'simplex-noise'

const noise2D = createNoise2D(() => 999)
const ISLAND_RADIUS = 900
const MAP_SIZE = 1800

const TOWNS_LAYOUT = [
  { name: 'КАМЕНКА', x: -520, z: 480, flat: 130, baseH: 8 },
  { name: 'ПРИМОРСК', x: -430, z: -380, flat: 150, baseH: 10 },
  { name: 'ДУБКИ', x: 430, z: -430, flat: 130, baseH: 14 },
  { name: 'ЖЕЛЕЗНОГОРСК', x: 350, z: 380, flat: 160, baseH: 12 },
  { name: 'ЦЕНТРАЛЬНЫЙ', x: 0, z: 0, flat: 170, baseH: 22 },
  { name: 'ФЕРМА ЗАРЕЧЬЕ', x: 40, z: 180, flat: 100, baseH: 18 },
  { name: 'ВОЕННАЯ БАЗА «ЩИТ»', x: 60, z: -140, flat: 190, baseH: 26 },
  { name: 'ЛУГОВОЕ', x: -180, z: -160, flat: 120, baseH: 16 },
  { name: 'ПИЛОРАМА «ЛЕСНАЯ»', x: -380, z: 120, flat: 120, baseH: 14 },
  { name: 'ПОРТ «ЗАТОН»', x: 540, z: 100, flat: 140, baseH: 6 },
  { name: 'РУИНЫ «СТАРЫЙ ФОРТ»', x: -250, z: -560, flat: 110, baseH: 12 },
  { name: 'РАДИОСТАНЦИЯ «ГОРИЗОНТ»', x: 225, z: 50, flat: 85, baseH: 20.5 },
  { name: 'АЭРОДРОМ «БЕРЁЗА»', x: 560, z: -80, flat: 150, baseH: 12 },
]

export function terrainHeight(x, z) {
  const dist = Math.sqrt(x * x + z * z)
  const falloff = Math.max(0, 1 - Math.pow(dist / ISLAND_RADIUS, 3))
  let h = 0
  h += noise2D(x * 0.0016, z * 0.0016) * 26
  h += noise2D(x * 0.006 + 100, z * 0.006 + 100) * 7
  h += noise2D(x * 0.02 + 500, z * 0.02 + 500) * 1.6
  h = h * falloff
  h += falloff * 6
  h -= (1 - falloff) * 3.6
  if (h < 2.2 && h > 0) h = Math.min(h, 2.2 * Math.max(0, h / 2.2 + 0.15))
  for (const t of TOWNS_LAYOUT) {
    const d = Math.sqrt((x - t.x) ** 2 + (z - t.z) ** 2)
    if (d < t.flat) {
      const band = Math.max(14, t.flat - 85)
      const k = Math.min(1, Math.max(0, (t.flat - d) / band))
      h = h * (1 - k) + t.baseH * k
    }
  }
  return h
}

// ---- профиль вдоль Р-1 (Каменка → Центральный) ----
const A = TOWNS_LAYOUT[0], B = TOWNS_LAYOUT[4]
const len = Math.hypot(B.x - A.x, B.z - A.z)
const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
console.log(`Р-1 длина ${len.toFixed(1)} м`)

// интервалы воды
const STEP = 2
const raw = []
let cur = null
for (let d = 0; d <= len; d += STEP) {
  const wet = terrainHeight(A.x + ux * d, A.z + uz * d) < 0.5
  if (wet && !cur) cur = { d0: d }
  if (!wet && cur) { cur.d1 = d; raw.push(cur); cur = null }
}
if (cur) { cur.d1 = len; raw.push(cur) }
const intervals = []
for (const iv of raw) {
  if (iv.d1 - iv.d0 < 8) continue
  const last = intervals[intervals.length - 1]
  if (last && iv.d0 - last.d1 < 30) last.d1 = iv.d1
  else intervals.push({ ...iv })
}
console.log('вода:', JSON.stringify(intervals))

// профиль узлов моста (как detectBridges)
const smooth = t => t * t * (3 - 2 * t)
for (const iv of intervals) {
  const ext = 20
  const d0 = Math.max(8, iv.d0 - ext)
  const d1 = Math.min(len - 8, iv.d1 + ext)
  const span = d1 - d0
  if (span < 18) continue
  const x0 = A.x + ux * d0, z0 = A.z + uz * d0
  const h0 = terrainHeight(x0, z0)
  const h1 = terrainHeight(A.x + ux * d1, A.z + uz * d1)
  const deckY = Math.max(3.1, h0 + 0.25, h1 + 0.25)
  let rampLen = Math.max(26, (deckY - Math.min(h0, h1)) * 12)
  rampLen = Math.min(rampLen, span * 0.45)
  console.log(`\nМОСТ: d=[${d0.toFixed(1)}, ${d1.toFixed(1)}] span=${span.toFixed(1)} h0=${h0.toFixed(2)} h1=${h1.toFixed(2)} deckY=${deckY.toFixed(2)} rampLen=${rampLen.toFixed(1)}`)
  const NODE_STEP = 3.5
  const nCells = Math.max(2, Math.round(span / NODE_STEP))
  const cellLen = span / nCells
  console.log(`nCells=${nCells} cellLen=${cellLen.toFixed(2)}`)
  const nodes = []
  for (let i = 0; i < nCells; i++) {
    const s = (i + 0.5) * cellLen
    let y
    if (s < rampLen) y = h0 + (deckY - h0) * smooth(s / rampLen)
    else if (s > span - rampLen) y = h1 + (deckY - h1) * smooth((span - s) / rampLen)
    else y = deckY
    const terrain = terrainHeight(x0 + ux * s, z0 + uz * s)
    const clamped = Math.max(y, terrain + 0.07)
    nodes.push({ i, s: +(s + d0).toFixed(1), prof: +y.toFixed(3), terrain: +terrain.toFixed(3), node: +clamped.toFixed(3), clamp: clamped > y + 0.001 })
  }
  // печатаем толькоinteresting: первые 12 ячеек, последние 12, и все с clamp
  const show = new Set([...nodes.slice(0, 14), ...nodes.slice(-14), ...nodes.filter(n => n.clamp)])
  for (const n of [...show].sort((a, b) => a.s - b.s)) {
    console.log(`d=${n.s} prof=${n.prof} terrain=${n.terrain} node=${n.node}${n.clamp ? '  << CLAMP (ступень!)' : ''}`)
  }
  // крупные перепады соседних узлов
  let stepN = 0
  for (let i = 1; i < nodes.length; i++) {
    const dd = Math.abs(nodes[i].node - nodes[i - 1].node)
    if (dd > 0.3) { stepN++; console.log(`ПЕРЕПАД узлов d=${nodes[i].s}: ${dd.toFixed(2)} м`) }
  }
  console.log(`перепадов >0.3 между узлами: ${stepN}`)
}
