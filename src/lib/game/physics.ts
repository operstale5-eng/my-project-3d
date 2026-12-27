// ============================================================
// v11 «ВЫСОТА»: физика коллизий — чистый модуль без DOM.
// Вынесен из world.ts, чтобы юнит-тесты (bun) могли гонять
// лестницы/пандусы headless, без сборки всей сцены.
//
// ФИКС v11: порог «стоять на крышке» поднят 0.45 → 0.8.
// Раньше ступенька впереди на 0.32 м при отставании ног
// превращалась в СТЕНУ — подъём дёргался, а у кромки
// перекрытия 2 этажа игрока «выбрасывало» назад. Теперь любой
// бокс, чья крышка не выше ног + 0.8, не выталкивает игрока —
// подъём обрабатывает floorHeight (порог 0.55) + мгновенный
// шаг-ап в player.ts.
// ============================================================

import * as THREE from 'three'
import { groundHeight } from './bridges'

export interface Collider {
  kind: 'box' | 'cylinder'
  // box: центр + полуразмеры; cylinder: центр + радиус
  cx: number; cz: number; y0: number; y1: number
  hx?: number; hz?: number
  r?: number
  vehicle?: boolean   // коллайдер транспорта (не блокирует лучи — машины через OBB)
  // v16 «ЗАПРАВКА»: ссылка на взрывную бочку (пуля в такой коллайдер
  // детонирует бочку, а не рисует просто след на «стене»)
  barrel?: unknown
  /** v141 «СБИВАЕМЫЕ КОНУСЫ»: ссылка на конус (пуля/машина/взрыв
   *  сбивает конус, а не рисует след на «стене») */
  cone?: unknown
  /** v243 «СНЕГОВИКИ»: ссылка на снеговика (пуля выбивает ком,
   *  машина/взрыв разметает в комья; иначе — просто след) */
  snowman?: unknown
  /** v162 «ПОЛИЦЕЙСКИЙ»: лежачий полицейский — переезжаемая
   *  неровность: НЕ стена ни для пешехода, ни для техники (низкий
   *  гребень 0.26 м, подвеска/шаг его глотают) */
  bump?: boolean
  /** v53 «ПОДЪЁМ»: коллайдер СТУПЕНИ лестницы (прямой марш или винт).
  *  На винте R=1.25 (СТРЕЛА) игрок радиусом 0.4 одновременно
  *  касается ступеней i..i+3 вперёд по спирали; при rise 0.3 их
  *  верхушки на +0.9 м выше ног — стандартного порога шаг-апа
  *  0.8 не хватало: верхняя из задетых ступеней становилась
  *  СТЕНОЙ и игрок навсегда застревал на 3-й ступени. Для stair
  *  порог расширен до 1.25 (перекрывает задевание на 3 ступени
  *  вперёд на винтах Т3/СТРЕЛА; стены/заборы флага не имеют —
  *  их «шаг-ап» остаётся 0.8) */
  stair?: boolean
  /** v59 БАГФИКС «машины не едут по мостам» (регрессия v54): плита
  *  ПАЛУБЫ моста — тонкий настил, по которому транспорт едет ПОВЕРХУ.
  *  До v54 шаг-ап-исключение работало для всех радиусов; гейт
  *  small (радиус ≤0.5) закрыл его технике — верх плиты (+6 см над
  *  узлом палубы) оказался ВЫШЕ колёс на 1–6 см, и палуба стала
  *  СТЕНОЙ: джип на мосту «выбрасывало» к грани ячейки + радиус
  *  (телепорт 5–11 м), урон от «лобового» и утопление за бортом
  *  (живая проба: КАМЕНСКИЙ, джип улетел на 11 м и сел на дно
  *  y −16.8). Флаг ставится на коллайдеры палуб в bridges.ts */
  deck?: boolean
}

// Динамические коллайдеры: закрытые двери + транспорт.
// Проверяются в дополнение к статичной сетке.
export const dynamicColliders: Collider[] = []

// ------------------------------------------------------------
// Пространственная сетка коллайдеров (для быстрых запросов)
// ------------------------------------------------------------
const CELL = 40
let colliderGrid: Map<number, Collider[]> = new Map()

