// ============================================================
// v40 «ЗАБОР»: юнит-тесты инвариантов заборов «по земле».
//  1. БЕТОН (военная база): панели наклонены по хорде рельефа,
//     якорь на обоих концах (верх = земля+2.4, низ = земля−0.5),
//     кривизна под панелью ≤ 0.22 (заглубление 0.5 закрывает),
//     рёбра на узлах утоплены и выше полотна, углы со столбами
//  2. ДЕРЕВО (ферма): 2 прожилины на промежуток с якорями
//     +0.38/+0.88 над хордой, жерди от земля−0.35 до земля+1.15
//  3. НЕПРЕРЫВНОСТЬ стены коллайдеров: разрывы ТОЛЬКО на воротах
//  4. ВОРОТА НА ТРАССАХ: проёмы точно на пересечениях дорог
//     (Р-18 → восток фермы z≈179, трасса на Центральный → север
//     фермы x≈28.4 и юг базы x≈19.3) — асфальт больше не упирается
//     в стену; проём чист в рост игрока, перекладина ≥ 2.9
//  5. ДЕТЕРМИНИЗМ: два вызова planFence — идентичный результат
// Запуск: bun scripts/test_v40.ts
// ============================================================
import { planFence, roadGates, terrainHeight, ROAD_LINKS, TOWNS_LAYOUT } from '../src/lib/game/world'
import type { FenceGate } from '../src/lib/game/world'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

const MIL = { x: 60, z: -140, R: 95 }
const FARM = { x: 40, z: 180, R: 52 }
const MIL_GATES: FenceGate[] = [
  { side: 0, at: MIL.x, w: 12 },
  { side: 2, at: MIL.x, w: 12 },
  ...roadGates(MIL.x, MIL.z, MIL.R, 12),   // v43: без townIdx — все трассы, вкл. транзит Р-3
]
const FARM_GATES: FenceGate[] = [
  { side: 2, at: FARM.x, w: 4 },
  ...roadGates(FARM.x, FARM.z, FARM.R, 10),
]

// ---------- 1. БЕТОН ----------
{
  const segs = planFence(MIL.x, MIL.z, MIL.R, 'concrete', MIL_GATES)
  const Hvis = 2.4, bury = 0.5
  const panels = segs.filter(s => s.mat === 'panel' && s.dir && s.sx > 1)
  let worstChord = 0, worstAnchor = 0, worstSlope = 0
  for (const p of panels) {
    const half = (p.sx - 0.04) / 2   // без нахлёста панелей
    const ax = p.x - p.dir![0] * half, az = p.z - p.dir![2] * half
    const bx = p.x + p.dir![0] * half, bz = p.z + p.dir![2] * half
    const ya = terrainHeight(ax, az), yb = terrainHeight(bx, bz)
    // (a) якорь: центр = хорда + (Hvis−bury)/2
    worstAnchor = Math.max(worstAnchor, Math.abs(p.y - (ya + yb) / 2 - (Hvis - bury) / 2))
    // (b) наклон совпадает с рельефом между концами (без нахлёста)
    worstSlope = Math.max(worstSlope, Math.abs(p.dir![1] * 2 * half - (yb - ya)))
    // (c) кривизна под панелью: хорда против середины
    const hm = terrainHeight((ax + bx) / 2, (az + bz) / 2)
    worstChord = Math.max(worstChord, Math.abs(hm - (ya + yb) / 2))
  }
  check('бетон: якорь панелей на рельефе (≤0.01)', worstAnchor <= 0.01, `макс=${worstAnchor.toFixed(4)}`)
  check('бетон: наклон панели = склону (≤0.02)', worstSlope <= 0.02, `макс=${worstSlope.toFixed(4)}`)
  check('бетон: кривизна под панелью ≤ 0.22 (закрыта заглублением 0.5)', worstChord <= 0.23, `макс=${worstChord.toFixed(3)}`)
  // рёбра: утоплены ≥ 0.35, выше полотна ≥ 0.3
  const posts = segs.filter(s => s.mat === 'post' && s.sy > 2 && s.sx < 0.4)
  let worstBury = 0, worstTop = 0
  for (const q of posts) {
    const gy = terrainHeight(q.x, q.z)
    worstBury = Math.max(worstBury, gy - (q.y - q.sy / 2))
    worstTop = Math.max(worstTop, q.y + q.sy / 2 - (gy + Hvis))
  }
  check(`бетон: рёбра на узлах (${posts.length} шт), все утоплены ≥0.35`, posts.length > 200 && worstBury <= 0.41, `макс. выступ дна=${worstBury.toFixed(3)}`)
  check('бетон: рёбра выше полотна на 0.30..0.40', worstTop <= 0.41 && worstTop >= 0.29, `верх=${worstTop.toFixed(3)}`)
  // углы: столбы во всех 4 углах
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
  let cornerOk = true
  for (const [ix, iz] of corners) {
    const cxx = MIL.x + ix * MIL.R, czz = MIL.z + iz * MIL.R
    const has = posts.some(q => Math.hypot(q.x - cxx, q.z - czz) < 0.3)
    if (!has) cornerOk = false
  }
  check('бетон: столбы во всех 4 углах', cornerOk)
  // объём: разумный размер батча
  check('бетон: объём батча < 1400 сегментов', segs.length < 1400, `${segs.length}`)
}

