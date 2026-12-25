// v278_furn_sim.ts — симуляция ШАБЛОННОЙ авто-рассадки мебели (как в
// game.ts furnPut п.6 v278): реальные габариты предметов из GLB
// (v278_furn_sizes.py), проверка (а) внутри габаритов здания (в
// локальных осях фасада), (б) 0 пересечений пар, (в) дверь свободна.
// Запуск: npx tsx scripts/v278_furn_sim.ts
import { generateTowns } from '../src/lib/game/world'

// РЕАЛЬНЫЕ габариты мебели (X×Z в метрах, из GLB после нормировки):
// wardrobe — шкаф-стенка (большая), bed — кровать 0.82×1.75 и т.д.
const FS: Record<string, [number, number]> = {
  wardrobe: [0.62, 2.81], bed: [0.82, 1.75], table: [0.47, 1.31],
  chair: [0.54, 0.54], dresser: [0.32, 0.87], shelf: [1.01, 1.77],
}
type Item = { x: number; z: number; k: string; b: string; lx: number; lz: number; rot: boolean }
// rot: true = предмет повёрнут на 90° (габариты X↔Z меняются местами)

const towns = generateTowns()
const items: Item[] = []
const buildings = new Map<string, { cx: number; cz: number; hw: number; hd: number; side: number }>()

let totalHomes = 0, totalBarns = 0, totalSheds = 0
for (const t of towns) {
  for (const b of t.buildings) {
    if (b.type === 'warehouse' || b.type === 'ruin') continue
    if (b.w < 3.4 || b.d < 3.4) continue
    const id = `${t.name} ${b.type}(${b.cx.toFixed(0)},${b.cz.toFixed(0)})`
    const sideB: 0 | 1 | 2 | 3 = b.type === 'shed' ? 3 : b.doorSide
    buildings.set(id, { cx: b.cx, cz: b.cz, hw: b.w / 2, hd: b.d / 2, side: sideB })
    if (b.type === 'house' || b.type === 'twostory' || b.type === 'townhouse') totalHomes++
    else if (b.type === 'barn') totalBarns++
    else totalSheds++

    // ── та же логика, что game.ts (п.6 v278, шаблон) ──
    let a = (Math.floor(b.cx * 100 + b.cz) + 0x6D2B79F5) | 0
    const seedR = () => {
      a = (a + 0x6D2B79F5) | 0
      let t2 = Math.imul(a ^ (a >>> 15), 1 | a)
      t2 = (t2 + Math.imul(t2 ^ (t2 >>> 7), 61 | t2)) ^ t2
      return ((t2 ^ (t2 >>> 14)) >>> 0) / 4294967296
    }
    const flipX = seedR() < 0.5 ? 1 : -1
    const side: 0 | 1 | 2 | 3 = b.type === 'shed' ? 3 : b.doorSide
    const along = (side % 2 === 0) ? b.w : b.d
    const deep = (side % 2 === 0) ? b.d : b.w
    const hl = along / 2, hdp = deep / 2
    const hdw = b.w / 2
    const toWorld = (lx: number, lz: number): [number, number] => {
      const fx = lx * flipX, fz = lz
      switch (side) {
        case 0: return [b.cx + fx, b.cz - hdp + fz]
        case 2: return [b.cx - fx, b.cz + hdp - fz]
        case 1: return [b.cx + hdw - fz, b.cz + fx]
        default: return [b.cx - hdw + fz, b.cz - fx]
      }
    }
    const small = along < 5 || deep < 4.6
    const bedX = hl - 0.62, bedZ = deep - 1.08
    const wardX = -(hl - 1.62), wardZ = deep - 0.52
    const tableX = -(hl - 0.85), tableZ = deep * 0.45
    const chairX = tableX + 1.05
    const dressX = hl - 0.38, dressZ = 0.55
    const put = (k: string, lx: number, lz: number, rot = false) => {
      const [x, z] = toWorld(lx, lz)
      items.push({ x, z, k, b: id, lx, lz, rot })
    }
    if (b.type === 'house' || b.type === 'twostory' || b.type === 'townhouse') {
      put('bed', bedX, bedZ)
      if (!small) put('wardrobe', wardX, wardZ, true)
      put('table', tableX, tableZ, true)
      put('chair', chairX, tableZ)
      put('dresser', dressX, dressZ)
    } else if (b.type === 'barn') {
      put('table', -(hl - 0.85), 0.85)
      put('chair', -(hl - 0.85), 2.2)
      put('shelf', hl - 1.15, deep - 1.0)
    } else {
      put('shelf', hl - 1.15, deep - 0.72, true)
    }
  }
}