export function buildColliderGrid(colliders: Collider[]) {
  colliderGrid = new Map()
  for (const c of colliders) {
    // v249.3: вытянутые боксы (гаражи-ряд 10×24 м, ангар): раньше
    // экстент брался только по hx — дальние клетки по Z не получали
    // коллайдер, и сквозь торец ряда можно было пройти
    const ext = Math.max(c.hx ?? 0, c.hz ?? 0, c.r ?? 0.5) + 2
    const gx0 = Math.floor((c.cx - ext) / CELL), gx1 = Math.floor((c.cx + ext) / CELL)
    const gz0 = Math.floor((c.cz - ext) / CELL), gz1 = Math.floor((c.cz + ext) / CELL)
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = (gx + 50) * 1000 + (gz + 50)
        let arr = colliderGrid.get(key)
        if (!arr) { arr = []; colliderGrid.set(key, arr) }
        arr.push(c)
      }
    }
  }
}

export function collidersNear(x: number, z: number): Collider[] {
  const key = (Math.floor(x / CELL) + 50) * 1000 + (Math.floor(z / CELL) + 50)
  return colliderGrid.get(key) ?? []
}

/** v190 «НЕВИДИМЫЕ СТЕНЫ»: добавить коллайдер(ы) в УЖЕ ПОСТРОЕННУЮ
 *  сетку (та же раскладка по ячейкам, что у buildColliderGrid).
 *  Для деревьев, которые отрисовались ПОСЛЕ старта (кит природы
 *  грузится асинхронно): коллайдер ставится только у РЕАЛЬНО
 *  отрисованного дерева — слепых «капсул Unity» больше нет */
export function addCollidersToGrid(cols: Collider[]): void {
  for (const c of cols) {
    const ext = Math.max(c.hx ?? 0, c.hz ?? 0, c.r ?? 0.5) + 2
    const gx0 = Math.floor((c.cx - ext) / CELL), gx1 = Math.floor((c.cx + ext) / CELL)
    const gz0 = Math.floor((c.cz - ext) / CELL), gz1 = Math.floor((c.cz + ext) / CELL)
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = (gx + 50) * 1000 + (gz + 50)
        let arr = colliderGrid.get(key)
        if (!arr) { arr = []; colliderGrid.set(key, arr) }
        arr.push(c)
      }
    }
  }
}

/** Тестам/отладке: очистить сетку (новый матч) */
export function clearColliderGrid() {
  colliderGrid = new Map()
}