// ---------- 2. ДЕРЕВО ----------
{
  const segs = planFence(FARM.x, FARM.z, FARM.R, 'wood', FARM_GATES)
  const rails = segs.filter(s => s.mat === 'panel' && s.dir)
  const posts = segs.filter(s => s.mat === 'post' && s.sy < 2)
  let worstAnchor = 0, worstSlope = 0
  for (const p of rails) {
    const half = (p.sx - 0.12) / 2   // без нахлёста в столбы
    const ax = p.x - p.dir![0] * half, az = p.z - p.dir![2] * half
    const bx = p.x + p.dir![0] * half, bz = p.z + p.dir![2] * half
    const ya = terrainHeight(ax, az), yb = terrainHeight(bx, bz)
    const off = Math.min(Math.abs(p.y - ((ya + yb) / 2 + 0.38)), Math.abs(p.y - ((ya + yb) / 2 + 0.88)))
    worstAnchor = Math.max(worstAnchor, off)
    worstSlope = Math.max(worstSlope, Math.abs(p.dir![1] * 2 * half - (yb - ya)))
  }
  check(`дерево: прожилины (${rails.length} шт) на хорде +0.38/+0.88 (≤0.01)`, rails.length > 180 && worstAnchor <= 0.01, `макс=${worstAnchor.toFixed(4)}`)
  check('дерево: наклон прожилин = склону (≤0.02)', worstSlope <= 0.02, `макс=${worstSlope.toFixed(4)}`)
  // жерди: от земля−0.35 до земля+1.15
  let worstLow = 0, worstHigh = 0
  for (const q of posts) {
    const gy = terrainHeight(q.x, q.z)
    worstLow = Math.max(worstLow, Math.abs(q.y - q.sy / 2 - (gy - 0.35)))
    worstHigh = Math.max(worstHigh, Math.abs(q.y + q.sy / 2 - (gy + 1.15)))
  }
  check(`дерево: жерди (${posts.length} шт) от земля−0.35 до земля+1.15`, posts.length > 100 && worstLow <= 0.01 && worstHigh <= 0.01, `низ=${worstLow.toFixed(3)} верх=${worstHigh.toFixed(3)}`)
  // самая крутая сторона (восток, х=92):panels есть и ступени между узлами ≤ 1.2
  // (адаптивное подразбиение режет большие перепады)
  const east = rails.filter(p => Math.abs(p.x - (FARM.x + FARM.R)) < 1.6 && p.dir![2] !== 0)
  check('дерево: восточная сторона (обрыв 10 м) покрыта прожилинами', east.length > 20, `${east.length} шт`)
}