console.log('зданий: жилых', totalHomes, '| амбаров', totalBarns, '| сараев', totalSheds)
console.log('предметов мебели:', items.length)
const byKind: Record<string, number> = {}
for (const it of items) byKind[it.k] = (byKind[it.k] ?? 0) + 1
console.log('по видам:', JSON.stringify(byKind))

// (а) внутри здания в ЛОКАЛЬНЫХ осях (lx вдоль фасада, lz от двери:
// 0=стена с дверью, deep=дальняя стена)
let outside = 0
for (const it of items) {
  const b = buildings.get(it.b)!
  const [fx0, fz0] = FS[it.k]
  const fx = it.rot ? fz0 : fx0, fz = it.rot ? fx0 : fz0
  const alongHalf = (b.side % 2 === 0) ? b.hw : b.hd
  const deepFull = (b.side % 2 === 0) ? b.hd * 2 : b.hw * 2
  if (Math.abs(it.lx) + fx / 2 > alongHalf + 0.01 || it.lz + fz / 2 > deepFull + 0.01 || it.lz - fz / 2 < -0.01) {
    outside++
    if (outside <= 8) console.log('  ЗА ГАБАРИТОМ:', it.b, it.k, 'lx=' + it.lx.toFixed(1), 'lz=' + it.lz.toFixed(1), 'комната ' + (alongHalf * 2).toFixed(1) + '×' + deepFull.toFixed(1))
  }
}
console.log('предметов ЗА габаритом здания:', outside)

// (б) пересечения пар в одном здании (в локальных осях, повороты
// предметов игнорируем — консервативно берём max габарит)
let overlap = 0
const perB: Record<string, Item[]> = {}
for (const it of items) (perB[it.b] ??= []).push(it)
for (const [bid, list] of Object.entries(perB)) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const p = list[i], q = list[j]
    const px = p.rot ? FS[p.k][1] : FS[p.k][0], pz = p.rot ? FS[p.k][0] : FS[p.k][1]
    const qx = q.rot ? FS[q.k][1] : FS[q.k][0], qz = q.rot ? FS[q.k][0] : FS[q.k][1]
    const dx = Math.abs(p.lx - q.lx) - (px + qx) / 2
    const dz = Math.abs(p.lz - q.lz) - (pz + qz) / 2
    if (dx < 0 && dz < 0) { overlap++; if (overlap <= 8) console.log('  ПЕРЕСЕЧЕНИЕ:', bid, p.k, '×', q.k) }
  }
}
console.log('пересечений пар:', overlap)

// (в) дверь свободна: центр фасада (lx≈0, lz≈0) — предмет не ближе 0.5 м
let doorBlocked = 0
for (const it of items) {
  const [fx0, fz0] = FS[it.k]
  const fx = it.rot ? fz0 : fx0, fz = it.rot ? fx0 : fz0
  if (Math.abs(it.lx) < fx / 2 + 0.35 && it.lz < fz / 2 + 0.35) {
    doorBlocked++
    console.log('  У ДВЕРИ:', it.b, it.k, 'lx=' + it.lx.toFixed(1), 'lz=' + it.lz.toFixed(1))
  }
}
console.log('предметов у двери:', doorBlocked)
console.log(outside === 0 && overlap === 0 && doorBlocked === 0 ? 'СИМУЛЯЦИЯ: OK' : 'СИМУЛЯЦИЯ: ЕСТЬ ПРОБЛЕМЫ')