// ------------------------------------------------------------
// Выталкивание из AABB / цилиндра (через сетку)
// ------------------------------------------------------------
function applyCollider(c: Collider, pos: THREE.Vector3, radius: number, height: number, feetY: number, groundY: number): boolean {
  if (c.kind === 'box') {
    const hx = c.hx!, hz = c.hz!
    const px = pos.x - c.cx, pz = pos.z - c.cz
    // пересечение по вертикали с телом (ноги..голова)
    if (feetY + height < c.y0 || feetY > c.y1 - 0.05) {
      // можем стоять на крыше
      return false
    }
    const dx = px - Math.max(-hx, Math.min(hx, px))
    const dz = pz - Math.max(-hz, Math.min(hz, pz))
    const distSq = dx * dx + dz * dz
    if (distSq < radius * radius) {
      // v53 «ПОДЪЁМ»: «ТОНКИЙ ПОТОЛОК»: плита палубы/перекрытия над
      // головой (низ выше ног + 1.05, толщина ≤ 0.25) не выталкивает
      // по XZ. ДО фикса на верхних виттах винтовых лестниц (СТРЕЛА,
      // Т3) голова игрока врезалась в сплошную палубу-кольцо над
      // винтом, и «inside»-выброс телепортировал его наружу на
      // 1–3 м КАЖДЫЙ КАДР — подъём запирался у самой палубы
      // (СТРЕЛА: +0.6 м из 6; Т3: 37.6 из 39.4). Толстые боксы
      // (ящики на столах, стены) — как раньше
      if (c.y1 - c.y0 <= 0.25 && c.y0 > feetY + 1.05) return false
      // v11: крышка бокса в пределах «шага-апа» (0.8) — НЕ стена:
      // по ней поднимаемся (floorHeight + мгновенный шаг-ап),
      // а не отталкиваемся. Ступеньки/пандусы/перекрытия больше
      // не «выбивают» игрока при подъёме.
      // v53: ступени ЛЕСТНИЦ (stair) — расширенный порог 1.25:
      // на винте игрок задевает 2–3 ступени вперёд, их верхушки
      // выше ног на 0.6–1.2 м — при 0.8 верхняя задетая ступень
      // «прорастала» стеной (лестницы Т3/СТРЕЛА были непроходимы)
      // v54 БАГФИКС «машина едет сквозь лестницы»: исключения
      // писались под ПЕШЕХОДА (radius 0.4), а распространялись на
      // всю технику (radius 1.0–1.3): джип «прорезал» первые 3–4
      // ступени и низкие фундаменты без замедления. Теперь
      // «мягкие» правила — только для малых участников
      // (игрок/боты/фауна/гранаты/лут; ультралёгкий и машины — жёстко)
      const small = radius <= 0.5
      const stepUpMax = c.stair ? 1.25 : 0.8
      // v59 БАГФИКС «машины не едут по мостам»: НАСТИЛ ПАЛУБЫ — не стена
      // для ЛЮБОГО участника (и пешехода, и техники), если его верх
      // не выше «ног» + 0.35 м (запас на подъём пандуса: v.pos.y
      //  догоняет опору с лагом dt·9 — на уклоне при скорости машина
      //  ниже узла до ~0.2 м; 0.06 плиты + лаг + запас = 0.35).
      //  Машина ПОД мостом (на дне) плиту не задевает: y1 сильно
      //  выше ног — остаётся стеной/потолком как было
      if (c.deck && c.y1 <= feetY + 0.35) return false
      // v162 «ПОЛИЦЕЙСКИЙ»: гребень лежачего полицейского не стена —
      // переезжаем (и пешеход перешагивает: 0.26 м < шаг-апа)
      if (c.bump) return false
      if (small && c.y1 <= feetY + stepUpMax && c.y1 > groundY) {
        // стоим сверху / шагаем на ступень — не выталкиваем
        return false
      }
      if (distSq > 0.000001) {
        const dist = Math.sqrt(distSq)
        const push = (radius - dist) / dist
        pos.x += dx * push
        pos.z += dz * push
      } else {
        // v53 «ПОДЪЁМ»: «внутри» СТУПЕНИ — НЕ выталкиваем вовсе.
        // Старый выброс «к грани + radius» телепортировал игрока
        // на 1–3 м (r винта прыгал 0.77→2.92 за кадр) — срывал
        // подъём по винту. Ситуация пограничная: игрок задевает
        // верхние ступени (y1 > ног+1.25) изнутри их XZ-бокса —
        // пусть floor ведёт его вверх по своей ступени. Стены —
        // по-прежнему жёсткий выброс
        // v54: только для пешеходных радиусов (машина «внутри»
        // ступеней = капот в лестнице — выталкиваем как стену)
        if (small && c.stair) return false
        // внутри — толкаем к ближайшей грани
        const ox = hx - Math.abs(px), oz = hz - Math.abs(pz)
        if (ox < oz) pos.x += Math.sign(px || 1) * (ox + radius)
        else pos.z += Math.sign(pz || 1) * (oz + radius)
      }
      return true
    }
    return false
  }
  const r = c.r! + radius
  const dx = pos.x - c.cx, dz = pos.z - c.cz
  const distSq = dx * dx + dz * dz
  if (distSq < r * r && feetY < c.y1 && feetY + height > c.y0) {
    // v53 «ПОДЪЁМ»: низкий цилиндр — НЕ стена, если его крышка
    // в пределах шаг-апа (как у боксов с v11). ДО фикса ЛЮБОЙ
    // цилиндр выталкивал всегда: посадочный диск 16 см у подножия
    // лестницы Т3 был абсолютной стеной — на турбину нельзя было
    // подняться ВООБЩЕ. Высокие цилиндры (стволы, мачты, бочки
    // >0.8 м) остаются непроходимыми как раньше
    // v54: только для пешеходных радиусов — машины о фундаменты/
    // диски бьются честно (исключение писалось под пешехода)
    if (radius <= 0.5 && c.y1 <= feetY + 0.8 && c.y1 > groundY) return false
    const dist = Math.max(0.001, Math.sqrt(distSq))
    pos.x += dx / dist * (r - dist)
    pos.z += dz / dist * (r - dist)
    return true
  }
  return false
}

// v54-DEBUG (временный): протокол толкнувших коллайдеров для живых проб
export const __rcDbg: Collider[] = []

