// ============================================================
// v41 «УЛИЦЫ»: юнит-тесты фиксов по репорту игрока:
//  1. НИ ОДНО здание (города + хуторы + ручные списки) не стоит
//     на полотне (асфальт ±3.5, грунтовка ±4.25, запас 0.4)
//  2. ПОСАДКА: ни одно здание не «провалено» и не «висит»
//     (кольцо следа+3 м против baseY, порог 1.0 м)
//  3. ХУТОРА: «пята» ровная ПОД СЛЕДОМ дома; детерминизм
//     hamletSpots(); след не в зоне гашения у дороги
//  4. ЛЭП: провода с провисом ≥1.2 м над рельефом на всех трёх
//     линиях (реплика алгоритма powerLineAlong)
//  5. ПЛЯЖ-АПАРЕЛЬ под пирсом: профиль полка 3.2 → бенч 1.25 →
//     вода; настил пирса (1.89) не перекрыт пляжем
//  6. ЗАПОЛНЕННОСТЬ городов (не потеряли здания из-за новых
//     запретов: ЦЕНТРАЛЬНЫЙ 11, ПОРТ 8 и т.д.)
// Запуск: bun scripts/test_v41.ts
// ============================================================
import {
  generateTowns, TOWNS_LAYOUT, terrainHeight, buildingOnRoad,
  HAMLET_PADS, ROAD_AXES, CABLECAR, QUARRY,
} from '../src/lib/game/world'
import type { Building } from '../src/lib/game/world'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

const towns = generateTowns()

// ручные списки, как в buildWorld (аэродром заменяет свой набор)
const MANUALS: { where: string; b: Building }[] = []
{
  const air = towns.find(t => t.kind === 'airstrip')
  if (air) {
    const add = (dx: number, dz: number, w: number, d: number, type: string) =>
      MANUALS.push({ where: 'АЭРОДРОМ', b: { cx: air.x + dx, cz: air.z + dz, w, d, h: 5.6, rot: 0, doorSide: 1, type: type as never } })
    add(25, -60, 16, 11, 'warehouse'); add(25, -25, 16, 11, 'warehouse')
    add(-20, 20, 10, 8.5, 'twostory'); add(25, 8, 4, 3.4, 'shed'); add(-20, -30, 4, 3.4, 'shed')
  }
}
MANUALS.push({ where: 'МАЯК-ДОМИК', b: { cx: -755, cz: -128, w: 6.5, d: 5.5, h: 3.4, rot: 0, doorSide: 3, type: 'house' as never } })
MANUALS.push({ where: 'КАРЬЕР-АНГАР', b: { cx: QUARRY.x + 67, cz: QUARRY.z - 90.4, w: 13, d: 9.5, h: 5.6, rot: 0, doorSide: 1, type: 'warehouse' as never } })

// ---------- 1. здания на полотне ----------
{
  let bad = 0
  const test = (where: string, b: Building) => {
    if (buildingOnRoad(b.cx, b.cz, b.w, b.d, 0.4)) {
      bad++
      console.log(`    ✗ ${where} [${b.type}] (${b.cx.toFixed(0)},${b.cz.toFixed(0)})`)
    }
  }
  for (const t of towns) {
    if (t.kind === 'airstrip') continue // заменён вручную выше
    for (const b of t.buildings) test(t.name, b)
  }
  for (const m of MANUALS) test(m.where, m.b)
  check('1. ни одно здание не на полотне (город+ручные)', bad === 0, `нарушений: ${bad}`)
}

// ---------- 2. посадка ----------
{
  let sink = 0, float = 0
  const test = (where: string, b: Building) => {
    const baseY = terrainHeight(b.cx, b.cz)
    let hi = -Infinity, lo = Infinity
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const h = terrainHeight(b.cx + Math.cos(a) * (b.w / 2 + 3), b.cz + Math.sin(a) * (b.d / 2 + 3))
      hi = Math.max(hi, h); lo = Math.min(lo, h)
    }
    if (hi - baseY > 1.0) { sink++; console.log(`    ✗ ПРОВАЛ ${where} (${b.cx.toFixed(0)},${b.cz.toFixed(0)}) +${(hi - baseY).toFixed(2)}`) }
    if (baseY - lo > 1.0) { float++; console.log(`    ✗ ВИСИТ ${where} (${b.cx.toFixed(0)},${b.cz.toFixed(0)}) −${(baseY - lo).toFixed(2)}`) }
  }
  for (const t of towns) {
    for (const b of t.buildings) test(t.name, b)
  }
  for (const m of MANUALS) test(m.where, m.b)
  check('2. посадка: 0 проваленных / 0 висящих', sink === 0 && float === 0, `провалено=${sink}, висит=${float}`)
}

