// ============================================================
// v41 «КАРТА»: логический аудит дефектов по репорту игрока:
//  1) «трассы некоторые идут через здание» — пересечение следов
//     зданий с коридорами полотна (асфальт ROAD_LINKS ±3.5 м,
//     грунтовка DIRT_ROAD_PTS, тропа ARTESIAN_PATH)
//  2) «дом вообще провален» — посадка зданий: ring-высоты вокруг
//     следа против baseY (провален > +1 м, висит < −1 м)
//  3) «трава над асфальтом» — точки, где terrainHeight ВЫШЕ
//     полотна дороги (трава конусом торчит над асфальтом), при
//     этом сама точка в полосе полотна ±3.5 м
// Запуск: bun scripts/v41_audit.ts
// ============================================================
import { generateTowns, terrainHeight, ROAD_LINKS, TOWNS_LAYOUT, DIRT_ROAD_PTS, ARTESIAN_PATH } from '../src/lib/game/world'

type Seg = { ax: number; az: number; bx: number; bz: number; name: string }

const roadSegs: Seg[] = ROAD_LINKS.map(([ai, bi], k) => ({
  ax: TOWNS_LAYOUT[ai].x, az: TOWNS_LAYOUT[ai].z,
  bx: TOWNS_LAYOUT[bi].x, bz: TOWNS_LAYOUT[bi].z,
  name: `Р-${k + 1} ${TOWNS_LAYOUT[ai].name}→${TOWNS_LAYOUT[bi].name}`,
}))
for (let i = 0; i < DIRT_ROAD_PTS.length - 1; i++) {
  roadSegs.push({ ax: DIRT_ROAD_PTS[i][0], az: DIRT_ROAD_PTS[i][1], bx: DIRT_ROAD_PTS[i + 1][0], bz: DIRT_ROAD_PTS[i + 1][1], name: 'ГРУНТОВКА-КАРЬЕР' })
}
for (let i = 0; i < ARTESIAN_PATH.length - 1; i++) {
  roadSegs.push({ ax: ARTESIAN_PATH[i][0], az: ARTESIAN_PATH[i][1], bx: ARTESIAN_PATH[i + 1][0], bz: ARTESIAN_PATH[i + 1][1], name: 'ТРОПА-АРТЕЗИАН' })
}

/** расстояние точка→отрезок + t проекции */
function distSeg(px: number, pz: number, s: Seg): { d: number; t: number } {
  const abx = s.bx - s.ax, abz = s.bz - s.az
  const L2 = abx * abx + abz * abz
  const t = Math.max(0, Math.min(1, ((px - s.ax) * abx + (pz - s.az) * abz) / L2))
  const qx = s.ax + abx * t, qz = s.az + abz * t
  return { d: Math.hypot(px - qx, pz - qz), t }
}

/** минимальное расстояние от СЛЕДА здания (AABB, rot=0) до отрезка:
 *  сэмплируем периметр следа шагом ~1 м + проверяем концы внутри */
function distFootprintToSeg(cx: number, cz: number, w: number, d: number, s: Seg): number {
  const hw = w / 2, hd = d / 2
  // конец отрезка внутри следа?
  for (const [px, pz] of [[s.ax, s.az], [s.bx, s.bz]] as [number, number][]) {
    if (Math.abs(px - cx) <= hw && Math.abs(pz - cz) <= hd) return 0
  }
  let best = Infinity
  const step = 1.0
  const edges: [number, number, number, number][] = [
    [cx - hw, cz - hd, cx + hw, cz - hd], [cx - hw, cz + hd, cx + hw, cz + hd],
    [cx - hw, cz - hd, cx - hw, cz + hd], [cx + hw, cz - hd, cx + hw, cz + hd],
  ]
  for (const [x0, z0, x1, z1] of edges) {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step))
    for (let i = 0; i <= n; i++) {
      const px = x0 + (x1 - x0) * i / n, pz = z0 + (z1 - z0) * i / n
      best = Math.min(best, distSeg(px, pz, s).d)
      if (best === 0) return 0
    }
  }
  return best
}

// ---------- сборка списка зданий ----------
const towns = generateTowns()
type B = { cx: number; cz: number; w: number; d: number; h: number; type: string; where: string }
const all: B[] = []
for (const t of towns) {
  for (const b of t.buildings) all.push({ ...b, where: t.name })
}

// хутора: точная реплика блока buildWorld (mulberry32(9090))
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
  const rand3 = mulberry32(9090)
  let placedLone = 0, guardLone = 0
  while (placedLone < 10 && guardLone < 140) {
    guardLone++
    const [ai, bi] = ROAD_LINKS[Math.floor(rand3() * ROAD_LINKS.length)]
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const t = 0.15 + rand3() * 0.7
    const x = a.x + (b.x - a.x) * t + (rand3() - 0.5) * 26
    const z = a.z + (b.z - a.z) * t + (rand3() - 0.5) * 26
    let nearTown = false
    for (const tt of TOWNS_LAYOUT) {
      if (Math.hypot(x - tt.x, z - tt.z) < tt.radius + 35) { nearTown = true; break }
    }
    if (nearTown) continue
    const y0 = terrainHeight(x, z)
    if (y0 < 2.5) continue
    // onRoadOrTown(x,z,0): дорога < 7 м → отбой
    let onRoad = false
    for (const s of roadSegs) {
      const rs = roadSegs.find(rs => rs.name.startsWith('Р-'))!
      if (distSeg(x, z, s).d < (s.name.startsWith('ТРОПА') ? 5 : 7)) { onRoad = true; break }
    }
    if (onRoad) continue
    const slope = Math.max(
      Math.abs(terrainHeight(x + 4, z) - y0), Math.abs(terrainHeight(x - 4, z) - y0),
      Math.abs(terrainHeight(x, z + 4) - y0), Math.abs(terrainHeight(x, z - 4) - y0),
    )
    if (slope > 1.1) continue
    const type = rand3() < 0.55 ? 'shed' : rand3() < 0.75 ? 'house' : 'barn' as string
    const w = type === 'house' ? 6.5 + rand3() * 2 : type === 'barn' ? 8 + rand3() * 2 : 3.8 + rand3()
    const d = type === 'house' ? 5.5 + rand3() * 1.5 : type === 'barn' ? 6.5 : 3.2 + rand3()
    const h = type === 'house' ? 3.4 : type === 'barn' ? 4.6 : 2.6
    all.push({ cx: x, cz: z, w, d, h, type, where: `ХУТОР#${placedLone + 1}` })
    placedLone++
    if (type === 'house' && rand3() < 0.6) {
      all.push({ cx: x + 8, cz: z + 6, w: 3.8, d: 3.2, h: 2.6, type: 'shed', where: `ХУТОР#${placedLone}-сарай` })
    }
  }
}

