// ============================================================
// v10 «МОСТЫ»: мосты через воду на трассах острова.
// Детекция «сухих» интервалов дорог, палуба с пандусами,
// опоры-быки, перила, фонари, коллайдеры (пули/ходьба/езда),
// мосто-совместимая высота земли groundHeight() для физики.
// Профиль палубы — поузловой (шаг 7 м, как дорожные плиты):
// визуал палубы и аналитика для физики совпадают точно.
// ============================================================

import * as THREE from 'three'
import { terrainHeight, ROAD_LINKS, TOWNS_LAYOUT, tunnelAt } from './world'
import { undercityHoleAt, ventShaftOpenAt, undercityFloorAt } from './undercity'
import type { Collider } from './physics'
import type { Town } from './world'
import { makeConcreteTexture, applyWorldTexture, loadPhotoTexture } from './textures'

export interface BridgeInfo {
  name: string            // «КАМЕНСКИЙ МОСТ»
  route: string           // «Р-1»
  ai: number; bi: number
  // ось моста (начало/конец ПАНДУСОВ, на суше)
  x0: number; z0: number
  x1: number; z1: number
  len: number             // длина оси
  ux: number; uz: number  // единичный вектор оси
  px: number; pz: number  // перпендикуляр (правый по ходу)
  halfW: number           // полуширина палубы
  deckY: number           // уровень палубы в пролёте
  h0: number; h1: number  // высота земли у въездов
  rampLen: number
  nodes: number[]         // высоты палубы по ячейкам (шаг 7 м)
  nodeStep: number
  water0: number; water1: number // интервал воды вдоль оси
}

export const BRIDGES: BridgeInfo[] = []

const NODE_STEP = 3.5
const HALF_W = 4.2

// названия мостов по индексу трассы (порядок ROAD_LINKS)
const BRIDGE_NAMES: Record<number, string[]> = {
  0: ['КАМЕНСКИЙ'],   // Р-1 Каменка — Центральный (главный, 336 м воды)
  2: ['ДУБКОВСКИЙ'],  // Р-3 Дубки — Центральный
  3: ['ЖЕЛЕЗНЫЙ'],    // Р-4 Железногорск — Центральный
  8: ['ЗАТОНСКИЙ'],   // Р-9 Порт «Затон» — Дубки
  10: ['ФОРТОВЫЙ'],   // Р-11 Старый Форт — Приморск
  11: ['ЛУГОВО-ЛЕСНОЙ'], // Р-12 Луговое — Пилорама (пролив с отмелью)
  14: ['РУМБОВСКИЙ'],  // v21: Р-15 Луговое — Маяк «Румб»
  15: ['ПОЛДЕНСКИЙ'],  // v22: Р-16 Разъезд «Полдень» — Центральный (северная бухта)
  20: ['ЛУЧЕЗАРНЫЙ'],  // v44: Р-21 Парк «ЛУЧ» — Железногорск (впадина залива у южного берега)
}

const smooth = (t: number) => t * t * (3 - 2 * t)

let bridgesDetected = false