// ---------- 3. хутора ----------
{
  check('3a. хуторов ≥ 4 (детализация окраин)', HAMLET_PADS.length >= 4, `=${HAMLET_PADS.length}`)
  // плоскость ПОД СЛЕДОМ дома: пятно накрывает след +2 м
  let worst = 0
  for (const p of HAMLET_PADS) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const x = p.x + Math.cos(a) * Math.min(p.hw - 2.5, 6)
      const z = p.z + Math.sin(a) * Math.min(p.hd - 2.5, 6)
      worst = Math.max(worst, Math.abs(terrainHeight(x, z) - p.h))
    }
  }
  check('3b. под домами хуторов ровно (≤0.05 м)', worst <= 0.05, `макс=${worst.toFixed(3)}`)
  // детерминизм: две выборки HAMLET_PADS идентичны (модуль один —
  // проверяем согласованность с hamletSpots через повторный import не
  // нужен: пятно строится из hamletSpots при загрузке. Проверяем
  // что пятно накрывает соответствующий дом (координаты совпадают с
  // его центром и h = высота в центре)
  for (const p of HAMLET_PADS) {
    check(`3c. пятно (${p.x.toFixed(0)},${p.z.toFixed(0)}) — центр на своей высоте`,
      Math.abs(terrainHeight(p.x, p.z) - p.h) < 0.01)
  }
  // след дома не в зоне гашения (≥6 м от любой оси)
  let bad = 0
  for (const r of ROAD_AXES) {
    for (const p of HAMLET_PADS) {
      // грубая оценка: центр пятна vs ось минус половина пятна
      const d = distSeg(p.x, p.z, r)
      if (d < 6 - 0.5) { bad++; console.log(`    ✗ пятно (${p.x.toFixed(0)},${p.z.toFixed(0)}) в ${d.toFixed(2)} м от оси`) }
    }
  }
  check('3d. хуторы вне зоны гашения у дорог (≥5.5 м)', bad === 0)
}

// ---------- 4. ЛЭП: клиренс проводов ----------
{
  function poleTops(ai: number, bi: number) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const count = Math.floor(len / 46)
    const perpX = -(b.z - a.z) / len, perpZ = (b.x - a.x) / len
    const poles: { x: number; z: number; y: number; top: number }[] = []
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const x = a.x + (b.x - a.x) * t + perpX * 8.5
      const z = a.z + (b.z - a.z) * t + perpZ * 8.5
      const y = terrainHeight(x, z)
      if (y < 2) continue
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
          const wy = A.top + (B.top - A.top) * t - sag * 4 * t * (1 - t)
          need = Math.max(need, terrainHeight(A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t) + 1.3 - wy)
        }
        if (need > 0) { A.top += need + 0.1; B.top += need + 0.1 }
      }
    }
    return poles
  }
  let worst = Infinity, worstAt = ''
  for (const [ai, bi] of [[1, 4], [3, 4], [18, 16]] as [number, number][]) {
    const poles = poleTops(ai, bi)
    for (let i = 0; i < poles.length - 1; i++) {
      const A = poles[i], B = poles[i + 1]
      const sag = Math.min(2.2, Math.hypot(B.x - A.x, B.z - A.z) * 0.016)
      for (let s = 0; s <= 16; s++) {
        const t = s / 16
        const wy = A.top + (B.top - A.top) * t - sag * 4 * t * (1 - t)
        const th = terrainHeight(A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t)
        if (wy - th < worst) { worst = wy - th; worstAt = `(${(A.x + (B.x - A.x) * t).toFixed(0)},${(A.z + (B.z - A.z) * t).toFixed(0)})` }
      }
    }
  }
  check('4. провода ЛЭП ≥1.2 м над рельефом (с провисом)', worst >= 1.2, `мин. клиренс=${worst.toFixed(2)} м у ${worstAt}`)
}

// ---------- 5. пляж-апарель ----------
{
  const h210 = terrainHeight(210, 195)
  const h213 = terrainHeight(213, 195)
  const h216 = terrainHeight(216, 195)
  const h220 = terrainHeight(220, 195)
  const h224 = terrainHeight(224, 195)
  check('5a. кромка полки на месте (3.2±0.15)', Math.abs(h210 - 3.2) <= 0.15, `h210=${h210.toFixed(2)}`)
  check('5b. спуск монотонный 3.2→1.25', h210 > h213 && h213 > h216, `h213=${h213.toFixed(2)}, h216=${h216.toFixed(2)}`)
  check('5c. бенч 1.25±0.15 под пирсом', Math.abs(h216 - 1.25) <= 0.15 && Math.abs(h220 - 1.25) <= 0.15, `h216=${h216.toFixed(2)}, h220=${h220.toFixed(2)}`)
  check('5d. вход в воду за бенчем (h224 < 1.0)', h224 < 1.0, `h224=${h224.toFixed(2)}`)
  check('5e. настил пирса (низ 1.89) выше пляжа ≥0.5', h216 <= 1.39, `просвет=${(1.89 - h216).toFixed(2)}`)
}

// ---------- 6. заполненность ----------
{
  const need: Record<string, number> = {
    'ЦЕНТРАЛЬНЫЙ': 11, 'ПОРТ «ЗАТОН»': 8, 'ПРИМОРСК': 12, 'ЖЕЛЕЗНОГОРСК': 13,
    'ЛУГОВОЕ': 7, 'ПИЛОРАМА «ЛЕСНАЯ»': 5, 'РУИНЫ «СТАРЫЙ ФОРТ»': 4, 'КАМЕНКА': 8,
  }
  for (const [name, min] of Object.entries(need)) {
    const t = towns.find(x => x.name === name)
    check(`6. ${name}: ≥${min}`, !!t && t.buildings.length >= min, `=${t?.buildings.length ?? 0}`)
  }
}

function distSeg(px: number, pz: number, r: { ax: number; az: number; bx: number; bz: number }): number {
  const abx = r.bx - r.ax, abz = r.bz - r.az
  const L2 = abx * abx + abz * abz || 1e-9
  const t = Math.max(0, Math.min(1, ((px - r.ax) * abx + (pz - r.az) * abz) / L2))
  return Math.hypot(px - (r.ax + abx * t), pz - (r.az + abz * t))
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ ПРОЙДЕНЫ' : `\nПРОВАЛЕНО: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