export function resolveCollisions(
  pos: THREE.Vector3, radius: number, height: number,
  feetY: number,
  exclude?: Collider,
): { hit: boolean; groundY: number } {
  let hit = false
  // v10: земля с учётом мостов (стоя на палубе, крыша машины/ящика
  // считается от палубы, а не от дна залива);
  // v12: с учётом ВЫСОТЫ ног — под мостом палуба не «подсасывает»
  const groundY = groundHeight(pos.x, pos.z, feetY)
  __rcDbg.length = 0
  for (const c of collidersNear(pos.x, pos.z)) {
    if (applyCollider(c, pos, radius, height, feetY, groundY)) { hit = true; __rcDbg.push(c) }
  }
  // динамические: двери и машины рядом (кроме собственной)
  for (const c of dynamicColliders) {
    if (c === exclude) continue
    if (Math.abs(pos.x - c.cx) > 30 || Math.abs(pos.z - c.cz) > 30) continue
    if (applyCollider(c, pos, radius, height, feetY, groundY)) { hit = true; __rcDbg.push(c) }
  }
  return { hit, groundY }
}

// Высота "пола" с учётом крыш (и крыш машин) и мостов (v10)
export function floorHeight(x: number, z: number, feetY: number): number {
  // v12: базовая земля — с учётом высоты ног (под мостом — дно,
  // а не палуба), иначе пловца под пролётом «выбрасывало» на дорогу
  let best = groundHeight(x, z, feetY)
  const check = (c: Collider) => {
    if (c.kind === 'box') {
      const hx = c.hx!, hz = c.hz!
      if (Math.abs(x - c.cx) < hx && Math.abs(z - c.cz) < hz) {
        // v11: горизонт обзора 0.55 → 0.7 — «шаг-ап» видит первую
        // ступень (0.64) при заходе на лестницу сбоку; синхронно с
        // порогом беспрепятственного прохода 0.8 в applyCollider
        if (c.y1 <= feetY + 0.7 && c.y1 > best) best = c.y1
      }
    } else {
      // v53 «ПОДЪЁМ»: цилиндр тоже может быть ПОЛОМ — посадочный
      // диск/фундамент турбины/пень: игрок заходит и СТОИТ на нём
      // (симметрично step-up'у цилиндров в applyCollider)
      const rr = c.r!
      const dx = x - c.cx, dz = z - c.cz
      if (dx * dx + dz * dz < rr * rr && c.y1 <= feetY + 0.7 && c.y1 > best) best = c.y1
    }
  }
  for (const c of collidersNear(x, z)) check(c)
  for (const c of dynamicColliders) {
    if (Math.abs(x - c.cx) > 30 || Math.abs(z - c.cz) > 30) continue
    check(c)
  }
  return best
}

// ------------------------------------------------------------
// Луч против статичных боксов + закрытых дверей (пули не летят
// сквозь стены). Транспорт исключён — он проверяется через OBB.
// ------------------------------------------------------------
function rayBoxT(o: THREE.Vector3, d: THREE.Vector3, c: Collider): number | null {
  const hx = c.hx ?? 0, hz = c.hz ?? 0
  let tmin = 0
  let tmax = 1e9
  // ось X
  if (Math.abs(d.x) < 1e-9) {
    if (o.x < c.cx - hx || o.x > c.cx + hx) return null
  } else {
    let t1 = (c.cx - hx - o.x) / d.x
    let t2 = (c.cx + hx - o.x) / d.x
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s }
    if (t1 > tmin) tmin = t1
    if (t2 < tmax) tmax = t2
    if (tmin > tmax) return null
  }
  // ось Y
  if (Math.abs(d.y) < 1e-9) {
    if (o.y < c.y0 || o.y > c.y1) return null
  } else {
    let t1 = (c.y0 - o.y) / d.y
    let t2 = (c.y1 - o.y) / d.y
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s }
    if (t1 > tmin) tmin = t1
    if (t2 < tmax) tmax = t2
    if (tmin > tmax) return null
  }
  // ось Z
  if (Math.abs(d.z) < 1e-9) {
    if (o.z < c.cz - hz || o.z > c.cz + hz) return null
  } else {
    let t1 = (c.cz - hz - o.z) / d.z
    let t2 = (c.cz + hz - o.z) / d.z
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s }
    if (t1 > tmin) tmin = t1
    if (t2 < tmax) tmax = t2
    if (tmin > tmax) return null
  }
  if (tmax < 0) return null
  return tmin > 0 ? tmin : 0.01
}

export interface RayHit {
  point: THREE.Vector3
  dist: number
  normal: THREE.Vector3
  collider: Collider
}