// ------------------------------------------------------------
// v21 «ВИАДУК»: насколько отодвинуть въезд моста от воды.
// Раньше въезд был в 20 м от воды — там, где берег круто
// поднимается к городской площадке (уступ бленда города),
// дорога у въезда ныряла на 1-2 м вниз крутой плитой, а рельеф
// рядом нависал над полотном «ступенями» (главная причина
// «мост лесенкой»). Теперь идём от воды по склону НАЗАД, пока
// подъём круче 11% (уступ), максимум +45 м: рампа выходит с
// уровня плато, уступ проходит ПОД виадуком на колоннах.
// buildings: не накрывать мостом дома (раскладка городов
// детерминирована и известна до детекции мостов).
// ------------------------------------------------------------
function shoreExtension(
  a: { x: number; z: number }, ux: number, uz: number,
  waterEdgeD: number, dir: 1 | -1,
  buildings: { cx: number; cz: number; w: number; d: number }[],
  roadLen: number,
): number {
  let d = waterEdgeD
  let walked = 0
  for (let i = 0; i < 22; i++) {
    const nd = d + dir * 2
    if (nd < 8 || nd > roadLen - 8) break
    const dh = terrainHeight(a.x + ux * nd, a.z + uz * nd)
      - terrainHeight(a.x + ux * d, a.z + uz * d)
    if (dh < 0.22) break // склон выположился — плато
    // дом в полосе будущего виадука? — не заходим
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

// ------------------------------------------------------------
// Детекция: где дороги переходят воду → списки мостов
// ------------------------------------------------------------
export function detectBridges(towns?: Town[]): void {
  BRIDGES.length = 0
  const seen: Record<number, number> = {}
  // v21: раскладка зданий для защиты виадучных въездов
  const buildings: { cx: number; cz: number; w: number; d: number }[] = []
  if (towns) {
    for (const t of towns) for (const b of t.buildings) buildings.push(b)
  }
  ROAD_LINKS.forEach(([ai, bi], k) => {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
    // интервалы воды вдоль трассы (шаг 2 м, существенные > 8 м)
    // + СКЛЕЙКА: вода двумя пятнами через узкую перемычку (< 30 м) —
    //   это один пролив с отмелью, строим ОДИН мост (иначе два моста
    //   накладываются и палубы дублируются на разных высотах)
    const STEP = 2
    const raw: { d0: number; d1: number }[] = []
    let cur: { d0: number; d1?: number } | null = null
    for (let d = 0; d <= len; d += STEP) {
      const wet = terrainHeight(a.x + ux * d, a.z + uz * d) < 0.5
      if (wet && !cur) cur = { d0: d }
      if (!wet && cur) { cur.d1 = d; raw.push(cur as { d0: number; d1: number }); cur = null }
    }
    if (cur) { cur.d1 = len; raw.push(cur as { d0: number; d1: number }) }
    const intervals: { d0: number; d1: number }[] = []
    for (const iv of raw) {
      if (iv.d1 - iv.d0 < 8) continue // лужи мостом не bridg'уем
      const last = intervals[intervals.length - 1]
      if (last && iv.d0 - last.d1 < 30) last.d1 = iv.d1
      else intervals.push({ ...iv })
    }

    for (const iv of intervals) {
      // пандусы заходят на сушу с двух сторон;
      // v21 «ВИАДУК»: въезд отодвигается до ПЛАТО над водой —
      // крутой береговой уступ проходит под мостом, а не «лесенкой»
      // сбоку от дороги у въезда
      const ext0 = shoreExtension(a, ux, uz, iv.d0, -1, buildings, len)
      const ext1 = shoreExtension(a, ux, uz, iv.d1, 1, buildings, len)
      const d0 = Math.max(8, iv.d0 - ext0)
      const d1 = Math.min(len - 8, iv.d1 + ext1)
      const span = d1 - d0
      if (span < 18) continue
      const x0 = a.x + ux * d0, z0 = a.z + uz * d0
      const h0 = terrainHeight(x0, z0)
      const h1 = terrainHeight(a.x + ux * d1, a.z + uz * d1)
      // палуба над волной (гребень ~1.4 м) и над берегами
      const deckY = Math.max(3.1, h0 + 0.25, h1 + 0.25)
      // v22 БАГФИКС «крутой обрезанный пандус». Было: ОДНА симметричная
      // рампа = max(26,(deckY−min(h))·12) для ОБЕИХ концов, с капом
      // span×0.45. На мостах, где один берег высокий, другой низкий
      // (Р-15: маяк 7.7 → луг 2.1), длина выбиралась по ХУДШЕМУ концу
      // (70 м), но кап обрезал её до 37.8 — фактический уклон взлетал
      // до 22.9% (палуба «лесенкой», тест ≤20% провален).
      // Теперь три стратегии по возрастанию:
      //  1) АСИММЕТРИЧНЫЕ рампы — каждому въезду своя длина
      //     (deckY−h_i)·12, минимум 26; если пара помещается —
      //     классический профиль «рампа-палуба-рампа»;
      //  2) не помещаются — весь пролёт ОДИН S-профиль h0→h1
      //     (пик уклона 1.5·Δh/span), с ГВАРДОМ клиренса ≥2.8 м
      //     над водным интервалом;
      //  3) S-кривая тонет — асимметричные рампы «сколько влезет»
      //     (лучшая попытка, как в старом коде).
      const rampWant0 = Math.max(26, (deckY - h0) * 12)
      const rampWant1 = Math.max(26, (deckY - h1) * 12)
      const room = span - 8 // суммарный запас под пару рамп (полоска палубы ≥8 м)
      let rampLen0 = Math.min(rampWant0, room * 0.62)
      let rampLen1 = Math.min(rampWant1, room * 0.62)
      let fullSpanProfile = false
      if (rampWant0 + rampWant1 > room) {
        // S-профиль — если держит клиренс над водой
        const wA = Math.max(0, iv.d0 - d0)
        const wB = Math.min(span, iv.d1 - d0)
        let ok = true
        for (let s = wA; s <= wB + 0.001; s += Math.max(1, (wB - wA) / 10)) {
          if (h0 + (h1 - h0) * smooth(s / span) < 2.8) { ok = false; break }
        }
        if (ok) {
          fullSpanProfile = true
          rampLen0 = span; rampLen1 = span
        } else {
          // лучшая попытка: длинная рампа у крутого борта
          if (rampWant0 > rampWant1) { rampLen0 = Math.max(26, room - 26); rampLen1 = 26 }
          else { rampLen1 = Math.max(26, room - 26); rampLen0 = 26 }
        }
      }
      const rampLen = Math.max(rampLen0, rampLen1)
      // профиль по ячейкам 3.5 м (по центрам ячеек) — мелкая сетка,
      // чтобы ступени палубы были пологими (≤ 0.55 м на ячейку)
      const nCells = Math.max(2, Math.round(span / NODE_STEP))
      const cellLen = span / nCells
      // v21: узлы = профиль ∪ конверт рельефа, затем РЕЛАКСАЦИЯ.
      // Жёсткий попёредечный кламп terrain+0.07 давал «зубцы»
      // (бугор +0.3, сосед −0.3 → видимая ступень палубы) там, где
      // берег пересекает профиль рампы. Теперь: кламп, потом 3
      // прохода сглаживания — узел тянется к среднему соседей,
      // не опускаясь ниже рельефа и проектного профиля.
      const profile: number[] = []
      const terrainMin: number[] = []
      for (let i = 0; i < nCells; i++) {
        const s = (i + 0.5) * cellLen
        let y: number
        if (fullSpanProfile) {
          // v22: сплошной спуск/подъём на всю длину моста
          y = h0 + (h1 - h0) * smooth(s / span)
        } else if (s < rampLen0) y = h0 + (deckY - h0) * smooth(s / rampLen0)
        else if (s > span - rampLen1) y = h1 + (deckY - h1) * smooth((span - s) / rampLen1)
        else y = deckY
        profile.push(y)
        terrainMin.push(terrainHeight(x0 + ux * s, z0 + uz * s) + 0.03)
      }
      const nodes: number[] = profile.map((y, i) => Math.max(y, terrainMin[i] + 0.04))
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i < nCells - 1; i++) {
          const avg = (nodes[i - 1] + nodes[i + 1]) / 2
          if (nodes[i] > avg + 0.02) {
            nodes[i] = Math.max(profile[i], terrainMin[i], avg + (nodes[i] - avg) * 0.3)
          }
        }
      }
      // имя: по трассе, повторные мосты получают следующее имя
      const occ = seen[k] ?? 0
      seen[k] = occ + 1
      const base = BRIDGE_NAMES[k]
      const nm = base
        ? (base[occ] ?? `${base[0]}-${occ + 1}`)
        : `МОСТ Р-${k + 1}`
      // v22: у безымянных трасс не клеим второе «МОСТ» (было «МОСТ Р-17 МОСТ»)
      const bridgeName = base ? `${nm} МОСТ` : nm
      BRIDGES.push({
        name: bridgeName,
        route: `Р-${k + 1}`,
        ai, bi,
        x0, z0,
        x1: a.x + ux * d1, z1: a.z + uz * d1,
        len: span,
        ux, uz,
        px: -uz, pz: ux,
        halfW: HALF_W,
        deckY, h0, h1, rampLen,
        nodes, nodeStep: cellLen,
        water0: iv.d0, water1: iv.d1,
      })
    }
  })
  bridgesDetected = true
}