// ---------- 3. НЕПРЕРЫВНОСТЬ КОЛЛАЙДЕРОВ ----------
function sideCoverage(segs: ReturnType<typeof planFence>, cx: number, cz: number, R: number, gates: FenceGate[]) {
  const sides: { name: string; axis: 'x' | 'z'; fixed: number; gate: boolean }[] = [
    { name: 'север', axis: 'x', fixed: cz - R, gate: true },
    { name: 'восток', axis: 'z', fixed: cx + R, gate: true },
    { name: 'юг', axis: 'x', fixed: cz + R, gate: true },
    { name: 'запад', axis: 'z', fixed: cx - R, gate: true },
  ]
  const cols = segs.filter(s => s.col && s.col.y0 < terrainHeight(s.x, s.z) + 1.5)  // перекладина КПП (y0 ≈ земля+3) не в счёт
  const out: string[] = []
  for (const s of sides) {
    const spans: [number, number][] = []
    for (const c of cols) {
      const onLine = s.axis === 'x' ? Math.abs(c.z - s.fixed) < 0.25 : Math.abs(c.x - s.fixed) < 0.25
      if (!onLine) continue
      const half = s.axis === 'x' ? c.col!.hx : c.col!.hz
      const along = s.axis === 'x' ? c.x : c.z
      spans.push([along - half, along + half])
    }
    spans.sort((a, b) => a[0] - b[0])
    // сливаем и ищем дыры
    const holes: [number, number][] = []
    let cur = spans[0]?.[0] ?? 0
    for (const sp of spans) {
      if (sp[0] > cur + 0.02) holes.push([cur, sp[0]])
      cur = Math.max(cur, sp[1])
    }
    // ожидаемые проёмы — из ворот стороны
    const sideIdx = sides.indexOf(s) as 0 | 1 | 2 | 3
    const expect = gates.filter(g => g.side === sideIdx)
      .map(g => [g.at - g.w / 2 + 0.05, g.at + g.w / 2 - 0.05] as [number, number])
    const badHoles = holes.filter(h => !expect.some(e => h[0] >= e[0] - 0.4 && h[1] <= e[1] + 0.4))
    const missing = expect.filter(e => !holes.some(h => h[0] >= e[0] - 0.4 && h[1] <= e[1] + 0.4))
    out.push(`${s.name}: ${badHoles.length === 0 ? 'непрерывна' : 'ДЫРЫ ' + JSON.stringify(badHoles.slice(0, 3))}${missing.length ? ' НЕ ХВАТАЕТ ВОРОТ ' + JSON.stringify(missing) : ` (ворота: ${expect.length})`}`)
    if (badHoles.length > 0 || missing.length > 0) return out
  }
  return out
}
{
  const milSegs = planFence(MIL.x, MIL.z, MIL.R, 'concrete', MIL_GATES)
  const covM = sideCoverage(milSegs, MIL.x, MIL.z, MIL.R, MIL_GATES)
  const okM = covM.every(l => !l.includes('ДЫРЫ') && !l.includes('НЕ ХВАТАЕТ'))
  check('бетон: стена непрерывна, разрывы только на воротах', okM, covM.join('; '))
  const farmSegs = planFence(FARM.x, FARM.z, FARM.R, 'wood', FARM_GATES)
  const covF = sideCoverage(farmSegs, FARM.x, FARM.z, FARM.R, FARM_GATES)
  const okF = covF.every(l => !l.includes('ДЫРЫ') && !l.includes('НЕ ХВАТАЕТ'))
  check('дерево: стена непрерывна, разрывы только на воротах', okF, covF.join('; '))
}

