// ============================================================
// v42_audit.ts — сплошная логическая дефектовка карты по итогам
// облёта+VLM. Проверяем классы:
//  A. ЛЭП: столбы на дорогах, клиренс проводов над рельефом и
//     над полотном (высота игрока/машины), концы линий
//  B. Канатка: трос vs рельеф по всей длине
//  C. Дороги под водой: полотно ниже уровня моря без моста
//  D. Пилорама: штабеля брёвен/досок на полотне
//  E. Пропы городов: бочки/ящики/фонари/машины/колодцы на полотне
//     (реплика rand2-цикла generateTowns-пропов)
//  F. Посадка зданий городов и хуторов (провалены/висят)
// Запуск: bun scripts/v42_audit.ts
// ============================================================
import {
  generateTowns, terrainHeight, ROAD_LINKS, TOWNS_LAYOUT, DIRT_ROAD_PTS,
  ARTESIAN_PATH, ROAD_AXES, HAMLET_PADS, isWater, CABLECAR, CABLE_LEN,
  cableRopeY, CABLE_TOWERS,
} from '../src/lib/game/world'
import { bridgeAt, roadSurfaceY, detectBridges } from '../src/lib/game/bridges'

// мосты нужно «найти» (в игре это делает buildWorld)
detectBridges(generateTowns())

// ---------- утилиты ----------
function distToSeg2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax, abz = bz - az
  const L2 = abx * abx + abz * abz || 1e-9
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / L2))
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t))
}
/** ближайший зазор от точки до полотна (отрицательный = НА полотне) */
function roadGap(x: number, z: number): number {
  let best = Infinity
  for (const r of ROAD_AXES) {
    const d = distToSeg2D(x, z, r.ax, r.az, r.bx, r.bz) - r.hw
    if (d < best) best = d
  }
  return best
}
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const fmt = (n: number) => n.toFixed(1)

let bad = 0
const report = (ok: boolean, msg: string) => {
  if (!ok) bad++
  console.log(`${ok ? '✓' : '✗'} ${msg}`)
}

console.log('=== A. ЛЭП (3 линии) ===')
const POWER_LINES: [number, number][] = [[1, 4], [3, 4], [18, 16]]
const wireSegs: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }[] = []
for (const [ai, bi] of POWER_LINES) {
  const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
  const name = `ЛЭП ${a.name}→${b.name}`
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const count = Math.floor(len / 46)
  const perpX = -(b.z - a.z) / len, perpZ = (b.x - a.x) / len
  const off = 8.5
  const poles: { x: number; z: number; y: number; top: number }[] = []
  for (let i = 0; i <= count; i++) {
    const t = i / count
    const x = a.x + (b.x - a.x) * t + perpX * off
    const z = a.z + (b.z - a.z) * t + perpZ * off
    const y = terrainHeight(x, z)
    if (y < 2) continue
    // v42: опора не на полотне (onAnyRoad pad 4.8 → roadGap < 4.8-hw)
    if (roadGap(x, z) < 1.3) continue
    poles.push({ x, z, y, top: y + 8.4 })
  }
  const wireSag = (span: number) => Math.min(2.2, span * 0.016)
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < poles.length - 1; i++) {
      const A = poles[i], B = poles[i + 1]
      const sag = wireSag(Math.hypot(B.x - A.x, B.z - A.z))
      let need = 0
      for (let s = 1; s < 8; s++) {
        const t = s / 8
        const wx = A.x + (B.x - A.x) * t, wz = A.z + (B.z - A.z) * t
        const wy = A.top + (B.top - A.top) * t - sag * 4 * t * (1 - t)
        need = Math.max(need, terrainHeight(wx, wz) + 1.3 - wy)
      }
      if (need > 0) { A.top += need + 0.1; B.top += need + 0.1 }
    }
  }
  // A1. столбы на полотне
  let polesOnRoad = 0
  for (const p of poles) {
    const g = roadGap(p.x, p.z)
    if (g < 0.6) { polesOnRoad++; console.log(`   СТОЛБ НА ДОРОГЕ: (${fmt(p.x)},${fmt(p.z)}) зазор ${fmt(g)} м`) }
  }
  report(polesOnRoad === 0, `${name}: столбов на полотне ${polesOnRoad}`)
  // A2. клиренс провода над рельефом
  let minTerr = Infinity
  for (let i = 0; i < poles.length - 1; i++) {
    const A = poles[i], B = poles[i + 1]
    const sag = wireSag(Math.hypot(B.x - A.x, B.z - A.z))
    for (const wo of [-1.1, 1.1]) {
      for (let s = 0; s <= 24; s++) {
        const t = s / 24
        const wx = A.x + (B.x - A.x) * t, wz = A.z + (B.z - A.z) * t
        const wy = A.top + (B.top - A.top) * t - sag * 4 * t * (1 - t)
        minTerr = Math.min(minTerr, wy - terrainHeight(wx, wz))
        wireSegs.push({ x0: wx + wo, y0: wy, z0: wz, x1: wx + wo, y1: wy, z1: wz })
      }
    }
  }
  report(minTerr >= 1.0, `${name}: мин. клиренс провода над рельефом ${fmt(minTerr)} м (≥1.0)`)
  // A3. провод над ПОЛОТНОМ дорог (пересечения с другими трассами)
  let minRoad = Infinity, roadCrossPt = ''
  for (const r of ROAD_AXES) {
    // пересечение отрезка A-B линии с отрезком дороги: сэмплируем провод
    for (const w of wireSegs) {
      // быстрый отсев
      if (Math.abs(w.x0 - r.ax) > 900 && Math.abs(w.x0 - r.bx) > 900) continue
      const g = distToSeg2D(w.x0, w.z0, r.ax, r.az, r.bx, r.bz)
      if (g < r.hw + 1) {
        const surf = roadSurfaceY(w.x0, w.z0) ?? terrainHeight(w.x0, w.z0)
        const clr = w.y0 - surf
        if (clr < minRoad) { minRoad = clr; roadCrossPt = `(${fmt(w.x0)},${fmt(w.z0)})` }
      }
    }
  }
  report(minRoad >= 4.5, `${name}: провод над чужим полотном мин ${fmt(minRoad)} м @ ${roadCrossPt} (≥4.5 проезд)`)
  // A4. конец линии: последний столб далеко от города?
  const first = poles[0], last = poles[poles.length - 1]
  const dA = Math.hypot(first.x - a.x, first.z - a.z)
  const dB = Math.hypot(last.x - b.x, last.z - b.z)
  report(dA <= 60 && dB <= 60, `${name}: концы у городов (${fmt(dA)} / ${fmt(dB)} м ≤60)`)
}