function ensureDetected(): void {
  if (!bridgesDetected && BRIDGES.length === 0) detectBridges()
}

/** v56: детект мостов для юнит-тестов (bridgeAt без посторонних
 *  вызовов детектит лениво только через buildBridges — в тестах
 *  BRIDGES пуст и bridgeAt всегда null) */
export function ensureBridgesDetected(): void {
  ensureDetected()
}

// ------------------------------------------------------------
// Запросы: точка на мосту? высота палубы? земля с учётом мостов?
// (используются физикой игрока/транспорта/ботов и дорожными плитами)
// ------------------------------------------------------------
export function bridgeAt(x: number, z: number): BridgeInfo | null {
  if (BRIDGES.length === 0) return null
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i]
    const dx = x - b.x0, dz = z - b.z0
    const s = dx * b.ux + dz * b.uz
    if (s < 0 || s > b.len) continue
    const p = dx * b.px + dz * b.pz
    if (p <= b.halfW + 0.4 && p >= -b.halfW - 0.4) return b
  }
  return null
}

/** Высота ПАЛУБЫ в точке — v11: ПЛАВНАЯ интерполяция между узлами.
 *  Раньше возвращался «ступенчатый» узел (шаг до 0.55 м) — палуба
 *  шла лесенкой и подрагивала при ходьбе/езде. null — точка не на мосту. */
