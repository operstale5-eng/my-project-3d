// ============================================================
// Мир: остров, рельеф, города, здания, дороги, деревья, скалы
// Детализированная карта: 11 локаций, типы зданий, окна, крыши,
// контейнеры, вышки, заборы, поля, ЛЭП, кусты, трава
// Процедурная генерация (оригинальная), фиксированный seed
// ============================================================

import * as THREE from 'three'
import { createNoise2D } from 'simplex-noise'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MAP_SIZE, ISLAND_RADIUS, type LootTier } from './constants'
import {
  makeBrickTexture, makePlankTexture, makePlasterTexture, makeMetalTexture,
  makeShingleTexture, makeConcreteTexture, makeGroundDetailTexture, applyWorldTexture,
} from './textures'
// v10 «МОСТЫ»: детекция переходов воды, геометрия мостов,
// мосто-совместимая высота земли (пере-экспорт для player/vehicles/bots)
import {
  BRIDGES, detectBridges, buildBridges, bridgeAt, bridgeDeckY,
  groundHeight, roadSurfaceY, BOAT_SPOTS, type BridgeInfo,
} from './bridges'

// v11 «ВЫСОТА»: физика коллизий — в чистом модуле physics.ts
// (без DOM — юнит-тесты лестниц/пандусов гоняются в bun headless)
import {
  dynamicColliders, buildColliderGrid, collidersNear, resolveCollisions, floorHeight, raycastColliders,
} from './physics'
import type { Collider, RayHit } from './physics'
export { dynamicColliders, resolveCollisions, floorHeight, raycastColliders, collidersNear } from './physics'
export type { Collider, RayHit } from './physics'

export { bridgeAt, groundHeight, roadSurfaceY, BRIDGES, BOAT_SPOTS, type BridgeInfo } from './bridges'

// ------------------------------------------------------------
// Двери зданий (открываются по F, боты открывают сами)
// ------------------------------------------------------------
export interface DoorEntity {
  pivot: THREE.Group
  baseRot: number
  openSign: number
  angle: number
  open: boolean
  cx: number; cz: number   // центр проёма
  y0: number
  collider: Collider
  inColliders: boolean
}
const DOORS: DoorEntity[] = []

export function nearestDoor(x: number, z: number, y: number, maxD: number): DoorEntity | null {
  let best: DoorEntity | null = null
  let bd = maxD * maxD
  for (const d of DOORS) {
    if (Math.abs(y - d.y0) > 3) continue
    const dd = (x - d.cx) ** 2 + (z - d.cz) ** 2
    if (dd < bd) { bd = dd; best = d }
  }
  return best
}

export function toggleDoor(d: DoorEntity) { d.open = !d.open }

export function autoOpenDoorsNear(x: number, z: number, r: number) {
  for (const d of DOORS) {
    if (!d.open && Math.abs(x - d.cx) < r && Math.abs(z - d.cz) < r) d.open = true
  }
}

export function updateDoors(dt: number) {
  for (const d of DOORS) {
    const target = d.open ? d.openSign * 1.92 : 0
    d.angle += (target - d.angle) * Math.min(1, dt * 5)
    d.pivot.rotation.y = d.baseRot + d.angle
    const shouldCollide = Math.abs(d.angle) < 0.35
    if (shouldCollide && !d.inColliders) {
      dynamicColliders.push(d.collider)
      d.inColliders = true
    } else if (!shouldCollide && d.inColliders) {
      const i = dynamicColliders.indexOf(d.collider)
      if (i >= 0) dynamicColliders.splice(i, 1)
      d.inColliders = false
    }
  }
}

export interface LootSpot {
  x: number; z: number; y: number
  tier: LootTier
  inside: boolean       // внутри здания
  /** v24: гарантированный спот — лут не пропускается рандомом
   * (фирменные точки локаций: баржа-земснаряд в карьере) */
  guaranteed?: boolean
  /** v25: фиксированный предмет (фирменный лут: бинокль обсерватории) */
  forceId?: string
}

export type BuildingType = 'house' | 'twostory' | 'townhouse' | 'warehouse' | 'shed' | 'barn' | 'ruin'
export type TownKind = 'village' | 'town' | 'military' | 'port' | 'ruins' | 'farm' | 'sawmill' | 'radio' | 'airstrip' | 'lighthouse' | 'railway' | 'quarry' | 'observatory' | 'sanatorium' | 'windfarm' | 'prison' | 'watertower'

export interface Town {
  name: string
  x: number; z: number
  radius: number
  tier: LootTier
  kind: TownKind
  buildings: Building[]
}

export interface Building {
  cx: number; cz: number
  w: number; d: number; h: number
  rot: number
  doorSide: 0 | 1 | 2 | 3
  type: BuildingType
}

// ------------------------------------------------------------
// Рельеф
// ------------------------------------------------------------
const noise2D = createNoise2D(() => 999)

/** v43 «ГАЗОН»: точная дистанция до ближайшей ОСИ асфальтового
 *  полотна (прямые центр→центр по ROAD_LINKS). Нужно terrainHeight
 *  для прямоугольного коридора w=1 — см. коммент в бленде дорог.
 *  Вызывается ТОЛЬКО из полосы плеча (3.5–8.5 м от сэмпла), так
 *  что стоимость (≤20 сегментов) не бьёт по ФПС. */
function distToRoadAxis(x: number, z: number): number {
  let best = Infinity
  for (let k = 0; k < ROAD_LINKS.length; k++) {
    const a = TOWNS_LAYOUT[ROAD_LINKS[k][0]], b = TOWNS_LAYOUT[ROAD_LINKS[k][1]]
    const abx = b.x - a.x, abz = b.z - a.z
    const L2 = abx * abx + abz * abz || 1e-9
    const t = ((x - a.x) * abx + (z - a.z) * abz) / L2
    const tt = t < 0 ? 0 : t > 1 ? 1 : t
    const dx = x - (a.x + abx * tt), dz = z - (a.z + abz * tt)
    const d2 = dx * dx + dz * dz
    if (d2 < best) best = d2
  }
  return Math.sqrt(best)
}

export function terrainHeight(x: number, z: number): number {
  const dist = Math.sqrt(x * x + z * z)
  // падение к воде за границей острова
  const falloff = Math.max(0, 1 - Math.pow(dist / ISLAND_RADIUS, 3))
  let h = 0
  h += noise2D(x * 0.0016, z * 0.0016) * 26
  h += noise2D(x * 0.006 + 100, z * 0.006 + 100) * 7
  h += noise2D(x * 0.02 + 500, z * 0.02 + 500) * 1.6
  h = h * falloff
  h += falloff * 6 // базовая высота суши
  // за пределами острова дно уходит на глубину — вода заметно выше дна,
  // волны больше не «протираются» до песка
  h -= (1 - falloff) * 3.6
  // плоские пляжи у воды
  if (h < 2.2 && h > 0) h = Math.min(h, 2.2 * Math.max(0, h / 2.2 + 0.15))
  // выравнивание площадки под город: внутри радиуса — строго ровно
  // (здания стоят плоско, стены не «висят» над склоном),
  // дальше — плавная полоса перехода к рельефу
  for (const t of TOWNS_LAYOUT) {
    const d = Math.sqrt((x - t.x) ** 2 + (z - t.z) ** 2)
    if (d < t.flat) {
      const band = Math.max(14, t.flat - t.radius)
      const k = Math.min(1, Math.max(0, (t.flat - d) / band))
      h = h * (1 - k) + t.baseH * k
    }
  }
  // v24 «ГЛУБИНА»: выемка карьера — уступы, затопленный котлован
  // и спиральный съезд. Выполняется ПОСЛЕ выравнивания городов:
  // берма карьера срезает «плоское плато» town-флаттена
  {
    const dq = Math.sqrt((x - QUARRY.x) ** 2 + (z - QUARRY.z) ** 2)
    if (dq < QUARRY.rimR + 26) {
      if (dq >= QUARRY.rimR) {
        // плавная кромка к естественному рельефу (26 м полоса)
        const s = ss01((QUARRY.rimR + 26 - dq) / 26)
        h = h * (1 - s) + QUARRY.rimH * s
      } else {
        let target = quarryProfileAt(dq)
        // серпантин режет стены уступов: полотно ±1.4 м от оси ровное,
        // дальше обочина поднимается к стенке (до 4.6 м)
        const sp = spiralNearest(x, z)
        if (sp.d2 < 4.6 * 4.6) {
          const w = 1 - ss01((Math.sqrt(sp.d2) - 1.4) / 3.2)
          target += (sp.h - target) * w
        }
        h = target
      }
    }
  }
  // v26 «СОСНА»: променад-полка санатория у пляжа — эллипс 16×16 м
  // на 2.3 м ниже площадки. Маленькая и ДАЛЕКО от коридора ЖЕЛЕЗНОГО
  // моста (тот высаживается на площадку 5.5 — профиль аппарели моста
  // не задевается). БЛЕНД-кольцо 0.9 полуосей (внешний эллипс 1.9х):
  // бленд гарантированно доходит до нуля БЕЗ обрыва
  {
    const S = SANATORIUM
    const core = Math.hypot((x - S.shelfX) / S.shelfRX, (z - S.shelfZ) / S.shelfRZ)
    if (core < 1.9) {
      const w = core <= 1 ? 1 : 1 - ss01((core - 1) / 0.9)
      h = h * (1 - w) + S.shelfH * w
    }
  }
  // v41 «УЛИЦЫ»: пляж-апарель под пирсом санатория. Было: полка 3.2
  // обрывалась в воду почти одним срезом за ~7 м (кромка x≈210..218)
  // — со воды/с пирса читалось как «дыра в ландшафте» (репорт:
  // «возле канатной дороги у берега там где лодка — не знаю, что
  // у тебя там за текстуры»). Теперь: полка → короткий песчаный
  // спуск (5 м) → БЕНЧ 1.25 м (пляж под настилом пирса, настил
  // 1.9 м держит просвет) → плавный вход в воду к x=224.
  // Крышка-променад расширена до x=225 — грубая сетка 9 м этот
  // спуск «растягивала» полосами
  {
    const dz = Math.abs(z - 195)
    if (x >= 210 && x < 224 && dz < 11) {
      let target: number
      if (x <= 215) target = 3.2 + (1.25 - 3.2) * (x - 210) / 5
      else if (x <= 220) target = 1.25
      else target = 1.25 + (h - 1.25) * Math.min(1, (x - 220) / 4)
      const w = dz <= 7 ? 1 : Math.max(0, 1 - (dz - 7) / 4)
      h = h * (1 - w) + target * w
    }
  }
  // v28 «ВЫСОТА»: площадки станций канатной дороги. Диск padR
  // + кольцо бленда 16 м: у нижней станции склон холма крутой
  // (северо-восток —natural 12..16 м), узкое кольцо давало
  // «пандус-стену»; 16 м сглаживает. Юго-восток уходит в бухту —
  // там намеренный крутой променадный уступ. Дороги рядом НЕ
  // проходят (≥50 м) — порядок до/после дорожных выемок не важен
  {
    const dA = Math.hypot(x - CABLECAR.ax, z - CABLECAR.az)
    if (dA < CABLECAR.aPadR + 16) {
      const w = dA <= CABLECAR.aPadR ? 1 : 1 - ss01((dA - CABLECAR.aPadR) / 16)
      h = h * (1 - w) + CABLECAR.aPadH * w
    }
    const dB = Math.hypot(x - CABLECAR.bx, z - CABLECAR.bz)
    if (dB < CABLECAR.bPadR + 16) {
      const w = dB <= CABLECAR.bPadR ? 1 : 1 - ss01((dB - CABLECAR.bPadR) / 16)
      h = h * (1 - w) + CABLECAR.bPadH * w
    }
  }
  // v27 «СЕРПАНТИН»: ВЫЕМКИ/НАСЫПИ ТРАСС. Уклоны вдоль дорог доходили
  // до 148% (Р-8) — плиты асфальта ложились «лесенкой» (тот же класс
  // бага, что мост Р-15 до v22). Профиль каждой трассы пересчитан
  // заранее (ROAD_PTS, grade-cap 28%: только СРЕЗКА вершин, впадины
  // остаются — дорога идёт по дну), коридор 3.5 м + бленд 5 м
  let roadNear = 8.5   // v41: дистанция до ближайшего полотна (для «пятен» хуторов)
  if (ROAD_PTS) {
    const gcx = Math.floor(x / ROAD_CELL) + 20, gcz = Math.floor(z / ROAD_CELL) + 20
    let bd2 = 72.25, bi = -1   // 8.5² — радиус коридора с блендом
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const cell = ROAD_GRID.get((gcx + ox) * 41 + (gcz + oz))
      if (!cell) continue
      for (let k = 0; k < cell.length; k++) {
        const pi = cell[k] * 3
        const dx = x - ROAD_PTS[pi], dz = z - ROAD_PTS[pi + 1]
        const d2 = dx * dx + dz * dz
        if (d2 < bd2) { bd2 = d2; bi = pi }
      }
    }
    roadNear = Math.sqrt(bd2)
    if (bi >= 0) {
      let dist = Math.sqrt(bd2)
      // v43 «ГАЗОН» БАГФИКС «трава поверх трассы» (1/2): вес w=1
      // держался только в «сосиске» радиуса 3.5 м вокруг ТОЧЕК-сэмплов
      // (шаг 3.5 м вдоль оси). На кромке полотна, между сэмплами,
      // рельеф уже частично blends к natural — бугры ПОДНИМАЛИСЬ над
      // асфальтом; и НАОБОРОТ, в насыпных участках углы плит ныряли
      // в бленд, а центр полотна оставался ниже рельефа. Теперь в
      // полосе плеча считаем ТОЧНУЮ дистанцию до ОСИ полотна —
      // коридор w=1 прямоугольный по всей ширине асфальта (±3.5).
      // УСЛОВИЕ: коридор включён при СРЕЗЕ (профиль ниже рельефа —
      // режем бугор) ЛИБО на СУХОЙ земле (насыпь — поднимаем плечи
      // к полотну; h > 0.6 не трогает берега/воду — мосты
      // детектируются по-прежнему, поймано на Р-11 при «всегда
      // включённом» коридоре: ФОРТОВЫЙ мост исчез)
      if (dist > 3.5 && (ROAD_PTS[bi + 2] < h || h > 0.6)) {
        const dAx = distToRoadAxis(x, z)
        if (dAx < dist) dist = dAx
      }
      const w = dist <= 3.5 ? 1 : 1 - ss01((dist - 3.5) / 5)
      // v27: Р-8 ПЕРЕСЕКАЕТ серпантин карьера (~φ0.81, уступ ~3 м):
      // дорога важнее — коридор режет ПЕРЕКРЁСТОК в полотне серпантина
      // (с natural-интерсекшн: заезд Р-8 на террасу пандусом ≤28%).
      // Уступ на самой Р-8 (было 82%) — тот же класс бага «лесенка»
      if (w > 0) {
        // v43 «ГАЗОН» БАГФИКС «трава поверх трассы» (2/2): профиль —
        // ЛИНЕЙНАЯ РАМПА между соседними сэмплами. Раньше бралась
        // высота БЛИЖАЙШЕГО сэмпла — «ступени» до 0.98 м на уклонах
        // 24–28% (сэмплы шагом 3.5 м): вершины рельеф-меша сэмплируют
        // ступени и ТОРЧАТ над плавными плитами полотна до 0.43 м
        // (86 ячеек по карте — репорт игрока: «там ещё и трава
        // поверх трассы»). Плиты асфальта строятся рампой по углам —
        // теперь и рельеф, и плиты живут на ОДНОЙ рампе
        let prof = ROAD_PTS[bi + 2]
        const qx = x - ROAD_PTS[bi], qz = z - ROAD_PTS[bi + 1]
        let bt = -1, bh = 0
        for (const no of [bi - 3, bi + 3]) {
          if (no < 0 || no >= ROAD_PTS.length) continue
          const vx = ROAD_PTS[no] - ROAD_PTS[bi], vz = ROAD_PTS[no + 1] - ROAD_PTS[bi + 1]
          const L2 = vx * vx + vz * vz
          if (L2 < 4 || L2 > 81) continue   // не «сосед»: совпадающий (стык дорог) или далёкий (чужая дорога/дыра серпантина)
          const t = (qx * vx + qz * vz) / L2
          if (t <= 0.02 || t > 1) continue  // запрос не между bi и соседом
          const per = Math.abs(qx * vz - qz * vx) / Math.sqrt(L2)
          if (per > 4.5) continue           // слишком далеко в стороне от сегмента
          if (t > bt) { bt = t; bh = ROAD_PTS[no + 2] }
        }
        if (bt > 0) prof += (bh - prof) * bt
        h = h * (1 - w) + prof * w
      }
    }
  }
  // v41 «УЛИЦЫ»: «пятна» хуторов — ровные площадки под домами.
  // Репорт игрока: «дом вообще провален» — хутора ставились только
  // по «уклону ≤ 1.1 м / 4 м» у ЦЕНТРА, а след дома шире: стены
  // уходили в склон. Пятно сглаживается ПОСЛЕ дорожного карвинга
  // и НЕ наступает на дорожный коридор (полотно+бленд 8.5 м):
  // внутри 4.5 м от оси вес пятна гасится до нуля — асфальт и
  // обочина не «вспухают» над насыпью
  if (HAMLET_PADS.length) {
    for (const p of HAMLET_PADS) {
      const adx = Math.abs(x - p.x), adz = Math.abs(z - p.z)
      if (adx < p.hw + 4 && adz < p.hd + 4) {
        let w = (adx <= p.hw ? 1 : Math.max(0, 1 - (adx - p.hw) / 4)) *
                (adz <= p.hd ? 1 : Math.max(0, 1 - (adz - p.hd) / 4))
        // гашение у дорожного коридора: ноль от кромки полотна 3.8 м,
        // полное влияние с 6 м — асфальт (±3.5) не «вспухает»,
        // а хутор в 6 м от оси стоит на целиком ровном пятне
        if (w > 0 && roadNear < 6) w *= Math.max(0, (roadNear - 3.8) / 2.2)
        if (w > 0) h = h * (1 - w) + p.h * w
      }
    }
  }
  return h // отрицательные значения = глубина под водой
}

// ------------------------------------------------------------
// v27 «СЕРПАНТИН»: предрасчёт сглаженных профилей трасс —
// объявления (инициализация ниже, ПОСЛЕ TOWNS_LAYOUT/ROAD_LINKS:
// расчёт вызывает terrainHeight, которой нужны константы локаций)
// ------------------------------------------------------------
const ROAD_CELL = 40
let ROAD_PTS: Float32Array | null = null
const ROAD_GRID = new Map<number, number[]>()

export interface TownLayout {
  name: string; x: number; z: number; flat: number; baseH: number
  tier: LootTier; buildingCount: number; radius: number; kind: TownKind
}

export const TOWNS_LAYOUT: TownLayout[] = [
  { name: 'КАМЕНКА', x: -520, z: 480, flat: 130, baseH: 8, tier: 'common', buildingCount: 8, radius: 85, kind: 'village' },
  { name: 'ПРИМОРСК', x: -430, z: -380, flat: 150, baseH: 10, tier: 'mid', buildingCount: 12, radius: 105, kind: 'town' },
  { name: 'ДУБКИ', x: 430, z: -430, flat: 130, baseH: 14, tier: 'common', buildingCount: 9, radius: 90, kind: 'village' },
  { name: 'ЖЕЛЕЗНОГОРСК', x: 350, z: 380, flat: 160, baseH: 12, tier: 'mid', buildingCount: 13, radius: 110, kind: 'town' },
  { name: 'ЦЕНТРАЛЬНЫЙ', x: 0, z: 0, flat: 170, baseH: 22, tier: 'mid', buildingCount: 11, radius: 115, kind: 'town' },
  { name: 'ФЕРМА ЗАРЕЧЬЕ', x: 40, z: 180, flat: 100, baseH: 18, tier: 'common', buildingCount: 6, radius: 70, kind: 'farm' },
  { name: 'ВОЕННАЯ БАЗА «ЩИТ»', x: 60, z: -140, flat: 190, baseH: 26, tier: 'military', buildingCount: 8, radius: 120, kind: 'military' },
  { name: 'ЛУГОВОЕ', x: -180, z: -160, flat: 120, baseH: 16, tier: 'common', buildingCount: 7, radius: 80, kind: 'village' },
  { name: 'ПИЛОРАМА «ЛЕСНАЯ»', x: -380, z: 120, flat: 120, baseH: 14, tier: 'mid', buildingCount: 6, radius: 85, kind: 'sawmill' },
  { name: 'ПОРТ «ЗАТОН»', x: 540, z: 100, flat: 140, baseH: 6, tier: 'mid', buildingCount: 8, radius: 100, kind: 'port' },
  { name: 'РУИНЫ «СТАРЫЙ ФОРТ»', x: -250, z: -560, flat: 110, baseH: 12, tier: 'common', buildingCount: 5, radius: 75, kind: 'ruins' },
  // v13 «ГОРИЗОНТ»: режимный объект связи на восточном холме (h≈20.5)
  { name: 'РАДИОСТАНЦИЯ «ГОРИЗОНТ»', x: 225, z: 50, flat: 85, baseH: 20.5, tier: 'military', buildingCount: 4, radius: 55, kind: 'radio' },
  // v17 «БЕРЁЗА»: военный аэродром на северо-востоке — ВПП, ангары,
  // разбитый Ан-2, диспетчерская вышка (дорога Р-14 в Порт).
  // radius 135: ВПП длиной 170 м (концы на 127 м от центра) должна
  // целиком лежать в «полностью плоском» круге (он равен radius)
  { name: 'АЭРОДРОМ «БЕРЁЗА»', x: 560, z: -80, flat: 150, baseH: 12, tier: 'military', buildingCount: 5, radius: 135, kind: 'airstrip' },
  // v21 «РУМБ»: маяк на западном мысу — полосатая башня с галереей,
  // вращающийся луч, домик смотрителя, причал с катером.
  // Плато 7.7 м у кромки воды; док уходит на запад в глубину
  { name: 'МАЯК «РУМБ»', x: -768, z: -135, flat: 55, baseH: 7.7, tier: 'mid', buildingCount: 0, radius: 40, kind: 'lighthouse' },
  // v22 «ПОЛДЕНЬ»: лесовозный разъезд на севере — узкоколейка
  // со шпалами/рельсами уходит на юго-восток к лесопогрузке у Фермы,
  // сцеп вагонеток с брёвнами (залезть — прыжок), водокачка с
  // лестницей (снайперское гнездо + военный лут), семафор, дрезина.
  // Трасса Р-16 к Центральному через новый мост над северной бухтой
  { name: 'РАЗЪЕЗД «ПОЛДЕНЬ»', x: -60, z: 430, flat: 95, baseH: 6.5, tier: 'mid', buildingCount: 3, radius: 60, kind: 'railway' },
  // v24 «ГЛУБИНА»: затопленный карьер на западе — трёхступенчатый
  // котлован с озером на дне, спиральным съездом-серпантином и
  // земснарядом-баржей в центре. Дороги НЕ привязана (грунтовка
  // от Пилорамы строится вручную — асфальт в котлован не заворачиваем)
  { name: 'КАРЬЕР «ГЛУБИНЫЙ»', x: -455, z: -75, flat: 150, baseH: 13.5, tier: 'mid', buildingCount: 0, radius: 55, kind: 'quarry' },
  // v25 «ЗЕНИТ»: горная обсерватория на северо-западе — белый купол
  // на основании с ВНЕШНЕЙ лестницей на галерею-кольцо (круговой
  // обзор 360°, «фирменный» бинокль наверху), лабораторный корпус,
  // астрограф, смотровая площадка над северной бухтой.
  // Трасса Р-17 спускается к Руинам «Старый Форт»
  { name: 'ОБСЕРВАТОРИЯ «ЗЕНИТ»', x: -150, z: -420, flat: 85, baseH: 16.5, tier: 'mid', buildingCount: 0, radius: 46, kind: 'observatory' },
  // v26 «СОСНА»: санаторий на берегу бухты (юго-восток) — главный
  // корпус с колоннадой и крышей-террасой, дачи, пирс с лодкой.
  // baseH 5.5 ≈ уровень въезда ЖЕЛЕЗНОГО моста (Р-4) — без «ямы».
  // v27: центр (145,178) — Р-18 приходит С СЕВЕРА, зазор до
  // корпуса/лестниц ≈ 6 м (при z=192 дорога шла СКВОЗЬ корпус!)
  { name: 'САНАТОРИЙ «СОСНОВЫЙ»', x: 145, z: 178, flat: 56, baseH: 5.5, tier: 'mid', buildingCount: 0, radius: 44, kind: 'sanatorium' },
  // v30 «ВЕТЕР»: ветропарк на северном полуострове — 5 турбин
  // вдоль гребня (12→13 м плато), ЛЭП к обсерватории, мастерская,
  // подстанция. Флагманская турбина — винтовая лестница на СКЛАДНУЮ
  // площадку 26.4 м (высшая точка острова для снайпера)
  { name: 'ВЕТРОПАРК «СЕВЕРНЫЙ»', x: 40, z: -555, flat: 105, baseH: 13, tier: 'mid', buildingCount: 0, radius: 100, kind: 'windfarm' },
  // v31 «ЗАСОВ»: 20-я локация — режимный объект на южном мысе:
  // бетонный периметр с егозой, 4 вышки с прожекторами и лестницами,
  // корпус камер с решётками, столовая, арсенал (фирменный АРБАЛЕТ
  // «ЕГЕРЬ» + болты). Плато 9 м — въезд Р-20 с севера через КПП
  { name: 'ТЮРЬМА «ЮЖНАЯ»', x: -60, z: 620, flat: 92, baseH: 9, tier: 'military', buildingCount: 0, radius: 80, kind: 'prison' },
  // v39 «ПРЯМОТА»: 21-я локация — водонапорная БАШНЯ «АРТЕЗИАН»
  // на холме над восточной бухтой (бывшее место церкви «Никольской» —
  // снесена по репорту игрока): кирпичный ствол с аркой, бак-шатёр,
  // галерея-снайперская с военным схроном, наружная лестница,
  // грунтовая тропа к Луговому. flat 45: диски Щита (190) и Зенита
  // (85) не пересекаются (238/134 ≥ 235/130)
  { name: 'БАШНЯ «АРТЕЗИАН»', x: -30, z: -360, flat: 45, baseH: 12, tier: 'mid', buildingCount: 0, radius: 28, kind: 'watertower' },
]

// ------------------------------------------------------------
// v24 «ГЛУБИНА»: геометрия карьера «ГЛУБИНЫЙ».
// Профиль: верхняя берма (rimH) → уступ 1 (b1H) → уступ 2 (b2H,
// берег озера) → подводный откос к дну (floorH). Ось котлована —
// центр (x, z); все радиусы от него. Спиральный съезд режет
// стены уступов (серпантин от восточной кромки к берегу озера)
// ------------------------------------------------------------
export const QUARRY = {
  x: -455, z: -75,
  rimR: 118, rimH: 13.5,   // верхняя берма (кромка котлована)
  b1R: 96, b1H: 8.2,       // первый уступ
  b2R: 74, b2H: 3.4,       // второй уступ — берег затопленного котлована
  poolR: 50, floorH: -9,   // кромка воды и дно озера
}

// v39 «ПРЯМОТА»: путевые точки ГРУНТОВКИ Р-7 → карьер (единый
// источник для карвинга рельефа, ленты полотна, миникарты и
// запрета деревьев/кустов на полотне). Путь v24 нырял в залив
// (точка (−310,20) В ВОДЕ, глубина до −7.3 м); новый — по СУХОМУ
// ГРЕБНЮ x≈−350 (13-14 м) от ровного участка Р-7 у (−355,85) —
// без выемки Р-7 и без параллели с нисходящей дугой серпантина
export const DIRT_ROAD_PTS: [number, number][] = [
  [-355, 85], [-353, 45], [-351, 5], [-340, -30], [-338, -52], [-344, -66], [-350, -70],
]

// v24: точки спавна самосвалов «БЕГЕМОТ» (карьерная техника):
// один на берме у серпантина, второй — на съезде с Р-7 у Пилорамы
export const TRUCK_SPOTS: { x: number; z: number; yaw: number }[] = [
  { x: -350, z: -70, yaw: -1.618 },  // носом к спуску в карьер
  { x: -326, z: 44, yaw: 2.55 },     // носом по грунтовке к карьеру
]

// v35 «ИСКАТЕЛЬ»: армейские пикапы «БАРС» 4×4 (ночной прожектор).
// Три машины на острове — все у «военных» мест:
//  - двор ИТК-9 у северных ворот (носом на выезд, рядом КПП/плац)
//  - двор военной базы «ЩИТ»
//  - стоянка ангаров аэродрома «БЕРЁЗА»
export const PICKUP_SPOTS: { x: number; z: number; yaw: number }[] = [
  { x: -54, z: 606, yaw: Math.PI },   // двор ИТК-9: восточнее ворот (не в проёме 7.4 м)
  { x: 52, z: -128, yaw: 0.4 },      // двор военной базы «ЩИТ»
  { x: 606, z: -26, yaw: -1.35 },    // стоянка ангаров аэродрома «БЕРЁЗА»
]

// v25 «ЗЕНИТ»: геометрия обсерватории «ЗЕНИТ» (холм северо-запада)
export const OBSERVATORY = {
  x: -150, z: -420,
  baseH: 16.5,   // плато вершины (плоский круг = radius города)
  domeR: 7,      // радиус купола/основания
  domeH: 5.2,    // высота цилиндрического основания = уровень галереи
  galleryR: 7.7, // радиус кольца-галереи (центр сегментов)
}

// v26 «СОСНА»: геометрия санатория «СОСНОВЫЙ» (западный берег бухты).
// ВАЖНО: у северо-западного угла площадки высаживается ЖЕЛЕЗНЫЙ МОСТ
// (Р-4 Железногорск↔Центральный) — площадка (5.5) держит уровень
// въезда, променад-полка (3.2) уходит к пирсу НЕ задевая коридор моста
export const SANATORIUM = {
  x: 145, z: 192,
  baseH: 5.5,      // площадка корпуса (≈ уровень берега у моста)
  // главный корпус: центр, габариты (вдоль X — фасад на восток)
  corpsX: 138, corpsZ: 195, corpsW: 26, corpsD: 14,
  floorH: 3.2,     // высота этажа (3 этажа + крыша-терраса)
  colN: 8,         // колонн в портике (фасад +X)
  // променад-полка у пляжа (эллипс террейна) + лестница по склону
  shelfX: 202, shelfZ: 195, shelfRX: 8, shelfRZ: 8, shelfH: 3.2,
  // парадная лестница: с площадки 5.5 на полку 3.2 (ступени
  // «по рельефу» — верх каждой на 0.14 над землёй)
  stairX0: 188, stairZ0: 195, stairN: 7, stairTread: 1.15,
  // пирс: основание на пляже (сухой подход!) → Т-конец в бухте.
  // ДЕК НА 2.0 м: гребни волн ходят до +1.4 — дек 1.15 «утопал»
  pierX: 214, pierZ: 195, pierLen: 34, pierY: 2.0,
  // беседка (южная лужайка) и лодочный дом (у пирса)
  gazeboX: 160, gazeboZ: 218,
  boatX: 250, boatZ: 202,
}

// ------------------------------------------------------------
// v30 «ВЕТЕР»: геометрия ветропарка «СЕВЕРНЫЙ» — 5 турбин
// вдоль гребня северного полуострова. Все турбины внутри
// полностью плоской зоны плато 13 м (flat 105 → зона 91 м).
// Флагман — Т3 (винтовая лестница + сервисная площадка 26.4 м,
// высшая обзорная точка острова). Мастерская и подстанция —
// южнее ряда, в «кармане» между Т2/Т3. ЛЭП уходит на юго-запад
// к обсерватории «ЗЕНИТ» (весь путь по сухому гребню)
// ------------------------------------------------------------
export const WINDFARM = {
  x: 40, z: -555, baseH: 13,
  towerH: 30,        // высота башни от фундамента
  towerR0: 1.35, towerR1: 0.95, // конус башни (низ/верх)
  bladeLen: 12.5,    // лопасть от ступицы
  hubH: 2.1,         // вынос ступицы от оси (в сторону моря)
  rotorOff: 4.9,     // v30 БАГФИКС: плоскость ротора за краем площадки (4.0)
  // турбины (запад → восток). Т3 — флагман (лестница+площадка)
  turbines: [
    { x: -45, z: -575, yaw: 0, spin: 0.46, flagship: false },
    { x: -3, z: -562, yaw: 0, spin: 0.52, flagship: false },
    { x: 42, z: -550, yaw: 0, spin: 0.40, flagship: true },
    { x: 87, z: -538, yaw: 0, spin: 0.49, flagship: false },
    { x: 125, z: -527, yaw: 0, spin: 0.44, flagship: false },
  ] as { x: number; z: number; yaw: number; spin: number; flagship: boolean }[],
  // флагман: винтовая лестница вокруг башни + площадка
  // (ступени — КОНСОЛЬНЫЕ: шириной 2.7 от r=1.3 (ствол) до r=4.0,
  // + кронштейны каждые 7 ступеней — без «висящих в воздухе»
  // колец; v30 дефектовка VLM)
  stairSteps: 44,    // 44 × 0.6 = 26.4 м
  stairRise: 0.6,
  stairR: 2.65,      // центр кольца лестницы = площадки
  stairA0: Math.PI / 2 + 0.35, // старт — юго-восток (подход от мастерской)
  stairDA: Math.PI * 2 * 1.5 / 44, // 1.5 оборота винта
  platR: 2.65,       // сервисная площадка-кольцо
  // мастерская (роль-ворота на север, к турбинам)
  shedX: 5, shedZ: -528, shedW: 10, shedD: 7, shedH: 3.4, shedYaw: 0,
  // повышающая подстанция (юго-запад, у отвода ЛЭП)
  subX: -30, subZ: -532,
}

// ------------------------------------------------------------
// v31 «ЗАСОВ»: ТЮРЬМА «ЮЖНАЯ» — геометрия режимного объекта
// на южном мысе. Периметр 64×52 (бетон 5 м + егоза), 4 вышки
// с прожекторами и приставными лестницами, КПП на северной
// стене (въезд Р-20 от разъезда «ПОЛДЕНЬ»), корпус камер с
// решётками, столовая, арсенал (фирменный АРБАЛЕТ «ЕГЕРЬ»).
// Координаты локальные: x — восток, z — юг (0,0 = центр плаца)
// ------------------------------------------------------------
export const PRISON = {
  x: -60, z: 620, baseH: 9,
  // периметр
  halfX: 32, halfZ: 26, wallH: 5.0, wallT: 0.55,
  gateW: 7.4,          // проём ворот в северной стене (x=0):
                       // Р-20 приходит с разъезда строго с севера
                       // (та же долгота x=-60) — асфальт входит в ворота
  // вышки: 4 угла, ВНУТРИ периметра (кабина 3.2×3.2 на h 7.7).
  // stairA — направление ОТ центра вышки К основанию лестницы
  // (верх лестницы ложится на ближнюю к основанию грань платформы)
  towers: [
    { x: -28, z: -22, stairA: 0 },             // СЗ: основание восточнее, подъём на запад
    { x: 28, z: -22, stairA: Math.PI / 2 },    // СВ: основание южнее, подъём на север
    { x: -28, z: 22, stairA: -Math.PI / 2 },   // ЮЗ: основание севернее, подъём на юг
    { x: 28, z: 22, stairA: Math.PI },         // ЮВ: основание западнее, подъём на восток
  ] as { x: number; z: number; stairA: number }[],
  towerH: 7.7,           // до пола кабины (14 ступеней × 0.55)
  cabW: 3.2, cabH: 2.5,
  stairSteps: 14, stairRise: 0.55, stairRun: 0.46, // 14×0.55=7.7 — до пола кабины
  // корпус камер (южная половина, длинная ось X)
  blkX: 0, blkZ: 14, blkW: 26, blkD: 9, blkH: 3.7,
  cellsN: 5,            // по 5 камер с каждой стороны коридора
  // столовая (запад)
  cantX: -20, cantZ: 5, cantW: 9.5, cantD: 7, cantH: 3.3,
  // арсенал (восток) — железная дверь, фирменный лут
  armX: 21, armZ: 5, armW: 7.5, armD: 5.5, armH: 3.0,
  // КПП у ворот (внутри, к востоку от проёма)
  kppX: 7.5, kppZ: -21.5, kppW: 6, kppD: 4.5, kppH: 3.1,
}

// ------------------------------------------------------------
// v36 «КАРАУЛ»: точки станковых пулемётов НСВ-12,7 «УТЁС».
// 4 — на платформах вышек ИТК-9 (высокая тумба-пьедестал,
// ствол НАД парапетом), 2 — в мешочных гнездах базы «ЩИТ»
// (станок-тренога за мешками, ствол поверх бруствера 0.92).
// baseYaw — исходное наведение (выехал на «открытый» сектор).
// ------------------------------------------------------------
export interface TurretSpot {
  x: number; z: number
  /** высота ПОЛА (платформа вышки / земля) */
  y: number
  /** исходный азимут наведения (рад) */
  baseYaw: number
  /** вышка ИТК-9 (высокая тумба) или наземное гнездо (тренога) */
  onTower: boolean
}

export const TURRET_SPOTS: TurretSpot[] = [
  // 4 вышки: наведение «наружу от центра двора»
  ...PRISON.towers.map(tw => {
    const out = Math.hypot(tw.x, tw.z)
    return {
      x: PRISON.x + tw.x, z: PRISON.z + tw.z,
      y: PRISON.baseH + PRISON.towerH + 0.16,
      baseYaw: Math.atan2(-tw.x / out, -tw.z / out),
      onTower: true,
    }
  }),
  // база «ЩИТ» (60,-140): гнёзда за существующими мешками
  // стена A (30,-160) вдоль X — стрелок на 0.6 южнее (внутрь),
  // смотрит наружу (от центра базы, ~ССЗ)
  { x: 30, z: -159.4, y: 26, baseYaw: Math.atan2(0.83, 0.55), onTower: false },
  // стена B (85,-125) вдоль Z — стрелок на 0.6 западнее, смотрит на восток
  { x: 84.4, z: -125, y: 26, baseYaw: -Math.PI / 2, onTower: false },
]

// ------------------------------------------------------------
// v34 «ПОДКОП»: тайный ход ИТК-9. Разведка рельефа (v34_probe)
// показала: юг мыса — обрыв к воде уже в 78 м от плаца, восток —
// полка ~4.2 м с риском ошибки рельеф-меша на склоне. ВЫБРАН
// коридор строго на юг: от двора за корпусом камер (вход-шахта)
// под южной стеной периметра до колодца-выхода в поле — ВЕСЬ
// маршрут лежит в плоской зоне флаттена тюрьмы (рельеф ровно 9.0),
// потолок хода 5.3 держит ≥3.4 м «породы»: ошибки меша (~2 м на
// склонах) здесь физически невозможны. Выход — в 42 м за стеной,
// у самой кромки обрыва, под маскировочной сетью в кустах.
// Ось X = -64 (= локальный x -4 во дворе, за «мертвой зоной»
// вышек у южной стены корпуса камер).
// ------------------------------------------------------------
export const TUNNEL = {
  x: -64,               // ось хода (глобальный X)
  inZ: 641.5,           // центр входной шахты (двор, локальный z 21.5)
  outZ: 688,            // центр выходного колодца (локальный z 68 — 42 м за стеной)
  floorY: 3.0,          // отметка пола хода («дно»)
  clearW: 1.9,          // ширина хода в чистоте
  ceilClear: 2.3,       // высота хода в чистоте (потолок на 5.3)
  shaftHalfZ: 2.2,      // полуширина шахты по Z (4.4 м)
  tubeZ0: 643.7,        // устье хода от входной шахты
  tubeZ1: 685.8,        // устье хода к выходному колодцу
  rungs: 11, rise: 0.55, run: 0.3864, // трап 55°: 11×0.3864 = 4.25 — ПОЛНОЕ
                          // перекрытие проёма в проекции сверху
                          // (мембрана рельефа не просвечивает)
  ceilY: 5.5,           // верх потолочного меша (недоступен снаружи: рельеф 9)
  hatchCeil: 9.35,      // «пустота» шахт до крышки-настила
}

/** v34 «ПОДКОП»: (x,z) внутри подземного хода/шахт? → пол/потолок.
 *  Прямоугольники строго по осям — физика без ветвлений. */
export function tunnelAt(x: number, z: number): { floorY: number; ceilY: number } | null {
  const hx = TUNNEL.clearW / 2
  if (Math.abs(x - TUNNEL.x) > hx) return null
  const z0 = TUNNEL.inZ - TUNNEL.shaftHalfZ, z1 = TUNNEL.inZ + TUNNEL.shaftHalfZ
  const z2 = TUNNEL.outZ - TUNNEL.shaftHalfZ, z3 = TUNNEL.outZ + TUNNEL.shaftHalfZ
  if (z >= z0 && z <= z1) return { floorY: TUNNEL.floorY, ceilY: TUNNEL.hatchCeil }
  if (z >= TUNNEL.tubeZ0 && z <= TUNNEL.tubeZ1) return { floorY: TUNNEL.floorY, ceilY: TUNNEL.ceilY }
  if (z >= z2 && z <= z3) return { floorY: TUNNEL.floorY, ceilY: TUNNEL.hatchCeil }
  return null
}

/** v34 «ПОДКОП»: точка в «пустоте» хода (для пуль/болтов/ракет и
 *  LOS ботов): рельеф над ходом НЕ считается землёй для лучей,
 *  летящих внутри пустоты — иначе выстрел в тоннеле умирал бы на
 *  первом же шаге («под рельефом»). */
export function inTunnelVoid(x: number, y: number, z: number): boolean {
  const t = tunnelAt(x, z)
  return !!t && y > t.floorY - 0.6 && y < t.ceilY + 0.5
}

// ------------------------------------------------------------
// v39 «ПРЯМОТА»: БАШНЯ «АРТЕЗИАН» — водонапорная башня-великан
// на холме над восточной бухтой (юго-восточнее Лугового).
// v32 ставила тут церковь «Никольскую» — по репорту игрока
// («двери некорректные, убрать и на замену») снесена: геометрия
// храма (проходная колокольня + апсида + ограда погоста)
// держала пачку визуальных дефектов. На замену — ЧИСТАЯ
// геометрия: монолитный кирпичный ствол с арочным входом,
// бак-шатёр, обходная ГАЛЕРЕЯ-СНАЙПЕРСКАЯ (военный схрон,
// преемник тайника звонаря) и наружная лестница. Грунтовка от
// калитки к Луговому осталась (ARTESIAN_PATH).
// terrainHeight читает площадку через TOWNS_LAYOUT (flat 45);
// сама геометрия ниже — после блока тюрьмы.
// ------------------------------------------------------------
export const WATERTOWER = {
  x: -30, z: -360, baseH: 12,
  // СТВОЛ (кирпичный, полый: вход-арка с юга, внутри стояк)
  sW: 5.0, sD: 5.0, sH: 11.0, wallT: 0.4,
  doorW: 1.7, doorH: 2.6,
  // БАК + ШАТЁР + ШПИЛЬ (на перекрытии ствола)
  tankR: 2.35, tankH: 3.2, roofR: 2.75, roofH: 1.9, spireH: 1.3,
  // ГАЛЕРЕЯ-обход (квадратная, свес вокруг ствола) на верху ствола
  gHalf: 4.3, gH: 0.22,
  // наружная лестница (восточная стена, подъём с юга)
  stairSteps: 34, stairRise: 0.3235,   // 34 × 0.3235 ≈ 11.0 м
}

// v32/v39: путевые точки ГРУНТОВОЙ ДОРОЖКИ от башни к Луговому
// (извилистая тропа по сухому склону; деревья/кусты по ней не растут)
export const ARTESIAN_PATH: [number, number][] = [
  [-51, -360], [-84, -352], [-118, -328], [-148, -282], [-162, -226], [-172, -180],
]

// ------------------------------------------------------------
// v28 «ВЫСОТА»: канатная дорога «ЗАРЯ» — геометрия трассы.
// Нижняя станция — холм юго-западнее санатория (над бухтой),
// верхняя — юго-восточный край плато обсерватории. 664 м,
// 7 опор. Профиль рассчитан offline (скрипт design28f):
// низ кабины ≥10.2 м над лесом, ≥1.1 м над рельефом у станций,
// опоры ≥11 м от дорожных коридоров, кабина не задевает крыши
// санатория/обсерватории/фермы. Константы живут здесь:
// terrainHeight читает площадки станций, cablecar.ts (динамика
// кабин) импортирует их отсюда — зависимость однонаправленная.
// ------------------------------------------------------------
export const CABLECAR = {
  ax: 105, az: 245, aPadH: 9.2, aPadR: 20,    // нижняя станция
  bx: -105, bz: -385, bPadH: 16.5, bPadR: 20, // верхняя станция
  ropeH: 4.2,      // анкер каната над площадкой станции
  ropeOff: 1.75,   // полуразнос канатов (перпендикуляр трассе); v39: 1.5 → 1.75 — встречные кабины (ширина 1.9) разъезжаются с зазором 1.6 м
  cabDrop: 3.05,   // низ кабины ниже каната (подвес 1.15 + корпус 1.9)
  deckH: 1.05,     // палуба посадочной платформы над площадкой
  speed: 6.2,      // крейсерская скорость кабины, м/с
  speedStation: 1.4,
  stationZone: 16, // зона замедления от центра станции, м
  boardR: 3.4,     // радиус посадки в кабину, м
  cabinN: 6,       // всего кабин (по 3 на канат, встречные)
}
export const CABLE_LEN = Math.hypot(CABLECAR.bx - CABLECAR.ax, CABLECAR.bz - CABLECAR.az)

// опоры: седло на topY (d — проекция на ось, считается по месту)
export const CABLE_TOWERS: { x: number; z: number; topY: number; d: number }[] = [
  { x: 90.8, z: 202.3, topY: 33.5, d: 0 },
  { x: 59.1, z: 107.4, topY: 34.4, d: 0 },
  { x: 30.8, z: 22.3, topY: 39.1, d: 0 },   // v39: была (34.5,20.8) — 4 м ВОСТОЧНЕЕ оси: канаты шли мимо седла
  { x: -0.9, z: -72.8, topY: 41.5, d: 0 },
  { x: -32.6, z: -167.7, topY: 41.5, d: 0 },
  { x: -51.5, z: -224.6, topY: 33.9, d: 0 },
  { x: -83.2, z: -319.5, topY: 24.3, d: 0 },
]
const CABLE_UX = (CABLECAR.bx - CABLECAR.ax) / CABLE_LEN
const CABLE_UZ = (CABLECAR.bz - CABLECAR.az) / CABLE_LEN
const CABLE_PX = -CABLE_UZ, CABLE_PZ = CABLE_UX   // перпендикуляр
for (const t of CABLE_TOWERS) t.d = (t.x - CABLECAR.ax) * CABLE_UX + (t.z - CABLECAR.az) * CABLE_UZ

// опорные точки каната: станции + башни (по возрастанию d)
const ROPE_SUPPORTS: { d: number; y: number }[] = [
  { d: 0, y: CABLECAR.aPadH + CABLECAR.ropeH },
  ...CABLE_TOWERS.map(t => ({ d: t.d, y: t.topY })),
  { d: CABLE_LEN, y: CABLECAR.bPadH + CABLECAR.ropeH },
]
ROPE_SUPPORTS.sort((a, b) => a.d - b.d)

/** провис каната в пролёте (1.4% длины, но ≤3.2 м) */
function sagOf(span: number): number { return Math.min(3.2, span * 0.014) }

/**
 * разнос канатов: в пролёте ±1.75 м, у станций канаты сходятся
 * к шкивам (±0.55 м) — как на настоящих дорогах.
 * v39 «ПРЯМОТА»: полуразнос в пролёте поднят 1.5 → 1.75: при
 * ширине кабины 1.9 м встречные кабины разъезжаются с зазором
 * 1.6 м (симуляция 60 мин: встречи ТОЛЬКО на «полушаговых»
 * позициях d≈110/332/553, все ≥12 м от станций — у шкивов
 * кабины не встречаются, узкое схождение 0.55 безопасно и
 * скачок борта при обороте кабины всего 1.1 м).
 */
function ropeOffAt(d: number): number {
  const t = Math.min(d, CABLE_LEN - d)
  if (t >= 12) return CABLECAR.ropeOff
  const k = Math.max(0, (t - 1.5) / 10.5)
  const s = k * k * (3 - 2 * k) // smoothstep
  return 0.55 + (CABLECAR.ropeOff - 0.55) * s
}

/** высота каната над уровнем моря на дистанции d (пролёты-параболы) */
export function cableRopeY(d: number): number {
  if (d <= 0) return ROPE_SUPPORTS[0].y
  const n = ROPE_SUPPORTS.length
  if (d >= CABLE_LEN) return ROPE_SUPPORTS[n - 1].y
  for (let i = 0; i < n - 1; i++) {
    const a = ROPE_SUPPORTS[i], b = ROPE_SUPPORTS[i + 1]
    if (d >= a.d && d <= b.d) {
      const span = b.d - a.d
      const t = (d - a.d) / span
      return a.y + (b.y - a.y) * t - sagOf(span) * 4 * t * (1 - t)
    }
  }
  return ROPE_SUPPORTS[0].y
}

/** точка на канате: d — вдоль трассы (допустимо чуть за станции —
 * до шкивов), side −1/+1 — какой канат.
 * v39 «ПРЯМОТА» БАГФИКС: смещение применялось ТОЛЬКО к Z-координате
 * (CABLE_PZ*off) — у перпендикуляра (PX,PZ)=(0.949,−0.316) X-компонента
 * (доминирующая!) не применялась вовсе: фактический поперечный разнос
 * ветвей был ~0.3 м вместо 3 м — встречные кабины ехали СКВОЗЬ друг
 * друга (репорт игрока), канаты не лежали в седлах опор (±1.5 м).
 * Теперь смещение — полный перпендикуляр: и X, и Z. */
export function cablePoint(d: number, side: number, out?: THREE.Vector3): THREE.Vector3 {
  const o = out ?? new THREE.Vector3()
  const off = ropeOffAt(d) * side
  o.set(CABLECAR.ax + CABLE_UX * d + CABLE_PX * off, cableRopeY(d), CABLECAR.az + CABLE_UZ * d + CABLE_PZ * off)
  return o
}

/** кабина: точка пола (для игрока/коллайдера) */
export function cabinFloorAt(d: number, side: number, out?: THREE.Vector3): THREE.Vector3 {
  const o = cablePoint(d, side, out)
  o.y -= CABLECAR.cabDrop
  return o
}

// спираль-серпантин: полилиния (x, z, h) шагом ~2 м
const SPIRAL = (() => {
  const pts: number[] = []
  const PHI0 = 0, PHI1 = 2.8, R0 = 108, R1 = 68, H0 = 13.4, H1 = 3.4
  const N = 220
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const phi = PHI0 + (PHI1 - PHI0) * t
    const r = R0 + (R1 - R0) * t
    const h = H0 + (H1 - H0) * t
    pts.push(QUARRY.x + Math.cos(phi) * r, QUARRY.z + Math.sin(phi) * r, h)
  }
  return new Float32Array(pts)
})()

/** ближайшая точка серпантина: квадрат расстояния + высота дороги */
function spiralNearest(x: number, z: number): { d2: number; h: number } {
  let bd2 = Infinity, bh = 0
  for (let i = 0; i < SPIRAL.length; i += 3) {
    const dx = x - SPIRAL[i], dz = z - SPIRAL[i + 1]
    const d2 = dx * dx + dz * dz
    if (d2 < bd2) { bd2 = d2; bh = SPIRAL[i + 2] }
  }
  return { d2: bd2, h: bh }
}

const ss01 = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }

/** профиль высот карьера по радиусу (без серпантина).
 * Стены — полосы 4 м (~53°): читаются как уступы, но проходимы
 * пешком (шаг ≤ 0.65 на пробе 0.25 м) */
function quarryProfileAt(dq: number): number {
  const Q = QUARRY
  // стена 1: основание (b1R-2) на уровне уступа 1 → верх (b1R+2) на берме
  if (dq >= Q.b1R + 2) return Q.rimH
  if (dq >= Q.b1R - 2) return Q.b1H + (Q.rimH - Q.b1H) * ss01((dq - (Q.b1R - 2)) / 4)
  // стена 2: основание (b2R-2) на уровне уступа 2 → верх (b2R+2) на уступе 1
  if (dq >= Q.b2R + 2) return Q.b1H
  if (dq >= Q.b2R - 2) return Q.b2H + (Q.b1H - Q.b2H) * ss01((dq - (Q.b2R - 2)) / 4)
  // берег озера и подводный откос к дну (13 м, ~44°)
  if (dq >= Q.poolR) return Q.b2H
  if (dq >= Q.poolR - 13) return Q.floorH + (Q.b2H - Q.floorH) * ss01((dq - (Q.poolR - 13)) / 13)
  return Q.floorH
}

/** v24 «ГЛУБИНА»: окраска карьера — голая порода вместо травы.
 * Возвращает [r,g,b] 0..255 или null (вне карьера — обычная земля).
 * Серпантин — гравий; СТЕНЫ уступов — тёмный скальник (тень забоя);
 * бермы — бурая порода СТРАТАМИ (полосы каждые 4 м — читаются
 * террасы); берег — песок; у кромки плавный выход в зелень */
export function quarryTint(x: number, z: number): [number, number, number] | null {
  const dq = Math.hypot(x - QUARRY.x, z - QUARRY.z)
  if (dq > QUARRY.rimR + 20) return null
  const sp = spiralNearest(x, z)
  if (sp.d2 < 4.6 * 4.6) return [122, 116, 106] // гравий серпантина
  // стены — тёмные (забой в тени)
  if (Math.abs(dq - QUARRY.b1R) < 2.6 || Math.abs(dq - QUARRY.b2R) < 2.6) {
    const n = noise2D(x * 0.09 + 900, z * 0.09 + 900)
    return [104 + n * 10, 99 + n * 9, 92 + n * 8]
  }
  if (Math.abs(dq - QUARRY.poolR) < 5) return [186, 168, 122] // песок берега
  // бермы/уступы — стратами: полоса каждые 4 м радиуса
  const n = noise2D(x * 0.06 + 900, z * 0.06 + 900)
  const band = Math.floor(dq / 4) % 2 === 0
  let base: [number, number, number] = band ? [146, 121, 89] : [131, 108, 80]
  if (n > 0.3) base = [base[0] + 8, base[1] + 7, base[2] + 6]
  if (dq > QUARRY.rimR) {
    const k = Math.min(1, (dq - QUARRY.rimR) / 20)
    return [base[0] + (93 - base[0]) * k, base[1] + (118 - base[1]) * k, base[2] + (66 - base[2]) * k]
  }
  return base
}

// Дорожная сеть (индексы TOWNS_LAYOUT)
export const ROAD_LINKS: [number, number][] = [
  [0, 4], [1, 4], [2, 4], [3, 4], [5, 4], [6, 4], [7, 4],
  [8, 1], [9, 2], [9, 3], [10, 1], [7, 8], [11, 4],
  [12, 9], // v17: Р-14 Аэродром «Берёза» — Порт «Затон»
  [13, 7], // v21: Р-15 Луговое — Маяк «Румб» (сухая трасса через холмы)
  [14, 4], // v22: Р-16 Разъезд «Полдень» — Центральный (мост над бухтой)
  [16, 10], // v25: Р-17 Обсерватория «ЗЕНИТ» — Руины «Старый Форт»
  [17, 5], // v26: Р-18 Санаторий «СОСНОВЫЙ» — Ферма «Заречье» (спуск с холма к бухте)
  [18, 10], // v30: Р-19 Ветропарк «СЕВЕРНЫЙ» — Руины «Старый Форт» (вдоль северного берега)
  [19, 14], // v31: Р-20 Тюрьма «ЮЖНАЯ» — Разъезд «ПОЛДЕНЬ» (гребень южного мыса, по суше)
]

export function isWater(x: number, z: number): boolean {
  return terrainHeight(x, z) <= 0.15
}

// ------------------------------------------------------------
// v41 «УЛИЦЫ»: геометрия ПОЛОТЕН для запрета застройки.
// Репорт игрока: «трассы некоторые идут через здание» — до v41
// здания проверялись только друг против друга, и 15 домов стояли
// прямо на асфальте (Луговое ×2, Порт ×2, Руины, Центральный ×3,
// Пилорама ×2, Дубки, Приморск, база «Щит», ангар карьера).
// Асфальт — прямые «центр→центр» (полотно ±3.5 м), грунтовка
// карьера — лента 8.5 м по сглаженному сплайну, тропа к башне —
// без полотна, для неё только «пятачок» 1.6 м
// ------------------------------------------------------------
export const ROAD_AXES: { ax: number; az: number; bx: number; bz: number; hw: number }[] = [
  ...ROAD_LINKS.map(([ai, bi]) => ({
    ax: TOWNS_LAYOUT[ai].x, az: TOWNS_LAYOUT[ai].z,
    bx: TOWNS_LAYOUT[bi].x, bz: TOWNS_LAYOUT[bi].z, hw: 3.5,
  })),
  ...DIRT_ROAD_PTS.slice(0, -1).map((p, i) => ({
    ax: p[0], az: p[1], bx: DIRT_ROAD_PTS[i + 1][0], bz: DIRT_ROAD_PTS[i + 1][1], hw: 4.25,
  })),
  ...ARTESIAN_PATH.slice(0, -1).map((p, i) => ({
    ax: p[0], az: p[1], bx: ARTESIAN_PATH[i + 1][0], bz: ARTESIAN_PATH[i + 1][1], hw: 1.6,
  })),
]

/** расстояние точка→отрезок в плане */
function distToSeg2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax, abz = bz - az
  const L2 = abx * abx + abz * abz || 1e-9
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / L2))
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t))
}

/** v41: пересекает ли СЛЕД здания (AABB, rot=0) коридор полотна
 *  с запасом margin (быстрый отсев по центру + точная проверка
 *  периметра следа — диагональные дороги у углов) */
export function buildingOnRoad(cx: number, cz: number, w: number, d: number, margin: number): boolean {
  const hw = w / 2, hd = d / 2
  // отсев по центру: точка следа не дальше полудиагонали от центра
  // (не max(w,d)/2 — диагональная дорога у угла давала пропуск)
  const halfDiag = Math.hypot(hw, hd)
  for (const r of ROAD_AXES) {
    if (distToSeg2D(cx, cz, r.ax, r.az, r.bx, r.bz) >= r.hw + halfDiag + margin) continue
    const edges: [number, number, number, number][] = [
      [cx - hw, cz - hd, cx + hw, cz - hd], [cx - hw, cz + hd, cx + hw, cz + hd],
      [cx - hw, cz - hd, cx - hw, cz + hd], [cx + hw, cz - hd, cx + hw, cz + hd],
    ]
    for (const [x0, z0, x1, z1] of edges) {
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5))
      for (let i = 0; i <= n; i++) {
        const px = x0 + (x1 - x0) * i / n, pz = z0 + (z1 - z0) * i / n
        if (distToSeg2D(px, pz, r.ax, r.az, r.bx, r.bz) < r.hw + margin) return true
      }
    }
  }
  return false
}

/** v41: «пятна» хуторов — ровные площадки под дворами хуторов.
 *  Объявлена ЗДЕСЬ (до инициализации ROAD_PTS, которая зовёт
 *  terrainHeight, а та читает этот массив) — заполняется ниже,
 *  ПОСЛЕ ROAD_PTS (позиции хуторов считаются по рельефу с уже
 *  вырезанными дорогами; во время расчёта массив пуст — ни
 *  рекурсии, ни TDZ) */
export const HAMLET_PADS: { x: number; z: number; hw: number; hd: number; h: number }[] = []

// ------------------------------------------------------------
// v27 «СЕРПАНТИН»: инициализация профилей трасс (выемки/насыпи).
// Для каждой связи ROAD_LINKS: сэмплы рельефа вдоль оси каждые
// 3.5 м, каппинг уклона 28% (итеративные проходы вперёд/назад —
// только СРЕЗКА вершин, впадины остаются — дорога идёт по дну),
// точки СУХИХ участков → ROAD_PTS + сетка 40 м. Вода не трогается:
// мосты остаются мостами, берег не «заезжает» в море. terrainHeight
// в это время ещё не видит ROAD_PTS (null) — рекурсии нет
// v39 «ПРЯМОТА»: сюда же карвируется ГРУНТОВКА КАРЬЕРА (сглаженный
// Катмуллом-Ромом путь): раньше шла по буграм нетеррасированного
// рельефа — 22% полотна пробивалось буграми до 3.6 м
// («асфальт сколотый» из репорта игрока)
// ------------------------------------------------------------
{
  const STEP = 3.5
  const MAXG = 0.28 * STEP
  const pts: number[] = []
  /** карвинка одного полилинейного маршрута (ось → сглаженный профиль).
   * fixedCap=true — каппинг фикс. шагом (бит-в-бит как v27 для трасс);
   * false — каппинг масштабируется длиной сегмента (ровномерные
   * сэмплы грунтовки от getSpacedPoints) */
  function carvePolyline(ax: number[], az: number[], fixedCap: boolean) {
    const n = ax.length - 1
    if (n < 1) return
    const raw: number[] = []
    const dry: boolean[] = []
    for (let i = 0; i <= n; i++) {
      const h = terrainHeight(ax[i], az[i])
      raw.push(h)
      dry.push(h > 0.5)
    }
    const capped = raw.slice()
    const capAt = (i: number, j: number) => fixedCap ? MAXG : MAXG * (Math.hypot(ax[j] - ax[i], az[j] - az[i]) / STEP)
    for (let iter = 0; iter < 60; iter++) {
      let changed = false
      for (let i = 1; i <= n; i++) {
        if (!dry[i] || !dry[i - 1]) continue
        if (capped[i] - capped[i - 1] > capAt(i - 1, i)) { capped[i] = capped[i - 1] + capAt(i - 1, i); changed = true }
      }
      for (let i = n - 1; i >= 0; i--) {
        if (!dry[i] || !dry[i + 1]) continue
        if (capped[i] - capped[i + 1] > capAt(i, i + 1)) { capped[i] = capped[i + 1] + capAt(i, i + 1); changed = true }
      }
      if (!changed) break
    }
    for (let i = 0; i < n; i++) {
      for (let s = 0; s < 4; s++) {
        const j = i + s / 4
        const hr = raw[i] + (raw[i + 1] - raw[i]) * (s / 4)
        if (hr <= 0.5) continue
        const hc = Math.max(0.55, capped[i] + (capped[i + 1] - capped[i]) * (s / 4))
        pts.push(ax[i] + (ax[i + 1] - ax[i]) * (s / 4), az[i] + (az[i + 1] - az[i]) * (s / 4), hc)
      }
    }
    if (raw[n] > 0.5) pts.push(ax[n], az[n], Math.max(0.55, capped[n]))
  }
  for (const [ai, bi] of ROAD_LINKS) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const n = Math.max(2, Math.ceil(len / STEP))
    const ux = (b.x - a.x) / n, uz = (b.z - a.z) / n
    const ax: number[] = [], az: number[] = []
    for (let i = 0; i <= n; i++) { ax.push(a.x + ux * i); az.push(a.z + uz * i) }
    carvePolyline(ax, az, true)
  }
  // v39: грунтовка карьера — по СУХОМУ ГРЕБНЮ x≈−350 (13-14 м) от
  // ровного участка Р-7 у (−355,85) до площадки карьера. Путь v24
  // нырял в залив (точка (−310,20) в ВОДЕ, глубина до −7.3 м),
  // а первый обход v39 цеплял выемку Р-7 у (−330,50) — гребень
  // решает всё: почти нулевой профиль, весь по суше
  {
    const curve = new THREE.CatmullRomCurve3(
      DIRT_ROAD_PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3)
    const n = Math.max(8, Math.ceil(curve.getLength() / STEP))
    // v39: в 10 м от оси серпантина точки карвинга НЕ излучаем —
    // террасу въезда держит спираль; 10 м > радиуса бленда 8.5 м,
    // коридор грунтовки не задирает её полотно
    const sp = curve.getSpacedPoints(n).filter(p => spiralNearest(p.x, p.z).d2 > 100)
    carvePolyline(sp.map(p => p.x), sp.map(p => p.z), false)
  }
  ROAD_PTS = new Float32Array(pts)
  for (let k = 0; k < ROAD_PTS.length; k += 3) {
    const cx = Math.floor(ROAD_PTS[k] / ROAD_CELL) + 20
    const cz = Math.floor(ROAD_PTS[k + 1] / ROAD_CELL) + 20
    const key = cx * 41 + cz
    let cell = ROAD_GRID.get(key)
    if (!cell) { cell = []; ROAD_GRID.set(key, cell) }
    cell.push(k / 3)
  }
}

// направление на солнце (согласовано с DirectionalLight)
export const SUN_DIR = new THREE.Vector3(300, 500, 200).normalize()

// ------------------------------------------------------------
// Города: детерминированная раскладка зданий
// ------------------------------------------------------------
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ------------------------------------------------------------
// v41 «УЛИЦЫ»: придорожные хутора. Блок жил в buildWorld — вынесен
// на уровень модуля, чтобы (1) при инициализации модуля собрать
// «пятна»-площадки для terrainHeight (дом больше не «проваливается»
// в склон: репорт игрока «дом вообще провален» — на хуторах у
// (−110,−549) стены уходили в землю на 1+ м), (2) buildWorld
// строил дома по ТОМУ ЖЕ детерминированному списку. Проверка
// «не на полотне» — по СЛЕДУ дома (прежней «центр < 7 м» было
// мало: край дома ложился на асфальт)
// ------------------------------------------------------------
export interface HamletSpot {
  x: number; z: number; w: number; d: number; h: number
  type: BuildingType; doorSide: 0 | 1 | 2 | 3; shed: boolean
}
/** точная реплика onRoadOrTown(x, z, 0) из buildWorld (там она в
 *  скоупе функции — здесь те же данные на уровне модуля) */
function hamletOnRoadOrTown(x: number, z: number): boolean {
  for (const t of TOWNS_LAYOUT) {
    if (Math.hypot(x - t.x, z - t.z) < t.radius) return true
  }
  if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 4) return true
  if (x > 176 && x < 226 && z > 176 && z < 214) return true
  {
    const rx = x - CABLECAR.ax, rz = z - CABLECAR.az
    const s = rx * CABLE_UX + rz * CABLE_UZ
    if (s > -10 && s < CABLE_LEN + 10 && Math.abs(-rx * CABLE_UZ + rz * CABLE_UX) < 9) return true
    if (Math.hypot(rx, rz) < CABLECAR.aPadR + 14) return true
    if (Math.hypot(x - CABLECAR.bx, z - CABLECAR.bz) < CABLECAR.bPadR + 14) return true
  }
  for (const r of ROAD_AXES) {
    if (r.hw > 2 && distToSeg2D(x, z, r.ax, r.az, r.bx, r.bz) < 7) return true
  }
  if (Math.abs(x - 655) < 24 && Math.abs(z + 80) < 98) return true // ВПП (onRunwayPad)
  for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
    if (distToSeg2D(x, z, ARTESIAN_PATH[s][0], ARTESIAN_PATH[s][1], ARTESIAN_PATH[s + 1][0], ARTESIAN_PATH[s + 1][1]) < 5) return true
  }
  return false
}
function hamletSpots(): HamletSpot[] {
  const rand3 = mulberry32(9090)
  const out: HamletSpot[] = []
  let placedLone = 0
  let guardLone = 0
  while (placedLone < 10 && guardLone < 400) {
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
    if (hamletOnRoadOrTown(x, z)) continue
    const slope = Math.max(
      Math.abs(terrainHeight(x + 4, z) - y0), Math.abs(terrainHeight(x - 4, z) - y0),
      Math.abs(terrainHeight(x, z + 4) - y0), Math.abs(terrainHeight(x, z - 4) - y0),
    )
    if (slope > 1.1) continue
    const type: BuildingType = rand3() < 0.55 ? 'shed' : rand3() < 0.75 ? 'house' : 'barn'
    const w = type === 'house' ? 6.5 + rand3() * 2 : type === 'barn' ? 8 + rand3() * 2 : 3.8 + rand3()
    const d = type === 'house' ? 5.5 + rand3() * 1.5 : type === 'barn' ? 6.5 : 3.2 + rand3()
    // v41: СЛЕД дома не заходит в зону гашения «пятна» у дороги
    // (край следа ≥6.1 м от оси — под домом пятно гасится полностью,
    // дом стоит на ровной площадке; хутор остаётся «при дороге»)
    if (buildingOnRoad(x, z, w, d, 2.6)) continue
    const h = type === 'house' ? 3.4 : type === 'barn' ? 4.6 : 2.6
    const doorSide = Math.floor(rand3() * 4) as 0 | 1 | 2 | 3
    const shed = type === 'house' && rand3() < 0.6
    out.push({ x, z, w, d, h, type, doorSide, shed })
    placedLone++
  }
  return out
}
/** «пятна» хуторов: заполнение (см. объявление выше) — после
 *  инициализации ROAD_PTS */
for (const hm of hamletSpots()) {
  HAMLET_PADS.push({
    x: hm.x, z: hm.z,
    hw: Math.max(hm.w / 2 + 2.5, hm.shed ? 11.5 : 0),
    hd: Math.max(hm.d / 2 + 2.5, hm.shed ? 9.2 : 0),
    h: terrainHeight(hm.x, hm.z),
  })
}

// детерминированный 0..1 от координат (для мелких деталей зданий)
function rand01(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}

function pickType(kind: TownKind, rand: () => number): BuildingType {
  const r = rand()
  switch (kind) {
    case 'military': return r < 0.45 ? 'warehouse' : r < 0.75 ? 'twostory' : 'shed'
    case 'airstrip': return r < 0.6 ? 'warehouse' : 'shed'
    case 'port': return r < 0.55 ? 'warehouse' : 'house'
    case 'ruins': return r < 0.7 ? 'ruin' : 'shed'
    case 'sawmill': return r < 0.5 ? 'warehouse' : r < 0.8 ? 'shed' : 'house'
    case 'farm': return r < 0.35 ? 'barn' : r < 0.6 ? 'house' : 'shed'
    case 'radio': return r < 0.5 ? 'warehouse' : r < 0.8 ? 'shed' : 'twostory'
    // v22: разъезд — вокзальный домик, сарай-депо, амбар
    case 'railway': return r < 0.45 ? 'house' : r < 0.8 ? 'shed' : 'barn'
    // v24: карьер — бытовки/склад ГСМ (ставятся вручную в buildWorld)
    case 'quarry': return r < 0.6 ? 'shed' : 'warehouse'
    // v25: обсерватория — лабораторный корпус/домик (ставятся вручную)
    case 'observatory': return r < 0.5 ? 'house' : r < 0.8 ? 'shed' : 'warehouse'
    // v26: санаторий — дачи и кладовая (ставятся вручную)
    case 'sanatorium': return r < 0.7 ? 'house' : 'shed'
    // v30: ветропарк — мастерская/склад (ставятся вручную в buildWorld)
    case 'windfarm': return r < 0.6 ? 'shed' : 'warehouse'
    case 'prison': return 'shed' // v31 «ЗАСОВ» (buildingCount 0 — вручную)
    case 'town': return r < 0.28 ? 'house' : r < 0.52 ? 'twostory' : r < 0.76 ? 'townhouse' : r < 0.9 ? 'warehouse' : 'shed'
    default: return r < 0.6 ? 'house' : r < 0.75 ? 'shed' : r < 0.9 ? 'barn' : 'twostory'
  }
}

export function generateTowns(): Town[] {
  const towns: Town[] = []
  let seed = 1234
  for (const layout of TOWNS_LAYOUT) {
    const rand = mulberry32(seed++)
    const buildings: Building[] = []
    const placed: { x: number; z: number; r: number }[] = []
    let attempts = 0
    while (buildings.length < layout.buildingCount && attempts < 400) {
      attempts++
      const ang = rand() * Math.PI * 2
      const type = pickType(layout.kind, rand)
      let w: number, d: number, h: number
      switch (type) {
        case 'warehouse': w = 14 + rand() * 5; d = 10 + rand() * 3; h = 5.6; break
        case 'twostory': w = 9 + rand() * 3; d = 8 + rand() * 2; h = 6.4; break
        case 'townhouse': w = 8.5 + rand() * 2; d = 7 + rand() * 2; h = 6.6; break
        case 'barn': w = 9 + rand() * 2; d = 7 + rand() * 1.5; h = 4.6; break
        case 'shed': w = 3.6 + rand() * 1; d = 3 + rand() * 1; h = 2.6; break
        case 'ruin': w = 6 + rand() * 2; d = 6 + rand() * 2; h = 2.2; break
        default: w = 7 + rand() * 5; d = 6 + rand() * 3; h = 3.4 + rand() * 0.4
      }
      // v41 «УЛИЦЫ»: след здания ЦЕЛИКОМ в полностью плоском круге
      // города (радиус) — раньше вылетал за кромку на бленд-склон:
      // склад Пилорамы «парил» нижним краем на 1.4 м (репорт:
      // «дом вообще провален» — тот же класс дефекта наоборот)
      const halfDiag = Math.hypot(w, d) / 2
      const dist = 18 + rand() * Math.max(6, layout.radius - 22 - halfDiag)
      const bx = layout.x + Math.cos(ang) * dist
      const bz = layout.z + Math.sin(ang) * dist
      // не пересекается ли
      let ok = true
      for (const p of placed) {
        if (Math.hypot(p.x - bx, p.z - bz) < p.r + Math.max(w, d) + 4) { ok = false; break }
      }
      if (!ok) continue
      // разнообразие застройки: часть зданий «поворачиваем» (транспонируем
      // габариты — конёк крыши и дверь оказываются на другой стороне)
      const transpose = rand() < 0.45
      // v41 «УЛИЦЫ» БАГФИКС «трасса сквозь дом»: след здания не
      // заходит на полотно (асфальт ±3.5 + запас 0.8; грунтовка
      // ±4.25). До v41 проверялось только дом-дом — 15 домов
      // стояли прямо на асфальте: Луговое ×2, Порт ×2, Руины,
      // Центральный ×3, Пилорама ×2, Дубки, Приморск, база «Щит»
      // (репорт игрока: «трассы некоторые идут через здание»)
      if (buildingOnRoad(bx, bz, transpose ? d : w, transpose ? w : d, 0.8)) continue
      // v41: посадка только на локально ровном месте. Круги городов
      // конфликтуют (юг Порта накрывает плато Аэродрома 12 м при
      // базовой 6 м) — склады на стыке «висели»/«проваливались»
      // на 1.6–4.3 м. Кольцо следа+3 м не должно отходить от baseY
      // больше 0.8 м (заодно не строим у кромок дорожных выемок)
      {
        const rr = Math.hypot(w, d) / 2 + 3
        const yb = terrainHeight(bx, bz)
        let dev = 0
        for (let q = 0; q < 12; q++) {
          const aa = (q / 12) * Math.PI * 2
          dev = Math.max(dev, Math.abs(terrainHeight(bx + Math.cos(aa) * rr, bz + Math.sin(aa) * rr) - yb))
        }
        if (dev > 0.8) continue
      }
      placed.push({ x: bx, z: bz, r: Math.max(w, d) })
      buildings.push({
        cx: bx, cz: bz,
        w: transpose ? d : w,
        d: transpose ? w : d,
        h,
        rot: 0,
        doorSide: Math.floor(rand() * 4) as 0 | 1 | 2 | 3,
        type,
      })
    }
    towns.push({ name: layout.name, x: layout.x, z: layout.z, radius: layout.radius, tier: layout.tier, kind: layout.kind, buildings })
  }
  // v22 «ПОЛДЕНЬ»: у разъезда здания не должны попадать в полотно
  // узкоколейки / под водокачку / на дрезину — пропсы станции
  // ставятся вручную в buildWorld. Фильтр ЗДЕСЬ, чтобы generateTowns
  // (её зовёт и renderMinimap) и мир были согласованы
  {
    const st = towns.find(t => t.kind === 'railway')
    if (st) {
      const ex = 92, ez = 283
      const rlen = Math.hypot(ex - st.x, ez - st.z)
      const ux = (ex - st.x) / rlen, uz = (ez - st.z) / rlen
      st.buildings = st.buildings.filter(b => {
        const dx = b.cx - st.x, dz = b.cz - st.z
        const s = dx * ux + dz * uz
        const p = -dx * uz + dz * ux
        const half = Math.max(b.w, b.d) / 2
        if (s > -6 && s < rlen - 2 && Math.abs(p) < 7 + half) return false
        if (Math.hypot(b.cx - (st.x + 16), b.cz - (st.z - 20)) < 9 + half) return false
        if (Math.hypot(b.cx - (st.x + 21.5), b.cz - (st.z - 16.5)) < 5 + half) return false
        return true
      })
    }
  }
  // v24 «ГЛУБИНА»: карьер — здания ФИКСИРОВАННО на северо-восточной
  // берме (бытовка-контора + ангар-ремонтник + склад ГСМ).
  // Внутри generateTowns — чтобы миникарта и мир были согласованы,
  // а цикл сборки зданий в buildWorld поднял их с дверями и лутом
  {
    const q = towns.find(t => t.kind === 'quarry')
    if (q) {
      q.buildings.length = 0
      const addB = (dx: number, dz: number, w: number, d: number, h: number, type: BuildingType, doorSide: 0 | 1 | 2 | 3) => {
        q.buildings.push({ cx: QUARRY.x + dx, cz: QUARRY.z + dz, w, d, h, rot: 0, doorSide, type })
      }
      // всё на верхней берме (r≈105..110, сектор φ≈-0.5..-0.9 — рядом со съездом,
      // но вне спирального серпантина). v41: ангар сдвинут с (67,−84.4) на
      // (67,−90.4) — Р-15 Маяк→Луговое проходила вплотную к старому следу
      // (край в 3.5 м от оси); теперь клиренс следа 9.5 м, всё на берме 13.5
      addB(95.5, -52.7, 7.5, 6, 3.4, 'house', 1)      // бытовка-контора
      addB(67, -90.4, 13, 9.5, 5.6, 'warehouse', 1)  // ангар-ремонтник
      addB(89.6, -67.4, 4, 3.4, 2.6, 'shed', 2)      // склад ГСМ
    }
  }
  // v25 «ЗЕНИТ»: обсерватория — здания фиксированно вокруг купола:
  // лабораторный корпус (2 этажа), домик смотрителя, кладовая.
  // Купол/астрограф/площадка/лестница — вручную в buildWorld
  {
    const o = towns.find(t => t.kind === 'observatory')
    if (o) {
      o.buildings.length = 0
      const addB = (dx: number, dz: number, w: number, d: number, h: number, type: BuildingType, doorSide: 0 | 1 | 2 | 3) => {
        o.buildings.push({ cx: o.x + dx, cz: o.z + dz, w, d, h, rot: 0, doorSide, type })
      }
      addB(-17, 18, 12, 9, 6.4, 'twostory', 0)  // лабораторный корпус (дверь к куполу)
      addB(22, 12, 7, 6, 3.4, 'house', 3)       // домик смотрителя
      addB(6, 26, 4, 3.4, 2.6, 'shed', 0)       // кладовая
    }
  }
  // v26 «СОСНА»: санаторий — 3 дачи-коттеджа на площадке и
  // кладовая-гардероб. Главный корпус/пирс/беседка/фонтан —
  // вручную в buildWorld (двери дач — к променаду/двору)
  {
    const s = towns.find(t => t.kind === 'sanatorium')
    if (s) {
      s.buildings.length = 0
      const addB = (dx: number, dz: number, w: number, d: number, h: number, type: BuildingType, doorSide: 0 | 1 | 2 | 3) => {
        s.buildings.push({ cx: s.x + dx, cz: s.z + dz, w, d, h, rot: 0, doorSide, type })
      }
      addB(15, -34, 8, 7, 3.4, 'house', 1)     // дача «Северная» (дверь к корпусу; вне трассы Р-4!)
      // v41: дача «Западная» с (−35,13) → (−33,12): старая позиция
      // кольцом следа выходила за плоский круг площадки (западная
      // стена врастала в склон на 2 м); новая — внутри круга, вне
      // зоны служебной лестницы (x≥116) и в 11 м от оси Р-18
      addB(-33, 12, 8, 7, 3.4, 'house', 1)     // дача «Западная» (дверь к двору)
      addB(-25, -24, 7.5, 6.5, 3.4, 'house', 1)// дача «Лесная» (дверь к корпусу)
      addB(21, 17, 4.5, 3.5, 2.6, 'shed', 2)   // гардероб-кладовая (юго-восток площадки, дверь к югу)
    }
  }
  return towns
}

// ------------------------------------------------------------
// Построение сцены
// ------------------------------------------------------------
export interface WorldData {
  colliders: Collider[]
  lootSpots: LootSpot[]
  towns: Town[]
  /** v16 «ЗАПРАВКА»: точки взрывных бочек (у складов и АЗС) */
  barrelSpots: { x: number; z: number }[]
  minimapImage: HTMLCanvasElement
  terrainMesh: THREE.Mesh
  waterMesh: THREE.Mesh
  waterUniforms: { uTime: { value: number }; uSkyTint: { value: THREE.Color } }
  skyMesh: THREE.Mesh
  sunGroup: THREE.Group
  skyUniforms: { topColor: { value: THREE.Color }; bottomColor: { value: THREE.Color } }
  roads: THREE.Group
  clouds: THREE.Group
  /** v17 «БЕРЁЗА»: стаи чаек — живой фон у побережий (кружат) */
  birds: THREE.Group[]
  /** v21 «РУМБ»: вращающиеся лучи маяка (анимация в game.ts) */
  beacons: THREE.Group[]
  /** v30 «ВЕТЕР»: вращающиеся роторы турбин (userData.spin, рад/с) */
  turbines: THREE.Group[]
  /** v32 «БЛАГОВЕСТ»: прожекторы тюремных вышек — включаются
   * в сумерках, лучи качаются по двору (анимация в game.ts) */
  searchlights: SearchLight[]
  /** v36 «КАРАУЛ»: станковые «УТЁСЫ» — наведение по взгляду
   * стрелка (анимация в game.ts), точки в TURRET_SPOTS */
  turrets: TurretVisual[]
  /** v33 «НОЧНАЯ СМЕНА»: звёзды на купола — проявляются с ночи
   * (opacity = nightK, позиция следует за камерой) */
  stars: THREE.Points
  starsMat: THREE.PointsMaterial
  /** v33: полоса Млечного Пути — ОТДЕЛЬНЫЙ Points (крупнее/плотнее) */
  milky: THREE.Points
  milkyMat: THREE.PointsMaterial
  /** v33: луна — бледный диск с гало и «морями»; материалы с
   * userData.baseOpacity — полная яркость в ночь */
  moonGroup: THREE.Group
  moonMats: THREE.MeshBasicMaterial[]
  /** v33: светильники уличных фонарей — emissive разгорается
   * тёплым «натриевым» светом ночью (палитра в game.ts) */
  lampGlowMats: THREE.MeshLambertMaterial[]
  /** v33: аддитивные лучи маяка — ярче в темноте */
  beaconMats: THREE.MeshBasicMaterial[]
  /** v33 «НОЧНАЯ СМЕНА»: координаты уличных фонарей (головка на
   * +5.2 м — подсветка разгорается ночью; для тестов/снимков) */
  lampSpots: { x: number; z: number; y: number }[]
  /** v33: аддитивные пятна «натриевого» света под фонарями
   * (разгораются вместе с головками; один материал на все) */
  lampPoolMat: THREE.MeshBasicMaterial
  /** Слитая статика мира (для очистки) */
  staticMeshes: THREE.Mesh[]
}

/** v32 «БЛАГОВЕВОСТ»: прожектор вышки тюрьмы — луч-конус + пятно
 * на земле в одной группе (вращение = «прочёсывание» двора) */
export interface SearchLight {
  group: THREE.Group
  baseAng: number
  speed: number
  phase: number
  beamMat: THREE.MeshBasicMaterial
  spotMat: THREE.MeshBasicMaterial
}

/** v36 «КАРАУЛ»: станковый «УТЁС». head вращается по азимуту,
 * inner — вертикальная наводка (game.ts повторяет взгляд стрелка);
 * точка дула в локальных координатах inner — для вспышки/дыма */
export interface TurretVisual {
  head: THREE.Group
  inner: THREE.Group
  muzzle: THREE.Vector3
}

export type WorldQuality = 'low' | 'high' | 'ultra'

// ------------------------------------------------------------
// ОПТИМИЗАЦИЯ ФПС: статический батчинг.
// Все статичные меши мира (здания, пропы, дороги, заборы...)
// складываются в staticRoot, а в конце сборки СКЛЕИВАЮТСЯ в
// несколько больших мешей: группировка по материалу ×
// пространственному чанку 320×320 м. Итог: вместо ~5000
// отдельных draw calls — ~100-200 слитых, и frustum culling
// продолжает работать по чанкам.
// ------------------------------------------------------------

// общий кэш материалов по цвету (чтобы не плодить сотни
// почти одинаковых Lambert-материалов — они ломают батчинг)
const _lamCache = new Map<string, THREE.Material>()
function lam(color: number, opts: { emissive?: number; basic?: boolean; transparent?: boolean; opacity?: number; side?: THREE.Side } = {}): THREE.Material {
  const key = `${opts.basic ? 'B' : 'L'}|${color}|${opts.emissive ?? 0}|${opts.transparent ? 1 : 0}|${opts.opacity ?? 1}|${opts.side ?? 0}`
  let m = _lamCache.get(key)
  if (!m) {
    // передаём только заданные параметры — THREE ругается на undefined
    if (opts.basic) {
      const p: THREE.MeshBasicMaterialParameters = { color }
      if (opts.transparent !== undefined) p.transparent = opts.transparent
      if (opts.opacity !== undefined) p.opacity = opts.opacity
      if (opts.side !== undefined) p.side = opts.side
      m = new THREE.MeshBasicMaterial(p)
    } else {
      const p: THREE.MeshLambertMaterialParameters = { color }
      if (opts.emissive !== undefined) p.emissive = opts.emissive
      if (opts.transparent !== undefined) p.transparent = opts.transparent
      if (opts.opacity !== undefined) p.opacity = opts.opacity
      if (opts.side !== undefined) p.side = opts.side
      m = new THREE.MeshLambertMaterial(p)
    }
    _lamCache.set(key, m)
  }
  return m
}

// ------------------------------------------------------------
// v40 «ЗАБОР»: планировщик заборов «по земле» (чистая геометрия —
// юнит-тесты гоняют инварианты без THREE-сцены).
// Репорт игрока: «есть заборы и там очень плачевная история».
// Аудит (scripts/fence_audit.ts) подтвердил: старые заборы ставились
// по высоте ЦЕНТРА сегмента — на косогорах полотно висело или тонуло
// (ступени между соседями до 5.38 м на ферме, 2.21 м на базе,
// перепад внутри сегмента до 2.77 м), ферма вообще шла БЕЗ СТОЛБОВ —
// тонкие рейки в воздухе. Теперь:
//  • узлы по периметру + адаптивное подразбиение на косогорах
//    (ошибка хорды ≤ 0.22 м — замеры кривизны, scripts/fence_curv.ts);
//  • полотно НАКЛОНЕНО вдоль склона (направление 3D-хорды), низ
//    заглублён в грунт (bury) — «дневного света» под забором нет;
//  • столбы на каждом узле (бетон — рёбра как у ПО-2, дерево —
//    жерди с двумя прожилинами), углы и ворота — рамы;
//  • коллайдер на каждую панель — стена непрерывна, как раньше.
// ------------------------------------------------------------
export interface FenceSeg {
  /** центр бокса */
  x: number; y: number; z: number
  /** размеры: sx — вдоль направления dir, sy — «вверх», sz — толщина */
  sx: number; sy: number; sz: number
  /** направление ДЛИНЫ (нормализовано); нет — бокс без поворота */
  dir?: [number, number, number]
  mat: 'panel' | 'post' | 'stripeLight' | 'stripeDark'
  /** AABB-коллайдер (cx/cz = центр бокса) */
  col?: { y0: number; y1: number; hx: number; hz: number }
}

/** v40: ворота забора: сторона + мировая координата ЦЕНТРА проёма
 * вдоль стороны (x для сторон 0/2, z для 1/3) + ширина */
export interface FenceGate { side: 0 | 1 | 2 | 3; at: number; w: number }

/** v40: пересечения ТРАСС со сторонами квадрата забора — там нужны
 * ПРОЁМЫ, иначе забор перегородит дорогу (старый забор фермы стоял
 * поперёк Р-18 и трассы на Центральный, база — поперёк своей трассы:
 * асфальт упирался в стену).
 * v43 БАГФИКС «забор у моста»: раньше проверялись ТОЛЬКО дороги,
 * у которых город — КОНЕЦ маршрута. Р-3 (Дубки→Центральный) идёт
 * ТРАНЗИТОМ через юго-восточный угол базы — сразу за Дубковским
 * мостом асфальт упирался в бетонную стену (репорт игрока: «ты
 * перекрыл дорогу забором там где был мост»). Теперь пересечения
 * ищутся для ВСЕХ ROAD_LINKS — любой транзит получает ворота. */
export function roadGates(cx: number, cz: number, R: number, w: number): FenceGate[] {
  const gates: FenceGate[] = []
  for (const [ai, bi] of ROAD_LINKS) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const dx = b.x - a.x, dz = b.z - a.z
    if (dz !== 0) {
      const sN = (cz - R - a.z) / dz
      if (sN > 0.02 && sN < 0.98) {
        const at = a.x + sN * dx
        if (Math.abs(at - cx) <= R) gates.push({ side: 0, at, w })
      }
      const sS = (cz + R - a.z) / dz
      if (sS > 0.02 && sS < 0.98) {
        const at = a.x + sS * dx
        if (Math.abs(at - cx) <= R) gates.push({ side: 2, at, w })
      }
    }
    if (dx !== 0) {
      const sE = (cx + R - a.x) / dx
      if (sE > 0.02 && sE < 0.98) {
        const at = a.z + sE * dz
        if (Math.abs(at - cz) <= R) gates.push({ side: 1, at, w })
      }
      const sW = (cx - R - a.x) / dx
      if (sW > 0.02 && sW < 0.98) {
        const at = a.z + sW * dz
        if (Math.abs(at - cz) <= R) gates.push({ side: 3, at, w })
      }
    }
  }
  return gates
}

export function planFence(
  cx: number, cz: number, R: number,
  style: 'concrete' | 'wood', gates: FenceGate[],
): FenceSeg[] {
  const concrete = style === 'concrete'
  const Hvis = concrete ? 2.4 : 1.15   // видимая высота над землёй
  const bury = concrete ? 0.5 : 0.35   // заглубление низа в грунт
  const segs: FenceSeg[] = []
  const postKeys = new Set<string>()

  // узлы одного прогона (a→b, включая оба конца): базовый шаг ~3 м,
  // на косогоре делим пополам, пока хорда врёт относительно рельефа
  // больше 0.22 м (глубина ≤ 4 → до ~0.19 м)
  function runNodes(ax: number, az: number, bx: number, bz: number): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = []
    const rec = (ax2: number, az2: number, bx2: number, bz2: number, depth: number) => {
      const mx = (ax2 + bx2) / 2, mz = (az2 + bz2) / 2
      const ha = terrainHeight(ax2, az2), hb = terrainHeight(bx2, bz2)
      const hm = terrainHeight(mx, mz)
      const split = depth < 4
        && Math.hypot(bx2 - ax2, bz2 - az2) > 0.9
        && Math.abs(hm - (ha + hb) / 2) > 0.22
      if (split) {
        rec(ax2, az2, mx, mz, depth + 1)
        rec(mx, mz, bx2, bz2, depth + 1)
      } else out.push({ x: ax2, z: az2 })
    }
    const len = Math.hypot(bx - ax, bz - az)
    const n = Math.max(1, Math.round(len / 3))
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n
      rec(ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1, 0)
    }
    out.push({ x: bx, z: bz })
    return out
  }

  for (let side = 0; side < 4; side++) {
    const horiz = side === 0 || side === 2
    const fixed = side === 0 ? cz - R : side === 2 ? cz + R : side === 1 ? cx + R : cx - R
    const base = horiz ? cx : cz
    // ворота стороны → интервалы в локальной координате (слить соседние)
    const ints = gates.filter(g => g.side === side)
      .map(g => [g.at - base - g.w / 2, g.at - base + g.w / 2] as [number, number])
      .sort((a, b) => a[0] - b[0])
    const merged: [number, number][] = []
    for (const iv of ints) {
      const last = merged[merged.length - 1]
      if (last && iv[0] <= last[1] + 0.5) last[1] = Math.max(last[1], iv[1])
      else merged.push([iv[0], iv[1]])
    }
    // прогоны = [−R, R] минус ворота
    const spans: [number, number][] = []
    let cur = -R
    for (const [g0, g1] of merged) {
      const c0 = Math.max(g0, -R), c1 = Math.min(g1, R)
      if (c0 > cur + 0.01) spans.push([cur, c0])
      cur = Math.max(cur, c1)
    }
    if (cur < R - 0.01) spans.push([cur, R])
    for (const [s0, s1] of spans) {
      // прогоны НЕ сшиваются в один массив узлов: иначе концы
      // соседних прогонов (по обе стороны ворот) станут «парой»
      // и панель замостит проём — v40-баг, пойманный юнит-тестом
      const ax = horiz ? cx + s0 : fixed, az = horiz ? fixed : cz + s0
      const bx = horiz ? cx + s1 : fixed, bz = horiz ? fixed : cz + s1
      const pts = runNodes(ax, az, bx, bz)
      // полотно между узлами (наклон по 3D-хорде) + коллайдер
      for (let i = 0; i + 1 < pts.length; i++) {
        const p = pts[i], q = pts[i + 1]
        const ya = terrainHeight(p.x, p.z), yb = terrainHeight(q.x, q.z)
        const dx = q.x - p.x, dz = q.z - p.z, dy = yb - ya
        const len2 = Math.hypot(dx, dz)
        const len3 = Math.hypot(len2, dy)
        const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, my = (ya + yb) / 2
        if (concrete) {
          // плита ПО-2: sy = видимая высота + заглубление, центр так,
          // что верх ≈ земля + Hvis, низ ≈ земля − bury (на обоих концах)
          segs.push({
            x: mx, y: my + (Hvis - bury) / 2, z: mz,
            sx: len3 + 0.04, sy: Hvis + bury, sz: 0.26,
            dir: [dx / len3, dy / len3, dz / len3],
            mat: 'panel',
            col: {
              y0: Math.min(ya, yb) - 0.3, y1: Math.max(ya, yb) + Hvis - 0.05,
              hx: Math.abs(dx) / 2 + 0.18, hz: Math.abs(dz) / 2 + 0.18,
            },
          })
        } else {
          // две прожилины между жердями — по склону
          for (const off of [0.38, 0.88]) {
            segs.push({
              x: mx, y: my + off, z: mz,
              sx: len3 + 0.12, sy: 0.16, sz: 0.07,
              dir: [dx / len3, dy / len3, dz / len3],
              mat: 'panel',
            })
          }
          segs.push({
            x: mx, z: mz, y: 0,
            sx: 0, sy: 0, sz: 0, mat: 'panel',
            col: {
              y0: Math.min(ya, yb) - 0.3, y1: Math.max(ya, yb) + 1.05,
              hx: Math.abs(dx) / 2 + 0.18, hz: Math.abs(dz) / 2 + 0.18,
            },
          })
        }
      }
      // столбы на узлах (углы не дублируются между сторонами)
      for (const n of pts) {
        const key = `${n.x.toFixed(1)}_${n.z.toFixed(1)}`
        if (postKeys.has(key)) continue
        postKeys.add(key)
        const ny = terrainHeight(n.x, n.z)
        if (concrete) {
          // ребро ПО-2: от ny−0.4 до ny+Hvis+0.35 (чуть выше плит)
          segs.push({ x: n.x, y: ny + (Hvis - 0.05) / 2, z: n.z, sx: 0.3, sy: Hvis + 0.75, sz: 0.3, mat: 'post' })
        } else {
          // жердь: от ny−0.35 до ny+1.15
          segs.push({ x: n.x, y: ny + 0.4, z: n.z, sx: 0.15, sy: 1.5, sz: 0.15, mat: 'post' })
        }
      }
    }
  }

  // рамы ворот: усиленные столбы + перекладина; у бетона — «шахматка»
  // КПП на 3.1 м (самосвал 2.75 проходит), у дерева — жердь над
  // головой (1.95, игрок 1.8)
  for (const g of gates) {
    const horiz = g.side === 0 || g.side === 2
    const fixed = g.side === 0 ? cz - R : g.side === 2 ? cz + R : g.side === 1 ? cx + R : cx - R
    const pa = horiz ? { x: g.at - g.w / 2, z: fixed } : { x: fixed, z: g.at - g.w / 2 }
    const pb = horiz ? { x: g.at + g.w / 2, z: fixed } : { x: fixed, z: g.at + g.w / 2 }
    const yA = terrainHeight(pa.x, pa.z), yB = terrainHeight(pb.x, pb.z)
    const beamY = Math.max(yA, yB) + (concrete ? 3.1 : 1.95)
    for (const p of [pa, pb]) {
      const gy = terrainHeight(p.x, p.z)
      const bot = gy - 0.6
      segs.push({
        x: p.x, y: (bot + beamY + 0.12) / 2, z: p.z,
        sx: concrete ? 0.45 : 0.22, sy: beamY + 0.12 - bot, sz: concrete ? 0.45 : 0.22,
        mat: 'post',
        // столбы ворот — твёрдые (машина не проезжает сквозь)
        col: { y0: bot, y1: beamY + 0.12, hx: 0.24, hz: 0.24 },
      })
    }
    if (concrete) {
      const n = Math.max(4, Math.round(g.w / 1.8))
      const sw = g.w / n
      for (let i = 0; i < n; i++) {
        const t = g.at - g.w / 2 + sw * (i + 0.5)
        segs.push({
          x: horiz ? t : fixed, y: beamY, z: horiz ? fixed : t,
          sx: horiz ? sw + 0.01 : 0.3, sy: 0.3, sz: horiz ? 0.3 : sw + 0.01,
          mat: i % 2 ? 'stripeDark' : 'stripeLight',
        })
      }
      segs.push({
        x: horiz ? g.at : fixed, y: 0, z: horiz ? fixed : g.at,
        sx: 0, sy: 0, sz: 0, mat: 'panel',
        col: {
          y0: beamY - 0.15, y1: beamY + 0.15,
          hx: horiz ? g.w / 2 : 0.16, hz: horiz ? 0.16 : g.w / 2,
        },
      })
    } else {
      segs.push({
        x: horiz ? g.at : fixed, y: beamY, z: horiz ? fixed : g.at,
        sx: horiz ? g.w + 0.5 : 0.14, sy: 0.14, sz: horiz ? 0.14 : g.w + 0.5,
        mat: 'panel',
      })
    }
  }
  return segs
}

interface BakeBucket { mat: THREE.Material; cast: boolean; recv: boolean; geos: THREE.BufferGeometry[] }

function bakeStaticRoot(root: THREE.Group, scene: THREE.Scene): THREE.Mesh[] {
  root.updateMatrixWorld(true)
  const CH = 320
  const buckets = new Map<string, BakeBucket>()
  const meshes: THREE.Mesh[] = []
  root.traverse(o => {
    const m = o as THREE.Mesh
    if ((m as unknown as { isMesh?: boolean }).isMesh) meshes.push(m)
  })
  for (const m of meshes) {
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld)
    // совместимость атрибутов для mergeGeometries
    const n = geo.attributes.position.count
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i))
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
    const e = m.matrixWorld.elements
    const ci = (Math.floor(e[12] / CH) + 8) * 64 + (Math.floor(e[14] / CH) + 8)
    const mat = m.material as THREE.Material
    const key = `${mat.uuid}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}|${ci}`
    let b = buckets.get(key)
    if (!b) { b = { mat, cast: m.castShadow, recv: m.receiveShadow, geos: [] }; buckets.set(key, b) }
    b.geos.push(geo)
  }
  const out: THREE.Mesh[] = []
  for (const b of buckets.values()) {
    if (!b.geos.length) continue
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false)
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, b.mat)
    mesh.castShadow = b.cast
    mesh.receiveShadow = b.recv
    mesh.matrixAutoUpdate = false // статика — матрицу не пересчитываем
    scene.add(mesh)
    out.push(mesh)
  }
  // исходники больше не нужны — освобождаем
  scene.remove(root)
  for (const m of meshes) m.geometry.dispose()
  return out
}

export function buildWorld(scene: THREE.Scene, quality: WorldQuality): WorldData {
  const colliders: Collider[] = []
  const lootSpots: LootSpot[] = []
  const towns = generateTowns()
  const hi = quality !== 'low'
  const ultra = quality === 'ultra'

  // v17 «БЕРЁЗА»: у аэродрома здания не «кольцом», а ФИКСИРОВАННО —
  // ангары вдоль ВПП (воротами на полосу), КПП-штаб у дороги Р-14,
  // сараи-склады. Случайное кольцо перекрывало бы полосу и рулёжку.
  {
    const air = towns.find(t => t.kind === 'airstrip')
    if (air) {
      air.buildings.length = 0
      const addB = (dx: number, dz: number, w: number, d: number, h: number, type: BuildingType, doorSide: 0 | 1 | 2 | 3) => {
        air.buildings.push({ cx: air.x + dx, cz: air.z + dz, w, d, h, rot: 0, doorSide, type })
      }
      addB(25, -60, 16, 11, 5.6, 'warehouse', 1)  // ангар 1 (ворота на восток — к ВПП)
      addB(25, -25, 16, 11, 5.6, 'warehouse', 1)  // ангар 2
      addB(-20, 20, 10, 8.5, 6.4, 'twostory', 2)  // штаб-КПП (дверь на юг, к дороге Р-14)
      addB(25, 8, 4, 3.4, 2.6, 'shed', 1)         // склад ГСМ
      addB(-20, -30, 4, 3.4, 2.6, 'shed', 2)      // сарай-склад
    }
  }

  // сброс динамических состояний (новый матч)
  DOORS.length = 0
  dynamicColliders.length = 0

  // КОРЕНЬ СТАТИКИ: всё, что никогда не двигается, — сюда.
  // Перед возвратом buildWorld содержимое склеивается (см. bakeStaticRoot).
  const staticRoot = new THREE.Group()
  scene.add(staticRoot)

  // ---------- Рельеф ----------
  const SEG = ultra ? 208 : hi ? 176 : 112
  const geo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, SEG, SEG)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  const cSand = new THREE.Color(0xc2b280)
  const cDeep = new THREE.Color(0x45525a)
  const cGrass = new THREE.Color(0x5d7a44)
  const cGrass2 = new THREE.Color(0x6d8a4e)
  const cGrass3 = new THREE.Color(0x517043)
  const cDirt = new THREE.Color(0x8a7355)
  const cRock = new THREE.Color(0x8d8d8d)
  const qtColor = new THREE.Color() // v24: окраска карьера (переиспользуется)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    let h = terrainHeight(x, z)
    // v24 «ГЛУБИНА»: под точной «крышкой» карьера грубую сетку
    // топим на 6 м — она никогда не прорезает мелкую геометрию уступов
    let sunk = false
    if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 30) { h -= 6; sunk = true }
    // v26 «СОСНА»: под крышкой-променада санатория — РОВНО зона
    // крышки (урок первого подхода: sink был шире крышки на 4 м →
    // вдоль кромки рылся 6-метровый ров, видный сквозь воду)
    // v41: зона расширена до x=225 — под пляж-апарель (спуск к пирсу)
    if (x > 188 && x < 225 && z > 183 && z < 207) { h -= 6; sunk = true }
    pos.setY(i, h)
    const hPaint = sunk ? h + 6 : h // истинная высота — для окраски
    let c: THREE.Color
    if (hPaint < -1.1) c = cDeep
    else if (hPaint < 2.4) c = cSand
    else if (hPaint > 30) c = cRock
    else {
      const n = noise2D(x * 0.01, z * 0.01)
      const n2 = noise2D(x * 0.035 + 300, z * 0.035 + 300)
      c = n > 0.25 ? cGrass2 : n < -0.45 ? cDirt : n2 > 0.3 ? cGrass3 : cGrass
      if (hPaint > 24) c = c.clone().lerp(cRock, (hPaint - 24) / 8)
    }
    // v24 «ГЛУБИНА»: в котловане — порода, а не трава
    // (подводную часть не трогаем — там песок/глубина как обычно)
    if (hPaint > -1.1) {
      const qt = quarryTint(x, z)
      if (qt) c = qtColor.setRGB(qt[0] / 255, qt[1] / 255, qt[2] / 255)
    }
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true })
  // УЛЬТРА-детализация: мелкое зерно земли в мировой проекции
  applyWorldTexture(terrainMat, makeGroundDetailTexture(), 0.06, 0.24, 'xz')
  const terrainMesh = new THREE.Mesh(geo, terrainMat)
  terrainMesh.receiveShadow = hi
  scene.add(terrainMesh)

  // ------------------------------------------------------------
  // СЭМПЛЕР ВЫСОТЫ РЕЛЬЕФ-МЕША (билинейно по сетке геометрии).
  // Меш интерполируется по сетке ~9 м и на склонах уходит ВЫШЕ
  // terrainHeight() до 2 м — объекты, поставленные по функции,
  // «утопают» в видимой земле. Знаки/столбики ставим по мешу.
  // ------------------------------------------------------------
  const gridStep = MAP_SIZE / SEG
  const gridN = SEG + 1
  const gridH = new Float32Array(gridN * gridN)
  {
    const pp = geo.attributes.position as THREE.BufferAttribute
    // PlaneGeometry + rotateX(-PI/2): вершина i = row*gridN + col,
    // row 0 → z = -MAP_SIZE/2, col 0 → x = -MAP_SIZE/2
    for (let row = 0; row < gridN; row++) {
      for (let col = 0; col < gridN; col++) {
        gridH[row * gridN + col] = pp.getY(row * gridN + col)
      }
    }
  }
  function meshHeight(x: number, z: number): number {
    // v24 «ГЛУБИНА»: в зоне карьера видимый рельеф — «крышка»
    // (точный диск +0.13 м), грубая сетка утоплена — берём функцию
    const dq = Math.hypot(x - QUARRY.x, z - QUARRY.z)
    if (dq < QUARRY.rimR + 28) return terrainHeight(x, z) + 0.13
    // v41: в зоне променада — своя крышка (+0.13 м), до x=225 (апарель)
    if (x > 188 && x < 225 && z > 183 && z < 207) return terrainHeight(x, z) + 0.13
    const cf = Math.max(0, Math.min(gridN - 1.001, (x + MAP_SIZE / 2) / gridStep))
    const rf = Math.max(0, Math.min(gridN - 1.001, (z + MAP_SIZE / 2) / gridStep))
    const c0 = Math.floor(cf), r0 = Math.floor(rf)
    const tc = cf - c0, tr = rf - r0
    const h00 = gridH[r0 * gridN + c0]
    const h10 = gridH[r0 * gridN + c0 + 1]
    const h01 = gridH[(r0 + 1) * gridN + c0]
    const h11 = gridH[(r0 + 1) * gridN + c0 + 1]
    return (h00 * (1 - tc) + h10 * tc) * (1 - tr) + (h01 * (1 - tc) + h11 * tc) * tr
  }

  // ============================================================
  // v24 «ГЛУБИНА»: ТОЧНАЯ «КРЫШКА» РЕЛЬЕФА КАРАЬЕРА.
  // Грубая сетка (~9 м) сглаживает 6-метровые стены уступов в
  // пологую чашу — террасы не читаются. Лечим локальным мелким
  // диском: радиальные кольца с шагом 2.5-6 м (гуще на стенах),
  // высота — terrainHeight + 0.13 м. Грубая сетка под ним утоплена
  // на 6 м (см. выше) — не прорезается; «юбка» на внешнем кольце
  // уходит вниз и герметично закрывает стык с грубой сеткой
  // ============================================================
  {
    const CAP_R = QUARRY.rimR + 30        // 148
    const CAP_LIFT = 0.13
    const SKIRT_R = CAP_R + 5
    // кольца: гуще на стенах (4-метровые полосы) и склоне озера
    const RINGS = [0, 8, 16, 24, 30, 34, 36.5, 39.5, 43, 46.5, 49.5,
      54, 59, 64, 68, 71.5, 73, 74.5, 76, 78, 82, 87, 92,
      93.5, 95, 96.5, 98, 100, 104, 108, 113, 118, 122, 127, 133, 140, CAP_R]
    const ANG = 144
    const vArr: number[] = []
    const cArr: number[] = []
    const iArr: number[] = []
    const push = (x: number, z: number, y: number) => {
      vArr.push(x, y, z)
      // окраска — как у большого рельефа (порода в котловане)
      let c: THREE.Color
      if (y < -1.1) c = cDeep
      else if (y < 2.4) c = cSand
      else if (y > 30) c = cRock
      else {
        const n = noise2D(x * 0.01, z * 0.01)
        const n2 = noise2D(x * 0.035 + 300, z * 0.035 + 300)
        c = n > 0.25 ? cGrass2 : n < -0.45 ? cDirt : n2 > 0.3 ? cGrass3 : cGrass
        if (y > 24) c = c.clone().lerp(cRock, (y - 24) / 8)
      }
      if (y > -1.1) {
        const qt = quarryTint(x, z)
        if (qt) c = qtColor.setRGB(qt[0] / 255, qt[1] / 255, qt[2] / 255)
      }
      cArr.push(c.r, c.g, c.b)
      return vArr.length / 3 - 1
    }
    // центр + кольца
    push(QUARRY.x, QUARRY.z, terrainHeight(QUARRY.x, QUARRY.z) + CAP_LIFT)
    const ringStart: number[] = []
    for (const r of RINGS) {
      ringStart.push(vArr.length / 3)
      for (let j = 0; j < ANG; j++) {
        const a = (j / ANG) * Math.PI * 2
        const x = QUARRY.x + Math.cos(a) * r
        const z = QUARRY.z + Math.sin(a) * r
        push(x, z, terrainHeight(x, z) + CAP_LIFT)
      }
    }
    // юбка: от кромки CAP_R вниз под грубую сетку
    const skirtStart = vArr.length / 3
    for (let j = 0; j < ANG; j++) {
      const a = (j / ANG) * Math.PI * 2
      const x = QUARRY.x + Math.cos(a) * SKIRT_R
      const z = QUARRY.z + Math.sin(a) * SKIRT_R
      push(x, z, terrainHeight(x, z) - 6.2)
    }
    // индексы: веер центра
    const c0i = 0
    for (let j = 0; j < ANG; j++) {
      const a = ringStart[0] + j, b = ringStart[0] + (j + 1) % ANG
      iArr.push(c0i, b, a)
    }
    // кольца между собой
    for (let ri = 0; ri < RINGS.length - 1; ri++) {
      const s0 = ringStart[ri], s1 = ringStart[ri + 1]
      for (let j = 0; j < ANG; j++) {
        const jn = (j + 1) % ANG
        iArr.push(s0 + j, s1 + jn, s1 + j)
        iArr.push(s0 + j, s0 + jn, s1 + jn)
      }
    }
    // юбка (последнее кольцо → юбка)
    {
      const s0 = ringStart[RINGS.length - 1]
      for (let j = 0; j < ANG; j++) {
        const jn = (j + 1) % ANG
        iArr.push(s0 + j, skirtStart + jn, skirtStart + j)
        iArr.push(s0 + j, s0 + jn, skirtStart + jn)
      }
    }
    const capGeo = new THREE.BufferGeometry()
    capGeo.setAttribute('position', new THREE.Float32BufferAttribute(vArr, 3))
    capGeo.setAttribute('color', new THREE.Float32BufferAttribute(cArr, 3))
    capGeo.setIndex(iArr)
    capGeo.computeVertexNormals()
    const capMesh = new THREE.Mesh(capGeo, terrainMat)
    capMesh.receiveShadow = hi
    scene.add(capMesh)
  }

  // ============================================================
  // v26 «СОСНА»: ТОЧНАЯ «КРЫШКА» ПРОМЕНАДА САНАТОРИЯ. Полка 16×16 м
  // и лестница по склону мельче ячейки грубой сетки — сглаживались
  // бы. Прямоугольный патч 2.5 м (188..218 × 183..207) + юбка-
  // герметизация, грубая сетка под ним утоплена на 6 м (цикл выше)
  // ============================================================
  {
    const X0 = 188, X1 = 225, Z0 = 183, Z1 = 207
    const ST = 2.5
    const NC = Math.round((X1 - X0) / ST), NR = Math.round((Z1 - Z0) / ST)
    const CAP_LIFT = 0.13
    const paintCap = (y: number, x: number, z: number): THREE.Color =>
      y < -1.1 ? cDeep : y < 2.4 ? cSand : y > 30 ? cRock
        : (() => {
          const n = noise2D(x * 0.01, z * 0.01)
          const n2 = noise2D(x * 0.035 + 300, z * 0.035 + 300)
          let c = n > 0.25 ? cGrass2 : n < -0.45 ? cDirt : n2 > 0.3 ? cGrass3 : cGrass
          if (y > 24) c = c.clone().lerp(cRock, (y - 24) / 8)
          return c
        })()
    const vArr: number[] = [], cArr: number[] = [], iArr: number[] = []
    const push = (x: number, z: number, y: number) => {
      vArr.push(x, y, z)
      const c = paintCap(y, x, z)
      cArr.push(c.r, c.g, c.b)
      return vArr.length / 3 - 1
    }
    // сетка (row 0 → z0, col 0 → x0)
    const idx = (r: number, c: number) => r * (NC + 1) + c
    for (let r = 0; r <= NR; r++) {
      for (let c = 0; c <= NC; c++) {
        push(X0 + c * ST, Z0 + r * ST, terrainHeight(X0 + c * ST, Z0 + r * ST) + CAP_LIFT)
      }
    }
    for (let r = 0; r < NR; r++) {
      for (let c = 0; c < NC; c++) {
        iArr.push(idx(r, c), idx(r + 1, c), idx(r + 1, c + 1))
        iArr.push(idx(r, c), idx(r + 1, c + 1), idx(r, c + 1))
      }
    }
    // юбка-герметизация: кольцо на 5 м НАРУЖУ от крышки, высота
    // terrainHeight-6.2 — подныривает под НЕУТОПЛЕННУЮ грубую сетку
    // (как юбка карьера v24: стык закрыт, «рва» вдоль кромки нет)
    const skirtStart = vArr.length / 3
    const SK = 5
    const perim: [number, number][] = []
    for (let c = 0; c <= NC; c++) perim.push([X0 + c * ST, Z0])
    for (let r = 1; r <= NR; r++) perim.push([X1, Z0 + r * ST])
    for (let c = NC - 1; c >= 0; c--) perim.push([X0 + c * ST, Z1])
    for (let r = NR - 1; r >= 1; r--) perim.push([X0, Z0 + r * ST])
    // внешнее кольцо: та же последовательность, но на 5 м наружу
    const outer: [number, number][] = perim.map(([px, pz]) => {
      const ox2 = Math.max(0, Math.min(1, (px - X0) / (X1 - X0))) * 2 - 1   // -1..1 по X
      const oz2 = Math.max(0, Math.min(1, (pz - Z0) / (Z1 - Z0))) * 2 - 1   // -1..1 по Z
      // ближайшая сторона прямоугольника → отступ наружу
      const dxOut = Math.abs(px - X0) < Math.abs(px - X1) ? -1 : 1
      const dzOut = Math.abs(pz - Z0) < Math.abs(pz - Z1) ? -1 : 1
      return [px + Math.abs(ox2) >= Math.abs(oz2) ? dxOut * SK : 0, pz + Math.abs(oz2) > Math.abs(ox2) ? dzOut * SK : 0] as [number, number]
    })
    for (const [px, pz] of outer) push(px, pz, terrainHeight(px, pz) - 6.2)
    // стык: верхний периметр ↔ внешняя юбка (порядок вершин согласован)
    const topIdxOf = (k: number): number => {
      const [px, pz] = perim[k]
      const c = Math.round((px - X0) / ST), r = Math.round((pz - Z0) / ST)
      return idx(r, c)
    }
    for (let k = 0; k < perim.length; k++) {
      const k2 = (k + 1) % perim.length
      iArr.push(topIdxOf(k), skirtStart + k2, skirtStart + k)
      iArr.push(topIdxOf(k), topIdxOf(k2), skirtStart + k2)
    }
    const scapGeo = new THREE.BufferGeometry()
    scapGeo.setAttribute('position', new THREE.Float32BufferAttribute(vArr, 3))
    scapGeo.setAttribute('color', new THREE.Float32BufferAttribute(cArr, 3))
    scapGeo.setIndex(iArr)
    scapGeo.computeVertexNormals()
    const scapMesh = new THREE.Mesh(scapGeo, terrainMat)
    scapMesh.receiveShadow = hi
    scene.add(scapMesh)
  }

  // ---------- Вода (анимированные волны + солнечные блики) ----------
  const waterGeo = new THREE.PlaneGeometry(MAP_SIZE * 2, MAP_SIZE * 2, hi ? 200 : 130, hi ? 200 : 130)
  waterGeo.rotateX(-Math.PI / 2)
  const waterMat = new THREE.MeshPhongMaterial({
    color: 0x3d6e90,
    shininess: 64,
    specular: 0xd4e6f2,
    transparent: true,
    opacity: 0.93,
  })
  const waterUniforms = {
    uTime: { value: 0 },
    // v29 «ЗАКАТ»: тон отражения неба у горизонта (днём синева,
    // на закате — медь) — обновляется из daycycle каждый кадр
    uSkyTint: { value: new THREE.Color(0x6b8fb8) },
  }
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime
    shader.uniforms.uSkyTint = waterUniforms.uSkyTint
    shader.vertexShader = 'uniform float uTime;\nvarying vec3 vWavePos;\nvarying float vWaveH;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float wavA = sin(position.x * 0.085 + uTime * 1.15);
        float wavB = sin(position.z * 0.12 + uTime * 0.85);
        float wavC = sin((position.x + position.z) * 0.05 + uTime * 0.6);
        vWaveH = wavA * 0.5 + wavB * 0.6 + wavC * 0.3;
        float dA = 0.085 * cos(position.x * 0.085 + uTime * 1.15) * 0.5;
        float dB = 0.12 * cos(position.z * 0.12 + uTime * 0.85) * 0.6;
        float dC = 0.05 * cos((position.x + position.z) * 0.05 + uTime * 0.6) * 0.3;
        objectNormal = normalize(vec3(-(dA + dC), 1.0, -(dB + dC)));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.y += vWaveH;
        vWavePos = (modelMatrix * vec4(transformed, 1.0)).xyz;`)
    shader.fragmentShader = 'uniform float uTime;\nuniform vec3 uSkyTint;\nvarying vec3 vWavePos;\nvarying float vWaveH;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        // средние волны — видимая «гребёнка» на поверхности
        float m1 = sin(vWavePos.x * 0.35 + uTime * 1.4);
        float m2 = sin(vWavePos.z * 0.42 + uTime * 1.1);
        float m3 = sin((vWavePos.x + vWavePos.z) * 0.27 + uTime * 0.8);
        float med = m1 * 0.5 + m2 * 0.35 + m3 * 0.4;
        // v42 «ПЕРЕСМОТР»: муар у горизонта — средние волны с частотой
        // 0.35..0.42 1/м на дистанции 400+ м алиасятся в «клетку»
        // (VLM: «клетчатый узор из точек/линий — типичный дефект
        // мипмапов»). Гасим модуляцию цвета с дистанцией камеры
        float medFade = clamp(1.0 - (length(vViewPosition) - 150.0) / 420.0, 0.0, 1.0);
        diffuseColor.rgb *= (0.90 + (0.13 * med + 0.06 * vWaveH) * medFade);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        {
          // рябь + средние волны в нормалях — блики и блёстки;
          // v42: рябь с частотой 1.2..1.4 1/м видна до ~150 м, дальше
          // превращается в пиксельный шум — гасим по дистанции
          float ripFade = clamp(1.0 - (length(vViewPosition) - 80.0) / 240.0, 0.0, 1.0);
          vec3 rip = vec3(
            (sin(vWavePos.x * 1.4 + uTime * 2.2) * 0.14 + sin((vWavePos.x + vWavePos.z) * 0.8 + uTime * 1.5) * 0.10 + m3 * 0.22) * ripFade,
            0.0,
            (cos(vWavePos.z * 1.2 + uTime * 1.9) * 0.14 + cos((vWavePos.x - vWavePos.z) * 0.9 + uTime * 1.2) * 0.10 + m2 * 0.20) * ripFade
          );
          normal = normalize(normal + rip);
          // френель: у горизонта вода отражает небо (v29: тон — uSkyTint)
          float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uSkyTint, fres * 0.55);
        }`)
  }
  const waterMesh = new THREE.Mesh(waterGeo, waterMat)
  waterMesh.position.y = 0.0
  scene.add(waterMesh)

  // ---------- Небо-купол с градиентом + солнце ----------
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x5f97cf) },
    bottomColor: { value: new THREE.Color(0xd9e6ec) },
  }
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform vec3 topColor;
      uniform vec3 bottomColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(normalize(vDir).y, -1.0, 1.0);
        float t = pow(clamp(h + 0.06, 0.0, 1.0), 0.62);
        gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
      }`,
  })
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 15), skyMat)
  skyMesh.frustumCulled = false
  skyMesh.renderOrder = -100
  scene.add(skyMesh)

  const sunGroup = new THREE.Group()
  {
    const core = new THREE.Mesh(
      new THREE.CircleGeometry(42, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false }),
    )
    const halo1 = new THREE.Mesh(
      new THREE.CircleGeometry(95, 24),
      new THREE.MeshBasicMaterial({ color: 0xffedbe, transparent: true, opacity: 0.32, fog: false, depthWrite: false }),
    )
    const halo2 = new THREE.Mesh(
      new THREE.CircleGeometry(175, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0.13, fog: false, depthWrite: false }),
    )
    sunGroup.add(halo2, halo1, core)
    sunGroup.position.copy(SUN_DIR).multiplyScalar(1250)
    sunGroup.lookAt(0, 0, 0)
  }
  scene.add(sunGroup)

  // ---------- v33 «НОЧНАЯ СМЕНА»: ЛУНА + ЗВЁЗДЫ ----------
  // Луна: бледный диск с «морями» и гало (как у солнца, но
  // прохладнее и меньше); материалы прозрачны днём — opacity
  // = baseOpacity × nightK выставляется в game.ts каждый кадр
  const moonGroup = new THREE.Group()
  const moonMats: THREE.MeshBasicMaterial[] = []
  {
    const mkMoonMat = (color: number, base: number) => {
      const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, fog: false, depthWrite: false })
      m.userData.baseOpacity = base
      moonMats.push(m)
      return m
    }
    // v33 ФИКС (probe): «моря» рисовались ПОД ядром (порядок
    // прозрачных при равной дистанции = порядок в группе) —
    // явный renderOrder: гало → ядро → МОРЯ сверху
    const core = new THREE.Mesh(new THREE.CircleGeometry(46, 28), mkMoonMat(0xeef4fa, 0.98))
    core.renderOrder = 3
    // «моря» на диске — 3 больших тёмных пятна (один материал);
    // v33 ФИКС: тонмаппинг ACES сжимает контраст — цвет морей
    // нужен ЗАМЕТНО темнее ядра в ЛИНЕЙНОМ пространстве, иначе
    // после ACES пятна читаются как «лёгкая тень» (19%)
    const seaMat = mkMoonMat(0x59687c, 0.82)
    for (const [mx, my, mr] of [[-12, 10, 13], [10, -4, 9.5], [2, -13, 8]] as const) {
      const sea = new THREE.Mesh(new THREE.CircleGeometry(mr, 16), seaMat)
      sea.position.set(mx, my, 0.05)
      sea.renderOrder = 4
      moonGroup.add(sea)
    }
    // мягкое гало: 2 концентрических круга (как у солнца)
    const halo1 = new THREE.Mesh(new THREE.CircleGeometry(92, 28), mkMoonMat(0xc8d8ec, 0.24))
    const halo2 = new THREE.Mesh(new THREE.CircleGeometry(165, 28), mkMoonMat(0xbccfec, 0.09))
    halo1.position.z = -0.1
    halo2.position.z = -0.2
    halo1.renderOrder = 2
    halo2.renderOrder = 1
    moonGroup.add(halo2, halo1, core)
    moonGroup.visible = false
  }
  scene.add(moonGroup)

  // Звёзды: 900 «обычных» (2.4 px) + 620 в полосе Млечного Пути
  // (3.4 px, ОТДЕЛЬНЫЙ Points — плотнее и крупнее, полоса читается).
  // Оба аддитивные, проявляются с ночи (opacity = nightK в game.ts);
  // купол следует за камерой
  const starsMat = new THREE.PointsMaterial({
    color: 0xffffff, size: 2.4, sizeAttenuation: false,
    transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false,
    vertexColors: true,
  })
  const milkyMat = new THREE.PointsMaterial({
    color: 0xdfe8f6, size: 3.4, sizeAttenuation: false,
    transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false,
    vertexColors: true,
  })
  const stars = (() => {
    const N = 900, R = 1400
    const pos = new Float32Array(N * 3)
    const col = new Float32Array(N * 3)
    const dir = new THREE.Vector3()
    let placed = 0
    while (placed < N) {
      do {
        dir.set(Math.random() * 2 - 1, Math.random(), Math.random() * 2 - 1)
      } while (dir.lengthSq() > 1 || dir.y < 0.05)
      dir.normalize()
      if (dir.y < 0.04) continue   // ниже линии горизонта не рисуем
      // яркость от тусклых до ярких, немного цветных (голуб/тепло)
      const bright = 0.3 + Math.random() * 0.7
      const warm = Math.random()
      pos[placed * 3] = dir.x * R; pos[placed * 3 + 1] = dir.y * R; pos[placed * 3 + 2] = dir.z * R
      col[placed * 3] = bright * (warm > 0.85 ? 1.0 : 0.86 + Math.random() * 0.14)
      col[placed * 3 + 1] = bright * 0.92
      col[placed * 3 + 2] = bright * (warm < 0.12 ? 1.0 : 0.82 + Math.random() * 0.18)
      placed++
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const pts = new THREE.Points(geo, starsMat)
    pts.frustumCulled = false
    pts.renderOrder = -99
    pts.visible = false
    return pts
  })()
  scene.add(stars)
  // Млечный Путь — отдельный Points: крупнее и плотнее (полоса
  // читается как слабое свечение, а не «просто звёзды»)
  const milky = (() => {
    const MILKY = 620, R = 1400
    const pos = new Float32Array(MILKY * 3)
    const col = new Float32Array(MILKY * 3)
    const dir = new THREE.Vector3()
    const bandN = new THREE.Vector3(0.55, 0.35, 0.75).normalize()
    const bandU = new THREE.Vector3(1, 0, 0).cross(bandN).normalize()
    const bandV = new THREE.Vector3().crossVectors(bandN, bandU)
    let placed = 0
    while (placed < MILKY) {
      const t = Math.random() * Math.PI * 2
      const off = (Math.random() + Math.random() + Math.random() - 1.5) * 0.13
      dir.copy(bandU).multiplyScalar(Math.cos(t)).addScaledVector(bandV, Math.sin(t)).addScaledVector(bandN, off).normalize()
      if (dir.y < 0.04) continue
      const bright = 0.2 + Math.random() * 0.28
      pos[placed * 3] = dir.x * R; pos[placed * 3 + 1] = dir.y * R; pos[placed * 3 + 2] = dir.z * R
      col[placed * 3] = bright; col[placed * 3 + 1] = bright * 0.95; col[placed * 3 + 2] = bright
      placed++
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const pts = new THREE.Points(geo, milkyMat)
    pts.frustumCulled = false
    pts.renderOrder = -98
    pts.visible = false
    return pts
  })()
  scene.add(milky)

  // ---------- Облака (объёмные «ватные» кластеры, медленно дрейфуют).
  // ОПТИМИЗАЦИЯ: пуфы каждого облака склеены в 1 меш (56 → 14 мешей) ----------
  const clouds = new THREE.Group()
  {
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xf6f8fa, transparent: true, opacity: 0.88 })
    const puffGeo = new THREE.SphereGeometry(1, 8, 6)
    for (let i = 0; i < 14; i++) {
      const blob = new THREE.Group()
      const n = 3 + Math.floor(Math.random() * 3)
      const parts: THREE.BufferGeometry[] = []
      for (let j = 0; j < n; j++) {
        const s = 16 + Math.random() * 30
        const cg = puffGeo.clone()
        cg.scale(s, s * 0.42, s * 0.75)
        cg.translate((Math.random() - 0.5) * 70, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 46)
        parts.push(cg)
      }
      const blobMesh = new THREE.Mesh(mergeGeometries(parts, false)!, cloudMat)
      blob.add(blobMesh)
      blob.position.set((Math.random() - 0.5) * 2400, 240 + Math.random() * 110, (Math.random() - 0.5) * 2400)
      blob.userData.speed = 2 + Math.random() * 3.5
      clouds.add(blob)
    }
    scene.add(clouds)
  }

  // ---------- Дороги (в статику — склеятся в один меш на чанк) ----------
  // v10 «МОСТЫ»: сначала строим мосты через воду — дорожные плиты
  // на мосту ложатся на палубу (roadSurfaceY), а не тонут в заливе;
  // v21 «ВИАДУК»: detectBridges получает города — въезды мостов
  // отодвигаются до плато, не накрывая дома виадуком
  detectBridges(towns)
  buildBridges(staticRoot, colliders, hi)

  // ---------- v17 «ЧАЙКИ»: стаи кружат над побережьями ----------
  // Каждая стая — ОДИН слитый меш (тела+крылья птиц): 3 стаи = 3 draw
  // call. Птицы парят по кругу — махать крыльями мешу не нужно.
  // Анимация (круг + покачивание) — в game.ts по userData.
  const birds: THREE.Group[] = []
  {
    const birdMat = new THREE.MeshLambertMaterial({ color: 0x2f3630, side: THREE.DoubleSide })
    const bodyGeo = new THREE.CylinderGeometry(0.09, 0.13, 0.85, 5)
    const wingGeo = new THREE.PlaneGeometry(1.55, 0.34)
    const flocks: { cx: number; cz: number; alt: number; r: number; n: number }[] = [
      { cx: 540, cz: 40, alt: 38, r: 30, n: 7 },    // над Портом «Затон»
      { cx: -292, cz: 317, alt: 44, r: 40, n: 8 },  // над Каменским мостом
      { cx: 430, cz: -300, alt: 50, r: 36, n: 6 },  // над Дубковским проливом
    ]
    for (const fl of flocks) {
      const flock = new THREE.Group()
      const parts: THREE.BufferGeometry[] = []
      const rb = mulberry32(Math.floor(fl.cx * 7 + fl.cz))
      for (let i = 0; i < fl.n; i++) {
        const ang = rb() * Math.PI * 2
        const rr = rb() * fl.r * 0.8
        const bx = Math.cos(ang) * rr
        const bz = Math.sin(ang) * rr
        const by = (rb() - 0.5) * 9
        // тело (носом «по кругу» — поворот через yaw)
        const yaw = ang + Math.PI / 2
        const body = bodyGeo.clone()
        body.rotateX(Math.PI / 2)
        body.rotateY(yaw)
        body.translate(bx, by, bz)
        parts.push(body)
        // два крыла (слегка V)
        for (const sgn of [-1, 1]) {
          const wgeo = wingGeo.clone()
          wgeo.rotateX(-Math.PI / 2)
          wgeo.rotateY(yaw + Math.PI / 2)
          // сместить крыло вбок от тела
          const offX = Math.cos(yaw) * sgn * 0.78
          const offZ = -Math.sin(yaw) * sgn * 0.78
          wgeo.translate(bx + offX, by + 0.12, bz + offZ)
          parts.push(wgeo)
        }
      }
      const merged = mergeGeometries(parts, false)
      if (merged) {
        const mesh = new THREE.Mesh(merged, birdMat)
        flock.add(mesh)
      }
      flock.position.set(fl.cx, fl.alt, fl.cz)
      flock.userData = { r: fl.r, alt: fl.alt, speed: 0.14 + Math.random() * 0.1, bobPhase: Math.random() * Math.PI * 2, bobAmp: 2.5 + Math.random() * 2 }
      birds.push(flock)
      scene.add(flock)
    }
  }
  const roads = new THREE.Group()
  const roadMat = new THREE.MeshLambertMaterial({ color: 0x55503f })
  const roadMat2 = new THREE.MeshLambertMaterial({ color: 0x5d584a })
  applyWorldTexture(roadMat, makeConcreteTexture(), 0.3, 0.4, 'xz')
  applyWorldTexture(roadMat2, makeConcreteTexture(), 0.34, 0.45, 'xz')
  const dashGeo = new THREE.PlaneGeometry(2.6, 0.3)
  dashGeo.rotateX(-Math.PI / 2)
  const dashMat = new THREE.MeshLambertMaterial({ color: 0xc4bda8 })
  // v39 «ПРЯМОТА»: подъём полотна над рельефом. Индивидуален для
  // каждой трассы (шаг 5 мм) — на ПЕРЕКРЁСТКАХ плиты разных дорог
  // лежат на чуть разных высотах и не мерцают z-fighting'ом
  let roadLift = 0.06
  /** высота полотна в точке: палуба моста как есть, иначе рельеф+подъём */
  function roadYAt(x: number, z: number): number {
    return roadSurfaceY(x, z) ?? terrainHeight(x, z) + roadLift
  }
  /** плита дороги на мосту или на рельефе (7 м сегменты на мосту,
   *  чтобы совпадать с ячейками палубы шаг-в-шаг).
   *  v11: плита НАКЛОНЯЕТСЯ по высотам концов — на пандусах мостов
   *  асфальт ложится на наклонную палубу без «ступеней».
   *  v21 БАГФИКС «швы-мерцание»: соседние плиты сходятся в общих
   *  точках без нахлёста — мерцания на ровных участках нет.
   *  v39 «ПРЯМОТА» БАГФИКС «ско́олотый асфальт»: плита была ПЛОСКОЙ
   *  с наклоном только ВДОЛЬ оси (по высотам концов) — на склонах
   *  края полотна парили над землёй или ныряли под неё (репорт
   *  игрока: «трассы кривые, асфальт как будто сколотый»). Теперь
   *  плита — БИЛИНЕЙНЫЙ КВАД по 4 углам: высота каждого угла
   *  сэмплируется с поверхности, плита прилегает к земле ВСЕМИ
   *  углами — и вдоль, и ПОПЕРЁК (крен на косогорах). */
  function addRoadPlate(x0: number, z0: number, x1: number, z1: number, alt: boolean) {
    const dx = x1 - x0, dz = z1 - z0
    const len = Math.hypot(dx, dz) || 1e-6
    const px = -dz / len, pz = dx / len // перпендикуляр (влево от хода)
    const HW = 3.5
    // 4 угла в мировых координатах
    const ax = x0 - px * HW, az = z0 - pz * HW
    const bx = x0 + px * HW, bz = z0 + pz * HW
    const cx = x1 + px * HW, cz = z1 + pz * HW
    const ex = x1 - px * HW, ez = z1 - pz * HW
    // v43 «ГАЗОН»: высоты углов = высоты ОСИ на концах плиты (плита
    // плоская ПОПЕРЁК). Коридор v43 держит рельеф на профиле полотна
    // по всей ширине ±3.5 — крен не нужен; а на ПЕРЕКРЁСТКАХ углы,
    // сэмплённые с рельефа, «ныряли» в чужой коридор (Р-13×Р-4: угол
    // 23.95 против оси 24.30) — плита кренилась, и ЦЕНТР полотна
    // торчал из рельефа на 0.2 м
    const yA = roadYAt(x0, z0), yB = yA
    const yC = roadYAt(x1, z1), yE = yC
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array([
      ax, yA, az, bx, yB, bz, cx, yC, cz,
      ax, yA, az, cx, yC, cz, ex, yE, ez,
    ])
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    // общая нормаль плиты (по диагоналям) — без фасеточного шва
    const d1 = new THREE.Vector3(cx - ax, (yC + yE - yA - yB) / 2, cz - az)
    const d2 = new THREE.Vector3(bx - ax, yB - yA, bz - az)
    const nrm = new THREE.Vector3().crossVectors(d1, d2).normalize()
    if (nrm.y < 0) nrm.multiplyScalar(-1)
    const na = new Float32Array(18)
    for (let i = 0; i < 6; i++) { na[i * 3] = nrm.x; na[i * 3 + 1] = nrm.y; na[i * 3 + 2] = nrm.z }
    g.setAttribute('normal', new THREE.BufferAttribute(na, 3))
    const mid = new THREE.Mesh(g, alt ? roadMat2 : roadMat)
    mid.receiveShadow = hi
    staticRoot.add(mid)
  }
  // v43 «ГАЗОН» БАГФИКС «трава поверх трассы» (3/3): РАНЬШЕ плиты
  // шли по сетке ceil(len/14) с подразбиением по отклонению >0.28 м —
  // на рваных уклонах (0.49↔0.73 м на сэмпл) хорды плит торчали
  // ИЗ рельефа до 0.36 м (рельеф-меш сэмплирует рампу между
  // сэмплами карвинга). Теперь граница плит = СЕТКА СЭМПЛОВ
  // карвинга (n = max(2, ceil(len/3.5)) — бит-в-бит как в
  // carvePolyline): каждая плита накрывает РОВНО ОДИН интервал
  // рампы → поверхность полотна и рельеф совпадают ПО ПОСТРОЕНИЮ,
  // «трава поверх асфальта» невозможна. Пунктир вынесен в цикл
  // звеньев (шаг ~7 м, как было)
  ROAD_LINKS.forEach(([ai, bi], linkIdx) => {
    roadLift = 0.06 + (linkIdx % 6) * 0.005 // v39: свой микро-уровень — перекрёстки не мерцают
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const n = Math.max(2, Math.ceil(len / 3.5)) // = сетка сэмплов carvePolyline
    const ux = (b.x - a.x) / n, uz = (b.z - a.z) / n
    for (let i = 0; i < n; i++) {
      const x0 = a.x + ux * i, z0 = a.z + uz * i
      const x1 = a.x + ux * (i + 1), z1 = a.z + uz * (i + 1)
      // v10/v43: сегмент на мосту — плита 3.5 м ложится на палубу
      // точно (ячейки палубы те же 3.5 м), отдельное разрезание не нужно
      addRoadPlate(x0, z0, x1, z1, i % 2 === 0)
    }
    // осевой пунктир: штрих 2.6 м каждые ~7 м; наклон — по местному
    // продольному уклону полотна, высота — поверхность в точке штриха
    const nd = Math.max(1, Math.round(len / 7))
    const dirYaw = -Math.atan2(b.z - a.z, b.x - a.x)
    const pAt = (ss: number): [number, number] => [a.x + (b.x - a.x) * (ss / len), a.z + (b.z - a.z) * (ss / len)]
    for (let i = 0; i < nd; i++) {
      const s = (i + 0.5) * (len / nd)
      const sA = Math.max(0, s - 3.5), sB = Math.min(len, s + 3.5)
      const [axp, azp] = pAt(sA), [bxp, bzp] = pAt(sB)
      const yA = roadYAt(axp, azp), yB = roadYAt(bxp, bzp)
      const dashTilt = Math.atan2(yB - yA, sB - sA)
      const [dx2, dz2] = pAt(s)
      const dash = new THREE.Mesh(dashGeo, dashMat)
      dash.position.set(dx2, roadYAt(dx2, dz2) + 0.03, dz2)
      dash.rotation.set(0, dirYaw, dashTilt)
      staticRoot.add(dash)
    }
  })
  scene.add(roads)

  // ============================================================
  // ТРАССЫ «СО СЛОВАМИ»: текстовые дорожные указатели.
  // Все таблички рисуются в ОДИН canvas-атлас 4096×2048
  // (ячейки 256×128, 256 штук — с запасом на пикетные столбики,
  // разметку на асфальте и таблички мостов v10) → один материал
  // на все знаки → после склейки статики десятки табличек = 1–2 меша
  // (без просадки ФПС). Знаки Basic + alphaTest: «светоотражающие» —
  // текст читается и в тени, и против солнца.
  // ============================================================
  const SIGN_COLS = 16, SIGN_ROWS = 16, CELL_PW = 256, CELL_PH = 128
  const signCanvas = document.createElement('canvas')
  signCanvas.width = SIGN_COLS * CELL_PW
  signCanvas.height = SIGN_ROWS * CELL_PH
  const sgc = signCanvas.getContext('2d')!
  sgc.fillStyle = '#15508a'
  sgc.fillRect(0, 0, signCanvas.width, signCanvas.height)
  let signCellIdx = 0
  const signTex = new THREE.CanvasTexture(signCanvas)
  signTex.anisotropy = 8
  // обязательно: без SRGB цвета табличек выглядят блёкло-серыми
  signTex.colorSpace = THREE.SRGBColorSpace
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, alphaTest: 0.35 })
  const signPoleMat = lam(0x8a9096)
  const signPoleGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6)
  // короткие имена для табличек (влезают в щит)
  const SHORT_NAMES = ['КАМЕНКА', 'ПРИМОРСК', 'ДУБКИ', 'ЖЕЛЕЗНОГОРСК', 'ЦЕНТРАЛЬНЫЙ',
    'ЗАРЕЧЬЕ', 'БАЗА «ЩИТ»', 'ЛУГОВОЕ', 'ЛЕСНАЯ', 'ПОРТ «ЗАТОН»', 'СТАРЫЙ ФОРТ', 'ГОРИЗОНТ', 'БЕРЁЗА', 'МАЯК «РУМБ»', 'ПОЛДЕНЬ', 'ГЛУБИНА', 'ЗЕНИТ', 'СОСНОВЫЙ', 'ВЕТРОПАРК',
    // v33 БАГФИКС (найден VLM-дефектовкой на знаке Р-20): массивы
    // отстали от TOWNS_LAYOUT — на пикетном столбике трассы к
    // тюрьме рисовались «Р-1» (fallback!) и буквально «undefined»
    'ТЮРЬМА «ЮЖНАЯ»', 'АРТЕЗИАН']
  // номера трасс (по индексу ROAD_LINKS)
  const ROUTE_NUMS = ['Р-1', 'Р-2', 'Р-3', 'Р-4', 'Р-5', 'Р-6', 'Р-7', 'Р-8', 'Р-9', 'Р-10', 'Р-11', 'Р-12', 'Р-13', 'Р-14', 'Р-15', 'Р-16', 'Р-17', 'Р-18', 'Р-19',
    'Р-20']   // v33 БАГФИКС: трасса тюрьмы (v31) рисовала «Р-1»
  const m4s = new THREE.Matrix4()

  /** Табличка: рисует контент в ячейку атласа, возвращает меш с UV этой ячейки */
  function textPanel(
    wWorld: number, hWorld: number,
    paint: (g: CanvasRenderingContext2D, w: number, h: number) => void,
    padL = 0, padR = 0,
  ): THREE.Mesh {
    const geo0 = new THREE.PlaneGeometry(wWorld, hWorld)
    const idx = signCellIdx++
    if (idx >= SIGN_COLS * SIGN_ROWS) {
      // БАГФИКС v9: раньше переполнение атласа молча давало синие «пустышки»
      console.warn(`[world] атлас знаков переполнен (${SIGN_COLS * SIGN_ROWS} ячеек) — табличка без текста`)
      return new THREE.Mesh(geo0, lam(0x15508a))
    }
    const col = idx % SIGN_COLS, row = Math.floor(idx / SIGN_COLS)
    sgc.save()
    sgc.beginPath()
    sgc.rect(col * CELL_PW, row * CELL_PH, CELL_PW, CELL_PH)
    sgc.clip()
    sgc.translate(col * CELL_PW, row * CELL_PH)
    paint(sgc, CELL_PW, CELL_PH)
    sgc.restore()
    const px0 = col * CELL_PW + 3 + padL
    const px1 = (col + 1) * CELL_PW - 3 - padR
    const py0 = row * CELL_PH + 3
    const py1 = (row + 1) * CELL_PH - 3
    const u0 = px0 / signCanvas.width, u1 = px1 / signCanvas.width
    const v1 = 1 - py0 / signCanvas.height, v0 = 1 - py1 / signCanvas.height
    geo0.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2))
    return new THREE.Mesh(geo0, signMat)
  }

  /** Направляющий щит трассы: номер маршрута, город, дистанция */
  function addDirectionSign(x: number, z: number, rotY: number, route: string, dest: string, distM: number) {
    const y = meshHeight(x, z) + 0.12
    if (y < 1.6) return
    const g = new THREE.Group()
    g.position.set(x, y, z)
    g.rotation.y = rotY
    const W = 3.4, H = 1.7
    for (const px of [-W / 2 + 0.3, W / 2 - 0.3]) {
      const pole = new THREE.Mesh(signPoleGeo, signPoleMat)
      pole.position.set(px, 1.3, 0)
      pole.castShadow = hi
      g.add(pole)
    }
    const panel = textPanel(W, H, (gc, w, h) => {
      gc.fillStyle = '#1a7a3a'
      gc.fillRect(0, 0, w, h)
      gc.strokeStyle = '#ffffff'
      gc.lineWidth = 6
      gc.strokeRect(6, 6, w - 12, h - 12)
      // шапка: номер трассы + город
      gc.fillStyle = '#ffffff'
      gc.fillRect(14, 14, 64, 30)
      gc.fillStyle = '#b02020'
      gc.font = 'bold 20px Arial'
      gc.textAlign = 'center'
      gc.textBaseline = 'middle'
      gc.fillText(route, 46, 30)
      gc.fillStyle = '#ffffff'
      gc.font = 'bold 24px Arial'
      gc.textAlign = 'left'
      gc.fillText(dest, 90, 30)
      // дистанция до города
      gc.font = 'bold 19px Arial'
      gc.textAlign = 'right'
      gc.fillText(`${distM} м`, w - 16, 30)
      // стрелка-направление
      gc.fillStyle = '#ffe066'
      gc.beginPath()
      gc.moveTo(w / 2 - 13, h - 22)
      gc.lineTo(w / 2 + 13, h - 22)
      gc.lineTo(w / 2, h - 48)
      gc.closePath()
      gc.fill()
      gc.font = 'bold 15px Arial'
      gc.textAlign = 'center'
      gc.fillStyle = '#dfe8df'
      gc.fillText('ОСТОРОЖНО: ВОИНСКИЕ КОЛОННЫ', w / 2, h - 13)
    })
    panel.position.set(0, 2.15, 0.06)
    g.add(panel)
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), lam(0x9aa0a6))
    back.position.set(0, 2.15, -0.06)
    back.rotation.y = Math.PI
    g.add(back)
    staticRoot.add(g)
    colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 2.8, r: 0.14 })
  }

  /** Въездной щит города (синий, с названием) */
  function addTownSign(x: number, z: number, rotY: number, name: string, kind: TownKind) {
    const y = meshHeight(x, z) + 0.12
    if (y < 1.6) return
    const g = new THREE.Group()
    g.position.set(x, y, z)
    g.rotation.y = rotY
    const W = 4.0, H = 2.0
    for (const px of [-W / 2 + 0.3, W / 2 - 0.3]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.9, 6), signPoleMat)
      pole.position.set(px, 1.45, 0)
      pole.castShadow = hi
      g.add(pole)
    }
    const panel = textPanel(W, H, (gc, w, h) => {
      gc.fillStyle = '#15508a'
      gc.fillRect(0, 0, w, h)
      gc.strokeStyle = '#ffffff'
      gc.lineWidth = 6
      gc.strokeRect(6, 6, w - 12, h - 12)
      gc.fillStyle = '#ffd84d'
      gc.font = 'bold 16px Arial'
      gc.textAlign = 'center'
      gc.textBaseline = 'middle'
      gc.fillText(
        kind === 'military' ? 'РЕЖИМНАЯ ТЕРРИТОРИЯ' : kind === 'radio' ? 'ОБЪЕКТ СВЯЗИ · ОГРАНИЧЕН ДОСТУП'
          : kind === 'ruins' ? 'ОБЪЕКТ КУЛЬТУРНОГО НАСЛЕДИЯ'
          : kind === 'port' ? 'МОРСКОЙ ПОРТ' : kind === 'airstrip' ? 'ВОЕННЫЙ АЭРОДРОМ'
          : kind === 'quarry' ? 'НЕРАБОЧАЯ ВЫРАБОТКА'
          : kind === 'windfarm' ? 'ВЕТРОЭНЕРГЕТИЧЕСКИЙ ПАРК'  // v30
          : kind === 'prison' ? 'ИСПРАВИТЕЛЬНАЯ КОЛОНИЯ · РЕЖИМНЫЙ ОБЪЕКТ'  // v31 «ЗАСОВ»
          : 'НАСЕЛЁННЫЙ ПУНКТ',
        w / 2, 24,
      )
      gc.fillStyle = '#ffffff'
      gc.font = 'bold 30px Arial'
      gc.fillText(name, w / 2, 62)
      gc.font = 'bold 15px Arial'
      gc.fillStyle = '#a8c4e0'
      gc.fillText('СКОРОСТЬ 60 · ПРИСТЁГНИТЕ РЕМНИ', w / 2, h - 22)
    })
    panel.position.set(0, 2.3, 0.06)
    g.add(panel)
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), lam(0x9aa0a6))
    back.position.set(0, 2.3, -0.06)
    back.rotation.y = Math.PI
    g.add(back)
    staticRoot.add(g)
    colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 3.0, r: 0.14 })
  }

  /** Круглый знак ограничения скорости */
  function addSpeedSign(x: number, z: number, rotY: number, limit: number) {
    const y = meshHeight(x, z) + 0.12
    if (y < 1.6) return
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.3, 6), signPoleMat)
    pole.position.set(x, y + 1.15, z)
    pole.castShadow = hi
    staticRoot.add(pole)
    // круг занимает центральный квадрат ячейки (бока ячейки прозрачны)
    const panel = textPanel(1.15, 1.15, (gc, w, h) => {
      gc.clearRect(0, 0, w, h)
      const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 4
      gc.fillStyle = '#ffffff'
      gc.beginPath(); gc.arc(cx, cy, r, 0, Math.PI * 2); gc.fill()
      gc.strokeStyle = '#c81e1e'
      gc.lineWidth = 17
      gc.beginPath(); gc.arc(cx, cy, r - 8, 0, Math.PI * 2); gc.stroke()
      gc.fillStyle = '#111111'
      gc.font = 'bold 52px Arial'
      gc.textAlign = 'center'
      gc.textBaseline = 'middle'
      gc.fillText(String(limit), cx, cy + 2)
    }, 56, 56)
    panel.position.set(x, y + 2.1, z)
    panel.rotation.y = rotY
    staticRoot.add(panel)
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.52, 20), lam(0x9aa0a6))
    back.position.set(x, y + 2.1, z)
    back.rotation.y = rotY + Math.PI
    staticRoot.add(back)
    colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 2.4, r: 0.1 })
  }

  // --- расстановка: направляющие щиты вдоль каждой трассы ---
  const round50 = (v: number) => Math.max(50, Math.round(v / 50) * 50)
  // поиск «сухой» точки на трассе (часть дорог пересекает залив):
  // двигаемся от предпочтительного t, пока не найдём сушу
  function findDryT(ai: number, bi: number, tPref: number): number | null {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const abx = b.x - a.x, abz = b.z - a.z
    for (let d = 0; d <= 0.45; d += 0.03) {
      const cand = d === 0 ? [tPref] : [tPref - d, tPref + d]
      for (const t of cand) {
        const tt = Math.max(0.03, Math.min(0.97, t))
        if (meshHeight(a.x + abx * tt, a.z + abz * tt) > 2.2) return tt
      }
    }
    return null
  }
  ROAD_LINKS.forEach(([ai, bi], k) => {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const abx = b.x - a.x, abz = b.z - a.z
    const len = Math.hypot(abx, abz)
    const ux = abx / len, uz = abz / len
    const perpX = -uz, perpZ = ux
    const route = ROUTE_NUMS[k] ?? 'Р-1'
    // щит для едущих A → B (на 4/5 пути, при необходимости — на суше)
    {
      const t = findDryT(ai, bi, 0.8)
      if (t !== null) {
        const x = a.x + abx * t + perpX * -6.4
        const z = a.z + abz * t + perpZ * -6.4
        addDirectionSign(x, z, Math.atan2(-ux, -uz), route, SHORT_NAMES[bi], round50(len * (1 - t)))
      }
    }
    // щит для едущих B → A (на 1/5 пути)
    {
      const t = findDryT(ai, bi, 0.2)
      if (t !== null) {
        const x = a.x + abx * t + perpX * 6.4
        const z = a.z + abz * t + perpZ * 6.4
        addDirectionSign(x, z, Math.atan2(ux, uz), route, SHORT_NAMES[ai], round50(len * t))
      }
    }
  })

  // --- въездные щиты городов + знак 60 перед въездом ---
  for (let j = 0; j < TOWNS_LAYOUT.length; j++) {
    const town = TOWNS_LAYOUT[j]
    const link = ROAD_LINKS.find(([ai, bi]) => ai === j || bi === j)
    // v24 «ГЛУБИНА»: карьер без трассы (грунтовка от Пилорамы —
    // вручную в блоке карьера) — щиты там свои, здесь пропускаем
    if (!link) continue
    const other = link[0] === j ? TOWNS_LAYOUT[link[1]] : TOWNS_LAYOUT[link[0]]
    const dx = other.x - town.x, dz = other.z - town.z
    const len = Math.hypot(dx, dz)
    const ux = dx / len, uz = dz / len
    const rotY = Math.atan2(ux, uz) // лицом к едущему со стороны other
    const tTown = (town.radius + 22) / len
    const px = town.x + dx * tTown - uz * 6.4
    const pz = town.z + dz * tTown + ux * 6.4
    addTownSign(px, pz, rotY, SHORT_NAMES[j], town.kind)
    const t60 = (town.radius + 52) / len
    addSpeedSign(town.x + dx * t60 - uz * 5.2, town.z + dz * t60 + ux * 5.2, rotY, 60)
  }

  // --- v10 «МОСТЫ»: синие щиты с названием моста у въездов ---
  function addBridgeSign(x: number, z: number, rotY: number, bridge: BridgeInfo) {
    const y = meshHeight(x, z) + 0.12
    if (y < 1.6) return
    const g = new THREE.Group()
    g.position.set(x, y, z)
    g.rotation.y = rotY
    const W = 3.6, H = 1.7
    for (const px of [-W / 2 + 0.3, W / 2 - 0.3]) {
      const pole = new THREE.Mesh(signPoleGeo, signPoleMat)
      pole.position.set(px, 1.3, 0)
      pole.castShadow = hi
      g.add(pole)
    }
    const lenM = Math.round(bridge.len / 10) * 10
    const panel = textPanel(W, H, (gc, w, h) => {
      gc.fillStyle = '#15508a'
      gc.fillRect(0, 0, w, h)
      gc.strokeStyle = '#ffffff'
      gc.lineWidth = 6
      gc.strokeRect(6, 6, w - 12, h - 12)
      gc.fillStyle = '#ffffff'
      gc.textAlign = 'center'
      gc.textBaseline = 'middle'
      gc.font = 'bold 21px Arial'
      gc.fillText('МОСТ', w / 2, 26)
      gc.font = 'bold 30px Arial'
      gc.fillText(`«${bridge.name.replace(' МОСТ', '')}»`, w / 2, 62)
      gc.font = 'bold 19px Arial'
      gc.fillStyle = '#cfe2f5'
      gc.fillText(`${bridge.route} · ДЛИНА ${lenM} М`, w / 2, 98)
    })
    panel.position.set(0, 1.95, 0)
    g.add(panel)
    staticRoot.add(g)
    colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 2.6, r: 0.12 })
  }
  for (const b of BRIDGES) {
    for (const end of [0, 1]) {
      // ищем «сухую» точку у начала/конца, правее хода движения
      for (let off = 9; off <= 45; off += 6) {
        const s = end === 0 ? off : b.len - off
        const sx = b.x0 + b.ux * s - b.uz * 6.6
        const sz = b.z0 + b.uz * s + b.ux * 6.6
        if (meshHeight(sx, sz) < 1.7) continue
        addBridgeSign(sx, sz, end === 0 ? Math.atan2(-b.ux, -b.uz) : Math.atan2(b.ux, b.uz), b)
        break
      }
    }
  }

  // --- сигнальные столбики с катафотами вдоль трасс (2 InstancedMesh) ---
  {
    const STEP = 65
    let postCount = 0
    for (const [ai, bi] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
      postCount += Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / STEP) * 2
    }
    const postGeo = new THREE.BoxGeometry(0.16, 1.0, 0.16)
    const capGeo = new THREE.BoxGeometry(0.2, 0.14, 0.2)
    const posts = new THREE.InstancedMesh(postGeo, lam(0xf0efe9), postCount)
    const caps = new THREE.InstancedMesh(capGeo, lam(0xc03028, { emissive: 0x501010 }), postCount)
    let pi = 0
    for (const [ai, bi] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
      const abx = b.x - a.x, abz = b.z - a.z
      const len = Math.hypot(abx, abz)
      const n = Math.floor(len / STEP)
      if (n < 1) continue
      const px = -abz / len, pz = abx / len
      for (let i = 1; i <= n; i++) {
        const t = (i - 0.5) / n
        const bx = a.x + abx * t, bz = a.z + abz * t
        for (const s of [-5.2, 5.2]) {
          const x = bx + px * s, z = bz + pz * s
          const y = meshHeight(x, z) + 0.1
          if (y < 1.7) continue
          if (pi >= postCount) break
          m4s.makeTranslation(x, y + 0.5, z)
          posts.setMatrixAt(pi, m4s)
          m4s.makeTranslation(x, y + 1.05, z)
          caps.setMatrixAt(pi, m4s)
          pi++
        }
      }
    }
    posts.count = pi
    caps.count = pi
    posts.castShadow = false
    scene.add(posts)
    scene.add(caps)
  }

  // ---------- Здания ----------
  const wallMats: Record<string, THREE.MeshLambertMaterial> = {
    house: new THREE.MeshLambertMaterial({ color: 0x9c917d }),
    house2: new THREE.MeshLambertMaterial({ color: 0x8c8168 }),
    twostory: new THREE.MeshLambertMaterial({ color: 0xa39678 }),
    townhouse: new THREE.MeshLambertMaterial({ color: 0xa0684e }),
    warehouse: new THREE.MeshLambertMaterial({ color: 0x7d8a8f }),
    shed: new THREE.MeshLambertMaterial({ color: 0x7a6a4f }),
    barn: new THREE.MeshLambertMaterial({ color: 0x8a3a2c }),
    ruin: new THREE.MeshLambertMaterial({ color: 0x8d8d85 }),
  }
  const roofMats: Record<string, THREE.MeshLambertMaterial> = {
    house: new THREE.MeshLambertMaterial({ color: 0x6b5b4a }),
    barn: new THREE.MeshLambertMaterial({ color: 0x5c3a30 }),
    warehouse: new THREE.MeshLambertMaterial({ color: 0x62676b }),
    ruin: new THREE.MeshLambertMaterial({ color: 0x6d6d66 }),
  }
  const winMat = new THREE.MeshLambertMaterial({ color: 0x1c2b3a })
  const winMatLit = new THREE.MeshLambertMaterial({ color: 0x2c4356, emissive: 0x1a2733 })
  const frameMat = new THREE.MeshLambertMaterial({ color: 0xd8d2c2 })
  const foundationMat = new THREE.MeshLambertMaterial({ color: 0x8a8578 })
  const woodFloorMat = new THREE.MeshLambertMaterial({ color: 0x8a6a48 })
  const concreteFloorMat = new THREE.MeshLambertMaterial({ color: 0x74777b })
  const seamMat = new THREE.MeshLambertMaterial({ color: 0x6e523a })
  const boxGeo = new THREE.BoxGeometry(1, 1, 1)

  // ---- УЛЬТРА-текстуры: процедурные, трипланарные в мировых
  // координатах — кирпич/доски/металл везде реального размера ----
  applyWorldTexture(wallMats.house, makePlasterTexture(), 0.14, 0.55)
  applyWorldTexture(wallMats.house2, makePlankTexture(), 0.35, 0.5)
  applyWorldTexture(wallMats.twostory, makeBrickTexture(), 0.42, 0.62)
  applyWorldTexture(wallMats.townhouse, makeBrickTexture(), 0.4, 0.6)
  applyWorldTexture(wallMats.warehouse, makeMetalTexture(), 0.28, 0.62)
  applyWorldTexture(wallMats.shed, makePlankTexture(), 0.32, 0.5)
  applyWorldTexture(wallMats.barn, makePlankTexture(), 0.26, 0.55)
  applyWorldTexture(wallMats.ruin, makeBrickTexture(), 0.4, 0.6)
  applyWorldTexture(roofMats.house, makeShingleTexture(), 0.5, 0.6)
  applyWorldTexture(roofMats.barn, makePlankTexture(), 0.3, 0.55)
  applyWorldTexture(roofMats.warehouse, makeMetalTexture(), 0.24, 0.6)
  applyWorldTexture(roofMats.ruin, makeConcreteTexture(), 0.24, 0.45)
  applyWorldTexture(foundationMat, makeConcreteTexture(), 0.22, 0.5)
  applyWorldTexture(woodFloorMat, makePlankTexture(), 0.34, 0.75)
  applyWorldTexture(concreteFloorMat, makeConcreteTexture(), 0.26, 0.55)

  // декоративная планка-наличник (без коллайдера)
  function addTrim(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) {
    const m = new THREE.Mesh(boxGeo, frameMat)
    m.scale.set(sx, sy, sz)
    m.position.set(cx, cy, cz)
    m.castShadow = hi
    staticRoot.add(m)
  }

  // швы досок пола
  function addPlankSeams(cx: number, cz: number, w: number, d: number, y: number) {
    const n = Math.max(2, Math.floor(d / 0.9))
    for (let i = 1; i < n; i++) {
      const z = cz - d / 2 + (d / n) * i
      const seam = new THREE.Mesh(boxGeo, seamMat)
      seam.scale.set(w, 0.02, 0.05)
      seam.position.set(cx, y, z)
      staticRoot.add(seam)
    }
  }

  function addWall(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, rotY: number, mat: THREE.Material) {
    const m = new THREE.Mesh(boxGeo, mat)
    m.scale.set(sx, sy, sz)
    m.position.set(cx, cy, cz)
    m.rotation.y = rotY
    m.castShadow = hi
    m.receiveShadow = hi
    staticRoot.add(m)
    // AABB коллайдер (по оси, rot кратен 90°)
    const swap = Math.abs(Math.sin(rotY)) > 0.5
    const hx = swap ? sz / 2 : sx / 2
    const hz = swap ? sx / 2 : sz / 2
    colliders.push({ kind: 'box', cx, cz, y0: cy - sy / 2, y1: cy + sy / 2, hx, hz })
  }

  function addWindow(cx: number, cy: number, cz: number, horiz: boolean) {
    // рама (чуть больше стекла, выступает из стены)
    const frame = new THREE.Mesh(boxGeo, frameMat)
    frame.scale.set(horiz ? 1.34 : 0.16, 1.12, horiz ? 0.16 : 1.34)
    frame.position.set(cx, cy, cz)
    staticRoot.add(frame)
    // стекло (чуть утоплено в раму)
    const m = new THREE.Mesh(boxGeo, (cx + cy + cz) % 3 < 1 ? winMatLit : winMat)
    m.scale.set(horiz ? 1.12 : 0.09, 0.92, horiz ? 0.09 : 1.12)
    m.position.set(cx, cy, cz)
    staticRoot.add(m)
    // подоконник
    const sill = new THREE.Mesh(boxGeo, frameMat)
    sill.scale.set(horiz ? 1.46 : 0.2, 0.09, horiz ? 0.2 : 1.46)
    sill.position.set(cx, cy - 0.62, cz)
    staticRoot.add(sill)
  }

  // окна на стенах (2 этажа для twostory/townhouse); выносятся НАРУЖУ от стены
  function addWindows(b: Building, baseY: number) {
    if (!hi) return
    const floors = b.type === 'twostory' || b.type === 'townhouse' ? 2 : 1
    const step = b.type === 'warehouse' ? 3.4 : b.type === 'townhouse' ? 1.15 : 2.0
    for (let f = 0; f < floors; f++) {
      const y = baseY + step + f * 3.2
      // север/юг (длинные стены): центр окна за внешней гранью стены
      if (b.w > 5) {
        for (const dz of [-b.d / 2 - 0.19, b.d / 2 + 0.19]) {
          addWindow(b.cx - b.w / 4, y, b.cz + dz, true)
          addWindow(b.cx + b.w / 4, y, b.cz + dz, true)
        }
      }
      // восток/запад
      if (b.d > 5) {
        for (const dx of [-b.w / 2 - 0.19, b.w / 2 + 0.19]) {
          addWindow(b.cx + dx, y, b.cz - b.d / 4, false)
          addWindow(b.cx + dx, y, b.cz + b.d / 4, false)
        }
      }
    }
  }

  // треугольный фронтон (закрывает торцы двускатной крыши)
  function gableGeometry(half: number, rise: number): THREE.BufferGeometry {
    const t = 0.17 // толщина
    const v = new Float32Array([
      // внешняя грань (x=+t/2)
      t / 2, 0, -half, t / 2, 0, half, t / 2, rise, 0,
      // внутренняя грань (x=-t/2)
      -t / 2, 0, half, -t / 2, 0, -half, -t / 2, rise, 0,
      // боковые грани
      t / 2, 0, -half, t / 2, rise, 0, -t / 2, 0, -half,
      -t / 2, 0, -half, t / 2, rise, 0, -t / 2, rise, 0,
      t / 2, 0, half, -t / 2, 0, half, t / 2, rise, 0,
      t / 2, rise, 0, -t / 2, 0, half, -t / 2, rise, 0,
    ])
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(v, 3))
    g.computeVertexNormals()
    return g
  }

  // двускатная крыша + фронтоны + конёк
  // ОПТИМИЗАЦИЯ: материал фронтонов кэшируется по материалу стен
  // (был свой на каждое здание — батчинг не работал)
  const gableMatCache = new Map<THREE.Material, THREE.Material>()
  function addGableRoof(b: Building, baseY: number, rise: number, mat: THREE.Material, wallMat: THREE.Material) {
    const { cx, cz, w, d, h } = b
    const half = d / 2
    const slope = Math.hypot(half, rise) + 0.35
    const ang = Math.atan2(rise, half)
    const north = new THREE.Mesh(boxGeo, mat)
    north.scale.set(w + 0.7, 0.18, slope)
    north.position.set(cx, baseY + h + rise / 2, cz - half / 2)
    north.rotation.x = -ang
    const south = north.clone()
    south.position.z = cz + half / 2
    south.rotation.x = ang
    north.castShadow = hi; south.castShadow = hi
    staticRoot.add(north); staticRoot.add(south)
    // конёк
    const ridge = new THREE.Mesh(boxGeo, mat)
    ridge.scale.set(w + 0.9, 0.22, 0.34)
    ridge.position.set(cx, baseY + h + rise + 0.05, cz)
    staticRoot.add(ridge)
    // фронтоны — торцы больше не просвечивают
    let gableMat = gableMatCache.get(wallMat)
    if (!gableMat) {
      gableMat = new THREE.MeshLambertMaterial({
        color: (wallMat as THREE.MeshLambertMaterial).color.clone().offsetHSL(0, 0, 0.04),
        side: THREE.DoubleSide,
      })
      gableMatCache.set(wallMat, gableMat)
    }
    const gg = gableGeometry(half - 0.05, rise)
    for (const ex of [cx - w / 2 + 0.02, cx + w / 2 - 0.02]) {
      const gm = new THREE.Mesh(gg, gableMat)
      gm.position.set(ex, baseY + h, cz)
      gm.castShadow = hi
      staticRoot.add(gm)
    }
    // коллайдер крыши (плоский, усреднённый)
    colliders.push({ kind: 'box', cx, cz, y0: baseY + h, y1: baseY + h + rise * 0.6, hx: (w + 0.7) / 2, hz: (d + 0.7) / 2 })
  }

  function addFlatRoof(b: Building, baseY: number, mat: THREE.Material) {
    const { cx, cz, w, d, h } = b
    const floor = new THREE.Mesh(boxGeo, mat)
    floor.scale.set(w + 0.6, 0.3, d + 0.6)
    floor.position.set(cx, baseY + h, cz)
    floor.castShadow = hi
    floor.receiveShadow = hi
    staticRoot.add(floor)
    colliders.push({ kind: 'box', cx, cz, y0: baseY + h - 0.15, y1: baseY + h + 0.15, hx: (w + 0.6) / 2, hz: (d + 0.6) / 2 })
  }

  // лестница-ступени (подъём шагами 0.32)
  function addStairs(x: number, z: number, baseY: number, steps: number, dir: 'n' | 's') {
    for (let i = 0; i < steps; i++) {
      const y1 = baseY + 0.32 * (i + 1)
      const m = new THREE.Mesh(boxGeo, wallMats.house2)
      m.scale.set(1.15, 0.32, 0.5)
      const zoff = (dir === 'n' ? -1 : 1) * (0.25 + i * 0.5)
      m.position.set(x, y1 - 0.16, z + zoff)
      m.castShadow = hi
      staticRoot.add(m)
      colliders.push({ kind: 'box', cx: x, cz: z + zoff, y0: y1 - 0.32, y1, hx: 0.575, hz: 0.25 })
    }
  }

  function buildHouse(b: Building, baseY: number, tier: LootTier) {
    const { cx, cz, w, d, h, rot, type } = b
    // v11 «ТАУНХАУС»: фасад всегда на юге — вход + балкон над ним
    const doorSide: 0 | 1 | 2 | 3 = type === 'townhouse' ? 2 : b.doorSide
    const T = 0.35 // толщина стен
    const y0 = baseY

    if (type === 'ruin') {
      // руины: обломки стен без крыши
      const rand = mulberry32(Math.floor(cx * 100 + cz))
      const sides = [
        { dx: 0, dz: -d / 2, sx: w, sz: T },
        { dx: w / 2, dz: 0, sx: T, sz: d },
        { dx: 0, dz: d / 2, sx: w, sz: T },
        { dx: -w / 2, dz: 0, sx: T, sz: d },
      ]
      sides.forEach((sd, idx) => {
        // часть стены — проём
        const frac = 0.35 + rand() * 0.5
        const segW = sd.sx > sd.sz ? sd.sx : sd.sz
        const wallH = 1.2 + rand() * 1.6
        if (sd.sx > sd.sz) {
          addWall(cx + sd.dx - segW * (0.5 - frac / 2), y0 + wallH / 2, cz + sd.dz, segW * frac, wallH, T, rot, wallMats.ruin)
        } else {
          addWall(cx + sd.dx, y0 + wallH / 2, cz + sd.dz - segW * (0.5 - frac / 2), T, wallH, segW * frac, rot, wallMats.ruin)
        }
        void idx
      })
      // бетонный пол-развалина
      const slab = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: 0x7d7a72 }))
      slab.scale.set(w - 0.3, 0.08, d - 0.3)
      slab.position.set(cx, y0 + 0.03, cz)
      slab.receiveShadow = hi
      staticRoot.add(slab)
      // лут внутри
      for (let i = 0; i < 2; i++) {
        lootSpots.push({ x: cx + (Math.random() - 0.5) * (w - 2.5), z: cz + (Math.random() - 0.5) * (d - 2.5), y: baseY + 0.25, tier, inside: true })
      }
      return
    }

    if (type === 'shed') {
      // сарай: 3 стены, открытый фронт
      const sides = [
        { dx: 0, dz: -d / 2, sx: w, sz: T },
        { dx: w / 2, dz: 0, sx: T, sz: d },
        { dx: 0, dz: d / 2, sx: w, sz: T },
      ]
      sides.forEach(sd => {
        addWall(cx + sd.dx, y0 + h / 2, cz + sd.dz, sd.sx, h, sd.sz, rot, wallMats.shed)
      })
      // деревянный пол с досками
      const sfloor = new THREE.Mesh(boxGeo, woodFloorMat)
      sfloor.scale.set(w - 0.35, 0.1, d - 0.35)
      sfloor.position.set(cx, y0 + 0.02, cz)
      sfloor.receiveShadow = hi
      staticRoot.add(sfloor)
      if (hi) addPlankSeams(cx, cz, w - 0.5, d - 0.5, y0 + 0.075)
      addFlatRoof(b, baseY, roofMats.barn)
      lootSpots.push({ x: cx, z: cz, y: baseY + 0.25, tier, inside: true })
      return
    }

    const mat = type === 'barn' ? wallMats.barn
      : type === 'warehouse' ? wallMats.warehouse
        : type === 'twostory' ? wallMats.twostory
          : type === 'townhouse' ? wallMats.townhouse
            : (doorSide % 2 === 0 ? wallMats.house : wallMats.house2)

    // ---- фундамент-цоколь (закрывает стык с рельефом) ----
    const foundation = new THREE.Mesh(boxGeo, foundationMat)
    foundation.scale.set(w + 0.35, 0.95, d + 0.35)
    foundation.position.set(cx, y0 + 0.08, cz)
    foundation.castShadow = hi
    foundation.receiveShadow = hi
    staticRoot.add(foundation)

    // ---- пол внутри (дерево / бетон) — трава внутри больше не «растёт» ----
    const isConcrete = type === 'warehouse'
    const ifloor = new THREE.Mesh(boxGeo, isConcrete ? concreteFloorMat : woodFloorMat)
    ifloor.scale.set(w - 0.55, 0.1, d - 0.55)
    ifloor.position.set(cx, y0 + 0.02, cz)
    ifloor.receiveShadow = hi
    staticRoot.add(ifloor)
    if (hi && !isConcrete) addPlankSeams(cx, cz, w - 0.7, d - 0.7, y0 + 0.075)

    // ---- угловые пилястры (обрамление; общий материал — для батчинга) ----
    {
      const pilMat = lam(type === 'warehouse' ? 0x666d72 : type === 'barn' ? 0x6e2e24 : 0xb3a68e)
      for (const [px, pz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]] as [number, number][]) {
        const pil = new THREE.Mesh(boxGeo, pilMat)
        pil.scale.set(0.34, h * 0.94, 0.34)
        pil.position.set(cx + px, y0 + h * 0.47, cz + pz)
        pil.castShadow = hi
        staticRoot.add(pil)
      }
    }

    // 4 стены, одна с проёмом двери (два сегмента + перемычка)
    const doorW = type === 'warehouse' ? 3.2 : type === 'barn' ? 2.6 : 1.6
    const sides = [
      { dx: 0, dz: -d / 2, sx: w, sz: T }, // север
      { dx: w / 2, dz: 0, sx: T, sz: d },  // восток
      { dx: 0, dz: d / 2, sx: w, sz: T },  // юг
      { dx: -w / 2, dz: 0, sx: T, sz: d }, // запад
    ]
    sides.forEach((sd, idx) => {
      const isDoor = idx === doorSide
      const wx = cx + sd.dx, wz = cz + sd.dz
      if (isDoor && type === 'townhouse') {
        // v11 «ТАУНХАУС»: фасад с ДВУМЯ проёмами — вход (1 этаж)
        // и балконная дверь (2 этаж), пояса между ними — глухие.
        // Порог пола 2 этажа (3.325) совпадает с низом балконного
        // проёма: с этажа на балкон выходишь без ступеньки
        const doorH1 = 2.2
        const balcW = 1.9, balcH0 = 3.325, balcH1 = 5.425
        const segW1 = (sd.sx - doorW) / 2
        addWall(wx - (doorW / 2 + segW1 / 2), y0 + doorH1 / 2, wz, segW1, doorH1, T, rot, mat)
        addWall(wx + (doorW / 2 + segW1 / 2), y0 + doorH1 / 2, wz, segW1, doorH1, T, rot, mat)
        addWall(wx, y0 + (doorH1 + balcH0) / 2, wz, doorW, balcH0 - doorH1, T, rot, mat)
        const segW2 = (sd.sx - balcW) / 2
        const bh = balcH1 - balcH0
        addWall(wx - (balcW / 2 + segW2 / 2), y0 + (balcH0 + balcH1) / 2, wz, segW2, bh, T, rot, mat)
        addWall(wx + (balcW / 2 + segW2 / 2), y0 + (balcH0 + balcH1) / 2, wz, segW2, bh, T, rot, mat)
        addWall(wx, y0 + (balcH1 + h) / 2, wz, sd.sx, h - balcH1, T, rot, mat)
        // наличники обоих проёмов
        addTrim(wx - (doorW / 2 + 0.11), y0 + doorH1 / 2, wz, 0.22, doorH1, T + 0.16)
        addTrim(wx + (doorW / 2 + 0.11), y0 + doorH1 / 2, wz, 0.22, doorH1, T + 0.16)
        addTrim(wx, y0 + doorH1 + 0.1, wz, doorW + 0.44, 0.2, T + 0.16)
        addTrim(wx - (balcW / 2 + 0.11), y0 + (balcH0 + balcH1) / 2, wz, 0.22, bh, T + 0.16)
        addTrim(wx + (balcW / 2 + 0.11), y0 + (balcH0 + balcH1) / 2, wz, 0.22, bh, T + 0.16)
        addTrim(wx, y0 + balcH1 + 0.1, wz, balcW + 0.44, 0.2, T + 0.16)
        // порог-ступень снаружи
        const oz = wz + (T / 2 + 0.5)
        const step = new THREE.Mesh(boxGeo, foundationMat)
        step.scale.set(doorW + 0.6, 0.18, 1.0)
        step.position.set(wx, y0 + 0.09, oz)
        step.castShadow = hi
        step.receiveShadow = hi
        staticRoot.add(step)
        colliders.push({ kind: 'box', cx: wx, cz: oz, y0, y1: y0 + 0.18, hx: (doorW + 0.6) / 2, hz: 0.5 })
      } else if (isDoor) {
        const doorH = h - 1.0
        if (sd.sx > sd.sz) { // горизонтальная стена
          const segW = (sd.sx - doorW) / 2
          addWall(wx - (doorW / 2 + segW / 2), y0 + h / 2, wz, segW, h, T, rot, mat)
          addWall(wx + (doorW / 2 + segW / 2), y0 + h / 2, wz, segW, h, T, rot, mat)
          addWall(wx, y0 + h - 0.5, wz, doorW, 1.0, T, rot, mat)
          // наличники проёма
          addTrim(wx - (doorW / 2 + 0.11), y0 + doorH / 2, wz, 0.22, doorH, T + 0.16)
          addTrim(wx + (doorW / 2 + 0.11), y0 + doorH / 2, wz, 0.22, doorH, T + 0.16)
          addTrim(wx, y0 + doorH + 0.1, wz, doorW + 0.44, 0.2, T + 0.16)
          // порог-ступень снаружи
          const oz = wz + (idx === 0 ? -1 : 1) * (T / 2 + 0.5)
          const step = new THREE.Mesh(boxGeo, foundationMat)
          step.scale.set(doorW + 0.6, 0.18, 1.0)
          step.position.set(wx, y0 + 0.09, oz)
          step.castShadow = hi
          step.receiveShadow = hi
          staticRoot.add(step)
          colliders.push({ kind: 'box', cx: wx, cz: oz, y0, y1: y0 + 0.18, hx: (doorW + 0.6) / 2, hz: 0.5 })
        } else {
          const segW = (sd.sz - doorW) / 2
          addWall(wx, y0 + h / 2, wz - (doorW / 2 + segW / 2), T, h, segW, rot, mat)
          addWall(wx, y0 + h / 2, wz + (doorW / 2 + segW / 2), T, h, segW, rot, mat)
          addWall(wx, y0 + h - 0.5, wz, T, 1.0, doorW, rot, mat)
          // наличники проёма
          addTrim(wx, y0 + doorH / 2, wz - (doorW / 2 + 0.11), T + 0.16, doorH, 0.22)
          addTrim(wx, y0 + doorH / 2, wz + (doorW / 2 + 0.11), T + 0.16, doorH, 0.22)
          addTrim(wx, y0 + doorH + 0.1, wz, T + 0.16, 0.2, doorW + 0.44)
          // порог-ступень снаружи
          const ox = wx + (idx === 1 ? 1 : -1) * (T / 2 + 0.5)
          const step = new THREE.Mesh(boxGeo, foundationMat)
          step.scale.set(1.0, 0.18, doorW + 0.6)
          step.position.set(ox, y0 + 0.09, wz)
          step.castShadow = hi
          step.receiveShadow = hi
          staticRoot.add(step)
          colliders.push({ kind: 'box', cx: ox, cz: wz, y0, y1: y0 + 0.18, hx: 0.5, hz: (doorW + 0.6) / 2 })
        }
      } else {
        addWall(wx, y0 + h / 2, wz, sd.sx, h, sd.sz, rot, mat)
      }
    })

    // ---- дверь в проёме (жилые дома): открывается по F ----
    if (type === 'house' || type === 'twostory' || type === 'townhouse') {
      const sd = sides[doorSide]
      const horizontal = sd.sx > sd.sz
      const wx = cx + sd.dx, wz = cz + sd.dz
      const dw = doorW
      // v11: у таунхауса проём входа человеческого роста (2.05 м),
      // у остальных — «ворота» на всю высоту стены, как раньше
      const dh = type === 'townhouse' ? 2.05 : h - 1.0
      // петля на «плюсовом» или «минусовом» конце проёма
      const hingePos = rand01(cx * 1.7 + doorSide * 13, cz) < 0.5
      const dir = hingePos ? -1 : 1
      // знак угла: полотно уходит НАРУЖУ от здания
      const openSign = [1, -1, -1, 1][doorSide] * dir
      const pivot = new THREE.Group()
      const hingeOff = dw / 2 - 0.06
      if (horizontal) {
        pivot.position.set(wx + (hingePos ? hingeOff : -hingeOff), y0 + 0.03, wz)
        pivot.rotation.y = 0
      } else {
        pivot.position.set(wx, y0 + 0.03, wz + (hingePos ? hingeOff : -hingeOff))
        pivot.rotation.y = Math.PI / 2
      }
      const baseRot = pivot.rotation.y

      const pw = dw - 0.12
      const ph = dh - 0.06
      const doorMatD = lam(0x6e4a2e)
      const plankMatD = lam(0x7d5838)
      const panel = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.09), doorMatD)
      panel.position.set(dir * pw / 2, ph / 2 + 0.05, 0)
      panel.castShadow = hi
      panel.receiveShadow = hi
      pivot.add(panel)
      // диагональные планки
      for (const sgn of [-1, 1]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.88, 0.12, 0.02), plankMatD)
        brace.position.set(dir * pw / 2, ph * 0.45 + sgn * ph * 0.2, 0.055)
        brace.rotation.z = sgn * 0.45
        pivot.add(brace)
      }
      // ручка
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.06), lam(0x2c2c30))
      handle.position.set(dir * (pw - 0.16), 1.02, 0.09)
      pivot.add(handle)
      // петли
      const hingeMat = lam(0x33363a)
      for (const hy of [0.35, dh - 0.35]) {
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.17, 0.05), hingeMat)
        hinge.position.set(0, hy, 0.07)
        pivot.add(hinge)
      }
      scene.add(pivot)

      const collider: Collider = horizontal
        ? { kind: 'box', cx: wx, cz: wz, y0, y1: y0 + dh, hx: dw / 2, hz: 0.12 }
        : { kind: 'box', cx: wx, cz: wz, y0, y1: y0 + dh, hx: 0.12, hz: dw / 2 }
      DOORS.push({ pivot, baseRot, openSign, angle: 0, open: false, cx: wx, cz: wz, y0, collider, inColliders: true })
      dynamicColliders.push(collider)
    }

    // окна
    if (type !== 'barn') addWindows(b, baseY)

    // ставни у жилых домов (общий материал)
    if (hi && type === 'house' && w > 5 && d > 5) {
      const shutMat = lam(0x67788a)
      for (const dz of [-d / 2 - 0.16, d / 2 + 0.16]) {
        for (const wx2 of [cx - w / 4, cx + w / 4]) {
          for (const sgn of [-1, 1]) {
            const sh = new THREE.Mesh(boxGeo, shutMat)
            sh.scale.set(0.34, 1.04, 0.07)
            sh.position.set(wx2 + sgn * 0.76, baseY + 2.0, cz + dz)
            sh.castShadow = hi
            staticRoot.add(sh)
          }
        }
      }
    }

    // крыша (с фронтонами) + труба у жилых домов
    if (type === 'house') addGableRoof(b, baseY, Math.max(1.3, w * 0.24), roofMats.house, mat)
    else if (type === 'twostory') addGableRoof(b, baseY, 1.4, roofMats.house, mat)
    else if (type === 'townhouse') {
      // v11: плоская крыша с ПАРАПЕТОМ (городской стиль) — и мост
      // между этажами: на крышу не попасть, но парапет виден с улиц
      const roof = new THREE.Mesh(boxGeo, roofMats.warehouse)
      roof.scale.set(w + 0.5, 0.3, d + 0.5)
      roof.position.set(cx, baseY + h + 0.15, cz)
      roof.castShadow = hi; roof.receiveShadow = hi
      staticRoot.add(roof)
      colliders.push({ kind: 'box', cx, cz, y0: baseY + h, y1: baseY + h + 0.3, hx: (w + 0.5) / 2, hz: (d + 0.5) / 2 })
      const RW = w + 0.5, RD = d + 0.5
      for (const [px, pz, sx, sz] of [
        [0, -RD / 2 + 0.12, RW, 0.24], [0, RD / 2 - 0.12, RW, 0.24],
        [-RW / 2 + 0.12, 0, 0.24, RD], [RW / 2 - 0.12, 0, 0.24, RD],
      ] as [number, number, number, number][]) {
        const par = new THREE.Mesh(boxGeo, mat)
        par.scale.set(sx, 0.6, sz)
        par.position.set(cx + px, baseY + h + 0.6, cz + pz)
        par.castShadow = hi
        staticRoot.add(par)
        colliders.push({ kind: 'box', cx: cx + px, cz: cz + pz, y0: baseY + h + 0.3, y1: baseY + h + 0.9, hx: sx / 2, hz: sz / 2 })
      }
    }
    else if (type === 'barn') addGableRoof(b, baseY, 1.7, roofMats.barn, mat)
    else addFlatRoof(b, baseY, roofMats.warehouse)

    // печная труба (жилые дома)
    if (type === 'house' || type === 'twostory') {
      const rise = type === 'house' ? Math.max(1.3, w * 0.24) : 1.4
      const chx = cx + (rand01(cx, cz) < 0.5 ? -1 : 1) * w * 0.22
      const chz = cz + (rand01(cx, cz + 7) < 0.5 ? -1 : 1) * d * 0.15
      const chH = rise + 1.15
      const chim = new THREE.Mesh(boxGeo, wallMats.house2)
      chim.scale.set(0.56, chH, 0.56)
      chim.position.set(chx, baseY + h + chH / 2 - 0.35, chz)
      chim.castShadow = hi
      staticRoot.add(chim)
      const cap = new THREE.Mesh(boxGeo, roofMats.house)
      cap.scale.set(0.78, 0.16, 0.78)
      cap.position.set(chx, baseY + h + chH - 0.3, chz)
      staticRoot.add(cap)
      colliders.push({ kind: 'box', cx: chx, cz: chz, y0: baseY + h, y1: baseY + h + chH - 0.3, hx: 0.29, hz: 0.29 })
    }

    // второй этаж: перекрытие + лестница + лут наверху
    // v11: и таунхаус получает полноценный 2 этаж (лестница без
    // «провалов» — см. физику выше) + балкон над входом
    if (type === 'twostory' || type === 'townhouse') {
      const floorY = baseY + 3.2
      const stairX = cx - w / 2 + 0.7
      const stairZ = cz + d / 2 - 0.5
      // лестница внутрь вдоль западной стены
      addStairs(stairX, stairZ, baseY, 10, 'n')
      // v11 «ВЫСОТА» — БАГФИКС «проваливаюсь на 2 этаж»:
      // раньше между верхней ступенью и западной плитой оставалась
      // ЩЕЛЬ ~0.1 м (пола в ней нет → floorHeight = земля → падение
      // сквозь). Теперь плита продлена ДО верхней ступени (перекрытие
      // с запасом), а восточная плита расширена на запад — стык
      // плит внахлёст. Порог «шага-апа» в physics.ts поднят до 0.75 —
      // подъём по лестнице не превращается в стену.
      const slab1 = new THREE.Mesh(boxGeo, wallMats.house2)
      slab1.scale.set(w - 1.3, 0.25, d)
      slab1.position.set(cx + 0.55, floorY, cz)
      slab1.castShadow = hi; slab1.receiveShadow = hi
      staticRoot.add(slab1)
      colliders.push({ kind: 'box', cx: cx + 0.55, cz, y0: floorY - 0.125, y1: floorY + 0.125, hx: (w - 1.3) / 2, hz: d / 2 })
      // западная полоса над лестницей — южный край РОВНО у северной
      // кромки верхней ступени (ступень 10: [cz+d/2-5.5, cz+d/2-5.0]):
      // раньше плита кончалась на 0.1 м раньше → ЩЕЛЬ, пол в ней
      // отсутствовал → floorHeight = земля → игрок падал сквозь
      // «насквозь» при выходе на 2 этаж
      const slab2len = d - 5.5
      const slab2 = new THREE.Mesh(boxGeo, wallMats.house2)
      slab2.scale.set(1.56, 0.25, slab2len)
      slab2.position.set(cx - w / 2 + 0.7, floorY, cz - d / 2 + slab2len / 2)
      slab1.castShadow = hi; slab2.castShadow = hi; slab2.receiveShadow = hi
      staticRoot.add(slab2)
      colliders.push({ kind: 'box', cx: cx - w / 2 + 0.7, cz: cz - d / 2 + slab2len / 2, y0: floorY - 0.125, y1: floorY + 0.125, hx: 0.78, hz: slab2len / 2 })
      // лут наверху
      lootSpots.push({ x: cx + 1.5, z: cz, y: floorY + 0.4, tier, inside: true })
      lootSpots.push({ x: cx + w / 4, z: cz - d / 4, y: floorY + 0.4, tier, inside: true })

      // v11 «ТАУНХАУС»: балкон над входом — снайперская позиция.
      // Плита вровень с полом 2 этажа: выход без ступеньки
      if (type === 'townhouse') {
        const balcY = floorY + 0.125
        const bw = 3.2, bd = 1.35
        const bcz = cz + d / 2 + bd / 2
        const bfloor = new THREE.Mesh(boxGeo, concreteFloorMat)
        bfloor.scale.set(bw, 0.22, bd)
        bfloor.position.set(cx, balcY - 0.11, bcz)
        bfloor.castShadow = hi; bfloor.receiveShadow = hi
        staticRoot.add(bfloor)
        colliders.push({ kind: 'box', cx, cz: bcz, y0: balcY - 0.22, y1: balcY, hx: bw / 2, hz: bd / 2 })
        // перила: дальний край + бока
        const railMat = lam(0x2f3338)
        for (const [px, pz, sx, sz] of [
          [0, bd / 2 - 0.07, bw, 0.1], [-bw / 2 + 0.06, 0, 0.1, bd], [bw / 2 - 0.06, 0, 0.1, bd],
        ] as [number, number, number, number][]) {
          const rail = new THREE.Mesh(boxGeo, railMat)
          rail.scale.set(sx, 1.05, sz)
          rail.position.set(cx + px, balcY + 0.525, bcz + pz)
          rail.castShadow = hi
          staticRoot.add(rail)
          const top = new THREE.Mesh(boxGeo, lam(0x8a9096))
          top.scale.set(sx + 0.08, 0.07, sz + 0.08)
          top.position.set(cx + px, balcY + 1.09, bcz + pz)
          staticRoot.add(top)
          colliders.push({ kind: 'box', cx: cx + px, cz: bcz + pz, y0: balcY, y1: balcY + 1.05, hx: sx / 2, hz: sz / 2 })
        }
        // кронштейны под балконом
        for (const px of [-bw / 2 + 0.35, bw / 2 - 0.35]) {
          const br = new THREE.Mesh(boxGeo, lam(0x5c3a30))
          br.scale.set(0.18, 0.72, 1.05)
          br.position.set(cx + px, y0 + 2.8, cz + d / 2 + 0.5)
          br.rotation.x = 0.5
          br.castShadow = hi
          staticRoot.add(br)
        }
        lootSpots.push({ x: cx, z: bcz, y: balcY + 0.3, tier, inside: false })
      }
    }

    // лут внутри (первый этаж)
    const innerCount = type === 'warehouse' ? 4 : 2 + Math.floor(Math.random() * 2)
    for (let i = 0; i < innerCount; i++) {
      lootSpots.push({ x: cx + (Math.random() - 0.5) * (w - 2.4), z: cz + (Math.random() - 0.5) * (d - 2.4), y: baseY + 0.25, tier, inside: true })
    }
  }

  function townTierOf(b: Building): LootTier {
    for (const t of towns) {
      if (Math.hypot(t.x - b.cx, t.z - b.cz) < t.radius + 30) return t.tier
    }
    return 'common'
  }

  for (const t of towns) {
    for (const b of t.buildings) {
      const baseY = terrainHeight(b.cx, b.cz)
      buildHouse(b, baseY, t.tier)
      // лут во дворе
      if (Math.random() < 0.5) {
        const ang = Math.random() * Math.PI * 2
        lootSpots.push({
          x: b.cx + Math.cos(ang) * (b.w + 3), z: b.cz + Math.sin(ang) * (b.d + 3),
          y: terrainHeight(b.cx + Math.cos(ang) * (b.w + 3), b.cz + Math.sin(ang) * (b.d + 3)) + 0.25,
          tier: t.tier, inside: false,
        })
      }
    }
  }

  // ---------- Дворы и пропы: бочки, ящики, машины, колодцы ----------
  const barrelMats = [
    new THREE.MeshLambertMaterial({ color: 0x8a5a28 }),
    new THREE.MeshLambertMaterial({ color: 0x3f5f40 }),
    new THREE.MeshLambertMaterial({ color: 0x565e63 }),
    new THREE.MeshLambertMaterial({ color: 0x7a3a30 }),
  ]
  const crateMat = new THREE.MeshLambertMaterial({ color: 0x9c7a48 })
  const crateMat2 = new THREE.MeshLambertMaterial({ color: 0x8a6a3c })
  const hoopMat = new THREE.MeshLambertMaterial({ color: 0x333333 })

  function addBarrel(x: number, z: number) {
    // v42 «ПЕРЕСМОТР»: жёсткий предохранитель — бочка НИКОГДА не
    // встаёт на полотно (жёлоб-рассадка 4480 не проверял дороги:
    // бочки стояли на Р-1/Р-3/Р-9 — VLM: «ящик на перекрёстке»)
    if (onAnyRoad(x, z, 4.3)) return
    const y = terrainHeight(x, z)
    if (y < 1.5) return
    const m = new THREE.Mesh(barrelGeo, barrelMats[Math.floor(Math.random() * barrelMats.length)])
    m.position.set(x, y + 0.56, z)
    m.castShadow = hi
    staticRoot.add(m)
    const hoop = new THREE.Mesh(hoopGeo, hoopMat)
    hoop.position.set(x, y + 0.85, z)
    staticRoot.add(hoop)
    colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 1.12, r: 0.46 })
    if (Math.random() < 0.18) lootSpots.push({ x: x + 1, z: z + 0.8, y: y + 0.25, tier: 'common', inside: false })
  }

  const barrelGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.12, 10)
  const hoopGeo = new THREE.CylinderGeometry(0.435, 0.435, 0.07, 10)

  function addCrate(x: number, z: number, stack: number) {
    // v42: ящики — тот же предохранитель (синяя коробка поперёк
    // въезда в Порт закрывала знак «Порт Затон»)
    if (onAnyRoad(x, z, 4.3)) return
    const y = terrainHeight(x, z)
    if (y < 1.5) return
    for (let s = 0; s < stack; s++) {
      const size = 0.95 + Math.random() * 0.25
      const m = new THREE.Mesh(boxGeo, Math.random() < 0.5 ? crateMat : crateMat2)
      m.scale.set(size, size * 0.85, size)
      m.position.set(x + (Math.random() - 0.5) * 0.15, y + size * 0.425 + s * size * 0.85, z + (Math.random() - 0.5) * 0.15)
      m.rotation.y = Math.random() * 0.5
      m.castShadow = hi
      staticRoot.add(m)
    }
    colliders.push({ kind: 'box', cx: x, cz: z, y0: y, y1: y + 1.7, hx: 0.6, hz: 0.6 })
    if (Math.random() < 0.3) lootSpots.push({ x: x + 1.2, z, y: y + 0.25, tier: 'common', inside: false })
  }

  // машина-развалина (низкополи, с лутом; общие материалы — батчится)
  const carPaintMats = [0x6a4a3a, 0x565a5e, 0x6a6a4c, 0x4a5a62, 0x7a5a40].map(c => lam(c))
  const carGlassMat = lam(0x22303c)
  const carWheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 10)
  const carWheelMat = lam(0x1d1d1d)
  function addCarWreck(x: number, z: number, rotY: number) {
    // v42: развалина не на полотне (жёсткий предохранитель)
    if (onAnyRoad(x, z, 5.5)) return
    const y = terrainHeight(x, z)
    if (y < 1.8) return
    const g = new THREE.Group()
    const paintMat = carPaintMats[Math.floor(Math.random() * carPaintMats.length)]
    const body = new THREE.Mesh(boxGeo, paintMat)
    body.scale.set(4.1, 0.85, 1.85)
    body.position.set(0, 0.62, 0)
    body.castShadow = hi
    g.add(body)
    const cabin = new THREE.Mesh(boxGeo, paintMat)
    cabin.scale.set(2.05, 0.75, 1.7)
    cabin.position.set(-0.25, 1.4, 0)
    cabin.castShadow = hi
    g.add(cabin)
    const wsF = new THREE.Mesh(boxGeo, carGlassMat)
    wsF.scale.set(0.1, 0.55, 1.5); wsF.position.set(0.78, 1.42, 0); wsF.rotation.z = 0.35; g.add(wsF)
    const wsB = new THREE.Mesh(boxGeo, carGlassMat)
    wsB.scale.set(0.1, 0.5, 1.5); wsB.position.set(-1.28, 1.4, 0); wsB.rotation.z = -0.3; g.add(wsB)
    for (const sz of [-0.86, 0.86]) {
      const sw = new THREE.Mesh(boxGeo, carGlassMat)
      sw.scale.set(1.7, 0.5, 0.06); sw.position.set(-0.25, 1.42, sz); g.add(sw)
    }
    for (const [wx, wz] of [[-1.35, -0.95], [1.35, -0.95], [-1.35, 0.95], [1.35, 0.95]] as [number, number][]) {
      const w = new THREE.Mesh(carWheelGeo, carWheelMat)
      w.rotation.x = Math.PI / 2
      w.position.set(wx, 0.42, wz)
      g.add(w)
    }
    g.position.set(x, y, z)
    g.rotation.y = rotY
    staticRoot.add(g)
    const swap = Math.abs(Math.sin(rotY)) > 0.5
    colliders.push({ kind: 'box', cx: x, cz: z, y0: y, y1: y + 1.75, hx: swap ? 0.95 : 2.1, hz: swap ? 2.1 : 0.95 })
    if (Math.random() < 0.55) lootSpots.push({ x: x + 2.6, z: z + 0.6, y: y + 0.25, tier: 'mid', inside: false })
  }

  // деревенский колодец
  const wellStoneMat = lam(0x8d8a80)
  const wellHoleMat = lam(0x14181c)
  const wellWoodMat = lam(0x6b4a2f)
  function addWell(x: number, z: number) {
    const y = terrainHeight(x, z)
    if (y < 2) return
    const base = new THREE.Mesh(wellBaseGeo, wellStoneMat)
    base.position.set(x, y + 0.42, z)
    base.castShadow = hi
    staticRoot.add(base)
    const hole = new THREE.Mesh(wellHoleGeo, wellHoleMat)
    hole.position.set(x, y + 0.5, z)
    staticRoot.add(hole)
    for (const dx of [-0.85, 0.85]) {
      const post = new THREE.Mesh(boxGeo, wellWoodMat)
      post.scale.set(0.14, 1.9, 0.14)
      post.position.set(x + dx, y + 1.6, z)
      staticRoot.add(post)
    }
    const beam = new THREE.Mesh(boxGeo, wellWoodMat)
    beam.scale.set(2.1, 0.16, 0.16)
    beam.position.set(x, y + 2.5, z)
    staticRoot.add(beam)
    for (const sgn of [-1, 1]) {
      const slope = new THREE.Mesh(boxGeo, lam(0x5c3a30))
      slope.scale.set(2.4, 0.1, 1.15)
      slope.position.set(x, y + 2.75, z + sgn * 0.42)
      slope.rotation.x = sgn * 0.5
      staticRoot.add(slope)
    }
    colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 0.9, r: 1.15 })
    lootSpots.push({ x: x + 1.8, z: z + 0.5, y: y + 0.25, tier: 'common', inside: false })
  }
  const wellBaseGeo = new THREE.CylinderGeometry(1.0, 1.1, 0.85, 10)
  const wellHoleGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.9, 10)

  // уличный фонарь: столб с кронштейном и светильником
  const lightPoleMat = lam(0x3f444a)
  const lightHeadMat = lam(0xd8d8c0, { emissive: 0x6a6450 })
  // v33 «НОЧНАЯ СМЕНА»: светильники всех уличных фонарей — на
  // ОДНОМ материале; ночью emissive разгорается тёплым
  // «натриевым» светом (палитра day→night в game.ts)
  const lampGlowMats: THREE.MeshLambertMaterial[] = [lightHeadMat as THREE.MeshLambertMaterial]
  // v33: координаты фонарей (для live-тестов: встать у головки)
  const lampSpots: { x: number; z: number; y: number }[] = []
  // v33: тёплое пятно на земле под фонарём (аддитивное, проявляется
  // с ночью — без PointLight на каждый фонарь: 68 фонарей = 68
  // реальных источников света убило бы ФПС; один материал — 1 draw call)
  const lampPoolMat = new THREE.MeshBasicMaterial({
    color: 0xffb45c, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  })
  const lampPoolGeo = new THREE.CircleGeometry(4.6, 14)
  function addStreetlight(x: number, z: number, ang: number) {
    // v42: фонарь не на полотне (ручной фонарь санатория стоял
    // НА Р-4 — живой аудит: (186,201.5), зазор −3.2 м)
    if (onAnyRoad(x, z, 4.3)) return
    const y = terrainHeight(x, z)
    if (y < 1.5) return
    lampSpots.push({ x, z, y })
    const pole = new THREE.Mesh(streetPoleGeo, lightPoleMat)
    pole.position.set(x, y + 2.7, z)
    pole.castShadow = hi
    staticRoot.add(pole)
    const dx = Math.sin(ang), dz = Math.cos(ang)
    const arm = new THREE.Mesh(boxGeo, lightPoleMat)
    arm.scale.set(0.1, 0.1, 1.3)
    arm.position.set(x + dx * 0.6, y + 5.3, z + dz * 0.6)
    arm.rotation.y = ang
    staticRoot.add(arm)
    const head = new THREE.Mesh(boxGeo, lightHeadMat)
    head.scale.set(0.3, 0.14, 0.6)
    head.position.set(x + dx * 1.2, y + 5.22, z + dz * 1.2)
    head.rotation.y = ang
    staticRoot.add(head)
    // v33: пятно света на земле ПОД головкой (аддитив, розжиг ночью)
    const pool = new THREE.Mesh(lampPoolGeo, lampPoolMat)
    pool.rotation.x = -Math.PI / 2
    pool.position.set(x + dx * 1.2, y + 0.05, z + dz * 1.2)
    staticRoot.add(pool)
    colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 5.4, r: 0.15 })
  }
  const streetPoleGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.4, 8)

  // мешки с песком — укрытия
  const sandMats = [lam(0xa39468), lam(0x97885c)]
  function addSandbagWall(x: number, z: number, len: number, horiz: boolean) {
    const y = terrainHeight(x, z)
    const rows = 3
    for (let r = 0; r < rows; r++) {
      const n = Math.floor(len / 0.62) - r
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(boxGeo, Math.random() < 0.5 ? sandMats[0] : sandMats[1])
        m.scale.set(horiz ? 0.6 : 0.36, 0.3, horiz ? 0.36 : 0.6)
        const off = (i - (n - 1) / 2) * 0.64
        m.position.set(x + (horiz ? off : r * 0.09), y + 0.16 + r * 0.28, z + (horiz ? r * 0.09 : off))
        m.rotation.y = (Math.random() - 0.5) * 0.2
        m.castShadow = hi
        staticRoot.add(m)
      }
    }
    colliders.push({
      kind: 'box', cx: x, cz: z, y0: y, y1: y + 0.92,
      hx: horiz ? len / 2 : 0.4, hz: horiz ? 0.4 : len / 2,
    })
  }

  // ------------------------------------------------------------
  // v36 «КАРАУЛ»: СТАНЦИОНАРНЫЙ НСВ-12,7 «УТЁС».
  // Неподвижная опора (тумба на вышке / тренога на земле) — в
  // staticRoot (сольётся со статикой). Вращающаяся голова —
  // отдельные группы в scene: head (азимут) → inner (угол).
  // Голова слита в 4 меша по материалам (mergeGeometries — как
  // роторы турбин): вся артиллерия = 24 draw call на 6 пулемётов.
  // ------------------------------------------------------------
  const turretVisuals: TurretVisual[] = []
  function addTurret(x: number, z: number, floorY: number, baseYaw: number, onTower: boolean) {
    const gunMat = lam(0x3a4046)      // воронёная сталь
    const darkMat = lam(0x2b3036)     // тёмные узлы
    const oliveMat = lam(0x5a5f46)    // оливковый короб
    const brassMat = lam(0xc9a23a)    // латунь ленты
    const steelMat2 = lam(0x4a4f55)   // опора

    // ---- НЕПОДВИЖНАЯ ОПОРА ----
    // VLM-дефектовка волна 1: у мешков (верх ~0.87–0.92) ствол оси
    // +1.01 просаживался в укрытие на экране (зазор 9–14 см — на
    // 720p читалось как «проход сквозь мешки»). Тренога ВЫШЕ:
    // пивот 1.02, ось ствола +1.18 → над бруствером 26–33 см
    const pivotH = onTower ? 1.30 : 1.02
    if (onTower) {
      // тумба-пьедестал: ствол (ось на +1.46) идёт НАД парапетом
      // (верх 1.10) — сектор по вертикали без самопрострела
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, pivotH, 10), steelMat2)
      ped.position.set(x, floorY + pivotH / 2, z)
      ped.castShadow = hi
      staticRoot.add(ped)
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.09, 12), steelMat2)
      flange.position.set(x, floorY + 0.05, z)
      flange.castShadow = hi
      staticRoot.add(flange)
      for (let i = 0; i < 4; i++) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 6), darkMat)
        bolt.position.set(x + Math.cos(i * Math.PI / 2) * 0.25, floorY + 0.11, z + Math.sin(i * Math.PI / 2) * 0.25)
        staticRoot.add(bolt)
      }
      colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: floorY, y1: floorY + pivotH, r: 0.22 })
      // VLM волна 1: узел «тумба→пулемёт» не читался — хомут-воротник
      // поверх тумбы (чёткая ступенька перехода к цапфе)
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 10), darkMat)
      collar.position.set(x, floorY + pivotH - 0.02, z)
      collar.castShadow = hi
      staticRoot.add(collar)
    } else {
      // станок-тренога: 3 ноги по 120°, наклон ~33°, ступни-пятки
      const legGeo = new THREE.BoxGeometry(0.07, 1.18, 0.09)
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3 + 0.5
        const fx = x + Math.cos(a) * 0.62, fz = z + Math.sin(a) * 0.62
        const leg = new THREE.Mesh(legGeo, steelMat2)
        leg.position.set((x + fx) / 2, floorY + pivotH / 2 - 0.03, (z + fz) / 2)
        leg.quaternion.setFromAxisAngle(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), 0.58)
        leg.castShadow = hi
        staticRoot.add(leg)
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.22), darkMat)
        foot.position.set(fx, floorY + 0.03, fz)
        foot.rotation.y = -a
        staticRoot.add(foot)
      }
      // втулка-пятник под цапфой
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.36, 8), darkMat)
      hub.position.set(x, floorY + 0.84, z)
      staticRoot.add(hub)
      colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: floorY, y1: floorY + 0.86, r: 0.24 })
      // ящик боеприпасов у гнезда + гильзы после смены
      const crate = new THREE.Mesh(boxGeo, oliveMat)
      crate.scale.set(0.78, 0.42, 0.5)
      crate.position.set(x - 1.15, floorY + 0.21, z + 0.3)
      crate.rotation.y = 0.4
      crate.castShadow = hi
      staticRoot.add(crate)
      const crateLid = new THREE.Mesh(boxGeo, darkMat)
      crateLid.scale.set(0.8, 0.06, 0.52)
      crateLid.position.set(x - 1.15, floorY + 0.44, z + 0.3)
      crateLid.rotation.y = 0.4
      staticRoot.add(crateLid)
      const casingGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.055, 5)
      const rnd = mulberry32(Math.floor(x * 17 + z * 3))
      for (let i = 0; i < 9; i++) {
        const cz2 = casingGeo.clone()
        const m4 = new THREE.Matrix4()
          .makeRotationZ(Math.PI / 2 + (rnd() - 0.5) * 0.3)
          .premultiply(new THREE.Matrix4().makeRotationY(rnd() * Math.PI * 2))
        m4.setPosition(x + (rnd() - 0.5) * 1.6, floorY + 0.028, z + (rnd() - 0.5) * 1.6)
        cz2.applyMatrix4(m4)
        const cm = new THREE.Mesh(cz2, brassMat)
        staticRoot.add(cm)
      }
    }

    // ---- ВРАЩАЮЩАЯСЯ ГОЛОВА (сливается по материалам) ----
    // локальные оси: вперёд = -Z (как взгляд игрока), ось ствола y+0.16
    const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number, rx = 0, ry = 0) => {
      const m4 = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0))
      m4.setPosition(px, py, pz)
      const g = geo.clone().applyMatrix4(m4)
      let arr = buckets.get(mat)
      if (!arr) { arr = []; buckets.set(mat, arr) }
      arr.push(g)
    }
    const barrelGeo = new THREE.CylinderGeometry(0.042, 0.042, 1.35, 8)
    const ringGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.055, 8)
    const brakeGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8)
    const cyl = (r: number, h: number, seg = 8) => new THREE.CylinderGeometry(r, r, h, seg)
    // цапфа + ствольная коробка + крышка (цапфа крупнее — узел
    // «опора→оружие» читается и издалека)
    mk(new THREE.BoxGeometry(0.2, 0.3, 0.26), darkMat, 0, 0.02, 0.12)
    mk(new THREE.BoxGeometry(0.3, 0.24, 0.88), gunMat, 0, 0.1, 0.3)
    mk(new THREE.BoxGeometry(0.32, 0.05, 0.9), darkMat, 0, 0.235, 0.3)
    // ствол вдоль -Z (ось цилиндра +Y → поворот X на 90°)
    mk(barrelGeo, gunMat, 0, 0.16, -0.82, Math.PI / 2)
    // рёбра-радиатор ствола
    for (const rz of [-0.38, -0.63, -0.88, -1.13]) mk(ringGeo, darkMat, 0, 0.16, rz, Math.PI / 2)
    // дульный тормоз + торец
    mk(brakeGeo, darkMat, 0, 0.16, -1.47, Math.PI / 2)
    mk(cyl(0.068, 0.03), darkMat, 0, 0.16, -1.565, Math.PI / 2)
    // короб с лентой (правый борт) + горловина
    mk(new THREE.BoxGeometry(0.38, 0.28, 0.44), oliveMat, 0.33, 0.02, 0.32)
    mk(new THREE.BoxGeometry(0.4, 0.045, 0.46), darkMat, 0.33, 0.17, 0.32)
    // лента: 5 звеньев дугой от короба к приёмнику
    for (let i = 0; i < 5; i++) {
      const t = i / 4
      mk(new THREE.BoxGeometry(0.05, 0.045, 0.1), brassMat,
        0.31 - t * 0.17, 0.2 + Math.sin(t * Math.PI) * 0.05, 0.27 - t * 0.09)
    }
    // рукоятки-«бабочка» + спуская скоба
    mk(new THREE.BoxGeometry(0.1, 0.17, 0.035), darkMat, -0.14, 0.24, 0.78)
    mk(new THREE.BoxGeometry(0.1, 0.17, 0.035), darkMat, 0.14, 0.24, 0.78)
    mk(cyl(0.022, 0.3), darkMat, 0, 0.24, 0.78, 0, Math.PI / 2)
    mk(cyl(0.02, 0.16), darkMat, 0, 0.14, 0.82, 0, Math.PI / 2)
    // прицельная стойка + козырёк
    mk(new THREE.BoxGeometry(0.04, 0.13, 0.05), darkMat, 0, 0.32, 0.04)
    mk(new THREE.BoxGeometry(0.09, 0.035, 0.1), darkMat, 0, 0.39, 0.05)
    // рукоять перезарядки (слева, назад-вверх)
    mk(cyl(0.025, 0.3), gunMat, -0.19, 0.18, 0.52, Math.PI / 2 + 0.5)

    const head = new THREE.Group()
    head.position.set(x, floorY + pivotH, z)
    head.rotation.y = baseYaw
    const inner = new THREE.Group()
    head.add(inner)
    for (const [mat, geos] of buckets) {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
      if (!merged) continue
      const m = new THREE.Mesh(merged, mat)
      m.castShadow = hi
      inner.add(m)
    }
    scene.add(head)
    turretVisuals.push({ head, inner, muzzle: new THREE.Vector3(0, 0.16, -1.58) })
  }

  // вертолётная площадка (на военной базе)
  const helipadMat = lam(0x3c3f42)
  const helipadLineMat = lam(0xd8d8d0, { basic: true })
  function addHelipad(x: number, z: number) {
    const y = terrainHeight(x, z)
    const pad = new THREE.Mesh(helipadGeo, helipadMat)
    pad.position.set(x, y + 0.06, z)
    pad.receiveShadow = hi
    staticRoot.add(pad)
    const bar1 = new THREE.Mesh(boxGeo, helipadLineMat)
    bar1.scale.set(0.55, 0.1, 4.6); bar1.position.set(x - 1.2, y + 0.12, z); staticRoot.add(bar1)
    const bar2 = new THREE.Mesh(boxGeo, helipadLineMat)
    bar2.scale.set(0.55, 0.1, 4.6); bar2.position.set(x + 1.2, y + 0.12, z); staticRoot.add(bar2)
    const bar3 = new THREE.Mesh(boxGeo, helipadLineMat)
    bar3.scale.set(2.4, 0.1, 0.55); bar3.position.set(x, y + 0.12, z); staticRoot.add(bar3)
    lootSpots.push({ x: x - 4, z: z + 4, y: y + 0.25, tier: 'military', inside: false })
    lootSpots.push({ x: x + 4, z: z - 4, y: y + 0.25, tier: 'military', inside: false })
  }
  const helipadGeo = new THREE.CylinderGeometry(7.5, 7.5, 0.08, 24)

  // деревянный док на сваях (у порта, над водой — по нему можно ходить)
  const dockPlankMat = lam(0x7a6248)
  const dockPostMat = lam(0x5f4a34)
  const dockPostGeo = new THREE.CylinderGeometry(0.18, 0.2, 3.4, 7)
  function addDock(x0: number, z0: number, dx: number, dz: number, len: number) {
    const steps = Math.ceil(len / 4)
    for (let i = 0; i < steps; i++) {
      const px = x0 + dx * (i * 4 + 2), pz = z0 + dz * (i * 4 + 2)
      const deck = new THREE.Mesh(boxGeo, dockPlankMat)
      deck.scale.set(dx !== 0 ? 4.2 : 3.4, 0.28, dx !== 0 ? 3.4 : 4.2)
      deck.position.set(px, 0.98, pz)
      deck.castShadow = hi; deck.receiveShadow = hi
      staticRoot.add(deck)
      for (const [ox, oz] of [[-1.3, -1.3], [1.3, 1.3]] as [number, number][]) {
        const post = new THREE.Mesh(dockPostGeo, dockPostMat)
        post.position.set(px + (dx !== 0 ? 0 : ox), 0, pz + (dx !== 0 ? oz : 0))
        staticRoot.add(post)
      }
    }
    const cx = x0 + dx * len / 2, cz = z0 + dz * len / 2
    const along = Math.abs(dx) > 0
    colliders.push({ kind: 'box', cx, cz, y0: 0.7, y1: 1.12, hx: along ? len / 2 : 1.7, hz: along ? 1.7 : len / 2 })
    lootSpots.push({ x: x0 + dx * (len - 2), z: z0 + dz * (len - 2), y: 1.35, tier: 'mid', inside: false })
    lootSpots.push({ x: x0 + dx * 4, z: z0 + dz * 4, y: 1.35, tier: 'mid', inside: false })
  }

  // не пересекается ли точка со зданием
  const allBuildings: Building[] = []
  for (const t of towns) allBuildings.push(...t.buildings)
  function overlapsBuilding(x: number, z: number, margin: number): boolean {
    for (const b of allBuildings) {
      if (Math.abs(x - b.cx) < b.w / 2 + margin && Math.abs(z - b.cz) < b.d / 2 + margin) return true
    }
    return false
  }

  // расстановка: дворы, машины, колодцы
  // v39 «ПРЯМОТА»: пропсы (бочки/ящики/машины/фонари) больше НЕ
  // ставятся на ДОРОЖНОЕ ПОЛОТНО — дороги идут через центры
  // городов, и ящик посреди асфальта читался как «разрыв дороги»
  // (репорт игрока: «дорога прерывается, сколотый асфальт»)
  // v42 «ПЕРЕСМОТР»: + тропа АРТЕЗИАН — бочки у нижней станции
  // стояли на тропе (VLM: «бочка посреди дороги»)
  function onAnyRoad(x: number, z: number, pad: number): boolean {
    for (const [ai, bi] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
      const abx = b.x - a.x, abz = b.z - a.z
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)) < pad) return true
    }
    for (let s = 0; s < DIRT_ROAD_PTS.length - 1; s++) {
      const [ax, az] = DIRT_ROAD_PTS[s], [bx2, bz2] = DIRT_ROAD_PTS[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < pad) return true
    }
    for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
      const [ax, az] = ARTESIAN_PATH[s], [bx2, bz2] = ARTESIAN_PATH[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < pad) return true
    }
    return false
  }
  for (const t of towns) {
    // v24 «ГЛУБИНА»: у карьера случайные пропсы не раскидываем —
    // радиус «города» накрывает котлован; бочки/ящики ставим вручную
    // на бермах (блок карьера ниже)
    if (t.kind === 'quarry') continue
    // v25 «ЗЕНИТ»: обсерватория — научная станция, случайные
    // бочки/разбитые машины не раскидываем (всё вручную в блоке ниже)
    if (t.kind === 'observatory') continue
    // v26 «СОСНА»: санаторий — курортная зона: рандомные развалины
    // не в духе места, всё ставим вручную (блок санатория ниже)
    if (t.kind === 'sanatorium') continue
    // v31 «ЗАСОВ»: тюрьма — весь реквизит вручную (стены/вышки/
    // камеры/плац): случайные бочки/разбитые машины не в духе зоны
    if (t.kind === 'prison') continue
    // v32 «БЛАГОВЕСТ»: церковь — весь реквизит вручную (купола/
    // ограда/погост/колокол): случайные бочки и машины на святой
    // земле не ставим
    if (t.kind === 'watertower') continue
    const rand2 = mulberry32(Math.floor((t.x + 1000) * 31 + t.z))
    const propsN = t.kind === 'military' || t.kind === 'port' || t.kind === 'airstrip' ? 10 : 6
    for (let i = 0; i < propsN; i++) {
      const ang = rand2() * Math.PI * 2
      const dist = 12 + rand2() * (t.radius - 16)
      const px = t.x + Math.cos(ang) * dist
      const pz = t.z + Math.sin(ang) * dist
      if (overlapsBuilding(px, pz, 1.6)) continue
      if (onRunwayPad(px, pz)) continue   // v17: пропы не на ВПП
      if (onAirstripKeepOut(px, pz)) continue
      if (onAnyRoad(px, pz, 5.5)) continue // v39: бочки/ящики не на полотне
      if (rand2() < 0.55) addBarrel(px, pz)
      else addCrate(px, pz, rand2() < 0.35 ? 2 : 1)
    }
    const cars = t.kind === 'village' ? 1 : 2
    for (let i = 0; i < cars; i++) {
      const ang = rand2() * Math.PI * 2
      const dist = 15 + rand2() * (t.radius - 20)
      const px = t.x + Math.cos(ang) * dist
      const pz = t.z + Math.sin(ang) * dist
      if (overlapsBuilding(px, pz, 3.4)) continue
      if (onRunwayPad(px, pz)) continue   // v17: машины не на ВПП
      if (onAirstripKeepOut(px, pz)) continue
      if (onAnyRoad(px, pz, 6.5)) continue // v39: развалины не на полотне
      addCarWreck(px, pz, Math.floor(rand2() * 2) * Math.PI / 2 + (rand2() - 0.5) * 0.4)
    }
    if (t.kind === 'village' || t.kind === 'farm') {
      const wx = t.x + (rand2() - 0.5) * t.radius * 0.7
      const wz = t.z + (rand2() - 0.5) * t.radius * 0.7
      if (!overlapsBuilding(wx, wz, 2.6) && !onAnyRoad(wx, wz, 5.5)) addWell(wx, wz)
    }
    // уличные фонари вдоль «улиц» (рука — к центру города)
    const lights = t.kind === 'village' ? 3 : t.kind === 'military' || t.kind === 'ruins' ? 2 : 5
    for (let i = 0; i < lights; i++) {
      const ang = rand2() * Math.PI * 2
      const dist = 12 + rand2() * (t.radius * 0.55)
      const lx = t.x + Math.cos(ang) * dist
      const lz = t.z + Math.sin(ang) * dist
      if (overlapsBuilding(lx, lz, 2.4)) continue
      if (onRunwayPad(lx, lz)) continue   // v17: фонари не на ВПП
      if (onAirstripKeepOut(lx, lz)) continue
      if (onAnyRoad(lx, lz, 5.0)) continue // v39: фонари не на полотне
      addStreetlight(lx, lz, Math.atan2(t.x - lx, t.z - lz))
    }
  }

  // военная база: мешки + вертолётная площадка
  {
    const mil = towns[6]
    if (mil && mil.kind === 'military') {
      addSandbagWall(mil.x - 30, mil.z - 20, 5.2, true)
      addSandbagWall(mil.x + 25, mil.z + 15, 5.2, false)
      addSandbagWall(mil.x - 10, mil.z + 40, 4.6, true)
      addHelipad(mil.x + 55, mil.z - 50)
      // v36 «КАРАУЛ»: два «УТЁСА» в мешочных гнёздах — за стеной A
      // (западный край, смотрит наружу от центра базы) и за стеной B
      // (восточный край, смотрит на восток). Пол — рельеф (флаттен 190)
      addTurret(mil.x - 30, mil.z - 20 + 0.6, terrainHeight(mil.x - 30, mil.z - 20 + 0.6), Math.atan2(0.83, 0.55), false)
      addTurret(mil.x + 25 - 0.6, mil.z + 15, terrainHeight(mil.x + 25 - 0.6, mil.z + 15), -Math.PI / 2, false)
    }
  }

  // порт: деревянный док над водой
  {
    const port = towns[9]
    if (port && port.kind === 'port') {
      addDock(port.x + 148, port.z - 10, 1, 0, 26)
    }
  }

  // ============================================================
  // v16 «ЗАПРАВКА»: АЗС «ГАЛОГЕН» — новая локация на Р-10
  // (Порт → Железногорск): магазин, навес, колонки, взрывные
  // бочки. Бонус: точки бочек у складов по всему острову.
  // ============================================================
  const barrelSpots: { x: number; z: number }[] = []

  function addGasStation(cx: number, cz: number) {
    const y = meshHeight(cx, cz)
    if (y < 2.5) return
    // v16 БАГФИКС: станция ОСЕВО-ВЫРОВНЕНА (yaw=0) — коллайдеры-АABB
    // совпадают с визуалом (повёрнутая версия давала «фантомные стены»)
    const g = new THREE.Group()
    g.position.set(cx, y, cz)
    const toW = (lx: number, lz: number): [number, number] => [cx + lx, cz + lz]

    const concMat = lam(0x9a968e)
    const whiteMat = lam(0xd8d4c8)
    const trimMat = lam(0xb03a30)
    const darkMat = lam(0x3c4046)
    const pumpMat = lam(0xc23a2c)

    // ---- бетонная площадка ----
    const pad = new THREE.Mesh(boxGeo, concMat)
    pad.scale.set(15, 0.12, 11)
    pad.position.set(0, 0.06, 0)
    pad.receiveShadow = hi
    g.add(pad)

    // ---- магазин-киоск (дальняя сторона) ----
    {
      const shop = new THREE.Group()
      shop.position.set(0, 0, -4.4)
      const body = new THREE.Mesh(boxGeo, whiteMat)
      body.scale.set(8, 3.2, 4.4)
      body.position.set(0, 1.6, 0)
      body.castShadow = hi; body.receiveShadow = hi
      shop.add(body)
      // плоская крыша с парапетом
      const roof = new THREE.Mesh(boxGeo, concMat)
      roof.scale.set(8.5, 0.3, 4.9)
      roof.position.set(0, 3.3, 0)
      roof.castShadow = hi
      shop.add(roof)
      // витрина + дверь (к навесу)
      const win = new THREE.Mesh(boxGeo, lam(0x9fb6c2, { transparent: true, opacity: 0.55 }))
      win.scale.set(4.6, 1.3, 0.08)
      win.position.set(-1.2, 1.7, 2.24)
      shop.add(win)
      const door = new THREE.Mesh(boxGeo, darkMat)
      door.scale.set(1.1, 2.1, 0.1)
      door.position.set(2.9, 1.05, 2.24)
      shop.add(door)
      // красная полоса фасада
      const bandF = new THREE.Mesh(boxGeo, trimMat)
      bandF.scale.set(8.02, 0.5, 0.06)
      bandF.position.set(0, 2.6, 2.23)
      shop.add(bandF)
      g.add(shop)
      const [scx, scz] = toW(0, -4.4)
      colliders.push({ kind: 'box', cx: scx, cz: scz, y0: y, y1: y + 3.45, hx: 4.25, hz: 2.45 })
    }

    // ---- навес над колонками ----
    {
      const canopy = new THREE.Group()
      canopy.position.set(0, 0, 1.6)
      const slab = new THREE.Mesh(boxGeo, whiteMat)
      slab.scale.set(12, 0.4, 6.4)
      slab.position.set(0, 4.5, 0)
      slab.castShadow = hi
      canopy.add(slab)
      // красная кромка навеса
      for (const dz of [-3.18, 3.18]) {
        const trim = new THREE.Mesh(boxGeo, trimMat)
        trim.scale.set(12.04, 0.44, 0.08)
        trim.position.set(0, 4.5, dz)
        canopy.add(trim)
      }
      // 4 колонны-опоры
      for (const [px, pz] of [[-5.4, -2.7], [5.4, -2.7], [-5.4, 2.7], [5.4, 2.7]] as [number, number][]) {
        const col = new THREE.Mesh(boxGeo, concMat)
        col.scale.set(0.42, 4.3, 0.42)
        col.position.set(px, 2.15, pz)
        col.castShadow = hi
        canopy.add(col)
        const [wx, wz] = toW(px, 1.6 + pz)
        colliders.push({ kind: 'cylinder', cx: wx, cz: wz, y0: y, y1: y + 4.3, r: 0.34 })
      }
      g.add(canopy)
    }

    // ---- две топливные колонки на островках ----
    for (const px of [-2.6, 2.6]) {
      const base = new THREE.Mesh(boxGeo, concMat)
      base.scale.set(1.5, 0.28, 1.1)
      base.position.set(px, 0.14, 1.6)
      base.receiveShadow = hi
      g.add(base)
      const pump = new THREE.Mesh(boxGeo, pumpMat)
      pump.scale.set(0.66, 1.15, 0.5)
      pump.position.set(px, 0.86, 1.6)
      pump.castShadow = hi
      g.add(pump)
      const top = new THREE.Mesh(boxGeo, darkMat)
      top.scale.set(0.72, 0.24, 0.56)
      top.position.set(px, 1.55, 1.6)
      g.add(top)
      // шланг к «бензоколонке» — дуга
      const hose = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 6, 10, Math.PI), darkMat)
      hose.position.set(px + 0.5, 1.05, 1.6)
      hose.rotation.y = Math.PI / 2
      g.add(hose)
      const [wx, wz] = toW(px, 1.6)
      colliders.push({ kind: 'cylinder', cx: wx, cz: wz, y0: y, y1: y + 1.7, r: 0.5 })
    }

    // ---- бочки: восточный край площадки + пара у западного ----
    // (не у стены магазина — раньше попадали внутрь его AABB)
    for (const [lx, lz] of [[6.8, -2.6], [6.8, -1.4], [6.8, -0.2], [-6.6, 2.9], [-6.6, 4.1]] as [number, number][]) {
      const [wx, wz] = toW(lx, lz)
      if (terrainHeight(wx, wz) > 1.5) barrelSpots.push({ x: wx, z: wz })
    }

    // ---- вывеска-пилон у дороги (к северо-востоку от станции) ----
    {
      const px = 476.6, pz = 179.7
      const py = meshHeight(px, pz)
      if (py > 2.5) {
        const pylon = new THREE.Group()
        pylon.position.set(px, py, pz)
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.5, 8), lam(0x8a9096))
        pole.position.set(0, 3.25, 0)
        pole.castShadow = hi
        pylon.add(pole)
        const panel = textPanel(2.6, 1.5, (gc, w, h) => {
          gc.fillStyle = '#b02020'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#ffffff'
          gc.lineWidth = 5
          gc.strokeRect(5, 5, w - 10, h - 10)
          gc.fillStyle = '#ffffff'
          gc.font = 'bold 34px Arial'
          gc.textAlign = 'center'
          gc.textBaseline = 'middle'
          gc.fillText('АЗС', w / 2, 34)
          gc.font = 'bold 22px Arial'
          gc.fillText('«ГАЛОГЕН»', w / 2, 70)
          gc.font = 'bold 15px Arial'
          gc.fillStyle = '#ffe066'
          gc.fillText('БЕНЗИН · ДТ · ГАЗ', w / 2, h - 20)
        })
        panel.position.set(0, 5.6, 0.08)
        pylon.add(panel)
        const back2 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), lam(0x9aa0a6))
        back2.position.set(0, 5.6, -0.08)
        back2.rotation.y = Math.PI
        pylon.add(back2)
        // пилон смотрит ЛИЦОМ на трассу (Р-10 к юго-западу от него)
        pylon.rotation.y = Math.PI / 2 + 0.595
        staticRoot.add(pylon)
        colliders.push({ kind: 'cylinder', cx: px, cz: pz, y0: py, y1: py + 6.5, r: 0.22 })
      }
    }

    staticRoot.add(g)

    // ---- лут на АЗС ----
    const lootAt = (lx: number, lz: number) => {
      const [wx, wz] = toW(lx, lz)
      lootSpots.push({ x: wx, z: wz, y: terrainHeight(wx, wz) + 0.25, tier: 'mid', inside: false })
    }
    lootAt(5.8, -1.5)   // у бочек (восточный край)
    lootAt(2.9, 2.0)    // у колонки
    lootAt(-4.0, 2.6)   // под навесом
    lootAt(6.4, 3.4)    // угол площадки
    lootSpots.push({ x: cx, z: cz - 4.4, y: y + 0.25, tier: 'mid', inside: true })
  }

  // АЗС «Галоген» на Р-10 (Порт → Железногорск): 22 м от оси дороги,
  // осево-выровненная площадка на плоском краю «плашки» Порта
  addGasStation(465, 172)

  // ============================================================
  // v17 «БЕРЁЗА»: ВОЕННЫЙ АЭРОДРОМ — ВПП 170×26 м с разметкой и
  // огнями, разбитый Ан-2 на полосе, диспетчерская вышка (2 марша,
  // обзорная площадка + навес), ветровой конус, рулёжная площадка.
  // Полоса — часть физики мира: плоская «плашка» towns-layout.
  // ============================================================
  function onRunwayPad(x: number, z: number): boolean {
    return Math.abs(x - 655) < 24 && Math.abs(z + 80) < 98
  }
  // v17: «чистые зоны» аэродрома: вышка с маршами и Ан-2 — там не
  // ставим случайные пропы/фонари/бочки (могли перекрыть вход на лестницу)
  function onAirstripKeepOut(x: number, z: number): boolean {
    if (Math.abs(x - 612) < 7.5 && Math.abs(z + 14) < 16) return true   // вышка + оба марша
    if (Math.abs(x - 650) < 26 && Math.abs(z + 22) < 18) return true   // Ан-2 + оторванное крыло
    return false
  }
  {
    const air = towns.find(t => t.kind === 'airstrip')
    if (air) {
      const RX = 655, RZ = -80, RLEN = 170, RW = 26
      const baseY = terrainHeight(RX, RZ)
      const asphMat = lam(0x4c4c4a)
      applyWorldTexture(asphMat as THREE.MeshLambertMaterial, makeConcreteTexture(), 0.3, 0.4, 'xz')
      const paintMat = lam(0xd8d4c8)
      const lightPostMat = lam(0x3f444a)
      const bulbMat = lam(0xfff2c0, { emissive: 0x8a8260, basic: true })

      // ---- полотно ВПП ----
      const rw = new THREE.Mesh(boxGeo, asphMat)
      rw.scale.set(RW, 0.14, RLEN)
      rw.position.set(RX, baseY + 0.07, RZ)
      rw.receiveShadow = hi
      staticRoot.add(rw)
      // грунтовая обочина (щебень)
      const shMat = lam(0x8a8070)
      const shoulder = new THREE.Mesh(boxGeo, shMat)
      shoulder.scale.set(RW + 14, 0.06, RLEN + 14)
      shoulder.position.set(RX, baseY + 0.03, RZ)
      shoulder.receiveShadow = hi
      staticRoot.add(shoulder)

      // ---- разметка: осевые штрихи ----
      for (let z = RZ - RLEN / 2 + 10; z < RZ + RLEN / 2 - 10; z += 12) {
        const dash = new THREE.Mesh(boxGeo, paintMat)
        dash.scale.set(0.9, 0.02, 6)
        dash.position.set(RX, baseY + 0.15, z)
        staticRoot.add(dash)
      }
      // пороговые полосы (6 шт с каждой стороны)
      for (const end of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const bar = new THREE.Mesh(boxGeo, paintMat)
          bar.scale.set(1.7, 0.02, 8)
          bar.position.set(RX - 10 + i * 4, baseY + 0.15, RZ + end * (RLEN / 2 - 8))
          staticRoot.add(bar)
        }
      }
      // номера торцов: «36» (север) и «18» (юг)
      const mkNum = (label: string, z: number, flip: number) => {
        const panel = textPanel(9, 9, (gc, w, h) => {
          gc.fillStyle = '#e8e4da'
          gc.font = 'bold 96px Arial'
          gc.textAlign = 'center'
          gc.textBaseline = 'middle'
          gc.fillText(label, w / 2, h / 2)
        }, 60, 60)
        panel.rotation.x = -Math.PI / 2
        panel.rotation.z = flip
        panel.position.set(RX, baseY + 0.16, z)
        staticRoot.add(panel)
      }
      mkNum('36', RZ - RLEN / 2 + 24, Math.PI)
      mkNum('18', RZ + RLEN / 2 - 24, 0)

      // ---- рулёжная площадка + соединение к ангарам ----
      const apron = new THREE.Mesh(boxGeo, asphMat)
      apron.scale.set(24, 0.12, 30)
      apron.position.set(612, baseY + 0.06, -32)
      apron.receiveShadow = hi
      staticRoot.add(apron)
      const taxi = new THREE.Mesh(boxGeo, asphMat)
      taxi.scale.set(24, 0.12, 8)
      taxi.position.set(628, baseY + 0.06, -32)
      taxi.receiveShadow = hi
      staticRoot.add(taxi)

      // ---- Огни ВПП: белые столбики вдоль краёв (по 9), зелёный
      // торец «36» и красный «18» — торцевые ----
      for (let i = 0; i < 9; i++) {
        const z = RZ - RLEN / 2 + 10 + i * (RLEN - 20) / 8
        for (const sx of [RX - RW / 2 - 1.2, RX + RW / 2 + 1.2]) {
          const post = new THREE.Mesh(boxGeo, lightPostMat)
          post.scale.set(0.1, 0.55, 0.1)
          post.position.set(sx, baseY + 0.3, z)
          staticRoot.add(post)
          const bulb = new THREE.Mesh(boxGeo, bulbMat)
          bulb.scale.set(0.16, 0.12, 0.16)
          bulb.position.set(sx, baseY + 0.62, z)
          staticRoot.add(bulb)
        }
      }
      for (const [z, col] of [[RZ - RLEN / 2 + 1.5, 0x2c8c3c], [RZ + RLEN / 2 - 1.5, 0xb03428]] as [number, number][]) {
        for (let i = 0; i < 5; i++) {
          const bulb = new THREE.Mesh(boxGeo, lam(col, { emissive: col / 8, basic: true }))
          bulb.scale.set(0.2, 0.14, 0.2)
          bulb.position.set(RX - 10 + i * 5, baseY + 0.2, z)
          staticRoot.add(bulb)
        }
      }

      // ---- Разбитый Ан-2 (не долетел до полосы) ----
      // v17 БАГФИКС: части считались в МИРОВЫХ координатах со зеркальным
      // знаком по Z — кабина/капот/киль «висели» в 3-5 м от фюзеляжа.
      // Теперь всё в ЛОКАЛЬНЫХ координатах группы (ось вдоль X, нос +X),
      // группа поворачивается один раз — стыковка частей гарантирована.
      {
        const wx = RX - 2, wz = RZ + 58 // южная часть ВПП
        const rot = 0.62
        const planeMat = lam(0x64704f)
        const planeMat2 = lam(0x59634a)
        const glassMat = lam(0x28323c)
        const rustMat = lam(0x7a5636)
        const wreck = new THREE.Group()
        wreck.position.set(wx, baseY, wz)
        wreck.rotation.y = rot
        const addPart = (mesh: THREE.Mesh, lx: number, ly: number, lz: number) => {
          mesh.position.set(lx, ly, lz)
          if (hi) mesh.castShadow = true
          wreck.add(mesh)
        }
        // фюзеляж: ось вдоль X, нос (+X) тоньше, хвост шире; лёгкий нос-вверх
        const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.06, 9.2, 10), planeMat)
        fus.rotation.z = -Math.PI / 2 + 0.045
        addPart(fus, 0, 0.98, 0)
        // мотогондола (нос) + воздушный винт снят (лежит рядом на земле)
        const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.84, 1.6, 10), planeMat2)
        cowl.rotation.z = -Math.PI / 2 + 0.045
        addPart(cowl, 5.1, 1.06, 0)
        const hub = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), rustMat)
        addPart(hub, 6.0, 1.1, 0)
        // кабина (разбитый фонарь) — прямо над фюзеляжем за двигателем
        const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.92, 2.1, 8, 1, true), glassMat)
        cab.rotation.z = -Math.PI / 2 + 0.045
        addPart(cab, 2.5, 1.12, 0)
        // крыло ЦЕЛОЕ (низкое, слегка V) + законцовка задрана вверх
        const wing = new THREE.Mesh(boxGeo, planeMat)
        wing.scale.set(2.0, 0.16, 9.4)
        addPart(wing, 0.4, 1.9, 0)
        const tip = new THREE.Mesh(boxGeo, planeMat2)
        tip.scale.set(1.8, 0.14, 2.6)
        tip.rotation.x = 0.5
        addPart(tip, 0.4, 2.35, 5.2)
        // хвост: киль + стабилизатор (на хвостовом конце фюзеляжа)
        const fin = new THREE.Mesh(boxGeo, planeMat)
        fin.scale.set(1.7, 2.5, 0.14)
        addPart(fin, -4.35, 1.95, 0)
        const stab = new THREE.Mesh(boxGeo, planeMat2)
        stab.scale.set(1.05, 0.12, 3.3)
        addPart(stab, -4.5, 1.42, 0)
        // шасси: две стойки-колеса (одна подломлена)
        for (const [lx, lz, ly] of [[1.2, 1.0, 0.34], [1.2, -1.0, 0.2]] as [number, number, number][]) {
          const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.55, 8), rustMat)
          addPart(gear, lx, ly, lz)
        }
        staticRoot.add(wreck)
        // второе крыло ОТОРВАНО — лежит в 15 м на грунте (вне группы)
        const wing2 = new THREE.Mesh(boxGeo, planeMat2)
        wing2.scale.set(7.8, 0.15, 1.8)
        wing2.rotation.set(0, rot + 0.9, 0.06)
        wing2.position.set(wx - 16, baseY + 0.22, wz - 11)
        wing2.castShadow = hi
        staticRoot.add(wing2)
        // сорванные лопасти винта — на полосе у носа
        for (const [bx, bz, br] of [[wx - 7, wz + 5, 0.4], [wx - 5.5, wz + 6.5, 1.1]] as [number, number, number][]) {
          const blade = new THREE.Mesh(boxGeo, rustMat)
          blade.scale.set(0.22, 3.3, 0.1)
          blade.position.set(bx, baseY + 0.15, bz)
          blade.rotation.set(Math.PI / 2 - 0.12, br, 0)
          staticRoot.add(blade)
        }
        // коллайдеры: AABB повернутого фюзеляжа (9.2×2.1 при 35°) + крылья
        colliders.push({ kind: 'box', cx: wx, cz: wz, y0: baseY, y1: baseY + 1.9, hx: 4.4, hz: 3.5 })
        colliders.push({ kind: 'box', cx: wx, cz: wz, y0: baseY + 1.4, y1: baseY + 2.0, hx: 2.9, hz: 3.9 })
        colliders.push({ kind: 'box', cx: wx - 16, cz: wz - 11, y0: baseY, y1: baseY + 0.6, hx: 2.6, hz: 3.4 })
        // лут у обломков — военный тир
        lootSpots.push({ x: wx + 3.5, z: wz - 3, y: baseY + 0.4, tier: 'military', inside: false })
        lootSpots.push({ x: wx - 15.5, z: wz - 9.5, y: baseY + 0.4, tier: 'military', inside: false })
        lootSpots.push({ x: wx - 6.5, z: wz + 4.5, y: baseY + 0.4, tier: 'mid', inside: false })
        // бочки у обломков (топливо из баков)
        barrelSpots.push({ x: wx - 7, z: wz + 5 })
        barrelSpots.push({ x: wx - 8.2, z: wz + 3.8 })
        barrelSpots.push({ x: wx + 5.5, z: wz + 8 })
      }

      // бочки авиатоплива у ангаров (заправка «кукурузника»)
      barrelSpots.push({ x: 598, z: -140 })
      barrelSpots.push({ x: 599.2, z: -138.2 })

      // ---- Диспетчерская вышка: 2 марша (как радиовышка), сверху
      // обзорная площадка со стеклянным ветрозащитным поясом и навесом ----
      {
        const tx = 612, tz = -14
        const by = terrainHeight(tx, tz)
        const concMat = lam(0x8f8d86)
        const steelMat = lam(0x5a626b)
        const railMat = lam(0x3a3f42)
        const glassWindMat = lam(0x9fb6c2, { transparent: true, opacity: 0.5 })
        const L1Z = tz, L2Z = tz - 7.9
        const PLAT = 4.6
        const mkPlatform = (pz: number, topY: number) => {
          const plat = new THREE.Mesh(boxGeo, concMat)
          plat.scale.set(PLAT, 0.3, PLAT)
          plat.position.set(tx, topY - 0.15, pz)
          plat.castShadow = hi; plat.receiveShadow = hi
          staticRoot.add(plat)
          colliders.push({ kind: 'box', cx: tx, cz: pz, y0: topY - 0.3, y1: topY, hx: PLAT / 2, hz: PLAT / 2 })
        }
        mkPlatform(L1Z, by + 5.24)
        mkPlatform(L2Z, by + 10.48)
        // ноги
        const legGeo = new THREE.CylinderGeometry(0.18, 0.22, 10.6, 8)
        for (const [ox, oz] of [[-1.7, -10.1], [1.7, -10.1], [-1.7, 2.1], [1.7, 2.1]] as [number, number][]) {
          const leg = new THREE.Mesh(legGeo, steelMat)
          leg.position.set(tx + ox, by + 5.3, tz + oz)
          leg.castShadow = hi
          staticRoot.add(leg)
          colliders.push({ kind: 'cylinder', cx: tx + ox, cz: tz + oz, y0: by, y1: by + 10.6, r: 0.24 })
        }
        // раскосы
        for (const ox of [-1.7, 1.7]) {
          const brace = new THREE.Mesh(boxGeo, steelMat)
          brace.scale.set(0.1, 0.1, 12.4)
          brace.position.set(tx + ox, by + 5.3, tz - 4.0)
          brace.rotation.x = 0.42
          staticRoot.add(brace)
        }
        // перила L1 (юг сплошной, север с проёмом на марш 2)
        const rail = (cz: number, x0: number, x1: number, topY: number) => {
          const r = new THREE.Mesh(boxGeo, railMat)
          r.scale.set(x1 - x0, 1.0, 0.08)
          r.position.set(tx + (x0 + x1) / 2, topY + 0.5, cz)
          r.castShadow = hi
          staticRoot.add(r)
          colliders.push({ kind: 'box', cx: tx + (x0 + x1) / 2, cz, y0: topY, y1: topY + 1.0, hx: (x1 - x0) / 2, hz: 0.04 })
        }
        rail(L1Z + PLAT / 2 - 0.06, -2.3, 2.3, by + 5.24)
        rail(L1Z - PLAT / 2 + 0.06, -2.0, 2.3, by + 5.24)
        // марш 1: восточная сторона, марш 2: западная (как на радиовышке)
        addStairs(tx + 2.6, tz + 5.8, by, 16, 'n')
        addStairs(tx - 2.6, tz - 2.05, by + 5.24, 16, 'n')
        for (const sz of [-4.2, -6.2, -8.2]) {
          const sh = 0.32 * (Math.max(1, Math.round((sz + 2.05) / -0.5) + 1))
          const sup = new THREE.Mesh(boxGeo, steelMat)
          sup.scale.set(0.14, sh, 0.14)
          sup.position.set(tx - 2.6, by + sh / 2, tz + sz)
          staticRoot.add(sup)
        }
        // посадочный вынос L1 (вход на марш 2)
        const notch = new THREE.Mesh(boxGeo, concMat)
        notch.scale.set(1.6, 0.3, 1.6)
        notch.position.set(tx - 2.2, by + 5.07, tz - 2.0)
        notch.castShadow = hi; notch.receiveShadow = hi
        staticRoot.add(notch)
        colliders.push({ kind: 'box', cx: tx - 2.2, cz: tz - 2.0, y0: by + 4.92, y1: by + 5.22, hx: 0.8, hz: 0.8 })
        // ВЕРХНЯЯ площадка: стеклянный ветрозащитный пояс (по периметру,
        // у запада — проём-вход с марша 2) + навес на 4 стойках
        const L2Y = by + 10.48
        for (const [px, pz, sx, sz] of [
          [0, PLAT / 2 - 0.08, PLAT, 0.08], [0, -PLAT / 2 + 0.08, PLAT, 0.08],
          [PLAT / 2 - 0.08, 0, 0.08, PLAT], [-PLAT / 2 + 0.08, 0.8, 0.08, PLAT - 1.8],
        ] as [number, number, number, number][]) {
          const pane = new THREE.Mesh(boxGeo, glassWindMat)
          pane.scale.set(sx, 0.85, sz)
          pane.position.set(tx + px, L2Y + 0.45, L2Z + pz)
          staticRoot.add(pane)
          // верхний поручень
          const hr = new THREE.Mesh(boxGeo, railMat)
          hr.scale.set(sx + 0.06, 0.08, sz + 0.06)
          hr.position.set(tx + px, L2Y + 0.9, L2Z + pz)
          staticRoot.add(hr)
          colliders.push({ kind: 'box', cx: tx + px, cz: L2Z + pz, y0: L2Y, y1: L2Y + 0.9, hx: sx / 2, hz: sz / 2 })
        }
        // навес
        for (const [ox, oz] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]] as [number, number][]) {
          const post = new THREE.Mesh(boxGeo, steelMat)
          post.scale.set(0.12, 2.3, 0.12)
          post.position.set(tx + ox, L2Y + 1.15, L2Z + oz)
          staticRoot.add(post)
        }
        const roofT = new THREE.Mesh(boxGeo, concMat)
        roofT.scale.set(PLAT + 0.8, 0.22, PLAT + 0.8)
        roofT.position.set(tx, L2Y + 2.45, L2Z)
        roofT.castShadow = hi
        staticRoot.add(roofT)
        // антенна-«диполь» и флюгер-указатель на крыше
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.2, 6), steelMat)
        ant.position.set(tx + 1.2, L2Y + 4.1, L2Z + 1.2)
        staticRoot.add(ant)
        const vane = new THREE.Mesh(boxGeo, lam(0xc03028))
        vane.scale.set(0.9, 0.3, 0.05)
        vane.position.set(tx - 0.8, L2Y + 3.9, L2Z - 0.8)
        staticRoot.add(vane)
        // лут на верхней площадке (военный тир — награда за подъём)
        lootSpots.push({ x: tx - 0.6, z: L2Z - 0.6, y: L2Y + 0.35, tier: 'military', inside: false })
        lootSpots.push({ x: tx + 0.8, z: L2Z + 0.7, y: L2Y + 0.35, tier: 'mid', inside: false })
      }

      // ---- Ветровой конус (северо-западный угол ВПП) ----
      {
        const sx = 636, sz = -158
        const sy = terrainHeight(sx, sz)
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 8), lam(0xd8d4c8))
        pole.position.set(sx, sy + 2.1, sz)
        pole.castShadow = hi
        staticRoot.add(pole)
        colliders.push({ kind: 'cylinder', cx: sx, cz: sz, y0: sy, y1: sy + 4.2, r: 0.14 })
        // полосатый конус — «дует на восток»
        const sockMat = lam(0xd8642a)
        const sock = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.6, 8, 1, true), sockMat)
        sock.rotation.z = -Math.PI / 2
        sock.rotation.y = 0
        sock.position.set(sx + 1.6, sy + 3.9, sz)
        staticRoot.add(sock)
        // кольца-полосы
        for (const off of [-0.8, 0.3]) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 10), lam(0xe8e4da))
          ring.rotation.y = Math.PI / 2
          ring.position.set(sx + 1.6 + off, sy + 3.9, sz)
          staticRoot.add(ring)
        }
      }

      // ---- плаш-щит «БЕРЁЗА · ВПП 36/18» у рулёжки ----
      {
        const px = 600, pz = -55
        const py = meshHeight(px, pz)
        if (py > 2.5) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 3.4, 8), lam(0x8a9096))
          pole.position.set(px, py + 1.7, pz)
          pole.castShadow = hi
          staticRoot.add(pole)
          const panel = textPanel(2.8, 1.6, (gc, w, h) => {
            gc.fillStyle = '#20422c'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#ffe066'
            gc.lineWidth = 5
            gc.strokeRect(5, 5, w - 10, h - 10)
            gc.fillStyle = '#ffffff'
            gc.font = 'bold 30px Arial'
            gc.textAlign = 'center'
            gc.textBaseline = 'middle'
            gc.fillText('«БЕРЁЗА»', w / 2, 30)
            gc.font = 'bold 22px Arial'
            gc.fillStyle = '#ffe066'
            gc.fillText('ВПП 36/18', w / 2, 62)
            gc.font = 'bold 15px Arial'
            gc.fillStyle = '#cfe2d0'
            gc.fillText('ДЛИНА 170 М · ГРУНТ', w / 2, h - 22)
          })
          panel.position.set(px, py + 2.9, pz + 0.06)
          staticRoot.add(panel)
          const back3 = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.6), lam(0x9aa0a6))
          back3.position.set(px, py + 2.9, pz - 0.06)
          back3.rotation.y = Math.PI
          staticRoot.add(back3)
          colliders.push({ kind: 'cylinder', cx: px, cz: pz, y0: py, y1: py + 3.4, r: 0.18 })
        }
      }
    }
  }

  // ---------- v16: взрывные бочки у складов/промзон ----------
  {
    const randB = mulberry32(777)
    for (const t of towns) {
      // v32 «БЛАГОВЕСТ»: у церкви бочек нет (см. skip пропсов)
      if (t.kind === 'watertower') continue
      // сколько бочек даёт локация
      const n = t.kind === 'military' || t.kind === 'port' || t.kind === 'airstrip' ? 5
        : t.kind === 'sawmill' ? 4
          : t.kind === 'town' ? 3
            : t.kind === 'radio' ? 3 : 1
      let placed = 0
      for (let tries = 0; tries < 30 && placed < n; tries++) {
        const ang = randB() * Math.PI * 2
        const dist = 10 + randB() * (t.radius - 14)
        const bx = t.x + Math.cos(ang) * dist
        const bz = t.z + Math.sin(ang) * dist
        if (terrainHeight(bx, bz) < 2) continue
        if (overlapsBuilding(bx, bz, 1.6)) continue
        if (onRunwayPad(bx, bz)) continue   // v17: бочки не на ВПП
        if (onAirstripKeepOut(bx, bz)) continue
        // не вплотную к другим бочкам
        if (barrelSpots.some(s => Math.hypot(s.x - bx, s.z - bz) < 3.5)) continue
        barrelSpots.push({ x: bx, z: bz })
        placed++
      }
    }
  }

  // ---------- Фонтан в центре Центрального ----------
  const fountainRimGeo = new THREE.CylinderGeometry(3.4, 3.6, 0.8, 18)
  const fountainWaterGeo = new THREE.CylinderGeometry(3.05, 3.05, 0.16, 18)
  const fountainPillarGeo = new THREE.CylinderGeometry(0.5, 0.65, 1.9, 12)
  const fountainBowlGeo = new THREE.CylinderGeometry(1.3, 0.95, 0.42, 12)
  {
    const c = towns[4]
    if (c && c.kind === 'town') {
      const fy = terrainHeight(c.x, c.z)
      const stoneMat = lam(0x9a968c)
      const rim = new THREE.Mesh(fountainRimGeo, stoneMat)
      rim.position.set(c.x, fy + 0.4, c.z)
      rim.castShadow = hi
      rim.receiveShadow = hi
      staticRoot.add(rim)
      const water = new THREE.Mesh(fountainWaterGeo, lam(0x4a7d94))
      water.position.set(c.x, fy + 0.66, c.z)
      staticRoot.add(water)
      const pillar = new THREE.Mesh(fountainPillarGeo, stoneMat)
      pillar.position.set(c.x, fy + 1.45, c.z)
      pillar.castShadow = hi
      staticRoot.add(pillar)
      const bowl = new THREE.Mesh(fountainBowlGeo, stoneMat)
      bowl.position.set(c.x, fy + 2.45, c.z)
      bowl.castShadow = hi
      staticRoot.add(bowl)
      colliders.push({ kind: 'cylinder', cx: c.x, cz: c.z, y0: fy, y1: fy + 0.95, r: 3.6 })
      colliders.push({ kind: 'cylinder', cx: c.x, cz: c.z, y0: fy + 0.95, y1: fy + 2.7, r: 0.7 })
      lootSpots.push({ x: c.x + 5, z: c.z + 3, y: terrainHeight(c.x + 5, c.z + 3) + 0.25, tier: 'mid', inside: false })
      lootSpots.push({ x: c.x - 4, z: c.z - 5, y: terrainHeight(c.x - 4, c.z - 5) + 0.25, tier: 'mid', inside: false })
    }
  }

  // ---------- Автобусные остановки и дорожные знаки ----------
  const busMetalMat = lam(0x4a5a62)
  const busGlassMat = lam(0x9fb6c2, { transparent: true, opacity: 0.5 })
  const busWoodMat = lam(0x7a5f3f)
  function addBusStop(x: number, z: number, name: string, rotY: number) {
    const y = meshHeight(x, z) + 0.1
    if (y < 2.1) return
    const g = new THREE.Group()
    const roof = new THREE.Mesh(boxGeo, busMetalMat)
    roof.scale.set(3.8, 0.14, 1.8)
    roof.position.set(0, 2.55, 0)
    roof.castShadow = hi
    g.add(roof)
    for (const [px, pz] of [[-1.7, -0.75], [1.7, -0.75], [-1.7, 0.75], [1.7, 0.75]] as [number, number][]) {
      const post = new THREE.Mesh(boxGeo, busMetalMat)
      post.scale.set(0.12, 2.5, 0.12)
      post.position.set(px, 1.25, pz)
      g.add(post)
    }
    const back = new THREE.Mesh(boxGeo, busGlassMat)
    back.scale.set(3.6, 1.6, 0.06)
    back.position.set(0, 1.6, -0.72)
    g.add(back)
    const sideG = new THREE.Mesh(boxGeo, busGlassMat)
    sideG.scale.set(0.06, 1.6, 1.4)
    sideG.position.set(1.77, 1.6, 0)
    g.add(sideG)
    const bench = new THREE.Mesh(boxGeo, busWoodMat)
    bench.scale.set(3.4, 0.12, 0.5)
    bench.position.set(0, 0.62, -0.42)
    bench.castShadow = hi
    g.add(bench)
    for (const bx of [-1.4, 1.4]) {
      const leg = new THREE.Mesh(boxGeo, busMetalMat)
      leg.scale.set(0.1, 0.55, 0.4)
      leg.position.set(bx, 0.28, -0.42)
      g.add(leg)
    }
    const signPole = new THREE.Mesh(busSignPoleGeo, busMetalMat)
    signPole.position.set(2.25, 1.3, -0.5)
    g.add(signPole)
    // табличка остановки с названием — текст в общем атласе знаков
    const sign = textPanel(1.35, 0.68, (gc, w, h) => {
      gc.fillStyle = '#1c5c9e'
      gc.fillRect(0, 0, w, h)
      gc.strokeStyle = '#ffffff'
      gc.lineWidth = 5
      gc.strokeRect(4, 4, w - 8, h - 8)
      gc.fillStyle = '#cfe3f5'
      gc.font = 'bold 17px Arial'
      gc.textAlign = 'center'
      gc.textBaseline = 'middle'
      gc.fillText('ОСТАНОВКА', w / 2, 28)
      gc.fillStyle = '#ffffff'
      gc.font = 'bold 21px Arial'
      gc.fillText(name, w / 2, 62)
      gc.font = 'bold 13px Arial'
      gc.fillStyle = '#9fc2e0'
      gc.fillText('АВТОБУС № 103', w / 2, h - 16)
    })
    sign.position.set(2.25, 2.2, -0.5)
    g.add(sign)
    const signBack = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.68), lam(0x9aa0a6))
    signBack.position.set(2.25, 2.2, -0.56)
    signBack.rotation.y = Math.PI
    g.add(signBack)
    g.position.set(x, y, z)
    g.rotation.y = rotY
    staticRoot.add(g)
    colliders.push({ kind: 'box', cx: x, cz: z, y0: y, y1: y + 2.6, hx: 2.0, hz: 1.0 })
    lootSpots.push({ x: x + 2.5, z: z + 0.6, y: y + 0.25, tier: 'common', inside: false })
  }
  const busSignPoleGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6)

  function addRoadSign(x: number, z: number, rotY: number, townName: string, distM: number) {
    const y = meshHeight(x, z) + 0.12
    if (y < 1.6) return
    const pole = new THREE.Mesh(roadSignPoleGeo, lam(0x7a7f85))
    pole.position.set(x, y + 1.35, z)
    pole.castShadow = hi
    staticRoot.add(pole)
    // мини-указатель с названием города и дистанцией
    const sign = textPanel(1.6, 0.8, (gc, w, h) => {
      gc.fillStyle = '#1c5c9e'
      gc.fillRect(0, 0, w, h)
      gc.strokeStyle = '#ffffff'
      gc.lineWidth = 5
      gc.strokeRect(5, 5, w - 10, h - 10)
      gc.fillStyle = '#ffffff'
      gc.font = 'bold 24px Arial'
      gc.textAlign = 'center'
      gc.textBaseline = 'middle'
      gc.fillText(townName, w / 2, 34)
      gc.font = 'bold 16px Arial'
      gc.fillStyle = '#cfe3f5'
      gc.fillText(`${distM} м`, w / 2, h - 26)
      // стрелка-направление
      gc.fillStyle = '#ffe066'
      gc.beginPath()
      gc.moveTo(w - 40, h - 34)
      gc.lineTo(w - 24, h - 34)
      gc.lineTo(w - 32, h - 20)
      gc.closePath()
      gc.fill()
    })
    sign.position.set(x, y + 2.32, z)
    sign.rotation.y = rotY
    staticRoot.add(sign)
    const signBack = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), lam(0x9aa0a6))
    signBack.position.set(x, y + 2.32, z)
    signBack.rotation.y = rotY + Math.PI
    staticRoot.add(signBack)
    colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 2.7, r: 0.12 })
  }
  const roadSignPoleGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.7, 6)

  // остановки у трасс Каменка—Центр и Дубки—Центр (на суше, с табличками)
  {
    const t1 = findDryT(0, 4, 0.35) // Каменка—Центральный
    if (t1 !== null) {
      const a = TOWNS_LAYOUT[0], b = TOWNS_LAYOUT[4]
      const abx = b.x - a.x, abz = b.z - a.z
      const len = Math.hypot(abx, abz)
      const px = -abz / len * 7.5, pz = abx / len * 7.5
      addBusStop(a.x + abx * t1 + px, a.z + abz * t1 + pz, '«КАМЕНКА-ТРАССА»', Math.atan2(abx, abz) - Math.PI / 2)
    }
    const t2 = findDryT(2, 4, 0.3) // Дубки—Центральный
    if (t2 !== null) {
      const a = TOWNS_LAYOUT[2], b = TOWNS_LAYOUT[4]
      const abx = b.x - a.x, abz = b.z - a.z
      const len = Math.hypot(abx, abz)
      const px = -abz / len * 7.5, pz = abx / len * 7.5
      addBusStop(a.x + abx * t2 + px, a.z + abz * t2 + pz, '«ДУБКИ-ТРАССА»', Math.atan2(abx, abz) - Math.PI / 2)
    }
  }
  // знаки-указатели у трасс (с названиями и дистанцией; на суше)
  function addRouteMiniSign(ai: number, bi: number, tPref: number, townName: string) {
    const t = findDryT(ai, bi, tPref)
    if (t === null) return
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const abx = b.x - a.x, abz = b.z - a.z
    const len = Math.hypot(abx, abz)
    const ux = abx / len, uz = abz / len
    // лицом к едущему со стороны a
    addRoadSign(a.x + abx * t - uz * 5.4, a.z + abz * t + ux * 5.4, Math.atan2(ux, uz), townName, round50(len * (1 - t)))
  }
  addRouteMiniSign(4, 7, 0.45, 'ЛУГОВОЕ')       // Центральный → Луговое
  addRouteMiniSign(2, 9, 0.35, 'ПОРТ «ЗАТОН»')  // Дубки → Порт
  addRouteMiniSign(1, 8, 0.5, 'ЛЕСНАЯ')         // Приморск → Пилорама

  // ============================================================
  // v9 «НАВИГАТОР»: трассы говорят ещё больше.
  // 1) Пикетные столбики «Р-N → ГОРОД · XXX м» каждые ~250 м
  // 2) Номер трассы и город, НАРИСОВАННЫЕ краской на асфальте
  //    у выездов из городов (читаются при выезде в обоих направлениях)
  // 3) Ещё две автобусные остановки на других трассах
  // ============================================================
  const postWhiteMat = lam(0xeceae2)
  const postCapMat = lam(0x1d2026)
  const postGeo = new THREE.BoxGeometry(0.15, 1.1, 0.15)
  const postCapGeo = new THREE.BoxGeometry(0.19, 0.13, 0.19)

  /** Пикетный столбик: белый, чёрная шапка, табличка «Р-N | ГОРОД XXX м» */
  function addRoutePost(x: number, z: number, rotY: number, route: string, dest: string, distM: number) {
    const y = meshHeight(x, z) + 0.1
    if (y < 1.6) return
    const post = new THREE.Mesh(postGeo, postWhiteMat)
    post.position.set(x, y + 0.55, z)
    post.castShadow = hi
    staticRoot.add(post)
    const cap = new THREE.Mesh(postCapGeo, postCapMat)
    cap.position.set(x, y + 1.16, z)
    staticRoot.add(cap)
    const nx = Math.sin(rotY), nz = Math.cos(rotY)
    const plate = textPanel(1.3, 0.62, (gc, w, h) => {
      gc.fillStyle = '#f2f1ec'
      gc.fillRect(0, 0, w, h)
      gc.strokeStyle = '#23262b'
      gc.lineWidth = 6
      gc.strokeRect(5, 5, w - 10, h - 10)
      // строка 1: номер трассы + дистанция
      gc.fillStyle = '#b02020'
      gc.font = 'bold 38px Arial'
      gc.textAlign = 'left'
      gc.textBaseline = 'middle'
      gc.fillText(route, 16, 38)
      gc.fillStyle = '#15181c'
      gc.font = 'bold 30px Arial'
      gc.textAlign = 'right'
      gc.fillText(`${round50(distM)} м`, w - 14, 38)
      // строка 2: куда идёт дорога
      gc.font = 'bold 30px Arial'
      gc.textAlign = 'center'
      gc.fillStyle = '#1a1d21'
      gc.fillText(dest, w / 2, 92)
    })
    plate.position.set(x + nx * 0.12, y + 0.95, z + nz * 0.12)
    plate.rotation.y = rotY
    plate.receiveShadow = false
    staticRoot.add(plate)
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.62), lam(0x9aa0a6))
    back.position.set(x - nx * 0.12, y + 0.95, z - nz * 0.12)
    back.rotation.y = rotY + Math.PI
    staticRoot.add(back)
  }

  // материал «краски на асфальте»: тот же атлас, но Ламберт —
  // нарисованное освещается солнцем как настоящая разметка.
  // Двусторонний: даже если плита дороги чуть «парит» над землёй на
  // склоне, надпись видна и снизу.
  const roadPaintMat = new THREE.MeshLambertMaterial({
    map: signTex, alphaTest: 0.4, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  })

  /** Номер трассы краской на асфальте у выезда из города.
   *  Ищем участок, где дорожная плита ПРИЛЕГАЕТ к земле (на склонах
   *  плиты «ступенями» парят над рельефом — там краску не видно) и
   *  рядом нет зданий. */
  function paintRouteOnRoad(ai: number, bi: number, fromA: boolean, route: string) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const abx = b.x - a.x, abz = b.z - a.z
    const len = Math.hypot(abx, abz)
    const ux = abx / len, uz = abz / len
    const steps = Math.ceil(len / 14)
    const PAINT_NAMES = ['КАМЕНКА', 'ПРИМОРСК', 'ДУБКИ', 'ЖЕЛЕЗНОГОРСК', 'ЦЕНТР',
      'ЗАРЕЧЬЕ', 'БАЗА «ЩИТ»', 'ЛУГОВОЕ', 'ЛЕСНАЯ', 'ПОРТ', 'ФОРТ']
    const dest = fromA ? PAINT_NAMES[bi] : PAINT_NAMES[ai]
    // от городской черты НАРУЖУ ищем пригодную точку (от своего конца дороги)
    const ref = fromA ? a : b
    let found: { x: number; z: number; y: number } | null = null
    for (let off = ref.radius + 18; off < ref.radius + 120 && !found; off += 9) {
      const t = fromA ? off / len : 1 - off / len
      if (t <= 0.05 || t >= 0.95) break
      const x = a.x + abx * t, z = a.z + abz * t
      const th = terrainHeight(x, z)
      const br = bridgeAt(x, z) // v10: на мосту краска кладётся на палубу
      if (th < 1.5 && !br) continue // залив
      // высота дорожной плиты этого сегмента
      const si = Math.max(0, Math.min(steps - 1, Math.floor(t * steps)))
      const mt = (si + 0.5) / steps
      const plateY = br
        ? (roadSurfaceY(x, z) ?? terrainHeight(x, z) + 0.06)
        : terrainHeight(a.x + abx * mt, a.z + abz * mt) + 0.06
      // плита должна прилегать к земле (не парит и не заглублена) — на мосту всегда ок
      if (!br && Math.abs(plateY - th) > 0.45) continue
      // не под зданиями
      let bad = false
      outer: for (const tn of towns) {
        for (const bb of tn.buildings) {
          if (Math.abs(x - bb.cx) < bb.w / 2 + 6 && Math.abs(z - bb.cz) < bb.d / 2 + 6) { bad = true; break outer }
        }
      }
      if (bad) continue
      found = { x, z, y: plateY }
    }
    if (!found) return // подходящего участка не нашли — лучше без надписи
    const W = 4.8, H = 2.6
    const plate = textPanel(W, H, (gc, w, h) => {
      gc.clearRect(0, 0, w, h)
      // мягкая тень-обводка, чтобы белое читалось на светлом асфальте
      gc.fillStyle = 'rgba(30,30,30,0.35)'
      gc.font = 'bold 86px Arial'
      gc.textAlign = 'center'
      gc.textBaseline = 'alphabetic'
      gc.fillText(route, w / 2 + 4, 78)
      gc.font = 'bold 36px Arial'
      gc.fillText(dest, w / 2 + 3, 118)
      // сама «краска»
      gc.fillStyle = '#eceade'
      gc.font = 'bold 86px Arial'
      gc.fillText(route, w / 2, 76)
      gc.font = 'bold 36px Arial'
      gc.fillText(dest, w / 2, 116)
    })
    plate.material = roadPaintMat
    plate.receiveShadow = hi
    plate.geometry.rotateX(-Math.PI / 2)
    // верх букв «уходит» от водителя по ходу движения — читается при выезде
    plate.rotation.y = fromA ? Math.atan2(-ux, -uz) : Math.atan2(ux, uz)
    plate.position.set(found.x, found.y + 0.02, found.z)
    staticRoot.add(plate)
  }

  ROAD_LINKS.forEach(([ai, bi], k) => {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const abx = b.x - a.x, abz = b.z - a.z
    const len = Math.hypot(abx, abz)
    const ux = abx / len, uz = abz / len
    const route = ROUTE_NUMS[k] ?? 'Р-1'
    // --- пикетные столбики каждые ~250 м (правая обочина, на суше) ---
    const nPosts = Math.max(1, Math.floor(len / 250))
    for (let i = 1; i <= nPosts; i++) {
      const t = (i - 0.35) / (nPosts + 0.3)
      const cx = a.x + abx * t, cz = a.z + abz * t
      if (meshHeight(cx, cz) < 1.6) continue
      const dA = len * t, dB = len * (1 - t)
      const toA = dA <= dB
      const dest = toA ? SHORT_NAMES[ai] : SHORT_NAMES[bi]
      // табличка лицом к едущему ОТ ближнего конца (к нему и пишет дистанцию)
      const rotY = toA ? Math.atan2(-ux, -uz) : Math.atan2(ux, uz)
      addRoutePost(cx - uz * 5.6, cz + ux * 5.6, rotY, route, dest, toA ? dA : dB)
    }
    // --- номер трассы краской на асфальте у обоих выездов ---
    // (сами ищут участок, где плита прилегает к земле и нет зданий)
    paintRouteOnRoad(ai, bi, true, route)   // читается при выезде из A
    paintRouteOnRoad(ai, bi, false, route)  // при выезде из B
  })

  // --- ещё две автобусные остановки (на сухих участках трасс) ---
  {
    const t3 = findDryT(1, 8, 0.55) // Приморск—Пилорама
    if (t3 !== null) {
      const a = TOWNS_LAYOUT[1], b = TOWNS_LAYOUT[8]
      const abx = b.x - a.x, abz = b.z - a.z
      const len = Math.hypot(abx, abz)
      const px = -abz / len * 7.5, pz = abx / len * 7.5
      addBusStop(a.x + abx * t3 + px, a.z + abz * t3 + pz, '«ЛЕСНАЯ-ТРАССА»', Math.atan2(abx, abz) - Math.PI / 2)
    }
    const t4 = findDryT(4, 7, 0.5) // Центральный—Луговое
    if (t4 !== null) {
      const a = TOWNS_LAYOUT[4], b = TOWNS_LAYOUT[7]
      const abx = b.x - a.x, abz = b.z - a.z
      const len = Math.hypot(abx, abz)
      const px = -abz / len * 7.5, pz = abx / len * 7.5
      addBusStop(a.x + abx * t4 + px, a.z + abz * t4 + pz, '«ЛУГОВОЕ-ТРАССА»', Math.atan2(abx, abz) - Math.PI / 2)
    }
  }

  // одинокие придорожные хуторы (детализация окраин).
  // v41 «УЛИЦЫ»: позиции и «пятна»-площадки считает hamletSpots()
  // на уровне модуля (там же — проверка «след не на полотне»):
  // terrainHeight выравнивает под каждым двором ровную площадку,
  // дом больше не «проваливается» в склон (репорт: «дом вообще
  // провален» — на хуторах стены уходили в землю на 1+ м)
  {
    for (const hm of hamletSpots()) {
      const y0 = terrainHeight(hm.x, hm.z)
      buildHouse({ cx: hm.x, cz: hm.z, w: hm.w, d: hm.d, h: hm.h, rot: 0, doorSide: hm.doorSide, type: hm.type }, y0, 'common')
      // хутор тоже учитываем при проверке «не сажать кусты/траву в дом»
      allBuildings.push({ cx: hm.x, cz: hm.z, w: hm.w, d: hm.d, h: hm.h, rot: 0, doorSide: hm.doorSide, type: hm.type })
      if (hm.shed) {
        buildHouse({ cx: hm.x + 8, cz: hm.z + 6, w: 3.8, d: 3.2, h: 2.6, rot: 0, doorSide: 1, type: 'shed' }, terrainHeight(hm.x + 8, hm.z + 6), 'common')
        allBuildings.push({ cx: hm.x + 8, cz: hm.z + 6, w: 3.8, d: 3.2, h: 2.6, rot: 0, doorSide: 1, type: 'shed' })
      }
      lootSpots.push({ x: hm.x + hm.w / 2 + 2, z: hm.z, y: terrainHeight(hm.x + hm.w / 2 + 2, hm.z) + 0.25, tier: 'common', inside: false })
    }
  }

  // ---------- Контейнеры (порт + военная база) ----------
  const CONTAINER_COLORS = [0xa04030, 0x3050a0, 0x3a7040, 0xb07828, 0x707880, 0x8a5a68]
  const containerMats = CONTAINER_COLORS.map(c => lam(c))
  function addContainer(x: number, z: number, rotY: number, stack: number) {
    // v42: контейнер не на полотне (базовые «случайные» стояли
    // на Р-6 через двор базы)
    if (onAnyRoad(x, z, 5.5)) return
    const baseY = terrainHeight(x, z)
    for (let s = 0; s < stack; s++) {
      const m = new THREE.Mesh(boxGeo, containerMats[Math.floor(Math.random() * containerMats.length)])
      m.scale.set(6.1, 2.6, 2.44)
      m.position.set(x, baseY + 1.3 + s * 2.6, z)
      m.rotation.y = rotY
      m.castShadow = hi
      staticRoot.add(m)
    }
    const swap = Math.abs(Math.sin(rotY)) > 0.5
    colliders.push({
      kind: 'box', cx: x, cz: z, y0: baseY, y1: baseY + 2.6 * stack,
      hx: swap ? 1.22 : 3.05, hz: swap ? 3.05 : 1.22,
    })
    // лут у части контейнеров
    if (Math.random() < 0.4) {
      const side = Math.random() < 0.5 ? 1 : -1
      lootSpots.push({
        x: x + (swap ? side * 1.6 : side * 3.4), z: z + (swap ? side * 3.4 : side * 1.6),
        y: terrainHeight(x, z) + 0.25, tier: 'mid', inside: false,
      })
    }
  }

  const port = towns[9]
  if (port) {
    const rand = mulberry32(777)
    for (let i = 0; i < 12; i++) {
      const ang = rand() * Math.PI * 2
      const dist = 25 + rand() * 60
      addContainer(port.x + Math.cos(ang) * dist, port.z + Math.sin(ang) * dist, rand() < 0.5 ? 0 : Math.PI / 2, rand() < 0.3 ? 2 : 1)
    }
    // портальный кран (визуал)
    const craneBase = terrainHeight(port.x + 40, port.z - 30)
    const legMat = lam(0xc9a027)
    for (const lx of [0, 14]) {
      const leg = new THREE.Mesh(boxGeo, legMat)
      leg.scale.set(1, 16, 1)
      leg.position.set(port.x + 40 + lx, craneBase + 8, port.z - 30)
      staticRoot.add(leg)
      colliders.push({ kind: 'box', cx: port.x + 40 + lx, cz: port.z - 30, y0: craneBase, y1: craneBase + 16, hx: 0.5, hz: 0.5 })
    }
    const beam = new THREE.Mesh(boxGeo, legMat)
    beam.scale.set(20, 1.2, 1)
    beam.position.set(port.x + 47, craneBase + 16, port.z - 30)
    staticRoot.add(beam)
    const cabin = new THREE.Mesh(boxGeo, lam(0x8a7a5a))
    cabin.scale.set(2.4, 2, 2.4)
    cabin.position.set(port.x + 47, craneBase + 14.2, port.z - 30)
    staticRoot.add(cabin)
  }

  // ---------- v40 «ЗАБОР»: материалы и сборщик заборов ----------
  // выделенные материалы (НЕ lam(): кэш общий, а трипланарная
  // текстура на кэшированном материале «заразила» бы все меши того
  // цвета) — как у зданий; после bakeStaticRoot склеиваются в 1 меш
  // на 320-м чанк, рисуется дёшево
  const fenceConcreteMat = new THREE.MeshLambertMaterial({ color: 0x6b6b60 })
  applyWorldTexture(fenceConcreteMat, makeConcreteTexture(), 0.22, 0.5)
  const fenceWoodMat = new THREE.MeshLambertMaterial({ color: 0x8a7a5a })
  applyWorldTexture(fenceWoodMat, makePlankTexture(), 0.3, 0.5)
  const fenceMats: Record<FenceSeg['mat'], THREE.Material> = {
    panel: fenceConcreteMat, post: fenceConcreteMat,
    stripeLight: lam(0xd8b020), stripeDark: lam(0x33322e),
  }
  const fenceWoodMats: Record<FenceSeg['mat'], THREE.Material> = {
    panel: fenceWoodMat, post: fenceWoodMat,
    stripeLight: lam(0xd8b020), stripeDark: lam(0x33322e),
  }
  const _fenceX = new THREE.Vector3(1, 0, 0)
  const _fenceDir = new THREE.Vector3()
  function addTerrainFence(cx: number, cz: number, R: number, style: 'concrete' | 'wood', gates: FenceGate[]) {
    const mats = style === 'concrete' ? fenceMats : fenceWoodMats
    for (const s of planFence(cx, cz, R, style, gates)) {
      const m = new THREE.Mesh(boxGeo, mats[s.mat])
      m.scale.set(s.sx, s.sy, s.sz)
      m.position.set(s.x, s.y, s.z)
      if (s.dir) m.quaternion.setFromUnitVectors(_fenceX, _fenceDir.set(s.dir[0], s.dir[1], s.dir[2]).normalize())
      m.castShadow = hi
      staticRoot.add(m)
      if (s.col) colliders.push({ kind: 'box', cx: s.x, cz: s.z, y0: s.col.y0, y1: s.col.y1, hx: s.col.hx, hz: s.col.hz })
    }
  }

  // ---------- Военная база: забор, вышки, контейнеры ----------
  const towerLegGeo = new THREE.CylinderGeometry(0.16, 0.2, 5.2, 6)
  const towerRoofGeo = new THREE.ConeGeometry(3.4, 1.6, 4)
  const mil = towns[6]
  if (mil && mil.kind === 'military') {
    // v40 «ЗАБОР»: бетонное полотно ПО-2 «по земле» — плиты наклонены
    // по склону, рёбра на каждом узле, ворота-порталы с «шахматкой»
    // (было: плоские слэбы по высоте центра — висели/топли на косогорах,
    // ступени до 2.21 м; и стена ПОПЕРЁК собственной трассы на юге)
    addTerrainFence(mil.x, mil.z, 95, 'concrete', [
      { side: 0, at: mil.x, w: 12 },                                  // север, пешая
      { side: 2, at: mil.x, w: 12 },                                  // юг, пешая
      ...roadGates(mil.x, mil.z, 95, 12),                             // v43: ВСЕ трассы — Р-6 (юг, x≈19.3) + транзит Р-3 через угол (восток z≈−155, юг x≈45)
    ])
    // контейнеры на базе
    const rand = mulberry32(4242)
    for (let i = 0; i < 6; i++) {
      const ang = rand() * Math.PI * 2
      const dist = 40 + rand() * 40
      addContainer(mil.x + Math.cos(ang) * dist, mil.z + Math.sin(ang) * dist, rand() < 0.5 ? 0 : Math.PI / 2, 1)
    }
    // вышки наблюдения (2 шт)
    for (const [tx, tz] of [[mil.x - 70, mil.z - 65], [mil.x + 65, mil.z + 60]] as [number, number][]) {
      const by = terrainHeight(tx, tz)
      const legMat = lam(0x4a4f52)
      // 4 ноги
      for (const [ox, oz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]] as [number, number][]) {
        const leg = new THREE.Mesh(towerLegGeo, legMat)
        leg.position.set(tx + ox, by + 2.6, tz + oz)
        leg.castShadow = hi
        staticRoot.add(leg)
        colliders.push({ kind: 'cylinder', cx: tx + ox, cz: tz + oz, y0: by, y1: by + 5.2, r: 0.25 })
      }
      // платформа
      const plat = new THREE.Mesh(boxGeo, lam(0x5a5f52))
      plat.scale.set(4.4, 0.28, 4.4)
      plat.position.set(tx, by + 5.1, tz)
      plat.castShadow = hi
      staticRoot.add(plat)
      colliders.push({ kind: 'box', cx: tx, cz: tz, y0: by + 4.96, y1: by + 5.24, hx: 2.2, hz: 2.2 })
      // перила с КОЛЛАЙДЕРАМИ (v11: раньше были чисто визуальными —
      // сквозь них проваливались/проходили). В СЕВЕРО-ЗАПАДНОМ углу —
      // ПРОЁМ: туда выходит верхняя ступень переставленной лестницы
      const railMat = lam(0x3a3f42)
      for (const [rx, rz, sx, sz] of [
        [0.6, -2.1, 3.2, 0.08],   // север (западный край — проём входа)
        [0, 2.1, 4.4, 0.08],      // юг
        [-2.1, 0.55, 0.08, 3.1],  // запад (северный край — проём)
        [2.1, 0, 0.08, 4.4],      // восток
      ] as [number, number, number, number][]) {
        const rail = new THREE.Mesh(boxGeo, railMat)
        rail.scale.set(sx, 1.0, sz)
        rail.position.set(tx + rx, by + 5.8, tz + rz)
        staticRoot.add(rail)
        colliders.push({ kind: 'box', cx: tx + rx, cz: tz + rz, y0: by + 5.24, y1: by + 6.3, hx: sx / 2, hz: sz / 2 })
      }
      // крыша-пирамида
      const roof = new THREE.Mesh(towerRoofGeo, legMat)
      roof.position.set(tx, by + 8.1, tz)
      roof.rotation.y = Math.PI / 4
      staticRoot.add(roof)
      // лестница к платформе — v11 БАГФИКС: раньше марш (8 м) шёл
      // МИМО платформы и его верхняя ступень заканчивалась в 2.7 м
      // ЗА краем — на вышку было не попасть. Теперь верхняя ступень
      // стыкуется с северо-западным углом платформы (проём в перилах)
      addStairs(tx - 2.6, tz + 5.8, by, 16, 'n')
      // лут на вышке
      lootSpots.push({ x: tx, z: tz, y: by + 5.5, tier: 'military', inside: false })
    }
  }

  // ---------- v11 «ВЫСОТА»: охотничьи вышки (3 шт в глуши) ----------
  // высокие деревянные площадки с настоящей лестницей (новая физика
  // ступеней v11): смотровые/снайперские точки + мид-лут наверху.
  // Площадки выбраны по рельефу: h 17-23 м, дальше 160 м от городов
  {
    const woodMat = lam(0x6b4a2f)
    const wood2Mat = lam(0x7d5838)
    const huntRailMat = lam(0x5a4028)
    for (const spot of [
      { x: -150, z: -325 },   // холм над Луговым, вид на залив
      { x: 200, z: 75 },      // восточный склон над Фермой
      { x: 0, z: 500 },       // южное нагорье
    ] as { x: number; z: number }[]) {
      const by = terrainHeight(spot.x, spot.z)
      if (by < 3) continue
      const tx = spot.x, tz = spot.z
      // 4 опорных столба
      for (const [ox, oz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]] as [number, number][]) {
        const leg = new THREE.Mesh(boxGeo, woodMat)
        leg.scale.set(0.2, 5.0, 0.2)
        leg.position.set(tx + ox, by + 2.5, tz + oz)
        leg.castShadow = hi
        staticRoot.add(leg)
        colliders.push({ kind: 'cylinder', cx: tx + ox, cz: tz + oz, y0: by, y1: by + 5.0, r: 0.22 })
      }
      // диагональные распорки (вид, без коллайдера)
      for (const [ox, oz] of [[-1.4, 0], [1.4, 0], [0, -1.4], [0, 1.4]] as [number, number][]) {
        const brace = new THREE.Mesh(boxGeo, woodMat)
        brace.scale.set(ox !== 0 ? 0.12 : 3.0, 0.12, ox !== 0 ? 3.0 : 0.12)
        brace.position.set(tx + ox * 0.7, by + 2.6, tz + oz * 0.7)
        brace.rotation.z = ox !== 0 ? 0.5 : 0
        brace.rotation.x = ox !== 0 ? 0 : 0.5
        staticRoot.add(brace)
      }
      // платформа 3.8×3.8 (верх 5.24)
      const plat = new THREE.Mesh(boxGeo, wood2Mat)
      plat.scale.set(3.8, 0.24, 3.8)
      plat.position.set(tx, by + 5.12, tz)
      plat.castShadow = hi; plat.receiveShadow = hi
      staticRoot.add(plat)
      colliders.push({ kind: 'box', cx: tx, cz: tz, y0: by + 5.0, y1: by + 5.24, hx: 1.9, hz: 1.9 })
      // перила с коллайдерами; СЕВЕРО-ВОСТОЧНЫЙ угол — ПРОЁМ под лестницу
      for (const [rx, rz, sx, sz] of [
        [-0.6, -1.82, 3.2, 0.08],  // север (восточный край — проём)
        [0, 1.82, 3.8, 0.08],      // юг
        [-1.82, 0, 0.08, 3.8],     // запад
        [1.82, 0.55, 0.08, 3.1],   // восток (северный край — проём)
      ] as [number, number, number, number][]) {
        const rail = new THREE.Mesh(boxGeo, huntRailMat)
        rail.scale.set(sx, 1.0, sz)
        rail.position.set(tx + rx, by + 5.74, tz + rz)
        rail.castShadow = hi
        staticRoot.add(rail)
        colliders.push({ kind: 'box', cx: tx + rx, cz: tz + rz, y0: by + 5.24, y1: by + 6.24, hx: sx / 2, hz: sz / 2 })
      }
      // шатровая крыша-навес на 4 стойках
      for (const [ox, oz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]] as [number, number][]) {
        const post = new THREE.Mesh(boxGeo, woodMat)
        post.scale.set(0.14, 2.2, 0.14)
        post.position.set(tx + ox, by + 6.35, tz + oz)
        post.castShadow = hi
        staticRoot.add(post)
      }
      const roof = new THREE.Mesh(towerRoofGeo, wood2Mat)
      roof.scale.setScalar(0.78)
      roof.position.set(tx, by + 8.0, tz)
      roof.rotation.y = Math.PI / 4
      roof.castShadow = hi
      staticRoot.add(roof)
      // лестница: 16 ступеней вдоль восточной стороны, вход с юга,
      // верхняя ступень стыкуется с платформой (v11 — без разрывов)
      addStairs(tx + 2.2, tz + 5.8, by, 16, 'n')
      // подпорки под серединой марша
      for (const sz of [5.6, 7.6]) {
        const sup = new THREE.Mesh(boxGeo, woodMat)
        const sh = 0.32 * Math.max(1, Math.round((5.8 - sz) / 0.5) + 1)
        sup.scale.set(0.16, sh, 0.16)
        sup.position.set(tx + 2.2, by + sh / 2, tz + sz)
        staticRoot.add(sup)
      }
      // лут на платформе (мид-тир — повод забраться)
      lootSpots.push({ x: tx - 0.6, z: tz - 0.6, y: by + 5.5, tier: 'mid', inside: false })
      lootSpots.push({ x: tx + 0.7, z: tz + 0.4, y: by + 5.5, tier: 'mid', inside: false })
    }
  }

  // ---------- v13 «ГОРИЗОНТ»: радиостанция на холме ----------
  // Радиовышка: ДВА прямых марша ПО НАРУЖНЫМ сторонам (восток → L1,
  // запад → L2) — лестница не проходит под перекрытиями (иначе
  // головой упираешься в плиту и выбрасывает вбок). На верхней
  // площадке — ствол антенны с красно-белыми секциями и проблесковым
  // огнём; военный лут наверху.
  {
    const radio = towns.find(t => t.kind === 'radio')
    if (radio) {
      const tx = radio.x, tz = radio.z
      const by = terrainHeight(tx, tz)
      const steelMat = lam(0x5a626b)
      const concMat = lam(0x8f8d86)
      const railMat = lam(0x3a3f42)
      const redMat = lam(0xc03028)
      const whiteMat = lam(0xe8e6e0)

      // площадки: L1 в центре (5.24), L2 севернее (10.48)
      const L1Z = tz, L2Z = tz - 7.9
      const PLAT = 4.6
      const mkPlatform = (pz: number, topY: number) => {
        const plat = new THREE.Mesh(boxGeo, concMat)
        plat.scale.set(PLAT, 0.3, PLAT)
        plat.position.set(tx, topY - 0.15, pz)
        plat.castShadow = hi; plat.receiveShadow = hi
        staticRoot.add(plat)
        colliders.push({ kind: 'box', cx: tx, cz: pz, y0: topY - 0.3, y1: topY, hx: PLAT / 2, hz: PLAT / 2 })
      }
      mkPlatform(L1Z, by + 5.24)
      mkPlatform(L2Z, by + 10.48)

      // ноги: 4 по углам конструкции (L2 север, L1 юг), высота до L2
      const legGeo = new THREE.CylinderGeometry(0.16, 0.2, 10.6, 8)
      for (const [ox, oz] of [[-1.7, -10.1], [1.7, -10.1], [-1.7, 2.1], [1.7, 2.1]] as [number, number][]) {
        const leg = new THREE.Mesh(legGeo, steelMat)
        leg.position.set(tx + ox, by + 5.3, tz + oz)
        leg.castShadow = hi
        staticRoot.add(leg)
        colliders.push({ kind: 'cylinder', cx: tx + ox, cz: tz + oz, y0: by, y1: by + 10.6, r: 0.22 })
      }
      // раскосы (визуальные)
      for (const ox of [-1.7, 1.7]) {
        const brace = new THREE.Mesh(boxGeo, steelMat)
        brace.scale.set(0.1, 0.1, 12.4)
        brace.position.set(tx + ox, by + 5.3, tz - 4.0)
        brace.rotation.x = 0.42
        staticRoot.add(brace)
      }

      // перила: юг обеих площадок — сплошные; север L1 — с проёмом
      // на востоке (выход марша 1), север L2 — сплошной
      const rail = (cz: number, x0: number, x1: number, topY: number) => {
        const r = new THREE.Mesh(boxGeo, railMat)
        r.scale.set(x1 - x0, 1.0, 0.08)
        r.position.set(tx + (x0 + x1) / 2, topY + 0.5, cz)
        r.castShadow = hi
        staticRoot.add(r)
        colliders.push({ kind: 'box', cx: tx + (x0 + x1) / 2, cz, y0: topY, y1: topY + 1.0, hx: (x1 - x0) / 2, hz: 0.04 })
      }
      rail(L1Z + PLAT / 2 - 0.06, -2.3, 2.3, by + 5.24)   // L1 юг
      rail(L1Z - PLAT / 2 + 0.06, -2.0, 2.3, by + 5.24)   // L1 север (западный проём — вход на марш 2; у востока глухо — выход марша 1 сверху)
      rail(L2Z + PLAT / 2 - 0.06, -2.3, 2.3, by + 10.48)  // L2 юг
      rail(L2Z - PLAT / 2 + 0.06, -2.3, 2.3, by + 10.48)  // L2 север

      // марш 1: с юга (земля) на L1 — СНАРУЖИ вдоль восточной стороны
      addStairs(tx + 2.6, tz + 5.8, by, 16, 'n')
      // марш 2: с L1 на L2 — СНАРУЖИ вдоль западной стороны
      // (низ — у северо-западного угла L1, верх стыкуется в L2)
      addStairs(tx - 2.6, tz - 2.05, by + 5.24, 16, 'n')
      // подпорки под марш 2
      for (const sz of [-4.2, -6.2, -8.2]) {
        const sh = 0.32 * (Math.max(1, Math.round((sz + 2.05) / -0.5) + 1))
        const sup = new THREE.Mesh(boxGeo, steelMat)
        sup.scale.set(0.14, sh, 0.14)
        sup.position.set(tx - 2.6, by + sh / 2, tz + sz)
        staticRoot.add(sup)
      }
      // посадочный вынос L1 на СЕВЕРО-ЗАПАДЕ: широкий вход на марш 2
      // (без него переход «площадка → ступень» — коридор 2.5 см, мимо
      // ступени падаешь; вынос расширяет вход до ~1.4 м)
      {
        const notch = new THREE.Mesh(boxGeo, concMat)
        notch.scale.set(1.6, 0.3, 1.6)
        notch.position.set(tx - 2.2, by + 5.07, tz - 2.0)
        notch.castShadow = hi; notch.receiveShadow = hi
        staticRoot.add(notch)
        colliders.push({ kind: 'box', cx: tx - 2.2, cz: tz - 2.0, y0: by + 4.92, y1: by + 5.22, hx: 0.8, hz: 0.8 })
      }

      // ствол антенны: красно-белые секции над L2 + проблесковый огонь
      {
        let ay = by + 10.48
        for (let i = 0; i < 9; i++) {
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.3 - i * 0.022, 0.33 - i * 0.022, 2.2, 8), i % 2 === 0 ? redMat : whiteMat)
          ay += 2.2
          seg.position.set(tx, ay - 1.1, L2Z)
          seg.castShadow = hi
          staticRoot.add(seg)
        }
        // шпиль + проблесковый огонь (светится без источника света)
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.2, 6), steelMat)
        tip.position.set(tx, ay + 0.6, L2Z)
        staticRoot.add(tip)
        const blink = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 }))
        blink.position.set(tx, ay + 1.5, L2Z)
        staticRoot.add(blink)
        // растяжки к якорям на земле
        const topPt = new THREE.Vector3(tx, ay - 1.0, L2Z)
        for (const [gx, gz] of [[-4.2, -11.5], [4.2, -11.5], [-4.2, 3.5], [4.2, 3.5]] as [number, number][]) {
          const groundPt = new THREE.Vector3(tx + gx, by + 0.2, tz + gz)
          const lenD = topPt.distanceTo(groundPt)
          const guy = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, lenD, 4), steelMat)
          guy.position.copy(topPt).add(groundPt).multiplyScalar(0.5)
          guy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), groundPt.clone().sub(topPt).normalize())
          staticRoot.add(guy)
        }
      }

      // параболические тарелки (2 шт) на треногах, наклонены на юг
      const dishMat = lam(0xd8dde2)
      for (const [dx, dz] of [[-9, 6], [10, 9]] as [number, number][]) {
        const dpos = { x: tx + dx, z: tz + dz }
        const dy = terrainHeight(dpos.x, dpos.z)
        for (const [lx, lz] of [[-0.9, -0.5], [0.9, -0.5], [0, 1.0]] as [number, number][]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), steelMat)
          leg.position.set(dpos.x + lx, dy + 1.3, dpos.z + lz)
          leg.rotation.x = lz !== 0 ? -0.3 : 0.3
          leg.castShadow = hi
          staticRoot.add(leg)
        }
        const dish = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 8, 0, Math.PI), dishMat)
        dish.position.set(dpos.x, dy + 2.8, dpos.z)
        dish.rotation.set(-Math.PI / 2 + 0.5, 0, 0)
        dish.scale.set(1, 1, 0.55)
        dish.castShadow = hi
        staticRoot.add(dish)
        const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), steelMat)
        feed.position.set(dpos.x, dy + 3.3, dpos.z + 0.35)
        feed.rotation.x = 0.9
        staticRoot.add(feed)
        colliders.push({ kind: 'cylinder', cx: dpos.x, cz: dpos.z, y0: dy, y1: dy + 3.4, r: 1.7 })
        // ящик с оборудованием у тарелки
        const rack = new THREE.Mesh(boxGeo, lam(0x4a5240))
        rack.scale.set(1.1, 0.8, 0.7)
        rack.position.set(dpos.x + 2.2, dy + 0.4, dpos.z + 1.4)
        rack.castShadow = hi
        staticRoot.add(rack)
        colliders.push({ kind: 'box', cx: dpos.x + 2.2, cz: dpos.z + 1.4, y0: dy, y1: dy + 0.8, hx: 0.55, hz: 0.35 })
        lootSpots.push({ x: dpos.x + 2.2, z: dpos.z + 1.4, y: dy + 0.9, tier: 'military', inside: false })
      }

      // дизель-генератор: корпус + выхлоп + радиатор
      {
        const gx = tx - 8, gz = tz - 4
        const gy = terrainHeight(gx, gz)
        const gen = new THREE.Mesh(boxGeo, lam(0x54602a))
        gen.scale.set(2.4, 1.5, 1.3)
        gen.position.set(gx, gy + 0.75, gz)
        gen.castShadow = hi; gen.receiveShadow = hi
        staticRoot.add(gen)
        colliders.push({ kind: 'box', cx: gx, cz: gz, y0: gy, y1: gy + 1.5, hx: 1.2, hz: 0.65 })
        const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 8), steelMat)
        exhaust.position.set(gx - 0.8, gy + 2.0, gz)
        staticRoot.add(exhaust)
        for (let i = 0; i < 4; i++) {
          const fin = new THREE.Mesh(boxGeo, steelMat)
          fin.scale.set(0.08, 1.0, 1.1)
          fin.position.set(gx + 1.18, gy + 0.75, gz - 0.4 + i * 0.28)
          staticRoot.add(fin)
        }
        lootSpots.push({ x: gx, z: gz + 1.6, y: gy + 0.25, tier: 'military', inside: false })
      }

      // военный лут на площадках (наверх — повод забраться)
      lootSpots.push({ x: tx + 0.9, z: L2Z - 0.6, y: by + 10.55, tier: 'military', inside: false })
      lootSpots.push({ x: tx - 0.8, z: L2Z + 0.5, y: by + 10.55, tier: 'military', inside: false })
      lootSpots.push({ x: tx - 0.7, z: L1Z + 0.4, y: by + 5.31, tier: 'mid', inside: false })
    }
  }

  // ============================================================
  // v21 «РУМБ»: МАЯК на западном мысу — полосатая башня 14 м,
  // внешняя двухмаршевая лестница (восточная сторона), галерея
  // с перилами, стеклянный фонарь с ВРАЩАЮЩИМСЯ лучом,
  // домик смотрителя, причал с катером. Военный лут наверху.
  // ============================================================
  const beacons: THREE.Group[] = []
  // v33 «НОЧНАЯ СМЕНА»: материалы аддитивных лучей маяка —
  // в темноте лучи ярче (opacity = 0.16 + 0.18×nightK в game.ts)
  const beaconMats: THREE.MeshBasicMaterial[] = []
  {
    const lh = towns.find(t => t.kind === 'lighthouse')
    if (lh) {
      const tx = lh.x, tz = lh.z
      const by = terrainHeight(tx, tz) // 7.7 — плато мыса
      const stoneMat = lam(0x8f8d86)
      const whiteMat = lam(0xe8e4da)
      const redMat = lam(0xc03028)
      const darkMat = lam(0x3a3f42)
      const glassMat = new THREE.MeshLambertMaterial({ color: 0xcfe3ea, transparent: true, opacity: 0.5 })

      // ---- каменный цоколь (плита + ступень) ----
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 1.1, 12), stoneMat)
      plinth.position.set(tx, by + 0.55, tz)
      plinth.castShadow = hi; plinth.receiveShadow = hi
      staticRoot.add(plinth)
      colliders.push({ kind: 'box', cx: tx, cz: tz, y0: by, y1: by + 1.1, hx: 3.2, hz: 3.2 })

      // ---- полосатая башня (красно-белые пояса) ----
      // высота подобрана: верх галереи = верх 2-го марша + 4 см
      const TOWER_H = 9.0
      const towerY0 = by + 1.1
      const towerY1 = towerY0 + TOWER_H
      for (let i = 0; i < 6; i++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(2.5 - i * 0.07, 2.55 - i * 0.07, TOWER_H / 6, 14),
          i % 2 === 0 ? whiteMat : redMat,
        )
        seg.position.set(tx, towerY0 + TOWER_H / 6 * (i + 0.5), tz)
        seg.castShadow = hi; seg.receiveShadow = hi
        staticRoot.add(seg)
      }
      // дверь смотрителя (юг, на цоколе — визуал)
      const lhDoor = new THREE.Mesh(boxGeo, darkMat)
      lhDoor.scale.set(1.1, 1.9, 0.12)
      lhDoor.position.set(tx, by + 1.05, tz + 3.32)
      staticRoot.add(lhDoor)
      // мансардные окошки по поясам (визуал, 4 стороны)
      for (let i = 1; i < 5; i++) {
        for (const [ox, oz, ry] of [[0, 2.42, 0], [2.42, 0, Math.PI / 2], [0, -2.42, Math.PI], [-2.42, 0, -Math.PI / 2]] as [number, number, number][]) {
          const win = new THREE.Mesh(boxGeo, darkMat)
          win.scale.set(0.5, 0.7, 0.1)
          win.position.set(tx + ox, towerY0 + TOWER_H / 6 * (i + 0.5), tz + oz)
          win.rotation.y = ry
          staticRoot.add(win)
        }
      }

      // ---- галерея наверху: диск + перила с ПРОЁМОМ на востоке ----
      const galY = towerY1 + 0.18 // верх диска
      const gal = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.36, 16), stoneMat)
      gal.position.set(tx, towerY1, tz)
      gal.castShadow = hi; gal.receiveShadow = hi
      staticRoot.add(gal)
      colliders.push({ kind: 'box', cx: tx, cz: tz, y0: towerY1 - 0.18, y1: galY, hx: 3.5, hz: 3.5 })
      // перила: 12 сегментов; ПРОЁМ на северо-востоке (43°) — там мостик
      for (let s = 0; s < 12; s++) {
        const ang = (s + 0.5) / 12 * Math.PI * 2
        // пропускаем сегменты, попадающие в сектор мостика (30°…60°)
        const deg = ((ang * 180 / Math.PI) % 360 + 360) % 360
        if (deg > 30 && deg < 60) continue
        const rx = tx + Math.cos(ang) * 3.32
        const rz = tz + Math.sin(ang) * 3.32
        const post = new THREE.Mesh(boxGeo, darkMat)
        post.scale.set(0.09, 1.05, 0.09)
        post.position.set(rx, galY + 0.52, rz)
        staticRoot.add(post)
        const rail = new THREE.Mesh(boxGeo, whiteMat)
        rail.scale.set(1.85, 0.07, 0.07)
        rail.position.set(tx + Math.cos(ang + Math.PI / 12) * 3.32, galY + 1.0, tz + Math.sin(ang + Math.PI / 12) * 3.32)
        rail.rotation.y = -ang - Math.PI / 12 + Math.PI / 2
        staticRoot.add(rail)
        colliders.push({ kind: 'box', cx: rx, cz: rz, y0: galY, y1: galY + 1.05, hx: 0.5, hz: 0.5 })
      }

      // ---- фонарь: стеклянный барабан + купол + ВРАЩАЮЩИЙСЯ луч ----
      const lampY0 = galY
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 2.2, 12), glassMat)
      drum.position.set(tx, lampY0 + 1.1, tz)
      staticRoot.add(drum)
      for (let i = 0; i < 6; i++) {
        const ang = i / 6 * Math.PI * 2
        const mull = new THREE.Mesh(boxGeo, darkMat)
        mull.scale.set(0.09, 2.2, 0.09)
        mull.position.set(tx + Math.cos(ang) * 1.55, lampY0 + 1.1, tz + Math.sin(ang) * 1.55)
        staticRoot.add(mull)
      }
      const dome = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.3, 12), redMat)
      dome.position.set(tx, lampY0 + 2.2 + 0.62, tz)
      dome.castShadow = hi
      staticRoot.add(dome)
      colliders.push({ kind: 'box', cx: tx, cz: tz, y0: lampY0 + 2.2, y1: lampY0 + 3.4, hx: 1.9, hz: 1.9 })
      // источник света в фонаре (тёплый, статичный)
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }))
      lamp.position.set(tx, lampY0 + 1.15, tz)
      staticRoot.add(lamp)
      // вращающийся луч: 2 крыла-конуса (аддитивные, полупрозрачные)
      const beacon = new THREE.Group()
      beacon.position.set(tx, lampY0 + 1.15, tz)
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffedb0, transparent: true, opacity: 0.16, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      })
      beaconMats.push(beamMat)   // v33: лучи маяка ярче ночью
      for (const sgn of [-1, 1]) {
        const beam = new THREE.Mesh(new THREE.ConeGeometry(1.9, 34, 8, 1, true), beamMat)
        // конус лежит горизонтально: ось Y → X, остриё у фонаря
        beam.rotation.z = sgn * Math.PI / 2
        beam.position.x = sgn * 17
        beacon.add(beam)
      }
      scene.add(beacon)
      beacons.push(beacon)

      // ---- пристрой-лестница (восточное крыло): ДВЕ ПАРАЛЛЕЛЬНЫЕ
      // дорожки ступеней — западная поднимается на север, восточная
      // спускается взглядом на юг (обратный марш НАД НИЖНЕЙ не висит:
      // дорожки рядом, головы не упираются). Разворот — северная
      // площадка; вход с юга; верх восточной дорожки (юг, +10.24)
      // выходит по мостику (запад от дорожки) на галерею ----
      const AX = tx + 3.8 // центр крыла
      const wingH = 11.2
      // стены крыла: западная (вдоль башни), восточная, северная, юг с проёмом
      const mkWall = (cx: number, cz: number, w: number, d: number, mat: THREE.Material) => {
        const wall = new THREE.Mesh(boxGeo, mat)
        wall.scale.set(w, wingH, d)
        wall.position.set(cx, by + wingH / 2, cz)
        wall.castShadow = hi; wall.receiveShadow = hi
        staticRoot.add(wall)
        colliders.push({ kind: 'box', cx, cz, y0: by, y1: by + wingH, hx: w / 2, hz: d / 2 })
      }
      mkWall(tx + 2.55, tz, 0.25, 9.1, whiteMat)      // запад (вплотную к башне)
      mkWall(tx + 5.05, tz, 0.25, 9.1, whiteMat)      // восток
      mkWall(AX, tz - 4.55, 2.5, 0.25, whiteMat)      // север
      mkWall(AX - 1.0, tz + 4.55, 1.1, 0.25, whiteMat)   // юг слева от входа
      mkWall(AX + 1.15, tz + 4.55, 0.95, 0.25, whiteMat) // юг справа
      const lintel = new THREE.Mesh(boxGeo, redMat)
      lintel.scale.set(1.3, wingH - 2.15, 0.25)
      lintel.position.set(AX, by + 2.15 + (wingH - 2.15) / 2, tz + 4.55)
      lintel.castShadow = hi
      staticRoot.add(lintel)
      // частичная крыша крыла над северной половиной (силуэт + зонт)
      {
        const wroof = new THREE.Mesh(boxGeo, redMat)
        wroof.scale.set(2.9, 0.22, 3.6)
        wroof.position.set(AX, by + wingH + 0.11, tz - 2.7)
        wroof.castShadow = hi
        staticRoot.add(wroof)
      }
      // дорожка 1 (запад): с юга на север, от земли до +5.12
      addStairs(AX - 0.62, tz + 4.3, by, 16, 'n')
      // дорожка 2 (восток): с севера на юг, от +5.12 до +10.24
      addStairs(AX + 0.5, tz - 4.3, by + 5.12, 16, 's')
      // северная площадка разворота (перекрывает обе дорожки)
      {
        const land = new THREE.Mesh(boxGeo, stoneMat)
        land.scale.set(2.3, 0.32, 1.7)
        land.position.set(AX, by + 4.98, tz - 3.85)
        land.castShadow = hi; land.receiveShadow = hi
        staticRoot.add(land)
        colliders.push({ kind: 'box', cx: AX, cz: tz - 3.85, y0: by + 4.82, y1: by + 5.14, hx: 1.15, hz: 0.85 })
      }
      // мостик: верх дорожки 2 (юг) → галерея; лежит ЗАПАДНЕЕ дорожки,
      // чтобы не перекрывать головы над последними ступенями
      {
        const gb = new THREE.Mesh(boxGeo, stoneMat)
        gb.scale.set(1.7, 0.36, 2.2)
        gb.position.set(tx + 2.9, towerY1, tz + 2.8)
        gb.castShadow = hi; gb.receiveShadow = hi
        staticRoot.add(gb)
        colliders.push({ kind: 'box', cx: tx + 2.9, cz: tz + 2.8, y0: towerY1 - 0.18, y1: galY, hx: 0.85, hz: 1.1 })
      }

      // ---- домик смотрителя (юго-восток, в плоском круге) ----
      {
        const kx = tx + 13, kz = tz + 7
        const keeper = { cx: kx, cz: kz, w: 6.5, d: 5.5, h: 3.4, rot: 0, doorSide: 3 as 0 | 1 | 2 | 3, type: 'house' as BuildingType }
        buildHouse(keeper, terrainHeight(kx, kz), 'common')
        allBuildings.push(keeper)
      }

      // ---- причал на запад в глубину + катер ----
      {
        // док от уреза воды (x≈-840, рельеф ≈ 1.1) на запад к глубине
        addDock(tx - 72, tz, -1, 0, 26)
        // катер у дального конца дока (глубина ≈ −2.2)
        BOAT_SPOTS.push({ x: tx - 100, z: tz + 3, yaw: Math.PI / 2 })
      }

      // ---- лут: военный на галерее, обычный у домика ----
      lootSpots.push({ x: tx - 1.2, z: tz + 1.6, y: galY + 0.3, tier: 'military', inside: false })
      lootSpots.push({ x: tx + 1.4, z: tz - 1.2, y: galY + 0.3, tier: 'military', inside: false })
      lootSpots.push({ x: tx + 0.8, z: tz + 2.6, y: galY + 0.3, tier: 'mid', inside: false })
    }
  }
  // ============================================================
  // v22 «ПОЛДЕНЬ»: ЛЕСОВОЗНЫЙ РАЗЪЕЗД на севере острова.
  // Узкоколейка (шаг 750 мм): рельсы на пропитанных шпалах идут
  // от станции на юго-восток ~215 м к лесопогрузке у Фермы.
  // На станции: сцеп из 3 вагонеток с брёвнами (запрыгнуть —
  // прыжок; лут сверху), водокачка с лестницей на площадку
  // (снайперское гнездо + военный лут), семафор, дрезина,
  // дровяные штабеля. Здания генерирует город (3 шт).
  // ============================================================
  {
    const st = towns.find(t => t.kind === 'railway')
    if (st) {
      const sx = st.x, sz = st.z
      const railMat = lam(0x6a6f74)
      const sleeperMat = lam(0x4a3826)
      const rustMat = lam(0x7a4a32)
      const woodMat2 = lam(0x7a5c38)
      const darkMat2 = lam(0x2e3134)

      // ---- путь: станция (-60,430) → лесопогрузка (~92,283) ----
      const ex = 92, ez = 283
      const rlen = Math.hypot(ex - sx, ez - sz)
      const rux = (ex - sx) / rlen, ruz = (ez - sz) / rlen
      const rpx = -ruz, rpz = rux // перпендикуляр («право» пути)
      // путь кладём по рельефу (узкоколейка вписывается в холмы)
      const railY = (s: number) => Math.max(terrainHeight(sx + rux * s, sz + ruz * s), 0.4) + 0.09
      // шпалы (шаг 1.4 м) + две нитки рельсов сегментами по 5.6 м
      for (let s = 6; s < rlen - 4; s += 1.4) {
        const cx = sx + rux * s, cz = sz + ruz * s
        const cy = railY(s)
        const sl = new THREE.Mesh(boxGeo, sleeperMat)
        sl.scale.set(0.85, 0.09, 0.22)
        sl.position.set(cx, cy - 0.045, cz)
        sl.rotation.y = Math.atan2(rux, ruz)
        staticRoot.add(sl)
      }
      for (let s = 6; s < rlen - 4; s += 5.6) {
        const segLen = Math.min(5.6, rlen - 4 - s)
        for (const off of [-0.36, 0.36]) {
          const cx = sx + rux * (s + segLen / 2) + rpx * off
          const cz = sz + ruz * (s + segLen / 2) + rpz * off
          const cy = (railY(s) + railY(s + segLen)) / 2
          const rg = new THREE.Mesh(boxGeo, railMat)
          rg.scale.set(0.07, 0.12, segLen)
          rg.position.set(cx, cy + 0.02, cz)
          rg.rotation.y = Math.atan2(rux, ruz)
          rg.castShadow = hi
          staticRoot.add(rg)
        }
      }
      // стрелочный перевод у станции: короткий боковой путь-тупик
      {
        const swS = 22
        for (let s = 0; s < 12; s += 1.4) {
          const cx = sx + rux * (swS + s) + rpx * (s * 0.06 + 0.5)
          const cz = sz + ruz * (swS + s) + rpz * (s * 0.06 + 0.5)
          const cy = railY(swS + s)
          const sl = new THREE.Mesh(boxGeo, sleeperMat)
          sl.scale.set(0.85, 0.09, 0.22)
          sl.position.set(cx, cy - 0.045, cz)
          sl.rotation.y = Math.atan2(rux, ruz) + s * 0.06
          staticRoot.add(sl)
        }
      }

      // ---- сцеп из 3 вагонеток с брёвнами (на главном пути) ----
      const mkFlatcar = (s: number, derailed: boolean): { x: number; z: number; y: number } => {
        const cx = sx + rux * s, cz = sz + ruz * s
        const baseY = railY(s) + 0.12
        const g = new THREE.Group()
        g.position.set(cx, 0, cz)
        g.rotation.y = Math.atan2(rux, ruz) + (derailed ? 0.55 : 0)
        // рама-платформа
        const deck = new THREE.Mesh(boxGeo, woodMat2)
        deck.scale.set(1.5, 0.16, 3.4)
        deck.position.set(0, baseY + 0.28, 0)
        deck.castShadow = hi; deck.receiveShadow = hi
        g.add(deck)
        // борта-стойки
        for (const bxs of [-0.68, 0.68]) {
          for (const bzs of [-1.55, 1.55]) {
            const post = new THREE.Mesh(boxGeo, woodMat2)
            post.scale.set(0.1, 0.55, 0.1)
            post.position.set(bxs, baseY + 0.62, bzs)
            g.add(post)
          }
        }
        // колёсные пары (чугунные диски)
        for (const wzs of [-1.15, 1.15]) {
          for (const wxs of [-0.55, 0.55]) {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 10), rustMat)
            wheel.rotation.z = Math.PI / 2
            wheel.position.set(wxs, baseY + 0.02, wzs)
            g.add(wheel)
          }
        }
        // груз: брёвна крест-накрест (2+2+1)
        const logMat2 = lam(0x6b4a2f)
        for (let layer = 0; layer < 3; layer++) {
          const cnt = layer === 2 ? 1 : 2
          for (let i = 0; i < cnt; i++) {
            const log = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 3.0, 8), logMat2)
            log.rotation.x = Math.PI / 2
            log.rotation.z = (layer % 2) * 0.06
            log.position.set((i - (cnt - 1) / 2) * 0.55 + (layer % 2) * 0.1, baseY + 0.52 + layer * 0.5, 0)
            log.castShadow = hi
            g.add(log)
          }
        }
        // сцепка-крюк
        const hook = new THREE.Mesh(boxGeo, darkMat2)
        hook.scale.set(0.1, 0.1, 0.24)
        hook.position.set(0, baseY + 0.3, 1.75)
        g.add(hook)
        staticRoot.add(g)
        // коллайдер платформы: залезть прыжком (верх на +0.62)
        const ang = Math.atan2(rux, ruz) + (derailed ? 0.55 : 0)
        const hx = Math.abs(Math.sin(ang)) * 0.75 + Math.abs(Math.cos(ang)) * 1.7
        const hz = Math.abs(Math.cos(ang)) * 0.75 + Math.abs(Math.sin(ang)) * 1.7
        colliders.push({ kind: 'box', cx, cz, y0: baseY - 0.1, y1: baseY + 0.62, hx, hz })
        // брёвна сверху — свой коллайдер (верх чуть ниже макушки груза,
        // чтобы прыжок с платформы доставал: 1.05 м прыжок > 0.77 м):
        // progression: земля → платформа (+0.83) → брёвна (+1.6) — лут наверху
        colliders.push({ kind: 'box', cx, cz, y0: baseY + 0.62, y1: baseY + 1.6, hx: hx * 0.9, hz: hz * 0.9 })
        return { x: cx, z: cz, y: baseY + 1.8 }
      }
      const car1 = mkFlatcar(38, false)
      const car2 = mkFlatcar(42.4, false)
      const car3 = mkFlatcar(46.8, true) // сошедшая с рельсов
      // лут на вагонетках — ВПЛОТНУЮ к грузу (не «висит в воздухе»):
      // car.y = верх брёвен + 0.02; лут-меш добавит своё смещение
      lootSpots.push({ x: car1.x + 0.3, z: car1.z, y: car1.y - 0.03, tier: 'mid', inside: false })
      lootSpots.push({ x: car3.x - 0.3, z: car3.z + 0.3, y: car3.y - 0.03, tier: 'military', inside: false })
      lootSpots.push({ x: car2.x, z: car2.z + 0.6, y: car2.y - 0.03, tier: 'common', inside: false })

      // ---- ВОДОКАЧКА: 4 ноги + бак + коническая крыша + лестница ----
      {
        const wx = sx + 16, wz = sz - 20
        const wy = terrainHeight(wx, wz)
        const legMat = lam(0x4a4438)
        const tankMat = lam(0x7d8288)
        const roofMat = lam(0x5c3a2e)
        // 4 опоры-ноги (крест-накрест раскосы)
        for (const [lx, lz] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]] as [number, number][]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 7.6, 8), legMat)
          leg.position.set(wx + lx, wy + 3.8, wz + lz)
          leg.castShadow = hi
          staticRoot.add(leg)
          colliders.push({ kind: 'cylinder', cx: wx + lx, cz: wz + lz, y0: wy, y1: wy + 7.6, r: 0.24 })
        }
        // раскосы
        for (const [ax, az, rx, rz] of [[-2.1, -2.1, 2.1, 2.1], [2.1, -2.1, -2.1, 2.1]] as [number, number, number, number][]) {
          const dx = wx + rx - (wx + ax), dz = wz + rz - (wz + az)
          const len = Math.hypot(dx, dz)
          const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len * 0.9, 6), legMat)
          brace.position.set(wx + (ax + rx) / 2, wy + 2.6, wz + (az + rz) / 2)
          brace.rotation.z = Math.atan2(Math.abs(dz), Math.abs(dx))
          brace.rotation.y = Math.atan2(dz, dx)
          staticRoot.add(brace)
        }
        // платформа-настил
        const platY = wy + 7.6
        const plat = new THREE.Mesh(boxGeo, woodMat2)
        plat.scale.set(5.4, 0.22, 5.4)
        plat.position.set(wx, platY, wz)
        plat.castShadow = hi; plat.receiveShadow = hi
        staticRoot.add(plat)
        colliders.push({ kind: 'box', cx: wx, cz: wz, y0: platY - 0.11, y1: platY + 0.11, hx: 2.7, hz: 2.7 })
        // перила по периметру: восток/запад/север — сплошные,
        // ЮГ — с ПРОЁМОМ под приход лестницы (x_rel 0.925..2.075)
        const railSides: [number, number, number, number][] = [
          [-2.62, 0, 0.1, 5.4], [2.62, 0, 0.1, 5.4], [0, -2.62, 5.4, 0.1],
          [-0.8875, 2.62, 3.625, 0.1], [2.3875, 2.62, 0.625, 0.1],
        ]
        for (const [px, pz, pw, pd] of railSides) {
          const rail = new THREE.Mesh(boxGeo, legMat)
          rail.scale.set(pw, 0.1, pd)
          rail.position.set(wx + px, platY + 0.95, wz + pz)
          staticRoot.add(rail)
          const rail2 = new THREE.Mesh(boxGeo, legMat)
          rail2.scale.set(pw, 0.08, pd)
          rail2.position.set(wx + px, platY + 0.55, wz + pz)
          staticRoot.add(rail2)
          colliders.push({ kind: 'box', cx: wx + px, cz: wz + pz, y0: platY, y1: platY + 1.0, hx: pw / 2, hz: pd / 2 })
        }
        // столбы перил
        for (const [px, pz] of [[-2.62, -2.62], [2.62, -2.62], [-2.62, 2.62], [2.62, 2.62], [0, -2.62], [0, 2.62], [-2.62, 0], [2.62, 0]] as [number, number][]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6), legMat)
          post.position.set(wx + px, platY + 0.5, wz + pz)
          staticRoot.add(post)
        }
        // бак + коническая крыша + труба
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 3.2, 12), tankMat)
        tank.position.set(wx, platY + 1.81, wz)
        tank.castShadow = hi
        staticRoot.add(tank)
        colliders.push({ kind: 'cylinder', cx: wx, cz: wz, y0: platY + 0.11, y1: platY + 3.4, r: 2.15 })
        const roof = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.5, 12), roofMat)
        roof.position.set(wx, platY + 4.15, wz)
        roof.castShadow = hi
        staticRoot.add(roof)
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.6, 6), rustMat)
        pipe.position.set(wx + 1.4, platY + 4.6, wz)
        staticRoot.add(pipe)
        // ЛЕСТНИЦА на площадку: марш с юга на север, приходит в
        // ЦЕНТР южной стороны (проём в перилах); якорь подобран так,
        // чтобы верхняя ступень ЗАХОДИЛА на платформу (стык без щели)
        addStairs(wx + 1.5, wz + 14.5, wy, 24, 'n')
        // лут наверху: снайперское гнездо с военным тиром
        lootSpots.push({ x: wx - 1.2, z: wz - 1.2, y: platY + 0.35, tier: 'military', inside: false })
        lootSpots.push({ x: wx + 1.4, z: wz + 1.0, y: platY + 0.35, tier: 'mid', inside: false })
      }

      // ---- СЕМАФОР у станции (мачта + крыло + линза) ----
      {
        const mx = sx + rux * 16 + rpx * 3.2
        const mz = sz + ruz * 16 + rpz * 3.2
        const my = terrainHeight(mx, mz)
        const mastMat = lam(0xd0cdc4)
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.4, 8), mastMat)
        mast.position.set(mx, my + 3.2, mz)
        mast.castShadow = hi
        staticRoot.add(mast)
        colliders.push({ kind: 'cylinder', cx: mx, cz: mz, y0: my, y1: my + 6.4, r: 0.2 })
        // уравновешенное крыло-семафор (наклонено — «стой»)
        const wing = new THREE.Mesh(boxGeo, lam(0xd8a020))
        wing.scale.set(0.12, 0.3, 2.6)
        wing.position.set(mx, my + 4.6, mz + 1.0)
        wing.rotation.z = 0.5
        wing.rotation.y = Math.atan2(rux, ruz)
        staticRoot.add(wing)
        // линза-огонь
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 8), new THREE.MeshBasicMaterial({ color: 0xd83020 }))
        lens.rotation.x = Math.PI / 2
        lens.position.set(mx, my + 5.4, mz + 0.3)
        staticRoot.add(lens)
        // балансир
        const counter = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), lam(0x333333))
        counter.position.set(mx - 0.5, my + 4.3, mz - 0.3)
        staticRoot.add(counter)
      }

      // ---- ДРЕЗИНА (ручная) на тупике ----
      {
        const dx2 = sx + rux * 30 + rpx * 2.2
        const dz2 = sz + ruz * 30 + rpz * 2.2
        const dy = railY(30) + 0.12
        const g = new THREE.Group()
        g.position.set(dx2, 0, dz2)
        g.rotation.y = Math.atan2(rux, ruz)
        const plat = new THREE.Mesh(boxGeo, woodMat2)
        plat.scale.set(1.1, 0.12, 2.0)
        plat.position.set(0, dy + 0.3, 0)
        plat.castShadow = hi
        g.add(plat)
        for (const wzs of [-0.7, 0.7]) {
          for (const wxs of [-0.5, 0.5]) {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 10), rustMat)
            wheel.rotation.z = Math.PI / 2
            wheel.position.set(wxs, dy + 0.05, wzs)
            g.add(wheel)
          }
        }
        // рычаг-качалка
        for (const sx2 of [-0.3, 0.3]) {
          const lever = new THREE.Mesh(boxGeo, darkMat2)
          lever.scale.set(0.07, 0.9, 0.07)
          lever.position.set(sx2, dy + 0.75, 0.2)
          lever.rotation.x = -0.3
          g.add(lever)
        }
        staticRoot.add(g)
        colliders.push({ kind: 'box', cx: dx2, cz: dz2, y0: dy, y1: dy + 0.55, hx: 0.75, hz: 1.3 })
        lootSpots.push({ x: dx2 + 1.2, z: dz2 + 0.4, y: dy + 0.3, tier: 'common', inside: false })
      }

      // ---- ЛЕСОПОГРУЗКА в конце пути: аппарель + штабеля + укосина ----
      {
        const lx = sx + rux * (rlen - 10), lz = sz + ruz * (rlen - 10)
        const ly = terrainHeight(lx, lz)
        // наклонная аппарель погрузки (сбоку от пути)
        const ramp = new THREE.Mesh(boxGeo, woodMat2)
        ramp.scale.set(2.2, 0.3, 6.5)
        ramp.position.set(lx + rpx * 3.4, ly + 0.55, lz + rpz * 3.4)
        ramp.rotation.order = 'YXZ'
        ramp.rotation.y = Math.atan2(rux, ruz)
        ramp.rotation.x = 0.16
        ramp.castShadow = hi; ramp.receiveShadow = hi
        staticRoot.add(ramp)
        colliders.push({ kind: 'box', cx: lx + rpx * 3.4, cz: lz + rpz * 3.4, y0: ly, y1: ly + 1.1, hx: 1.1, hz: 3.25 })
        // штабеля брёвен вдоль пути
        const logMat3 = lam(0x6b4a2f)
        for (let pile = 0; pile < 2; pile++) {
          const px2 = lx + rpx * (6 + pile * 5) + rux * (pile * 2)
          const pz2 = lz + rpz * (6 + pile * 5) + ruz * (pile * 2)
          const py2 = terrainHeight(px2, pz2)
          for (const [layer, count] of [[0, 3], [1, 2], [2, 1]] as [number, number][]) {
            for (let i = 0; i < count; i++) {
              const log = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 5, 8), logMat3)
              log.rotation.z = Math.PI / 2
              log.rotation.y = Math.atan2(rux, ruz)
              log.position.set(px2, py2 + 0.32 + layer * 0.6, pz2 - 0.75 + i * 0.75 + (layer % 2) * 0.37)
              log.castShadow = hi
              staticRoot.add(log)
            }
          }
          colliders.push({ kind: 'box', cx: px2, cz: pz2, y0: py2, y1: py2 + 1.9, hx: 2.6, hz: 1.5 })
        }
        // кран-укосина: столб + стрела + таль
        {
          const kx = lx + rpx * 3.4 - rux * 4
          const kz = lz + rpz * 3.4 - ruz * 4
          const ky = terrainHeight(kx, kz)
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.5, 8), darkMat2)
          mast.position.set(kx, ky + 3.25, kz)
          mast.castShadow = hi
          staticRoot.add(mast)
          colliders.push({ kind: 'cylinder', cx: kx, cz: kz, y0: ky, y1: ky + 6.5, r: 0.26 })
          const jib = new THREE.Mesh(boxGeo, lam(0x555b60))
          jib.scale.set(0.14, 0.14, 5.2)
          jib.position.set(kx + rux * 2.2, ky + 5.8, kz + ruz * 2.2)
          jib.rotation.y = Math.atan2(rux, ruz)
          jib.rotation.z = 0.22
          staticRoot.add(jib)
          // трос + крюк
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 4), lam(0x222222))
          cable.position.set(kx + rux * 4.0, ky + 4.6, kz + ruz * 4.0)
          staticRoot.add(cable)
          const hook2 = new THREE.Mesh(boxGeo, rustMat)
          hook2.scale.set(0.16, 0.3, 0.16)
          hook2.position.set(kx + rux * 4.0, ky + 3.4, kz + ruz * 4.0)
          staticRoot.add(hook2)
        }
        lootSpots.push({ x: lx + rpx * 5.2, z: lz + rpz * 5.2, y: ly + 0.25, tier: 'mid', inside: false })
        lootSpots.push({ x: lx - rux * 6 + rpx * 2, z: lz - ruz * 6 + rpz * 2, y: terrainHeight(lx - rux * 6 + rpx * 2, lz - ruz * 6 + rpz * 2) + 0.25, tier: 'common', inside: false })
      }

      // ---- станционные мелочи: дровяные штабеля у депо, керосиновый фонарь на столбе ----
      {
        const rand = mulberry32(777)
        const logMat4 = lam(0x8a6a44)
        for (let pile = 0; pile < 2; pile++) {
          const px2 = sx - 24 + pile * 9
          const pz2 = sz + 14 + pile * 4
          const py2 = terrainHeight(px2, pz2)
          for (let layer = 0; layer < 3; layer++) {
            for (let i = 0; i < 4 - layer; i++) {
              const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 6), logMat4)
              log.rotation.z = Math.PI / 2
              log.position.set(px2, py2 + 0.16 + layer * 0.28, pz2 - 0.6 + i * 0.4)
              staticRoot.add(log)
            }
          }
          colliders.push({ kind: 'box', cx: px2, cz: pz2, y0: py2, y1: py2 + 1.1, hx: 1.0, hz: 0.9 })
        }
        // фонарь на столбе у вокзального домика
        const lx2 = sx + 8, lz2 = sz - 8
        const ly2 = terrainHeight(lx2, lz2)
        const pole2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.2, 6), darkMat2)
        pole2.position.set(lx2, ly2 + 2.1, lz2)
        pole2.castShadow = hi
        staticRoot.add(pole2)
        colliders.push({ kind: 'cylinder', cx: lx2, cz: lz2, y0: ly2, y1: ly2 + 4.2, r: 0.14 })
        const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), new THREE.MeshBasicMaterial({ color: 0xffe2a0 }))
        lantern.position.set(lx2, ly2 + 4.0, lz2)
        staticRoot.add(lantern)
        void rand
      }
    }
  }

  // ============================================================
  // v24 «ГЛУБИНА»: КАРЬЕР «ГЛУБИНЫЙ» — затопленная выработка.
  // Грунтовка от Р-7 → верхняя берма (бытовки) → серпантин вниз →
  // уступы с экскаватором/конвейером → берег озера → понтонные
  // мостки → земснаряд-баржа с военным лутом в центре котлована
  // ============================================================
  {
    const q = towns.find(t => t.kind === 'quarry')
    if (q) {
      const qx = QUARRY.x, qz = QUARRY.z
      const rustMat = lam(0x7a4a32)
      const steelMat = lam(0x565b60)
      const darkMat2 = lam(0x2e3134)
      const dirtMat = lam(0x6e6046)
      const gravelMat = lam(0x7d786e)

      // ---- 1. ГРУНТОВАЯ ДОРОГА: съезд с Р-7 к серпантину ----
      // путевые точки (вне котлована до самого въезда на берму).
      // v39 «ПРЯМОТА» БАГФИКС «рваная грунтовка»: плиты 8.5×4 м
      // ложились вдоль ОСТРОЙ ломаной — на поворотах расходились
      // клиновидными щелями, края парили над кочками (репорт
      // игрока: «трассы кривые»). Теперь траектория СГЛАЖИВАЕТСЯ
      // сплайном Катмулла-Рома и режется на шаг 3 м, а полотно —
      // ЕДИНАЯ МИТРОВАННАЯ ЛЕНТА (боковые границы стыкуются
      // стык-в-стык на любых углах), каждый угол лежит на
      // рельефе (+0.22 над «крышкой» карьера).
      {
        const curve = new THREE.CatmullRomCurve3(
          DIRT_ROAD_PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3)
        const NSEG = Math.max(8, Math.ceil(curve.getLength() / 3))
        const pts = curve.getSpacedPoints(NSEG)
        const HW = 4.25
        // границы ленты: боковое направление — центральная разность
        const L: number[][] = [], R: number[][] = []
        for (let i = 0; i <= NSEG; i++) {
          const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(NSEG, i + 1)]
          let dx = p1.x - p0.x, dz = p1.z - p0.z
          const dl = Math.hypot(dx, dz) || 1e-6
          dx /= dl; dz /= dl
          L.push([pts[i].x - dz * HW, pts[i].z + dx * HW])
          R.push([pts[i].x + dz * HW, pts[i].z - dx * HW])
        }
        const pos: number[] = [], nrm: number[] = []
        const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
          // a..d — углы квад (мировые XZ); высоты сэмплируем тут же
          const yA = terrainHeight(a[0], a[1]) + 0.22
          const yB = terrainHeight(b[0], b[1]) + 0.22
          const yC = terrainHeight(c[0], c[1]) + 0.22
          const yD = terrainHeight(d[0], d[1]) + 0.22
          pos.push(a[0], yA, a[1], b[0], yB, b[1], c[0], yC, c[1],
            a[0], yA, a[1], c[0], yC, c[1], d[0], yD, d[1])
          const u = new THREE.Vector3(c[0] - a[0], (yC + yD - yA - yB) / 2, c[1] - a[1])
          const v = new THREE.Vector3(b[0] - a[0], yB - yA, b[1] - a[1])
          const nn = new THREE.Vector3().crossVectors(u, v).normalize()
          if (nn.y < 0) nn.multiplyScalar(-1)
          for (let k = 0; k < 6; k++) nrm.push(nn.x, nn.y, nn.z)
        }
        for (let i = 0; i < NSEG; i++) {
          pushQuad(L[i], R[i], R[i + 1], L[i + 1])
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3))
        const ribbon = new THREE.Mesh(g, dirtMat)
        ribbon.receiveShadow = hi
        staticRoot.add(ribbon)
        // щебёночная площадка-разворот на берме у начала серпантина
        // (v39: конформная — 4 угла по рельефу, края не парят)
        {
          const padGeo = new THREE.PlaneGeometry(16, 12)
          padGeo.rotateX(-Math.PI / 2)
          const p = padGeo.attributes.position as THREE.BufferAttribute
          for (let i = 0; i < p.count; i++) {
            const wx = -350 + p.getX(i), wz = -70 + p.getZ(i)
            p.setY(i, terrainHeight(wx, wz) - terrainHeight(-350, -70) + 0.22)
          }
          padGeo.computeVertexNormals()
          const pad = new THREE.Mesh(padGeo, gravelMat)
          pad.position.set(-350, terrainHeight(-350, -70), -70)
          pad.receiveShadow = hi
          staticRoot.add(pad)
        }
      }

      // ---- 2. ЗНАКИ: съезд с Р-7, скорость, кромка котлована ----
      {
        // щит «ГЛУБИНА» у съезда с Р-7 (лицом к едущим со стороны Лугового);
        // v39: съезд перенесён на ровный участок у (−355,85) — знак за ним
        addTownSign(-347, 92, Math.atan2(0.58, -0.81), 'ГЛУБИНА', 'quarry')
        addSpeedSign(-343, 95, Math.atan2(0.58, -0.81), 40)
        // предупреждающий знак у кромки: глубина затопления
        const wx = -333, wz = -66.5
        const wy = meshHeight(wx, wz) + 0.12
        if (wy > 1.6) {
          const g = new THREE.Group()
          g.position.set(wx, wy, wz)
          g.rotation.y = Math.PI / 2
          const pole = new THREE.Mesh(signPoleGeo, signPoleMat)
          pole.position.set(0, 1.15, 0)
          g.add(pole)
          const panel = textPanel(1.5, 1.5, (gc, w, h) => {
            gc.fillStyle = '#e8c02a'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#1a1a1a'
            gc.lineWidth = 8
            gc.strokeRect(8, 8, w - 16, h - 16)
            gc.fillStyle = '#1a1a1a'
            gc.font = 'bold 34px Arial'
            gc.textAlign = 'center'
            gc.textBaseline = 'middle'
            gc.fillText('!', w / 2, 46)
            gc.font = 'bold 15px Arial'
            gc.fillText('ГЛУБИНА', w / 2, 78)
            gc.fillText('9 М', w / 2, 96)
          })
          panel.position.set(0, 2.0, 0.02)
          g.add(panel)
          const back = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), lam(0x9aa0a6))
          back.position.set(0, 2.0, -0.02)
          back.rotation.y = Math.PI
          g.add(back)
          staticRoot.add(g)
          colliders.push({ kind: 'cylinder', cx: wx, cz: wz, y0: wy, y1: wy + 2.4, r: 0.1 })
        }
      }

      // ---- 3. ЭКСКАВАТОР на уступе 1 (гусеницы, дом, стрела с ковшом) ----
      {
        const ex = -428.2, ez = 5.7
        const ey = terrainHeight(ex, ez)
        const g = new THREE.Group()
        g.position.set(ex, ey, ez)
        g.rotation.y = 0.32 // лицом к забою (стене уступа)
        const paintMat = lam(0xb8862a)
        // гусеницы
        for (const tx of [-0.85, 0.85]) {
          const track = new THREE.Mesh(boxGeo, darkMat2)
          track.scale.set(0.9, 0.95, 4.2)
          track.position.set(tx, 0.48, 0)
          track.castShadow = hi
          g.add(track)
          // катки (валики вдоль борта)
          for (let i = 0; i < 5; i++) {
            const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.94, 8), steelMat)
            roller.rotation.z = Math.PI / 2
            roller.position.set(tx, 0.34, -1.6 + i * 0.8)
            g.add(roller)
          }
        }
        // поворотная платформа (дом)
        const house = new THREE.Mesh(boxGeo, paintMat)
        house.scale.set(2.3, 1.35, 3.2)
        house.position.set(0, 1.75, -0.35)
        house.castShadow = hi
        g.add(house)
        // кабина с окном
        const cab = new THREE.Mesh(boxGeo, paintMat)
        cab.scale.set(1.05, 1.25, 1.45)
        cab.position.set(0.62, 1.95, 0.75)
        cab.castShadow = hi
        g.add(cab)
        const win = new THREE.Mesh(boxGeo, lam(0x9fb6c2, { transparent: true, opacity: 0.55 }))
        win.scale.set(0.9, 0.7, 0.08)
        win.position.set(0.62, 2.15, 1.5)
        g.add(win)
        // двигательный отсек
        const eng = new THREE.Mesh(boxGeo, darkMat2)
        eng.scale.set(2.0, 0.8, 1.1)
        eng.position.set(0, 2.0, -1.9)
        g.add(eng)
        const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 6), darkMat2)
        exhaust.position.set(0.7, 2.75, -2.0)
        g.add(exhaust)
        // стрела: подъём от пяфы (0.55 вперёд) вверх, затем рукоять к забою
        const boom = new THREE.Mesh(boxGeo, paintMat)
        boom.scale.set(0.42, 0.5, 3.4)
        boom.position.set(0, 2.6, 1.85)
        boom.rotation.x = 0.42
        boom.castShadow = hi
        g.add(boom)
        const stick = new THREE.Mesh(boxGeo, paintMat)
        stick.scale.set(0.3, 0.34, 2.6)
        stick.position.set(0, 3.55, 3.6)
        stick.rotation.x = -0.62
        g.add(stick)
        // ковш у стены уступа
        const bucket = new THREE.Mesh(boxGeo, rustMat)
        bucket.scale.set(0.85, 0.9, 0.9)
        bucket.position.set(0, 2.6, 4.75)
        g.add(bucket)
        // гидроцилиндр
        const cyl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.6, 8), steelMat)
        cyl2.rotation.x = 1.05
        cyl2.position.set(0.35, 2.5, 1.7)
        g.add(cyl2)
        staticRoot.add(g)
        // коллайдеры: гусеницы + дом (стрела — навесная, без стены)
        colliders.push({ kind: 'box', cx: ex, cz: ez, y0: ey, y1: ey + 0.96, hx: 1.35, hz: 2.1 })
        colliders.push({ kind: 'box', cx: ex + Math.sin(0.32) * -0.35, cz: ez + Math.cos(0.32) * -0.35, y0: ey + 0.96, y1: ey + 2.45, hx: 1.2, hz: 1.7 })
        lootSpots.push({ x: ex - 2.2, z: ez - 1.0, y: ey + 0.25, tier: 'mid', inside: false })
      }

      // ---- 4. КОНВЕЙЕР: уступ 1 → гребень стены (разгрузка на берму) ----
      // верх ПОДНЯТ над гребнем (иначе лента ныряет в берму — стена
      // всего 6 м, а бермовое плато за ней на 13.5)
      {
        const bx = qx - 74.9, bz = qz - 37.0     // основание на уступе 1 (h 8.2)
        const tx = qx - 90.05, tz = qz - 44.42   // разгрузка над гребнем (r≈100.5)
        const by = terrainHeight(bx, bz)
        const ty = QUARRY.rimH + 0.8             // 14.3 — сброс породы на берму
        const len = Math.hypot(tx - bx, tz - bz)
        const yaw = Math.atan2(tx - bx, tz - bz)
        const g = new THREE.Group()
        g.position.set((bx + tx) / 2, (by + ty) / 2, (bz + tz) / 2)
        g.rotation.y = yaw
        // галерея ленты (наклонная)
        const truss = new THREE.Mesh(boxGeo, steelMat)
        truss.scale.set(1.1, 0.7, len + 1.2)
        truss.rotation.x = -Math.atan2(ty - by, len)
        truss.castShadow = hi
        g.add(truss)
        // лента сверху
        const belt = new THREE.Mesh(boxGeo, darkMat2)
        belt.scale.set(0.8, 0.12, len + 1.0)
        belt.rotation.x = -Math.atan2(ty - by, len)
        belt.position.set(0, 0.42, 0)
        g.add(belt)
        // опоры-устои через каждые ~4 м (высота от рельефа до ленты)
        for (let i = 0; i <= 4; i++) {
          const t = i / 4
          const lx = bx + (tx - bx) * t, lz = bz + (tz - bz) * t
          const ly = terrainHeight(lx, lz)
          const legH = by + (ty - by) * t - ly + 0.6
          if (legH < 0.4) continue
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, legH, 6), rustMat)
          leg.position.set(lx, ly + legH / 2 - 0.3, lz)
          leg.castShadow = hi
          staticRoot.add(leg)
          colliders.push({ kind: 'cylinder', cx: lx, cz: lz, y0: ly, y1: ly + legH - 0.3, r: 0.18 })
        }
        // привод-мотор у основания + натяжная станция
        const motor = new THREE.Mesh(boxGeo, rustMat)
        motor.scale.set(1.0, 0.9, 1.4)
        motor.position.set(bx + Math.sin(yaw) * -1.4, by + 0.45, bz + Math.cos(yaw) * -1.4)
        motor.castShadow = hi
        staticRoot.add(motor)
        colliders.push({ kind: 'box', cx: bx + Math.sin(yaw) * -1.4, cz: bz + Math.cos(yaw) * -1.4, y0: by, y1: by + 0.9, hx: 0.55, hz: 0.75 })
        staticRoot.add(g)
        lootSpots.push({ x: bx + 2.2, z: bz + 1.5, y: by + 0.25, tier: 'common', inside: false })
      }

      // ---- 5. ОТВАЛЫ ПОРОДЫ (конусы) на уступах ----
      {
        const rubbleMat = lam(0x8a857c)
        for (const [rx, rz, rs] of [[-527, -31.7, 2.4], [-489.4, -153.9, 2.0], [-468.1, -135.6, 1.7]] as [number, number, number][]) {
          const ry = terrainHeight(rx, rz)
          const cone = new THREE.Mesh(new THREE.ConeGeometry(rs, rs * 1.15, 9), rubbleMat)
          cone.position.set(rx, ry + rs * 0.57, rz)
          cone.castShadow = hi
          staticRoot.add(cone)
          colliders.push({ kind: 'cylinder', cx: rx, cz: rz, y0: ry, y1: ry + rs * 0.8, r: rs * 0.55 })
        }
      }

      // ---- 6. БУИ на воде котлована ----
      {
        const buoyMat = new THREE.MeshLambertMaterial({ color: 0xd8641e })
        for (const [ux, uz] of [[-455, -105], [-475, -85], [-438, -60]] as [number, number][]) {
          const buoy = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.55, 8), buoyMat)
          buoy.position.set(ux, 0.15, uz)
          staticRoot.add(buoy)
          const mast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 5), darkMat2)
          mast2.position.set(ux, 0.7, uz)
          staticRoot.add(mast2)
        }
      }

      // ---- 7. ПОНТОННЫЕ МОСТКИ: берег уступа 2 → земснаряд ----
      {
        const px = -451
        const shoreZ = -146, deckY0 = terrainHeight(px, shoreZ)
        const segs = 12
        const segLen = 2.667
        const plankMat = lam(0x8a7452)
        for (let i = 0; i < segs; i++) {
          const cz = shoreZ + (i + 0.5) * segLen
          const top = deckY0 - (i + 1) * (deckY0 - 0.79) / segs
          const seg = new THREE.Mesh(boxGeo, plankMat)
          seg.scale.set(2.0, 0.14, segLen + 0.05)
          seg.position.set(px, top - 0.07, cz)
          seg.castShadow = hi; seg.receiveShadow = hi
          staticRoot.add(seg)
          colliders.push({ kind: 'box', cx: px, cz, y0: top - 0.6, y1: top, hx: 1.0, hz: segLen / 2 })
          // сваи-опоры (каждый 2-й сегмент, обе стороны)
          if (i % 2 === 0) {
            for (const sx of [-0.95, 0.95]) {
              const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, top + 2.6, 6), darkMat2)
              pile.position.set(px + sx, top - 1.3, cz)
              staticRoot.add(pile)
            }
          }
        }
        lootSpots.push({ x: px + 1.6, z: shoreZ - 2, y: deckY0 + 0.25, tier: 'mid', inside: false })
      }

      // ---- 8. ЗЕМСНАРЯД-БАРЖА в центре котлована ----
      {
        const bx = -451, bz = -108
        const deckY = 0.45
        const g = new THREE.Group()
        g.position.set(bx, 0, bz)
        const hullMat = lam(0x4a5e6a)
        const houseMat = lam(0xb0b6ba)
        const yellowMat = lam(0xd8a020)
        // корпус-понтон (осадка 0.55, надводный борт 0.45)
        const hull = new THREE.Mesh(boxGeo, hullMat)
        hull.scale.set(3.6, 1.0, 12)
        hull.position.set(0, -0.05, 0)
        hull.castShadow = hi
        g.add(hull)
        // фальшборт по периметру (проём в корме — сходни)
        const bulwark = (w: number, d: number, x: number, z: number) => {
          const b = new THREE.Mesh(boxGeo, hullMat)
          b.scale.set(w, 0.5, d)
          b.position.set(x, deckY + 0.25, z)
          g.add(b)
        }
        bulwark(0.18, 12, -1.71, 0)          // левый борт
        bulwark(0.18, 12, 1.71, 0)           // правый борт
        bulwark(3.6, 0.18, 0, 5.91)          // нос (южный торец)
        bulwark(1.3, 0.18, -1.15, -5.91)     // корма слева от сходней
        bulwark(1.3, 0.18, 1.15, -5.91)      // корма справа
        // рубка-пост управления (на корме)
        const house = new THREE.Mesh(boxGeo, houseMat)
        house.scale.set(2.3, 2.0, 2.3)
        house.position.set(0, deckY + 1.0, -4.2)
        house.castShadow = hi
        g.add(house)
        const hw = new THREE.Mesh(boxGeo, lam(0x9fb6c2, { transparent: true, opacity: 0.55 }))
        hw.scale.set(2.34, 0.7, 0.06)
        hw.position.set(0, deckY + 1.35, -3.05)
        g.add(hw)
        const roof2 = new THREE.Mesh(boxGeo, hullMat)
        roof2.scale.set(2.5, 0.14, 2.5)
        roof2.position.set(0, deckY + 2.05, -4.2)
        g.add(roof2)
        // труба выхлопа рубки
        const pipe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 6), darkMat2)
        pipe2.position.set(0.8, deckY + 2.6, -4.6)
        g.add(pipe2)
        // А-образный портал-кран над носом
        for (const ax of [-1.3, 1.3]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 4.6, 6), yellowMat)
          leg.position.set(ax, deckY + 2.3, 2.6)
          leg.rotation.z = ax > 0 ? -0.22 : 0.22
          g.add(leg)
        }
        const crossbeam = new THREE.Mesh(boxGeo, yellowMat)
        crossbeam.scale.set(3.2, 0.22, 0.22)
        crossbeam.position.set(0, deckY + 4.35, 2.6)
        g.add(crossbeam)
        // всасывающий став (труба с носа в воду, наклонно)
        const suck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 5.6, 8), rustMat)
        suck.position.set(0, deckY + 1.7, 5.6)
        suck.rotation.x = 1.05
        g.add(suck)
        // оголовок-забралник на конце става
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.6, 8), rustMat)
        head.position.set(0, -0.4, 7.9)
        g.add(head)
        // транспортёрная галерея на палубе (стакер в корму)
        const stacker = new THREE.Mesh(boxGeo, steelMat)
        stacker.scale.set(0.8, 0.55, 4.4)
        stacker.position.set(0, deckY + 0.85, -1.0)
        stacker.rotation.x = -0.18
        g.add(stacker)
        // свай-опоры (спуды) по углам кормы
        for (const [sx, sz] of [[-1.5, -5.4], [1.5, -5.4]] as [number, number][]) {
          const spud = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.2, 8), yellowMat)
          spud.position.set(sx, deckY + 1.2, sz)
          g.add(spud)
        }
        // кнехты-утки по бортам
        for (const [kx, kz] of [[-1.6, 3.5], [1.6, 3.5], [-1.6, -2.5], [1.6, -2.5]] as [number, number][]) {
          const bollard = new THREE.Mesh(boxGeo, darkMat2)
          bollard.scale.set(0.22, 0.18, 0.5)
          bollard.position.set(kx, deckY + 0.12, kz)
          g.add(bollard)
        }
        staticRoot.add(g)
        // коллайдеры: корпус (плавучесть с боков), рубка, портал
        colliders.push({ kind: 'box', cx: bx, cz: bz, y0: -0.55, y1: deckY, hx: 1.8, hz: 6.0 })
        colliders.push({ kind: 'box', cx: bx, cz: bz - 4.2, y0: deckY, y1: deckY + 2.05, hx: 1.15, hz: 1.15 })
        colliders.push({ kind: 'box', cx: bx, cz: bz - 1.0, y0: deckY, y1: deckY + 1.15, hx: 0.4, hz: 2.2 })
        // военный лут на палубе — фирменная точка v24 (АС «ВАЛ»),
        // гарантированная: земснаряд — «сундук» локации
        lootSpots.push({ x: bx - 0.8, z: bz + 1.6, y: deckY + 0.25, tier: 'military', inside: false, guaranteed: true })
        lootSpots.push({ x: bx + 0.9, z: bz + 0.2, y: deckY + 0.25, tier: 'military', inside: false, guaranteed: true })
        lootSpots.push({ x: bx - 0.4, z: bz - 2.6, y: deckY + 0.25, tier: 'mid', inside: false })
      }

      // ---- 9. БОЧКИ/ЯЩИКИ на уступах ----
      addBarrel(-426, 10)
      addBarrel(-515, -80)
      addBarrel(-398, -68)
      addCrate(-428, 3, 1)
      addCrate(-512, -76, 2)
      addCrate(-362, -130, 1)

      // ---- 10. ЛУТ на уступах (вне зданий) ----
      lootSpots.push({ x: -527, z: -33, y: terrainHeight(-527, -33) + 0.25, tier: 'mid', inside: false })
      lootSpots.push({ x: -480, z: -20.5, y: terrainHeight(-480, -20.5) + 0.25, tier: 'common', inside: false })
      lootSpots.push({ x: -407.2, z: -42.2, y: terrainHeight(-407.2, -42.2) + 0.25, tier: 'mid', inside: false })
      lootSpots.push({ x: -489.4, z: -151, y: terrainHeight(-489.4, -151) + 0.25, tier: 'common', inside: false })
    }
  }

  // ============================================================
  // v25 «ЗЕНИТ»: ОБСЕРВАТОРИЯ — астрономическая станция на холме.
  // Белый купол на цилиндрическом основании, ВНЕШНЯЯ прямая
  // лестница с севера (16 ступеней) на галерею-кольцо 360° —
  // снайперское гнездо с «фирменным» биноклем; астрограф на
  // бетонном пирсе, смотровая площадка над бухтой, скамейки
  // ============================================================
  {
    const o = towns.find(t => t.kind === 'observatory')
    if (o) {
      const O = OBSERVATORY
      const ox = O.x, oz = O.z
      const gy = O.baseH
      const ivory = lam(0xd8d2c4)
      const ivoryDark = lam(0xb9b2a2)
      const concrete = lam(0x8f8a80)
      const steelM = lam(0x565b60)
      const darkM2 = lam(0x2e3134)
      const woodM = lam(0x7a5c38)

      // ---- 1. КУПОЛ: основание + полусфера + щель-створка ----
      {
        const R = O.domeR
        const base = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.35, O.domeH, 20), ivory)
        base.position.set(ox, gy + O.domeH / 2, oz)
        base.castShadow = hi; base.receiveShadow = hi
        staticRoot.add(base)
        // пояс-рустовка + цоколь
        const belt = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.14, R + 0.14, 0.55, 20), ivoryDark)
        belt.position.set(ox, gy + 2.3, oz)
        staticRoot.add(belt)
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.55, R + 0.7, 0.35, 20), concrete)
        plinth.position.set(ox, gy + 0.17, oz)
        plinth.receiveShadow = hi
        staticRoot.add(plinth)
        // полусфера купола
        const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), ivory)
        dome.position.set(ox, gy + O.domeH, oz)
        dome.castShadow = hi
        staticRoot.add(dome)
        // щель-створка: тёмная полоса на куполе (азимут на бухту)
        const SLIT_AZ = 0.9
        const slitMat = lam(0x23262a)
        for (let i = 0; i < 4; i++) {
          const phi = 0.55 - i * 0.28 // от зенита вниз
          const rr = Math.sin(phi) * (R + 0.07)
          const yy = gy + O.domeH + Math.cos(phi) * (R + 0.07)
          const seg = new THREE.Mesh(boxGeo, slitMat)
          seg.scale.set(0.44, 0.07, 0.95)
          seg.position.set(ox + Math.sin(SLIT_AZ) * rr, yy, oz + Math.cos(SLIT_AZ) * rr)
          seg.rotation.y = SLIT_AZ
          staticRoot.add(seg)
        }
        // шахта-створка сверху
        const shutter = new THREE.Mesh(boxGeo, slitMat)
        shutter.scale.set(1.5, 1.1, 1.3)
        shutter.position.set(ox + Math.sin(SLIT_AZ) * R * 0.42, gy + O.domeH + R * 0.92, oz + Math.cos(SLIT_AZ) * R * 0.42)
        shutter.castShadow = hi
        staticRoot.add(shutter)
        // мачта-флюгер на макушке
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), steelM)
        mast.position.set(ox, gy + O.domeH + R + 0.7, oz)
        staticRoot.add(mast)
        // коллайдер купола (сплошной, до верха)
        colliders.push({ kind: 'cylinder', cx: ox, cz: oz, y0: gy, y1: gy + O.domeH + R, r: R })
      }

      // ---- 2. ГАЛЕРЕЯ-КОЛЬЦО 360° + ВНЕШНЯЯ ЛЕСТНИЦА (север) ----
      {
        const SEGN = 12
        for (let i = 0; i < SEGN; i++) {
          const a = (i + 0.5) / SEGN * Math.PI * 2
          const cx = ox + Math.cos(a) * O.galleryR
          const cz = oz + Math.sin(a) * O.galleryR
          const segLen = 2 * Math.PI * O.galleryR / SEGN - 0.15
          const seg = new THREE.Mesh(boxGeo, ivoryDark)
          seg.scale.set(1.6, 0.18, segLen)
          seg.position.set(cx, gy + O.domeH - 0.09, cz)
          // v25 БАГФИКС: поворот -a (НЕ -a+PI/2 — тот разворачивал
          // сегменты радиальными «спицами»); длина сегмента идёт
          // по касательной — кольцо собирается без разрывов
          seg.rotation.y = -a
          seg.castShadow = hi; seg.receiveShadow = hi
          staticRoot.add(seg)
          // перила: стойка + поручень (визуал, collider не нужен)
          const post = new THREE.Mesh(boxGeo, steelM)
          post.scale.set(0.07, 1.0, 0.07)
          post.position.set(ox + Math.cos(a) * (O.galleryR + 0.72), gy + O.domeH + 0.5, oz + Math.sin(a) * (O.galleryR + 0.72))
          staticRoot.add(post)
          const rail = new THREE.Mesh(boxGeo, steelM)
          rail.scale.set(0.06, 0.06, 2 * Math.PI * (O.galleryR + 0.72) / SEGN - 0.1)
          rail.position.set(ox + Math.cos(a) * (O.galleryR + 0.72), gy + O.domeH + 0.98, oz + Math.sin(a) * (O.galleryR + 0.72))
          rail.rotation.y = -a   // v25 БАГФИКС: касательная (как у пола)
          staticRoot.add(rail)
          // коллайдер сегмента пола галереи (v25 БАГФИКС: тангенциальная
          // ориентация — полудлина сегмента по касательной, 0.8 —
          // радиальная полуширина; лестница с севера попадает на стык
          // сегментов 8/9, их боксы перекрываются — проход есть)
          const hx = Math.abs(Math.sin(a)) * (segLen / 2) + Math.abs(Math.cos(a)) * 0.8
          const hz = Math.abs(Math.cos(a)) * (segLen / 2) + Math.abs(Math.sin(a)) * 0.8
          colliders.push({ kind: 'box', cx, cz, y0: gy + O.domeH - 0.18, y1: gy + O.domeH, hx, hz })
        }
        // лестница: 16 сплошных ступеней с севера (подъём к галерее)
        const STEPS = 16
        const rise = O.domeH / STEPS // 0.325 ≤ 0.65 — проходимо
        for (let i = 0; i < STEPS; i++) {
          const cz = oz - 20.4 + (i + 0.5) * 0.8
          const top = gy + (i + 1) * rise
          const step = new THREE.Mesh(boxGeo, concrete)
          step.scale.set(1.5, top - gy, 0.8)
          step.position.set(ox, gy + (top - gy) / 2, cz)
          step.castShadow = hi; step.receiveShadow = hi
          staticRoot.add(step)
          colliders.push({ kind: 'box', cx: ox, cz, y0: gy, y1: top, hx: 0.75, hz: 0.4 })
        }
      }

      // ---- 3. АСТРОГРАФ на бетонном пирсе (восток) ----
      {
        const tx = ox + 13, tz = oz - 8
        const pier = new THREE.Mesh(boxGeo, concrete)
        pier.scale.set(1.1, 1.3, 1.1)
        pier.position.set(tx, gy + 0.65, tz)
        pier.castShadow = hi; pier.receiveShadow = hi
        staticRoot.add(pier)
        const head = new THREE.Mesh(boxGeo, darkM2)
        head.scale.set(0.55, 0.45, 0.55)
        head.position.set(tx, gy + 1.5, tz)
        staticRoot.add(head)
        // труба (белая, 45° вверх-на-восток)
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 2.6, 12), ivory)
        tube.rotation.z = Math.PI / 4
        tube.position.set(tx + 0.75, gy + 2.35, tz)
        tube.castShadow = hi
        staticRoot.add(tube)
        // искатель
        const finder = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8), darkM2)
        finder.rotation.z = Math.PI / 4
        finder.position.set(tx + 0.5, gy + 2.62, tz)
        staticRoot.add(finder)
        // противовес
        const cw = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 10), steelM)
        cw.position.set(tx - 0.55, gy + 1.9, tz)
        staticRoot.add(cw)
        colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: gy, y1: gy + 1.7, r: 0.62 })
        lootSpots.push({ x: tx + 1.3, z: tz + 0.9, y: gy + 0.25, tier: 'mid', inside: false })
      }

      // ---- 4. СМОТРОВАЯ ПЛОЩАДКА над бухтой (восток) ----
      {
        const px = ox + 21, pz = oz - 3
        const deckY = gy + 0.55
        const deck = new THREE.Mesh(boxGeo, woodM)
        deck.scale.set(4.4, 0.16, 3.2)
        deck.position.set(px, deckY - 0.08, pz)
        deck.castShadow = hi; deck.receiveShadow = hi
        staticRoot.add(deck)
        for (const dx of [-1.9, 1.9]) for (const dz of [-1.3, 1.3]) {
          const post = new THREE.Mesh(boxGeo, woodM)
          post.scale.set(0.16, deckY - gy, 0.16)
          post.position.set(px + dx, gy + (deckY - gy) / 2, pz + dz)
          staticRoot.add(post)
        }
        // ограждение с 3 сторон (восток открыт — вид на бухту)
        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(boxGeo, woodM)
          rail.scale.set(0.08, 0.08, 3.2)
          rail.position.set(px, deckY + 0.95, pz + side * 1.56)
          staticRoot.add(rail)
          for (const rx of [-1.5, 0, 1.5]) {
            const post = new THREE.Mesh(boxGeo, woodM)
            post.scale.set(0.07, 0.95, 0.07)
            post.position.set(px + rx, deckY + 0.475, pz + side * 1.56)
            staticRoot.add(post)
          }
        }
        {
          const rail = new THREE.Mesh(boxGeo, woodM)
          rail.scale.set(4.4, 0.08, 0.08)
          rail.position.set(px - 2.16, deckY + 0.95, pz)
          staticRoot.add(rail)
          for (const rz of [-1.2, 0, 1.2]) {
            const post = new THREE.Mesh(boxGeo, woodM)
            post.scale.set(0.07, 0.95, 0.07)
            post.position.set(px - 2.16, deckY + 0.475, pz + rz)
            staticRoot.add(post)
          }
        }
        colliders.push({ kind: 'box', cx: px, cz: pz, y0: deckY - 0.16, y1: deckY, hx: 2.2, hz: 1.6 })
        lootSpots.push({ x: px + 0.6, z: pz + 0.4, y: deckY + 0.25, tier: 'mid', inside: false })
      }

      // ---- 5. СКАМЕЙКИ ДВОРА (2 шт) + лут у кладовой ----
      {
        const mkBench = (bx: number, bz: number, rotY: number) => {
          const g = new THREE.Group()
          g.position.set(ox + bx, gy, oz + bz)
          g.rotation.y = rotY
          const seat = new THREE.Mesh(boxGeo, woodM)
          seat.scale.set(1.7, 0.09, 0.45)
          seat.position.set(0, 0.45, 0)
          seat.castShadow = hi
          g.add(seat)
          const back = new THREE.Mesh(boxGeo, woodM)
          back.scale.set(1.7, 0.5, 0.07)
          back.position.set(0, 0.78, -0.19)
          g.add(back)
          for (const lx of [-0.7, 0.7]) {
            const leg = new THREE.Mesh(boxGeo, darkM2)
            leg.scale.set(0.09, 0.45, 0.4)
            leg.position.set(lx, 0.225, 0)
            g.add(leg)
          }
          staticRoot.add(g)
          colliders.push({ kind: 'box', cx: ox + bx, cz: oz + bz, y0: gy, y1: gy + 0.5, hx: 0.85, hz: 0.3 })
        }
        mkBench(-10, 5, 0.5)   // лицом к куполу
        mkBench(9, -14, -2.2)  // у лестницы
        lootSpots.push({ x: ox + 4.5, z: oz + 28.5, y: gy + 0.25, tier: 'common', inside: false })
        lootSpots.push({ x: ox + 7.5, z: oz + 28, y: gy + 0.25, tier: 'common', inside: false })
      }

      // ---- 6. ФИРМЕННЫЙ ЛУТ: бинокль «ЗЕНИТ-10» на галерее ----
      {
        // южная точка кольца — награда за подъём по лестнице
        lootSpots.push({ x: ox, z: oz + O.galleryR, y: gy + O.domeH + 0.25, tier: 'mid', inside: false, guaranteed: true, forceId: 'binoc' })
        lootSpots.push({ x: ox + O.galleryR, z: oz, y: gy + O.domeH + 0.25, tier: 'mid', inside: false })
        lootSpots.push({ x: ox - O.galleryR, z: oz, y: gy + O.domeH + 0.25, tier: 'mid', inside: false })
      }
    }
  }

  // ============================================================
  // v26 «СОСНА»: САНАТОРИЙ «СОСНОВЫЙ» — 18-я локация, западный
  // берег бухты. Кремовый корпус с КОЛОННАДОЙ (открытая галерея-
  // веранда + закрытые кабинеты), ПАРАДНАЯ лестница с фонтаном,
  // променад со скамейками и фонарями к пирсу, крыша-терраса
  // (двухмаршевая служебная лестница с запада, медпакет —
  // «фирменный» лут), беседка на лужайке, лодочный сарай.
  // Террейн: площадка 9 м → променад-терраса 3.2 м → пляж → пирс
  // ============================================================
  {
    const s = towns.find(t => t.kind === 'sanatorium')
    if (s) {
      const S = SANATORIUM
      const gy = S.baseH            // 5.5 — уровень площадки
      // v26: «виртуальные здания» — корпус/беседка/лодочный сарай
      // не в t.buildings (строятся вручную), но кусты/трава сверяются
      // с allBuildings — без записей они прорастали бы сквозь полы
      allBuildings.push({ cx: S.corpsX, cz: S.corpsZ, w: S.corpsW, d: S.corpsD, h: 3 * S.floorH, rot: 0, doorSide: 0, type: 'house' })
      allBuildings.push({ cx: S.gazeboX, cz: S.gazeboZ, w: 5.5, d: 5.5, h: 4.6, rot: 0, doorSide: 0, type: 'house' })
      allBuildings.push({ cx: S.pierX - 4, cz: S.pierZ - 10, w: 5.5, d: 4.5, h: 3.2, rot: 0, doorSide: 0, type: 'shed' })
      const cx = S.corpsX, cz = S.corpsZ
      const W = S.corpsW, D = S.corpsD
      const FH = S.floorH           // 3.2 — высота этажа
      const x0 = cx - W / 2, x1 = cx + W / 2   // 125..151
      const z0 = cz - D / 2, z1 = cz + D / 2   // 188..202
      const cream = lam(0xded6c2)
      const creamDark = lam(0xbfb49c)
      const trim = lam(0xa89e88)
      const roofGreen = lam(0x6e7f6a)   // медная зелень крыш
      const glassM = lam(0x2a3e46)      // тёмное стекло окон
      const concM = lam(0x8f8a80)
      const woodM = lam(0x7a5c38)
      const woodDarkM = lam(0x5c4426)
      const steelM = lam(0x565b60)
      const whiteM = lam(0xe8e2d4)

      // ---- 1. ГЛАВНЫЙ КОРПУС ----
      {
        // 1а. верхний массив: 2 закрытых этажа (12.2..18.6)
        const upper = new THREE.Mesh(boxGeo, cream)
        upper.scale.set(W, 2 * FH, D)
        upper.position.set(cx, gy + FH + FH, cz)
        upper.castShadow = hi; upper.receiveShadow = hi
        staticRoot.add(upper)
        colliders.push({ kind: 'box', cx, cz, y0: gy + FH, y1: gy + 3 * FH, hx: W / 2, hz: D / 2 })
        // междуэтажные и венчающий карнизы (пояса)
        for (const [yy, hh] of [[gy + FH + 0.04, 0.3], [gy + 2 * FH + 0.04, 0.3], [gy + 3 * FH - 0.02, 0.4]] as [number, number][]) {
          const belt = new THREE.Mesh(boxGeo, trim)
          belt.scale.set(W + 0.5, hh, D + 0.5)
          belt.position.set(cx, yy + hh / 2, cz)
          staticRoot.add(belt)
        }
        // пилястры по фасадам (вертикальные лопатки тонируют плоскость)
        for (const fx of [-W / 2 + 1.5, -W / 2 + 6.5, W / 2 - 6.5, W / 2 - 1.5]) {
          for (const sgn of [-1, 1]) {
            const pil = new THREE.Mesh(boxGeo, creamDark)
            pil.scale.set(0.4, 2 * FH, 0.18)
            pil.position.set(cx + fx, gy + FH + FH, cz + sgn * (D / 2 + 0.09))
            staticRoot.add(pil)
            const pil2 = new THREE.Mesh(boxGeo, creamDark)
            pil2.scale.set(0.18, 2 * FH, 0.4)
            pil2.position.set(cx + sgn * (W / 2 + 0.09), gy + FH + FH, cz + fx * D / W)
            staticRoot.add(pil2)
          }
        }
        // окна 2/3 этажей: тёмное стекло с рамой-наличником
        const winW = 1.15, winH = 1.5
        for (const floor of [0, 1]) {
          const wy = gy + FH + 0.85 + floor * FH
          // восточный/западный фасад: 7 окон
          for (let i = 0; i < 7; i++) {
            const wx = cx - W / 2 + 2 + i * (W - 4) / 6
            for (const sgn of [-1, 1]) {
              const wf = new THREE.Mesh(boxGeo, glassM)
              wf.scale.set(winW, winH, 0.08)
              wf.position.set(wx, wy, cz + sgn * (D / 2 + 0.05))
              staticRoot.add(wf)
              const wf2 = new THREE.Mesh(boxGeo, glassM)
              wf2.scale.set(0.08, winH, winW)
              wf2.position.set(cx + sgn * (W / 2 + 0.05), wy, wx)
              staticRoot.add(wf2)
            }
          }
          // северный/южный фасад: 4 окна
          for (let i = 0; i < 4; i++) {
            const wz = cz - D / 2 + 1.8 + i * (D - 3.6) / 3
            for (const sgn of [-1, 1]) {
              const wf = new THREE.Mesh(boxGeo, glassM)
              wf.scale.set(0.08, winH, winW)
              wf.position.set(cx + sgn * (W / 2 + 0.05), wy, wz)
              staticRoot.add(wf)
            }
          }
        }

        // 1б. цокольный этаж: ЗАКРЫТЫЕ кабинеты (запад) + открытая
        // галерея-колоннада (восток, x=146.5..151) с лутом
        const closedX1 = x1 - 4.5   // 146.5
        // пол кабинетов + пол галереи (цоколь-плита 0.25)
        const slb = new THREE.Mesh(boxGeo, concM)
        slb.scale.set(closedX1 - x0 + 0.3, 0.25, D + 0.3)
        slb.position.set((x0 + closedX1) / 2, gy + 0.125, cz)
        slb.receiveShadow = hi
        staticRoot.add(slb)
        const gsl = new THREE.Mesh(boxGeo, concM)
        gsl.scale.set(x1 - closedX1 + 0.3, 0.25, D + 0.3)
        gsl.position.set((closedX1 + x1) / 2, gy + 0.125, cz)
        gsl.receiveShadow = hi
        staticRoot.add(gsl)
        colliders.push({ kind: 'box', cx: (x0 + closedX1) / 2, cz, y0: gy, y1: gy + 0.25, hx: (closedX1 - x0) / 2, hz: D / 2 })
        colliders.push({ kind: 'box', cx: (closedX1 + x1) / 2, cz, y0: gy, y1: gy + 0.25, hx: (x1 - closedX1) / 2, hz: D / 2 })
        // стены кабинетов: запад (глухая), север/юг (с окнами),
        // восточная — с 2 дверными проёмами в галерею
        const mkWall = (wx: number, wz: number, ww: number, wd: number, wh: number) => {
          const m = new THREE.Mesh(boxGeo, cream)
          m.scale.set(ww, wh, wd)
          m.position.set(wx, gy + 0.25 + wh / 2, wz)
          m.castShadow = hi; m.receiveShadow = hi
          staticRoot.add(m)
        }
        mkWall(x0 + 0.15, cz, 0.3, D, FH - 0.25)                    // запад
        mkWall((x0 + closedX1) / 2, z0 + 0.15, closedX1 - x0, 0.3, FH - 0.25) // север
        mkWall((x0 + closedX1) / 2, z1 - 0.15, closedX1 - x0, 0.3, FH - 0.25) // юг
        // восточная стена: 3 сегмента + 2 ДВЕРНЫХ ПРОЁМА (z 191.95..193.05,
        // 196.95..198.05 — проход 1.1 м) с перемычками над ними
        mkWall(closedX1 + 0.15, (z0 + 191.95) / 2, 0.3, 191.95 - z0, FH - 0.25)
        mkWall(closedX1 + 0.15, cz, 0.3, 196.95 - 193.05, FH - 0.25)
        mkWall(closedX1 + 0.15, (198.05 + z1) / 2, 0.3, z1 - 198.05, FH - 0.25)
        for (const doorC of [191.95 + 0.55, 196.95 + 0.55]) {
          // перемычка над проёмом (визуал + коллайдер: пули/гранаты)
          const lin = new THREE.Mesh(boxGeo, cream)
          lin.scale.set(0.3, FH - 0.25 - 2.15, 1.1)
          lin.position.set(closedX1 + 0.15, gy + 0.25 + 2.15 + (FH - 0.25 - 2.15) / 2, doorC)
          staticRoot.add(lin)
          colliders.push({ kind: 'box', cx: closedX1 + 0.15, cz: doorC, y0: gy + 0.25 + 2.15, y1: gy + FH, hx: 0.15, hz: 0.55 })
        }
        colliders.push({ kind: 'box', cx: x0 + 0.15, cz, y0: gy + 0.25, y1: gy + FH, hx: 0.15, hz: D / 2 })
        colliders.push({ kind: 'box', cx: (x0 + closedX1) / 2, cz: z0 + 0.15, y0: gy + 0.25, y1: gy + FH, hx: (closedX1 - x0) / 2, hz: 0.15 })
        colliders.push({ kind: 'box', cx: (x0 + closedX1) / 2, cz: z1 - 0.15, y0: gy + 0.25, y1: gy + FH, hx: (closedX1 - x0) / 2, hz: 0.15 })
        colliders.push({ kind: 'box', cx: closedX1 + 0.15, cz: (z0 + 191.95) / 2, y0: gy + 0.25, y1: gy + FH, hx: 0.15, hz: (191.95 - z0) / 2 })
        colliders.push({ kind: 'box', cx: closedX1 + 0.15, cz, y0: gy + 0.25, y1: gy + FH, hx: 0.15, hz: (196.95 - 193.05) / 2 })
        colliders.push({ kind: 'box', cx: closedX1 + 0.15, cz: (198.05 + z1) / 2, y0: gy + 0.25, y1: gy + FH, hx: 0.15, hz: (z1 - 198.05) / 2 })
        // двери-полотна в проёмах (приоткрыты — визуал)
        for (const doorC of [191.95 + 0.55, 196.95 + 0.55]) {
          const dr = new THREE.Mesh(boxGeo, woodDarkM)
          dr.scale.set(0.09, 2.05, 1.0)
          dr.position.set(closedX1 + 0.15, gy + 0.25 + 1.025, doorC - 0.42)
          dr.rotation.y = 0.55
          staticRoot.add(dr)
        }
        // окна цоколя кабинетов (визуал снаружи)
        for (const side of [-1, 1]) {
          for (const fx of [-W / 2 + 4, -W / 2 + 9]) {
            const wf = new THREE.Mesh(boxGeo, glassM)
            wf.scale.set(1.0, 1.1, 0.08)
            wf.position.set(cx + fx, gy + 1.6, cz + side * (D / 2 + 0.05))
            staticRoot.add(wf)
          }
        }

        // 1в. КОЛОННАДА галереи: 7 колонн по восточной линии + углы
        const colGeo = new THREE.CylinderGeometry(0.32, 0.36, FH - 0.25, 10)
        const capGeo = new THREE.BoxGeometry(0.78, 0.22, 0.78)
        const mkCol = (px: number, pz: number) => {
          const c = new THREE.Mesh(colGeo, whiteM)
          c.position.set(px, gy + 0.25 + (FH - 0.25) / 2, pz)
          c.castShadow = hi
          staticRoot.add(c)
          const cap = new THREE.Mesh(capGeo, trim)
          cap.position.set(px, gy + FH - 0.11, pz)
          staticRoot.add(cap)
          const base = new THREE.Mesh(capGeo, trim)
          base.position.set(px, gy + 0.36, pz)
          staticRoot.add(base)
          colliders.push({ kind: 'cylinder', cx: px, cz: pz, y0: gy, y1: gy + FH, r: 0.36 })
        }
        for (let i = 0; i < 7; i++) mkCol(x1 - 0.8, cz - 6 + i * 2)          // восточный ряд
        for (const pz of [z0 + 0.8, z1 - 0.8]) for (const px of [x1 - 0.8, x1 - 2.9]) mkCol(px, pz) // углы галереи
        // антаблемент-фриз над колоннами (гордый вынос от грани массива)
        const frieze = new THREE.Mesh(boxGeo, trim)
        frieze.scale.set(0.9, 0.42, D + 0.4)
        frieze.position.set(x1 + 0.45, gy + FH + 0.21, cz)
        staticRoot.add(frieze)
        // ступени входа на галерею (2 шага по 0.125)
        for (let i = 0; i < 2; i++) {
          const st = new THREE.Mesh(boxGeo, concM)
          st.scale.set(3.2, 0.125, D + 0.2 - i * 0.3)
          st.position.set(x1 + 0.75 + i * 0.4, gy + 0.0625 + i * 0.125, cz)
          st.receiveShadow = hi
          staticRoot.add(st)
          colliders.push({ kind: 'box', cx: x1 + 0.75 + i * 0.4, cz, y0: gy, y1: gy + 0.125 * (i + 1), hx: 1.6, hz: (D + 0.2 - i * 0.3) / 2 })
        }
        // лут галереи
        lootSpots.push({ x: x1 - 1.2, z: cz - 3.5, y: gy + 0.5, tier: 'mid', inside: false })
        lootSpots.push({ x: x1 - 1.2, z: cz + 3.5, y: gy + 0.5, tier: 'mid', inside: false })

        // 1г. КРЫША-ТЕРРАСА: плита + парапет + павильон + шезлонги
        const roofY = gy + 3 * FH   // 18.6
        const rslab = new THREE.Mesh(boxGeo, concM)
        rslab.scale.set(W + 0.5, 0.2, D + 0.5)
        rslab.position.set(cx, roofY + 0.1, cz)
        rslab.receiveShadow = hi
        staticRoot.add(rslab)
        colliders.push({ kind: 'box', cx, cz, y0: roofY, y1: roofY + 0.2, hx: W / 2 + 0.25, hz: D / 2 + 0.25 })
        // парапет: восток/север/юг целиком, запад с проёмом у мостика
        const mkPar = (px: number, pz: number, pw: number, pd: number) => {
          const m = new THREE.Mesh(boxGeo, cream)
          m.scale.set(pw, 1.05, pd)
          m.position.set(px, roofY + 0.2 + 0.525, pz)
          m.castShadow = hi
          staticRoot.add(m)
          colliders.push({ kind: 'box', cx: px, cz: pz, y0: roofY + 0.2, y1: roofY + 1.25, hx: pw / 2, hz: pd / 2 })
        }
        mkPar(x1 + 0.1, cz, 0.22, D)               // восток
        mkPar(cx, z0 - 0.1, W, 0.22)               // север
        mkPar(cx, z1 + 0.1, W, 0.22)               // юг
        mkPar(x0 - 0.1, (z0 + z1 - 3.6) / 2, 0.22, z1 - 3.6 - z0) // запад (проём у юга 3.6)
        // павильон-вестибюль лестницы (юго-запад крыши)
        {
          const pvx = x0 + 2.2, pvz = z1 - 2.2
          for (const [ox2, oz2] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]] as [number, number][]) {
            const post = new THREE.Mesh(boxGeo, whiteM)
            post.scale.set(0.16, 2.2, 0.16)
            post.position.set(pvx + ox2, roofY + 1.3, pvz + oz2)
            staticRoot.add(post)
          }
          const pvRoof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.1, 4), roofGreen)
          pvRoof.rotation.y = Math.PI / 4
          pvRoof.position.set(pvx, roofY + 2.95, pvz)
          pvRoof.castShadow = hi
          staticRoot.add(pvRoof)
        }
        // шезлонги (2) + кашпо
        for (const lz of [cz - 4, cz - 1]) {
          const loung = new THREE.Group()
          const seat = new THREE.Mesh(boxGeo, woodM)
          seat.scale.set(0.55, 0.08, 1.7)
          seat.position.set(0, 0.35, 0)
          loung.add(seat)
          const back = new THREE.Mesh(boxGeo, woodM)
          back.scale.set(0.55, 0.08, 0.8)
          back.position.set(0, 0.62, -0.68)
          back.rotation.x = -0.6
          loung.add(back)
          for (const lx of [-0.24, 0.24]) {
            const leg = new THREE.Mesh(boxGeo, steelM)
            leg.scale.set(0.06, 0.35, 1.55)
            leg.position.set(lx, 0.175, 0)
            loung.add(leg)
          }
          loung.position.set(x1 - 2.4, roofY + 0.2, lz)
          loung.rotation.y = -Math.PI / 2
          staticRoot.add(loung)
          colliders.push({ kind: 'box', cx: x1 - 2.4, cz: lz, y0: roofY + 0.2, y1: roofY + 0.6, hx: 0.85, hz: 0.3 })
        }
        // «фирменный» лут: МЕДПАКЕТ на крыше-террасе (санаторий!)
        lootSpots.push({ x: cx + 4, z: cz, y: roofY + 0.45, tier: 'mid', inside: false, guaranteed: true, forceId: 'medkit' })
        lootSpots.push({ x: x0 + 2.2, z: z1 - 2.2, y: roofY + 0.45, tier: 'mid', inside: false })
        // лут в кабинетах цоколя (через двери галереи)
        lootSpots.push({ x: cx - 4, z: cz - 3, y: gy + 0.5, tier: 'mid', inside: true })
        lootSpots.push({ x: cx - 8, z: cz + 3, y: gy + 0.5, tier: 'common', inside: true })

        // 1д. СЛУЖЕБНАЯ ЛЕСТНИЦА на крышу (запад, 2 марша по 16 ступеней)
        const rise = (FH * 3) / 32   // 0.3
        const mkStep = (px: number, pz: number, top: number, fromY: number) => {
          const st = new THREE.Mesh(boxGeo, concM)
          st.scale.set(1.5, top - fromY, 0.78)
          st.position.set(px, fromY + (top - fromY) / 2, pz)
          st.castShadow = hi; st.receiveShadow = hi
          staticRoot.add(st)
          colliders.push({ kind: 'box', cx: px, cz: pz, y0: fromY, y1: top, hx: 0.75, hz: 0.39 })
        }
        // марш А: юг→север (z 202→190), подъём 9→13.8
        for (let i = 0; i < 16; i++) mkStep(x0 - 1.7, z1 - 0.5 - (i + 0.5) * 0.78, gy + (i + 1) * rise, gy)
        // площадка между маршами (север, уровень 13.8)
        const land1 = new THREE.Mesh(boxGeo, concM)
        land1.scale.set(1.5, 0.2, 2.2)
        land1.position.set(x0 - 1.7, gy + 16 * rise - 0.1, z0 + 1.1)
        land1.castShadow = hi
        staticRoot.add(land1)
        colliders.push({ kind: 'box', cx: x0 - 1.7, cz: z0 + 1.1, y0: gy, y1: gy + 16 * rise, hx: 0.75, hz: 1.1 })
        // марш Б: север→юг (z 190→202), подъём 13.8→18.6
        for (let i = 0; i < 16; i++) mkStep(x0 - 3.4, z0 + 0.5 + (i + 0.5) * 0.78, gy + 16 * rise + (i + 1) * rise, gy + 16 * rise)
        // мостик: верх марша Б (x0-3.4) → проём парапета (x0)
        const bridge = new THREE.Mesh(boxGeo, concM)
        bridge.scale.set(2.9, 0.2, 1.4)
        bridge.position.set(x0 - 1.6, roofY - 0.1, z1 - 1.6)
        staticRoot.add(bridge)
        colliders.push({ kind: 'box', cx: x0 - 1.6, cz: z1 - 1.6, y0: roofY - 0.2, y1: roofY, hx: 1.45, hz: 0.7 })
      }

      // ---- 2. ПАРАДНАЯ ЛЕСТНИЦА: площадка 5.5 → полка 3.2 ----
      // ступени «по рельефу»: верх каждой на 0.14 над землёй —
      // лестница врезана в S-склон бленда, без «висящих» ступеней
      {
        const N = S.stairN
        const tread = S.stairTread
        for (let i = 0; i < N; i++) {
          const px = S.stairX0 + (i + 0.5) * tread
          const top = Math.max(S.shelfH + 0.14, Math.min(gy, terrainHeight(px, S.stairZ0) + 0.14))
          const st = new THREE.Mesh(boxGeo, concM)
          st.scale.set(tread, top - S.shelfH, 8)
          st.position.set(px, S.shelfH + (top - S.shelfH) / 2, S.stairZ0)
          st.castShadow = hi; st.receiveShadow = hi
          staticRoot.add(st)
          colliders.push({ kind: 'box', cx: px, cz: S.stairZ0, y0: S.shelfH, y1: top, hx: tread / 2, hz: 4 })
        }
        // боковые парапеты (сегменты по ступеням, верх повторяет рельеф)
        for (const side of [-1, 1]) {
          for (let i = 0; i < N; i++) {
            const px = S.stairX0 + (i + 0.5) * tread
            const top = Math.max(S.shelfH + 0.14, Math.min(gy, terrainHeight(px, S.stairZ0) + 0.14))
            const wall = new THREE.Mesh(boxGeo, cream)
            wall.scale.set(tread, top - S.shelfH + 0.9, 0.25)
            wall.position.set(px, S.shelfH + (top - S.shelfH + 0.9) / 2, S.stairZ0 + side * 4.1)
            wall.castShadow = hi
            staticRoot.add(wall)
          }
          colliders.push({ kind: 'box', cx: S.stairX0 + N * tread / 2, cz: S.stairZ0 + side * 4.1, y0: S.shelfH, y1: gy + 0.9, hx: N * tread / 2, hz: 0.125 })
          const ballGeo2 = new THREE.SphereGeometry(0.3, 10, 8)
          for (const ex of [S.stairX0, S.stairX0 + N * tread]) {
            const ball = new THREE.Mesh(ballGeo2, whiteM)
            ball.position.set(ex, gy + 1.2, S.stairZ0 + side * 4.1)
            ball.castShadow = hi
            staticRoot.add(ball)
          }
        }
        lootSpots.push({ x: S.stairX0 + N * tread + 1.2, z: S.stairZ0, y: S.shelfH + 0.25, tier: 'common', inside: false })
      }

      // ---- 3. ФОНТААН на парадном дворе (между корпусом и лестницей) ----
      {
        const fx = (S.corpsX + S.corpsW / 2 + S.stairX0) / 2, fz = S.stairZ0
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.75, 18), concM)
        basin.position.set(fx, gy + 0.375, fz)
        basin.castShadow = hi
        staticRoot.add(basin)
        colliders.push({ kind: 'cylinder', cx: fx, cz: fz, y0: gy, y1: gy + 0.75, r: 2.7 })
        const water = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 0.06, 18), lam(0x4a86a8))
        water.position.set(fx, gy + 0.73, fz)
        staticRoot.add(water)
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.5, 10), whiteM)
        ped.position.set(fx, gy + 1.45, fz)
        ped.castShadow = hi
        staticRoot.add(ped)
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.7, 0.35, 14), whiteM)
        bowl.position.set(fx, gy + 2.3, fz)
        bowl.castShadow = hi
        staticRoot.add(bowl)
        const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 8), lam(0x9fd0e8))
        ;(jet.material as THREE.MeshLambertMaterial).transparent = true
        ;(jet.material as THREE.MeshLambertMaterial).opacity = 0.55
        jet.position.set(fx, gy + 3.2, fz)
        staticRoot.add(jet)
        lootSpots.push({ x: fx + 3.4, z: fz, y: gy + 0.25, tier: 'common', inside: false })
      }

      // ---- 4. ПРОМЕНАД-ПОЛКА: скамейки + фонари + борт ----
      {
        const mkBench2 = (bx: number, bz: number, rotY: number) => {
          const g = new THREE.Group()
          g.position.set(bx, meshHeight(bx, bz), bz)
          g.rotation.y = rotY
          const seat = new THREE.Mesh(boxGeo, woodM)
          seat.scale.set(1.7, 0.09, 0.45)
          seat.position.set(0, 0.45, 0)
          seat.castShadow = hi
          g.add(seat)
          const back = new THREE.Mesh(boxGeo, woodM)
          back.scale.set(1.7, 0.5, 0.07)
          back.position.set(0, 0.78, -0.19)
          g.add(back)
          for (const lx of [-0.7, 0.7]) {
            const leg = new THREE.Mesh(boxGeo, steelM)
            leg.scale.set(0.09, 0.45, 0.4)
            leg.position.set(lx, 0.225, 0)
            g.add(leg)
          }
          staticRoot.add(g)
          colliders.push({ kind: 'box', cx: bx, cz: bz, y0: S.shelfH, y1: S.shelfH + 0.5, hx: 0.85, hz: 0.3 })
        }
        for (const bx of [197, 202, 207]) {
          mkBench2(bx, 191.8, Math.PI / 2)     // северная линия, лицом к бухте
          mkBench2(bx, 198.2, Math.PI / 2)    // южная линия
        }
        // фонари: по полке + один на верхней площадке у лестницы
        for (const [lx, lz] of [[195, 189.9], [204, 200.1], [210, 189.9], [S.stairX0 - 2, 201.5]] as [number, number][]) {
          addStreetlight(lx, lz, lz < 195 ? Math.PI / 2 : -Math.PI / 2)
        }
        // борт-ограждение полки (низкий, визуал)
        for (const side of [-1, 1]) {
          const curb = new THREE.Mesh(boxGeo, concM)
          curb.scale.set(14, 0.3, 0.24)
          curb.position.set(203, S.shelfH + 0.15, 195 + side * 7.4)
          staticRoot.add(curb)
        }
        lootSpots.push({ x: 199, z: 196.6, y: S.shelfH + 0.25, tier: 'common', inside: false })
        lootSpots.push({ x: 206, z: 193.4, y: S.shelfH + 0.25, tier: 'common', inside: false })
      }

      // ---- 5. БЕСЕДКА на южной лужайке ----
      {
        const gx = S.gazeboX, gz = S.gazeboZ     // 160, 218
        const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.6, 0.3, 6), woodM)
        floor.position.set(gx, gy + 0.15, gz)
        floor.castShadow = hi; floor.receiveShadow = hi
        staticRoot.add(floor)
        colliders.push({ kind: 'cylinder', cx: gx, cz: gz, y0: gy, y1: gy + 0.3, r: 2.5 })
        const postGeo2 = new THREE.CylinderGeometry(0.09, 0.09, 2.7, 8)
        for (let k = 0; k < 6; k++) {
          const a = k / 6 * Math.PI * 2 + Math.PI / 6
          const post = new THREE.Mesh(postGeo2, whiteM)
          post.position.set(gx + Math.cos(a) * 2.3, gy + 1.65, gz + Math.sin(a) * 2.3)
          post.castShadow = hi
          staticRoot.add(post)
          colliders.push({ kind: 'cylinder', cx: gx + Math.cos(a) * 2.3, cz: gz + Math.sin(a) * 2.3, y0: gy + 0.3, y1: gy + 3, r: 0.1 })
          // сегментная лавочка между стойками
          const a2 = a + Math.PI / 6
          const seat = new THREE.Mesh(boxGeo, woodM)
          seat.scale.set(1.9, 0.08, 0.4)
          seat.position.set(gx + Math.cos(a2) * 1.75, gy + 0.75, gz + Math.sin(a2) * 1.75)
          seat.rotation.y = -a2 + Math.PI / 2
          staticRoot.add(seat)
        }
        const groof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 1.5, 6), roofGreen)
        groof.position.set(gx, gy + 3.75, gz)
        groof.castShadow = hi
        staticRoot.add(groof)
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), whiteM)
        finial.position.set(gx, gy + 4.55, gz)
        staticRoot.add(finial)
        lootSpots.push({ x: gx, z: gz, y: gy + 0.55, tier: 'mid', inside: false })
      }

      // ---- 6. ПИРС + ЛОДОЧНЫЙ САРАЙ + ЛОДКА ----
      {
        const PY = S.pierY    // 1.15
        const deckMat = lam(0x8a6a42)
        const pileGeo = new THREE.CylinderGeometry(0.16, 0.16, 1, 8)
        // настил сегментами по 4.2 м
        for (let px = S.pierX + 2.1; px < S.pierX + S.pierLen - 2; px += 4.2) {
          const deck = new THREE.Mesh(boxGeo, deckMat)
          deck.scale.set(4.2, 0.22, 3.6)
          deck.position.set(px, PY - 0.11, S.pierZ)
          deck.castShadow = hi; deck.receiveShadow = hi
          staticRoot.add(deck)
          colliders.push({ kind: 'box', cx: px, cz: S.pierZ, y0: PY - 0.22, y1: PY, hx: 2.1, hz: 1.8 })
          // сваи (до дна)
          for (const side of [-1, 1]) {
            const bed = terrainHeight(px, S.pierZ + side * 1.5)
            const pile = new THREE.Mesh(pileGeo, woodDarkM)
            pile.scale.y = PY - bed + 0.6
            pile.position.set(px, (PY + bed) / 2 - 0.2, S.pierZ + side * 1.5)
            staticRoot.add(pile)
          }
        }
        // Т-образная головка (7 м вдоль Z)
        const headX = S.pierX + S.pierLen - 2
        const head = new THREE.Mesh(boxGeo, deckMat)
        head.scale.set(3.8, 0.22, 7)
        head.position.set(headX, PY - 0.11, S.pierZ)
        head.castShadow = hi; head.receiveShadow = hi
        staticRoot.add(head)
        colliders.push({ kind: 'box', cx: headX, cz: S.pierZ, y0: PY - 0.22, y1: PY, hx: 1.9, hz: 3.5 })
        for (const [dx2, dz2] of [[-1.5, -3], [1.5, -3], [-1.5, 3], [1.5, 3]] as [number, number][]) {
          const bed = terrainHeight(headX + dx2, S.pierZ + dz2)
          const pile = new THREE.Mesh(pileGeo, woodDarkM)
          pile.scale.y = PY - bed + 0.6
          pile.position.set(headX + dx2, (PY + bed) / 2 - 0.2, S.pierZ + dz2)
          staticRoot.add(pile)
        }
        // леерное ограждение (стойки+поручень по бокам)
        for (const side of [-1, 1]) {
          for (let px = S.pierX + 2; px < headX - 1; px += 3.2) {
            const post = new THREE.Mesh(boxGeo, woodDarkM)
            post.scale.set(0.09, 0.95, 0.09)
            post.position.set(px, PY + 0.48, S.pierZ + side * 1.74)
            staticRoot.add(post)
          }
          const rail = new THREE.Mesh(boxGeo, woodDarkM)
          rail.scale.set(headX - S.pierX - 2, 0.07, 0.07)
          rail.position.set((S.pierX + headX) / 2, PY + 0.95, S.pierZ + side * 1.74)
          staticRoot.add(rail)
        }
        lootSpots.push({ x: headX - 0.8, z: S.pierZ + 2, y: PY + 0.25, tier: 'mid', inside: false })
        lootSpots.push({ x: S.pierX + 6, z: S.pierZ - 1, y: PY + 0.25, tier: 'common', inside: false })
        // лодка у головки пирса (носом на юг, в бухту)
        BOAT_SPOTS.push({ x: S.boatX, z: S.boatZ, yaw: 0 })

        // лодочный сарай на пляже (открытый навес: 4 столба + крыша)
        {
          const bx = S.pierX - 4, bz = S.pierZ - 10    // 210, 185
          const floorY = meshHeight(bx, bz)
          const posts: [number, number][] = [[-2.2, -1.8], [2.2, -1.8], [-2.2, 1.8], [2.2, 1.8]]
          for (const [ox2, oz2] of posts) {
            const py = meshHeight(bx + ox2, bz + oz2)
            const post = new THREE.Mesh(boxGeo, woodDarkM)
            post.scale.set(0.22, py - floorY + 2.6, 0.22)
            post.position.set(bx + ox2, floorY + (py - floorY + 2.6) / 2, bz + oz2)
            post.castShadow = hi
            staticRoot.add(post)
            colliders.push({ kind: 'cylinder', cx: bx + ox2, cz: bz + oz2, y0: floorY - 1, y1: floorY + 2.6, r: 0.16 })
          }
          const roofG = new THREE.Group()
          const rsl = new THREE.Mesh(boxGeo, woodM)
          rsl.scale.set(5.6, 0.14, 4.6)
          rsl.position.set(0, 0.35, 0)
          rsl.castShadow = hi
          roofG.add(rsl)
          const ridge2 = new THREE.Mesh(boxGeo, roofGreen)
          ridge2.scale.set(5.8, 0.12, 0.5)
          ridge2.position.set(0, 0.62, 0)
          roofG.add(ridge2)
          roofG.position.set(bx, floorY + 2.6, bz)
          staticRoot.add(roofG)
          // задняя стенка-вешалка (весла/спасжилеты — визуал)
          const backW = new THREE.Mesh(boxGeo, woodM)
          backW.scale.set(4.6, 1.8, 0.14)
          backW.position.set(bx - 0.6, floorY + 1.3, bz - 2.0)
          backW.castShadow = hi
          staticRoot.add(backW)
          colliders.push({ kind: 'box', cx: bx - 0.6, cz: bz - 2.0, y0: floorY, y1: floorY + 2.2, hx: 2.3, hz: 0.07 })
          // слип-рельсы в воду (визуал)
          for (const side of [-1, 1]) {
            const slip = new THREE.Mesh(boxGeo, woodDarkM)
            slip.scale.set(7, 0.12, 0.18)
            slip.position.set(bx + 5.2, 0.55, bz + side * 0.9)
            slip.rotation.z = -0.1
            staticRoot.add(slip)
          }
          lootSpots.push({ x: bx, z: bz + 0.6, y: floorY + 0.25, tier: 'mid', inside: false })
        }
      }
    }
  }

  // ============================================================
  // v28 «ВЫСОТА»: КАНАТНАЯ ДОРОГА «ЗАРЯ» — Санаторий ↔ Обсерватория.
  // Две станции (палуба на сваях + шкив-колесо), 7 решётчатых
  // опор, две петли канатов с провисом. Кабины (динамика) — в
  // cablecar.ts; здесь вся статика, коллайдеры и лут.
  // Станции ОСЕВОЙ ОРИЕНТАЦИИ (трасса всего 18° от оси Z —
  // канаты проходят по диагонали сквозь палубу, зато коллайдеры
  // точные AABB без «жирных» повёрнутых коробок)
  // ============================================================
  {
    const CC = CABLECAR
    const yawRoute = Math.atan2(CABLE_UX, CABLE_UZ)   // курс вдоль трассы A→B
    const steel = lam(0x5a6066)
    const steelDark = lam(0x3b4046)
    const concrete = lam(0x8f8a80)
    const woodM3 = lam(0x7a5c38)
    const redM = lam(0xa83830)

    // ---------- ОПОРЫ: решётчатая мачта + траверса + седла ----------
    for (const t of CABLE_TOWERS) {
      const gy = terrainHeight(t.x, t.z)
      const h = t.topY - gy
      const g = new THREE.Group()
      g.position.set(t.x, gy, t.z)
      g.rotation.y = yawRoute
      // мачта: 4-гранный конус (низ 0.78 → верх 0.4 полуширины)
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.78, h, 4), steel)
      mast.rotation.y = Math.PI / 4
      mast.position.y = h / 2
      mast.castShadow = hi
      g.add(mast)
      // две распорки-«лестницы» (визуал решётки)
      for (const dy of [h * 0.33, h * 0.66]) {
        const tie = new THREE.Mesh(boxGeo, steelDark)
        tie.scale.set(1.5, 0.1, 0.1)
        tie.position.y = dy
        g.add(tie)
      }
      // траверса наверху (поперёк трассы — локальный X группы)
      const arm = new THREE.Mesh(boxGeo, steel)
      arm.scale.set(4.6, 0.22, 0.26)
      arm.position.y = h - 0.35
      arm.castShadow = hi
      g.add(arm)
      // седла под оба каната (±ropeOff)
      for (const s of [-1, 1]) {
        const saddle = new THREE.Mesh(boxGeo, steelDark)
        saddle.scale.set(0.5, 0.34, 0.5)
        saddle.position.set(s * CC.ropeOff, h - 0.12, 0)
        g.add(saddle)
      }
      // оттяжка-подкос к траверсе (визуал)
      for (const s of [-1, 1]) {
        const brace = new THREE.Mesh(boxGeo, steel)
        brace.scale.set(0.1, 1.6, 0.1)
        brace.position.set(s * 1.4, h - 1.15, 0)
        brace.rotation.z = s * 0.5
        g.add(brace)
      }
      staticRoot.add(g)
      colliders.push({ kind: 'cylinder', cx: t.x, cz: t.z, y0: gy - 0.5, y1: t.topY - 0.3, r: 0.85 })
    }

    // ---------- КАНАТЫ: трубки по пролётам с провисом ----------
    // (r 0.13: тоньше не читается с 100+ м — кабины «висели в
    // воздухе» без видимого каната; тянем трубки чуть ЗА станции —
    // до шкивов на d=-1.6 / LEN+1.6)
    {
      const ropeM = lam(0x2e3236)
      const pts: THREE.Vector3[] = []
      const WHEEL_OFF = 1.6
      const sups = [-WHEEL_OFF, 0, ...CABLE_TOWERS.map(t => t.d), CABLE_LEN, CABLE_LEN + WHEEL_OFF]
      for (const side of [-1, 1]) {
        for (let i = 0; i < sups.length - 1; i++) {
          const span = sups[i + 1] - sups[i]
          const NSEG = Math.max(4, Math.round(span / 9))
          pts.length = 0
          for (let k = 0; k <= NSEG; k++) {
            pts.push(cablePoint(sups[i] + span * k / NSEG, side))
          }
          const curve = new THREE.CatmullRomCurve3(pts)
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, NSEG * 2, 0.15, 5), ropeM)
          staticRoot.add(tube)
        }
      }
    }

    // ---------- СТАНЦИИ ----------
    // шкивы ЗА точкой оборота кабин (d=∓1.6): кабины разворачиваются
    // на d=0/LEN и не задевают колесо — раньше колесо стояло прямо
    // на траектории кабин и протыкалось подвесом
    const stations: { x: number; z: number; padH: number; wheelD: number; faceYaw: number; name: string; dest: string }[] = [
      { x: CC.ax + CABLE_UX * 4.5, z: CC.az + CABLE_UZ * 4.5, padH: CC.aPadH, wheelD: -1.6, faceYaw: 0.35, name: 'КАНАТКА «ЗАРЯ»', dest: 'ОБСЕРВАТОРИЯ' },
      { x: CC.bx - CABLE_UX * 4.5, z: CC.bz - CABLE_UZ * 4.5, padH: CC.bPadH, wheelD: CABLE_LEN + 1.6, faceYaw: -2.2, name: 'КАНАТКА «ЗАРЯ»', dest: 'САНАТОРИЙ' },
    ]
    for (const st of stations) {
      const gy = st.padH
      const deckY = gy + CC.deckH
      // палуба: 9 (вдоль Z) × 6.4 (X), поверх — доски
      const deck = new THREE.Mesh(boxGeo, concrete)
      deck.scale.set(6.4, 0.5, 9)
      deck.position.set(st.x, gy + 0.8, st.z)
      deck.castShadow = hi; deck.receiveShadow = hi
      staticRoot.add(deck)
      colliders.push({ kind: 'box', cx: st.x, cz: st.z, y0: gy + 0.55, y1: deckY, hx: 3.2, hz: 4.5 })
      // деревянный настил (визуал, чуть выше бетона)
      const floor = new THREE.Mesh(boxGeo, woodM3)
      floor.scale.set(6.1, 0.06, 8.7)
      floor.position.set(st.x, deckY + 0.03, st.z)
      floor.receiveShadow = hi
      staticRoot.add(floor)
      // сваи-опоры (8 шт: углы, середины бортов и торцов)
      for (const sz of [-3.6, 0, 3.6]) for (const sx of [-3.0, 3.0]) {
        const px = st.x + sx, pz = st.z + sz
        const py = terrainHeight(px, pz)
        const pile = new THREE.Mesh(boxGeo, concrete)
        pile.scale.set(0.34, deckY - py + 0.6, 0.34)
        pile.position.set(px, (py + deckY + 0.6) / 2, pz)
        pile.castShadow = hi
        staticRoot.add(pile)
        colliders.push({ kind: 'cylinder', cx: px, cz: pz, y0: py - 0.5, y1: deckY, r: 0.24 })
      }
      for (const sz of [-4.2, 4.2]) {
        const px = st.x, pz = st.z + sz
        const py = terrainHeight(px, pz)
        const pile = new THREE.Mesh(boxGeo, concrete)
        pile.scale.set(0.34, deckY - py + 0.6, 0.34)
        pile.position.set(px, (py + deckY + 0.6) / 2, pz)
        pile.castShadow = hi
        staticRoot.add(pile)
        colliders.push({ kind: 'cylinder', cx: px, cz: pz, y0: py - 0.5, y1: deckY, r: 0.24 })
      }
      // лестницы с обеих сторон (7 ступеней × 0.15)
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const topY = deckY - 0.15 * i
          const sx = st.x + side * (3.2 + 0.18 + i * 0.34)
          const step = new THREE.Mesh(boxGeo, concrete)
          step.scale.set(0.36, topY - gy + 0.3, 2.6)
          step.position.set(sx, gy + (topY - gy + 0.3) / 2 - 0.15, st.z)
          step.castShadow = hi; step.receiveShadow = hi
          staticRoot.add(step)
          colliders.push({ kind: 'box', cx: sx, cz: st.z, y0: gy - 0.3, y1: topY, hx: 0.19, hz: 1.3 })
        }
        // перила лестницы (визуал)
        for (const rz of [-1.25, 1.25]) {
          const rail = new THREE.Mesh(boxGeo, steelDark)
          rail.scale.set(2.5, 0.07, 0.07)
          rail.position.set(st.x + side * 4.5, deckY + 0.75, st.z + rz)
          rail.rotation.z = side * 0.39
          staticRoot.add(rail)
        }
      }
      // перила палубы (торцы + внешние края, визуал)
      for (const dz of [-4.35, 4.35]) {
        const rail = new THREE.Mesh(boxGeo, steelDark)
        rail.scale.set(6.3, 0.08, 0.08)
        rail.position.set(st.x, deckY + 0.85, st.z + dz)
        staticRoot.add(rail)
      }
      // столбики перил
      for (const dz of [-4.3, -2.2, 0, 2.2, 4.3]) for (const dx of [-3.05, 3.05]) {
        const post = new THREE.Mesh(boxGeo, steelDark)
        post.scale.set(0.08, 0.9, 0.08)
        post.position.set(st.x + dx, deckY + 0.45, st.z + dz)
        staticRoot.add(post)
      }
      // скамья на палубе (визуал + лут-точка рядом)
      const bench = new THREE.Mesh(boxGeo, woodM3)
      bench.scale.set(1.8, 0.1, 0.5)
      bench.position.set(st.x - 2.2, deckY + 0.45, st.z + 2.8)
      bench.castShadow = hi
      staticRoot.add(bench)
      for (const dx of [-0.7, 0.7]) {
        const leg = new THREE.Mesh(boxGeo, steelDark)
        leg.scale.set(0.1, 0.42, 0.42)
        leg.position.set(st.x - 2.2 + dx, deckY + 0.21, st.z + 2.8)
        staticRoot.add(leg)
      }
      // ШКИВ-колесо на раме (за точкой оборота кабин): диск + вал +
      // 2 стойки до земли; центр ниже каната на радиус — обод
      // «держит» канат.
      // v39: R 1.05 → 1.35 — канаты сходятся к шкиву на ±1.05 м,
      // раньше садились на самый край обода
      {
        const wp = cablePoint(st.wheelD, 0)
        const R = 1.35
        const frame = new THREE.Group()
        frame.position.set(wp.x, wp.y - R, wp.z)
        frame.rotation.y = yawRoute
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.22, 18), redM)
        wheel.rotation.z = Math.PI / 2
        wheel.position.y = 0
        wheel.castShadow = hi
        frame.add(wheel)
        // спицы-кресты (визуал вращения колеса)
        for (const ra of [0, Math.PI / 4]) {
          const spoke = new THREE.Mesh(boxGeo, steelDark)
          spoke.scale.set(0.1, 2.6, 0.12)
          spoke.rotation.x = ra
          spoke.position.y = 0
          frame.add(spoke)
        }
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.4, 8), steel)
        axle.rotation.z = Math.PI / 2
        frame.add(axle)
        // стойки — от колеса до площадки
        const legLen = wp.y - R - gy + 0.5
        for (const s of [-1, 1]) {
          const leg2 = new THREE.Mesh(boxGeo, steel)
          leg2.scale.set(0.18, legLen, 0.18)
          leg2.position.set(0, -legLen / 2 + 0.2, s * 1.4)
          leg2.castShadow = hi
          frame.add(leg2)
        }
        staticRoot.add(frame)
      }
      // щит станции: 2 столба + табличка (атлас знаков)
      {
        const sx = st.x + 4.9, sz = st.z - 3.4
        const sy = terrainHeight(sx, sz)
        const g = new THREE.Group()
        g.position.set(sx, sy + 0.1, sz)
        g.rotation.y = st.faceYaw
        for (const px of [-1.15, 1.15]) {
          const pole = new THREE.Mesh(signPoleGeo, signPoleMat)
          pole.position.set(px, 1.3, 0)
          pole.castShadow = hi
          g.add(pole)
        }
        const panel = textPanel(2.9, 1.5, (gc, w, h) => {
          gc.fillStyle = '#15508a'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#ffe066'
          gc.lineWidth = 6
          gc.strokeRect(8, 8, w - 16, h - 16)
          gc.fillStyle = '#ffffff'
          gc.font = 'bold 22px Arial'
          gc.textAlign = 'center'
          gc.fillText(st.name, w / 2, 34)
          gc.font = 'bold 19px Arial'
          gc.fillStyle = '#ffe066'
          gc.fillText('↑ ' + st.dest, w / 2, 66)
          gc.fillStyle = '#dfe8df'
          gc.font = 'bold 17px Arial'
          gc.fillText('664 м · 6 кабин', w / 2, 92)
          gc.font = '13px Arial'
          gc.fillText('ПОСАДКА — [F] У ПЛАТФОРМЫ', w / 2, h - 22)
        })
        panel.position.set(0, 2.1, 0.05)
        g.add(panel)
        staticRoot.add(g)
        colliders.push({ kind: 'cylinder', cx: sx, cz: sz, y0: sy, y1: sy + 2.7, r: 0.13 })
      }
      // лут: на палубе (у скамьи и у шкива) + у лестницы
      lootSpots.push({ x: st.x - 2.2, z: st.z + 2.0, y: deckY + 0.28, tier: 'mid', inside: false })
      lootSpots.push({ x: st.x + 1.6, z: st.z - 1.8, y: deckY + 0.28, tier: 'mid', inside: false })
      lootSpots.push({ x: st.x + 4.4, z: st.z + 2.9, y: gy + 0.25, tier: 'common', inside: false })
    }
  }

  // ---------- Ферма: забор, поле, стога ----------
  const fieldMat = lam(0xc2a44e)
  const farm = towns[5]
  if (farm && farm.kind === 'farm') {
    // v40 «ЗАБОР»: деревянный забор «по земле» — жерди-столбы на
    // каждом узле + две прожилины, наклонённые по склону (было:
    // тонкие рейки БЕЗ столбов по высоте центра — висели в воздухе,
    // ступени до 5.38 м на восточной стороне; и полотно ПОПЕРЁК
    // Р-18 и трассы на Центральный)
    addTerrainFence(farm.x, farm.z, 52, 'wood', [
      { side: 2, at: farm.x, w: 4 },                                  // юг, калитка
      ...roadGates(farm.x, farm.z, 52, 10),                           // Р-18 с востока (z≈179) + на Центральный (север, x≈28.4)
    ])
    // пшеничное поле
    addField(farm.x + 30, farm.z + 46, 34, 26)
    addField(farm.x - 34, farm.z + 20, 24, 18)
    // стога сена
    const hayMat = lam(0xc2a44e)
    const hayGeo = new THREE.CylinderGeometry(1.25, 1.35, 1.7, 10)
    for (const [hx, hz] of [[farm.x + 18, farm.z + 38], [farm.x + 42, farm.z + 55], [farm.x - 25, farm.z + 35]] as [number, number][]) {
      const hy = terrainHeight(hx, hz)
      const hay = new THREE.Mesh(hayGeo, hayMat)
      hay.position.set(hx, hy + 0.85, hz)
      hay.castShadow = hi
      staticRoot.add(hay)
      colliders.push({ kind: 'cylinder', cx: hx, cz: hz, y0: hy, y1: hy + 1.7, r: 1.35 })
    }
  }

  // ---------- Пилорама: брёвна и штабеля досок ----------
  const saw = towns[8]
  if (saw && saw.kind === 'sawmill') {
    const logMat = lam(0x6b4a2f)
    const logGeo = new THREE.CylinderGeometry(0.33, 0.33, 6, 8)
    const rand = mulberry32(313)
    for (let pile = 0; pile < 3; pile++) {
      // v42 «ПЕРЕСМОТР»: штабель брёвен не на полотне Р-12 — раньше
      // «счастливый» бросок ставил штабель ПРЯМО на асфальт
      // (живой аудит: (−377.9, 115.9), зазор −2.9 м; VLM: «штабель
      // брёвен лежит прямо на асфальтированной площадке»).
      // До 12 попыток — у Пилорамы достаточно чистых карманов
      let px = 0, pz = 0, ok = false
      for (let tries = 0; tries < 12 && !ok; tries++) {
        px = saw.x + (rand() - 0.5) * 70
        pz = saw.z + (rand() - 0.5) * 70
        ok = !onAnyRoad(px, pz, 6.0)
      }
      if (!ok) continue
      const py = terrainHeight(px, pz)
      // брёвна: 3+2+1
      const layers: [number, number][] = [[0, 3], [1, 2], [2, 1]]
      for (const [layer, count] of layers) {
        for (let i = 0; i < count; i++) {
          const log = new THREE.Mesh(logGeo, logMat)
          log.rotation.z = Math.PI / 2
          log.position.set(px, py + 0.35 + layer * 0.62, pz - 0.75 + i * 0.75 + (layer % 2) * 0.37)
          log.castShadow = hi
          staticRoot.add(log)
        }
      }
      colliders.push({ kind: 'box', cx: px, cz: pz, y0: py, y1: py + 2, hx: 3.1, hz: 1.5 })
      lootSpots.push({ x: px + 3.8, z: pz, y: py + 0.25, tier: 'mid', inside: false })
    }
    // штабель досок
    const plankMat = lam(0xa88a5c)
    for (let i = 0; i < 2; i++) {
      // v42: доски — та же проверка полотна (стопка 3×1.6 м)
      let px = 0, pz = 0, ok = false
      for (let tries = 0; tries < 12 && !ok; tries++) {
        px = saw.x + (rand() - 0.5) * 60
        pz = saw.z + (rand() - 0.5) * 60
        ok = !onAnyRoad(px, pz, 5.0)
      }
      if (!ok) continue
      const py = terrainHeight(px, pz)
      const planks = new THREE.Mesh(boxGeo, plankMat)
      planks.scale.set(3, 1.3, 1.6)
      planks.position.set(px, py + 0.65, pz)
      planks.rotation.y = rand() * Math.PI
      planks.castShadow = hi
      staticRoot.add(planks)
      colliders.push({ kind: 'box', cx: px, cz: pz, y0: py, y1: py + 1.3, hx: 1.6, hz: 0.9 })
    }
  }

  // поле (участок пшеницы — цветной лоскут по рельефу)
  function addField(cx: number, cz: number, w: number, d: number) {
    const fg = new THREE.PlaneGeometry(w, d, 8, 6)
    fg.rotateX(-Math.PI / 2)
    const fp = fg.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < fp.count; i++) {
      fp.setY(i, terrainHeight(fp.getX(i) + cx, fp.getZ(i) + cz) + 0.07)
    }
    fg.computeVertexNormals()
    const field = new THREE.Mesh(fg, fieldMat)
    field.position.set(cx, 0, cz)
    staticRoot.add(field)
  }
  // поле у Лугового
  addField(-210, -120, 28, 20)

  // ---------- ЛЭП вдоль дорог (провода — один LineSegments) ----------
  const powerPoleMat = lam(0x5a544a)
  const powerWireMat = new THREE.LineBasicMaterial({ color: 0x222222 })
  const powerPoleGeo = new THREE.CylinderGeometry(0.18, 0.24, 9, 6)
  // v42 «ПЕРЕСМОТР»: провода не сквозь ДОМА — клиренс-цикл ниже
  // проверял только рельеф: на городе провода на 8.4 м резали
  // крыши (VLM Приморск: «провод проходит сквозь модель дома»).
  // Будки городов + дворы хуторов (примерно 5.5 м)
  const wireObstacles: { cx: number; cz: number; hw: number; hd: number; top: number }[] = []
  for (const t of towns) {
    for (const b of t.buildings) {
      wireObstacles.push({ cx: b.cx, cz: b.cz, hw: b.w / 2, hd: b.d / 2, top: terrainHeight(b.cx, b.cz) + b.h + 0.7 })
    }
  }
  for (const p of HAMLET_PADS) {
    wireObstacles.push({ cx: p.x, cz: p.z, hw: p.hw, hd: p.hd, top: p.h + 5.5 })
  }
  function powerLineAlong(ai: number, bi: number) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const count = Math.floor(len / 46)
    // v21 БАГФИКС «столб посреди дороги»: столбы стояли РОВНО на оси
    // трассы (x/z интерполировали центры городов без бокового выноса)
    // — на Р-2 и Р-4 каждые 46 м посреди асфальта торчала опора ЛЭП с
    // коллайдером: машины врезались на полном ходу. Выносим линию на
    // 8.5 м вправо от оси (обочина за кюветом, как в жизни)
    const perpX = -(b.z - a.z) / len, perpZ = (b.x - a.x) / len
    const off = 8.5
    const poles: { x: number; z: number; y: number; top: number }[] = []
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const x = a.x + (b.x - a.x) * t + perpX * off
      const z = a.z + (b.z - a.z) * t + perpZ * off
      const y = terrainHeight(x, z)
      if (y < 2) continue
      // v42 «ПЕРЕСМОТР»: опора не встаёт на ЧУЖОЕ полотно. Вынос 8.5 м
      // спасал только от СВОЕЙ трассы — на перекрёстках у центров
      // городов опора попадала на ДРУГУЮ дорогу (живой аудит: 5 опор —
      // Луговое (−184.8,−152), Центральный (−5.6,6.4) и (6.3,−5.8),
      // Железногорск (356.3,374.2), Обсерватория (−154.9,−426.9);
      // VLM: «бетонный столб посреди перекрёстка»). Пропущенная опора
      // удлиняет пролёт — клиренс-цикл ниже поднимает провода
      if (onAnyRoad(x, z, 4.8)) continue
      poles.push({ x, z, y, top: y + 8.4 })
    }
    // v41 «УЛИЦЫ» БАГФИКС «провода сквозь холм»: провода шли
    // ПРЯМЫМИ отрезками между верхушками — на спуске Р-4 у (122,119)
    // провод нырял в рельеф на 3.84 м (репорт игрока: «не знаю, что
    // там за текстуры»; VLM-дефектовка: «провода проходят сквозь
    // холм»). Теперь: (1) провод — цепочка с провисом 1.6% пролёта
    // (≤2.2 м), (2) клиренс ≥1.3 м над рельефом — пролёты
    // сэмплируются, при нехватке верхушки ОБОИХ столбов пролёта
    // поднимаются (низкий провод приподнимается вместе с опорой)
    const wireSag = (span: number) => Math.min(2.2, span * 0.016)
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < poles.length - 1; i++) {
        const A = poles[i], B = poles[i + 1]
        const sag = wireSag(Math.hypot(B.x - A.x, B.z - A.z))
        let need = 0
        for (let s = 1; s < 16; s++) {
          const t = s / 16
          const wx = A.x + (B.x - A.x) * t, wz = A.z + (B.z - A.z) * t
          const wy = A.top + (B.top - A.top) * t - sag * 4 * t * (1 - t)
          need = Math.max(need, terrainHeight(wx, wz) + 1.3 - wy)
          // v42: + крыши/дворы — провод не режет здания
          for (const ob of wireObstacles) {
            if (Math.abs(wx - ob.cx) < ob.hw && Math.abs(wz - ob.cz) < ob.hd) {
              need = Math.max(need, ob.top + 0.8 - wy)
            }
          }
        }
        if (need > 0) { A.top += need + 0.1; B.top += need + 0.1 }
      }
    }
    for (const p of poles) {
      const poleH = p.top - p.y + 0.55   // 0.55 м столба «в земле»
      const pole = new THREE.Mesh(powerPoleGeo, powerPoleMat)
      pole.scale.y = poleH / 9
      pole.position.set(p.x, p.y + poleH / 2 - 0.55, p.z)
      pole.castShadow = hi
      staticRoot.add(pole)
      colliders.push({ kind: 'cylinder', cx: p.x, cz: p.z, y0: p.y, y1: p.top, r: 0.28 })
      const cross = new THREE.Mesh(boxGeo, powerPoleMat)
      cross.scale.set(2.6, 0.18, 0.18)
      cross.position.set(p.x, p.top, p.z)
      staticRoot.add(cross)
    }
    // провода: 2 линии с провисом, 8 сегментов на пролёт
    // (единым LineSegments — 1 draw call на всю линию)
    const wirePts: number[] = []
    for (let i = 0; i < poles.length - 1; i++) {
      const A = poles[i], B = poles[i + 1]
      const sag = wireSag(Math.hypot(B.x - A.x, B.z - A.z))
      for (const wo of [-1.1, 1.1]) {
        for (let s = 0; s < 12; s++) {
          const t0 = s / 12, t1 = (s + 1) / 12
          const x0 = A.x + (B.x - A.x) * t0, z0 = A.z + (B.z - A.z) * t0
          const x1 = A.x + (B.x - A.x) * t1, z1 = A.z + (B.z - A.z) * t1
          const y0 = A.top + (B.top - A.top) * t0 - sag * 4 * t0 * (1 - t0)
          const y1 = A.top + (B.top - A.top) * t1 - sag * 4 * t1 * (1 - t1)
          wirePts.push(x0 + wo, y0, z0, x1 + wo, y1, z1)
        }
      }
    }
    if (wirePts.length) {
      const geo2 = new THREE.BufferGeometry()
      geo2.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3))
      scene.add(new THREE.LineSegments(geo2, powerWireMat))
    }
  }
  // ============================================================
  // v30 «ВЕТЕР»: ВЕТРОПАРК «СЕВЕРНЫЙ» — 5 турбин вдоль гребня
  // северного полуострова. Флагманская Т3 — винтовая лестница
  // (1.5 оборота) на сервисную площадку 26.4 м — высшая точка
  // обзора на острове. Мастерская с роль-воротами (фирменный
  // САЙГА-12К «ВИХРЬ» на верстаке), подстанция с забором и
  // знаком «НЕ ВЛЕЗАЙ — УБЬЁТ». ЛЭП уходит к обсерватории.
  // ============================================================
  const turbines: THREE.Group[] = []
  // v32 «БЛАГОВЕСТ»: колокол церкви (пивот качается) + сумеречные
  // прожекторы тюремных вышек — заполняются блоками ниже
  const searchlights: SearchLight[] = []
  {
    const wf = towns.find(t => t.kind === 'windfarm')
    if (wf) {
      const gy = WINDFARM.baseH
      const whiteMat = lam(0xd9dcde)
      const whiteMat2 = lam(0xc4c8cc)
      const concreteMat = lam(0x8f8b82)
      const darkMat = lam(0x2e3134)
      const steelGreen = lam(0x3f4f42)
      const rustMat2 = lam(0x7a5340)

      // ---- геометрия лопасти: конусная (пиццерия лопасть ВЭУ) ----
      // коробка с сужением к комлю→концу: вершины X умножаются
      // на фактор (wRoot→wTip) вдоль длины
      function taperedBladeGeo(len: number, wRoot: number, wTip: number, thick: number): THREE.BufferGeometry {
        const geo = new THREE.BoxGeometry(wRoot, len, thick, 1, 10, 1)
        const pos = geo.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < pos.count; i++) {
          const t = (pos.getY(i) + len / 2) / len
          pos.setX(i, pos.getX(i) * (wRoot + (wTip - wRoot) * t) / wRoot)
        }
        geo.computeVertexNormals()
        return geo
      }
      // ротор = ступица-конус + 3 лопасти, слитые в ОДИН меш
      // (1 draw call на турбину; вращение — rotation.z)
      const rotorGeoParts: THREE.BufferGeometry[] = []
      {
        const hub = new THREE.CylinderGeometry(0.3, 0.72, 1.35, 10)
        hub.rotateX(Math.PI / 2)   // ось вдоль Z (на север)
        hub.translate(0, 0, -0.55)
        rotorGeoParts.push(hub)
        for (let b = 0; b < 3; b++) {
          const bg = taperedBladeGeo(WINDFARM.bladeLen, 0.62, 0.14, 0.15)
          bg.translate(0, 1.15 + WINDFARM.bladeLen / 2, 0)
          bg.rotateY(0.16)         // угол установки (шум ветра «вжух»)
          bg.rotateZ(b * Math.PI * 2 / 3)
          rotorGeoParts.push(bg)
        }
      }
      const rotorGeo = mergeGeometries(rotorGeoParts, false)!
      const rotorMat = whiteMat2

      // ---- 5 турбин ----
      for (const tw of WINDFARM.turbines) {
        const tx = tw.x, tz = tw.z
        // фундамент-диск (проходимый, 0.35) + цоколь
        const found = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.35, 14), concreteMat)
        found.position.set(tx, gy + 0.17, tz)
        found.castShadow = hi; found.receiveShadow = hi
        staticRoot.add(found)
        colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: gy, y1: gy + 0.35, r: 2.3 })
        // башня: конус 30 м, белая, пояса-фланцы
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(WINDFARM.towerR1, WINDFARM.towerR0, WINDFARM.towerH, 14), whiteMat)
        tower.position.set(tx, gy + WINDFARM.towerH / 2, tz)
        tower.castShadow = hi; tower.receiveShadow = hi
        staticRoot.add(tower)
        colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: gy, y1: gy + WINDFARM.towerH + 2.2, r: 1.5 })
        for (const fy of [10, 20]) {
          const flange = new THREE.Mesh(new THREE.CylinderGeometry(1.08 - fy * 0.012, 1.08 - fy * 0.012, 0.28, 12), whiteMat2)
          flange.position.set(tx, gy + fy, tz)
          staticRoot.add(flange)
        }
        // лаз-дверца (юг, визуал)
        const hatch = new THREE.Mesh(boxGeo, darkMat)
        hatch.scale.set(0.9, 1.5, 0.1)
        hatch.position.set(tx, gy + 0.9, tz + 1.38)
        staticRoot.add(hatch)
        // гондола (нос на север, к морю). v30 БАГФИКС: плоскость
        // ротора (z=tz−4.9) вынесена ЗА внешний край сервисной
        // площадки флагмана (r=4.0) — иначе лопасть на высоте
        // 39..41 м проходила СКВОЗЬ северный сегмент кольца.
        // Удлинённая гондола + вал-удлинитель — читается как
        // «сервисная» компоновка ВЭУ
        const nacY = gy + WINDFARM.towerH + 0.95
        const nac = new THREE.Mesh(boxGeo, whiteMat2)
        nac.scale.set(1.9, 1.9, 4.2)
        nac.position.set(tx, nacY, tz - 0.9)
        nac.castShadow = hi
        staticRoot.add(nac)
        // вал-удлинитель к ротору (от носа гондолы до ступицы)
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 2.0, 10), whiteMat2)
        shaft.rotation.x = Math.PI / 2
        shaft.position.set(tx, nacY, tz - 3.95)
        staticRoot.add(shaft)
        // хвост-холодильник + вентиляция сверху
        const tail = new THREE.Mesh(boxGeo, steelGreen)
        tail.scale.set(1.6, 1.4, 0.5)
        tail.position.set(tx, nacY, tz + 1.35)
        staticRoot.add(tail)
        // авиационный огонь (красный, светится всегда — заметен
        // на закате v29)
        const avi = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a1a }))
        avi.position.set(tx, nacY + 1.05, tz - 0.9)
        staticRoot.add(avi)

        // РОТОР: отдельная группа прямо в scene (не склеивается
        // со статикой — крутится). userData.spin — рад/с.
        // z = tz−4.9: за краем площадки (4.0) и лестницы (2.9)
        const rotor = new THREE.Group()
        rotor.position.set(tx, nacY, tz - 4.9)
        const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat)
        rotorMesh.castShadow = hi
        rotor.add(rotorMesh)
        rotor.rotation.z = (tx * 0.37 + tz * 0.11) % (Math.PI * 2) // разные фазы
        ;(rotor.userData as { spin: number }).spin = tw.spin
        scene.add(rotor)
        turbines.push(rotor)
      }

      // ---- ФЛАГМАН Т3: винтовая лестница + сервисная площадка ----
      // v30 дефектовка VLM: ступени КОНСОЛЬНЫЕ (шириной 2.4 — от
      // ствола наружу), кольцо площадки примыкает к башне; внизу —
      // посадочная площадка-диск. Ничего не «висит в воздухе»
      {
        const ft = WINDFARM.turbines[2]
        const cx = ft.x, cz = ft.z
        const stairMat = concreteMat
        const N = WINDFARM.stairSteps, rise = WINDFARM.stairRise
        const R = WINDFARM.stairR
        // посадочный диск у старта (подход от мастерской)
        {
          const lx = cx + Math.cos(WINDFARM.stairA0) * (R + 1.2)
          const lz = cz + Math.sin(WINDFARM.stairA0) * (R + 1.2)
          const land = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.85, 0.16, 12), stairMat)
          land.position.set(lx, gy + 0.08, lz)
          land.castShadow = hi; land.receiveShadow = hi
          staticRoot.add(land)
          colliders.push({ kind: 'cylinder', cx: lx, cz: lz, y0: gy, y1: gy + 0.16, r: 1.7 })
        }
        for (let i = 0; i < N; i++) {
          const a = WINDFARM.stairA0 + i * WINDFARM.stairDA
          const sx = cx + Math.cos(a) * R
          const sz = cz + Math.sin(a) * R
          const y1 = gy + rise * (i + 1)
          const step = new THREE.Mesh(boxGeo, stairMat)
          // длина — по касательной (Z локально), поворот -a (как
          // сегменты галереи обсерватории v25); ШИРИНА 2.7 — от
          // ствола (r≈1.05..1.35) до r=4.0: консольная ступень
          step.scale.set(2.7, rise, 1.5)
          step.position.set(sx, y1 - rise / 2, sz)
          step.rotation.y = -a
          step.castShadow = hi; step.receiveShadow = hi
          staticRoot.add(step)
          const hx = Math.abs(Math.sin(a)) * 0.75 + Math.abs(Math.cos(a)) * 1.35
          const hz = Math.abs(Math.cos(a)) * 0.75 + Math.abs(Math.sin(a)) * 1.35
          colliders.push({ kind: 'box', cx: sx, cz: sz, y0: y1 - rise, y1, hx, hz })
          // кронштейн-ребро каждые 7 ступеней: ствол↔ступень
          // (закрывает зазор конуса башни — «привязывает» винт)
          if (i % 7 === 0) {
            const bx = cx + Math.cos(a) * 1.75
            const bz = cz + Math.sin(a) * 1.75
            const br = new THREE.Mesh(boxGeo, darkMat)
            br.scale.set(1.3, 0.55, 0.14)
            br.position.set(bx, y1 - rise - 0.27, bz)
            br.rotation.y = -a
            staticRoot.add(br)
          }
        }
        // сервисная площадка-кольцо на 26.4 м (12 сегментов,
        // перила с ПРОЁМОМ в секторе прихода лестницы);
        // ширина 2.7 — примыкает к стволу, как и ступени
        const platY = gy + rise * N
        const arrival = WINDFARM.stairA0 + (N - 1) * WINDFARM.stairDA
        const SEGN = 12
        for (let i = 0; i < SEGN; i++) {
          const a = (i + 0.5) / SEGN * Math.PI * 2
          // пропуск перил у прихода лестницы (±26°)
          let da = Math.abs(a - (arrival % (Math.PI * 2)))
          if (da > Math.PI) da = Math.PI * 2 - da
          const railHere = da > 0.45
          const cxp = cx + Math.cos(a) * WINDFARM.platR
          const czp = cz + Math.sin(a) * WINDFARM.platR
          const segLen = 2 * Math.PI * WINDFARM.platR / SEGN - 0.15
          const seg = new THREE.Mesh(boxGeo, stairMat)
          seg.scale.set(2.7, 0.2, segLen)
          seg.position.set(cxp, platY - 0.1, czp)
          seg.rotation.y = -a
          seg.castShadow = hi; seg.receiveShadow = hi
          staticRoot.add(seg)
          const hx = Math.abs(Math.sin(a)) * (segLen / 2) + Math.abs(Math.cos(a)) * 1.35
          const hz = Math.abs(Math.cos(a)) * (segLen / 2) + Math.abs(Math.sin(a)) * 1.35
          colliders.push({ kind: 'box', cx: cxp, cz: czp, y0: platY - 0.2, y1: platY, hx, hz })
          if (railHere) {
            const post = new THREE.Mesh(boxGeo, darkMat)
            post.scale.set(0.08, 1.05, 0.08)
            post.position.set(cx + Math.cos(a) * (WINDFARM.platR + 1.0), platY + 0.52, cz + Math.sin(a) * (WINDFARM.platR + 1.0))
            staticRoot.add(post)
            const rail = new THREE.Mesh(boxGeo, darkMat)
            rail.scale.set(0.07, 0.07, segLen)
            rail.position.set(cx + Math.cos(a) * (WINDFARM.platR + 1.0), platY + 1.0, cz + Math.sin(a) * (WINDFARM.platR + 1.0))
            rail.rotation.y = -a
            staticRoot.add(rail)
          }
        }
        // лут наверху (военный тир — высшая точка острова)
        lootSpots.push({ x: cx + 2.2, z: cz - 1.6, y: platY + 0.25, tier: 'military', inside: false })
        lootSpots.push({ x: cx - 2.3, z: cz + 1.8, y: platY + 0.25, tier: 'mid', inside: false })
      }

      // ---- МАСТЕРСКАЯ (роль-ворота на север, к турбинам) ----
      {
        const sx = WINDFARM.shedX, sz = WINDFARM.shedZ
        const W = WINDFARM.shedW, D = WINDFARM.shedD, H = WINDFARM.shedH
        const wallMat = lam(0xb9b4a8)
        const roofMat2 = lam(0x6a6e72)
        // плита
        const slab = new THREE.Mesh(boxGeo, concreteMat)
        slab.scale.set(W + 0.6, 0.14, D + 0.6)
        slab.position.set(sx, gy + 0.07, sz)
        slab.receiveShadow = hi
        staticRoot.add(slab)
        colliders.push({ kind: 'box', cx: sx, cz: sz, y0: gy, y1: gy + 0.14, hx: (W + 0.6) / 2, hz: (D + 0.6) / 2 })
        // северная стена: 2 сегмента + перемычка (ворота 4.4×2.6)
        const T = 0.3
        const nz = sz - D / 2
        for (const [cxw, wSeg] of [[sx - W / 2 + 1.55, 3.1], [sx + W / 2 - 1.55, 3.1]] as [number, number][]) {
          const seg = new THREE.Mesh(boxGeo, wallMat)
          seg.scale.set(wSeg, H, T)
          seg.position.set(cxw, gy + H / 2, nz)
          seg.castShadow = hi; seg.receiveShadow = hi
          staticRoot.add(seg)
          colliders.push({ kind: 'box', cx: cxw, cz: nz, y0: gy, y1: gy + H, hx: wSeg / 2, hz: T / 2 })
        }
        const header = new THREE.Mesh(boxGeo, wallMat)
        header.scale.set(4.4, H - 2.6, T)
        header.position.set(sx, gy + 2.6 + (H - 2.6) / 2, nz)
        header.castShadow = hi
        staticRoot.add(header)
        colliders.push({ kind: 'box', cx: sx, cz: nz, y0: gy + 2.6, y1: gy + H, hx: 2.2, hz: T / 2 })
        // свёрнутые роль-ворота (цилиндр над проёмом)
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 4.5, 10), lam(0x8a9096))
        roll.rotation.z = Math.PI / 2
        roll.position.set(sx, gy + 2.75, nz)
        staticRoot.add(roll)
        // южная стена + 2 окна (визуал)
        const south = new THREE.Mesh(boxGeo, wallMat)
        south.scale.set(W, H, T)
        south.position.set(sx, gy + H / 2, sz + D / 2)
        south.castShadow = hi; south.receiveShadow = hi
        staticRoot.add(south)
        colliders.push({ kind: 'box', cx: sx, cz: sz + D / 2, y0: gy, y1: gy + H, hx: W / 2, hz: T / 2 })
        for (const wx of [sx - 2.4, sx + 2.4]) {
          const win = new THREE.Mesh(boxGeo, lam(0x1e2a32, { basic: false }))
          win.scale.set(1.5, 1.0, 0.08)
          win.position.set(wx, gy + 1.9, sz + D / 2 - 0.18)
          staticRoot.add(win)
        }
        // боковые стены (восток — с дверью-визуалом)
        for (const [side, dz] of [[0, -1], [1, 1]] as [number, number][]) {
          void side
          const ex = side === 0 ? sx - W / 2 : sx + W / 2
          const seg = new THREE.Mesh(boxGeo, wallMat)
          seg.scale.set(T, H, D)
          seg.position.set(ex, gy + H / 2, sz)
          seg.castShadow = hi; seg.receiveShadow = hi
          staticRoot.add(seg)
          colliders.push({ kind: 'box', cx: ex, cz: sz, y0: gy, y1: gy + H, hx: T / 2, hz: D / 2 })
        }
        const doorV = new THREE.Mesh(boxGeo, darkMat)
        doorV.scale.set(0.1, 1.9, 1.0)
        doorV.position.set(sx + W / 2 - 0.18, gy + 0.95, sz - 1.5)
        staticRoot.add(doorV)
        // крыша-плита с парапетом
        const roof = new THREE.Mesh(boxGeo, roofMat2)
        roof.scale.set(W + 0.7, 0.26, D + 0.7)
        roof.position.set(sx, gy + H + 0.13, sz)
        roof.castShadow = hi; roof.receiveShadow = hi
        staticRoot.add(roof)
        colliders.push({ kind: 'box', cx: sx, cz: sz, y0: gy + H, y1: gy + H + 0.26, hx: (W + 0.7) / 2, hz: (D + 0.7) / 2 })
        // верстак вдоль южной стены + тиски + стеллаж
        const benchMat = lam(0x7a5c38)
        const bench = new THREE.Mesh(boxGeo, benchMat)
        bench.scale.set(3.4, 0.9, 1.0)
        bench.position.set(sx - 2.2, gy + 0.14 + 0.45, sz + 2.2)
        bench.castShadow = hi
        staticRoot.add(bench)
        colliders.push({ kind: 'box', cx: sx - 2.2, cz: sz + 2.2, y0: gy + 0.14, y1: gy + 1.04, hx: 1.7, hz: 0.5 })
        const vice = new THREE.Mesh(boxGeo, darkMat)
        vice.scale.set(0.34, 0.26, 0.3)
        vice.position.set(sx - 3.3, gy + 1.2, sz + 2.2)
        staticRoot.add(vice)
        const shelf = new THREE.Mesh(boxGeo, benchMat)
        shelf.scale.set(2.6, 0.08, 0.55)
        shelf.position.set(sx + 3.2, gy + 2.1, sz + 3.1)
        staticRoot.add(shelf)
        for (const px of [sx + 2.2, sx + 3.2, sx + 4.2]) {
          const leg = new THREE.Mesh(boxGeo, darkMat)
          leg.scale.set(0.07, 2.0, 0.07)
          leg.position.set(px, gy + 1.14, sz + 3.3)
          staticRoot.add(leg)
        }
        // барабан с кабелем у ворот (визуал)
        const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 10), rustMat2)
        spool.rotation.z = Math.PI / 2
        spool.position.set(sx + 3.6, gy + 0.55, sz - 2.2)
        spool.castShadow = hi
        staticRoot.add(spool)
        colliders.push({ kind: 'box', cx: sx + 3.6, cz: sz - 2.2, y0: gy, y1: gy + 1.1, hx: 0.3, hz: 0.55 })
        // лут: фирменная САЙГА-12К «ВИХРЬ» на верстаке (v30) +
        // 2 точки внутри + 1 снаружи у барабана
        lootSpots.push({ x: sx - 2.0, z: sz + 2.2, y: gy + 1.24, tier: 'mid', inside: true, guaranteed: true, forceId: 'saiga12' })
        lootSpots.push({ x: sx + 1.2, z: sz - 1.6, y: gy + 0.4, tier: 'mid', inside: true })
        lootSpots.push({ x: sx - 3.4, z: sz - 1.8, y: gy + 0.4, tier: 'common', inside: true })
        lootSpots.push({ x: sx + 3.4, z: sz - 3.6, y: gy + 0.3, tier: 'mid', inside: false })
        // бочки у западной стены (цепная детонация — укрытие-ловушка)
        barrelSpots.push({ x: sx - 6.2, z: sz - 2.0 })
        barrelSpots.push({ x: sx - 6.2, z: sz + 0.6 })
        barrelSpots.push({ x: sx - 6.6, z: sz + 3.0 })
      }

      // ---- ПОВЫШАЮЩАЯ ПОДСТАНЦИЯ (забор + знак «НЕ ВЛЕЗАЙ») ----
      {
        const px = WINDFARM.subX, pz = WINDFARM.subZ
        const pad = new THREE.Mesh(boxGeo, concreteMat)
        pad.scale.set(9.5, 0.3, 7.5)
        pad.position.set(px, gy + 0.15, pz)
        pad.receiveShadow = hi
        staticRoot.add(pad)
        colliders.push({ kind: 'box', cx: px, cz: pz, y0: gy, y1: gy + 0.3, hx: 4.75, hz: 3.75 })
        // 2 трансформатора с радиаторами
        for (const [ox, oz] of [[-1.9, -1.2], [1.9, 1.2]] as [number, number][]) {
          const body = new THREE.Mesh(boxGeo, steelGreen)
          body.scale.set(2.0, 2.2, 1.6)
          body.position.set(px + ox, gy + 1.4, pz + oz)
          body.castShadow = hi; body.receiveShadow = hi
          staticRoot.add(body)
          colliders.push({ kind: 'box', cx: px + ox, cz: pz + oz, y0: gy, y1: gy + 2.6, hx: 1.0, hz: 0.8 })
          // радиаторные рёбра (запад/восток)
          for (const fx of [-1.06, 1.06]) {
            for (let r = 0; r < 4; r++) {
              const fin = new THREE.Mesh(boxGeo, steelGreen)
              fin.scale.set(0.1, 1.7, 0.28)
              fin.position.set(px + ox + fx, gy + 1.35, pz + oz - 0.54 + r * 0.36)
              staticRoot.add(fin)
            }
          }
          // изоляторы сверху (3 банкетки)
          for (let k = -1; k <= 1; k++) {
            const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.55, 8), lam(0x7a5348))
            ins.position.set(px + ox + k * 0.55, gy + 2.95, pz + oz)
            staticRoot.add(ins)
          }
        }
        // забор: север/юг/запад сплошные, восток — с калиткой 3 м
        const fenceMat = lam(0x6a6e72)
        for (const [fx, fz, fw, fd] of [
          [0, -3.6, 9.0, 0.08], [0, 3.6, 9.0, 0.08], [-4.4, 0, 0.08, 7.2],
          [4.4, -2.55, 0.08, 2.1], [4.4, 2.55, 0.08, 2.1],
        ] as [number, number, number, number][]) {
          const fence = new THREE.Mesh(boxGeo, fenceMat)
          fence.scale.set(fw, 1.9, fd)
          fence.position.set(px + fx, gy + 0.95, pz + fz)
          fence.castShadow = hi
          staticRoot.add(fence)
          colliders.push({ kind: 'box', cx: px + fx, cz: pz + fz, y0: gy, y1: gy + 1.9, hx: Math.max(fw / 2, 0.05), hz: Math.max(fd / 2, 0.05) })
        }
        // знак «НЕ ВЛЕЗАЙ — УБЬЁТ!» на заборе (восток, у калитки;
        // повёрнут ЛИЦОМ к подходу с востока)
        {
          const g2 = new THREE.Group()
          g2.position.set(px + 4.4, gy + 1.9, pz + 1.2)
          g2.rotation.y = Math.PI / 2   // лицевая сторона (+Z) → +X (восток)
          const panel = textPanel(1.3, 1.3, (gc, w, h) => {
            gc.fillStyle = '#e8c020'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#111'
            gc.lineWidth = 5
            gc.strokeRect(4, 4, w - 8, h - 8)
            gc.fillStyle = '#111'
            gc.font = 'bold 13px Arial'
            gc.textAlign = 'center'
            gc.fillText('НЕ', w / 2, 24)
            gc.fillText('ВЛЕЗАЙ', w / 2, 40)
            // молния — рисуем сами (эмодзи в атласе ненадёжны)
            gc.beginPath()
            gc.moveTo(w / 2 + 7, 52)
            gc.lineTo(w / 2 - 9, 72)
            gc.lineTo(w / 2 - 1, 72)
            gc.lineTo(w / 2 - 7, 92)
            gc.lineTo(w / 2 + 9, 68)
            gc.lineTo(w / 2 + 1, 68)
            gc.closePath()
            gc.fill()
            gc.font = 'bold 13px Arial'
            gc.fillText('УБЬЁТ!', w / 2, 110)
          })
          g2.add(panel)
          staticRoot.add(g2)
        }
        // лут за трансформатором
        lootSpots.push({ x: px + 0.6, z: pz - 2.6, y: gy + 0.55, tier: 'mid', inside: false })
        lootSpots.push({ x: px - 3.4, z: pz + 2.8, y: gy + 0.55, tier: 'common', inside: false })
      }
    }
  }

  powerLineAlong(1, 4)  // Приморск — Центральный
  powerLineAlong(3, 4)  // Железногорск — Центральный
  powerLineAlong(18, 16) // v30 «ВЕТЕР»: Ветропарк — Обсерватория (гребень, весь путь по сухому)

  // ============================================================
  // v31 «ЗАСОВ»: ТЮРЬМА «ЮЖНАЯ» — режимный объект на южном мысе.
  // Бетонный периметр 64×52 с егозой, КПП у ворот Р-20, 4 вышки
  // с прожекторами и лестницами (лут постов), корпус камер с
  // решётками и нарами, столовая, АРСЕНАЛ (фирменный АРБАЛЕТ
  // «ЕГЕРЬ» + болты), плац с разметкой и турником. Всё вручную:
  // случайные пропсы города не раскидываем (skip в цикле выше)
  // ============================================================
  {
    const pr = towns.find(t => t.kind === 'prison')
    if (pr) {
      const gy = PRISON.baseH
      const P = (dx: number, dz: number) => [PRISON.x + dx, PRISON.z + dz] as [number, number]
      // материалы: бетон периметра, бетон пол, сталь, дерево, ржавчина
      const wallMat = lam(0x9a968c)
      const wallMat2 = lam(0x8b877e)
      const slabMat = lam(0x8f8c86)
      const lineMat = lam(0xd8d4c8)
      const steelMat = lam(0x4a4f55)
      const barMat = lam(0x30343a)
      const woodMat = lam(0x6a5238)
      const rustMat = lam(0x6e4a32)
      const roofMat = lam(0x5a5e64)
      const glassMat = lam(0x1e2a32)

      // ---- ПЛАЦ: бетонная плита 22×16 (центр (-10,-5) — ЗАПАДНЕЕ
      // оси ворот: асфальт Р-20 входит через ворота и упирается
      // в центр города (local (0,0)); плац — слева от подъезда) ----
      {
        const [px, pz] = P(-10, -5)
        const slab = new THREE.Mesh(boxGeo, slabMat)
        slab.scale.set(22, 0.14, 16)
        slab.position.set(px, gy + 0.07, pz)
        slab.receiveShadow = hi
        staticRoot.add(slab)
        colliders.push({ kind: 'box', cx: px, cz: pz, y0: gy, y1: gy + 0.14, hx: 11, hz: 8 })
        // белая разметка по периметру плаца (полосы-отбивки)
        for (const [lx, lz, lw, ld] of [
          [-10, -12.6, 21, 0.14], [-10, 2.6, 21, 0.14], [-20.4, -5, 0.14, 15], [0.4, -5, 0.14, 15],
        ] as [number, number, number, number][]) {
          const [mx, mz] = P(lx, lz)
          const strip = new THREE.Mesh(boxGeo, lineMat)
          strip.scale.set(lw, 0.02, ld)
          strip.position.set(mx, gy + 0.15, mz)
          staticRoot.add(strip)
        }
      }

      // ---- ФЛАГШТОК в центре плаца ----
      {
        const [fx, fz] = P(-10, -5)
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 8.5, 8), steelMat)
        mast.position.set(fx, gy + 4.25, fz)
        mast.castShadow = hi
        staticRoot.add(mast)
        colliders.push({ kind: 'cylinder', cx: fx, cz: fz, y0: gy, y1: gy + 8.5, r: 0.12 })
        // флаг (полотнище на топе мачты — серый с тёмной полосой)
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.1), lam(0x8a8f96, { side: THREE.DoubleSide }))
        flag.position.set(fx + 0.98, gy + 7.7, fz)
        staticRoot.add(flag)
        const band = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.28), lam(0x354048, { side: THREE.DoubleSide }))
        band.position.set(fx + 0.98, gy + 7.45, fz)
        staticRoot.add(band)
      }

      // ---- ПЕРИМЕТР: 4 стены (северная — с проёмом ворот) ----
      {
        const H = PRISON.wallH, T = PRISON.wallT
        const segs: [number, number, number, number][] = [
          // северная стена: 2 сегмента вокруг проёма ворот (x=0)
          [-(PRISON.halfX - PRISON.gateW / 2) / 2 - PRISON.gateW / 2, -PRISON.halfZ, PRISON.halfX - PRISON.gateW / 2, 0],
          [(PRISON.halfX - PRISON.gateW / 2) / 2 + PRISON.gateW / 2, -PRISON.halfZ, PRISON.halfX - PRISON.gateW / 2, 0],
          // южная (сплошная)
          [0, PRISON.halfZ, PRISON.halfX * 2, 0],
          // западная / восточная (между северной и южной)
          [-PRISON.halfX, 0, 0, PRISON.halfZ * 2 - T * 2],
          [PRISON.halfX, 0, 0, PRISON.halfZ * 2 - T * 2],
        ]
        for (const [lx, lz, sw, sd] of segs) {
          const [wx, wz] = P(lx, lz)
          const wall = new THREE.Mesh(boxGeo, wallMat)
          wall.scale.set(sw || T, H, sd || T)
          wall.position.set(wx, gy + H / 2, wz)
          wall.castShadow = hi; wall.receiveShadow = hi
          staticRoot.add(wall)
          colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy, y1: gy + H, hx: sw ? sw / 2 : T / 2, hz: sd ? sd / 2 : T / 2 })
        }
        // цоколь-поясок по низу стен (визуал: стена «утолщается»)
        for (const [lx, lz, sw, sd] of [
          [0, -PRISON.halfZ, PRISON.halfX * 2 - 2, 0], [0, PRISON.halfZ, PRISON.halfX * 2 - 2, 0],
          [-PRISON.halfX, 0, 0, PRISON.halfZ * 2 - 2], [PRISON.halfX, 0, 0, PRISON.halfZ * 2 - 2],
        ] as [number, number, number, number][]) {
          const [wx, wz] = P(lx, lz)
          const plinth = new THREE.Mesh(boxGeo, wallMat2)
          plinth.scale.set(sw ? sw : 0.8, 0.7, sd ? sd : 0.8)
          plinth.position.set(wx, gy + 0.35, wz)
          staticRoot.add(plinth)
        }
        // пилястры-контрфорсы снаружи (каждые 8 м по длинным стенам)
        for (const side of [-1, 1]) {
          for (let lx = -24; lx <= 24; lx += 8) {
            const [wx, wz] = P(lx, side * (PRISON.halfZ + 0.45))
            const pil = new THREE.Mesh(boxGeo, wallMat2)
            pil.scale.set(0.7, H + 0.4, 0.7)
            pil.position.set(wx, gy + (H + 0.4) / 2, wz)
            pil.castShadow = hi
            staticRoot.add(pil)
          }
        }

        // ---- ЕГОЗА поверх стен: спираль из торов + кронштейны ----
        const coilGeo = new THREE.TorusGeometry(0.42, 0.05, 5, 9)
        const armMat = lam(0x3a3f44)
        const coilRuns: [number, number, number, number][] = [
          // [lx1, lz1, lx2, lz2] — вдоль стены, минуя проём ворот
          [-PRISON.halfX, -PRISON.halfZ, -PRISON.gateW / 2 - 0.3, -PRISON.halfZ],
          [PRISON.gateW / 2 + 0.3, -PRISON.halfZ, PRISON.halfX, -PRISON.halfZ],
          [-PRISON.halfX, PRISON.halfZ, PRISON.halfX, PRISON.halfZ],
          [-PRISON.halfX, -PRISON.halfZ, -PRISON.halfX, PRISON.halfZ],
          [PRISON.halfX, -PRISON.halfZ, PRISON.halfX, PRISON.halfZ],
        ]
        let tilt = 1
        for (const [x1, z1, x2, z2] of coilRuns) {
          const len = Math.hypot(x2 - x1, z2 - z1)
          const n = Math.max(2, Math.floor(len / 1.05))
          const ux = (x2 - x1) / len, uz = (z2 - z1) / len
          for (let i = 0; i <= n; i++) {
            const lx = x1 + ux * (len * i / n), lz = z1 + uz * (len * i / n)
            const [wx, wz] = P(lx, lz)
            const coil = new THREE.Mesh(coilGeo, armMat)
            coil.position.set(wx, gy + H + 0.52, wz)
            // плоскость кольца — вдоль стены; наклон чередуем (спираль)
            coil.rotation.y = Math.abs(ux) > Math.abs(uz) ? 0 : Math.PI / 2
            coil.rotation.x = tilt * 0.28
            tilt = -tilt
            staticRoot.add(coil)
            // кронштейн каждые ~2.1 м
            if (i % 2 === 0) {
              const arm = new THREE.Mesh(boxGeo, armMat)
              arm.scale.set(Math.abs(ux) > Math.abs(uz) ? 0.06 : 0.75, 0.06, Math.abs(ux) > Math.abs(uz) ? 0.75 : 0.06)
              arm.position.set(wx, gy + H + 0.28, wz)
              staticRoot.add(arm)
              const post = new THREE.Mesh(boxGeo, armMat)
              post.scale.set(0.06, 0.62, 0.06)
              post.position.set(wx, gy + H + 0.3, wz)
              staticRoot.add(post)
            }
          }
        }

        // ---- ВОРОТА: табличка «ИТК-9» + откатная решётка (открыта) ----
        {
          const g = new THREE.Group()
          const [gx, gz] = P(0, -PRISON.halfZ)
          g.position.set(gx, gy, gz)
          const panel = textPanel(3.4, 1.1, (gc, w, h) => {
            gc.fillStyle = '#2e3438'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#d8d4c8'
            gc.lineWidth = 4
            gc.strokeRect(5, 5, w - 10, h - 10)
            gc.fillStyle = '#d8d4c8'
            gc.font = 'bold 22px Arial'
            gc.textAlign = 'center'
            gc.fillText('ИТК-9 «ЮЖНАЯ»', w / 2, h / 2 + 8)
          })
          panel.position.set(0, H - 0.7, 0.29)
          g.add(panel)
          staticRoot.add(g)
          // откатная решётчатая створка — сдвинута в «карман» к западу
          const leaf = new THREE.Group()
          const [lx, lz] = P(-PRISON.gateW / 2 - 2.1, -PRISON.halfZ)
          leaf.position.set(lx, gy, lz)
          for (let i = 0; i <= 8; i++) {
            const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, H - 0.6, 6), barMat)
            bar.position.set(-1.9 + i * 0.48, (H - 0.6) / 2 + 0.3, 0)
            leaf.add(bar)
          }
          for (const hy of [1.0, 2.5, 4.0]) {
            const rail = new THREE.Mesh(boxGeo, barMat)
            rail.scale.set(4.0, 0.07, 0.07)
            rail.position.set(0, hy, 0)
            leaf.add(rail)
          }
          staticRoot.add(leaf)
          // шлагбаум у проёма (поднят). v33: КРАСНО-БЕЛЫЙ полосатый
          // (VLM-дефектовка: сплошной красный цилиндр читался как
          // «парящий артефакт» — теперь очевидно шлагбаум)
          const [bx, bz] = P(PRISON.gateW / 2 + 0.4, -PRISON.halfZ + 1.2)
          const bpost = new THREE.Mesh(boxGeo, steelMat)
          bpost.scale.set(0.18, 1.1, 0.18)
          bpost.position.set(bx, gy + 0.55, bz)
          staticRoot.add(bpost)
          const boomWhite = lam(0xe8e6e0)
          for (let si = 0; si < 5; si++) {
            const seg = new THREE.Mesh(
              new THREE.CylinderGeometry(0.065, 0.065, 3.6 / 5, 8),
              si % 2 === 0 ? lam(0xc0392b) : boomWhite,
            )
            seg.rotation.z = Math.PI / 2 - 0.5
            // сегменты вдоль стрелы (центры через 0.72 м, симметрично)
            const sOff = (si - 2) * 0.72
            seg.position.set(bx - 1.3 - Math.cos(0.5) * sOff,
              gy + 1.55 - Math.sin(0.5) * sOff, bz)
            seg.castShadow = hi
            staticRoot.add(seg)
          }
        }
      }

      // ---- ВЫШКИ ×4: ноги, платформа, кабина-парапет, прожектор, лестница ----
      for (let ti = 0; ti < PRISON.towers.length; ti++) {
        const tw = PRISON.towers[ti]
        const [tx, tz] = P(tw.x, tw.z)
        const th = PRISON.towerH
        // 4 ноги (по углам кабины) + раскосы
        for (const [ox, oz] of [[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]] as [number, number][]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, th, 7), steelMat)
          leg.position.set(tx + ox, gy + th / 2, tz + oz)
          leg.castShadow = hi
          staticRoot.add(leg)
          colliders.push({ kind: 'cylinder', cx: tx + ox, cz: tz + oz, y0: gy, y1: gy + th, r: 0.14 })
        }
        // диагональные раскосы (2 уровня, визуал)
        for (const lvl of [0.28, 0.62]) {
          for (const [ax, az] of [[-1.25, -1.25], [1.25, 1.25]] as [number, number][]) {
            const brace = new THREE.Mesh(boxGeo, steelMat)
            brace.scale.set(2.6, 0.07, 0.07)
            brace.position.set(tx, gy + th * lvl, tz)
            brace.rotation.y = Math.atan2(az, ax)
            brace.rotation.z = 0.72
            staticRoot.add(brace)
          }
        }
        // платформа-пол 3.6×3.6
        const deck = new THREE.Mesh(boxGeo, steelMat)
        deck.scale.set(3.6, 0.16, 3.6)
        deck.position.set(tx, gy + th + 0.08, tz)
        deck.castShadow = hi; deck.receiveShadow = hi
        staticRoot.add(deck)
        colliders.push({ kind: 'box', cx: tx, cz: tz, y0: gy + th, y1: gy + th + 0.16, hx: 1.8, hz: 1.8 })
        // парапет кабины: 4 низкие стены 0.95 (стрелять через них)
        for (const [px2, pz2, pw, pd] of [
          [0, -1.62, 3.6, 0.14], [0, 1.62, 3.6, 0.14], [-1.62, 0, 0.14, 3.6], [1.62, 0, 0.14, 3.6],
        ] as [number, number, number, number][]) {
          const par = new THREE.Mesh(boxGeo, wallMat2)
          par.scale.set(pw, 0.95, pd)
          par.position.set(tx + px2, gy + th + 0.16 + 0.475, tz + pz2)
          par.castShadow = hi
          staticRoot.add(par)
          colliders.push({ kind: 'box', cx: tx + px2, cz: tz + pz2, y0: gy + th + 0.16, y1: gy + th + 1.1, hx: pw / 2, hz: pd / 2 })
        }
        // 4 угловые стойки + шатровая крыша
        for (const [ox, oz] of [[-1.55, -1.55], [1.55, -1.55], [-1.55, 1.55], [1.55, 1.55]] as [number, number][]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, PRISON.cabH - 0.9, 6), steelMat)
          post.position.set(tx + ox, gy + th + 0.16 + (PRISON.cabH - 0.9) / 2, tz + oz)
          staticRoot.add(post)
        }
        const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.15, 4), roofMat)
        roof.rotation.y = Math.PI / 4
        roof.position.set(tx, gy + th + 0.16 + PRISON.cabH - 0.9 + 0.575, tz)
        roof.castShadow = hi
        staticRoot.add(roof)
        // ПРОЖЕКТОР на парапете — смотрит в центр двора
        {
          const dirX = PRISON.x - tx, dirZ = PRISON.z - tz
          const ang = Math.atan2(dirX, dirZ)
          const hx = tx + Math.sin(ang) * 1.75, hz = tz + Math.cos(ang) * 1.75
          const box2 = new THREE.Mesh(boxGeo, steelMat)
          box2.scale.set(0.42, 0.36, 0.34)
          box2.position.set(hx, gy + th + 1.35, hz)
          box2.rotation.y = ang
          staticRoot.add(box2)
          const lens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 12), new THREE.MeshBasicMaterial({ color: 0xffedac }))
          lens.position.set(hx + Math.sin(ang) * 0.18, gy + th + 1.35, hz + Math.cos(ang) * 0.18)
          lens.rotation.y = ang
          staticRoot.add(lens)
          // кронштейн прожектора к парапету
          const bracket = new THREE.Mesh(boxGeo, steelMat)
          bracket.scale.set(0.06, 0.5, 0.06)
          bracket.position.set(hx, gy + th + 0.95, hz)
          staticRoot.add(bracket)
          // v32 «БЛАГОВЕСТ»: СУМЕРЕЧНЫЙ ЛУЧ — конус + пятно на земле
          // в одной группе (пивот у лампы). Днём невидим; game.ts
          // включает его на закате (sunI < 0.72) и КАЧАЕТ по двору.
          // Луч AdditiveBlending — свет «накладывается» на сцену
          {
            const grp = new THREE.Group()
            grp.position.set(hx, gy + th + 1.35, hz)
            grp.rotation.y = ang
            // луч: конус апексом у лампы, наклон 34° вниз (конец у земли)
            const beamMat = new THREE.MeshBasicMaterial({
              color: 0xfff0c4, transparent: true, opacity: 0,
              blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
            })
            const beamLen = 16, tilt = 0.593 // sin=0.559 cos=0.829 (34°)
            const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 3.8, beamLen, 10, 1, true), beamMat)
            // ось +Y цилиндра (апекс-конец) → от центра к лампе,
            // т.е. в (0, +sin tilt, −cos tilt): поворот вокруг X
            beam.rotation.x = tilt - Math.PI / 2
            beam.position.set(0, -Math.sin(tilt) * beamLen / 2, Math.cos(tilt) * beamLen / 2)
            grp.add(beam)
            // пятно света на земле (двор), едет вместе с группой
            const spotMat = new THREE.MeshBasicMaterial({
              color: 0xfff0c4, transparent: true, opacity: 0,
              blending: THREE.AdditiveBlending, depthWrite: false,
            })
            const groundDy = gy + 0.06 - (gy + th + 1.35)   // до земли двора
            const reach = -groundDy / Math.tan(tilt)        // горизонт. вынос
            const spot = new THREE.Mesh(new THREE.CircleGeometry(4.6, 18), spotMat)
            spot.rotation.x = -Math.PI / 2
            spot.position.set(0, groundDy, reach)
            grp.add(spot)
            grp.visible = false
            scene.add(grp)
            searchlights.push({ group: grp, baseAng: ang, speed: 0.55 + ti * 0.09, phase: ti * 1.7, beamMat, spotMat })
          }
        }
        // ЛЕСТНИЦА-приставная: 14 ступеней к грани платформы
        {
          const ux = Math.cos(tw.stairA), uz = Math.sin(tw.stairA)
          const runLen = PRISON.stairSteps * PRISON.stairRun
          // верх — у грани платформы (1.9 от центра), низ — на земле
          for (let i = 0; i < PRISON.stairSteps; i++) {
            // i=0 — нижняя ступень
            const d = 1.9 + runLen - (i + 0.5) * PRISON.stairRun
            const sx = tx + ux * d, sz = tz + uz * d
            const y1 = gy + (i + 1) * PRISON.stairRise
            const step = new THREE.Mesh(boxGeo, steelMat)
            step.scale.set(ux !== 0 ? 0.46 : 1.05, 0.07, ux !== 0 ? 1.05 : 0.46)
            step.position.set(sx, y1 - 0.035, sz)
            step.castShadow = hi
            staticRoot.add(step)
            colliders.push({
              kind: 'box', cx: sx, cz: sz, y0: y1 - PRISON.stairRise, y1,
              hx: ux !== 0 ? 0.23 : 0.52, hz: ux !== 0 ? 0.52 : 0.23,
            })
          }
          // тетивы (2 продольные балки под ступенями, визуал)
          for (const side of [-0.55, 0.55]) {
            const str = new THREE.Mesh(boxGeo, steelMat)
            const len2 = Math.hypot(runLen, PRISON.stairSteps * PRISON.stairRise) + 0.4
            str.scale.set(0.09, len2, 0.07)
            const midD = 1.9 + runLen / 2
            const mx = tx + ux * midD + (ux !== 0 ? 0 : side), mz = tz + uz * midD + (ux !== 0 ? side : 0)
            str.position.set(mx, gy + PRISON.stairSteps * PRISON.stairRise / 2, mz)
            str.rotation.x = 0
            if (ux !== 0) str.rotation.z = ux * Math.atan2(PRISON.stairRise, PRISON.stairRun)
            else str.rotation.x = -uz * Math.atan2(PRISON.stairRise, PRISON.stairRun)
            staticRoot.add(str)
          }
        }
        // лут поста охраны (на платформе)
        lootSpots.push({ x: tx + Math.cos(tw.stairA + Math.PI / 2) * 0.9, z: tz + Math.sin(tw.stairA + Math.PI / 2) * 0.9, y: gy + th + 0.4, tier: 'mid', inside: true })
        // v36 «КАРАУЛ»: «УТЁС» на тумбе в ЦЕНТРЕ платформы (стабильное
        // основание, ствол над парапетом, исходно — наружу от двора;
        // TURRET_SPOTS[ti] — та же точка/азимут, единый источник)
        addTurret(tx, tz, gy + th + 0.16, TURRET_SPOTS[ti].baseYaw, true)
      }

      // ---- КОРПУС КАМЕР: 26×9, коридор по центру, 5+5 камер ----
      {
        const B = PRISON
        const [bx, bz] = P(B.blkX, B.blkZ)
        const W = B.blkW, D = B.blkD, H = B.blkH
        // плита-фундамент
        const base = new THREE.Mesh(boxGeo, slabMat)
        base.scale.set(W + 1.2, 0.25, D + 1.2)
        base.position.set(bx, gy + 0.12, bz)
        base.receiveShadow = hi
        staticRoot.add(base)
        const halfD = D / 2
        // наружные стены: юг/север (с проёмами), торцы (двери)
        // северная стена: дверной проём в центре 1.4 + окна
        {
          const segsN: [number, number][] = [[-(W / 2), -1.05], [1.05, W / 2]]
          for (const [xa, xb] of segsN) {
            const cx2 = (xa + xb) / 2, sw = xb - xa
            const wall = new THREE.Mesh(boxGeo, wallMat)
            wall.scale.set(sw, H, 0.4)
            wall.position.set(bx + cx2, gy + H / 2, bz - halfD)
            wall.castShadow = hi; wall.receiveShadow = hi
            staticRoot.add(wall)
            colliders.push({ kind: 'box', cx: bx + cx2, cz: bz - halfD, y0: gy, y1: gy + H, hx: sw / 2, hz: 0.2 })
          }
          // надпроёмная перемычка
          const lint = new THREE.Mesh(boxGeo, wallMat)
          lint.scale.set(2.1, H - 2.2, 0.4)
          lint.position.set(bx, gy + 2.2 + (H - 2.2) / 2, bz - halfD)
          staticRoot.add(lint)
          colliders.push({ kind: 'box', cx: bx, cz: bz - halfD, y0: gy + 2.2, y1: gy + H, hx: 1.05, hz: 0.2 })
          // окна северной стены (визуал, решётчатые)
          for (const wx of [-8.7, -4.35, 4.35, 8.7]) {
            const win = new THREE.Mesh(boxGeo, glassMat)
            win.scale.set(1.3, 0.9, 0.08)
            win.position.set(bx + wx, gy + 1.9, bz - halfD + 0.21)
            staticRoot.add(win)
          }
        }
        // южная стена: сплошная с окнами
        {
          const wall = new THREE.Mesh(boxGeo, wallMat)
          wall.scale.set(W, H, 0.4)
          wall.position.set(bx, gy + H / 2, bz + halfD)
          wall.castShadow = hi; wall.receiveShadow = hi
          staticRoot.add(wall)
          colliders.push({ kind: 'box', cx: bx, cz: bz + halfD, y0: gy, y1: gy + H, hx: W / 2, hz: 0.2 })
          for (const wx of [-10.4, -5.2, 0, 5.2, 10.4]) {
            const win = new THREE.Mesh(boxGeo, glassMat)
            win.scale.set(1.1, 0.9, 0.08)
            win.position.set(bx + wx, gy + 1.9, bz + halfD - 0.21)
            staticRoot.add(win)
          }
        }
        // торцы: двери по центру (проём 1.2)
        for (const side of [-1, 1]) {
          const ex = bx + side * W / 2
          for (const [za, zb] of [[-halfD, -0.8], [0.8, halfD]] as [number, number][]) {
            const cz2 = (za + zb) / 2, sd = zb - za
            const wall = new THREE.Mesh(boxGeo, wallMat)
            wall.scale.set(0.4, H, sd)
            wall.position.set(ex, gy + H / 2, bz + cz2)
            wall.castShadow = hi
            staticRoot.add(wall)
            colliders.push({ kind: 'box', cx: ex, cz: bz + cz2, y0: gy, y1: gy + H, hx: 0.2, hz: sd / 2 })
          }
          const lint = new THREE.Mesh(boxGeo, wallMat)
          lint.scale.set(0.4, H - 2.2, 1.6)
          lint.position.set(ex, gy + 2.2 + (H - 2.2) / 2, bz)
          staticRoot.add(lint)
          colliders.push({ kind: 'box', cx: ex, cz: bz, y0: gy + 2.2, y1: gy + H, hx: 0.2, hz: 0.8 })
        }
        // потолок-плита + парапет крыши
        const ceil = new THREE.Mesh(boxGeo, slabMat)
        ceil.scale.set(W + 0.6, 0.3, D + 0.6)
        ceil.position.set(bx, gy + H + 0.15, bz)
        ceil.castShadow = hi; ceil.receiveShadow = hi
        staticRoot.add(ceil)
        colliders.push({ kind: 'box', cx: bx, cz: bz, y0: gy + H, y1: gy + H + 0.3, hx: (W + 0.6) / 2, hz: (D + 0.6) / 2 })

        // камеры: разделители + решётки со «дверью»-проёмом
        const cellW = W / B.cellsN
        const corrHalf = 0.95 // полуширина коридора
        const barGeo = new THREE.CylinderGeometry(0.032, 0.032, 2.55, 6)
        for (let c = 0; c < B.cellsN; c++) {
          for (const sideN of [-1, 1]) {
            // грань камеры к коридору: z = bz + sideN * corrHalf
            const faceZ = bz + sideN * corrHalf
            // разделительные стены между камерами (от наружной до грани)
            if (c > 0) {
              const dxw = bx - W / 2 + c * cellW
              const wallZfrom = bz + sideN * corrHalf, wallZto = bz + sideN * halfD
              const seg = new THREE.Mesh(boxGeo, wallMat2)
              seg.scale.set(0.28, H - 0.3, Math.abs(wallZto - wallZfrom))
              seg.position.set(dxw, gy + (H - 0.3) / 2, (wallZfrom + wallZto) / 2)
              staticRoot.add(seg)
              colliders.push({ kind: 'box', cx: dxw, cz: (wallZfrom + wallZto) / 2, y0: gy, y1: gy + H - 0.3, hx: 0.14, hz: Math.abs(wallZto - wallZfrom) / 2 })
            }
            // цоколь грани (0.55) + решётка до потолка, дверь-проём 0.9
            const cx2 = bx - W / 2 + c * cellW + cellW / 2
            const doorHalf = 0.45
            const doorShift = sideN === -1 ? -0.6 : 0.6 // проём чуть в сторону
            // цоколь: 2 сегмента вокруг проёма
            for (const [xa, xb2] of [
              [cx2 - cellW / 2 + 0.14, cx2 + doorShift - doorHalf],
              [cx2 + doorShift + doorHalf, cx2 + cellW / 2 - 0.14],
            ] as [number, number][]) {
              if (xb2 - xa < 0.05) continue
              const pl = new THREE.Mesh(boxGeo, wallMat2)
              pl.scale.set(xb2 - xa, 0.55, 0.22)
              pl.position.set((xa + xb2) / 2, gy + 0.275, faceZ)
              staticRoot.add(pl)
              colliders.push({ kind: 'box', cx: (xa + xb2) / 2, cz: faceZ, y0: gy, y1: gy + 0.55, hx: (xb2 - xa) / 2, hz: 0.11 })
              // верхняя балка над решёткой
              const top = new THREE.Mesh(boxGeo, barMat)
              top.scale.set(xb2 - xa, 0.12, 0.14)
              top.position.set((xa + xb2) / 2, gy + 3.05, faceZ)
              staticRoot.add(top)
            }
            // решётка: прутья в сегментах (не в проёме)
            for (const [xa, xb2] of [
              [cx2 - cellW / 2 + 0.14, cx2 + doorShift - doorHalf],
              [cx2 + doorShift + doorHalf, cx2 + cellW / 2 - 0.14],
            ] as [number, number][]) {
              const n2 = Math.max(2, Math.floor((xb2 - xa) / 0.34))
              for (let i2 = 0; i2 <= n2; i2++) {
                const px3 = xa + (xb2 - xa) * i2 / n2
                const bar = new THREE.Mesh(barGeo, barMat)
                bar.position.set(px3, gy + 0.55 + 2.55 / 2, faceZ)
                staticRoot.add(bar)
              }
              // горизонтальные прутки
              for (const hy of [1.15, 1.85, 2.55]) {
                const rail = new THREE.Mesh(boxGeo, barMat)
                rail.scale.set(xb2 - xa, 0.05, 0.05)
                rail.position.set((xa + xb2) / 2, gy + hy, faceZ)
                staticRoot.add(rail)
              }
              // коллайдер решётки (сквозь не пройти — только проём)
              colliders.push({ kind: 'box', cx: (xa + xb2) / 2, cz: faceZ, y0: gy, y1: gy + H - 0.3, hx: (xb2 - xa) / 2, hz: 0.08 })
            }
            // открытая решётчатая дверь в проёме (повёрнута на 70°)
            const door = new THREE.Group()
            door.position.set(cx2 + doorShift - doorHalf, gy, faceZ)
            door.rotation.y = sideN === -1 ? -1.2 : 1.2
            for (let i2 = 0; i2 <= 5; i2++) {
              const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.45, 6), barMat)
              bar.position.set(0.08 + i2 * 0.16, 0.55 + 2.45 / 2, 0)
              door.add(bar)
            }
            for (const hy of [1.3, 2.4]) {
              const rail = new THREE.Mesh(boxGeo, barMat)
              rail.scale.set(0.05, 0.05, 0.95)
              rail.position.set(0.48, hy, 0)
              door.add(rail)
            }
            staticRoot.add(door)
            // нары (2 яруса) у наружной стены + тумбочка
            const bunkX = cx2 - cellW / 2 + 1.1
            const bunkZ = bz + sideN * (halfD - 0.75)
            for (const tierY of [0.45, 1.55]) {
              const bunk = new THREE.Mesh(boxGeo, woodMat)
              bunk.scale.set(2.0, 0.09, 0.75)
              bunk.position.set(bunkX, gy + tierY, bunkZ)
              bunk.castShadow = hi
              staticRoot.add(bunk)
              colliders.push({ kind: 'box', cx: bunkX, cz: bunkZ, y0: gy + tierY - 0.4, y1: gy + tierY + 0.05, hx: 1.0, hz: 0.375 })
              for (const lx of [-0.85, 0.85]) {
                const leg = new THREE.Mesh(boxGeo, steelMat)
                leg.scale.set(0.07, 0.42, 0.07)
                leg.position.set(bunkX + lx, gy + tierY - 0.25, bunkZ)
                staticRoot.add(leg)
              }
            }
            // тумбочка у нары
            const lock = new THREE.Mesh(boxGeo, woodMat)
            lock.scale.set(0.5, 0.62, 0.45)
            lock.position.set(cx2 + cellW / 2 - 0.55, gy + 0.31, bz + sideN * (halfD - 0.45))
            lock.castShadow = hi
            staticRoot.add(lock)
            colliders.push({ kind: 'box', cx: cx2 + cellW / 2 - 0.55, cz: bz + sideN * (halfD - 0.45), y0: gy, y1: gy + 0.62, hx: 0.25, hz: 0.225 })
            // лут в камерах (на нижних нарах — в 3 из 10)
            if ((c + (sideN === -1 ? 0 : 5)) % 3 === 1) {
              lootSpots.push({ x: bunkX, z: bunkZ, y: gy + 0.62, tier: 'common', inside: true })
            }
          }
        }
        // лут в коридоре
        lootSpots.push({ x: bx - W / 2 + 3, z: bz, y: gy + 0.35, tier: 'mid', inside: true })
      }

      // ---- СТОЛОВАЯ (запад): 9.5×7, столы, раздатка ----
      {
        const [cx2, cz2] = P(PRISON.cantX, PRISON.cantZ)
        const W = PRISON.cantW, D = PRISON.cantD, H = PRISON.cantH
        const halfD = D / 2
        // плита + стены: север с дверью, юг/запад/восток с окнами
        const base = new THREE.Mesh(boxGeo, slabMat)
        base.scale.set(W + 1, 0.22, D + 1)
        base.position.set(cx2, gy + 0.11, cz2)
        base.receiveShadow = hi
        staticRoot.add(base)
        const walls: [number, number, number, number][] = [
          // север: 2 сегмента — дверной проём 1.6 по центру
          [-(W + 1.6) / 4, -halfD, (W - 1.6) / 2, 0],
          [(W + 1.6) / 4, -halfD, (W - 1.6) / 2, 0],
          [0, halfD, W, 0],                   // юг
          [-W / 2, 0, 0, D],                  // запад
          [W / 2, 0, 0, D],                   // восток (сплошная — раздатка внутри)
        ]
        for (const [lx, lz, sw, sd] of walls) {
          const [wx, wz] = [cx2 + lx, cz2 + lz]
          const wall = new THREE.Mesh(boxGeo, wallMat)
          wall.scale.set(sw || 0.35, H, sd || 0.35)
          wall.position.set(wx, gy + H / 2, wz)
          wall.castShadow = hi; wall.receiveShadow = hi
          staticRoot.add(wall)
          colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy, y1: gy + H, hx: sw ? sw / 2 : 0.175, hz: sd ? sd / 2 : 0.175 })
        }
        // перемычка над северной дверью
        const lint = new THREE.Mesh(boxGeo, wallMat)
        lint.scale.set(1.7, H - 2.2, 0.35)
        lint.position.set(cx2, gy + 2.2 + (H - 2.2) / 2, cz2 - halfD)
        staticRoot.add(lint)
        // окна (визуал): 2 на южной стене, 2 на западной
        for (const [wx, wz, ww, wd] of [
          [cx2 - 2.8, cz2 + halfD - 0.19, 1.4, 0.08], [cx2 + 2.8, cz2 + halfD - 0.19, 1.4, 0.08],
          [cx2 - W / 2 + 0.19, cz2 - 1.6, 0.08, 1.4], [cx2 - W / 2 + 0.19, cz2 + 1.6, 0.08, 1.4],
        ] as [number, number, number, number][]) {
          const win = new THREE.Mesh(boxGeo, glassMat)
          win.scale.set(ww, 0.9, wd)
          win.position.set(wx, gy + 1.85, wz)
          staticRoot.add(win)
        }
        // крыша
        const roof = new THREE.Mesh(boxGeo, roofMat)
        roof.scale.set(W + 0.5, 0.28, D + 0.5)
        roof.position.set(cx2, gy + H + 0.14, cz2)
        roof.castShadow = hi; roof.receiveShadow = hi
        staticRoot.add(roof)
        colliders.push({ kind: 'box', cx: cx2, cz: cz2, y0: gy + H, y1: gy + H + 0.28, hx: (W + 0.5) / 2, hz: (D + 0.5) / 2 })
        // 2 длинных стола со скамьями
        for (const dz of [-1.6, 1.6]) {
          const table = new THREE.Mesh(boxGeo, woodMat)
          table.scale.set(5.6, 0.09, 0.85)
          table.position.set(cx2, gy + 0.82, cz2 + dz)
          table.castShadow = hi
          staticRoot.add(table)
          colliders.push({ kind: 'box', cx: cx2, cz: cz2 + dz, y0: gy, y1: gy + 0.87, hx: 2.8, hz: 0.425 })
          for (const sdz of [-0.75, 0.75]) {
            const bench = new THREE.Mesh(boxGeo, woodMat)
            bench.scale.set(5.0, 0.07, 0.32)
            bench.position.set(cx2, gy + 0.48, cz2 + dz + sdz)
            staticRoot.add(bench)
          }
          for (const dx of [-2.5, 2.5]) {
            const leg = new THREE.Mesh(boxGeo, steelMat)
            leg.scale.set(0.09, 0.8, 0.09)
            leg.position.set(cx2 + dx, gy + 0.4, cz2 + dz)
            staticRoot.add(leg)
          }
        }
        // бочки у задней (южной) стены
        barrelSpots.push({ x: cx2 + 3.2, z: cz2 + halfD + 1.0 })
        barrelSpots.push({ x: cx2 - 3.2, z: cz2 + halfD + 1.0 })
        lootSpots.push({ x: cx2 + 1.2, z: cz2 - 1.0, y: gy + 0.95, tier: 'mid', inside: true })
        lootSpots.push({ x: cx2 - 2.0, z: cz2 + 1.6, y: gy + 0.95, tier: 'common', inside: true })
      }

      // ---- АРСЕНАЛ (восток): 7.5×5.5, железная дверь, стойка оружия ----
      {
        const [cx2, cz2] = P(PRISON.armX, PRISON.armZ)
        const W = PRISON.armW, D = PRISON.armD, H = PRISON.armH
        const halfD = D / 2
        const base = new THREE.Mesh(boxGeo, slabMat)
        base.scale.set(W + 1, 0.24, D + 1)
        base.position.set(cx2, gy + 0.12, cz2)
        base.receiveShadow = hi
        staticRoot.add(base)
        // стены (толще — «сейф»), север — дверь 1.1
        const walls: [number, number, number, number][] = [
          [-(W - 1.1) / 4 - 0.55, -halfD, (W - 1.1) / 2, 0],
          [(W - 1.1) / 4 + 0.55, -halfD, (W - 1.1) / 2, 0],
          [0, halfD, W, 0],
          [-W / 2, 0, 0, D],
          [W / 2, 0, 0, D],
        ]
        for (const [lx, lz, sw, sd] of walls) {
          const [wx, wz] = [cx2 + lx, cz2 + lz]
          const wall = new THREE.Mesh(boxGeo, wallMat)
          wall.scale.set(sw || 0.45, H, sd || 0.45)
          wall.position.set(wx, gy + H / 2, wz)
          wall.castShadow = hi; wall.receiveShadow = hi
          staticRoot.add(wall)
          colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy, y1: gy + H, hx: sw ? sw / 2 : 0.225, hz: sd ? sd / 2 : 0.225 })
        }
        const lint = new THREE.Mesh(boxGeo, wallMat)
        lint.scale.set(1.3, H - 2.0, 0.45)
        lint.position.set(cx2, gy + 2.0 + (H - 2.0) / 2, cz2 - halfD)
        staticRoot.add(lint)
        colliders.push({ kind: 'box', cx: cx2, cz: cz2 - halfD, y0: gy + 2.0, y1: gy + H, hx: 0.65, hz: 0.225 })
        // крыша
        const roof = new THREE.Mesh(boxGeo, roofMat)
        roof.scale.set(W + 0.5, 0.28, D + 0.5)
        roof.position.set(cx2, gy + H + 0.14, cz2)
        roof.castShadow = hi; roof.receiveShadow = hi
        staticRoot.add(roof)
        colliders.push({ kind: 'box', cx: cx2, cz: cz2, y0: gy + H, y1: gy + H + 0.28, hx: (W + 0.5) / 2, hz: (D + 0.5) / 2 })
        // железная дверь приоткрыта (визуал)
        const door = new THREE.Mesh(boxGeo, steelMat)
        door.scale.set(1.05, 1.95, 0.09)
        door.position.set(cx2 - 0.75, gy + 0.98, cz2 - halfD + 0.55)
        door.rotation.y = -0.9
        door.castShadow = hi
        staticRoot.add(door)
        // стойка оружия вдоль южной стены (вертикальные ячейки)
        const rack = new THREE.Mesh(boxGeo, woodMat)
        rack.scale.set(W - 1.6, 0.08, 0.5)
        rack.position.set(cx2, gy + 1.25, cz2 + halfD - 0.45)
        staticRoot.add(rack)
        for (const dx of [-(W - 1.6) / 2, (W - 1.6) / 2]) {
          const post = new THREE.Mesh(boxGeo, steelMat)
          post.scale.set(0.08, 1.25, 0.08)
          post.position.set(cx2 + dx, gy + 0.62, cz2 + halfD - 0.45)
          staticRoot.add(post)
        }
        for (let i = 0; i <= 6; i++) {
          const slot = new THREE.Mesh(boxGeo, steelMat)
          slot.scale.set(0.05, 1.15, 0.4)
          slot.position.set(cx2 - (W - 1.6) / 2 + i * (W - 1.6) / 6, gy + 0.62, cz2 + halfD - 0.45)
            staticRoot.add(slot)
        }
        // стол-верстак у западной стены
        const bench = new THREE.Mesh(boxGeo, woodMat)
        bench.scale.set(0.9, 0.08, 2.6)
        bench.position.set(cx2 - W / 2 + 0.55, gy + 0.85, cz2)
        bench.castShadow = hi
        staticRoot.add(bench)
        colliders.push({ kind: 'box', cx: cx2 - W / 2 + 0.55, cz: cz2, y0: gy, y1: gy + 0.89, hx: 0.45, hz: 1.3 })
        // СЕЙФ в углу (визуал)
        const safe = new THREE.Mesh(boxGeo, steelMat)
        safe.scale.set(0.8, 1.1, 0.7)
        safe.position.set(cx2 + W / 2 - 0.7, gy + 0.55, cz2 - halfD + 0.6)
        safe.castShadow = hi
        staticRoot.add(safe)
        colliders.push({ kind: 'box', cx: cx2 + W / 2 - 0.7, cz: cz2 - halfD + 0.6, y0: gy, y1: gy + 1.1, hx: 0.4, hz: 0.35 })
        // ФИРМЕННЫЙ ЛУТ: арбалет на стойке + болты на верстаке + военный
        lootSpots.push({ x: cx2 + 0.4, z: cz2 + halfD - 0.45, y: gy + 1.55, tier: 'military', inside: true, guaranteed: true, forceId: 'crossbow' })
        lootSpots.push({ x: cx2 - W / 2 + 0.55, z: cz2 - 0.8, y: gy + 1.05, tier: 'military', inside: true, guaranteed: true, forceId: 'bolt' })
        lootSpots.push({ x: cx2 - 1.4, z: cz2 + halfD - 0.45, y: gy + 1.55, tier: 'military', inside: true })
        lootSpots.push({ x: cx2 + 1.8, z: cz2 - 0.6, y: gy + 0.4, tier: 'military', inside: true })
        // бочка у стены арсенала (ловушка-укрытие)
        barrelSpots.push({ x: cx2 + W / 2 + 0.9, z: cz2 + halfD + 0.8 })
      }

      // ---- КПП у ворот: 6×4.5, окно «на проходную» ----
      {
        const [cx2, cz2] = P(PRISON.kppX, PRISON.kppZ)
        const W = PRISON.kppW, D = PRISON.kppD, H = PRISON.kppH
        const halfD = D / 2
        const walls: [number, number, number, number][] = [
          [0, -halfD, W, 0],                  // север (к воротам)
          [-(W - 1.2) / 4 - 0.6, halfD, (W - 1.2) / 2, 0], // юг: дверь
          [(W - 1.2) / 4 + 0.6, halfD, (W - 1.2) / 2, 0],
          [-W / 2, 0, 0, D],                  // запад
          [W / 2, 0, 0, D],                   // восток
        ]
        for (const [lx, lz, sw, sd] of walls) {
          const [wx, wz] = [cx2 + lx, cz2 + lz]
          const wall = new THREE.Mesh(boxGeo, wallMat)
          wall.scale.set(sw || 0.32, H, sd || 0.32)
          wall.position.set(wx, gy + H / 2, wz)
          wall.castShadow = hi; wall.receiveShadow = hi
          staticRoot.add(wall)
          colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy, y1: gy + H, hx: sw ? sw / 2 : 0.16, hz: sd ? sd / 2 : 0.16 })
        }
        const lint = new THREE.Mesh(boxGeo, wallMat)
        lint.scale.set(1.3, H - 2.1, 0.32)
        lint.position.set(cx2, gy + 2.1 + (H - 2.1) / 2, cz2 + halfD)
        staticRoot.add(lint)
        // окно проходной (север, «на ворота»)
        const win = new THREE.Mesh(boxGeo, glassMat)
        win.scale.set(1.6, 0.8, 0.08)
        win.position.set(cx2 - 1.2, gy + 1.7, cz2 - halfD + 0.17)
        staticRoot.add(win)
        const roof = new THREE.Mesh(boxGeo, roofMat)
        roof.scale.set(W + 0.4, 0.26, D + 0.4)
        roof.position.set(cx2, gy + H + 0.13, cz2)
        roof.castShadow = hi; roof.receiveShadow = hi
        staticRoot.add(roof)
        colliders.push({ kind: 'box', cx: cx2, cz: cz2, y0: gy + H, y1: gy + H + 0.26, hx: (W + 0.4) / 2, hz: (D + 0.4) / 2 })
        // стол дежурного + стул
        const desk = new THREE.Mesh(boxGeo, woodMat)
        desk.scale.set(1.7, 0.08, 0.7)
        desk.position.set(cx2 - 1.2, gy + 0.78, cz2 - halfD + 0.75)
        desk.castShadow = hi
        staticRoot.add(desk)
        colliders.push({ kind: 'box', cx: cx2 - 1.2, cz: cz2 - halfD + 0.75, y0: gy, y1: gy + 0.82, hx: 0.85, hz: 0.35 })
        lootSpots.push({ x: cx2 - 1.2, z: cz2 + 0.6, y: gy + 0.35, tier: 'common', inside: true })
      }

      // ---- ПЛАЦ-РЕКВИЗИТ: футбольные ворота + турник + скамейки ----
      {
        // ворота в южной части плаца (смотрят на север)
        const [gx2, gz2] = P(-10, 2)
        for (const sx of [-2.0, 2.0]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.0, 8), steelMat)
          post.position.set(gx2 + sx, gy + 1.0, gz2)
          post.castShadow = hi
          staticRoot.add(post)
          colliders.push({ kind: 'cylinder', cx: gx2 + sx, cz: gz2, y0: gy, y1: gy + 2.0, r: 0.09 })
        }
        const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.0, 8), steelMat)
        cross.rotation.z = Math.PI / 2
        cross.position.set(gx2, gy + 2.0, gz2)
        staticRoot.add(cross)
        // сетка-визуал (полупрозрачная)
        const net = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.0), lam(0xd8d8d0, { transparent: true, opacity: 0.35, side: THREE.DoubleSide }))
        net.position.set(gx2, gy + 1.0, gz2 + 0.06)
        staticRoot.add(net)
        // турник у северо-западного угла плаца
        const [tx2, tz2] = P(-8, -11)
        for (const sx of [-1.1, 1.1]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.3, 8), steelMat)
          post.position.set(tx2 + sx, gy + 1.15, tz2)
          post.castShadow = hi
          staticRoot.add(post)
          colliders.push({ kind: 'cylinder', cx: tx2 + sx, cz: tz2, y0: gy, y1: gy + 2.3, r: 0.08 })
        }
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8), steelMat)
        bar.rotation.z = Math.PI / 2
        bar.position.set(tx2, gy + 2.25, tz2)
        staticRoot.add(bar)
        // 2 скамейки вдоль северной стены (у плаца)
        for (const sx of [-6, 6]) {
          const [bx3, bz3] = P(sx, -14.5)
          const bench = new THREE.Mesh(boxGeo, woodMat)
          bench.scale.set(2.4, 0.08, 0.4)
          bench.position.set(bx3, gy + 0.45, bz3)
          bench.castShadow = hi
          staticRoot.add(bench)
          colliders.push({ kind: 'box', cx: bx3, cz: bz3, y0: gy, y1: gy + 0.49, hx: 1.2, hz: 0.2 })
          for (const lx of [-1.0, 1.0]) {
            const leg = new THREE.Mesh(boxGeo, steelMat)
            leg.scale.set(0.08, 0.45, 0.32)
            leg.position.set(bx3 + lx, gy + 0.22, bz3)
            staticRoot.add(leg)
          }
          lootSpots.push({ x: bx3, z: bz3 + 0.6, y: gy + 0.3, tier: 'common', inside: false })
        }
      }
    }
  }

  // ============================================================
  // v34 «ПОДКОП»: тайный ход ИТК-9 — вход-шахта во дворе за
  // корпусом камер (трап-«полупалубка» 61° как приставные вышек:
  // верхняя ступень вровень с землёй, в проекции сверху ступени
  // ЗАКРЫВАЮТ всё отверстие — мембрана рельефа не просвечивает),
  // ход 42 м строго на юг под стеной периметра (крепь-рамы,
  // земляной пол, тачка, карбидовые лампы, схрон), выход-колодец
  // в поле у обрыва под маскировочной сетью в кустах. Весь
  // маршрут — в плоской зоне флаттена тюрьмы (рельеф ровно 9.0):
  // потолок хода 5.3 держит ≥3.4 м «породы». Физика: пол хода —
  // оверрайд groundHeight (bridges.ts), пули/болты/ракеты/LOS
  // ботов — исключение «пустоты» inTunnelVoid (game.ts/bots.ts).
  // ============================================================
  {
    const pr34 = towns.find(t => t.kind === 'prison')
    if (pr34) {
      const T = TUNNEL
      const TX = T.x, F = T.floorY                       // -64 / 3.0
      const hx = T.clearW / 2                             // 0.95
      const wallT = 0.2
      const gy = PRISON.baseH                             // 9.0
      // материалы: земля, тёмная обшивка, крепь, затоптанный трап
      const dirtFloorMat = lam(0x4a3e2e)
      const dirtCeilMat = lam(0x33291f)
      const lagMat = lam(0x453426)                        // штрипсы обшивки
      const beamMat = lam(0x5c4530)                       // крепь-рамы
      const rungMat = lam(0x6b5238)                       // трап-полупалубка
      const lidMat = lam(0x4f4a3a)
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xffc878 })
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xffc078, transparent: true, opacity: 0.1,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
      const netMat = new THREE.MeshBasicMaterial({
        color: 0x39462e, transparent: true, opacity: 0.35, side: THREE.FrontSide,
      })
      void netMat
      const bushMat = lam(0x2f4426)
      const rockMat = lam(0x6e6a5f)
      // «провал» люка: непрозрачная почти-чёрная плоскость НА 3 см
      // ВЫШЕ мембраны рельефа (в плоской зоне флаттена мембрана ровно
      // 9.0 — глазку не за что зацепиться): снаружи шахта читается
      // как чёрный лаз в землю; игрок заходит в неё и «проваливается»
      // (физика — ступени под плоскостью); изнутри плоскость culled
      // (FrontSide, вверх) — с трапа видно небо. Классический трюк
      // «чёрной дыры» для люков в heightfield-мирах
      const pitMat = new THREE.MeshBasicMaterial({ color: 0x0a0806 })

      // ---------- шахта-колодец (вход/выход) ----------
      // mouthSide: +1 — устье хода в ЮЖНОЙ стенке (вход, ход на юг),
      //            -1 — устье в СЕВЕРНОЙ стенке (выход, подъём на юг)
      const buildShaft = (cz: number, mouthSide: 1 | -1) => {
        const zN = cz - T.shaftHalfZ, zS = cz + T.shaftHalfZ   // 639.3..643.7
        // боковые стенки (запад/восток) — непрерывны со стенами хода
        for (const sx of [-(hx + wallT / 2), hx + wallT / 2]) {
          const wall = new THREE.Mesh(boxGeo, lagMat)
          wall.scale.set(wallT, gy + 0.15 - (F - 0.05), T.shaftHalfZ * 2)
          wall.position.set(TX + sx, (F - 0.05 + gy + 0.15) / 2, cz)
          staticRoot.add(wall)
          colliders.push({ kind: 'box', cx: TX + sx, cz: cz, y0: F - 0.05, y1: gy + 0.15, hx: wallT / 2, hz: T.shaftHalfZ })
        }
        // сплошная торцевая стенка (вход — север, выход — юг)
        {
          const solidZ = mouthSide === 1 ? zN - wallT / 2 : zS + wallT / 2
          const wall = new THREE.Mesh(boxGeo, lagMat)
          wall.scale.set(T.clearW + wallT * 2, gy + 0.15 - (F - 0.05), wallT)
          wall.position.set(TX, (F - 0.05 + gy + 0.15) / 2, solidZ)
          staticRoot.add(wall)
          colliders.push({ kind: 'box', cx: TX, cz: solidZ, y0: F - 0.05, y1: gy + 0.15, hx: hx + wallT, hz: wallT / 2 })
        }
        // торцевая стенка С устьем хода (1.9×2.3): перемычка над устьем
        {
          const mouthZ = mouthSide === 1 ? zS + wallT / 2 : zN - wallT / 2
          const lint = new THREE.Mesh(boxGeo, beamMat)
          lint.scale.set(T.clearW + wallT * 2, gy + 0.15 - (F + T.ceilClear), wallT)
          lint.position.set(TX, (F + T.ceilClear + gy + 0.15) / 2, mouthZ)
          staticRoot.add(lint)
          colliders.push({ kind: 'box', cx: TX, cz: mouthZ, y0: F + T.ceilClear, y1: gy + 0.15, hx: hx + wallT, hz: wallT / 2 })
        }
        // пол шахты (визуальный, физика пола — из groundHeight)
        {
          const fl = new THREE.Mesh(boxGeo, dirtFloorMat)
          fl.scale.set(T.clearW + wallT * 2, 0.12, T.shaftHalfZ * 2)
          fl.position.set(TX, F - 0.06, cz)
          fl.receiveShadow = hi
          staticRoot.add(fl)
        }
        // «чёрный лаз»: перекрывает мембрану рельефа сверху — по
        // габариту ВНУТРЕННЕГО проёма (кромки заправлены под полосы
        // настила: полосы стоят на видимой земле, лаз — без швов)
        {
          const pit = new THREE.Mesh(
            new THREE.PlaneGeometry(T.clearW, T.shaftHalfZ * 2 - 0.2),
            pitMat,
          )
          pit.rotation.x = -Math.PI / 2
          pit.position.set(TX, gy + 0.03, cz)
          staticRoot.add(pit)
        }
        // трап-полупалубка: 11 ступеней 0.55×0.386 (55°), верх — вровень
        // с землёй. Оба трапа идут от СЕВЕРНОЙ грани (внутр. стенка
        // шахты): 11×0.3864 = 4.25 — ступени в проекции сверху закрывают
        // ВЕСЬ проём настила — мембрана рельефа не просвечивает (VLM-фикс:
        // при шаге 0.30 у южной кромки оставалась полоса «травы в люке»).
        // ВХОД: спуск на юг (верх у северной кромки); ВЫХОД: зеркало по
        // Y — нижняя ступень у устья (3.5), верх у южного настила (9.0) —
        // сквозное движение «на юг» без разворотов
        for (let i = 0; i < T.rungs; i++) {
          const ry = mouthSide === 1 ? gy - i * T.rise : F + 0.5 + i * T.rise
          const rz = cz - T.shaftHalfZ + (i + 0.5) * T.run
          const rung = new THREE.Mesh(boxGeo, rungMat)
          rung.scale.set(T.clearW, 0.11, T.run)
          rung.position.set(TX, ry - 0.055, rz)
          rung.castShadow = hi
          staticRoot.add(rung)
          colliders.push({ kind: 'box', cx: TX, cz: rz, y0: ry - T.rise, y1: ry, hx: hx, hz: T.run / 2 })
        }
        // тетивы: 2 балки под трапом (у выхода — подъём на юг)
        {
          const len = Math.hypot(T.rungs * T.run, T.rungs * T.rise) + 0.4
          const midZ = cz - T.shaftHalfZ + (T.rungs * T.run) / 2
          const midY = mouthSide === 1 ? (gy + gy - T.rungs * T.rise) / 2 : (F + 0.5 + gy) / 2
          for (const sx of [-hx + 0.07, hx - 0.07]) {
            const str = new THREE.Mesh(boxGeo, beamMat)
            str.scale.set(0.1, len, 0.09)
            str.position.set(TX + sx, midY, midZ)
            str.rotation.x = mouthSide === 1 ? -Math.atan2(T.rise, T.run) : Math.atan2(T.rise, T.run)
            staticRoot.add(str)
          }
        }
        // настил-колодец вокруг отверстия (top 9.15) — «пожарный
        // погреб»: 4 полосы. Полосы ШИРОКИ (0.55/0.6): заходят за
        // кромки чистой зоны — щелей-провалов между трапом и
        // настилом нет ни у входа, ни у выхода
        for (const [sx, sz, w, d] of [
          [-(hx + 0.275), 0, 0.55, T.shaftHalfZ * 2 + 0.5],
          [hx + 0.275, 0, 0.55, T.shaftHalfZ * 2 + 0.5],
          [0, -(T.shaftHalfZ + 0.15), T.clearW + wallT + 1.0, 0.6],
          [0, T.shaftHalfZ + 0.15, T.clearW + wallT + 1.0, 0.6],
        ] as [number, number, number, number][]) {
          const deck = new THREE.Mesh(boxGeo, rungMat)
          deck.scale.set(w, 0.15, d)
          deck.position.set(TX + sx, gy + 0.075, cz + sz)
          deck.castShadow = hi; deck.receiveShadow = hi
          staticRoot.add(deck)
          colliders.push({ kind: 'box', cx: TX + sx, cz: cz + sz, y0: gy, y1: gy + 0.15, hx: w / 2, hz: d / 2 })
        }
      }

      // ---------- ВХОДНАЯ ШАХТА (двор, за корпусом камер) ----------
      buildShaft(T.inZ, 1)
      {
        // крышка-щит: СДВИНУТА и лежит ПЛАТНО на земле севернее
        // настила («ход уже раскопан — щит откинут в сторону»);
        // сверху — пара досок-подпорок. Всё без наклона — ничего
        // не врезается в рельеф (VLM-фикс)
        const lid = new THREE.Mesh(boxGeo, lidMat)
        lid.scale.set(T.clearW, 0.1, T.shaftHalfZ * 2 - 0.3)
        lid.position.set(TX, gy + 0.06, T.inZ - T.shaftHalfZ - 1.15)
        lid.rotation.x = -0.04
        lid.castShadow = hi
        staticRoot.add(lid)
        for (const [dx, dz] of [[-0.55, -2.6], [0.6, -2.2]] as [number, number][]) {
          const plank = new THREE.Mesh(boxGeo, beamMat)
          plank.scale.set(0.16, 0.07, 1.9)
          plank.position.set(TX + dx, gy + 0.05, T.inZ + dz)
          plank.rotation.y = 0.3 * (dx < 0 ? 1 : -1)
          staticRoot.add(plank)
        }
      }

      // ---------- ХОД: 12 секций по ~3.5 м (крепь через секцию) ----------
      {
        const z0 = T.tubeZ0, z1 = T.tubeZ1
        const nSeg = 12
        const segLen = (z1 - z0) / nSeg
        for (let s = 0; s < nSeg; s++) {
          const sz = z0 + (s + 0.5) * segLen
          // пол (визуальный верх = отметке пола физики 3.0)
          {
            const fl = new THREE.Mesh(boxGeo, dirtFloorMat)
            fl.scale.set(T.clearW + wallT * 2, 0.12, segLen)
            fl.position.set(TX, F - 0.06, sz)
            fl.receiveShadow = hi
            staticRoot.add(fl)
          }
          // потолок (коллайдер: пули/прыжки не проходят)
          {
            const ce = new THREE.Mesh(boxGeo, dirtCeilMat)
            ce.scale.set(T.clearW + wallT * 2, 0.2, segLen)
            ce.position.set(TX, F + T.ceilClear + 0.1, sz)
            staticRoot.add(ce)
            colliders.push({ kind: 'box', cx: TX, cz: sz, y0: F + T.ceilClear, y1: F + T.ceilClear + 0.2, hx: hx + wallT, hz: segLen / 2 })
          }
          // обшивка стен (запад/восток)
          for (const sx of [-(hx + wallT / 2), hx + wallT / 2]) {
            const wall = new THREE.Mesh(boxGeo, lagMat)
            wall.scale.set(wallT, T.ceilClear + 0.1, segLen)
            wall.position.set(TX + sx, F + (T.ceilClear + 0.1) / 2 - 0.05, sz)
            staticRoot.add(wall)
            colliders.push({ kind: 'box', cx: TX + sx, cz: sz, y0: F - 0.05, y1: F + T.ceilClear + 0.05, hx: wallT / 2, hz: segLen / 2 })
          }
          // крепь-рама через секцию: 2 стойки + верхняк (припасает
          // проход до ~1.56 м — как настоящая лесная крепь)
          if (s % 2 === 1) {
            for (const sx of [-hx + 0.08, hx - 0.08]) {
              const post = new THREE.Mesh(boxGeo, beamMat)
              post.scale.set(0.15, T.ceilClear - 0.05, 0.15)
              post.position.set(TX + sx, F + (T.ceilClear - 0.05) / 2, sz)
              post.castShadow = hi
              staticRoot.add(post)
              colliders.push({ kind: 'box', cx: TX + sx, cz: sz, y0: F, y1: F + T.ceilClear - 0.05, hx: 0.075, hz: 0.075 })
            }
            const cap = new THREE.Mesh(boxGeo, beamMat)
            cap.scale.set(T.clearW, 0.16, 0.16)
            cap.position.set(TX, F + T.ceilClear - 0.08, sz)
            cap.castShadow = hi
            staticRoot.add(cap)
          }
        }
        // -------- реквизит хода --------
        {
          // тачка землекопов (к югу от входа, у стены)
          const wz = 652
          const tray = new THREE.Mesh(boxGeo, beamMat)
          tray.scale.set(0.62, 0.26, 0.95)
          tray.position.set(TX + 0.35, F + 0.2, wz)
          tray.rotation.x = 0.06
          tray.castShadow = hi
          staticRoot.add(tray)
          colliders.push({ kind: 'box', cx: TX + 0.35, cz: wz, y0: F, y1: F + 0.34, hx: 0.31, hz: 0.5 })
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 10), lidMat)
          wheel.rotation.z = Math.PI / 2
          wheel.position.set(TX + 0.35, F + 0.16, wz - 0.6)
          staticRoot.add(wheel)
          // ножки-упоры тачки (днище не «парит» — VLM-фикс)
          for (const [lx, lz] of [[-0.22, 0.42], [0.22, 0.42], [-0.22, -0.35], [0.22, -0.35]] as [number, number][]) {
            const leg = new THREE.Mesh(boxGeo, beamMat)
            leg.scale.set(0.05, 0.14, 0.05)
            leg.position.set(TX + 0.35 + lx, F + 0.07, wz + lz)
            staticRoot.add(leg)
          }
          const handle = new THREE.Mesh(boxGeo, beamMat)
          handle.scale.set(0.05, 0.05, 0.8)
          handle.position.set(TX + 0.35, F + 0.42, wz + 0.85)
          handle.rotation.x = 0.45
          staticRoot.add(handle)
          // горка отборной земли из тачки
          const pile = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), dirtCeilMat)
          pile.scale.set(1.4, 0.5, 1.0)
          pile.position.set(TX + 0.2, F + 0.1, wz + 1.5)
          staticRoot.add(pile)
          // стопка досок у стены (середина хода)
          for (let b = 0; b < 4; b++) {
            const board = new THREE.Mesh(boxGeo, beamMat)
            board.scale.set(0.24, 0.06, 2.2)
            board.position.set(TX - 0.62, F + 0.1 + b * 0.07, 664 + b * 0.16)
            board.rotation.y = 0.12 * (b % 2 ? 1 : -1)
            board.castShadow = hi
            staticRoot.add(board)
          }
          colliders.push({ kind: 'box', cx: TX - 0.62, cz: 664.2, y0: F, y1: F + 0.4, hx: 0.14, hz: 1.2 })
          // ведро у крепи
          const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.3, 8), lidMat)
          bucket.position.set(TX + 0.68, F + 0.15, 671)
          staticRoot.add(bucket)
        }
        // карбидовые лампы: у входа и у схрона (тёплые, тусклые)
        for (const [lz, side] of [[645.2, -1], [684.2, -1]] as [number, number][]) {
          const lamp = new THREE.Mesh(boxGeo, lampMat)
          lamp.scale.set(0.13, 0.2, 0.13)
          lamp.position.set(TX + side * (hx - 0.02), F + 1.5, lz)
          staticRoot.add(lamp)
          // кронштейн к обшивке (лампа не «висит» — VLM-фикс)
          const arm = new THREE.Mesh(boxGeo, beamMat)
          arm.scale.set(0.16, 0.05, 0.05)
          arm.position.set(TX + side * (hx - 0.12), F + 1.52, lz)
          staticRoot.add(arm)
          const hook = new THREE.Mesh(boxGeo, beamMat)
          hook.scale.set(0.05, 0.16, 0.05)
          hook.position.set(TX + side * (hx + 0.06), F + 1.44, lz)
          staticRoot.add(hook)
          const glow = new THREE.Mesh(new THREE.CircleGeometry(1.7, 14), glowMat)
          glow.rotation.x = -Math.PI / 2
          glow.position.set(TX, F + 0.02, lz)
          staticRoot.add(glow)
        }
      }

      // ---------- ВЫХОДНОЙ КОЛОДЕЦ + МАСКИРОВКА ----------
      buildShaft(T.outZ, -1)
      {
        const cz = T.outZ
        // схрон беглых: ящик под лестницей (арбалет + болты + медпак)
        const crate = new THREE.Mesh(boxGeo, beamMat)
        crate.scale.set(0.95, 0.55, 0.65)
        crate.position.set(TX - 0.5, F + 0.28, cz + 0.9)
        crate.castShadow = hi
        staticRoot.add(crate)
        colliders.push({ kind: 'box', cx: TX - 0.5, cz: cz + 0.9, y0: F, y1: F + 0.56, hx: 0.475, hz: 0.325 })
        const crate2 = new THREE.Mesh(boxGeo, beamMat)
        crate2.scale.set(0.55, 0.4, 0.5)
        crate2.position.set(TX - 0.5, F + 0.75, cz + 0.85)
        crate2.rotation.y = 0.3
        staticRoot.add(crate2)
        lootSpots.push({ x: TX - 0.5, z: cz + 0.9, y: F + 0.62, tier: 'military', inside: true, guaranteed: true, forceId: 'crossbow' })
        lootSpots.push({ x: TX + 0.55, z: cz + 0.6, y: F + 0.35, tier: 'military', inside: true, guaranteed: true, forceId: 'bolt' })
        lootSpots.push({ x: TX - 0.5, z: cz + 1.6, y: F + 0.62, tier: 'military', inside: true, guaranteed: true, forceId: 'medkit' })
        // v38 «СОВА»: ночная оптика в комплекте побега — ИТК-9 выдают
        // фонарь конвою, беглецы берут пассивную оптику (не демаскирует)
        lootSpots.push({ x: TX + 0.55, z: cz + 1.6, y: F + 0.62, tier: 'military', inside: true, guaranteed: true, forceId: 'pnv' })
        lootSpots.push({ x: TX + 0.55, z: cz + 1.6, y: F + 0.35, tier: 'military', inside: true, guaranteed: true })
        // лут в нише середины хода (припасы землекопов)
        lootSpots.push({ x: TX - 0.55, z: 664.2, y: F + 0.42, tier: 'mid', inside: true, guaranteed: true })
        // выход прикрыт: ЩИТ сдвинут и лежит на земле к югу от
        // колодца + кусты/камни (полупрозрачная масксеть убрана
        // после VLM-дефектовки: полупрозрачное полотно + кусты
        // давали нечитаемые пересечения на любом ракурсе)
        {
          const lid = new THREE.Mesh(boxGeo, lidMat)
          lid.scale.set(T.clearW, 0.1, T.shaftHalfZ * 2 - 0.3)
          lid.position.set(TX, gy + 0.06, cz + T.shaftHalfZ + 1.15)
          lid.rotation.x = -0.04
          lid.castShadow = hi
          staticRoot.add(lid)
        }
        // кусты и камни вокруг выхода — НЕ ЗАДЕВАЮТ настил
        // (|смещение| ≥ 2.9: габарит куста не достаёт до полос
        // и с ракурса камеры не «налезает» на настил)
        for (const [dx, dz, r] of [
          [-2.9, -2.1, 0.75], [3.0, -1.8, 0.9], [-3.6, 3.4, 0.7], [3.4, 3.0, 0.7], [0.1, 4.0, 0.8],
        ] as [number, number, number][]) {
          const bush = new THREE.Group()
          for (let k = 0; k < 3; k++) {
            const blob = new THREE.Mesh(new THREE.SphereGeometry(r * (0.55 + k * 0.18), 7, 5), bushMat)
            blob.position.set((k - 1) * r * 0.5, (r * 0.42 + k * 0.16) * 0.82, (k % 2 ? 0.3 : -0.3) * r)
            blob.castShadow = hi
            bush.add(blob)
          }
          bush.position.set(TX + dx, gy + 0.12, cz + dz)
          staticRoot.add(bush)
        }
        for (const [dx, dz, s] of [[-3.6, 0.6, 0.5], [3.5, -0.5, 0.38]] as [number, number, number][]) {
          const rock = new THREE.Mesh(new THREE.SphereGeometry(s, 6, 4), rockMat)
          rock.scale.y = 0.55
          rock.position.set(TX + dx, gy + 0.05, cz + dz)
          rock.castShadow = hi
          staticRoot.add(rock)
        }
      }
    }
  }

  // ============================================================
  // ============================================================
  // v39 «ПРЯМОТА»: БАШНЯ «АРТЕЗИАН» — водонапорная башня на холме
  // над восточной бухтой. Замена снесённой по репорту игрока
  // церкви «Никольской» (v32: двери/геометрия не нравились):
  // кирпичный ствол 5×5×11 с арочным входом с юга и трубным
  // стояком внутри, бак с шатровым верхом и флюгером, обходная
  // ГАЛЕРЕЯ 8.6×8.6 с перилами — снайперская точка с военным
  // схроном (преемник тайника звонаря), наружная лестница
  // 35 ступеней вдоль восточной стены. Грунтовая тропа к Луговому
  // осталась (ARTESIAN_PATH). Всё вручную (kind 'watertower' —
  // skip в циклах пропсов/бочек).
  // ============================================================
  {
    const ch = towns.find(t => t.kind === 'watertower')
    if (ch) {
      const gy = WATERTOWER.baseH
      const P = (dx: number, dz: number) => [WATERTOWER.x + dx, WATERTOWER.z + dz] as [number, number]
      // материалы: кирпич (2 тона — чередование стен), бетон, сталь,
      // кровля-шатёр, дерево
      const brickMat = lam(0x8a5f47)
      const brickMat2 = lam(0x7d5640)
      const concMat = lam(0x8f8b84)
      const steelMat = lam(0x9aa0a6)
      const roofMat = lam(0x51554f)
      const woodMat = lam(0x6e5236)
      const darkMat = new THREE.MeshBasicMaterial({ color: 0x241f1a })
      const W = WATERTOWER.sW, D = WATERTOWER.sD, H = WATERTOWER.sH, T = WATERTOWER.wallT
      const [tx, tz] = P(0, 0)

      // ---- ФУНДАМЕНТ-плита (посадка башни в холм без щелей) ----
      {
        const f = new THREE.Mesh(boxGeo, concMat)
        f.scale.set(W + 1.8, 0.5, D + 1.8)
        f.position.set(tx, gy + 0.25, tz)
        f.castShadow = hi; f.receiveShadow = hi
        staticRoot.add(f)
      }

      // ---- СТВОЛ: 4 стены, юг — арочный вход (проверенный паттерн
      // buildHouse: два сегмента + перемычка + наличники + порог) ----
      {
        const dW = WATERTOWER.doorW, dH = WATERTOWER.doorH
        const sides = [
          { dx: 0, dz: -D / 2, sx: W, sz: T }, // север
          { dx: W / 2, dz: 0, sx: T, sz: D },  // восток
          { dx: 0, dz: D / 2, sx: W, sz: T },  // юг — вход
          { dx: -W / 2, dz: 0, sx: T, sz: D }, // запад
        ]
        sides.forEach((sd, idx) => {
          const wx = tx + sd.dx, wz = tz + sd.dz
          const mat = idx % 2 === 0 ? brickMat : brickMat2
          if (idx === 2) {
            const segW = (sd.sx - dW) / 2
            addWall(wx - (dW / 2 + segW / 2), gy + H / 2, wz, segW, H, T, 0, mat)
            addWall(wx + (dW / 2 + segW / 2), gy + H / 2, wz, segW, H, T, 0, mat)
            addWall(wx, gy + (dH + H) / 2, wz, dW, H - dH, T, 0, mat)
            // наличники проёма
            addTrim(wx - (dW / 2 + 0.11), gy + dH / 2, wz, 0.22, dH, T + 0.16)
            addTrim(wx + (dW / 2 + 0.11), gy + dH / 2, wz, 0.22, dH, T + 0.16)
            addTrim(wx, gy + dH + 0.1, wz, dW + 0.44, 0.2, T + 0.16)
            // порог-ступень снаружи (юг)
            const oz = wz + (T / 2 + 0.5)
            const step = new THREE.Mesh(boxGeo, concMat)
            step.scale.set(dW + 0.6, 0.18, 1.0)
            step.position.set(wx, gy + 0.09, oz)
            step.castShadow = hi; step.receiveShadow = hi
            staticRoot.add(step)
            colliders.push({ kind: 'box', cx: wx, cz: oz, y0: gy, y1: gy + 0.18, hx: (dW + 0.6) / 2, hz: 0.5 })
            // тёмная глубина проёма
            const back = new THREE.Mesh(boxGeo, darkMat)
            back.scale.set(dW - 0.04, dH - 0.04, 0.06)
            back.position.set(wx, gy + dH / 2, wz)
            staticRoot.add(back)
          } else {
            addWall(wx, gy + H / 2, wz, sd.sx, H, sd.sz, 0, mat)
          }
        })
        // бетонный пол внутри ствола
        const fl = new THREE.Mesh(boxGeo, concMat)
        fl.scale.set(W - 2 * T + 0.1, 0.1, D - 2 * T + 0.1)
        fl.position.set(tx, gy + 0.05, tz)
        fl.receiveShadow = hi
        staticRoot.add(fl)
        // карниз-пояс ствола (визуальный венец под перекрытием)
        const belt = new THREE.Mesh(boxGeo, concMat)
        belt.scale.set(W + 0.5, 0.34, D + 0.5)
        belt.position.set(tx, gy + H - 0.45, tz)
        belt.castShadow = hi
        staticRoot.add(belt)
      }

      // ---- ТРУБНЫЙ СТОЯК внутри ствола + фланцы ----
      {
        const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, H, 10), steelMat)
        riser.position.set(tx, gy + H / 2, tz)
        riser.castShadow = hi
        staticRoot.add(riser)
        colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: gy, y1: gy + H, r: 0.55 })
        for (const fy2 of [gy + 2.2, gy + 8.2]) {
          const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 10), roofMat)
          flange.position.set(tx, fy2, tz)
          staticRoot.add(flange)
        }
      }

      // ---- ПЕРЕКРЫТИЕ + ГАЛЕРЕЯ-обход (плита 8.6×8.6 с перилами) ----
      {
        const gHalf = WATERTOWER.gHalf
        const platY = gy + H
        const plat = new THREE.Mesh(boxGeo, concMat)
        plat.scale.set(gHalf * 2, 0.4, gHalf * 2)
        plat.position.set(tx, platY + 0.2, tz)
        plat.castShadow = hi; plat.receiveShadow = hi
        staticRoot.add(plat)
        colliders.push({ kind: 'box', cx: tx, cz: tz, y0: platY, y1: platY + 0.4, hx: gHalf, hz: gHalf })
        // перила: север/запад/восток сплошные; юг — проём у
        // восточного угла (под приход маршевой лестницы)
        const railSides: [number, number, number, number][] = [
          [0, -gHalf, gHalf * 2, 0.1],
          [-gHalf, 0, 0.1, gHalf * 2],
          [gHalf, 0, 0.1, gHalf * 2],
          [-0.8, gHalf, 7.0, 0.1],
        ]
        for (const [px, pz, pw, pd] of railSides) {
          for (const [ry, rh] of [[0.95, 0.1], [0.55, 0.08]] as [number, number][]) {
            const rail = new THREE.Mesh(boxGeo, woodMat)
            rail.scale.set(pw, rh, pd)
            rail.position.set(tx + px, platY + 0.4 + ry, tz + pz)
            staticRoot.add(rail)
          }
          colliders.push({ kind: 'box', cx: tx + px, cz: tz + pz, y0: platY + 0.4, y1: platY + 1.4, hx: pw / 2, hz: pd / 2 })
        }
        // столбики перил
        for (const [px, pz] of [[-gHalf, -gHalf], [gHalf, -gHalf], [-gHalf, gHalf], [gHalf, gHalf], [0, -gHalf], [-gHalf, 0], [gHalf, 0], [-4.0, gHalf], [2.7, gHalf]] as [number, number][]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 6), woodMat)
          post.position.set(tx + px, platY + 0.9, tz + pz)
          staticRoot.add(post)
        }
      }

      // ---- БАК + шатёр + шпиль с флюгером ----
      {
        const tankR = WATERTOWER.tankR, tankH = WATERTOWER.tankH
        const bY = gy + H + 0.4
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(tankR, tankR, tankH, 14), steelMat)
        tank.position.set(tx, bY + tankH / 2, tz)
        tank.castShadow = hi
        staticRoot.add(tank)
        colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: bY, y1: bY + tankH, r: tankR + 0.05 })
        // обручи-хомуты
        for (const hy of [bY + tankH * 0.3, bY + tankH * 0.75]) {
          const hoop = new THREE.Mesh(new THREE.TorusGeometry(tankR + 0.03, 0.05, 6, 18), roofMat)
          hoop.rotation.x = Math.PI / 2
          hoop.position.set(tx, hy, tz)
          staticRoot.add(hoop)
        }
        // люк-оконце бака (визуал)
        const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 10), darkMat)
        hatch.rotation.z = Math.PI / 2
        hatch.position.set(tx + tankR - 0.18, bY + tankH - 0.55, tz)
        staticRoot.add(hatch)
        // шатёр
        const roof = new THREE.Mesh(new THREE.ConeGeometry(WATERTOWER.roofR, WATERTOWER.roofH, 14), roofMat)
        roof.position.set(tx, bY + tankH + WATERTOWER.roofH / 2, tz)
        roof.castShadow = hi
        staticRoot.add(roof)
        // шпиль + флюгер-стрелка
        const spikeY = bY + tankH + WATERTOWER.roofH
        const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, WATERTOWER.spireH, 6), roofMat)
        spike.position.set(tx, spikeY + WATERTOWER.spireH / 2, tz)
        staticRoot.add(spike)
        const vane = new THREE.Mesh(boxGeo, roofMat)
        vane.scale.set(0.72, 0.09, 0.16)
        vane.position.set(tx + 0.3, spikeY + WATERTOWER.spireH - 0.12, tz)
        staticRoot.add(vane)
        const vane2 = new THREE.Mesh(boxGeo, roofMat)
        vane2.scale.set(0.16, 0.09, 0.5)
        vane2.position.set(tx - 0.3, spikeY + WATERTOWER.spireH - 0.12, tz)
        staticRoot.add(vane2)
      }

      // ---- ЛЕСТНИЦА: марш 35 ступеней вдоль восточной стены
      // (подъём с юга, верх — у проёма перил галереи) ----
      addStairs(tx + 3.4, tz + 22.0, gy, 35, 'n')

      // ---- ЛУТ: галерея-схрон (преемник тайника звонаря) + ствол ----
      lootSpots.push({ x: tx - 3.2, z: tz - 3.2, y: gy + H + 0.75, tier: 'military', inside: false, guaranteed: true })
      lootSpots.push({ x: tx + 2.8, z: tz - 2.6, y: gy + H + 0.75, tier: 'military', inside: false })
      lootSpots.push({ x: tx - 2.9, z: tz + 2.4, y: gy + H + 0.75, tier: 'mid', inside: false })
      lootSpots.push({ x: tx + 1.3, z: tz + 1.3, y: gy + 0.3, tier: 'mid', inside: true })
      lootSpots.push({ x: tx - 1.2, z: tz - 1.0, y: gy + 0.3, tier: 'common', inside: true })
      lootSpots.push({ x: tx + 1.5, z: tz + 6.5, y: gy + 0.25, tier: 'common', inside: false })

      // ---- ТАБЛИЧКА у входа (атлас знаков) ----
      {
        const [sx, sz] = P(2.2, 8.4)
        const sy = terrainHeight(sx, sz)
        const g = new THREE.Group()
        g.position.set(sx, sy + 0.1, sz)
        g.rotation.y = 0.15
        for (const px of [-1.05, 1.05]) {
          const pole = new THREE.Mesh(signPoleGeo, signPoleMat)
          pole.position.set(px, 1.3, 0)
          pole.castShadow = hi
          g.add(pole)
        }
        const panel = textPanel(2.3, 1.3, (gc, w, h) => {
          gc.fillStyle = '#15508a'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#ffe066'
          gc.lineWidth = 6
          gc.strokeRect(8, 8, w - 16, h - 16)
          gc.fillStyle = '#ffffff'
          gc.font = 'bold 26px Arial'
          gc.textAlign = 'center'
          gc.fillText('БАШНЯ «АРТЕЗИАН»', w / 2, 40)
          gc.font = 'bold 18px Arial'
          gc.fillStyle = '#ffe066'
          gc.fillText('ВОДОНАПОРНАЯ · 1927', w / 2, 70)
          gc.fillStyle = '#dfe8df'
          gc.font = '13px Arial'
          gc.fillText('ГАЛЕРЕЯ 11 М · СХРОН НАВЕРХУ', w / 2, h - 22)
        })
        panel.position.set(0, 2.0, 0.05)
        g.add(panel)
        staticRoot.add(g)
        colliders.push({ kind: 'cylinder', cx: sx, cz: sz, y0: sy, y1: sy + 2.6, r: 0.13 })
      }

      // ---- ГРУНТОВАЯ ТРОПА: башня → Луговое (по сухому склону) ----
      {
        const dirtMat2 = lam(0x77664c)
        const dirtGeo2 = new THREE.PlaneGeometry(1, 1)
        dirtGeo2.rotateX(-Math.PI / 2)
        const path: [number, number][] = [...ARTESIAN_PATH]
        for (let s = 0; s < path.length - 1; s++) {
          const [ax, az] = path[s], [bx2, bz2] = path[s + 1]
          const segLen = Math.hypot(bx2 - ax, bz2 - az)
          const steps = Math.ceil(segLen / 4)
          for (let i = 0; i < steps; i++) {
            const x0 = ax + (bx2 - ax) * i / steps, z0 = az + (bz2 - az) * i / steps
            const x1 = ax + (bx2 - ax) * (i + 1) / steps, z1 = az + (bz2 - az) * (i + 1) / steps
            const yA = terrainHeight(x0, z0) + 0.22
            const yB = terrainHeight(x1, z1) + 0.22
            const len = Math.hypot(x1 - x0, z1 - z0)
            const plate = new THREE.Mesh(dirtGeo2, dirtMat2)
            plate.scale.set(4.6, 1, len + 0.6)
            plate.rotation.order = 'YXZ'
            plate.rotation.y = Math.atan2(x1 - x0, z1 - z0)
            plate.rotation.x = -Math.atan2(yB - yA, len)
            plate.position.set((x0 + x1) / 2, (yA + yB) / 2, (z0 + z1) / 2)
            plate.receiveShadow = hi
            staticRoot.add(plate)
          }
        }
        // щит посёлка у начала тропы («ЛУГОВОЕ 1»)
        {
          const [sx, sz] = P(-9, 3.4)
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), lam(0x4a4a4a))
          post.position.set(sx, terrainHeight(sx, sz) + 0.8, sz)
          staticRoot.add(post)
          const board = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.5), new THREE.MeshLambertMaterial({ color: 0x2e5a2e }))
          board.position.set(sx, terrainHeight(sx, sz) + 1.45, sz)
          board.rotation.y = Math.PI / 2
          staticRoot.add(board)
        }
      }
    }
  }

  // ---------- Деревья (инстансинг: ели + лиственные) ----------
  const coniferCount = ultra ? 1050 : hi ? 850 : 480
  const decidCount = ultra ? 470 : hi ? 380 : 200
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.4, 4.2, 5)
  const crownGeo = new THREE.ConeGeometry(2.4, 6, 6)
  const trunkGeo2 = new THREE.CylinderGeometry(0.3, 0.42, 3.6, 5)
  const crownGeo2 = new THREE.SphereGeometry(2.5, 7, 6)
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f })
  const crownMat = new THREE.MeshLambertMaterial({ color: 0x3d5c2e })
  const crownMat2 = new THREE.MeshLambertMaterial({ color: 0x4e6b34 })
  const m4 = new THREE.Matrix4()

  function onRoadOrTown(x: number, z: number, pad: number): boolean {
    for (const t of towns) {
      if (Math.hypot(x - t.x, z - t.z) < t.radius + pad) return true
    }
    // v24 «ГЛУБИНА»: котлован чист от деревьев/валунов — порода
    if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + pad + 4) return true
    // v26 «СОСНА»: берег санатория — парадная лестница, променад-
    // полка, пляж и пирс ухожены (за кругом города, но курортная
    // зона): без этого ёлки росли прямо на полке и у настила
    if (x > 176 && x < 226 && z > 176 && z < 214) return true
    // v28 «ВЫСОТА»: коридор канатной дороги и площадки станций
    if (onCableRoute(x, z, 9 + pad * 0.5)) return true
    for (const [ai, bi] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
      const abx = b.x - a.x, abz = b.z - a.z
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)) < 7) return true
    }
    // v17: ВПП и рулёжка аэродрома — чисто от деревьев
    if (onRunwayPad(x, z)) return true
    // v32 «БЛАГОВЕСТ»/v39: тропа к башне и ГРУНТОВКА карьера —
    // без ёлок и кустов посреди полотна
    for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
      const [ax, az] = ARTESIAN_PATH[s], [bx2, bz2] = ARTESIAN_PATH[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 5) return true
    }
    for (let s = 0; s < DIRT_ROAD_PTS.length - 1; s++) {
      const [ax, az] = DIRT_ROAD_PTS[s], [bx2, bz2] = DIRT_ROAD_PTS[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 7) return true
    }
    return false
  }

  /** v28 «ВЫСОТА»: точка в коридоре трассы канатки / на площадках станций */
  function onCableRoute(x: number, z: number, margin: number): boolean {
    const rx = x - CABLECAR.ax, rz = z - CABLECAR.az
    const s = rx * CABLE_UX + rz * CABLE_UZ
    if (s > -10 && s < CABLE_LEN + 10) {
      const p = Math.abs(-rx * CABLE_UZ + rz * CABLE_UX)
      if (p < margin) return true
    }
    if (Math.hypot(rx, rz) < CABLECAR.aPadR + 14) return true
    if (Math.hypot(x - CABLECAR.bx, z - CABLECAR.bz) < CABLECAR.bPadR + 14) return true
    return false
  }

  function placeTrees(count: number, trunkG: THREE.BufferGeometry, crownG: THREE.BufferGeometry, crownM: THREE.Material, trunkH: number, crownLift: number) {
    const trunks = new THREE.InstancedMesh(trunkG, trunkMat, count)
    const crowns = new THREE.InstancedMesh(crownG, crownM, count)
    const cCol = new THREE.Color()
    let placed = 0
    let guard = 0
    while (placed < count && guard < count * 8) {
      guard++
      const x = (Math.random() - 0.5) * MAP_SIZE * 0.92
      const z = (Math.random() - 0.5) * MAP_SIZE * 0.92
      const h = terrainHeight(x, z)
      if (h < 3 || h > 34) continue
      if (onRoadOrTown(x, z, 12)) continue
      // v41 «УЛИЦЫ»: ёлки не на «пятнах» хуторов — ровный двор без
      // деревьев сквозь дом/сарай (пятно накрывает и двор с сараем)
      let onHamletPad = false
      for (const p of HAMLET_PADS) {
        if (Math.abs(x - p.x) < p.hw + 2 && Math.abs(z - p.z) < p.hd + 2) { onHamletPad = true; break }
      }
      if (onHamletPad) continue
      const s = 0.8 + Math.random() * 0.6
      m4.makeScale(s, s, s).setPosition(x, h + trunkH * s / 2, z)
      trunks.setMatrixAt(placed, m4)
      m4.makeScale(s, s * (0.9 + Math.random() * 0.25), s).setPosition(x, h + trunkH * s + crownLift * s, z)
      crowns.setMatrixAt(placed, m4)
      colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: h, y1: h + 5, r: 0.45 * s + 0.15 })
      // вариация оттенка крон — лес не «пластиковый»
      cCol.setHSL(0.28 + (Math.random() - 0.5) * 0.05, 0.32, 0.62 + Math.random() * 0.36)
      crowns.setColorAt(placed, cCol)
      placed++
    }
    trunks.count = placed
    crowns.count = placed
    trunks.castShadow = hi
    crowns.castShadow = hi
    scene.add(trunks); scene.add(crowns)
  }
  placeTrees(coniferCount, trunkGeo, crownGeo, crownMat, 4.2, 1.6)
  placeTrees(decidCount, trunkGeo2, crownGeo2, crownMat2, 3.6, 1.4)

  // ---------- Кусты ----------
  // ФИКС «ПРОСВЕЧИВАНИЯ»: кусты и трава больше не спавнятся
  // внутри зданий — раньше они прорастали сквозь пол и стены.
  const bushCount = ultra ? 380 : hi ? 260 : 120
  const bushGeo = new THREE.SphereGeometry(1.05, 7, 5)
  const bushMat = new THREE.MeshLambertMaterial({ color: 0x3a5230 })
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount)
  const bushCol = new THREE.Color()
  let placedBush = 0
  let guard = 0
  outer_bush:
  while (placedBush < bushCount && guard < bushCount * 8) {
    guard++
    const x = (Math.random() - 0.5) * MAP_SIZE * 0.9
    const z = (Math.random() - 0.5) * MAP_SIZE * 0.9
    const h = terrainHeight(x, z)
    if (h < 2.5) continue
    if (overlapsBuilding(x, z, 2.5)) continue
    if (onRunwayPad(x, z)) continue   // v17: кусты не растут на ВПП
    // v24: в котловане кустов нет
    if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 12) continue
    // v28 «ВЫСОТА»: кусты не на площадках/коридоре канатки
    // (прорастали сквозь палубы станций и задевали кабины)
    if (onCableRoute(x, z, 6)) continue
    // v39: кусты не растут на АСФАЛЬТЕ трасс (прорастали сквозь
    // полотно — читалось как «разрыв дороги с травой») и на
    // ГРУНТОВКЕ карьера. v41 «УЛИЦЫ»: паддинг 5 → 8.5 — в выемках
    // Р-3/Р-4 бугры кромки выше полотна до 1.7 м: кусты на них
    // нависали над асфальтом (репорт: «трава над асфальтом»)
    if (onAnyRoad(x, z, 8.5)) continue
    // v30 «ВЕТЕР»: плато ветропарка выкошено (обслуживание ВЭУ —
    // кустарник под лопастями не растёт)
    if (Math.hypot(x - WINDFARM.x, z - WINDFARM.z) < 95) continue
    // v32/v39: двор башни ухожен, тропа вытоптана (кусты не растут
    // у ствола и на дорожном полотне)
    if (Math.hypot(x - WATERTOWER.x, z - WATERTOWER.z) < 12) continue
    for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
      const [ax, az] = ARTESIAN_PATH[s], [bx2, bz2] = ARTESIAN_PATH[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 4) continue outer_bush
    }
    const s = 0.7 + Math.random() * 0.9
    m4.makeScale(s, s * 0.65, s).setPosition(x, h + 0.55 * s, z)
    bushes.setMatrixAt(placedBush, m4)
    bushCol.setHSL(0.3 + (Math.random() - 0.5) * 0.06, 0.34, 0.6 + Math.random() * 0.4)
    bushes.setColorAt(placedBush, bushCol)
    placedBush++
  }
  bushes.count = placedBush
  scene.add(bushes)

  // ---------- Трава (только high/ultra; не сквозь полы домов) ----------
  if (hi) {
    const grassCount = ultra ? 2600 : 1400
    const grassGeo = new THREE.ConeGeometry(0.14, 0.5, 4)
    const grassMat = new THREE.MeshLambertMaterial({ color: 0x517043 })
    const grass = new THREE.InstancedMesh(grassGeo, grassMat, grassCount)
    const grassCol = new THREE.Color()
    let placedGrass = 0
    let gguard = 0
    while (placedGrass < grassCount && gguard < grassCount * 5) {
      gguard++
      const x = (Math.random() - 0.5) * MAP_SIZE * 0.9
      const z = (Math.random() - 0.5) * MAP_SIZE * 0.9
      const h = terrainHeight(x, z)
      if (h < 2.5 || h > 28) continue
      if (overlapsBuilding(x, z, 1.8)) continue
      if (onRunwayPad(x, z)) continue   // v17: трава не растёт на ВПП
      // v39: трава не растёт на ДОРОГАХ (асфальт + грунтовка) —
      // прорастала сквозь полотно, «разрывая» его. v41 «УЛИЦЫ»:
      // паддинг 4.5 → 8.5 (за границу дорожного бленда): в выемках
      // Р-3/Р-4 бугры кромки выше полотна до 1.7 м — трава у
      // обочины торчала НАД асфальтом (репорт: «трава над асфальтом»)
      if (onAnyRoad(x, z, 8.5)) continue
      // v24: в котловане травы нет
      if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 12) continue
      // v30 «ВЕТЕР»: трава не сквозь плиту мастерской/подстанции
      if (x > WINDFARM.shedX - 6.5 && x < WINDFARM.shedX + 6.5 && z > WINDFARM.shedZ - 4.5 && z < WINDFARM.shedZ + 4.5) continue
      if (Math.hypot(x - WINDFARM.subX, z - WINDFARM.subZ) < 6.5) continue
      // v31 «ЗАСОВ»: внутри периметра тюрьмы трава выкошена (бетон
      // плаца + грунтовые дорожки между корпусами)
      if (Math.abs(x - PRISON.x) < PRISON.halfX + 3 && Math.abs(z - PRISON.z) < PRISON.halfZ + 3) continue
      const s = 0.7 + Math.random() * 0.8
      m4.makeScale(s, s, s).setPosition(x, h + 0.25 * s, z)
      grass.setMatrixAt(placedGrass, m4)
      grassCol.setHSL(0.26 + (Math.random() - 0.5) * 0.07, 0.35, 0.62 + Math.random() * 0.38)
      grass.setColorAt(placedGrass, grassCol)
      placedGrass++
    }
    grass.count = placedGrass
    scene.add(grass)
  }

  // ---------- Камни ----------
  const rockCount = hi ? 150 : 85
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 0)
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x7d7d7d })
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount)
  let placedRocks = 0
  guard = 0
  while (placedRocks < rockCount && guard < rockCount * 8) {
    guard++
    const x = (Math.random() - 0.5) * MAP_SIZE * 0.95
    const z = (Math.random() - 0.5) * MAP_SIZE * 0.95
    const h = terrainHeight(x, z)
    if (h < 2.5) continue
    let inTown = false
    for (const t of towns) {
      if (Math.hypot(x - t.x, z - t.z) < t.radius) { inTown = true; break }
    }
    if (inTown) continue
    if (onRunwayPad(x, z)) continue   // v17: камни не на ВПП
    // v21 БАГФИКС «валун на трассе»: камни не проверяли дорогу —
    // прямо у съезда с Каменского моста попался валун r≈1.8 м:
    // машины разбивались об него на полном ходу. Теперь дороги чисты
    if (onRoadOrTown(x, z, 4)) continue
    const s = 0.7 + Math.random() * 1.8
    m4.makeScale(s, s * 0.7, s).setPosition(x, h + 0.4 * s, z)
    rocks.setMatrixAt(placedRocks, m4)
    if (s > 1.6) colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: h, y1: h + s, r: s * 0.9 })
    placedRocks++
  }
  rocks.count = placedRocks
  rocks.castShadow = hi
  scene.add(rocks)

  // ---------- Дополнительный лут вокруг ----------
  const extraSpots = 150
  let placedExtra = 0
  guard = 0
  while (placedExtra < extraSpots && guard < extraSpots * 10) {
    guard++
    const x = (Math.random() - 0.5) * MAP_SIZE * 0.9
    const z = (Math.random() - 0.5) * MAP_SIZE * 0.9
    const h = terrainHeight(x, z)
    if (h < 2.5) continue
    let inTown = false
    for (const t of towns) {
      if (Math.hypot(x - t.x, z - t.z) < t.radius + 10) { inTown = true; break }
    }
    if (inTown) continue
    lootSpots.push({ x, z, y: h + 0.25, tier: 'common', inside: false })
    placedExtra++
  }

  // ---------- Сетка коллайдеров ----------
  buildColliderGrid(colliders)
  colliders.length = 0 // v11: массив больше не нужен — сетка построена

  // ---------- СКЛЕЙКА СТАТИКИ (главная оптимизация ФПС) ----------
  // Тысячи отдельных мешей мира → десятки слитых по материалу и
  // чанку 320×320 м. Frustum culling работает по чанкам.
  const staticMeshes = bakeStaticRoot(staticRoot, scene)

  // ---------- Карта (миникарта изображение) ----------
  const minimapImage = renderMinimap(512)

  // v42 «ПЕРЕСМОТР»: взрывчатые бочки — финальный фильтр «не на
  // полотне»: жёлоб 4480 не проверял дороги вообще, ручные пуши
  // (мастерская Ветропарка) тоже; фильтр в одном месте ловит всех
  const barrelSpotsFinal = barrelSpots.filter(s => !onAnyRoad(s.x, s.z, 4.3))

  return { colliders, lootSpots, towns, barrelSpots: barrelSpotsFinal, minimapImage, terrainMesh, waterMesh, waterUniforms, skyMesh, sunGroup, skyUniforms, roads, clouds, birds, beacons, turbines, searchlights, turrets: turretVisuals, stars, starsMat, milky, milkyMat, moonGroup, moonMats, lampGlowMats, beaconMats, lampSpots, lampPoolMat, staticMeshes }
}

// ------------------------------------------------------------
// Рендер карты (высот → цвета + дороги + здания), для миникарты
// ------------------------------------------------------------
export function renderMinimap(size: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = size; cv.height = size
  const g = cv.getContext('2d')!
  const img = g.createImageData(size, size)
  const scale = MAP_SIZE / size
  const towns = generateTowns()
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px - size / 2) * scale
      const z = (py - size / 2) * scale
      const h = terrainHeight(x, z)
      let r: number, gg: number, b: number
      if (h <= 0.15) {
        const deep = Math.min(1, Math.hypot(x, z) / ISLAND_RADIUS - 0.95)
        r = 46 + deep * 10; gg = 94 - deep * 20; b = 128 - deep * 30
      } else if (h < 2.4) { r = 186; gg = 168; b = 122 }
      else if (h > 30) { r = 132; gg = 132; b = 132 }
      else {
        const t = h / 30
        r = 88 + t * 40; gg = 118 - t * 20; b = 66
        const n = noise2D(x * 0.01, z * 0.01)
        if (n < -0.45) { r = 138; gg = 115; b = 85 }
        const n2 = noise2D(x * 0.035 + 300, z * 0.035 + 300)
        if (n2 > 0.3) { r -= 10; gg -= 6; b -= 4 }
      }
      // v24 «ГЛУБИНА»: котлован — порода (автоматически из террейна)
      if (h > -1.1) {
        const qt = quarryTint(x, z)
        if (qt) { r = qt[0]; gg = qt[1]; b = qt[2] }
      }
      const idx = (py * size + px) * 4
      img.data[idx] = r; img.data[idx + 1] = gg; img.data[idx + 2] = b; img.data[idx + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)

  const toPx = (v: number) => v / MAP_SIZE * size + size / 2

  // поля (пшеница)
  g.fillStyle = 'rgba(194,164,78,0.55)'
  for (const [fx, fz, fw, fd] of [
    [40 + 30, 180 + 46, 34, 26], [40 - 34, 180 + 20, 24, 18], [-210, -120, 28, 20],
  ] as [number, number, number, number][]) {
    g.fillRect(toPx(fx - fw / 2), toPx(fz - fd / 2), fw / MAP_SIZE * size, fd / MAP_SIZE * size)
  }

  // дороги
  g.strokeStyle = 'rgba(200,190,170,0.6)'
  g.lineWidth = Math.max(1.5, size / 256)
  for (const [ai, bi] of ROAD_LINKS) {
    const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
    g.beginPath()
    g.moveTo(toPx(a.x), toPx(a.z))
    g.lineTo(toPx(b.x), toPx(b.z))
    g.stroke()
  }

  // v10: мосты через воду — светлые толстые линии (читаются над заливом)
  if (BRIDGES.length === 0) detectBridges()
  g.strokeStyle = 'rgba(228,224,212,0.95)'
  g.lineWidth = Math.max(2.5, size / 170)
  g.lineCap = 'round'
  for (const b of BRIDGES) {
    g.beginPath()
    g.moveTo(toPx(b.x0), toPx(b.z0))
    g.lineTo(toPx(b.x1), toPx(b.z1))
    g.stroke()
  }
  g.lineCap = 'butt'

  // v22 «ПОЛДЕНЬ»: узкоколейка — тонкая тёмная линия со штрихами
  {
    const st = towns.find(t => t.kind === 'railway')
    if (st) {
      const ex = 92, ez = 283
      g.strokeStyle = 'rgba(60,52,40,0.85)'
      g.lineWidth = Math.max(1.6, size / 300)
      g.setLineDash([Math.max(3, size / 90), Math.max(2, size / 160)])
      g.beginPath()
      g.moveTo(toPx(st.x), toPx(st.z))
      g.lineTo(toPx(ex), toPx(ez))
      g.stroke()
      g.setLineDash([])
    }
  }

  // v24 «ГЛУБИНА»: кольца уступов карьера + кромка воды
  {
    const cx = toPx(QUARRY.x), cy = toPx(QUARRY.z)
    g.strokeStyle = 'rgba(70,60,48,0.55)'
    g.lineWidth = Math.max(1.2, size / 340)
    for (const rr of [QUARRY.rimR, QUARRY.b1R, QUARRY.b2R]) {
      g.beginPath()
      g.arc(cx, cy, rr / MAP_SIZE * size, 0, Math.PI * 2)
      g.stroke()
    }
    // затопленный котлован — тёмная вода
    g.fillStyle = 'rgba(38,68,94,0.75)'
    g.beginPath()
    g.arc(cx, cy, QUARRY.poolR / MAP_SIZE * size, 0, Math.PI * 2)
    g.fill()
  }

  // v24/v39: грунтовая дорога Р-7 (съезд у Пилорамы, ровный участок у
  // (−355,85)) → серпантин карьера по сухому гребню (DIRT_ROAD_PTS)
  {
    g.strokeStyle = 'rgba(148,124,92,0.8)'
    g.lineWidth = Math.max(1.8, size / 220)
    g.setLineDash([Math.max(4, size / 70), Math.max(3, size / 140)])
    g.beginPath()
    g.moveTo(toPx(DIRT_ROAD_PTS[0][0]), toPx(DIRT_ROAD_PTS[0][1]))
    for (let i = 1; i < DIRT_ROAD_PTS.length; i++) g.lineTo(toPx(DIRT_ROAD_PTS[i][0]), toPx(DIRT_ROAD_PTS[i][1]))
    g.stroke()
    g.setLineDash([])
  }

  // v28 «ВЫСОТА»: канатная дорога «ЗАРЯ» — тонкая линия «бисером»
  // (чередующиеся штрихи двух цветов — читается как канат) +
  // ромбики станций
  {
    const ax = toPx(CABLECAR.ax), az = toPx(CABLECAR.az)
    const bx = toPx(CABLECAR.bx), bz = toPx(CABLECAR.bz)
    g.lineWidth = Math.max(1.6, size / 300)
    const dash = Math.max(3, size / 110), gap = Math.max(2, size / 150)
    for (const [col, off] of [['rgba(230,225,215,0.85)', 0], ['rgba(120,110,95,0.8)', dash]] as [string, number][]) {
      g.strokeStyle = col
      g.setLineDash([dash, gap * 2])
      g.lineDashOffset = off
      g.beginPath()
      g.moveTo(ax, az)
      g.lineTo(bx, bz)
      g.stroke()
    }
    g.setLineDash([])
    g.lineDashOffset = 0
    for (const [sx, sz] of [[CABLECAR.ax, CABLECAR.az], [CABLECAR.bx, CABLECAR.bz]] as [number, number][]) {
      const px = toPx(sx), py = toPx(sz)
      g.save()
      g.translate(px, py)
      g.rotate(Math.PI / 4)
      g.fillStyle = '#c03028'
      g.fillRect(-2.8, -2.8, 5.6, 5.6)
      g.strokeStyle = 'rgba(255,255,255,0.9)'
      g.lineWidth = 1
      g.strokeRect(-2.8, -2.8, 5.6, 5.6)
      g.restore()
    }
    // подпись у середины трассы
    const mx = toPx((CABLECAR.ax + CABLECAR.bx) / 2), mz = toPx((CABLECAR.az + CABLECAR.bz) / 2)
    g.font = `bold ${Math.max(8, size / 64)}px Arial`
    g.fillStyle = 'rgba(255,238,180,0.95)'
    g.textAlign = 'center'
    g.fillText('КАНАТКА «ЗАРЯ»', mx, mz - 6)
  }

  // v30 «ВЕТЕР»: ветропарк — «вертушки» (3 лопасти из точки) на
  // каждой турбине + подпись. Читается как гребень с мельницами
  {
    g.strokeStyle = 'rgba(245,245,240,0.95)'
    g.lineWidth = Math.max(1.6, size / 320)
    g.lineCap = 'round'
    for (const t of WINDFARM.turbines) {
      const tx = toPx(t.x), ty = toPx(t.z)
      for (let b = 0; b < 3; b++) {
        const a = b * Math.PI * 2 / 3 + 0.5
        g.beginPath()
        g.moveTo(tx, ty)
        g.lineTo(tx + Math.cos(a) * 6.5, ty + Math.sin(a) * 6.5)
        g.stroke()
      }
      g.fillStyle = 'rgba(245,245,240,0.95)'
      g.beginPath(); g.arc(tx, ty, 1.7, 0, Math.PI * 2); g.fill()
    }
    g.lineCap = 'butt'
    const lx = toPx(WINDFARM.x), lz = toPx(WINDFARM.z + 16)
    g.font = `bold ${Math.max(8, size / 64)}px Arial`
    g.fillStyle = 'rgba(255,238,180,0.95)'
    g.textAlign = 'center'
    g.fillText('ВЕТРОПАРК', lx, lz + 4)
  }

  // v31 «ЗАСОВ»: тюрьма — тёмный бетонный прямоугольник периметра
  // с белым контуром, точки-вышки по углам + подпись. Читается
  // как режимный объект (не как город)
  {
    const px0 = toPx(PRISON.x - PRISON.halfX), pz0 = toPx(PRISON.z - PRISON.halfZ)
    const pw = PRISON.halfX * 2 / MAP_SIZE * size, ph = PRISON.halfZ * 2 / MAP_SIZE * size
    g.fillStyle = 'rgba(96,94,90,0.92)'
    g.fillRect(px0, pz0, pw, ph)
    g.strokeStyle = 'rgba(235,235,228,0.95)'
    g.lineWidth = Math.max(1.4, size / 300)
    g.strokeRect(px0, pz0, pw, ph)
    // вышки — 4 точки с сечением-крестиком
    g.fillStyle = 'rgba(235,235,228,0.95)'
    for (const tw of PRISON.towers) {
      const tx = toPx(PRISON.x + tw.x), tz = toPx(PRISON.z + tw.z)
      g.beginPath(); g.arc(tx, tz, 1.9, 0, Math.PI * 2); g.fill()
    }
    // плац — светлый прямоугольник в центре (западнее оси ворот)
    g.fillStyle = 'rgba(150,148,142,0.95)'
    g.fillRect(toPx(PRISON.x - 21), toPx(PRISON.z - 13), 22 / MAP_SIZE * size, 16 / MAP_SIZE * size)
    const lx2 = toPx(PRISON.x), lz2 = toPx(PRISON.z + PRISON.halfZ + 4)
    g.font = `bold ${Math.max(8, size / 64)}px Arial`
    g.fillStyle = 'rgba(255,238,180,0.95)'
    g.textAlign = 'center'
    g.fillText('ТЮРЬМА', lx2, lz2 + 4)
  }

  // v36 «КАРАУЛ»: «УТЁСЫ» — ромбы огневых точек (4 вышки тюрьмы +
  // 2 гнезда базы «ЩИТ»). VLM-волны 3-5: 3px-ромб был невидим →
  // размер size/85; красно-оранжевый сливался с бурыми пятнами
  // рельефа и красными метками «Р-XX» → БЕЛЫЙ с тёмной обводкой:
  // максимальный контраст на любой подложке карты
  {
    const dr = Math.max(3.4, size / 85)
    g.lineWidth = Math.max(1.6, size / 180)
    g.strokeStyle = 'rgba(38,24,18,0.95)'
    g.fillStyle = 'rgba(255,252,246,0.97)'
    for (const ts of TURRET_SPOTS) {
      const mx = toPx(ts.x), mz = toPx(ts.z)
      g.beginPath()
      g.moveTo(mx, mz - dr); g.lineTo(mx + dr, mz); g.lineTo(mx, mz + dr); g.lineTo(mx - dr, mz)
      g.closePath(); g.fill(); g.stroke()
    }
  }

  // v39 «ПРЯМОТА»: башня «АРТЕЗИАН» — кирпичный квадрат ствола +
  // круг бака со шатром + подпись; тропа — тонкая коричневая
  // линия к Луговому (наследие v32)
  {
    const cx0 = toPx(WATERTOWER.x), cz0 = toPx(WATERTOWER.z)
    // ствол (кирпичный квадрат)
    g.fillStyle = 'rgba(138,95,71,0.95)'
    g.fillRect(toPx(WATERTOWER.x - WATERTOWER.sW / 2), toPx(WATERTOWER.z - WATERTOWER.sD / 2), WATERTOWER.sW / MAP_SIZE * size, WATERTOWER.sD / MAP_SIZE * size)
    // бак (круг) + шатёр (концентрический обод)
    g.fillStyle = 'rgba(154,160,166,0.95)'
    g.beginPath()
    g.arc(cx0, cz0, WATERTOWER.tankR / MAP_SIZE * size, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = 'rgba(81,85,79,0.95)'
    g.lineWidth = Math.max(1.2, size / 380)
    g.beginPath()
    g.arc(cx0, cz0, WATERTOWER.tankR / MAP_SIZE * size + 1, 0, Math.PI * 2)
    g.stroke()
    // тропа к Луговому — тонкая бежевая линия
    g.strokeStyle = 'rgba(190,175,150,0.85)'
    g.lineWidth = Math.max(1, size / 420)
    g.beginPath()
    g.moveTo(cx0, cz0)
    for (const [px, pz] of ARTESIAN_PATH) g.lineTo(toPx(px), toPx(pz))
    g.lineTo(toPx(-180), toPx(-160))
    g.stroke()
    const lx3 = toPx(WATERTOWER.x), lz3 = toPx(WATERTOWER.z + 10)
    g.font = `bold ${Math.max(8, size / 64)}px Arial`
    g.fillStyle = 'rgba(255,238,180,0.95)'
    g.textAlign = 'center'
    g.fillText('БАШНЯ', lx3, lz3 + 4)
  }

  // здания
  for (const t of towns) {
    for (const b of t.buildings) {
      g.fillStyle = t.kind === 'military' || t.kind === 'airstrip' ? 'rgba(210,140,50,0.9)'
        : t.kind === 'port' ? 'rgba(160,160,175,0.9)'
          : t.kind === 'ruins' ? 'rgba(150,150,145,0.7)'
            : 'rgba(235,225,210,0.85)'
      g.fillRect(toPx(b.cx - b.w / 2), toPx(b.cz - b.d / 2), b.w / MAP_SIZE * size, b.d / MAP_SIZE * size)
    }
  }

  // v17 «БЕРЁЗА»: ВПП аэродрома — светлая полоса с рулёжкой
  {
    const RW = 26, RLEN = 170
    g.fillStyle = 'rgba(120,118,112,0.95)'
    g.fillRect(toPx(655 - RW / 2), toPx(-80 - RLEN / 2), RW / MAP_SIZE * size, RLEN / MAP_SIZE * size)
    g.fillStyle = 'rgba(150,148,140,0.9)'
    g.fillRect(toPx(612 - 12), toPx(-32 - 15), 24 / MAP_SIZE * size, 30 / MAP_SIZE * size)
    g.fillRect(toPx(616), toPx(-32 - 4), 24 / MAP_SIZE * size, 8 / MAP_SIZE * size)
  }

  // v11: охотничьи вышки — маленькие тёмные ромбы (находки для смелых)
  for (const spot of [[-150, -325], [200, 75], [0, 500]] as [number, number][]) {
    const px = toPx(spot[0]), py = toPx(spot[1])
    g.save()
    g.translate(px, py)
    g.rotate(Math.PI / 4)
    g.fillStyle = 'rgba(120,72,42,0.95)'
    g.fillRect(-2.6, -2.6, 5.2, 5.2)
    g.restore()
  }

  // v16 «ЗАПРАВКА»: АЗС «Галоген» — красная точка-капля у Р-10
  // v34.1 ЧИСТЫЕ КЛАВИШИ: подпись РАНЬШЕ рисовалась ПОВЕРХ точки мелкими
  // буквами без обводки — на зуме читалась как «A-Z-C»/одиночная «Z»
  // (дефект-репорт пользователя: «на карте висит буква Z»). Теперь
  // подпись ПОД точкой, крупнее, с тёмной обводкой — читается «АЗС».
  {
    const px = toPx(465), py = toPx(172)
    g.fillStyle = 'rgba(200,50,40,0.95)'
    g.beginPath()
    g.arc(px, py, 3.6, 0, Math.PI * 2)
    g.fill()
    g.font = 'bold 8px Arial'
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.lineWidth = 2.2
    g.strokeStyle = 'rgba(30,26,22,0.85)'
    g.strokeText('АЗС', px, py + 4.5)
    g.fillStyle = 'rgba(255,255,255,0.95)'
    g.fillText('АЗС', px, py + 4.5)
  }

  // v21 «РУМБ»: маяк — красно-белая точка с лучиками
  {
    const px = toPx(-768), py = toPx(-135)
    g.strokeStyle = 'rgba(230,225,215,0.9)'
    g.lineWidth = 1
    for (const da of [0, 90, 180, 270]) {
      const a = da * Math.PI / 180
      g.beginPath()
      g.moveTo(px + Math.cos(a) * 3, py + Math.sin(a) * 3)
      g.lineTo(px + Math.cos(a) * 6.5, py + Math.sin(a) * 6.5)
      g.stroke()
    }
    g.fillStyle = '#c03028'
    g.beginPath(); g.arc(px, py, 3.2, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#e8e4da'
    g.beginPath(); g.arc(px, py, 1.5, 0, Math.PI * 2); g.fill()
  }

  // подписи локаций
  for (const t of TOWNS_LAYOUT) {
    const px = toPx(t.x)
    const py = toPx(t.z)
    g.fillStyle = t.tier === 'military' ? '#e0b040' : 'rgba(255,255,255,0.85)'
    g.beginPath(); g.arc(px, py, t.tier === 'military' ? 5 : 3.5, 0, Math.PI * 2); g.fill()
    g.font = `${t.tier === 'military' ? 'bold ' : ''}${Math.max(8, size / 56)}px Arial`
    g.fillStyle = 'rgba(255,255,255,0.95)'
    g.textAlign = 'center'
    g.fillText(t.name, px, py - 7)
  }
  return cv
}

// ------------------------------------------------------------
// (физика коллизий/лучей — в physics.ts; здесь пере-экспорт выше)
// ------------------------------------------------------------