console.log('=== B. Канатка: трос vs рельеф ===')
{
  let minC = Infinity, at = ''
  for (let s = 0; s <= CABLE_LEN; s += 2) {
    for (const side of [-1.75, 1.75]) {
      const y = cableRopeY(s + side * 0) // тросы обеих ветвей на своей высоте
      const x = CABLECAR.ax + (CABLECAR.bx - CABLECAR.ax) * (s / CABLE_LEN)
      const z = CABLECAR.az + (CABLECAR.bz - CABLECAR.az) * (s / CABLE_LEN)
      const c = y - terrainHeight(x, z)
      if (c < minC) { minC = c; at = `s=${fmt(s)} (${fmt(x)},${fmt(z)})` }
    }
  }
  report(minC >= 1.0, `трос: мин клиренс ${fmt(minC)} м @ ${at} (≥1.0)`)
}

console.log('=== C. Дороги под водой (полотно без моста) ===')
{
  let under = 0, worst = ''
  for (const [ai, bi] of ROAD_LINKS) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t
      if (bridgeAt(x, z)) continue
      const ry = roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06
      if (ry < 0.3) {
        under++
        if (!worst) worst = `Р-${ROAD_LINKS.indexOf(ROAD_LINKS.find(l => l[0] === ai && l[1] === bi) || [0, 0]) + 1} (${fmt(x)},${fmt(z)}) h=${fmt(ry)}`
      }
    }
  }
  report(under === 0, `точек полотна ниже воды без моста: ${under} ${worst}`)
}

console.log('=== D. Пилорама: штабеля на полотне ===')
{
  const saw = TOWNS_LAYOUT.find(t => t.kind === 'sawmill')!
  const rand = mulberry32(313)
  let hits = 0
  for (let pile = 0; pile < 3; pile++) {
    // v42: ретраи как в коде (onAnyRoad pad 6.0 → roadGap < 2.5)
    let px = 0, pz = 0, ok = false
    for (let tries = 0; tries < 12 && !ok; tries++) {
      px = saw.x + (rand() - 0.5) * 70
      pz = saw.z + (rand() - 0.5) * 70
      ok = roadGap(px, pz) >= 2.5
    }
    const g = roadGap(px, pz)
    if (!ok || g < 2.5) { hits++; console.log(`   БРЁВНА: (${fmt(px)},${fmt(pz)}) зазор ${fmt(g)} м`) }
  }
  for (let i = 0; i < 2; i++) {
    let px = 0, pz = 0, ok = false
    for (let tries = 0; tries < 12 && !ok; tries++) {
      px = saw.x + (rand() - 0.5) * 60
      pz = saw.z + (rand() - 0.5) * 60
      ok = roadGap(px, pz) >= 1.5
    }
    const g = roadGap(px, pz)
    if (!ok || g < 1.5) { hits++; console.log(`   ДОСКИ: (${fmt(px)},${fmt(pz)}) зазор ${fmt(g)} м`) }
  }
  report(hits === 0, `Пилорама: штабелей на полотне ${hits}`)
}