export function bridgeDeckY(b: BridgeInfo, x: number, z: number): number {
  const s = (x - b.x0) * b.ux + (z - b.z0) * b.uz
  const n = b.nodes.length
  // узлы — высоты в ЦЕНТРАХ ячеек: индекс узла для позиции s
  const u = s / b.nodeStep - 0.5
  if (u <= 0) return b.nodes[0]
  if (u >= n - 1) return b.nodes[n - 1]
  const i = Math.floor(u)
  const t = u - i
  return b.nodes[i] + (b.nodes[i + 1] - b.nodes[i]) * t
}

/** v179 «ФИКС ПРОВАЛИВАНИЯ»: сэмплер ВИДИМОГО рельефа (билиней
 *  по сетке террейн-меша). Физика (groundHeight) раньше стояла на
 *  аналитической terrainHeight — меш на склонах выше функции до
 *  2 м, игрок/объекты «утопали» на 0.5-2 м каждые ~100 м. Теперь
 *  если сэмплер зарегистрирован — земля = ВИДИМАЯ поверхность
 *  (то, что под ногами на экране). Регистрирует buildWorld. */
let terrainMeshSample: ((x: number, z: number) => number) | null = null
export function setTerrainMeshSampler(fn: (x: number, z: number) => number): void {
  terrainMeshSample = fn
}

/** Земля с учётом мостов: на палубе — палуба, иначе рельеф.
 *  v12 БАГФИКС «телепорт под мостом»: bridgeAt — чисто 2D-проверка,
 *  и раньше пловец/катер ПОД пролётом получал высоту ПАЛУБЫ —
 *  игрока моментально «выбрасывало» с воды на дорогу моста.
 *  Теперь палуба считается полом только если ноги не ниже неё
 *  на 0.9 м (плывём/едем под мостом — обычный рельеф/дно).
 *  v34 «ПОДКОП»: подземный ход ИТК-9 — пол хода НИЖЕ рельефа;
 *  сущности НАД ходом (ноги выше потолка) не задеваются
 *  (двор/поле остаются рельефом 9.0), запросы без feetY
 *  (посадка лута, зона) — обычный рельеф. */