// домик смотрителя маяка
all.push({ cx: -768 + 13, cz: -135 + 7, w: 6.5, d: 5.5, h: 3.4, type: 'house', where: 'МАЯК-ДОМИК' })

console.log(`зданий в аудите: ${all.length}`)

// ---------- 1. ЗДАНИЯ НА ДОРОГАХ ----------
console.log('\n=== 1. ЗДАНИЯ, СТОЯЩИЕ НА ПОЛОТНЕ (след ∩ коридор ±3.5 м) ===')
let nRoad = 0
for (const b of all) {
  for (const s of roadSegs) {
    const d = distFootprintToSeg(b.cx, b.cz, b.w, b.d, s)
    if (d < 3.5) {
      nRoad++
      console.log(`  ✗ ${b.where} [${b.type}] (${b.cx.toFixed(0)},${b.cz.toFixed(0)}) ${b.w.toFixed(1)}×${b.d.toFixed(1)} — ${s.name}, край следа в ${d.toFixed(2)} м от оси (асфальт до 3.5)`)
      break
    }
  }
}
if (!nRoad) console.log('  ✓ чисто')

// ---------- 2. ПОСАДКА (провален / висит) ----------
console.log('\n=== 2. ПОСАДКА ЗДАНИЙ (baseY против кольца +3 м вокруг следа) ===')
let nSink = 0, nFloat = 0
for (const b of all) {
  const baseY = terrainHeight(b.cx, b.cz)
  const hw = b.w / 2 + 3, hd = b.d /  + 3
  let sum = 0, n = 0
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2
    const px = b.cx + Math.cos(ang) * hw
    const pz = b.cz + Math.sin(ang) * hd
    sum += terrainHeight(px, pz); n++
  }
  const ringAvg = sum / n
  const diff = ringAvg - baseY
  if (diff > 1.0) {
    nSink++
    console.log(`  ✗ ПРОВАЛЕН ${b.where} [${b.type}] (${b.cx.toFixed(0)},${b.cz.toFixed(0)}) — baseY=${baseY.toFixed(2)}, кольцо=${ringAvg.toFixed(2)}, утоплен на ${diff.toFixed(2)} м`)
  } else if (diff < -1.0) {
    nFloat++
    console.log(`  ✗ ВИСИТ ${b.where} [${b.type}] (${b.cx.toFixed(0)},${b.cz.toFixed(0)}) — baseY=${baseY.toFixed(2)}, кольцо=${ringAvg.toFixed(2)}, парит на ${(-diff).toFixed(2)} м`)
  }
}
console.log(`  провалено: ${nSink}, висит: ${nFloat}`)

// ---------- 3. ТРАВА НАД АСФАЛЬТОМ ----------
console.log('\n=== 3. РЕЛЬЕФ ВЫШЕ ПОЛОТНА В КОРРИДОРЕ (трава/бугры над асфальтом) ===')
// высота полотна: roadY = capped профиль; оценим через сам terrainHeight
// в коридоре 3.5 м рельеф = полотно (w=1), поэтому ищем точки 3.5-5 м от оси,
// где рельеф выше полотна (сэмпл на оси) более чем на 0.4 м — трава там
// торчит НАД краем асфальта
let nGrass = 0
for (const s of roadSegs) {
  if (s.name.startsWith('ТРОПА')) continue
  const len = Math.hypot(s.bx - s.ax, s.bz - s.az)
  const ux = (s.bx - s.ax) / len, uz = (s.bz - s.az) / len
  const px = -uz, pz = ux
  for (let d = 6; d < len - 6; d += 8) {
    const cx = s.ax + ux * d, cz = s.az + uz * d
    const yRoad = terrainHeight(cx, cz) // в оси = полотно
    for (const side of [-1, 1]) {
      const gx = cx + px * side * 4.2, gz = cz + pz * side * 4.2
      const yg = terrainHeight(gx, gz)
      if (yg - yRoad > 0.45) {
        nGrass++
        if (nGrass <= 25) console.log(`  ! ${s.name} d=${d.toFixed(0)} сторона=${side}: рельеф(${gx.toFixed(0)},${gz.toFixed(0)})=${yg.toFixed(2)} выше полотна ${yRoad.toFixed(2)} на +${(yg - yRoad).toFixed(2)} м`)
      }
    }
  }
}
console.log(`  точек «трава над асфальтом» (рельеф выше полотна у кромки): ${nGrass}`)

console.log('\n=== ХУТОРА (позиции для облёта) ===')