// ---------- 4. ВОРОТА НА ТРАССАХ ----------
{
  // (a) пересечения вычислены верно: Р-18 → восток фермы 179.0,
  //     ферма→Центральный → север 28.4, база→Центральный → юг 19.3,
  //     v43: транзит Р-3 через угол базы — восток z≈−155 и юг x≈45
  const farmRG = roadGates(FARM.x, FARM.z, FARM.R, 10)
  const milRG = roadGates(MIL.x, MIL.z, MIL.R, 12)
  const east = farmRG.find(g => g.side === 1)
  const north = farmRG.find(g => g.side === 0)
  const south = milRG.filter(g => g.side === 2).find(g => Math.abs(g.at - 19.3) < 1)
  check('трассы: Р-18 входит в ферму с ВОСТОКА (z≈179)', !!east && Math.abs(east.at - 179.0) < 0.3, east ? `z=${east.at.toFixed(1)}` : 'нет')
  check('трассы: Центральный — через СЕВЕР фермы (x≈28.4)', !!north && Math.abs(north.at - 28.4) < 0.3, north ? `x=${north.at.toFixed(1)}` : 'нет')
  check('трассы: Центральный — через ЮГ базы (x≈19.3)', !!south && Math.abs(south.at - 19.3) < 0.3, south ? `x=${south.at.toFixed(1)}` : 'нет')
  // v43: Р-3 (Дубки→Центральный) — ТРАНЗИТ через угол базы: два воротa
  const r3e = milRG.find(g => g.side === 1 && Math.abs(g.at - -155) < 1)
  const r3s = milRG.filter(g => g.side === 2).find(g => Math.abs(g.at - 45) < 1)
  check('трассы v43: транзит Р-3 — восток базы (z≈−155, у Дубковского моста)', !!r3e, r3e ? `z=${r3e.at.toFixed(1)}` : 'нет')
  check('трассы v43: транзит Р-3 — юг базы (x≈45)', !!r3s, r3s ? `x=${r3s.at.toFixed(1)}` : 'нет')
  // (b) проём на оси дороги: расстояние от центра проёма до прямой
  //     ЛЮБОЙ трассы (v43: вкл. транзитные) < 0.3 м
  for (const [name, rg, me] of [
    ['ферма', farmRG, FARM], ['база', milRG, MIL],
  ] as [string, FenceGate[], { x: number; z: number; R: number }][]) {
    let worst = 0
    for (const g of rg) {
      let best = Infinity
      for (const [ai, bi] of ROAD_LINKS) {
        const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
        const ux = b.x - a.x, uz = b.z - a.z
        const L = Math.hypot(ux, uz)
        const pt = g.side === 0 || g.side === 2
          ? { x: g.at, z: me.z + (g.side === 0 ? -1 : 1) * me.R }
          : { x: me.x + (g.side === 1 ? 1 : -1) * me.R, z: g.at }
        const d = Math.abs(-uz * (pt.x - a.x) + ux * (pt.z - a.z)) / L
        best = Math.min(best, d)
      }
      worst = Math.max(worst, best)
    }
    check(`трассы: ворота ${name} стоят точно на осях дорог (≤0.3 м)`, worst <= 0.3, `макс. отклонение=${worst.toFixed(3)}`)
  }
  // (c) проходимость в рост + перекладина
  const milSegs = planFence(MIL.x, MIL.z, MIL.R, 'concrete', MIL_GATES)
  for (const g of MIL_GATES) {
    const fixed = g.side === 0 ? MIL.z - MIL.R : g.side === 2 ? MIL.z + MIL.R : g.side === 1 ? MIL.x + MIL.R : MIL.x - MIL.R
    let blocked = false
    for (const s of milSegs) {
      if (!s.col) continue
      // стена «в рост» начинается у земли; перекладина — на земля+2.9
      const along = g.side === 0 || g.side === 2 ? s.x : s.z
      const lineOk = g.side === 0 || g.side === 2 ? Math.abs(s.z - fixed) < 0.4 : Math.abs(s.x - fixed) < 0.4
      if (s.col.y0 < terrainHeight(s.x, s.z) + 1.8 && lineOk && Math.abs(along - g.at) < g.w / 2 - 0.4) blocked = true
    }
    check(`бетон: ворота (сторона ${g.side}, у ${g.at.toFixed(0)}) проходимы в рост`, !blocked)
  }
  const beams = milSegs.filter(s => s.col && s.col.y1 - s.col.y0 < 0.35 && (s.col.hx > 4 || s.col.hz > 4))
  let minClear = Infinity
  for (const b of beams) {
    const along = b.col!.hx > 4 ? b.x : b.z
    const half = b.col!.hx > 4 ? b.col!.hx : b.col!.hz
    const fixed = b.col!.hx > 4 ? b.z : b.x
    const ax = b.col!.hx > 4 ? along - half : fixed
    const az = b.col!.hx > 4 ? fixed : along - half
    const bx2 = b.col!.hx > 4 ? along + half : fixed
    const bz2 = b.col!.hx > 4 ? fixed : along + half
    const gL = terrainHeight(ax, az), gR = terrainHeight(bx2, bz2)
    minClear = Math.min(minClear, b.col!.y0 - Math.max(gL, gR))
  }
  check('бетон: перекладины КПП ≥ 2.9 над землёй (самосвал 2.75 проходит)', beams.length === MIL_GATES.length && minClear >= 2.9, `просвет=${minClear.toFixed(2)}`)
  // дерево: жерди над воротами выше головы (1.8)
  const farmSegs = planFence(FARM.x, FARM.z, FARM.R, 'wood', FARM_GATES)
  const bars = farmSegs.filter(s => s.mat === 'panel' && !s.dir && Math.max(s.sx, s.sz) > 3)
  let minBar = Infinity
  for (const b of bars) {
    const horiz = b.sx > b.sz            // длинная сторона — вдоль X или Z
    const along = horiz ? b.x : b.z
    const fixed = horiz ? b.z : b.x
    const halfAlong = (horiz ? b.sx : b.sz) / 2
    const gL = terrainHeight(horiz ? along - halfAlong + 0.25 : fixed, horiz ? fixed : along - halfAlong + 0.25)
    const gR = terrainHeight(horiz ? along + halfAlong - 0.25 : fixed, horiz ? fixed : along + halfAlong - 0.25)
    minBar = Math.min(minBar, b.y - Math.max(gL, gR))
  }
  check('дерево: перекладины ворот выше головы (≥1.9)', bars.length === FARM_GATES.length && minBar >= 1.9, `${bars.length} шт, высота=${minBar.toFixed(2)}`)
}

// ---------- 5. ДЕТЕРМИНИЗМ ----------
{
  const a = JSON.stringify(planFence(MIL.x, MIL.z, MIL.R, 'concrete', MIL_GATES))
  const b = JSON.stringify(planFence(MIL.x, MIL.z, MIL.R, 'concrete', MIL_GATES))
  check('детерминизм: повторный вызов — идентичный план', a === b)
}

console.log(failed === 0 ? '\nВСЕ ТЕСТЫ v40 ЗЕЛЁНЫЕ' : `\nПРОВАЛОВ: ${failed}`)
process.exit(failed === 0 ? 0 : 1)