export function groundHeight(x: number, z: number, feetY?: number): number {
  const t = tunnelAt(x, z)
  if (t && feetY !== undefined && feetY < t.ceilY) return t.floorY
  // v113 «ПОДЗЕМНЫЙ ГОРОД» (проводка восстановлена в v158): стволы
  // входов/вентшахт — ФИЗИЧЕСКИЕ дыры: внутри радиуса земли нет
  // (undercityHoleAt), ноги ниже кромки проваливаются к полу −9
  // (его поднимут коллайдеры станций через floorHeight). Без этого
  // осиротевшая проверка не вызывалась нигде: телепорт на этаж
  // подземки выдавливал игрока/ботов на рельеф наверху
  if (feetY !== undefined && undercityHoleAt(x, z, feetY)) return -Infinity
  if (feetY === undefined && ventShaftOpenAt(x, z)) return -Infinity
  // v158 «СТОРОЖА»: пол подземки — ноги в диапазоне этажа (−9…−5):
  // отдаём пол, а не рельеф сверху (станции/коридоры — прямоугольники
  // UNDERCITY_FLOORS, как TUNNEL у v34-«ПОДКОПА»)
  if (feetY !== undefined) {
    const uc = undercityFloorAt(x, z, feetY)
    if (uc !== null) return uc
  }
  const b = bridgeAt(x, z)
  let th = terrainHeight(x, z)
  // v179: земля = видимый рельеф (меш). Дыры (-Infinity) не трогаем.
  if (terrainMeshSample) {
    const mh = terrainMeshSample(x, z)
    if (isFinite(mh)) th = Math.max(th, mh)
  }
  if (!b) return th
  const deck = bridgeDeckY(b, x, z)
  if (feetY !== undefined && feetY < deck - 0.9) return th
  return Math.max(deck, th)
}

/** Высота дорожного полотна (асфальт палубы +5 см). null — не на мосту. */
export function roadSurfaceY(x: number, z: number): number | null {
  const b = bridgeAt(x, z)
  if (!b) return null
  return Math.max(bridgeDeckY(b, x, z), terrainHeight(x, z)) + 0.05
}

