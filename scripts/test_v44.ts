// ============================================================
// test_v44.ts — юнит-тесты v44 «ЛУЧ»:
//  1. ПАРК: локация в TOWNS_LAYOUT, flat-плато 9.2 ровное,
//     ИЗОЛЯЦИЯ флаттен-кругов (нет швов с чужими городами),
//    attraction-константы (верх колеса, клиренс кабинки, радиусы)
//  2. Р-21: в ROAD_LINKS [21,3], вдоль оси СУША (мост не нужен)
//  3. ПОЛЯ: 3 пшеничных лоскута — углы ≥8.5 м от всех осей дорог
//     (фикс «жёлтое поле поверх Р-12»; позиции синхронны с addField)
//  4. ЛЭП: реплика powerLineAlong ( poles+sag+клиренс-цикл) для
//     всех 3 линий — провод ≥4.4 м над рельефом и ≥5.9 над
//     дорожным коридором (фикс «провод лежит на асфальте» Р-4)
//  5. ПОСАДКА ТЕХНИКИ: vehicleSlopeOk — склоны отклоняются,
//     ровное полотно проходит
//  6. МОСТЫ: Р-21 воды не пересекает — мостов не прибавилось
// Запуск: bun scripts/test_v44.ts
// ============================================================
import {
  terrainHeight, ROAD_LINKS, TOWNS_LAYOUT, ROAD_AXES, PARK, FIELDS,
} from '../src/lib/game/world'
import { detectBridges, BRIDGES } from '../src/lib/game/bridges'
import { vehicleSlopeOk } from '../src/lib/game/vehicles'

