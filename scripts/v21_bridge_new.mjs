// Оффлайн-проверка НОВОГО (v21) профиля мостов
import { createNoise2D } from 'simplex-noise'

const noise2D = createNoise2D(() => 999)
const ISLAND_RADIUS = 900

const TOWNS_LAYOUT = [
  { name: 'КАМЕНКА', x: -520, z: 480, flat: 130, baseH: 8, radius: 85 },
  { name: 'ПРИМОРСК', x: -430, z: -380, flat: 150, baseH: 10, radius: 105 },
  { name: 'ДУБКИ', x: 430, z: -430, flat: 130, baseH: 14, radius: 90 },
  { name: 'ЖЕЛЕЗНОГОРСК', x: 350, z: 380, flat: 160, baseH: 12, radius: 110 },
  { name: 'ЦЕНТРАЛЬНЫЙ', x: 0, z: 0, flat: 170, baseH: 22, radius: 115 },
  { name: 'ФЕРМА ЗАРЕЧЬЕ', x: 40, z: 180, flat: 100, baseH: 18, radius: 70 },
  { name: 'ВОЕННАЯ БАЗА «ЩИТ»', x: 60, z: -140, flat: 190, baseH: 26, radius: 120 },
  { name: 'ЛУГОВОЕ', x: -180, z: -160, flat: 120, baseH: 16, radius: 80 },
  { name: 'ПИЛОРАМА «ЛЕСНАЯ»', x: -380, z: 120, flat: 120, baseH: 14, radius: 85 },
  { name: 'ПОРТ «ЗАТОН»', x: 540, z: 100, flat: 140, baseH: 6, radius: 100 },
  { name: 'РУИНЫ «СТАРЫЙ ФОРТ»', x: -250, z: -560, flat: 110, baseH: 12, radius: 75 },
  { name: 'РАДИОСТАНЦИЯ «ГОРИЗОНТ»', x: 225, z: 50, flat: 85, baseH: 20.5, radius: 55 },
  { name: 'АЭРОДРОМ «БЕРЁЗА»', x: 560, z: -80, flat: 150, baseH: 12, radius: 135 },
]

function terrainHeight(x, z) {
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
      const band = Math.max(14, t.flat - t.radius)
      const k = Math.min(1, Math.max(0, (t.flat - d) / band))
      h = h * (1 - k) + t.baseH * k
    }
  }
  return h
}

const ROAD_LINKS = [[0, 4], [1, 4], [2, 4], [3, 4], [5, 4], [6, 4], [7, 4], [8, 1], [9, 2], [9, 3], [10, 1], [7, 8], [11, 4], [12, 9]]
const HALF_W = 4.2
const NODE_STEP = 3.5
const smooth = t => t * t * (3 - 2 * t)

// v21 логика (реплика)
function shoreExtension(a, ux, uz, waterEdgeD, dir, buildings, roadLen) {
  let d = waterEdgeD
  let walked = 0
  for (let i = 0; i < 22; i++) {
    const nd = d + dir * 2
    if (nd < 8 || nd > roadLen - 8) break
    const dh = terrainHeight(a.x + ux * nd, a.z + uz * nd) - terrainHeight(a.x + ux * d, a.z + uz * d)
    if (dh < 0.22) break
    let blocked = false
    for (const b of buildings) {
      const s = (b.cx - a.x) * ux + (b.cz - a.z) * uz
      if (s < Math.min(nd, waterEdgeD) - 6 || s > Math.max(nd, waterEdgeD) + 6) continue
      const p = (b.cx - a.x) * -uz + (b.cz - a.z) * ux
      const half = Math.max(b.w, b.d) / 2
      if (Math.abs(p) < HALF_W + half + 3) { blocked = true; break }
    }
    if (blocked) break
    d = nd
    walked += 2
  }
  return Math.max(20, walked)
}

// фиктивные города (домов нет — проверяем чистую геометрию)
const buildings = []
for (const [ai, bi] of ROAD_LINKS) {
  const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
  const raw = []
  let cur = null
  for (let d = 0; d <= len; d += 2) {
    const wet = terrainHeight(a.x + ux * d, a.z + uz * d) < 0.5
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
  for (const iv of intervals) {
    const ext0 = shoreExtension(a, ux, uz, iv.d0, -1, buildings, len)
    const ext1 = shoreExtension(a, ux, uz, iv.d1, 1, buildings, len)
    const d0 = Math.max(8, iv.d0 - ext0)
    const d1 = Math.min(len - 8, iv.d1 + ext1)
    const span = d1 - d0
    if (span < 18) continue
    const x0 = a.x + ux * d0, z0 = a.z + uz * d0
    const h0 = terrainHeight(x0, z0)
    const h1 = terrainHeight(a.x + ux * d1, a.z + uz * d1)
    const deckY = Math.max(3.1, h0 + 0.25, h1 + 0.25)
    let rampLen = Math.max(26, (deckY - Math.min(h0, h1)) * 12)
    rampLen = Math.min(rampLen, span * 0.45)
    const nCells = Math.max(2, Math.round(span / NODE_STEP))
    const cellLen = span / nCells
    const profile = [], terrainMin = []
    for (let i = 0; i < nCells; i++) {
      const s = (i + 0.5) * cellLen
      let y
      if (s < rampLen) y = h0 + (deckY - h0) * smooth(s / rampLen)
      else if (s > span - rampLen) y = h1 + (deckY - h1) * smooth((span - s) / rampLen)
      else y = deckY
      profile.push(y)
      terrainMin.push(terrainHeight(x0 + ux * s, z0 + uz * s) + 0.03)
    }
    const nodes = profile.map((y, i) => Math.max(y, terrainMin[i] + 0.04))
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < nCells - 1; i++) {
        const avg = (nodes[i - 1] + nodes[i + 1]) / 2
        if (nodes[i] > avg + 0.02) {
          nodes[i] = Math.max(profile[i], terrainMin[i], avg + (nodes[i] - avg) * 0.3)
        }
      }
    }
    // проверка перепадов + уклон въезда
    let maxJump = 0
    for (let i = 1; i < nodes.length; i++) maxJump = Math.max(maxJump, Math.abs(nodes[i] - nodes[i - 1]))
    // уклон дороги у въезда (террейн в 10 м до d0 против узла 0)
    const preTerr = terrainHeight(a.x + ux * (d0 - 10), a.z + uz * (d0 - 10))
    const grade = Math.abs(nodes[0] - preTerr) / 10
    // профиль у начала: первые 4 узла
    const head = nodes.slice(0, 5).map(n => n.toFixed(2)).join(' ')
    console.log(`Р-${ROAD_LINKS.indexOf(ROAD_LINKS.find(l => l[0] === ai && l[1] === bi)) + 1} ${a.name.slice(0, 12)}→${b.name.slice(0, 10)}: вода=[${iv.d0},${iv.d1}] мост=[${d0.toFixed(0)},${d1.toFixed(0)}] ext=[${ext0},${ext1}] h0=${h0.toFixed(2)} h1=${h1.toFixed(2)} deck=${deckY.toFixed(2)} перепадУзлов=${maxJump.toFixed(2)} уклонВъезда=${(grade * 100).toFixed(1)}%`)
    console.log(`   узлы(0-4): ${head}`)
  }
}