// ------------------------------------------------------------
// Геометрия мостов: палуба, опоры, перила, фонари, коллайдеры
// ------------------------------------------------------------
export function buildBridges(
  staticRoot: THREE.Group,
  colliders: Collider[],
  hi: boolean,
): void {
  ensureDetected()

  // материалы (в кэше статики склеятся в несколько мешей)
  // v188: фото-бетон PolyHaven (пиксельный canvas — в fallback)
  const concreteMat = new THREE.MeshLambertMaterial({ color: 0x8f8d86 })
  applyWorldTexture(concreteMat, loadPhotoTexture('concrete_diff.webp', makeConcreteTexture), 0.24, 0.34, 'xz')
  const deckMat = new THREE.MeshLambertMaterial({ color: 0x9a978f })
  applyWorldTexture(deckMat, loadPhotoTexture('concrete_diff.webp', makeConcreteTexture), 0.3, 0.4, 'xz')
  const steelMat = new THREE.MeshLambertMaterial({ color: 0x46525c })
  const railMat = new THREE.MeshLambertMaterial({ color: 0xb4b9be })
  const lampPoleMat = new THREE.MeshLambertMaterial({ color: 0x4a4f54 })
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe9b0 })

  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
  const postGeo = box(0.09, 1.02, 0.09)
  const lampPoleGeo = new THREE.CylinderGeometry(0.09, 0.11, 4.4, 6)
  const lampHeadGeo = box(0.36, 0.13, 0.52)
  const lampArmGeo = box(0.07, 0.07, 1.15)
  const capGeo = box(8.0, 0.45, 1.5)
  const girderGeo = box(0.45, 0.62, 1)   // длина масштабируется по ячейке
  const curbGeo = box(0.34, 0.26, 1)
  const railGeo = box(0.08, 0.08, 1)
  const railMidGeo = box(0.06, 0.06, 1)
  const slabGeo = box(HALF_W * 2, 0.55, 1) // длина масштабируется
  const pierGeo = box(1.15, 1, 1.6)        // высота масштабируется

  for (const b of BRIDGES) {
    const yaw = Math.atan2(b.ux, b.uz)
    const nCells = b.nodes.length
    const cellLen = b.nodeStep

    // --- палуба: плита + бордюр + перила по ячейкам ---
    // v11 «РОВНЫЕ ПАНДУСЫ»: каждая плита НАКЛОНЯЕТСЯ по уклону
    // профиля (центральная разность узлов) — палуба выглядит и
    // ощущается ровным съездом, без «ступеней» каждые 3.5 м.
    // Физика (bridgeDeckY) интерполирует между узлами — совпадает.
    for (let i = 0; i < nCells; i++) {
      const s = (i + 0.5) * cellLen
      const y = b.nodes[i]
      const i0 = Math.max(0, i - 1), i1 = Math.min(nCells - 1, i + 1)
      const slope = (b.nodes[i1] - b.nodes[i0]) / ((i1 - i0) * cellLen)
      const tilt = -Math.atan2(slope, 1)   // локальный +Z = вперёд по мосту
      const cx = b.x0 + b.ux * s
      const cz = b.z0 + b.uz * s
      const L = cellLen + 0.06

      // плита палубы (асфальт сверху кладёт дорожный цикл world.ts)
      const slab = new THREE.Mesh(slabGeo, deckMat)
      slab.scale.set(1, 1, L)
      slab.position.set(cx, y - 0.275, cz)
      slab.rotation.order = 'YXZ'
      slab.rotation.y = yaw
      slab.rotation.x = tilt
      slab.castShadow = hi
      slab.receiveShadow = hi
      staticRoot.add(slab)

      // продольные балки под палубой (видны с воды)
      for (const off of [-2.5, 2.5]) {
        const g = new THREE.Mesh(girderGeo, concreteMat)
        g.scale.set(1, 1, L)
        g.position.set(cx + b.px * off, y - 0.86, cz + b.pz * off)
        g.rotation.order = 'YXZ'
        g.rotation.y = yaw
        g.rotation.x = tilt
        staticRoot.add(g)
      }

      // перила: обе стороны
      for (const side of [-1, 1]) {
        const rx = cx + b.px * side * (HALF_W - 0.32)
        const rz = cz + b.pz * side * (HALF_W - 0.32)
        // бордюр
        const curb = new THREE.Mesh(curbGeo, concreteMat)
        curb.scale.set(1, 1, L)
        curb.position.set(rx, y + 0.13, rz)
        curb.rotation.order = 'YXZ'
        curb.rotation.y = yaw
        curb.rotation.x = tilt
        curb.receiveShadow = hi
        staticRoot.add(curb)
        // верхний + средний продольные поручни
        const top = new THREE.Mesh(railGeo, railMat)
        top.scale.set(1, 1, L)
        top.position.set(rx, y + 1.12, rz)
        top.rotation.order = 'YXZ'
        top.rotation.y = yaw
        top.rotation.x = tilt
        staticRoot.add(top)
        const mid = new THREE.Mesh(railMidGeo, steelMat)
        mid.scale.set(1, 1, L)
        mid.position.set(rx, y + 0.66, rz)
        mid.rotation.order = 'YXZ'
        mid.rotation.y = yaw
        mid.rotation.x = tilt
        staticRoot.add(mid)
        // стойки: 2 на ячейку (шаг 1.75 м) + «толстые» коллайдеры-цилиндры
        // (зазор 1.75 м перекрывается радиусом 0.5: ни игрок, ни
        //  машина не прорвутся, а пули летят в щели, как в настоящие перила)
        for (let p = 0; p < 2; p++) {
          const ps = s - cellLen / 2 + (p + 0.5) * (cellLen / 2)
          const pxp = b.x0 + b.ux * ps + b.px * side * (HALF_W - 0.32)
          const pzp = b.z0 + b.uz * ps + b.pz * side * (HALF_W - 0.32)
          // v11: высота стойки — по интерполяции (не по узлу ячейки)
          const py = bridgeDeckY(b, pxp, pzp)
          const post = new THREE.Mesh(postGeo, steelMat)
          post.position.set(pxp, py + 0.64, pzp)
          post.castShadow = hi
          staticRoot.add(post)
          colliders.push({ kind: 'cylinder', cx: pxp, cz: pzp, y0: py - 0.05, y1: py + 1.14, r: 0.5 })
        }
      }

      // коллайдер палубы — вертикальная полоса ПРАКТИЧЕСКИ вровень
      // с асфальтом (верх на +6 см над узлом палубы — полотно дороги
      // лежит на +5 см): пули попадают в дорогу, игрок и гранаты
      // стоят на полотне, а не «утоплены» на 16 см в плиту.
      // Пловца под мостом не задевает: его голова (~0.55 м) всё равно
      // ниже низа полосы (палуба ≥ 3.1 м над водой)
      const hx = Math.abs(b.ux) * (cellLen / 2 + 0.1) + Math.abs(b.px) * (HALF_W - 0.1)
      const hz = Math.abs(b.uz) * (cellLen / 2 + 0.1) + Math.abs(b.pz) * (HALF_W - 0.1)
      // v59: deck:true — плита палубы проходима СВЕРХУ для машин
      // (см. physics.ts: до v54 «small»-гейт закрыл технике шаг-ап,
      // и палуба стала стеной — джипы телепортировало за перила)
      colliders.push({ kind: 'box', cx, cz, y0: y - 0.62, y1: y + 0.06, hx, hz, deck: true })
    }

    // --- опоры-быки в воде (через 4 ячейки = ~14 м) + ригель ---
    for (let i = 4; i < nCells; i += 4) {
      const s = i * cellLen // граница ячеек
      const cx = b.x0 + b.ux * s
      const cz = b.z0 + b.uz * s
      const ground = terrainHeight(cx, cz)
      if (ground > 0.9) continue // на суше опора не нужна
      // v11: палуба наклонная — опора ниже НИЖЕГО из соседних узлов
      const topY = Math.min(b.nodes[i - 1], b.nodes[i]) - 0.58
      const botY = ground - 0.6
      if (topY - botY < 1.6) continue
      const pier = new THREE.Mesh(pierGeo, concreteMat)
      pier.scale.set(1, topY - botY, 1)
      pier.position.set(cx, (topY + botY) / 2, cz)
      pier.rotation.y = yaw
      pier.castShadow = hi
      pier.receiveShadow = hi
      staticRoot.add(pier)
      // ригель под палубой
      const cap = new THREE.Mesh(capGeo, concreteMat)
      cap.position.set(cx, topY + 0.2, cz)
      cap.rotation.y = yaw
      cap.castShadow = hi
      staticRoot.add(cap)
      // коллайдер опоры (AABB-приближение повёрнутого бокса)
      const hx = 0.8 * Math.abs(b.ux) + 0.62 * Math.abs(b.px)
      const hz = 0.8 * Math.abs(b.uz) + 0.62 * Math.abs(b.pz)
      colliders.push({ kind: 'box', cx, cz, y0: botY, y1: topY, hx, hz })
    }

    // --- устои (торцевые опоры) у въездов ---
    for (const end of [0, 1]) {
      const s = end === 0 ? 1.6 : b.len - 1.6
      const cx = b.x0 + b.ux * s
      const cz = b.z0 + b.uz * s
      const yTop = (end === 0 ? b.nodes[0] : b.nodes[nCells - 1]) - 0.58
      const ground = terrainHeight(cx, cz)
      if (yTop - ground < 0.9) continue
      const abut = new THREE.Mesh(pierGeo, concreteMat)
      abut.scale.set(1.25, yTop - ground + 0.4, 1)
      abut.position.set(cx, (yTop + ground) / 2 + 0.2, cz)
      abut.rotation.y = yaw
      abut.receiveShadow = hi
      staticRoot.add(abut)
    }

    // --- стойки-колонны под пандусами (виадучный въезд) ---
    for (let i = 0; i < nCells; i += 4) {
      const s = (i + 0.5) * cellLen
      const cx = b.x0 + b.ux * s
      const cz = b.z0 + b.uz * s
      const ground = terrainHeight(cx, cz)
      if (ground < 0.9) continue // в воде — там быки
      const yBot = b.nodes[i] - 0.55
      if (yBot - ground < 1.3) continue // палуба лежит на земле
      const col = new THREE.Mesh(pierGeo, concreteMat)
      col.scale.set(0.62, yBot - ground + 0.3, 0.9)
      col.position.set(cx, (yBot + ground) / 2 + 0.15, cz)
      col.rotation.y = yaw
      col.castShadow = hi
      staticRoot.add(col)
      const hx = 0.45 * Math.abs(b.ux) + 0.4 * Math.abs(b.px)
      const hz = 0.45 * Math.abs(b.uz) + 0.4 * Math.abs(b.pz)
      colliders.push({ kind: 'box', cx, cz, y0: ground, y1: yBot, hx, hz })
    }

    // --- фонари у въездов (обе стороны, тёплый свет) ---
    for (const endS of [9, b.len - 9]) {
      const lx0 = b.x0 + b.ux * endS + b.px * (HALF_W - 0.55)
      const lz0 = b.z0 + b.uz * endS + b.pz * (HALF_W - 0.55)
      // v11: высота — по интерполяции палубы
      const y = bridgeDeckY(b, lx0, lz0)
      for (const side of [-1, 1]) {
        const lx = b.x0 + b.ux * endS + b.px * side * (HALF_W - 0.55)
        const lz = b.z0 + b.uz * endS + b.pz * side * (HALF_W - 0.55)
        const pole = new THREE.Mesh(lampPoleGeo, lampPoleMat)
        pole.position.set(lx, y + 2.2, lz)
        pole.castShadow = hi
        staticRoot.add(pole)
        // кронштейн к проезжей части
        const arm = new THREE.Mesh(lampArmGeo, lampPoleMat)
        arm.position.set(lx - b.px * side * 0.55, y + 4.32, lz - b.pz * side * 0.55)
        arm.rotation.y = yaw
        staticRoot.add(arm)
        const head = new THREE.Mesh(lampHeadGeo, lampGlowMat)
        head.position.set(lx - b.px * side * 1.05, y + 4.26, lz - b.pz * side * 1.05)
        staticRoot.add(head)
        colliders.push({ kind: 'cylinder', cx: lx, cz: lz, y0: y, y1: y + 4.4, r: 0.16 })
      }
    }
  }
}

// точки спавна катеров: у дока порта и под большими мостами
// (глубина проверена: везде от −8 до −18 м; курс — вдоль моста/в бухту)
export const BOAT_SPOTS: { x: number; z: number; yaw: number }[] = [
  { x: 724, z: 90, yaw: Math.PI / 2 },      // у дока порта «Затон» — носом в бухту
  { x: -292, z: 317, yaw: 2.32 },           // Каменский мост (Р-1), вдоль оси
  { x: 257, z: -307, yaw: -0.79 },          // Дубковский мост (Р-3), вдоль оси
  { x: 436, z: -230, yaw: 0.2 },            // Затонский мост (Р-9), вдоль оси
]