// луч против вертикального цилиндра (стволы, бочки, столбы, скалы)
function rayCylinderT(o: THREE.Vector3, d: THREE.Vector3, c: Collider): number | null {
  const r = c.r ?? 0.1
  const ox = o.x - c.cx, oz = o.z - c.cz
  const a = d.x * d.x + d.z * d.z
  if (a < 1e-10) {
    if (ox * ox + oz * oz > r * r) return null
    if (o.y < c.y0 || o.y > c.y1) return null
    return 0.01
  }
  const b = 2 * (ox * d.x + oz * d.z)
  const cc = ox * ox + oz * oz - r * r
  const disc = b * b - 4 * a * cc
  if (disc < 0) return null
  const sq = Math.sqrt(disc)
  let t = (-b - sq) / (2 * a)
  if (t < 0) t = (-b + sq) / (2 * a)
  if (t < 0) return null
  const y = o.y + d.y * t
  if (y < c.y0 || y > c.y1) return null
  return t
}

// нормаль в точке попадания (по ближайшей грани бокса / радиально для цилиндра)
function hitNormal(c: Collider, point: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 {
  if (c.kind === 'cylinder') {
    const n = new THREE.Vector3(point.x - c.cx, 0, point.z - c.cz)
    if (n.lengthSq() < 1e-8) n.set(-dir.x, 0, -dir.z)
    return n.normalize()
  }
  const hx = c.hx ?? 0.1, hz = c.hz ?? 0.1
  const hY = (c.y1 - c.y0) || 1
  const rx = (point.x - c.cx) / hx
  const ry = (point.y - c.y0) / hY * 2 - 1
  const rz = (point.z - c.cz) / hz
  const ax = Math.abs(rx), ay = Math.abs(ry), az = Math.abs(rz)
  if (ay >= ax && ay >= az) return new THREE.Vector3(0, ry >= 0 ? 1 : -1, 0)
  if (ax >= az) return new THREE.Vector3(rx >= 0 ? 1 : -1, 0, 0)
  return new THREE.Vector3(0, 0, rz >= 0 ? 1 : -1)
}

// v292 ОПТ-4: один Set на все вызовы (десятки лучей/кадр: выстрелы,
// LOS, камера, гранаты — раньше каждый аллоцировал свой Set в GC)
const _raySeen = new Set<Collider>()

export function raycastColliders(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
): RayHit | null {
  const limit = Math.min(maxDist, 620)
  // v292 ОПТ-4: переиспользуемый seen — без new Set на каждый выстрел
  const seen = _raySeen
  seen.clear()
  let bestT = limit
  let bestC: Collider | null = null
  const step = 12
  for (let d = 0; d <= limit + step; d += step) {
    const cd = Math.min(d, limit)
    const x = origin.x + dir.x * cd
    const z = origin.z + dir.z * cd
    const cell = collidersNear(x, z)
    for (let i = 0; i < cell.length; i++) {
      const c = cell[i]
      if (seen.has(c)) continue
      seen.add(c)
      const t = c.kind === 'cylinder' ? rayCylinderT(origin, dir, c) : rayBoxT(origin, dir, c)
      if (t !== null && t < bestT) { bestT = t; bestC = c }
    }
    if (bestC && bestT < d) break
  }
  // динамические: закрытые двери (машины — через OBB отдельно)
  // v16 БАГФИКС: бочки — ЦИЛИНДРЫ, а проверка была только rayBoxT
  // (hx/hz = 0 у цилиндра → «нулевая» мишень, пули пролетали сквозь).
  // Теперь диспетч по типу, как в статичной сетке
  for (const c of dynamicColliders) {
    if (c.vehicle) continue
    // v292 ОПТ-4: быстрый отсев — центр коллайдера дальше предела
    // луча + габарит → пропускаем ДО дорогого ray-теста (бочка в
    // 500 м не нужна лучу на 30 м; раньше тестировались ВСЕ)
    const rr = Math.max(c.hx ?? 0, c.hz ?? 0, c.r ?? 0) + 2
    const ddx = Math.max(Math.abs(c.cx - origin.x) - rr, 0)
    const ddz = Math.max(Math.abs(c.cz - origin.z) - rr, 0)
    if (ddx * ddx + ddz * ddz > bestT * bestT) continue
    const t = c.kind === 'cylinder' ? rayCylinderT(origin, dir, c) : rayBoxT(origin, dir, c)
    if (t !== null && t < bestT) { bestT = t; bestC = c }
  }
  if (!bestC) return null
  const point = origin.clone().addScaledVector(dir, bestT)
  return { point, dist: bestT, normal: hitNormal(bestC, point, dir), collider: bestC }
}