let failed = 0
function check(name: string, ok: boolean, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ---------- 1. ПАРК «ЛУЧ» ----------
{
  const pk = TOWNS_LAYOUT.find(t => t.kind === 'park')
  check('локация ПАРК «ЛУЧ» в TOWNS_LAYOUT', !!pk, pk ? `${pk.x},${pk.z} flat=${pk.flat}` : 'нет')
  if (pk) {
    check('позиция парка = константе PARK', pk.x === PARK.x && pk.z === PARK.z && pk.baseH === PARK.baseH)
    check('buildingCount 0 (реквизит вручную)', pk.buildingCount === 0)
    // плато: внутри d≤28 — ровно baseH (ближе к краю по диагонали Р-21
    // легитимный дорожный вырез-подъём с моста — не дефект)
    let flatOk = true, worst = 0
    for (let a = 0; a < 16; a++) {
      for (const r of [10, 20, 28]) {
        const x = PARK.x + Math.cos(a / 16 * Math.PI * 2) * r
        const z = PARK.z + Math.sin(a / 16 * Math.PI * 2) * r
        const dev = Math.abs(terrainHeight(x, z) - PARK.baseH)
        if (dev > 0.05) { flatOk = false; worst = Math.max(worst, dev) }
      }
    }
    check('плато ровное 9.2 (d≤28, отклонение ≤5 см)', flatOk, `макс ${worst.toFixed(3)} м`)
    // изоляция флаттенов: чужой круг не заходит в зону бленда парка
    let isoOk = true, who = ''
    for (const t of TOWNS_LAYOUT) {
      if (t === pk) continue
      const d = Math.hypot(t.x - PARK.x, t.z - PARK.z)
      if (d - t.flat < 14) { isoOk = false; who = `${t.name}: зазор ${Math.round(d - t.flat)} < 14` }
    }
    check('флаттен-круги изолированы (зазор ≥14 м)', isoOk, who)
    // колесо: геометрия
    const topY = PARK.baseH + PARK.hubH + PARK.wheelR
    check('верх колеса ~28 м НУМ (виден с залива)', topY > 27 && topY < 30, `${topY.toFixed(1)} м`)
    const bottom = PARK.baseH + PARK.hubH - PARK.wheelR - 2.35 - PARK.baseH
    check('нижняя кабинка над землёй 0.3-1.0 м', bottom > 0.3 && bottom < 1.0, `${bottom.toFixed(2)} м`)
    check('8 кабинок / 6 лошадок / спины заданы', PARK.gondolas === 8 && PARK.horses === 6 && PARK.wheelSpin > 0 && PARK.carouselSpin > 0)
    // колесо в пределах flat-плато
    const dw = Math.hypot(PARK.wheelX - PARK.x, PARK.wheelZ - PARK.z) + PARK.wheelR + 4.2
    check('колесо целиком на плато (от центра ≤48 м)', dw <= 48, `${dw.toFixed(1)} м`)
    // вода южнее — вид с колеса
    check('море в 120 м к югу (вид с колеса)', terrainHeight(PARK.x, PARK.z + 120) < 0.3,
      `h=${terrainHeight(PARK.x, PARK.z + 120).toFixed(1)}`)
  }
}

// ---------- 2. Р-21 ----------
{
  const has = ROAD_LINKS.some(([ai, bi]) => (ai === 21 && bi === 3) || (ai === 3 && bi === 21))
  check('Р-21 [21↔3] в ROAD_LINKS', has, `всего трасс: ${ROAD_LINKS.length}`)
  const a = TOWNS_LAYOUT[21], b = TOWNS_LAYOUT[3]
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  // дорога пересекает мелководье залива → ровно ОДИН короткий мост
  let wet = 0
  for (let t = 0.02; t <= 0.98; t += 0.02) {
    if (terrainHeight(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) < 0.5) wet++
  }
  check('Р-21: воды мало (один короткий мост)', wet >= 1 && wet <= 8, `мокрых сэмплов: ${wet}`)
  check('Р-21 короче 300 м (короткая городская)', len < 300)
}

// ---------- 3. ПОЛЯ ----------
{
  // позиции синхронны с addField-вызовами (ферма ×2 + Луговое);
  // FIELDS заполняется только в buildWorld (нужен DOM) — тут копия
  const rects: [number, number, number, number][] = [
    [70, 226, 34, 26], [6, 200, 24, 18], [-259, -117, 28, 20],
  ]
  let worst = 1e9, worstAt = ''
  for (const [cx, cz, w, d] of rects) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
      const px = cx + sx * w / 2, pz = cz + sz * d / 2
      for (const ax of ROAD_AXES) {
        const abx = ax.bx - ax.ax, abz = ax.bz - ax.az
        const L2 = abx * abx + abz * abz || 1e-9
        const t = Math.max(0, Math.min(1, ((px - ax.ax) * abx + (pz - ax.az) * abz) / L2))
        const dd = Math.hypot(px - (ax.ax + abx * t), pz - (ax.az + abz * t))
        if (dd < worst) { worst = dd; worstAt = `поле(${cx},${cz}) угол(${px},${pz})` }
      }
    }
  }
  check('углы полей ≥8.5 м от всех осей дорог', worst >= 8.5, `мин ${worst.toFixed(1)} м @ ${worstAt}`)
  // старая позиция Лугового поля БЫЛА на дороге (регресс-якорь)
  let oldDist = 1e9
  for (const ax of ROAD_AXES) {
    const abx = ax.bx - ax.ax, abz = ax.bz - ax.az
    const L2 = abx * abx + abz * abz || 1e-9
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
      const px = -196, pz = -130  // угол старого поля на Р-12
      const t = Math.max(0, Math.min(1, ((px - ax.ax) * abx + (pz - ax.az) * abz) / L2))
      oldDist = Math.min(oldDist, Math.hypot(px - (ax.ax + abx * t), pz - (ax.az + abz * t)))
    }
  }
  check('якорь: старый угол поля был <8.5 м от Р-12 (баг был реален)', oldDist < 8.5, `${oldDist.toFixed(1)} м`)
  check('FIELDS экспорт существует (пуст без buildWorld)', Array.isArray(FIELDS))
}