console.log('=== E. Пропы городов на полотне (реплика цикла) ===')
{
  const towns = generateTowns()
  // реплика overlapsBuilding не нужна для дорог — считаем только
  // геометрию: rand2-поток одинаков, НО overlapsBuilding-скипы
  // зависят от зданий... считаем верхнюю границу: если точка на
  // полотне и это не скип — дефект. Для точности сверяем Buildings.
  type B = { cx: number; cz: number; w: number; d: number }
  const bs: B[] = []
  for (const t of towns) for (const b of t.buildings) bs.push({ cx: b.cx, cz: b.cz, w: b.w, d: b.d })
  const overlaps = (x: number, z: number, r: number) =>
    bs.some(b => Math.abs(x - b.cx) < b.w / 2 + r && Math.abs(z - b.cz) < b.d / 2 + r)
  const SKIP_KINDS = new Set(['quarry', 'observatory', 'sanatorium', 'prison', 'watertower'])
  let badProps = 0
  for (const t of towns) {
    if (SKIP_KINDS.has(t.kind)) continue
    const rand2 = mulberry32(Math.floor((t.x + 1000) * 31 + t.z))
    const propsN = t.kind === 'military' || t.kind === 'port' || t.kind === 'airstrip' ? 10 : 6
    for (let i = 0; i < propsN; i++) {
      const ang = rand2() * Math.PI * 2
      const dist = 12 + rand2() * (t.radius - 16)
      const px = t.x + Math.cos(ang) * dist
      const pz = t.z + Math.sin(ang) * dist
      if (overlaps(px, pz, 1.6)) continue
      const g = roadGap(px, pz)
      if (g < 1.0) { badProps++; console.log(`   ${t.name}: ПРОП (${fmt(px)},${fmt(pz)}) зазор ${fmt(g)} м`) }
    }
    const cars = t.kind === 'village' ? 1 : 2
    for (let i = 0; i < cars; i++) {
      const ang = rand2() * Math.PI * 2
      const dist = 15 + rand2() * (t.radius - 20)
      const px = t.x + Math.cos(ang) * dist
      const pz = t.z + Math.sin(ang) * dist
      if (overlaps(px, pz, 3.4)) continue
      const g = roadGap(px, pz)
      if (g < 1.8) { badProps++; console.log(`   ${t.name}: МАШИНА (${fmt(px)},${fmt(pz)}) зазор ${fmt(g)} м`) }
    }
    const lights = t.kind === 'village' ? 3 : t.kind === 'military' || t.kind === 'ruins' ? 2 : 5
    for (let i = 0; i < lights; i++) {
      const ang = rand2() * Math.PI * 2
      const dist = 12 + rand2() * (t.radius * 0.55)
      const lx = t.x + Math.cos(ang) * dist
      const lz = t.z + Math.sin(ang) * dist
      if (overlaps(lx, lz, 2.4)) continue
      const g = roadGap(lx, lz)
      if (g < 0.8) { badProps++; console.log(`   ${t.name}: ФОНАРЬ (${fmt(lx)},${fmt(lz)}) зазор ${fmt(g)} м`) }
    }
  }
  report(badProps === 0, `пропов на полотне: ${badProps}`)
}

console.log('=== F. Посадка зданий (города + хутора) ===')
{
  const towns = generateTowns()
  let sunk = 0, hover = 0
  for (const t of towns) {
    for (const b of t.buildings) {
      const hw = b.w / 2, hd = b.d / 2
      // кольцо вокруг следа
      let ringMax = -Infinity, ringMin = Infinity
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * Math.PI * 2
        const rx = b.cx + Math.cos(a) * (hw + 2.2), rz = b.cz + Math.sin(a) * (hd + 2.2)
        const h = terrainHeight(rx, rz)
        ringMax = Math.max(ringMax, h); ringMin = Math.min(ringMin, h)
      }
      const base = terrainHeight(b.cx, b.cz)
      if (base < ringMin - 1.0) { sunk++; console.log(`   ПРОВАЛЕН: ${t.name} (${fmt(b.cx)},${fmt(b.cz)}) base=${fmt(base)} ring=${fmt(ringMin)}..${fmt(ringMax)}`) }
      if (base > ringMax + 1.0) { hover++; console.log(`   ВИСИТ: ${t.name} (${fmt(b.cx)},${fmt(b.cz)}) base=${fmt(base)} ring=${fmt(ringMin)}..${fmt(ringMax)}`) }
    }
  }
  report(sunk === 0 && hover === 0, `зданий провалено ${sunk}, висит ${hover}`)

  // хутора: ровно ПОД СЛЕДОМ дома (критерий v41: кольцо r ≤ hw-2.5/6)
  let badPads = 0
  for (const p of HAMLET_PADS) {
    let worst = 0
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const x = p.x + Math.cos(a) * Math.min(p.hw - 2.5, 6)
      const z = p.z + Math.sin(a) * Math.min(p.hd - 2.5, 6)
      worst = Math.max(worst, Math.abs(terrainHeight(x, z) - p.h))
    }
    if (worst > 0.05) { badPads++; console.log(`   ХУТОР: (${fmt(p.x)},${fmt(p.z)}) перекос под домом ${fmt(worst)} м`) }
  }
  report(badPads === 0, `хуторов с кривым пятном: ${badPads}`)
}

console.log('')
console.log(bad === 0 ? 'ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ' : `НАЙДЕНО ДЕФЕКТОВ: ${bad}`)
