// ============================================================
// v43_audit.ts — репорт игрока: «перекрыл дорогу забором там где
// был мост, там ещё и трава поверх трассы». Ищем:
//  A. Все мосты: оси, имена — где они вообще
//  B. Заборы фермы/базы: пересечение панелей с полотном Р (hw 3.5)
//     и с прямоугольниками мостов (halfW+0.4)
//  C. Ворота vs фактическая ось дороги: совпадает ли проём
//  D. «Трава поверх трассы»: рельеф ВЫШЕ полотна (билинейная
//     плита) — где травяной рельеф перекрывает асфальт
//  E. Симуляция раскладки травы-конусов: сколько на асфальте
// Запуск: bun scripts/v43_audit.ts
// ============================================================
import {
  generateTowns, terrainHeight, ROAD_LINKS, TOWNS_LAYOUT, DIRT_ROAD_PTS,
  ARTESIAN_PATH, ROAD_AXES, isWater, planFence, roadGates,
} from '../src/lib/game/world'
import { bridgeAt, roadSurfaceY, detectBridges, BRIDGES } from '../src/lib/game/bridges'

const towns = generateTowns()
detectBridges(towns)

let bad = 0
const report = (ok: boolean, msg: string) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${msg}`) }

// ---------- утилиты ----------
function distToSeg2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax, abz = bz - az
  const L2 = abx * abx + abz * abz || 1e-9
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / L2))
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t))
}
/** расстояние до полотна (асфальт hw 3.5); отрицательное = НА полотне */
function roadGap(x: number, z: number): number {
  let best = Infinity
  for (const r of ROAD_AXES) {
    const d = distToSeg2D(x, z, r.ax, r.az, r.bx, r.bz) - r.hw
    if (d < best) best = d
  }
  return best
}

console.log('=== A. МОСТЫ ===')
for (const b of BRIDGES) {
  console.log(`  ${b.name} (${b.route}): (${b.x0.toFixed(0)},${b.z0.toFixed(0)}) → (${b.x1.toFixed(0)},${b.z1.toFixed(0)}), len=${b.len.toFixed(0)}, deckY=${b.deckY.toFixed(1)}`)
}

console.log('=== B. ЗАБОРЫ vs ДОРОГИ/МОСТЫ ===')
// заборы ровно как в buildWorld
const farm = TOWNS_LAYOUT[5]
const mil = TOWNS_LAYOUT[6]
const fenceSets: { name: string; segs: ReturnType<typeof planFence>; cx: number; cz: number; R: number }[] = []
{
  const gates = [
    { side: 2 as const, at: farm.x, w: 4 },
    ...roadGates(farm.x, farm.z, 52, 10),
  ]
  fenceSets.push({ name: 'ФЕРМА (дерево R=52)', segs: planFence(farm.x, farm.z, 52, 'wood', gates), cx: farm.x, cz: farm.z, R: 52 })
  console.log('  ворота фермы:', JSON.stringify(gates))
}
{
  const gates = [
    { side: 0 as const, at: mil.x, w: 12 },
    { side: 2 as const, at: mil.x, w: 12 },
    ...roadGates(mil.x, mil.z, 95, 12),
  ]
  fenceSets.push({ name: 'БАЗА (бетон R=95)', segs: planFence(mil.x, mil.z, 95, 'concrete', gates), cx: mil.x, cz: mil.z, R: 95 })
  console.log('  ворота базы:', JSON.stringify(gates))
}
for (const fs of fenceSets) {
  let onRoad = 0, onBridge = 0
  for (const s of fs.segs) {
    if (!s.col) continue
    // AABB панели
    const x0 = s.x - s.col.hx, x1 = s.x + s.col.hx
    const z0 = s.z - s.col.hz, z1 = s.z + s.col.hz
    void x0; void x1; void z0; void z1
    // vs асфальт: блокатор = панель, перекрывающая полотно НИЖЕ 2.85 м
    // над землёй (КПП-балка на 2.95 — проезд свободен, не дефект)
    const gap = roadGap(s.x, s.z)
    const reach = Math.max(s.col.hx, s.col.hz)
    const ground = terrainHeight(s.x, s.z)
    if (gap < reach && s.col.y0 < ground + 2.85) {
      onRoad++
      console.log(`  ✗ ${fs.name}: БЛОКАТОР на полотне у (${s.x.toFixed(1)},${s.z.toFixed(1)}) gap=${gap.toFixed(1)} y0=${s.col.y0.toFixed(1)} земля=${ground.toFixed(1)}`)
    }
    // vs мосты
    for (const b of BRIDGES) {
      const dx = s.x - b.x0, dz = s.z - b.z0
      const along = dx * b.ux + dz * b.uz
      const across = dx * b.px + dz * b.pz
      if (along > -reach && along < b.len + reach && Math.abs(across) < b.halfW + 0.4 + reach && s.col.y0 < ground + 2.85) {
        onBridge++
        console.log(`  ✗ ${fs.name}: БЛОКАТОР НА МОСТУ ${b.name} у (${s.x.toFixed(1)},${s.z.toFixed(1)}) along=${along.toFixed(1)} across=${across.toFixed(1)}`)
      }
    }
  }
  report(onRoad === 0 && onBridge === 0, `${fs.name}: блокаторов на полотне=${onRoad}, на мостах=${onBridge}`)
}

console.log('=== C. ВОРОТА vs ОСЬ ДОРОГИ ===')
// для каждой дороги, пересекающей квадрат забора, ищем точку пересечения со стороной
function segCross(px0: number, pz0: number, px1: number, pz1: number, qx0: number, qz0: number, qx1: number, qz1: number): [number, number] | null {
  const d1x = px1 - px0, d1z = pz1 - pz0, d2x = qx1 - qx0, d2z = qz1 - qz0
  const den = d1x * d2z - d1z * d2x
  if (Math.abs(den) < 1e-9) return null
  const t = ((qx0 - px0) * d2z - (qz0 - pz0) * d2x) / den
  const u = ((qx0 - px0) * d1z - (qz0 - pz0) * d1x) / den
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return [px0 + d1x * t, pz0 + d1z * t]
}
for (const fs of fenceSets) {
  const sides: [number, number, number, number][] = [
    [fs.cx - fs.R, fs.cz - fs.R, fs.cx + fs.R, fs.cz - fs.R], // север
    [fs.cx + fs.R, fs.cz - fs.R, fs.cx + fs.R, fs.cz + fs.R], // восток
    [fs.cx + fs.R, fs.cz + fs.R, fs.cx - fs.R, fs.cz + fs.R], // юг
    [fs.cx - fs.R, fs.cz + fs.R, fs.cx - fs.R, fs.cz - fs.R], // запад
  ]
  for (const [ai, bi] of ROAD_LINKS) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    // дорога должна задевать квадрат
    let hitAny = false
    for (let si = 0; si < 4; si++) {
      const hit = segCross(a.x, a.z, b.x, b.z, sides[si][0], sides[si][1], sides[si][2], sides[si][3])
      if (!hit) continue
      hitAny = true
      // проём? расстояние от точки пересечения до края полотна (hw 3.5) — ищем панели в полосе
      const [hx, hz] = hit
      // панели забора в 6 м от точки пересечения поперёк дороги?
      let blocked = false
      for (const s of fs.segs) {
        if (!s.col) continue
        if (Math.hypot(s.x - hx, s.z - hz) > 8) continue
        // панель перекрывает ось дороги НИЖЕ 2.85 м (КПП-балка — не блокатор)?
        const ground2 = terrainHeight(s.x, s.z)
        if (roadGap(s.x, s.z) < Math.max(s.col.hx, s.col.hz) - 0.2 && s.col.y0 < ground2 + 2.85) { blocked = true; break }
      }
      const sideName = ['север', 'восток', 'юг', 'запад'][si]
      console.log(`  ${blocked ? '✗' : '✓'} ${fs.name} × ${a.name}→${b.name}: пересечение (${hx.toFixed(1)},${hz.toFixed(1)}) сторона=${sideName} ${blocked ? '— ЗАБОР НА ДОРОГЕ' : '— проём чист'}`)
    }
    if (!hitAny) { /* не пересекает — ок */ }
  }
}

console.log('=== D. РЕЛЬЕФ НАД ПОЛОТНОМ (трава поверх асфальта) ===')
// v43: плиты = сетка сэмплов карвинга (n = max(2, ceil(len/3.5)),
// бит-в-бит как в carvePolyline/world.ts) — эмуляция addRoadPlate
function platePoke(x0: number, z0: number, x1: number, z1: number, out: { x: number; z: number; d: number }[]) {
  const len = Math.hypot(x1 - x0, z1 - z0)
  void len
  const dx = x1 - x0, dz = z1 - z0
  const L = Math.hypot(dx, dz) || 1e-6
  const px = -dz / L, pz = dx / L
  const HW = 3.5
  const corn: [number, number][] = [
    [x0 - px * HW, z0 - pz * HW], [x0 + px * HW, z0 + pz * HW],
    [x1 + px * HW, z1 + pz * HW], [x1 - px * HW, z1 - pz * HW],
  ]
  // сэмплы внутри плиты: 5×3 сетка
  for (let a = 0; a <= 4; a++) {
    for (let b2 = 0; b2 <= 2; b2++) {
      const u = a / 4, v = b2 / 2
      // билинейно по углам: c00..c11 (по параметрам u вдоль, v поперёк)
      const sx = (corn[0][0] * (1 - u) + corn[3][0] * u) * (1 - v) + (corn[1][0] * (1 - u) + corn[2][0] * u) * v
      const sz = (corn[0][1] * (1 - u) + corn[3][1] * u) * (1 - v) + (corn[1][1] * (1 - u) + corn[2][1] * u) * v
      const plateY = roadY(x0 + dx * u, z0 + dz * u) // приближение: ось
      // точная плита: v43 — углы = высоты ОСИ на концах (плита плоская поперёк)
      const h00 = roadY(x0, z0), h10 = roadY(x1, z1)
      const h01 = h00, h11 = h10
      const py = h00 * (1 - u) * (1 - v) + h10 * u * (1 - v) + h01 * (1 - u) * v + h11 * u * v
      void plateY
      const terr = terrainHeight(sx, sz)
      if (terr > py + 0.02 && terr > 0.6) {
        // перекрёсток: точка в полосе ДРУГОЙ дороги — её плиты
        // (свой lift ≥0.065) лежат выше рельефа и закрывают «прокол»
        let covered = false
        for (let k = 0; k < ROAD_AXES.length && !covered; k++) {
          const r = ROAD_AXES[k]
          if (distToSeg2D(sx, sz, r.ax, r.az, r.bx, r.bz) < 3.4) covered = true
        }
        if (!covered) out.push({ x: sx, z: sz, d: terr - py })
      }
    }
  }
}
function roadY(x: number, z: number): number {
  return roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06
}
{
  let totalPoke = 0
  const hot: { x: number; z: number; d: number }[] = []
  ROAD_LINKS.forEach(([ai, bi], linkIdx) => {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const n = Math.max(2, Math.ceil(len / 3.5)) // = сетка сэмплов carvePolyline/world.ts v43
    const ux = (b.x - a.x) / n, uz = (b.z - a.z) / n
    for (let i = 0; i < n; i++) {
      const x0 = a.x + ux * i, z0 = a.z + uz * i
      const x1 = a.x + ux * (i + 1), z1 = a.z + uz * (i + 1)
      platePoke(x0, z0, x1, z1, hot)
    }
  })
  totalPoke = hot.length
  // кластеризуем по 20-м ячейкам
  const cells = new Map<string, number>()
  for (const p of hot) {
    const k = `${Math.round(p.x / 20)}_${Math.round(p.z / 20)}`
    cells.set(k, Math.max(cells.get(k) ?? 0, p.d))
  }
  report(totalPoke === 0, `рельеф выше полотна: точек=${totalPoke}, ячеек=${cells.size}`)
  let shown = 0
  for (const [k, d] of [...cells.entries()].sort((a, b) => b[1] - a[1])) {
    if (shown++ > 25) break
    const [cx, cz] = k.split('_').map(Number)
    console.log(`    ячейка (~${cx * 20},${cz * 20}) подъём до ${d.toFixed(2)} м`)
  }
}

console.log('=== E. ТРАВА-КОНУСЫ на асфальте (симуляция) ===')
{
  // воспроизводим цикл травы (Math.random) — 200k проб
  let onAsphalt = 0, placed = 0
  const N = 200000
  for (let i = 0; i < N; i++) {
    const x = (Math.random() - 0.5) * 1600 * 0.9
    const z = (Math.random() - 0.5) * 1600 * 0.9
    const h = terrainHeight(x, z)
    if (h < 2.5 || h > 28) continue
    if (roadGap(x, z) < 0) { onAsphalt++ }  // если бы упал на асфальт
    placed++
  }
  console.log(`  проб=${N}, суша=${placed}, «на асфальте без фильтра»=${onAsphalt} (фильтр onAnyRoad(8.5) их уберёт: ${(onAsphalt === 0 ? 0 : 100).toFixed(0)}%)`)
}

console.log(bad === 0 ? '\nИТОГ: чисто' : `\nИТОГ: проблем=${bad}`)