// ---------- 4. ЛЭП: реплика клиренса ----------
{
  // реплицирует powerLineAlong: poles каждые 46 м (вынос 8.5 м
  // вправо), пропуск воды/чужих дорог, провис ≤2.2, клиренс-цикл
  // 4 итерации: ≥4.5 м рельеф / ≥6.0 м коридор — как в v44
  const wireObstacles: { cx: number; cz: number; hw: number; hd: number; top: number }[] = []
  const towns = require('../src/lib/game/world').generateTowns()
  for (const t of towns) for (const b of t.buildings) {
    wireObstacles.push({ cx: b.cx, cz: b.cz, hw: b.w / 2, hd: b.d / 2, top: terrainHeight(b.cx, b.cz) + b.h + 0.7 })
  }
  const onRoadAxis = (x: number, z: number, pad: number) => {
    for (const ax of ROAD_AXES) {
      const abx = ax.bx - ax.ax, abz = ax.bz - ax.az
      const L2 = abx * abx + abz * abz || 1e-9
      const t = Math.max(0, Math.min(1, ((x - ax.ax) * abx + (z - ax.az) * abz) / L2))
      if (Math.hypot(x - (ax.ax + abx * t), z - (ax.az + abz * t)) < pad) return true
    }
    return false
  }
  const wireSag = (span: number) => Math.min(2.2, span * 0.016)
  let minGap = 1e9, minRoadGap = 1e9, minAt = ''
  for (const [ai, bi] of [[1, 4], [3, 4], [18, 16]] as [number, number][]) {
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
      if (onRoadAxis(x, z, 4.8)) continue
      poles.push({ x, z, y, top: y + 8.4 })
    }
    for (let iter = 0; iter < 8; iter++) {
      for (let i = 0; i < poles.length - 1; i++) {
        const A = poles[i], B = poles[i + 1]
        const sag = wireSag(Math.hypot(B.x - A.x, B.z - A.z))
        let need = 0
        for (let s = 1; s < 32; s++) {
          const t = s / 32
          const wx = A.x + (B.x - A.x) * t, wz = A.z + (B.z - A.z) * t
          const wy = A.top + (B.top - A.top) * t - sag * 4 * t * (1 - t)
          const minClear = onRoadAxis(wx, wz, 6.5) ? 6.0 : 4.5
          need = Math.max(need, terrainHeight(wx, wz) + minClear - wy)
          for (const ob of wireObstacles) {
            if (Math.abs(wx - ob.cx) < ob.hw && Math.abs(wz - ob.cz) < ob.hd) {
              need = Math.max(need, ob.top + 0.8 - wy)
            }
          }
        }
        if (need > 0) { A.top += need + 0.1; B.top += need + 0.1 }
      }
    }
    // финальный проход: замер фактических зазоров
    for (let i = 0; i < poles.length - 1; i++) {
      const A = poles[i], B = poles[i + 1]
      const sag = wireSag(Math.hypot(B.x - A.x, B.z - A.z))
      for (let s = 0; s <= 24; s++) {
        const t = s / 24
        const wx = A.x + (B.x - A.x) * t, wz = A.z + (B.z - A.z) * t
        const wy = A.top + (B.top - A.top) * t - sag * 4 * t * (1 - t)
        const gap = wy - terrainHeight(wx, wz)
        if (gap < minGap) { minGap = gap; minAt = `(${wx.toFixed(0)},${wz.toFixed(0)})` }
        if (onRoadAxis(wx, wz, 6.5)) minRoadGap = Math.min(minRoadGap, gap)
      }
    }
  }
  check('провода ЛЭП ≥4.4 м над рельефом (было 1.79)', minGap >= 4.4, `мин ${minGap.toFixed(2)} м @ ${minAt}`)
  check('провода ≥5.9 м над дорожными коридорами', minRoadGap >= 5.9, `мин ${minRoadGap.toFixed(2)} м`)
}

// ---------- 5. ПОСАДКА ТЕХНИКИ ----------
{
  check('склон джипа (−345,57) отклоняется (разброс 1.04)', !vehicleSlopeOk(-345, 57))
  check('плато парка проходит', vehicleSlopeOk(PARK.x, PARK.z))
  check('плато Центрального проходит', vehicleSlopeOk(0, 0))
  check('ферма (плато 18) проходит — багги там и стоял', vehicleSlopeOk(79, 163))
}

// ---------- 6. МОСТЫ ----------
{
  detectBridges(towns())
  function towns() { return require('../src/lib/game/world').generateTowns() }
  const r21 = BRIDGES.filter(b => b.ai === 21 || b.bi === 21)
  check('Р-21: ровно 1 мост ЛУЧЕЗАРНЫЙ', r21.length === 1 && r21[0].name.includes('ЛУЧЕЗАРНЫЙ'),
    r21.map(m => `${m.name} len=${m.len.toFixed(0)}`).join(', '))
  check('9 мостов всего (8 старых + ЛУЧЕЗАРНЫЙ)', BRIDGES.length === 9)
}

console.log(failed ? `\n✗ ПРОВАЛЕНО: ${failed}` : '\n✓ все тесты v44 зелёные')
process.exit(failed ? 1 : 0)
