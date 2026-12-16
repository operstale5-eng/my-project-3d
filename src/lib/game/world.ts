// ============================================================
// Мир: остров, рельеф, города, здания, дороги, деревья, скалы
// Детализированная карта: 11 локаций, типы зданий, окна, крыши,
// контейнеры, вышки, заборы, поля, ЛЭП, кусты, трава
// Процедурная генерация (оригинальная), фиксированный seed
// ============================================================

import * as THREE from 'three'
import { createNoise2D } from 'simplex-noise'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
// v222 «БИТЫЕ МАШИНЫ»: raw-scan развалины (НЕ клоны jeep/pickup)
import { buildWreckModel, wreckKinds, wrecksReady, loadWrecks } from './wrecks3d'
import { MAP_SIZE, ISLAND_RADIUS, type LootTier } from './constants'
import {
  makeBrickTexture, makePlankTexture, makePlasterTexture, makeMetalTexture,
  makeShingleTexture, makeConcreteTexture, makeGroundDetailTexture, applyWorldTexture,
  makeWaterfallTexture, loadPhotoTexture,
} from './textures'
// v239 «ЗИМА»: флаг режима, толщина льда, ледяные текстуры
import { isWinter, ICE_T, makeIceTexture, makeIcicleTexture, patchIceMaterial, type IcicleEave } from './winter'
// v10 «МОСТЫ»: детекция переходов воды, геометрия мостов,
// мосто-совместимая высота земли (пере-экспорт для player/vehicles/bots)
import { BRIDGES, detectBridges, buildBridges, bridgeAt, bridgeDeckY,
  groundHeight, roadSurfaceY, BOAT_SPOTS, type BridgeInfo, setTerrainMeshSampler } from './bridges'

// v11 «ВЫСОТА»: физика коллизий — в чистом модуле physics.ts
// (без DOM — юнит-тесты лестниц/пандусов гоняются в bun headless)
import {
  dynamicColliders, buildColliderGrid, collidersNear, resolveCollisions, floorHeight, raycastColliders, __rcDbg,
} from './physics'
import type { Collider, RayHit } from './physics'
export { dynamicColliders, resolveCollisions, floorHeight, raycastColliders, collidersNear, __rcDbg } from './physics'
export type { Collider, RayHit } from './physics'

// v152R «ВОССТАНОВЛЕНИЕ»: локации из убитых коммитов
// v189: подземный город УДАЛЁН (юзер: «не нужен прям вообще») —
// импорт undercity снят, дыры/лифты/лут подземки убраны
import { buildFearIsland } from './fearisland'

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

// ------------------------------------------------------------
// v64 «ФАСАД»: СЕЙФЫ «ШИФР» в жилых зданиях (таунхаусы/двухэтажки).
// Взлом — 4 щелчка диска по [F] (каждый с задержкой ≥0.45 с —
// «крутить» надо честно), металл щёлкает ГРОМКО — боты в радиусе
// слышат (alertFromShot). Вскрытый сейф распахивает дверцу и
// навсегда пуст. Меши дверцы/диска МУТИРУЮТ — живут в scene,
// а не в staticRoot (склейка v60 их не трогает)
// ------------------------------------------------------------
export interface SafeEntity {
  x: number; y: number; z: number
  dial: number            // щелчков сделано (0..4)
  opened: boolean
  doorPiv: THREE.Group    // створка сейфа (распахивается при вскрытии)
  dialPiv: THREE.Group    // диск-вертушка (поворот на щелчок)
}
export const SAFES: SafeEntity[] = []

export function nearestSafe(x: number, z: number, y: number, maxD: number): SafeEntity | null {
  let best: SafeEntity | null = null
  let bd = maxD * maxD
  for (const s of SAFES) {
    if (Math.abs(y - s.y) > 3) continue
    const dd = (x - s.x) ** 2 + (z - s.z) ** 2
    if (dd < bd) { bd = dd; best = s }
  }
  return best
}

// ------------------------------------------------------------
// v68 «КОЛОС»: НОРИЯ ЭЛЕВАТОРА. Рычаг в весовой: [F] → ПУСК —
// грохот привода + ЛЕНТА моста бежит, зерно СЫПЛЕТСЯ из жёлоба
// на горку — ГРОХОТ приманивает ботов в 120 м (преемник колокола
// «НИКОЛА», v64: тот же слот шумовой ловушки). updateElevatorAnim
// — лента/струя/затухание (вызов в game.update)
// ------------------------------------------------------------
export interface ElevatorAnim {
  beltTex: THREE.Texture | null   // полосатая лента моста (offset бежит)
  grains: THREE.Mesh[]           // зерно-струя из жёлоба (квадрики)
  runT: number                   // остаток грохота (с); 0 — тихо
}
export const ELEVATOR_ANIM: ElevatorAnim = { beltTex: null, grains: [], runT: 0 }

export function nearestElevatorLever(x: number, z: number, y: number, maxD: number): boolean {
  const lx = ELEVATOR.x + ELEVATOR.leverDx, lz = ELEVATOR.z + ELEVATOR.leverDz
  const ly = ELEVATOR.baseH + 1.0
  if (Math.abs(y - ly) > 2.5) return false
  const dd = (x - lx) ** 2 + (z - lz) ** 2
  return dd < maxD * maxD
}

export function updateElevatorAnim(dt: number) {
  const a = ELEVATOR_ANIM
  if (a.runT > 0) a.runT = Math.max(0, a.runT - dt)
  if (a.beltTex) a.beltTex.offset.x += dt * 1.35 * (a.runT > 0 ? 1 : 0.25)
  for (let i = 0; i < a.grains.length; i++) {
    const g = a.grains[i]
    const phase = (i * 0.13) % 1
    if (a.runT > 0) {
      const p = (performance.now() * 0.001 * 1.6 + phase) % 1
      g.visible = true
      g.position.y = ELEVATOR.grainY0 - p * ELEVATOR.grainDrop
      g.rotation.y = phase * 6.28
    } else {
      g.visible = false
    }
  }
}

// ------------------------------------------------------------
// v65 «ВЫСОТКА»: ГРУЗОВОЙ ПОДЪЁМНИК долгостроя. Люлька на южном
// фасаде высотки: 4 остановки (1-й / 10-й / 20-й этаж и КРЫША);
// [F] в люльке — едет к СЛЕДУЮЩЕЙ остановке в текущем
// направлении (на земле и крыше направление разворачивается).
// Пол + поручень + низкие борта — ДИНАМИЧЕСКИЕ коллайдеры:
// floorHeight подхватывает едущую платформу, игрок «едет»
// стоя на люльке; борта 0.34 — через них шагается (step-up 0.8),
// но случайно не сходишь. Меши люльки живут в scene (не в
// staticRoot — склейка v60 их не трогает). Ездит updateHoists
// (золотой вызов из game.update)
// ------------------------------------------------------------
export interface HoistEntity {
  x: number; z: number; baseY: number
  stops: number[]      // Y ПОЛА люльки на каждой остановке
  floors: number[]     // номера этажей для подписи (последний = крыша)
  stopIdx: number      // текущая остановка
  dir: 1 | -1          // текущее направление
  moving: boolean
  targetY: number
  speed: number
  cageY: number        // текущий Y пола люльки
  cage: THREE.Group
  floorCol: Collider  // палуба люльки (толщина 0.26)
  railCol: Collider   // поручень со стороны стены (1.08)
  curbColW: Collider  // низкий борт west (0.34)
  curbColE: Collider  // низкий борт east (0.34)
  /** v66 «ЭТАЖИ»: кран-люлька на крюке башенного крана — свои
   *  подписи HUD (остановки ЗЕМЛЯ/СТРЕЛА 89 м, а не «этажи»);
   *  физика/аудио — общие с подъёмником */
  crane?: boolean
}
export const HOISTS: HoistEntity[] = []

/** ближайшая НЕПОДВИЖНАЯ люлька у ног (для [F] и подписи HUD).
 *  Едущую тоже находим (плашка «ЕДЕМ»), но [F] в ней — холостой */
export function nearestHoist(x: number, z: number, y: number): HoistEntity | null {
  for (const h of HOISTS) {
    if (Math.abs(y - h.cageY) > 2.4) continue
    const dd = (x - h.x) ** 2 + (z - h.z) ** 2
    if (dd < 2.4 * 2.4) return h
  }
  return null
}

/** [F]: старт к следующей остановке в текущем направлении.
 *  Возвращает номер этажа назначения (последний = крыша) или
 *  -1, если люлька уже едет */
export function hoistCallNext(h: HoistEntity): number {
  if (h.moving) return -1
  let ni = h.stopIdx + h.dir
  if (ni < 0 || ni >= h.stops.length) {
    h.dir = h.dir === 1 ? -1 : 1
    ni = h.stopIdx + h.dir
  }
  h.moving = true
  h.targetY = h.stops[ni]
  return h.floors[ni]
}

function syncHoistColliders(h: HoistEntity) {
  const y = h.cageY
  h.floorCol.y0 = y - 0.26; h.floorCol.y1 = y
  h.railCol.y0 = y; h.railCol.y1 = y + 1.08
  h.curbColW.y0 = y; h.curbColW.y1 = y + 0.34
  h.curbColE.y0 = y; h.curbColE.y1 = y + 0.34
}

export function updateHoists(dt: number) {
  for (const h of HOISTS) {
    if (!h.moving) continue
    const remain = h.targetY - h.cageY
    const step = Math.min(h.speed * dt, Math.abs(remain))
    h.cageY += Math.sign(remain) * step
    if (Math.abs(h.targetY - h.cageY) < 0.005) {
      h.cageY = h.targetY
      h.moving = false
      h.stopIdx = h.stops.indexOf(h.targetY)
      if (h.stopIdx === 0) h.dir = 1
      if (h.stopIdx === h.stops.length - 1) h.dir = -1
    }
    h.cage.position.y = h.cageY
    syncHoistColliders(h)
  }
}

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
  /** v61 «ЗАРНИЦА»: форс именно ПАТРОНОВ (id 'flare' есть и в WEAPONS,
   * и в AMMO_PACKS — без флага ветка оружия «съест» пачку) */
  forceKind?: 'ammo'
}

export type BuildingType = 'house' | 'twostory' | 'townhouse' | 'warehouse' | 'shed' | 'barn' | 'ruin'
export type TownKind = 'village' | 'town' | 'military' | 'port' | 'ruins' | 'farm' | 'sawmill' | 'radio' | 'airstrip' | 'lighthouse' | 'railway' | 'quarry' | 'observatory' | 'sanatorium' | 'windfarm' | 'prison' | 'watertower' | 'park' | 'meteo' | 'oilfield' | 'ges' | 'island' | 'junkyard' | 'signal' | 'camp' | 'elevator' | 'highrise' | 'garages'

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
/** v179 «ИНТЕГРАЦИЯ ПРИРОДЫ»: точки рассадки деревьев (сборка
 *  мира) → по ним game.ts ставит GLB-инстансы из nature.ts */
export const NATURE_SPOTS: { x: number; z: number; h: number; s: number; conifer: boolean; road?: boolean }[] = []

/** v183: точки статичной GLB-травы (grass_yard) — заполняет
 *  buildWorld, рассаживает game.ts (initNatureIsland) */
export const GRASS_SPOTS: { x: number; z: number; h: number }[] = []
/** v179: точки кустов (бывшие процедурные сферы) */
export const BUSH_SPOTS: { x: number; z: number; h: number; s: number }[] = []

/** v240 «СВЕЖИЙ СНЕГ»: оголовки печных труб жилых домов (дым
 *  зимой) и сами дома для сосулек на карнизах — заполняет
 *  buildWorld, потребляет game.ts в зимнем режиме */
export const CHIMNEY_SPOTS: { x: number; y: number; z: number }[] = []
/** v244 «СОСУЛЬКИ ВИДНЫ» (репорт: «сосульки я не увидел»): раньше
 *  сюда писали центр дома + высоту СТЕНЫ, и сосульки висели на линии
 *  стены — то есть ВНУТРИ стены и под свесом кровли (виднелась
 *  половинка тонкого конуса в 3,5 см). Теперь это КРАЙ КРОВЛИ —
 *  нижняя кромка ската, выступающая за стену: отрезок (x1,z1)→(x2,z2)
 *  на высоте y. Заполняет addGableRoof, потребляет buildIcicles. */
export const ICICLE_HOMES: IcicleEave[] = []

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
  // v48 «ВОЛНА»: ШХЕРЫ — островки в море. Выполняется ПОСЛЕ флаттенов
  // городов (никого рядом нет — изоляция по v48_probe ≥72 м) и ПОСЛЕ
  // пляж-правила: ядро r — строго h, кольцо 0.8r — плавный подводный
  // склон к естественному дну (−3.6), без обрывов силумета
  for (const isl of ISLETS) {
    const d = Math.hypot(x - isl.x, z - isl.z)
    if (d < isl.r * 1.8) {
      const w = d <= isl.r ? 1 : 1 - ss01((d - isl.r) / (isl.r * 0.8))
      h = h * (1 - w) + isl.h * w
    }
  }
  // v160 «ОСТРОВ В ВОЗДУХЕ» (репорт: «пещера страха висит в воздухе,
  // нет острова»): бамп рельефа ОСТРОВА СТРАХА — плато 12.5 в ядре
  // r 60 (контур пещеры fearisland: стены/купол на 12.5..26), кольцо
  // до r 130 — подводный склон к дну (−3.6). Высоты fearisland.ts
  // рассчитаны на пол 12.5 (настил-плиты, пасть на y≈12.5..24)
  {
    const FI = { x: 560, z: 620, core: 60, r: 130, top: 12.5 }
    const d = Math.hypot(x - FI.x, z - FI.z)
    if (d < FI.r) {
      const w = d <= FI.core ? 1 : 1 - ss01((d - FI.core) / (FI.r - FI.core))
      h = h * (1 - w) + FI.top * w
    }
  }
  // v55 «ПРИЛИВ»: ВОДОХРАНИЛИЩЕ «ТИХОЕ» — чашка в долине над
  // эстуарием (после флаттенов городов — как карьер). Профиль:
  // ложе bed у центра → rim у кромки (вода на 6.5 врезается в
  // склон ЕСТЕСТВЕННОЙ береговой линией на ~0.83 полуосей);
  // кольцо 0.25 — плавный бленд к природному рельефу. Изоляция
  // чашки: до Фермы (flat 100) ≥105 м, до Р-16 ≥25 м, до Р-18
  // ≥85 м, до Лугового (120) ≥290 м — зонд v55_site_probe
  {
    const R = RESERVOIR
    const d = Math.hypot((x - R.cx) / R.rx, (z - R.cz) / R.rz)
    if (d < 1.25) {
      const prof = d <= 0.5 ? R.bed : R.bed + (R.rim - R.bed) * ss01((d - 0.5) / 0.5)
      const w = d <= 1 ? 1 : 1 - ss01((d - 1) / 0.25)
      h = h * (1 - w) + prof * w
    }
  }
  // v56 «КЛЁВ»: ОСТРОВ «КАРАСЬ» — ядро выше зеркала «ТИХОГО»
  // (после чаши: в кольце бленда h — уже профиль чаши, к нему и
  // подводим склон острова; урез воды режет кольцо на ~r 9 —
  // пляж ~1 м со всех сторон, без обрывов)
  {
    const dI = Math.hypot(x - ISLAND_K.cx, z - ISLAND_K.cz)
    if (dI < ISLAND_K.blend) {
      const w = dI <= ISLAND_K.r ? 1 : 1 - ss01((dI - ISLAND_K.r) / (ISLAND_K.blend - ISLAND_K.r))
      h = h * (1 - w) + ISLAND_K.h * w
    }
  }
  // v55 «ПРИЛИВ»: ПОДХОДНЫЙ КАНАЛ водослива — иначе береговая
  // кромка чашки отделяла бы воду от граней плотины на ~6 м
  // (вода должна литься ПРЯМО из пролётов). Прямоугольник с
  // блендом 6 м; к северу раскрывается в чашку
  {
    const G = GES
    if (x > G.chX0 - 6 && x < G.chX1 + 6 && z > G.chZ0 - 8 && z < G.chZ1) {
      const inX = Math.max(0, Math.max(G.chX0 - x, x - G.chX1))
      const inZ = Math.max(0, Math.max(G.chZ0 - z, z - G.chZ1))
      const w = Math.min(1 - inX / 6, 1 - inZ / 8)
      if (w > 0) h = h * (1 - w) + G.chBed * w
    }
  }
  // v55 «ПРИЛИВ»: площадка МАШИННОГО ЗАЛА у подошвы (восточнее
  // водослива): ровная 1.2 + бленд 6 — зал стоит у самой воды
  {
    const G = GES
    if (x > G.hallCx - G.hallW / 2 - 5 && x < G.hallCx + G.hallW / 2 + 5
      && z > G.hallCz - G.hallD / 2 - 4 && z < G.hallCz + G.hallD / 2 + 5) {
      const dx2 = Math.max(0, Math.max(G.hallCx - G.hallW / 2 - x, x - (G.hallCx + G.hallW / 2)))
      const dz2 = Math.max(0, Math.max(G.hallCz - G.hallD / 2 - z, z - (G.hallCz + G.hallD / 2)))
      const w = Math.max(0, 1 - Math.max(dx2 / 5, dz2 / 4))
      if (w > 0) h = h * (1 - w) + G.hallFloor * w
    }
  }
  // v55 «ПРИЛИВ»: ВОДОБОЙНЫЙ КОЛОДЕЦ — ковш у подошвы водослива
  // (зеркало ниже уровня моря): восточный пролёт бил в СУХОЙ берег
  // (террен 0.4..3.8 на z 206..211) — водопад «повисал», не доходя
  // до воды. Классика гидростроительства: ковш гасит энергию струи
  {
    const G = GES
    if (x > G.spillX0 - 3 && x < G.spillX1 + 3 && z > G.axisZ + 2 && z < G.axisZ + 11) {
      const inX = Math.max(0, Math.max(G.spillX0 - 3 - x, x - (G.spillX1 + 3)))
      const inZ = Math.max(0, Math.max(G.axisZ + 2 - z, z - (G.axisZ + 11)))
      const w = Math.max(0, 1 - Math.max(inX / 5, inZ / 5))
      if (w > 0) h = h * (1 - w) + (-1.6) * w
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
// v50: экспорт для юнит-тестов (сэмплер полосы утончения)
export let ROAD_PTS: Float32Array | null = null
export const ROAD_GRID = new Map<number, number[]>()

/** v50 «ВЫЕМКА»: есть ли сэмпл ОСИ дороги (асфальт + грунтовка
 *  карьера; сетка ROAD_GRID, ячейки 40 м) в радиусе R от точки.
 *  Нужно сэмплеру видимого рельефа meshHeight: в полосе утончения
 *  (ось±9 м) сетка сэмплит функцию с шагом ≤2.3 м — выемки
 *  настоящие, высоту берём из функции, а не из грубого билинея */
function nearRoadSample(x: number, z: number, R: number): boolean {
  if (!ROAD_PTS) return false
  const r2 = R * R
  const gcx = Math.floor(x / ROAD_CELL) + 20, gcz = Math.floor(z / ROAD_CELL) + 20
  for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const cell = ROAD_GRID.get((gcx + ox) * 41 + (gcz + oz))
    if (!cell) continue
    for (const k of cell) {
      const dx = x - ROAD_PTS[k * 3], dz = z - ROAD_PTS[k * 3 + 1]
      if (dx * dx + dz * dz < r2) return true
    }
  }
  return false
}

// ------------------------------------------------------------
// v49 «ВЕЕР»: МЕТЕОСТАНЦИЯ — на ВЫСШЕЙ точке острова (холм 29 м
// между Приморском и Луговым). Мачта 12 м с живыми приборами:
// анемометр крутится тем быстрее, чем злее погода; флюгер держит
// «ветер». Плато 26.5 (флаттен 30: band 14 → полностью ровный
// круг 16 м = radius, бленд 16→30). До оси Р-3 46 м (диск не
// задевает полотно), до флаттена Приморска запас 5 м (прецедент
// АРТЕЗИАН: 3–4 м). Вся станция — в блоке ниже (kind 'meteo',
// skip в циклах пропсов/бочек)
// ------------------------------------------------------------
export const METEO = {
  x: -265, z: -296, baseH: 26.5,
  mastH: 12,
}

// ------------------------------------------------------------
// v54 «ВЫМПЕЛ»: НЕФТЕПРОМЫСЕЛ на полуострове над южной бухтой
// (60,360, плато 8.3). Буровая вышка с пожарной лестницей-
// змейкой на верхнюю площадку (+21.5, военный лут — награда за
// подъём), ГАЗОВЫЙ ФАКЕЛ с живым огнём (ориентир днём/ночью,
// свет на воду бухты), 2 качалки-насоса (анимация), 2 резервуара,
// бытовка оператора, насосная-щитовая. Грунтовка от Разъезда
// «ПОЛДЕНЬ» (OILFIELD_PATH, ~120 м по сухому гребню)
// ------------------------------------------------------------
export const OILFIELD = {
  x: 60, z: 360, baseH: 8.3,
  derrickTop: 21.5,   // высота верхней площадки над землёй
  flareH: 15,         // труба факела
}

/** v169 «РАДУГА НА БЕНЗИНЕ»: АЗС «Галоген» (world.ts:6129) — центр
 *  площадки; у колонок на мокром бетоне радужные плёнки топлива */
export const GAS_STATION = { x: 465, z: 172 }

/** v170 «МОЙКА»: зона самообслуживания на площадке АЗС — мировые
 *  координаты центра и радиус (наполняется в buildWorld, рядом с
 *  знаком и лотком; триггер смыва грязи в game.ts) */
export const WASH_ZONE = { x: 465, z: 172, r: 2.6 }

// v54: грунтовка Разъезд «ПОЛДЕНЬ» → промысел (по сухому гребню
// между южной бухтой и распадком; высоты 6.5→9.5, без воды)
export const OILFIELD_PATH: [number, number][] = [
  [-44, 412], [-20, 405], [0, 398], [16, 390], [32, 380], [46, 372], [56, 365],
]

// ------------------------------------------------------------
// v62 «ФАКЕЛ»: СИГНАЛЬНАЯ ВЫШКА — пожарно-дозорная вышка лесника
// на мысу восточной бухты (между Дубками/Аэродромом/Портом).
// Деревянная башня 18,5 м: наклонные бревенчатые ноги, кабина-
// гнездо с обзором 360°, два наружных марша по паттерну вышки
// «ПРЫЖОК» (v58), наверху — ФИРМЕННЫЕ сигнальные 26,5 мм к РСП
// «ЗАРНИЦА» (сигнальная тема локации: днём — флаг, ночью — факел)
// ------------------------------------------------------------
export const SIGNAL = {
  x: 505, z: -235, baseH: 6.5,   // мыс у кромки воды бухты (скан v62_scan)
  cabY: 18.56,                    // пол кабины над землёй (2×29 ступеней × 0.32)
  poleR: 2.6,                     // разбег ног понизу
}

// ------------------------------------------------------------
// v68 «КОЛОС»: ЭЛЕВАТОР — 30-я локация, холм над восточной бухтой
// (бывшее место часовни «НИКОЛА»: храм снесён по репорту игрока,
// на замену — заготовительный пункт). Кирпичная рабочая БАШНЯ 7×7
// (h 22) с наружной 4-маршевой лестницей-обходом (68 ступеней) на
// ГАЛЕРЕЮ 22.08; ряд из 3 СИЛОСОВ r 2.2 (h 19.2) с надсилосной
// ГАЛЕРЕЕЙ-коробом и мостом от башни; весовая с РЫЧАГОМ НОРИИ
// ([F] — грохот/зерно-струя, приманка ботов 120 м). Трасса троса
// «МАГИСТРАЛЬ» (v67) финиширует у столбов в 14 м ЮВ. Геометрия —
// блок в buildWorld (kind 'elevator')
// ------------------------------------------------------------
export const ELEVATOR = {
  x: 370, z: 30, baseH: 11.5,
  galleryY: 22.08,        // верх плиты галереи башни
  siloY: 19.44,           // пол надсилосной галереи (верх плиты)
  lureR: 120,             // радиус приманки ботов грохотом нории
  leverDx: -9.5, leverDz: 11.2,   // рычаг НОРИИ — в весовой (северная стена изнутри)
  grainY0: 15.4,           // АБСОЛЮТНЫЙ y старта зерна из жёлоба (= gy+3.9)
  grainDrop: 2.6,          // высота падения струи (до вершины горки gy+1.3)
}
// v64-совместимость: старый код/тесты могут читать CHAPEL —
// точки совпадают с ELEVATOR (v68: храм снесён, приход см. выше)
export const CHAPEL = ELEVATOR

// ------------------------------------------------------------
// v52 «СТРЕЛА»: ТРОСОВЫЙ СПУСК МЕТЕО → ЛУГОВОЕ. Старт — смотровая
// башня на краю плато «ВЕЕР» (винт-лестница вокруг ствола, палуба-
// кольцо +6 м, вылет-консоль с анкером), финиш — приёмные столбы
// с тормозным брусом на поле у ЛУГОВОЕ (флаттен деревни, ровно
// 16.0, до зданий ≥22 м, до полотен 40 м). Трасса 139 м, уклон
// 11.2%, клиренс троса над рельефом ≥2.7 м (зонд v52_probe_zip3).
// Физика езды — zipline.ts; геометрия — блок МЕТЕО + блок финиша.
// ------------------------------------------------------------
// v67 «СЕТЬ»: ЗИПЛАЙН-СЕТЬ из 5 тросов — быстрые спуски с высот
// острова в разные концы карты (запрос «мне нравится идея с
// зиплайнами»). МЕТЕО-башня и ВЫСОТКА — ХАБЫ по 2 анкера.
//   L1 «СТРЕЛА»     МЕТЕО-башня (33.25) → ЛУГОВОЕ (17.7)     138 м · 11%   (v52)
//   L2 «ВЁСНА»      МЕТЕО-башня (33.25) → линейка лагеря      106 м · 9%   (2-й анкер СЗ)
//   L3 «МАГИСТРАЛЬ» крыша ВЫСОТКИ (102.3) → ЮВ ЭЛЕВАТОРА       393 м · 23%  (над восточным заливом)
//   L4 «ФАКЕЛ»      кабина вышки ФАКЕЛ (26.7) → юг АЭРОДРОМА  119 м · 11%
//   L5 «СЕВЕР»      площадка Т3 ВЕТРОПАРКА (41.2) → РУИНЫ     223 м · 12%  (вдоль северного берега)
// v69 «ПОБЕГ»: +L6 — петля побега из ТЮРЬМЫ: ЮВ вышка ИТК-9
//   → поле за южной стеной у КОЛОДЦА ПОДКОПА (обход ворот/КПП,
//   связка с v34-туннелем: съехал с троса — и сразу в тайный ход
//   под двор с военным лутом)
//   L6 «ПОБЕГ»      ЮВ вышка ТЮРЬМЫ (17.9) → поле у ПОДКОПА    51 м · 13%
// Клиренсы ≥2.0 м по всей трассе (зонд v67_probe3; L6 — над
// стеной/егозой ≥2.4 м, test_v69); финишные площадки — на
// флаттенах, коллайдеры чисты (v67_probe2). Сеть рисуется на
// миникарте коралловым пунктиром; физика — zipline.ts.
// ------------------------------------------------------------
export interface ZipSpec {
  /** короткое имя для HUD/миникарты («СТРЕЛА») */
  name: string
  /** анкер (A): точка старта троса */
  ax: number; ay: number; az: number
  /** финишный брус (B): приёмные столбы */
  bx: number; by: number; bz: number
  /** провис троса (м) — совпадает с cablePoint() в zipline.ts */
  sag: number
  /** подпись направления для HUD/щитов («→ ЛУГОВОЕ») */
  to: string
  /** v67: ранняя высадка [F] у старта — шаг НАЗАД по трассе (м):
   *  анкер не всегда стоит над палубой (ФАКЕЛ — за парапетом
   *  кабины, СЕВЕР — за краем кольца) — спотыкаемся обратно */
  backD: number
  /** v67: высота ранней высадки относительно ay (ФАКЕЛ/СЕВЕР: ниже) */
  backDy: number
}

export const ZIPLINES: ZipSpec[] = [
  {
    name: 'СТРЕЛА', ax: -252.1, ay: 33.25, az: -283.7,
    bx: -152, by: 17.7, bz: -188, sag: 1.4,
    to: 'ЛУГОВОЕ', backD: 0, backDy: 0.02,
  },
  {
    // анкер: 2-я консоль башни МЕТЕО, СЗ сторона (курс на лагерь);
    // брус 24.1 (2.1 над флаттеном — саг 1.4 не поджимает клиренс)
    name: 'ВЁСНА', ax: -255.2, ay: 33.25, az: -283.2,
    bx: -306, by: 24.1, bz: -190, sag: 1.4,
    to: 'ЛАГЕРЬ «ВЁСНА»', backD: 0, backDy: 0.02,
  },
  {
    // анкер: мачта на СВ углу крыши ВЫСОТКИ (кран в 9 м западнее
    // не задет; трасса над восточным заливом t 0.55..0.89)
    name: 'МАГИСТРАЛЬ', ax: 488.3, ay: 77.9, az: 421.4,
    bx: 384, by: 13.2, bz: 42, sag: 3.5,
    to: 'ЭЛЕВАТОР «КОЛОС»', backD: 0, backDy: 0.02,
  },
  {
    // анкер: кронштейн восточного парапета кабины ФАКЕЛА (под
    // свесом шатровой кровли); финиш — юг АЭРОДРОМА, сарай в 22 м
    name: 'ФАКЕЛ', ax: 498.4, ay: 26.7, az: -235.2,
    bx: 555, by: 13.7, bz: -130, sag: 1.6,
    to: 'АЭРОДРОМ «БЕРЁЗА»', backD: 1.3, backDy: -1.2,
  },
  {
    // анкер: консоль от ствола Т3 ЗА западным краем сервисного
    // кольца (ротор в 4.5 м севернее плоскости — не задет);
    // финиш — южная кромка РУИН (здания ≥31 м, Р-19 в 16 м)
    name: 'СЕВЕР', ax: 36.7, ay: 41.2, az: -548,
    bx: -185, by: 13.7, bz: -575, sag: 2.2,
    to: 'РУИНЫ «СТАРЫЙ ФОРТ»', backD: 2.8, backDy: -1.2,
  },
  {
    // v69 «ПОБЕГ»: 6-я линия — петля побега из ТЮРЬМЫ: анкер —
    // кронштейн ЮЗ УГЛА кабины ЮВ вышки ИТК-9 (под свесом
    // шатровой кровли, над егозой), 50 м 13%-го спуска через
    // периметр в поле за южной стеной; финиш — в 6 м восточнее
    // КОЛОДЦА ПОДКОПА (v34): съехал — и сразу в тайный ход ПОД
    // двор с военным лутом (обход ворот/КПП). УГОЛ, а не середина
    // парапета: зона станкового «УТЁСА» (r 1.75 от центра кабины)
    // глотает [F] у середины — у угла турель далеко, трос ближе
    // (обе зоны читаемы: центр/север кабины — пулемёт, ЮЗ угол —
    // трос). Стена/егоза под трассой: клиренс ≥2.4 м; финиш на
    // плоском поле 9.0 (флаттен тюрьмы), деревьев на трассе нет
    name: 'ПОБЕГ', ax: -33.8, ay: 18.0, az: 643.5,
    bx: -57.5, by: 11.4, bz: 688, sag: 1.5,
    to: 'ПОЛЕ У ТЮРЬМЫ · ПОДКОП', backD: 1.4, backDy: -1.14,
  },
]

/** v52-совместимость: старые тесты/код читают ZIPLINE как линию №1 */
export const ZIPLINE = ZIPLINES[0]

// ------------------------------------------------------------
// v55 «ПРИЛИВ»: ГЭС на реке, впадающей в юго-западный эстуарий.
// Долина к северу от вершины бухты (z 110..205, между западным
// проливом и фермским хребтом) — 25-я локация: ВОДОХРАНИЛИЩЕ
// «ТИХОЕ» (чашка в рельефе, вода на 6.5 — второй водный уровень
// острова), ПЛОТИНА с гребнем-променадом (10.0) и водосливом
// (водопад 6.5 м в бухту), МАШИННЫЙ ЗАЛ у подошвы, БАШНЯ
// УПРАВЛЕНИЯ на гребне (снайперская точка), деревянный ПИРС
// с вёсельной лодкой на северном берегу. Гребень связывает
// берега: короткий путь через долину + вид на озеро и бухту
// ------------------------------------------------------------
export const RESERVOIR = {
  cx: -104, cz: 164,     // центр чашки (восточнее трассы Р-1: клиренс ≥ 20 м)
  rx: 35, rz: 39,        // полуоси (м)
  water: 6.5,            // уровень зеркала
  bed: 2.5,              // ложе в центре
  rim: 7.6,              // профиль у кромки (вода врезается в склон)
}
export const GES = {
  axisZ: 203,            // ось плотины
  x0: -158, x1: -58,     // от западного устоя до фермского холма (восточный конец врезан в гору ~10.4)
  crest: 10.0,           // отметка гребня (дорожка 4.5 м + перила)
  base: -2.0,            // подошва тела (врезано в перемёт)
  spillX0: -139, spillX1: -111,  // два водосливных пролёта
  spillCrest: 6.5,       // порог водослива = уровень воды
  // подходный канал: подводит воду кромки к граням пролётов
  chX0: -139, chX1: -111, chZ0: 186, chZ1: 202, chBed: 4.9,
  // машинный зал (у подошвы, восточнее водослива)
  hallCx: -84, hallCz: 218, hallW: 26, hallD: 13, hallH: 6.6, hallFloor: 1.2,
  // пирс на северном берегу озера (к востоку от трассы Р-1;
  // водолиния у x -96 — z 133.5: настил с 129 до 140 — над водой)
  pierX: -96, pierZ: 133,
}

// ------------------------------------------------------------
// v56 «КЛЁВ»: ОСТРОВ «КАРАСЬ» — рыбацкий островок в центре
// «ТИХОГО»: ядро r 7 — вершина 9.2 (на 2.7 м над зеркалом),
// кольцо бленда до 11.5 — вода 6.5 режет его на ~r 9: пологий
// пляж со всех сторон. На острове — хижина рыбака с лутом,
// вешала для сетей, спот рыбалки на западном пляже. Доступ —
// вплавь или на ВЁСЕЛЬНОЙ ЛОДКЕ от пирса ГЭС
// ------------------------------------------------------------
export const ISLAND_K = {
  cx: -104, cz: 164,
  h: 9.2, r: 7, blend: 11.5,
}
// v56: подъездная грунтовка к пирсу ГЭС — от Р-1 по сухому
// склону северного берега (высоты 6.4→7.9, весь путь по суше —
// зонд scripts/v56_probe.ts; как OILFIELD_PATH v54)
export const GES_PATH: [number, number][] = [
  [-117, 103], [-112, 108], [-107, 113], [-103, 118], [-99, 124], [-97, 129],
]
// v56: стоянка ВЁСЕЛЬНОЙ ЛОДКИ у западного края пирса (носом
// на юг, в озеро; под килём ~2.3 м — зонд v56_probe)
export const ROWBOAT_SPOT = { x: -98.7, z: 137.6, yaw: 0.0 }

// ------------------------------------------------------------
// v59 «СТРЕЛА-2»: стоянки ВЕЛОСИПЕДОВ «СТРЕЛА» — 8 точек по
// острову (зонд v59_probe_bikes: сухо, ровно, вне полотен).
// Свалка и Парк — по 2 (прокат у аллеи + веломастерская),
// остальные — «бросили у дороги». yaw — произвольный из спавна
// ------------------------------------------------------------
export const BICYCLE_SPOTS: { x: number; z: number }[] = [
  { x: 140, z: 473 },     // Парк «ЛУЧ» — прокат у аллеи (стойка рядом)
  { x: 146, z: 478 },     // Парк «ЛУЧ» — второй у стойки
  { x: -540, z: 462 },    // Каменка — у дороги
  { x: 160, z: 205 },     // Санаторий — променад
  { x: -60, z: 442 },     // Разъезд «ПОЛДЕНЬ» — у вокзала
  { x: -265, z: -290 },   // Метеостанция «ВЕЕР» — у домика
  { x: -90, z: 200 },     // ГЭС «ПРИЛИВ» — двор машинного зала
  { x: -607, z: 80 },     // Свалка «ОТВАЛ» — у веломастерской
]

// ------------------------------------------------------------
// v71 «КОНТУР»: ГСК — гаражный кооператив в пустом кармане
// запада (зонд v71_probe_map: (-602,-106) ровная суша 90×90,
// до Карьера 150 м, Маяка/Свалки ≥200). «Западный куст
// механизации»: карьер → ГСК → свалка
// ------------------------------------------------------------
export const GARAGES = {
  x: -614, z: -110, baseH: 6.2,
  rowAz: -118.8, rowBz: -101.2,  // центры рядов ракушек
  openA: [1, 5], openB: [3],    // боксы с поднятыми воротами
  rampX: -601.5, rampZ: -110,   // смотровая эстакада (восток улицы)
  hutX: -635.5, hutZ: -121.5,  // караулка-контора (дверь на восток)
  shedX: -635.5, shedZ: -98.2, // кладовая запчастей
}
export const GARAGE_SPOTS: { kind: 'moto' | 'buggy'; x: number; z: number; yaw: number }[] = [
  { kind: 'moto', x: -620.2, z: -109.5, yaw: 0.15 },   // у открытого бокса A1
  { kind: 'buggy', x: -608, z: -110.5, yaw: Math.PI + 0.4 },
]

export interface TownLayout {
  name: string; x: number; z: number; flat: number; baseH: number
  tier: LootTier; buildingCount: number; radius: number; kind: TownKind
  /** v54: центр/радиус ДЛЯ НАВИГАТОРА «МЕСТО ·» — если реальная
   *  геометрия локации разошлась с layout-центром флаттена
   *  (санаторий: v27-уворот дороги унёс корпуса на 14 м к югу,
   *  пирс вообще за radius 44 — на нём показывало
   *  «САНАТОРИЙ «СОСНОВЫЙ» · ~104 М» внутри самой локации) */
  navX?: number; navZ?: number; navR?: number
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
  { name: 'САНАТОРИЙ «СОСНОВЫЙ»', x: 145, z: 178, flat: 56, baseH: 5.5, tier: 'mid', buildingCount: 0, radius: 44, kind: 'sanatorium', navX: 160, navZ: 195, navR: 62 },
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
  // v44 «ЛУЧ»: 22-я локация — заброшенный парк культуры и отдыха
  // на южном обрыве (плато 9.2 м, вода в ~110 м к югу — колесо
  // обозрения висит над морем). flat-круг ПОЛНОСТЬЮ изолирован:
  // до Железногорска (flat 160) 259−160=99 м, до Разъезда (95)
  // 92 м, до Тюрьмы (92) 125 м — швов с чужими флаттенами нет.
  // Трасса Р-21 от Железногорска (259 м по суше, без воды — мост
  // не нужен). Весь реквизит вручную (колесо/карусель/будки)
  { name: 'ПАРК «ЛУЧ»', x: 120, z: 490, flat: 62, baseH: 9.2, tier: 'mid', buildingCount: 0, radius: 55, kind: 'park' },
  // v49 «ВЕЕР»: 23-я локация — метеостанция на высшей точке острова
  // (холм 29 м). Анемометр/флюгер ЖИВЫЕ (анимация в game.ts по
  // meteoAnim): чашки крутятся быстрее в дождь, флюгер держит ветер.
  // Лут: домик наблюдателя (mid/common) + щит АКБ (mid)
  { name: 'МЕТЕОСТАНЦИЯ «ВЕЕР»', x: METEO.x, z: METEO.z, flat: 30, baseH: METEO.baseH, tier: 'mid', buildingCount: 0, radius: 16, kind: 'meteo' },
  // v54 «ВЫМПЕЛ»: 24-я локация — нефтегазовый промысел на
  // полуострове над южной бухтой. flat 55: флаттен-запас до
  // Разъезда (95) = 44 м, до Парка (62) = 81, до Фермы (100) =
  // 126, до Тюрьмы (92) = 194. Вода в 40 м к востоку — факел
  // отражается в бухте; грунтовка OILFIELD_PATH от Разъезда
  { name: 'НЕФТЕПРОМЫСЕЛ «ВЫМПЕЛ»', x: OILFIELD.x, z: OILFIELD.z, flat: 55, baseH: OILFIELD.baseH, tier: 'mid', buildingCount: 0, radius: 40, kind: 'oilfield' },
  // v55 «ПРИЛИВ»: 25-я локация — ГЭС на реке в юго-западной долине:
  // водохранилище «ТИХОЕ» (вода 6.5), плотина с гребнем-променадом,
  // водослив-водопад в эстуарий, машинный зал у подошвы, пирс.
  // flat 12 на оси (крошечный — вся геометрия вручную, чаша уже
  // сделала берега). Изоляция флаттена: до Фермы (100) 112 м, до
  // Лугового (120) 290, до Разъезда (95) 232 — чисто.
  // v56: navR 46→82 — пирс (73 м от nav-центра) показывал
  // «ГЭС «ПРИЛИВ» · 73 М» ВНУТРИ своей же локации (класс v54-фикса
  // санатория: nav-центр разошёлся с реальной геометрией)
  { name: 'ГЭС «ПРИЛИВ»', x: -115, z: 205, flat: 12, baseH: 4.9, tier: 'mid', buildingCount: 0, radius: 30, kind: 'ges', navX: -110, navZ: 205, navR: 82 },
  // v56 «КЛЁВ»: 26-я локация — рыбацкий остров в центре «ТИХОГО»:
  // хижина рыбака с сетями, лут mid/common, спот рыбалки на
  // западном пляже. Доступ — вплавь/на вёсельной лодке от пирса
  // (flat 0 — рельеф острова уже в чаше, вся геометрия вручную;
  // radius 12 гоняет деревья/кусты от кромки — остров «лысый»,
  // берёзы ставим вручную)
  { name: 'ОСТРОВ «КАРАСЬ»', x: -104, z: 164, flat: 0, baseH: 9.2, tier: 'mid', buildingCount: 0, radius: 12, kind: 'island', navX: -104, navZ: 164, navR: 18 },
  // v59 «ОТВАЛ»: 27-я локация — муниципальная свалка на западном
  // берегу, в последнем пустом сухом кармане острова (зазоры от
  // чужих флаттенов: Карьер 38 м, Маяк 180+; дорог нет — свалку
  // вынесли «за город», добираться по бездорожью/велосипедом).
  // Террасы лома, козловой кран с магнитом, пресс-кузовов,
  // сторожка с лутом, веломастерская (там же стоят «СТРЕЛЫ»).
  // flat 42: весь диск на сухом склоне 4–8 м, берег не трогаем
  { name: 'СВАЛКА «ОТВАЛ»', x: -610, z: 95, flat: 42, baseH: 5.5, tier: 'mid', buildingCount: 0, radius: 30, kind: 'junkyard', navX: -610, navZ: 95, navR: 34 },
  // v62 «ФАКЕЛ»: 28-я локация — СИГНАЛЬНАЯ ВЫШКА «ФАКЕЛ» на мысу
  // восточной бухты: пожарно-дозорная вышка лесника (дерево, 18,5 м,
  // кабина-гнездо с круговым обзором, два наружных марша — паттерн
  // v58 «ПРЫЖОК»). Фирменный лут наверху — СИГНАЛЬНЫЕ 26,5 мм к РСП
  // «ЗАРНИЦА» (сигнальная тема: днём флаг, ночью огонь). flat 38
  // поднимает кромку бухты на 6,5 — песчаный мыс; изоляция от
  // чужих флаттенов: Аэродром (150) 164−38 ≥ 150 — только бленд-
  // пояса, Дубки (130) 209 ≥ 168, дорог нет (безшосейная глушь)
  { name: 'ВЫШКА «ФАКЕЛ»', x: SIGNAL.x, z: SIGNAL.z, flat: 38, baseH: SIGNAL.baseH, tier: 'mid', buildingCount: 0, radius: 26, kind: 'signal' },
  // v63 «ФИЛИН»: ПИОНЕРЛАГЕРЬ «ВЁСНА» — 29-я локация, лесная поляна
  // (Метео 133 м, Луговое 151, Карьер 163 — флаттен-изоляция чиста;
  // флаттен 95 вырезает террасу 22 м на юго-западном склоне холма).
  // Корпуса/столовая/линейка/кострище/спортплощадка — весь реквизит
  // вручную (блок ниже); ГАРАНТИРОВАННЫЙ дрон «ФИЛИН» у вожатского
  // стола (кружок юных техников). Дорога Р-22 от ЛУГОВОГО
  { name: 'ПИОНЕРЛАГЕРЬ «ВЁСНА»', x: -330, z: -180, flat: 95, baseH: 22, tier: 'mid', buildingCount: 0, radius: 58, kind: 'camp' },
  // v64 «ФАСАД»: ЧАСОВНЯ «НИКОЛА» — 30-я локация, холм у Радиостанции
  // (146 м) между Железногорском/Портом/Аэродромом (флаттен-изоляция:
  // Радио 100≥85, Аэродром 173≥150, Порт 138≈140 — только бленд-пояса
  // при k≈0.03, невидимо). v68 «КОЛОС»: по репорту игрока часовня
  // «НИКОЛА» (воссозданная в v64 на месте снесённой в v39) СНОВА
  // снесена — на её месте ЗЕРНОВОЙ ЭЛЕВАТОР «КОЛОС» (32-я тема
  // агро-промышленности острова: ФЕРМА→ЛУГОВОЕ→КОЛОС): кирпичная
  // башня 22 м с 4-маршевой лестницей-обходом на галерею, ряд
  // силосов с надсилосной галереей, весовая с РЫЧАГОМ НОРИИ
  // ([F] — грохот/зерно-струя: приманка ботов 120 м), зерно-горка.
  // Дорог нет (заметность — миникарта + пиктограмма-силосы)
  { name: 'ЭЛЕВАТОР «КОЛОС»', x: 370, z: 30, flat: 46, baseH: 11.5, tier: 'mid', buildingCount: 0, radius: 46, kind: 'elevator' },
  // v65 «ВЫСОТКА»: 31-я локация — панельный ДОЛГОСТРОЙ на восточной
  // окраине ЖЕЛЕЗНОГОРСКА (130 м от центра; здания города не выходят
  // за ~106 м — генератор держит след в полностью плоском круге
  // radius). Стоит на городской равнине 10.5 м: 30 этажей × 3 м =
  // 90 м + башенный кран 95 м — высшая точка острова, виден со всего
  // региона. Изоляция: вода восток/юг ≥ 28 м (зонд v65_probe2),
  // флаттен-пояса Ж-ска касается только блендом при равных высотах.
  // Грузовой подъёмник [F]: остановки 1/10/20/КРЫША; консольные
  // ПАЛУБЫ 10/20 этажей (открытые перекрытия с лутом), на крыше —
  // военный лут + ГАРАНТИРОВАННАЯ аптечка у будки ВШЭ. Прыжок с
  // ярусов = свободное падение (v58) + парашют. Дороги нет —
  // подъезд пешком от Ж-ска (130 м равнины); деревья чистит
  // onRoadOrTown radius 34 + 12
  { name: 'ВЫСОТКА «КОЛЬЦО»', x: 478, z: 428, flat: 46, baseH: 10.5, tier: 'mid', buildingCount: 0, radius: 34, kind: 'highrise' },
  // v71 «КОНТУР»: 32-я локация — ГАРАЖНО-СТРОИТЕЛЬНЫЙ КООПЕРАТИВ
  // «КОНТУР» в последнем пустом кармане запада (зонд v71_probe_map:
  // (-602,-106), 42 клетки×20 м ровной суши, до Карьера 150 м).
  // 2 ряда «ракушек» с проулком-«улицей», 3 бокса с поднятыми
  // воротами (лут внутри, военный схрон в южной), смотровая
  // эстакада, караулка/кладовая (двери [F]), ГАРАНТИРОВАННЫЕ
  // мотоцикл «ВЕПРЬ» + багги «ШИЛО» в проулке. Дорог нет
  // (как свалка v59 — «за город»); деревья чистит radius 34
  { name: 'ГСК «КОНТУР»', x: -614, z: -110, flat: 46, baseH: 6.2, tier: 'mid', buildingCount: 2, radius: 34, kind: 'garages', navX: -614, navZ: -110, navR: 40 },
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

// ------------------------------------------------------------
// v48 «ВОЛНА»: ШХЕРЫ — островки в открытом море западного берега.
// Три каменные шапки над ровным дном (−3.6): юго-западнее пирса
// Каменки (рыбацкий «схрон»), малый камень на полпути к маяку и
// скала у фарватера маяка «РУМБ». Изоляция проверена скриптом
// v48_probe: до чужих флаттенов ≥72 м, до осей дорог ≥124 м,
// вся акватория вокруг — сплошная вода (−3.6). Достижимы КАТЕРОМ
// «СТРИЖ»: у пирса Каменки появляется третья стоянка (BOAT_SPOTS,
// носом на запад) — морская экспедиция «пирс → шхеры → маяк».
// Бленд-кольцо 0.8r (подводный склон к дну без обрывов — как
// полка санатория, «бленд гарантированно доходит до нуля»).
// ------------------------------------------------------------
export const ISLETS: { name: string; x: number; z: number; r: number; h: number; tier: LootTier }[] = [
  // «Шхера Беляк» — самая большая: песчаная вершинка, пара сосен,
  // перевёрнутая вельбот-развалюха, 2 точки лута (mid/common).
  // x=−740: внутри меша рельефа (±800) И канваса миникарты
  // (cx = −740·0.4+320 = 24 — точка и подпись видны целиком)
  { name: 'ШХЕРА «БЕЛЯК»', x: -740, z: 570, r: 22, h: 5.2, tier: 'mid' },
  // «Камень Губастый» — голый риф на полпути к маяку (только common)
  { name: 'КАМЕНЬ «ГУБАСТЫЙ»', x: -740, z: 168, r: 13, h: 3.9, tier: 'common' },
  // «Румбовская скала» — военный «схрон» (military). 128 м от маяка:
  // плато маяка тянется до 55 м + наш бленд 30 м + 40 м воды —
  // настоящая протока, а не сухая коса (проверено v48_probe)
  { name: 'РУМБОВСКАЯ СКАЛА', x: -740, z: -260, r: 17, h: 4.4, tier: 'military' },
  // v230 «СЕВЕРНЫЕ ШХЕРЫ» (выбор юзера: «вариант 3 + 5 мне нравится»):
  // +4 малых островка вдоль северного берега, дуга от Румбовской
  // к Карьеру — цепочка «гротов» для заплывов/снайперских гнёзд.
  // Все в пределах меша (±800) и канваса миникарты; изоляция ≥60 м
  // между собой и ≥55 м от плато Маяка (проверено ниже v230_probe)
  { name: 'ШХЕРА «КОРШУН»', x: -742, z: -430, r: 12, h: 3.6, tier: 'common' },
  { name: 'ШХЕРА «СЕЛЬДЬ»', x: -690, z: -560, r: 10, h: 3.2, tier: 'common' },
  { name: 'КАМЕНЬ «ПРИБОЙ»', x: -590, z: -650, r: 14, h: 4.1, tier: 'mid' },
  { name: 'ШХЕРА «ДВУХГОРБАЯ»', x: -460, z: -690, r: 16, h: 4.6, tier: 'mid' },
]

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

// ------------------------------------------------------------
// v242 «САНКИ»: точки спавна санок «ЛД-1» (только зимой): ВЕРШИНЫ
// холмов с чистым склоном вниз. Спавн — спавнером транспорта
// (vehicles.ts, isWinter-гейт), точки статические — по ним и лёд
// моря виден внизу, и склон читается. yaw — носом ВНИЗ по склону
// (направление катания): юзер сел и поехал
// ------------------------------------------------------------
export const SLED_SPOTS: { x: number; z: number; yaw: number }[] = [
  // Метеостанция «ВЕЕР» (холм 29 м — высшая точка): склон на юг
  // к Р-3, длинный разбег ~200 м до дороги
  { x: -272, z: -288, yaw: 0.25 },
  // Обсерватория «ЗЕНИТ» (плато 16.5): склон на юго-восток к заливу
  { x: -146, z: -412, yaw: 0.79 },
  // Элеватор «КОЛОС» (холм 11.5 над бухтой): склон на юг к воде
  { x: 372, z: 26, yaw: 0.1 },
  // Плотина ГЭС «ПРИЛИВ» (гребень 10): скат по гребню к западному
  // устою — короткий спуск, зато видно водослив
  { x: -150, z: 203, yaw: -Math.PI / 2 },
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
// v44 «ЛУЧ»: геометрия парка культуры и отдыха «ЛУЧ» — 22-я
// локация на южном обрыве (плато 9.2 м; вода в ~110 м к югу —
// колесо обозрения «висит» над морем, видно с Тюрьмы и с залива).
// Р-21 подходит с северо-востока от Железногорска (259 м, суше).
// Колесо: ступица 11.5 м, R 8.6 → верх ~29.5 м НУМ; кабинки
// висят на 1 м над землёй в нижней точке. Карусель R 5.6 с 6
// лошадками; качели; билетная будка; 2 ларька; портал «1961»;
// ограда-живая изгородь R 46 с проёмом под Р-21; служебный
// балкон южной опоры колеса (лестница, лут). Анимация —
// game.ts по world.parkAnim (колесо/кабинки/карусель/лошадки)
// ------------------------------------------------------------
export const PARK = {
  x: 120, z: 490, baseH: 9.2,
  // колесо обозрения (южнее центра — над обрывом)
  wheelX: 120, wheelZ: 512,
  wheelR: 8.6, hubH: 11.5,
  gondolas: 8,
  gondolaColors: [0xb03028, 0x2a6a9a, 0x3f7a3a, 0xb08a2a],
  wheelSpin: 0.10,          // рад/с — оборот ~63 с
  // карусель (запад)
  carouselX: 88, carouselZ: 490,
  carouselR: 5.6, horses: 6,
  carouselSpin: 0.45,       // рад/с
  // качели (юго-восток), будка (у въезда), ларьки, балкон
  swingX: 152, swingZ: 505,
  boothX: 165, boothZ: 480,
  kiosk1X: 103, kiosk1Z: 498, kiosk2X: 103, kiosk2Z: 517,
  balconyY: 5.76,           // служебный балкон южной опоры
  plazaZ: 498, plazaR: 8.5, // плаза-диск (центр дороги)
  hedgeR: 46,
  // v45: фонтан в центре плазы (струя пульсирует — parkAnim.jet)
  fountainR: 2.9,
  // v58 «ДЕСАНТ»: ВЫШКА ДЕСАНТА «ПРЫЖОК» на юго-восточном газоне:
  // марш 1 (юг, на восток) → учебная площадка 12.2 м → марш 2
  // (север, на запад) → боевая 24.3 м с прыжковым проёмом на юг.
  // Прыжок — честное свободное падение v58 (автораскрытие 110 м
  // срабатывает сразу → купол → фларе). Мишень — на газоне к югу
  jumpTowerX: 148, jumpTowerZ: 522,
}

// ------------------------------------------------------------
// v45 «ПРОКАТ»: ТИР «МИШЕНЬ» — стрелковый павильон парка
// (северо-западный газон; прилавок смотрит на юг, огонь по
// уткам на 12–18 м). Геометрия — tir.ts (TirSystem), здесь —
// константы (лут-точки мирового уровня + мишени для тестов).
// Утки: цикл поднят upT / спрятана downT (вразнобой — фаза i·1.7);
// сбитая отдыхает knockRest, затем встаёт. Приз — каждое
// prizeEvery-е попадание (бинт/патроны/болты на прилавок)
// ------------------------------------------------------------
export const TIR = {
  x: 100, z: 469.5,           // прилавок (навес + табличка)
  duckY: 1.15,                // высота уток над землёй
  ducks: [
    { x: 93.0, z: 481.5 },
    { x: 96.5, z: 486.5 },
    { x: 100.0, z: 483.0 },
    { x: 103.5, z: 487.5 },
    { x: 107.0, z: 482.0 },
  ] as { x: number; z: number }[],
  upT: 4.0, downT: 2.6,       // цикл утки, с
  knockRest: 3.0,             // сбитая лежит, с
  prizeEvery: 3,              // приз каждое N-е попадание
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
// v69 «ВХОД» (репорт «туннель у тюрьмы не могу войти из 2 сторон»):
// нижние ступени трапов опущены на отметку ПОЛА 3.0 (v34 держала
// их на 3.5 — у устья голова игрока 1.8+3.5 = 5.3 чиркала
// потолок, перемычка блокировала горизонталь — вход был замурован
// с обеих сторон); крышки-щиты откинуты В СТОРОНУ от проёмов
// (читались как «заваренные»); тачка вплотную к восточной стене.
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
  rungs: 11, rise: 0.6, run: 0.4, // v69 «ВХОД»: трап 56°, 11×0.4 = 4.4 — ТОЧНОЕ
                          // перекрытие проёма в проекции сверху
                          // (мембрана рельефа не просвечивает);
                          // НИЖНЯЯ ступень — НА ПОЛУ хода 3.0 (v34
                          // давала 3.5: голова игрока 1.8+3.5 = 5.3
                          // чиркала потолок/перемычку устья — вход
                          // был замурован с ОБЕИХ сторон, репорт v69)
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

// ------------------------------------------------------------
// v46 «МУРАВЕЙ»: УЗКОКОЛЕЙКА разъезда «ПОЛДЕНЬ» — данные пути
// для КАТАЕМОЙ дрезины (drezina.ts) и юнит-тестов. Геометрия
// рельсов в buildWorld использует те же формулы (rux/ruz/railY).
// Путь: станция (-60,430) → лесопогрузка (92,283), ~211 м.
// ------------------------------------------------------------
const RAIL_ST = TOWNS_LAYOUT.find(t => t.kind === 'railway')!
export const RAILWAY = { sx: RAIL_ST.x, sz: RAIL_ST.z, ex: 92, ez: 283 }
export const RAIL_LEN = Math.hypot(RAILWAY.ex - RAILWAY.sx, RAILWAY.ez - RAILWAY.sz)
export const RAIL_UX = (RAILWAY.ex - RAILWAY.sx) / RAIL_LEN
export const RAIL_UZ = (RAILWAY.ez - RAILWAY.sz) / RAIL_LEN
/** высота головки рельса на дистанции s от станции (как в buildWorld) */
export function railYAt(s: number): number {
  return Math.max(terrainHeight(RAILWAY.sx + RAIL_UX * s, RAILWAY.sz + RAIL_UZ * s), 0.4) + 0.09
}
/** точка пути на дистанции s (сторонa side — поперечный вынос) */
export function railPoint(s: number, side = 0, out?: THREE.Vector3): THREE.Vector3 {
  const px = -RAIL_UZ, pz = RAIL_UX
  const x = RAILWAY.sx + RAIL_UX * s + px * side
  const z = RAILWAY.sz + RAIL_UZ * s + pz * side
  const y = railYAt(s)
  if (out) return out.set(x, y, z)
  return new THREE.Vector3(x, y, z)
}

// v46 «РЫБАЛКА»: точки ужения (наполняются в buildWorld: пирс
// Каменки строится там же; карьер/санаторий — существующие
// постройки). fishing.ts строит снасти и мини-игру.
export interface FishingSpot {
  name: string
  x: number; z: number; y: number   // где стоит рыбак
  yaw: number                        // куда забрасывает (в воду)
  pier?: boolean                     // новый пирс Каменки
}
export const FISHING_SPOTS: FishingSpot[] = []

/** v163 «ПОЛИЦЕЙСКИЙ»: якоря лежачих полицейских для физики
 *  транспорта (профиль гребня в подвеске) и живых тестов */
export interface BumpSpot {
  x: number; z: number; y: number   // центр гребня (земля)
  ux: number; uz: number            // ось дороги (вдоль)
  h: number                         // высота гребня (0.26)
}
export const BUMP_SPOTS: BumpSpot[] = []

/** v46: отладочные якоря построенных фиксов (для юнит-тестов) */
export const V46_DEBUG: { boothY: number; towerWx: number; towerWz: number; pierDeckY: number } = {
  boothY: 0, towerWx: 0, towerWz: 0, pierDeckY: 0,
}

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
  [21, 3], // v44: Р-21 Парк «ЛУЧ» — Железногорск (городской парк на обрыве)
  [28, 7], // v63: Р-22 Пионерлагерь «ВЁСНА» — Луговое (лесная дорога к поляне лагеря)
]

export function isWater(x: number, z: number): boolean {
  // v239 «ЗИМА»: для РАЗМЕЩЕНИЯ (лут, точки высадки, деревья) водоём
  // остаётся водоёмом и под льдом — суше он не становится
  return openWaterSurfaceAt(x, z) !== null
}

/** v55 «ПРИЛИВ»: уровень водной поверхности в точке (м) или null,
 *  если суша. Море — 0 (как всегда), водохранилище «ТИХОЕ» — 6.5
 *  (чашка + подходный канал; дно чаши выше зеркала — берег).
 *  ЕДИНЫЙ источник для: плавания игрока, избегания воды ботами/
 *  фауной, спавна деревьев/лута/точек высадки, аирдропа и бомб
 *  красной зоны. Суша у кромки (дно ≥ зеркало) — null */
export function waterSurfaceAt(x: number, z: number): number | null {
  // v239 «ЗИМА»: вода замёрзла — ОТКРЫТОЙ воды нет: ни плавания, ни
  // «глубины» для машин и ботов, ни брызг. Лёд — твёрдая опора
  // (iceTopAt + bridges.groundHeight); само зеркало водоёма живёт
  // в openWaterSurfaceAt (геометрия льда строится по нему)
  if (isWinter()) return null
  return openWaterSurfaceAt(x, z)
}

/** летнее зеркало водоёма (м) или null — суша. Море — 0,
 *  водохранилище «ТИХОЕ» и подходной канал ГЭС — 6.5 */
export function openWaterSurfaceAt(x: number, z: number): number | null {
  const R = RESERVOIR
  const d = Math.hypot((x - R.cx) / R.rx, (z - R.cz) / R.rz)
  if (d < 0.99) {
    return terrainHeight(x, z) < R.water - 0.15 ? R.water : null
  }
  const G = GES
  if (x > G.chX0 && x < G.chX1 && z > G.chZ0 && z < G.chZ1 + 1) {
    return terrainHeight(x, z) < R.water - 0.15 ? R.water : null
  }
  return terrainHeight(x, z) <= 0.15 ? 0 : null
}

/** v239 «ЗИМА»: верх льда в точке (м) или null — суша/лето.
 *  Лёд лежит на летнем зеркале + ICE_T: море, «ТИХОЕ», канал ГЭС,
 *  пруд карьера — всё, что было водой */
export function iceTopAt(x: number, z: number): number | null {
  if (!isWinter()) return null
  const w = openWaterSurfaceAt(x, z)
  return w === null ? null : w + ICE_T
}

/** v239: уровень «поверхности водоёма» для предметов НА воде (чайки,
 *  поплавок удочки): летом — вода, зимой — верх льда */
export function waterLevelAt(x: number, z: number): number | null {
  return isWinter() ? iceTopAt(x, z) : openWaterSurfaceAt(x, z)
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
  // v54 «ВЫМПЕЛ»: грунтовка промысла — как карьерная (лента 8.5 м)
  ...OILFIELD_PATH.slice(0, -1).map((p, i) => ({
    ax: p[0], az: p[1], bx: OILFIELD_PATH[i + 1][0], bz: OILFIELD_PATH[i + 1][1], hw: 4.25,
  })),
  // v56 «КЛЁВ»: подъезд к пирсу ГЭС — как карьерная (лента 8.5 м)
  ...GES_PATH.slice(0, -1).map((p, i) => ({
    ax: p[0], az: p[1], bx: GES_PATH[i + 1][0], bz: GES_PATH[i + 1][1], hw: 4.25,
  })),
  ...ARTESIAN_PATH.slice(0, -1).map((p, i) => ({
    ax: p[0], az: p[1], bx: ARTESIAN_PATH[i + 1][0], bz: ARTESIAN_PATH[i + 1][1], hw: 1.6,
  })),
]

// v44 «ЛУЧ»: список полей (пшеничные лоскуты) — для юнит-тестов
// «поле не на дороге» (заполняется addField в buildWorld)
export const FIELDS: { cx: number; cz: number; w: number; d: number }[] = []

// v47 «СТАЯ»: стога сена (факт координаты для юнит-тестов — дороги/
// строения/хуторы/высота; заполняется в buildWorld)
export const HAYSTACKS: { x: number; z: number }[] = []

// v50 «ГРИБ»: съедобные грибы — лут-споты «тихой охоты» (факт
// координат для юнит-тестов — дороги/вода/карта; заполняется
// в buildWorld). Гарантированная ГРИБНАЯ ПОЛЯНА — в списке
// MUSHROOM_GLADE {x,z} (после поиска в buildWorld)
export const MUSHROOMS: { x: number; z: number }[] = []
export const MUSHROOM_GLADE: { x: number; z: number; found: boolean } = { x: 0, z: 0, found: false }

// v44 «ЛУЧ»: сэмплы проводов ЛЭП (x,y,z тройками) — для юнит-теста
// клиренса над рельефом/дорогами (заполняется powerLineAlong)
export const POWER_WIRE_PTS: number[] = []

/** расстояние точка→отрезок в плане (v168: экспорт — грязь на грунтовках) */
export function distToSeg2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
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
  // v54 «ВЫМПЕЛ»: грунтовка промысла — сплайн по гребню от Разъезда
  // (профиль 6.5→9.5 м, весь по суше; флаттен-бленды промысла
  // подхватят последние 15 м у площадки)
  {
    const curve = new THREE.CatmullRomCurve3(
      OILFIELD_PATH.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3)
    const n = Math.max(8, Math.ceil(curve.getLength() / STEP))
    const sp = curve.getSpacedPoints(n)
    carvePolyline(sp.map(p => p.x), sp.map(p => p.z), false)
  }
  // v56 «КЛЁВ»: подъезд к пирсу ГЭС — сплайн по сухому склону
  // северного берега «ТИХОГО» (6.4→7.9 м, весь по суше — v56_probe)
  {
    const curve = new THREE.CatmullRomCurve3(
      GES_PATH.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3)
    const n = Math.max(8, Math.ceil(curve.getLength() / STEP))
    const sp = curve.getSpacedPoints(n)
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
    case 'park': return 'shed' // v44 «ЛУЧ» (buildingCount 0 — весь реквизит вручную)
    case 'signal': return 'shed' // v62 «ФАКЕЛ» (buildingCount 0 — башня вручную)
    case 'camp': return 'shed' // v63 «ВЁСНА» (buildingCount 0 — корпуса вручную)
    case 'elevator': return 'shed' // v68 «КОЛОС» (buildingCount 0 — элеватор вручную)
    case 'highrise': return 'shed' // v65 «ВЫСОТКА» (buildingCount 0 — высотка вручную)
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
  // v59 «ОТВАЛ»: свалка — два здания ФИКСИРОВАННО (как карьер):
  // сторожка у ворот и веломастерская у северного забора. Цикл
  // сборки зданий поднимет их с дверями/лутом автоматически
  {
    const j = towns.find(t => t.kind === 'junkyard')
    if (j) {
      j.buildings.length = 0
      j.buildings.push({ cx: -586, cz: 84, w: 6, d: 5, h: 3, rot: 0, doorSide: 3, type: 'house' })      // сторожка (дверь на юг)
      j.buildings.push({ cx: -614, cz: 73.5, w: 4.6, d: 3.4, h: 2.6, rot: 0, doorSide: 1, type: 'shed' }) // веломастерская (дверь на юг)
    }
  }
  // v71 «КОНТУР»: ГСК — здания фиксированно (как свалка): караулка-
  // контора у СЗ угла и кладовая запчастей у ЮЗ; цикл сборки
  // поднимет их с дверями [F]/окнами/лутом автоматически
  {
    const gsc = towns.find(t => t.kind === 'garages')
    if (gsc) {
      gsc.buildings.length = 0
      // doorSide 1 = ВОСТОК (живой зонд v71_diag: 3 = запад)
      gsc.buildings.push({ cx: -635.5, cz: -121.5, w: 3.6, d: 2.8, h: 2.5, rot: 0, doorSide: 1, type: 'house' }) // караулка (дверь на восток — в проулок)
      gsc.buildings.push({ cx: -635.5, cz: -98.2, w: 4.2, d: 3.2, h: 2.6, rot: 0, doorSide: 1, type: 'shed' })   // кладовая (дверь на восток)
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
  // v17 «БЕРЁЗА»: у аэродрома здания не «кольцом», а ФИКСИРОВАННО —
  // ангары вдоль ВПП (воротами на полосу), КПП-штаб у дороги Р-14,
  // сараи-склады. Случайное кольцо перекрывало бы полосу и рулёжку.
  // v55 БАГФИКС «фантомные ангары на карте»: переопределение жило
  // в buildWorld над СВОИМ экземпляром towns, а renderMinimap зовёт
  // generateTowns() ЗАНОВО — на карте M рисовалось случайное кольцо
  // из 5 «ангаров», которых в мире нет (настоящие — фиксированные
  // координаты). Перенесено внутрь generateTowns — как у карьера
  // (v24), обсерватории (v25) и санатория (v26): карта = мир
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
  return towns
}

// ------------------------------------------------------------
// Построение сцены
// ------------------------------------------------------------

/** v78 «СИЯНИЕ»: метеор из пула — штрих «падающей звезды»
 * (start→end за life секунд; quat ставится при спавне так, что
 * длинная ось плоскости смотрит вдоль полёта, а лицом — к камере) */
export interface MeteorVisual {
  mesh: THREE.Mesh
  mat: THREE.MeshBasicMaterial
  start: THREE.Vector3
  end: THREE.Vector3
  life: number
  t: number
}

export interface WorldData {
  colliders: Collider[]
  lootSpots: LootSpot[]
  /** v179 «ФИКС ПРОВАЛИВАНИЯ»: сэмплер ВИДИМОГО рельефа (билиней
   *  по сетке террейн-меша) — по нему ставится вся природа и
   *  объекты, чтобы не утопать на склонах до 2 м */
  meshHeight: (x: number, z: number) => number
  towns: Town[]
  /** v16 «ЗАПРАВКА»: точки взрывных бочек (у складов и АЗС) */
  barrelSpots: { x: number; z: number }[]
  minimapImage: HTMLCanvasElement
  terrainMesh: THREE.Mesh
  waterMesh: THREE.Mesh
  waterUniforms: { uTime: { value: number }; uSkyTint: { value: THREE.Color } }
  skyMesh: THREE.Mesh
  sunGroup: THREE.Group
  skyUniforms: {
    topColor: { value: THREE.Color }; bottomColor: { value: THREE.Color };
    /** v185 «ЖИВОЕ НЕБО»: динамика купола (см. шейдер купола) */
    uSunDir: { value: THREE.Vector3 }
    uSunCol: { value: THREE.Color }
    uNightK: { value: number }
    uCloudK: { value: number }
    uRain: { value: number }
    uTime: { value: number }
    uCamPos: { value: THREE.Vector3 }
  }
  roads: THREE.Group
  /** v167 «МОКРЫЙ АСФАЛЬТ»: материалы дорожных плит — game.ts
   *  затемняет в дождь (мокрый асфальт темнее и блестит) и
   *  возвращает сухой тон при высыхании */
  roadMats: THREE.MeshLambertMaterial[]
  clouds: THREE.Group
  /** v76 «ЦИКЛОН»: материал облаков — game.ts каждый кадр
   * затемняет/сгущает вату фронтами (дождь/гроза) и возвращает
   * к белизне в ясность */
  cloudMat: THREE.MeshLambertMaterial
  /** v17 «БЕРЁЗА»: стаи чаек — живой фон у побережий (кружат) */
  birds: THREE.Group[]
  /** v60 «ПЛАВНОСТЬ»: стационарные НЕзапечённые группы мира
   * (вышки/турели/дворы/парк/промысел…) — для дистанционного
   * отсечения за туманом в game.ts (как bake-чанки). Анимированные
   * и камера-следящие корни сюда НЕ попадают (см. сборку) */
  staticGroupCull: { obj: THREE.Object3D; cx: number; cz: number; rr: number }[]
  /** v21 «РУМБ»: вращающиеся лучи маяка (анимация в game.ts) */
  beacons: THREE.Group[]
  /** v30 «ВЕТЕР»: вращающиеся роторы турбин (userData.spin, рад/с) */
  turbines: THREE.Group[]
  /** v221: процедурные турбины целиком (башня+гондола+ротор-группы) —
   *  удаляются при успехе HQ-модели, чтобы «старых» под новой не было */
  windProc: THREE.Group[]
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
  /** v78 «СИЯНИЕ»: северное сияние — занавеси-дуги над северным
   * горизонтом (аддитив, следует за камерой; opacity = auroraK ×
   * чистота неба в game.ts); два меша с userData.base */
  aurora: THREE.Group
  auroraMats: THREE.MeshBasicMaterial[]
  auroraTexs: THREE.Texture[]
  /** v78: пул метеоров — редкие «падающие звёзды» (3 штриха,
   * спавн/анимация в game.ts; для тестов: g.meteorSeen) */
  meteorPool: MeteorVisual[]
  /** v78: светлячки — мерцающие огоньки в лугах/парках (ЛУГОВОЕ,
   * ПАРК «ЛУЧ», санаторий); каждый кластер мерцает со своей фазой */
  fireflies: { pts: THREE.Points; mat: THREE.PointsMaterial; phase: number; speed: number }[]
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
  /** v44 «ЛУЧ»: аттракционы парка — колесо (rotation.z), кабинки
   * (контр-вращение + лёгкое покачивание), карусель (rotation.y),
   * лошадки (подпрыгивание по синусу); спины в константах */
  parkAnim: {
    wheel: THREE.Group; gondolas: THREE.Group[]
    carousel: THREE.Group; horses: THREE.Group[]; horseBaseY: number[]
    wheelSpin: number; carouselSpin: number
    /** v45: струя фонтана (пульс масштабом) и связка шаров
     *  у портала (качание) — анимируются в game.ts */
    jet: THREE.Mesh | null; balloons: THREE.Group | null
    /** v58 «ДЕСАНТ»: ветровой конус на боевой площадке вышки
     *  «ПРЫЖОК» — живой, по тому же островному ветру, что конус
     *  ВПП «БЕРЁЗА» и флюгер «ВЕЕРА» (единая погода карты) */
    towerSock: THREE.Group | null
    towerSockCone: THREE.Object3D | null
  }
  /** v49 «ВЕЕР»: приборы метеостанции — анемометр (чашки крутятся
   *  по ветру, быстрее в дождь) и флюгер (держит направление);
   *  анимация в game.ts, как beacons/turbines.
   *  v51 «ИКАР»: + ветровой конус ВПП «БЕРЁЗА» — указывает ПО тому
   *  же островному ветру (единая погода на всю карту), штиль —
   *  повисает, шквал — натягивается горизонтально */
  meteoAnim: {
    anemometer: THREE.Object3D
    vane: THREE.Object3D
    windsock: THREE.Group
    windsockCone: THREE.Object3D
  }
  /** v54 «ВЫМПЕЛ»: механизмы промысла — качалки-насосы (балансир
   *  качает, кривошип крутится) и газовый факел (пламя + свет) */
  oilAnim: {
    jacks: { beam: THREE.Object3D; crank: THREE.Object3D }[]
    flame: THREE.Group
    light: THREE.PointLight
  }
  /** v55 «ПРИЛИВ»: водослив ГЭС — полотнища водопада (текстура
   *  бежит вниз) + «кипение» у подошвы (пульс) + точки спрея */
  gesAnim: {
    sheets: THREE.Mesh[]
    foam: THREE.Mesh[]
    emit: THREE.Vector3[]
  }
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

// v60 «ПЛАВНОСТЬ» БАГФИКС «счётчик ФПС 100 → 40-70»: ключ бакета
// был material.uuid — а в мире ~1300 ОТДЕЛЬНЫХ экземпляров почти
// одинаковых Lambert/Basic материалов (ламповые кэши не везде):
// каждый со своим uuid → синглтон-чанки → 1877 мешей-чанков и
// ~2000+ draw calls на кадр (замер renderer.info: 3024 вызова
// в пике десанта, ~1000 в покое). Теперь склейка идёт по СИГНАТУРЕ
// материала (тип+цвет+эмиссив+текстура+прозрачность+сторона…),
// одинаковые по отрисовке материалы сливаются в один чанк.
// Материалы, которые мутируют ПО ХОДУ МАТЧА (фонари/маяки/
// светопятна — передаются в noMerge), склейке не подлежат.
function materialSignature(m: THREE.Material): string {
  const any = m as unknown as Record<string, unknown>
  const col = any.color && (any.color as THREE.Color).getHexString ? (any.color as THREE.Color).getHexString() : '-'
  const emi = any.emissive && (any.emissive as THREE.Color).getHexString ? (any.emissive as THREE.Color).getHexString() : '-'
  const map = any.map ? (any.map as THREE.Texture).uuid : '-'
  const alphaMap = any.alphaMap ? (any.alphaMap as THREE.Texture).uuid : '-'
  return `${m.type}|${col}|${emi}|${map}|${alphaMap}|${m.vertexColors ? 1 : 0}`
    + `|${m.transparent ? 1 : 0}|${m.opacity ?? 1}|${m.side}`
    + `|${m.blending}|${m.depthWrite ? 1 : 0}|${m.alphaTest ?? 0}|${(any.fog === false) ? 'nf' : 'f'}`
    // v74 «КЕРАМИКА»: детальные материалы (кирпич/черепица/доски)
    // различаются кастомной программой — не сливать их в один бакет
    + `|${m.customProgramCacheKey()}`
}

function bakeStaticRoot(root: THREE.Group, scene: THREE.Scene, noMerge: Set<THREE.Material>): THREE.Mesh[] {
  root.updateMatrixWorld(true)
  const CH = 320
  // v60 «ПЛАВНОСТЬ» ВЕРТЕКС-ЦВЕТНАЯ СКЛЕЙКА: все одноцветные
  // НЕпрозрачные Lambert/Basic материалы мира сливаются в ОДИН
  // общий материал с vertexColors — цвет каждого меша запекается
  // в атрибут цвета вершин. Раньше ~277 оттенков палитры × ~5
  // клеток карты = ~1340 чанков (замер live-прубы), теперь один
  // VC-материал на тип × клетки: ~64-100 чанков на весь мир.
  // Гарантии паритета: Lambert/Basic умножают diffuse на цвет
  // вершины — идентичная математика освещения; цвет берём из
  // mat.color (уже в linear-пространстве, как требует шейдер).
  // НЕ склеиваем: материалы с текстурой/эмиссивом/прозрачностью/
  // polygonOffset/DoubleSide/vertexColors/fog:false и всё, что
  // мутирует по ходу матча (noMerge — фонари/маяки/светопятна).
  const vcLambert = new THREE.MeshLambertMaterial({ vertexColors: true })
  const vcBasic = new THREE.MeshBasicMaterial({ vertexColors: true })
  const canVertexColor = (mat: THREE.Material): boolean => {
    if (noMerge.has(mat)) return false
    const any = mat as unknown as Record<string, unknown>
    if (mat.type !== 'MeshLambertMaterial' && mat.type !== 'MeshBasicMaterial') return false
    if (any.map || any.alphaMap) return false
    if (mat.transparent || (mat.opacity !== undefined && mat.opacity !== 1)) return false
    if (mat.vertexColors) return false
    if (mat.blending !== THREE.NormalBlending || !mat.depthWrite) return false
    if (mat.side !== THREE.FrontSide) return false
    if (mat.alphaTest) return false
    if (any.polygonOffset) return false
    if (any.fog === false) return false
    // v74 «КЕРАМИКА»: трипланарная деталь (кирпич/черепица/доски)
    // в VC-бакете теряет onBeforeCompile — стены становились плоской
    // заливкой (баг родом из v60: жил 1 детальный материал из ~30).
    // Детальные материалы уходят в сигнатурный путь — шейдер жив
    if (any.__detail) return false
    if (any.emissive && (any.emissive as THREE.Color).getHex() !== 0) return false
    if (!(any.color instanceof THREE.Color)) return false
    return true
  }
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
    let key: string
    let bucketMat: THREE.Material
    if (canVertexColor(mat)) {
      // запекаем цвет материала в атрибут вершин — и все такие
      // меши падают в один бакет (единый VC-материал на клетку)
      // v60-страховка: mix атрибутов валит mergeGeometries (null →
      // бакет молча исчез бы) — нормали доводим всем геометриям
      if (!geo.attributes.normal) geo.computeVertexNormals()
      const c = (mat as unknown as { color: THREE.Color }).color
      const arr = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
      const isLam = mat.type === 'MeshLambertMaterial'
      key = `VC${isLam ? 'L' : 'B'}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}|${ci}`
      bucketMat = isLam ? vcLambert : vcBasic
    } else {
      // v60: сигнатура вместо uuid + флаг атрибутного набора геометрии
      // (в одном бакете — только совместимые для merge наборы)
      const attrs = Object.keys(geo.attributes).sort().join('+')
      key = `${noMerge.has(mat) ? 'x' + mat.uuid : materialSignature(mat)}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}|${ci}|${attrs}`
      bucketMat = mat
    }
    let b = buckets.get(key)
    if (!b) { b = { mat: bucketMat, cast: m.castShadow, recv: m.receiveShadow, geos: [] }; buckets.set(key, b) }
    b.geos.push(geo)
  }
  const out: THREE.Mesh[] = []
  for (const b of buckets.values()) {
    if (!b.geos.length) continue
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false)
    if (!merged) {
      // v60-страховка: несовместимые атрибуты — НИЧЕГО не теряем,
      // геометрии бакета выходят по отдельности (как до склейки)
      for (const g of b.geos) {
        const mesh = new THREE.Mesh(g, b.mat)
        mesh.castShadow = b.cast
        mesh.receiveShadow = b.recv
        mesh.matrixAutoUpdate = false
        scene.add(mesh)
        out.push(mesh)
      }
      continue
    }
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

/** v219: точки развалин последнего buildWorld (для отложенной отстройки) */
interface WreckSpot { x: number; z: number; rotY: number; burnt: boolean }
export const WRECK_SPOTS: WreckSpot[] = []

// v222: флаг/геттер старого v219-механизма (клоны jeep/pickup) УДАЛЕН —
// готовность развалин теперь в wrecks3d (wrecksReady/loadWrecks)

/** v222: пересобрать развалины СКАН-моделями (после loadWrecks).
 *  Старые геометрические группы помечены __wreck и удаляются;
 *  новые — raw-scan (wrecks3d), НЕ клоны jeep/pickup. */
export function upgradeWrecksToGLB(scene: THREE.Scene): number {
  if (!wrecksReady()) return 0
  let upgraded = 0
  const doomed: THREE.Object3D[] = []
  scene.traverse(o => { if ((o as unknown as { __wreck?: boolean }).__wreck) doomed.push(o) })
  for (const d of doomed) { try { d.removeFromParent() } catch { /* noop */ } }
  for (const w of WRECK_SPOTS) {
    try {
      // v222: raw-scan развалина — случайный скан из 5, вариация
      // масштаба/крена, чтобы толпа не выглядела штампованной
      const kinds = wreckKinds()
      if (!kinds.length) continue
      const kind = kinds[Math.floor(Math.random() * kinds.length)]
      const g = buildWreckModel(kind)
      if (!g) continue
      g.scale.setScalar(0.92 + Math.random() * 0.16)
      g.rotation.z = (Math.random() - 0.5) * 0.1
      g.position.set(w.x, terrainHeight(w.x, w.z), w.z)
      g.rotation.y = w.rotY
      ;(g as unknown as { __wreck?: boolean }).__wreck = true
      scene.add(g)
      upgraded++
    } catch { /* нет прототипа: точка пропускается */ }
  }
  return upgraded
}

export function buildWorld(scene: THREE.Scene, quality: WorldQuality): WorldData {
  const colliders: Collider[] = []
  const lootSpots: LootSpot[] = []
  const towns = generateTowns()
  const hi = quality !== 'low'
  const ultra = quality === 'ultra'
  // v44: ре-инициализация экспорт-списков (HMR/повторный buildWorld —
  // иначе FIELDS/POWER_WIRE_PTS накапливаются дубликатами)
  FIELDS.length = 0
  POWER_WIRE_PTS.length = 0
  // v46: точки рыбалки и якоря фиксов — тоже ре-инициализация
  FISHING_SPOTS.length = 0
  V46_DEBUG.boothY = 0; V46_DEBUG.towerWx = 0; V46_DEBUG.towerWz = 0; V46_DEBUG.pierDeckY = 0
  // v47: стога сена
  HAYSTACKS.length = 0
  // v240 «СВЕЖИЙ СНЕГ»: трубы/сосульки — ре-инициализация
  CHIMNEY_SPOTS.length = 0
  ICICLE_HOMES.length = 0
  // v50 «ГРИБ»: грибы и поляна
  MUSHROOMS.length = 0
  MUSHROOM_GLADE.found = false
  // v48 БАГФИКС «КАТЕРЫ В СТОПКУ»: BOAT_SPOTS никто не сбрасывал —
  // пуши порта/санатория (+v48 пирса Каменки) копились между
  // матчами, и на 2-й партии в одной сессии катеры спавнились
  // РОВНО ДРУГ НА ДРУГА. Первые 4 записи — статические из bridges.ts,
  // всё поверх — наращено этим проходом buildWorld
  if (BOAT_SPOTS.length > 4) BOAT_SPOTS.length = 4

  // сброс динамических состояний (новый матч)
  DOORS.length = 0
  // v64 «ФАСАД»: сейфы — взломанный в прошлом матче сейф не должен
  // таскаться в новый (дверца распахнута, dial застрял); v68 «КОЛОС»:
  // нории — остановленный грохот не тянется в новый матч
  SAFES.length = 0
  ELEVATOR_ANIM.runT = 0
  ELEVATOR_ANIM.grains.length = 0
  HOISTS.length = 0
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
  // v50 «ВЫЕМКА»: сэмплер вершины рельефа — функция + раковины
  // карьера/променада (−6 м под крышками). ЕДИНЫЙ источник и для
  // грубой сетки, и для УТОНЧЕНИЯ коридоров трасс (ниже)
  function vertH(x: number, z: number): { h: number; paint: number } {
    let h = terrainHeight(x, z)
    let paint = h
    // v24 «ГЛУБИНА»: под точной «крышкой» карьера грубую сетку
    // топим на 6 м — она никогда не прорезает мелкую геометрию уступов
    if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 30) { h -= 6; paint = h + 6 }
    // v26 «СОСНА»: под крышкой-променада санатория — РОВНО зона
    // крышки (урок первого подхода: sink был шире крышки на 4 м →
    // вдоль кромки рылся 6-метровый ров, видный сквозь воду)
    // v41: зона расширена до x=225 — под пляж-апарель (спуск к пирсу)
    else if (x > 188 && x < 225 && z > 183 && z < 207) { h -= 6; paint = h + 6 }
    return { h, paint }
  }
  function paintAt(x: number, z: number, hPaint: number): THREE.Color {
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
    return c
  }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    const v = vertH(x, z)
    pos.setY(i, v.h)
    const c = paintAt(x, z, v.paint)
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  // гладкие нормали ГРУБОЙ индексированной сетки — база для
  // интерполяции нормалей утончения (шва освещения нет)
  geo.computeVertexNormals()
  const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true })
  // УЛЬТРА-детализация: мелкое зерно земли в мировой проекции
  // v187 «ФОТО»: земля — фото-детализация вместо пиксельного зерна 128px
  applyWorldTexture(terrainMat, loadPhotoTexture('dirt_ground_diff.webp', makeGroundDetailTexture), 0.05, 0.30, 'xz')

  // ============================================================
  // v50 «ВЫЕМКА» БАГФИКС «трава поверх трассы» — КОРЕНЬ ПРОБЛЕМЫ.
  // Грубая сетка рельефа (шаг 9.1 / 7.7 / 14.3 м) НЕ РАЗРЕШАЕТ
  // карвинговый коридор полотна (±3.5 м + бленд 5 м): на выемках
  // до 17 м (Р-3 s≈350, Р-17 s≈55, Р-2 s≈357) хорды треугольников
  // ПЕРЕКРЫВАЛИ асфальт. Живой замер (scripts/v50_probe_grass.ts):
  // 8533 прокола >2 см на hi-сетке, максимум 7.3 м; снимок с
  // полотна — 85% зелени, 0.2% асфальта. Функция-карвинг при этом
  // верная (физика/лут/кусты ходят по ней) — «врал» только ВИД.
  // ЛЕЧЕНИЕ: треугольники в полосе ось±9 м (полотно+бленд+запас)
  // УТОНЧАЮТСЯ двумя уровнями (спан до ~2.3 м) — новые вершины
  // сэмплируют функцию, меш повторяет карвинг: выемки и насыпи
  // становятся настоящими, «трава на асфальте» невозможна.
  // Трещин нет (геометрия согласована по построению):
  //  • ребро, у которого ОБЕ стороны утончены, делится ОБЕИМИ
  //    сторонами на ОДИНАКОВОЕ число частей (рекурсия до фикс.
  //    глубины без ранних выходов), середины свободные — обе
  //    стороны считают их из ОДНОЙ функции → совпадают бит-в-бит;
  //  • ребро с НЕутончённым соседом (граница зоны): середины
  //    ПРИБИТЫ к хорде соседа (линейная интерполяция) — стык
  //    герметичен. Такое ребро лежит ≥9 м от оси (иначе оба
  //    соседа «в полосе») — над асфальтом (±3.5) прибитых хорд нет;
  //  • нормали/цвета новых вершин — интерполяция углов (шва
  //    освещения нет), физика и расстановка уже живут по функции.
  // ============================================================
  let terrainMesh: THREE.Mesh
  {
    const BAND = 9        // полоса утончения от оси (м)
    const MAX_DEPTH = 2   // 9.09→2.27 м (medium 14.3→3.6, ultra 1.9)
    // сегменты осей из ROAD_PTS (асфальт + грунтовка карьера):
    // соседние сэмплы одного маршрута ≤ 5 м в плане
    const RP = ROAD_PTS as Float32Array // инициализирован на загрузке модуля
    const segs: number[] = []
    for (let k = 0; k + 3 < RP.length; k += 3) {
      const x0 = RP[k], z0 = RP[k + 1]
      const x1 = RP[k + 3], z1 = RP[k + 4]
      if (Math.hypot(x1 - x0, z1 - z0) < 5) segs.push(x0, z0, x1, z1)
    }
    // v55 «ПРИЛИВ»: утончение у ГЭС — водолиния чашки (кольцо
    // ~0.9 полуосей), берега канала и ось плотины: без этого хорды
    // грубой сетки (9.1 м) перекрывали бы урез воды и гребень у
    // восточного устоя (terrain 8..11 против гребня 10.4)
    {
      const R = RESERVOIR
      const N = 56
      let pvx = 0, pvz = 0
      for (let i = 0; i <= N; i++) {
        const a = i / N * Math.PI * 2
        const nx = R.cx + Math.cos(a) * R.rx * 0.9
        const nz = R.cz + Math.sin(a) * R.rz * 0.9
        if (i > 0) segs.push(pvx, pvz, nx, nz)
        pvx = nx; pvz = nz
      }
      segs.push(GES.x0 - 4, GES.axisZ, GES.x1 + 4, GES.axisZ)
      segs.push(GES.chX0, GES.chZ0, GES.chX0, GES.chZ1)
      segs.push(GES.chX1, GES.chZ0, GES.chX1, GES.chZ1)
      segs.push(GES.chX0, GES.chZ0, GES.chX1, GES.chZ0)
      segs.push(GES.hallCx - GES.hallW / 2 - 4, GES.hallCz, GES.hallCx + GES.hallW / 2 + 4, GES.hallCz)
      // v55: водобойный ковш у подошвы — грубые хорды перекрыли бы
      // зеркало ковша (бленд 5 м вокруг выемки в берег 0..3.8)
      segs.push(GES.spillX0 - 3, GES.axisZ + 2, GES.spillX1 + 3, GES.axisZ + 2)
      segs.push(GES.spillX0 - 3, GES.axisZ + 11, GES.spillX1 + 3, GES.axisZ + 11)
      // v56 «КЛЁВ»: утончение у ОСТРОВА «КАРАСЬ» — кольцо r 12
      // (ядро+пляж): без этого хорды грубой сетки 9.1 м сплющили
      // бы 17-метровый остров в клин, пляж «прыгал» бы кадром
      {
        const NI = 28
        let ivx = ISLAND_K.cx + ISLAND_K.r + 5, ivz = ISLAND_K.cz
        for (let i = 0; i <= NI; i++) {
          const a = i / NI * Math.PI * 2
          const nx = ISLAND_K.cx + Math.cos(a) * (ISLAND_K.r + 5)
          const nz = ISLAND_K.cz + Math.sin(a) * (ISLAND_K.r + 5)
          if (i > 0) segs.push(ivx, ivz, nx, nz)
          ivx = nx; ivz = nz
        }
      }
    }
    // пространственный хэш сегментов (ячейки 40 м, как ROAD_GRID)
    const segCell = 40
    const segHash = new Map<number, number[]>()
    for (let s = 0; s < segs.length; s += 4) {
      const cx0 = Math.floor(Math.min(segs[s], segs[s + 2]) / segCell), cx1 = Math.floor(Math.max(segs[s], segs[s + 2]) / segCell)
      const cz0 = Math.floor(Math.min(segs[s + 1], segs[s + 3]) / segCell), cz1 = Math.floor(Math.max(segs[s + 1], segs[s + 3]) / segCell)
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
        const key = cx * 4096 + cz
        let arr = segHash.get(key)
        if (!arr) { arr = []; segHash.set(key, arr) }
        arr.push(s)
      }
    }
    // ---- 2D-примитивы: точная дистанция «треугольник ↔ ось» ----
    const cross2 = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number) =>
      (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
    const ptSeg2 = (px: number, pz: number, x0: number, z0: number, x1: number, z1: number) => {
      const abx = x1 - x0, abz = z1 - z0
      const L2 = abx * abx + abz * abz || 1e-9
      const t = Math.max(0, Math.min(1, ((px - x0) * abx + (pz - z0) * abz) / L2))
      return Math.hypot(px - (x0 + abx * t), pz - (z0 + abz * t))
    }
    const segSeg2 = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number) => {
      const d1 = cross2(ax, az, bx, bz, cx, cz), d2 = cross2(ax, az, bx, bz, dx, dz)
      const d3 = cross2(cx, cz, dx, dz, ax, az), d4 = cross2(cx, cz, dx, dz, bx, bz)
      if ((d1 > 0) !== (d2 > 0) && (d3 > 0) !== (d4 > 0)) return 0
      return Math.min(
        ptSeg2(ax, az, cx, cz, dx, dz), ptSeg2(bx, bz, cx, cz, dx, dz),
        ptSeg2(cx, cz, ax, az, bx, bz), ptSeg2(dx, dz, ax, az, bx, bz),
      )
    }
    const ptInTri = (px: number, pz: number, ax: number, az: number, bx: number, bz: number, cx: number, cz: number) => {
      const d1 = cross2(ax, az, bx, bz, px, pz), d2 = cross2(bx, bz, cx, cz, px, pz), d3 = cross2(cx, cz, ax, az, px, pz)
      return !((d1 < -1e-7 || d2 < -1e-7 || d3 < -1e-7) && (d1 > 1e-7 || d2 > 1e-7 || d3 > 1e-7))
    }
    const triSegDist = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, sx0: number, sz0: number, sx1: number, sz1: number) => {
      if (ptInTri(sx0, sz0, ax, az, bx, bz, cx, cz)) return 0
      if (ptInTri(sx1, sz1, ax, az, bx, bz, cx, cz)) return 0
      return Math.min(
        segSeg2(ax, az, bx, bz, sx0, sz0, sx1, sz1),
        segSeg2(bx, bz, cx, cz, sx0, sz0, sx1, sz1),
        segSeg2(cx, cz, ax, az, sx0, sz0, sx1, sz1),
      )
    }
    // ---- данные углов грубой сетки ----
    const nrmA = geo.attributes.normal as THREE.BufferAttribute
    const idxA = geo.index!.array
    const triCount = idxA.length / 3
    const cornerOf = (i: number): number[] => [
      pos.getX(i), pos.getY(i), pos.getZ(i),
      nrmA.getX(i), nrmA.getY(i), nrmA.getZ(i),
      colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2],
    ]
    // кандидаты-сегменты по AABB треугольника (для всей рекурсии)
    const candsOf = (minx: number, minz: number, maxx: number, maxz: number): number[] => {
      const out: number[] = []
      const cx0 = Math.floor((minx - BAND) / segCell), cx1 = Math.floor((maxx + BAND) / segCell)
      const cz0 = Math.floor((minz - BAND) / segCell), cz1 = Math.floor((maxz + BAND) / segCell)
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
        const arr = segHash.get(cx * 4096 + cz)
        if (arr) for (const s of arr) if (!out.includes(s)) out.push(s)
      }
      return out
    }
    const triNear = (a: number[], b: number[], c: number[], cands: number[]): boolean => {
      const minx = Math.min(a[0], b[0], c[0]), maxx = Math.max(a[0], b[0], c[0])
      const minz = Math.min(a[2], b[2], c[2]), maxz = Math.max(a[2], b[2], c[2])
      for (const s of cands) {
        const sx0 = segs[s], sz0 = segs[s + 1], sx1 = segs[s + 2], sz1 = segs[s + 3]
        if (Math.max(sx0, sx1) < minx - BAND || Math.min(sx0, sx1) > maxx + BAND) continue
        if (Math.max(sz0, sz1) < minz - BAND || Math.min(sz0, sz1) > maxz + BAND) continue
        if (triSegDist(a[0], a[2], b[0], b[2], c[0], c[2], sx0, sz0, sx1, sz1) <= BAND) return true
      }
      return false
    }
    // флаги «треугольник утончается» — ДО рекурсии (правило прибивки)
    const refined = new Uint8Array(triCount)
    for (let t = 0; t < triCount; t++) {
      const a = cornerOf(idxA[t * 3]), b = cornerOf(idxA[t * 3 + 1]), c = cornerOf(idxA[t * 3 + 2])
      const cands = candsOf(Math.min(a[0], b[0], c[0]), Math.min(a[2], b[2], c[2]), Math.max(a[0], b[0], c[0]), Math.max(a[2], b[2], c[2]))
      if (cands.length === 0) continue
      if (triNear(a, b, c, cands)) refined[t] = 1
    }
    // сосед через ребро (для прибивки середин к хордам)
    const edgePeer = new Map<number, number[]>()
    for (let t = 0; t < triCount; t++) {
      for (let e = 0; e < 3; e++) {
        const i0 = idxA[t * 3 + e], i1 = idxA[t * 3 + (e + 1) % 3]
        const key = i0 < i1 ? i0 * 100000 + i1 : i1 * 100000 + i0
        let arr = edgePeer.get(key)
        if (!arr) { arr = []; edgePeer.set(key, arr) }
        arr.push(t)
      }
    }
    const pinnedEdge = (i0: number, i1: number, t: number): boolean => {
      const key = i0 < i1 ? i0 * 100000 + i1 : i1 * 100000 + i0
      const peers = edgePeer.get(key)
      if (!peers) return false // граница меша — прибивать не к чему
      for (const p of peers) if (p !== t && !refined[p]) return true
      return false
    }
    // ---- излучение утончённого супа ----
    const outPos: number[] = [], outNrm: number[] = [], outCol: number[] = []
    const emitTri = (a: number[], b: number[], c: number[]) => {
      for (const v of [a, b, c]) {
        outPos.push(v[0], v[1], v[2])
        outNrm.push(v[3], v[4], v[5])
        outCol.push(v[6], v[7], v[8])
      }
    }
    const midpoint = (a: number[], b: number[], pinned: boolean): number[] => {
      const x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2
      let nx = (a[3] + b[3]) / 2, ny = (a[4] + b[4]) / 2, nz = (a[5] + b[5]) / 2
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl
      if (pinned) {
        // середина НА хорде соседа: линейная интерполяция ВСЕГО
        return [x, (a[1] + b[1]) / 2, z, nx, ny, nz, (a[6] + b[6]) / 2, (a[7] + b[7]) / 2, (a[8] + b[8]) / 2]
      }
      const v = vertH(x, z)
      const col = paintAt(x, z, v.paint)
      return [x, v.h, z, nx, ny, nz, col.r, col.g, col.b]
    }
    const refine = (a: number[], b: number[], c: number[], pinAB: boolean, pinBC: boolean, pinCA: boolean, depth: number) => {
      if (depth >= MAX_DEPTH) { emitTri(a, b, c); return }
      const mAB = midpoint(a, b, pinAB), mBC = midpoint(b, c, pinBC), mCA = midpoint(c, a, pinCA)
      refine(a, mAB, mCA, pinAB, false, pinCA, depth + 1)
      refine(mAB, b, mBC, pinAB, pinBC, false, depth + 1)
      refine(mCA, mBC, c, false, pinBC, pinCA, depth + 1)
      refine(mAB, mBC, mCA, false, false, false, depth + 1)
    }
    for (let t = 0; t < triCount; t++) {
      if (!refined[t]) {
        emitTri(cornerOf(idxA[t * 3]), cornerOf(idxA[t * 3 + 1]), cornerOf(idxA[t * 3 + 2]))
        continue
      }
      const i0 = idxA[t * 3], i1 = idxA[t * 3 + 1], i2 = idxA[t * 3 + 2]
      refine(cornerOf(i0), cornerOf(i1), cornerOf(i2),
        pinnedEdge(i0, i1, t), pinnedEdge(i1, i2, t), pinnedEdge(i2, i0, t), 0)
    }
    const fineGeo = new THREE.BufferGeometry()
    fineGeo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3))
    fineGeo.setAttribute('normal', new THREE.Float32BufferAttribute(outNrm, 3))
    fineGeo.setAttribute('color', new THREE.Float32BufferAttribute(outCol, 3))
    terrainMesh = new THREE.Mesh(fineGeo, terrainMat)
  }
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
    // v189: дыры подземки в meshHeight убраны — города больше нет
    // v24 «ГЛУБИНА»: в зоне карьера видимый рельеф — «крышка»
    // (точный диск +0.13 м), грубая сетка утоплена — берём функцию
    const dq = Math.hypot(x - QUARRY.x, z - QUARRY.z)
    if (dq < QUARRY.rimR + 28) return terrainHeight(x, z) + 0.13
    // v41: в зоне променада — своя крышка (+0.13 м), до x=225 (апарель)
    if (x > 188 && x < 225 && z > 183 && z < 207) return terrainHeight(x, z) + 0.13
    // v50 «ВЫЕМКА»: в полосе утончения коридоров трасс видимый
    // рельеф = функция (сетка там сэмплит её с шагом ≤2.3 м —
    // выемки настоящие); грубый билиней здесь ВРАЛ на выемках
    // до +7 м (тот же корень, что у «травы на асфальте»)
    if (nearRoadSample(x, z, 10)) return vertH(x, z).h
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
  // v239 «ЗИМА»: вместо волн — ЛЕДЯНАЯ ПЛИТА (трещины, пузырьки,
  // снежные заструги — winter.ts); у всех трёх планов (море,
  // «ТИХОЕ», канал) уровень поднят на толщину льда ICE_T
  const winterIce = isWinter()
  const waterMat = winterIce
    ? patchIceMaterial(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x8fb4cc, shininess: 42 }), makeIceTexture())
    : new THREE.MeshPhongMaterial({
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
  if (!winterIce) waterMat.onBeforeCompile = (shader) => {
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
  waterMesh.position.y = winterIce ? ICE_T : 0.0
  scene.add(waterMesh)

  // v55 «ПРИЛИВ»: водохранилище «ТИХОЕ» — ВТОРОЙ водный план
  // (уровень 6.5), тот же материал — волны/блики едины с морем.
  // Эллипс 0.96 + прямоугольник подходного канала до грани
  // плотины (кромки уходит ПОД берег чашки — щелей нет);
  // канал на 15 мм ниже — стык эллипса без z-файта
  {
    const lakeShape = new THREE.Shape()
    lakeShape.absellipse(RESERVOIR.cx, -RESERVOIR.cz, RESERVOIR.rx * 0.96, RESERVOIR.rz * 0.96, 0, Math.PI * 2)
    const lakeGeo = new THREE.ShapeGeometry(lakeShape, 48)
    lakeGeo.rotateX(-Math.PI / 2)
    const lakeMesh = new THREE.Mesh(lakeGeo, waterMat)
    lakeMesh.position.y = RESERVOIR.water + (winterIce ? ICE_T : 0)
    scene.add(lakeMesh)
    const chGeo = new THREE.PlaneGeometry(GES.chX1 - GES.chX0 + 2, GES.chZ1 - GES.chZ0 + 2)
    chGeo.rotateX(-Math.PI / 2)
    const chMesh = new THREE.Mesh(chGeo, waterMat)
    chMesh.position.set((GES.chX0 + GES.chX1) / 2, RESERVOIR.water - 0.015 + (winterIce ? ICE_T + 0.015 : 0), (GES.chZ0 + GES.chZ1) / 2)
    scene.add(chMesh)
  }

  // ---------- Небо-купол: v185 «ЖИВОЕ НЕБО» ----------
  // ДО v183 купол был градиентом, красился палитрой daycycle (цвета
  // ходили за солнцем весь день); v183 закрыл его HDRI-фотографией —
  // красиво, но МЁРТВОЕ: пиксели не двигаются, солнце «ездит» по
  // статичной панораме. v185: ЖИВОЙ купол — та же палитра daycycle
  // (цвета меняются, как до текстур) + ми-рассеяние вокруг солнца
  // (гало едет за солнцем) + дрейфующий циррус + ACES/тонмаппинг
  // в общем пайплайне с моделями (качество — как у моделей).
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x5f97cf) },
    bottomColor: { value: new THREE.Color(0xd9e6ec) },
    /** v185: направление на солнце (day.sunRawDir, каждый кадр) */
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, -0.3).normalize() },
    /** v185: цвет/яркость солнца (day.sun × sunI) */
    uSunCol: { value: new THREE.Color(1, 1, 1) },
    /** v185: ночь 0..1 (гасим гало) */
    uNightK: { value: 0 },
    /** v185: облачность фронта 0..1 (циррус уступает вате) */
    uCloudK: { value: 0.15 },
    /** v185: дождь 0..1 */
    uRain: { value: 0 },
    /** v185: время (с) — ветер тащит циррус */
    uTime: { value: 0 },
    /** v185: позиция камеры — циррус заякорен в МИР (параллакс) */
    uCamPos: { value: new THREE.Vector3() },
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
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform float uNightK;
      uniform float uCloudK;
      uniform float uRain;
      uniform float uTime;
      uniform vec3 uCamPos;
      varying vec3 vDir;
      // ---- шум (значение + fbm) для дрейфующего цирруса ----
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
                  mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = p * 2.03 + vec2(19.7, 7.3);
          a *= 0.5;
        }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -1.0, 1.0);
        float t = pow(clamp(h + 0.06, 0.0, 1.0), 0.62);
        vec3 sky = mix(bottomColor, topColor, t);
        // ---- ми-рассеяние: гало вокруг солнца, ЕДЕТ за ним по небу;
        // на низком солнце — тёплая краска (закатный воздух) ----
        float cosSun = dot(d, uSunDir);
        float sunUp = clamp(uSunDir.y * 2.2, 0.0, 1.0);
        float glow = pow(max(cosSun, 0.0), 6.0) * 0.22 + pow(max(cosSun, 0.0), 48.0) * 0.6;
        vec3 warm = mix(uSunCol * 1.3 + vec3(0.30, 0.08, -0.04), uSunCol, sunUp);
        sky += warm * glow * (1.0 - uNightK * 0.85);
        // ---- циррус 650 м: тонкий слой, дрейфует ветром; при фронте
        // (вата из world.ts) слой редеет, в грозу — исчезает ----
        if (d.y > 0.015) {
          float dist = (650.0 - uCamPos.y) / d.y;
          vec2 wp = (uCamPos + d * dist).xz;
          vec2 uv = wp * 0.0016 + vec2(uTime * 0.006, uTime * 0.0023);
          float n = fbm(uv * 3.0 + fbm(uv) * 0.6);
          float clearK = clamp(1.0 - uCloudK * 1.8 - uRain * 0.8, 0.0, 1.0);
          float cirr = smoothstep(0.5, 0.78, n) * 0.55 * clearK;
          float band = smoothstep(0.015, 0.12, d.y);
          vec3 cirCol = mix(bottomColor * 1.25 + vec3(0.05), uSunCol * 0.6 + topColor * 0.75, sunUp);
          cirCol *= (1.0 - 0.45 * uNightK);
          sky = mix(sky, cirCol, cirr * band);
        }
        // дизеринг — гасит бандинг на плавных переходах
        sky += vec3(hash21(d.xz * 211.0 + d.zy * 137.0) - 0.5) * 0.004;
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 20), skyMat)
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

  // ---------- v78 «СИЯНИЕ»: СЕВЕРНОЕ СИЯНИЕ — занавеси-дуги над
  // северным горизонтом. ВСЁ свечение запечено в canvas (как звёзды
  // v33): вертикальная свеча зелёный→teal→фиолет + ~96 лучей-полос
  // с бесшовной обёрткой по X; вешаем на ДВА сегмента цилиндра
  // (разные радиусы/ширины/дрейф) — занавеси «дышат» offset'ом и
  // медленным поворотом группы в game.ts. Аддитив, depthWrite off,
  // fog off (радиус 880 — туман их всё равно не должен есть) ----------
  const aurora = new THREE.Group()
  const auroraMats: THREE.MeshBasicMaterial[] = []
  const auroraTexs: THREE.Texture[] = []
  {
    const mkAuroraTex = (seed: number) => {
      const cv = document.createElement('canvas')
      cv.width = 1024; cv.height = 512
      const g = cv.getContext('2d')!
      // вертикальная свеча: яркое ЗЕЛЁНОЕ «острие» у НИЖНЕЙ кромки
      // (резкая граница занавеса) → teal → фиолет вверх; зелень —
      // доминанта (в драфте рай «светил» синим — выровнено)
      const grad = g.createLinearGradient(0, 512, 0, 0)
      grad.addColorStop(0.00, 'rgba(40,255,110,0)')
      grad.addColorStop(0.05, 'rgba(70,255,120,0.60)')
      grad.addColorStop(0.14, 'rgba(80,240,190,0.42)')
      grad.addColorStop(0.45, 'rgba(90,190,240,0.22)')
      grad.addColorStop(0.80, 'rgba(120,120,255,0.14)')
      grad.addColorStop(1.00, 'rgba(150,130,255,0)')
      g.fillStyle = grad
      g.fillRect(0, 0, 1024, 512)
      // лучи-занавеси: вертикальные полосы (светятся «lighter»),
      // каждая рисуется трижды (x, x−1024, x+1024) — цилиндр бесшовен
      g.globalCompositeOperation = 'lighter'
      let s = seed % 2147483647
      if (s <= 0) s = 1
      const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
      for (let i = 0; i < 96; i++) {
        const x = rnd() * 1024
        const w = 4 + rnd() * 22
        const a = 0.10 + rnd() * 0.30
        for (const xx of [x, x - 1024, x + 1024]) {
          const rg = g.createLinearGradient(0, 512, 0, 0)
          rg.addColorStop(0.00, `rgba(170,255,200,${a.toFixed(3)})`)
          rg.addColorStop(0.10, `rgba(50,255,140,${a.toFixed(3)})`)
          rg.addColorStop(0.55, `rgba(70,210,200,${(a * 0.4).toFixed(3)})`)
          rg.addColorStop(1.00, 'rgba(110,110,255,0)')
          g.fillStyle = rg
          g.fillRect(xx - w / 2, 0, w, 512)
        }
      }
      // волнистая нижняя кромка: вырезаем «destination-out» полосу
      // с двумя синусами — занавес висит над горизонтом неровно
      g.globalCompositeOperation = 'destination-out'
      g.beginPath()
      g.moveTo(0, 512)
      for (let x = 0; x <= 1024; x += 16) {
        const y = 500 - Math.sin(x / 1024 * Math.PI * 4 + seed) * 9
          - Math.sin(x / 1024 * Math.PI * 9) * 5
        g.lineTo(x, y)
      }
      g.lineTo(1024, 512)
      g.closePath()
      g.fill()
      const tex = new THREE.CanvasTexture(cv)
      tex.wrapS = THREE.RepeatWrapping
      tex.anisotropy = 2
      return tex
    }
    // дуга в СЕВЕРНОЙ половине неба: CylinderGeometry θ вокруг Y,
    // центр дуги на θ=π → (0, y, −1) = «север»
    const mkArc = (tex: THREE.CanvasTexture, radius: number, height: number,
      yMid: number, thetaLen: number, rotY: number, base: number) => {
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
        side: THREE.DoubleSide,
      })
      mat.userData.base = base
      const geo = new THREE.CylinderGeometry(radius, radius, height, 48, 1, true,
        Math.PI - thetaLen / 2, thetaLen)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.y = yMid
      mesh.rotation.y = rotY
      mesh.frustumCulled = false
      mesh.renderOrder = -96
      auroraMats.push(mat)
      auroraTexs.push(tex)
      aurora.add(mesh)
    }
    mkArc(mkAuroraTex(11), 900, 480, 400, 2.6, 0, 0.85)
    mkArc(mkAuroraTex(97), 800, 360, 330, 1.8, 0.42, 0.55)
    aurora.visible = false
    scene.add(aurora)
  }

  // ---------- v78: МЕТЕОРЫ — редкие белые «падающие звёзды».
  // Пул 3 штрихов (canvas-градиент хвост→голова); спавн и анимация
  // в game.ts: длинная ось вдоль полёта, лицо — к камере ----------
  const meteorPool: MeteorVisual[] = []
  {
    const cv = document.createElement('canvas')
    cv.width = 128; cv.height = 16
    const g = cv.getContext('2d')!
    const grad = g.createLinearGradient(0, 0, 128, 0)
    grad.addColorStop(0, 'rgba(120,200,255,0)')
    grad.addColorStop(0.55, 'rgba(160,220,255,0.55)')
    grad.addColorStop(0.9, 'rgba(255,255,255,0.95)')
    grad.addColorStop(1, 'rgba(255,255,255,1)')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 16)
    const tex = new THREE.CanvasTexture(cv)
    // длина 110 м на дистанции ~860 м = ~7° неба: «комета» читается
    // глазом (штрих 3 м давал бы 0.2° — незаметно)
    const geo = new THREE.PlaneGeometry(110, 5)
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
        side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.frustumCulled = false
      mesh.renderOrder = -94
      mesh.visible = false
      meteorPool.push({ mesh, mat, start: new THREE.Vector3(), end: new THREE.Vector3(), life: 1, t: 1 })
    }
  }

  // ---------- v78: СВЕТЛЯЧКИ — тёплые мерцающие огоньки в лугах
  // (ЛУГОВОЕ — точка спавна свободного мира, ПАРК «ЛУЧ», луг
  // санатория). Три Points-кластера мерцают со СВОЕЙ фазой/частотой
  // (в game.ts) — толпа не «мигает» синхронно ----------
  const fireflies: { pts: THREE.Points; mat: THREE.PointsMaterial; phase: number; speed: number }[] = []
  {
    const FF_AT: [number, number, number][] = [
      [-180, -160, 34],   // ЛУГОВОЕ (деревня + поле спуска «СТРЕЛА»)
      [120, 490, 30],     // ПАРК «ЛУЧ»
      [145, 178, 26],     // САНАТОРИЙ «СОСНОВЫЙ» (луг у бухты)
    ]
    const rnd = Math.random
    let ci = 0
    for (const [cx, cz, r] of FF_AT) {
      const N = 64
      const pos = new Float32Array(N * 3)
      for (let i = 0; i < N; i++) {
        const a = rnd() * Math.PI * 2
        const d = Math.sqrt(rnd()) * r
        const x = cx + Math.cos(a) * d
        const z = cz + Math.sin(a) * d
        pos[i * 3] = x
        pos[i * 3 + 1] = terrainHeight(x, z) + 0.5 + rnd() * 1.7
        pos[i * 3 + 2] = z
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      const mat = new THREE.PointsMaterial({
        color: 0xd8ffa0, size: 0.34, sizeAttenuation: true,
        transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
      const pts = new THREE.Points(geo, mat)
      pts.frustumCulled = false
      pts.renderOrder = -93
      pts.visible = false
      fireflies.push({ pts, mat, phase: ci * 2.1, speed: 1.3 + ci * 0.4 })
      scene.add(pts)
      ci++
    }
  }

  // ---------- Облака (объёмные «ватные» кластеры, медленно дрейфуют).
  // ОПТИМИЗАЦИЯ: пуфы каждого облака склеены в 1 меш (56 → 14 мешей) ----------
  const clouds = new THREE.Group()
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xf6f8fa, transparent: true, opacity: 0.88 })
  {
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
  applyWorldTexture(roadMat, loadPhotoTexture('asphalt_diff.webp', makeConcreteTexture), 0.3, 0.4, 'xz')
  applyWorldTexture(roadMat2, loadPhotoTexture('asphalt_diff.webp', makeConcreteTexture), 0.34, 0.45, 'xz')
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
    'ТЮРЬМА «ЮЖНАЯ»', 'АРТЕЗИАН',
    // v44: парк — короткое имя для щита Р-21 (влезает в шапку)
    'ПАРК «ЛУЧ»',
    // v54: выравнивание до 24 записей (метео #22 не имела короткого
    // имени — v33-класс бага «undefined» на щитах) + промысел #23
    'ВЕЕР', 'ВЫМПЕЛ',
    // v55: ГЭС #24 (щиты у машинного зала и пирса)
    'ПРИЛИВ']
  // номера трасс (по индексу ROAD_LINKS)
  const ROUTE_NUMS = ['Р-1', 'Р-2', 'Р-3', 'Р-4', 'Р-5', 'Р-6', 'Р-7', 'Р-8', 'Р-9', 'Р-10', 'Р-11', 'Р-12', 'Р-13', 'Р-14', 'Р-15', 'Р-16', 'Р-17', 'Р-18', 'Р-19',
    'Р-20',   // v33 БАГФИКС: трасса тюрьмы (v31) рисовала «Р-1»
    'Р-21',   // v44: трасса парка «ЛУЧ»
    'Р-22']   // v63: дорога пионерлагеря «ВЁСНА»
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
          : kind === 'park' ? 'ПАРК КУЛЬТУРЫ И ОТДЫХА'  // v44 «ЛУЧ»
          : kind === 'oilfield' ? 'НЕФТЕГАЗОВЫЙ ПРОМЫСЕЛ · ОПАСНО: ГАЗ'  // v54 «ВЫМПЕЛ»
          : kind === 'junkyard' ? 'ПРИЁМ ЛОМА · 9:00–17:00'  // v59 «ОТВАЛ»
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
  // v74 «КЕРАМИКА»: коньковая черепица — чуть светлее ската (контур
  // гребня читается отдельным элементом, VLM-урок: «простая грань»)
  const ridgeTileMat = new THREE.MeshLambertMaterial({ color: 0x7d6a53 })
  // v218 «ПРОЗРАЧНЫЕ ОКНА»: юзер: «окно удали из сооружений и
  // добавь прозрачные, чтобы видеть комнаты». Стекло теперь почти
  // чистое (opacity 0.3) — сквозь окно виден ИНТЕРЬЕР (мебель
  // v159: кровать/шкаф/стол). Ночь-подсветка winMatLit сохранена.
  // v220: стекло видно КАК стекло: прозрачность 0.45 + светлая
  // холодная голубизна; depthWrite false остаётся (не рвёт сортировку)
  const winMat = new THREE.MeshLambertMaterial({ color: 0xd8ecf4, transparent: true, opacity: 0.45, depthWrite: false })
  const winMatLit = new THREE.MeshLambertMaterial({ color: 0xd8ecf4, transparent: true, opacity: 0.45, emissive: 0x2a3844, depthWrite: false })
  const frameMat = new THREE.MeshLambertMaterial({ color: 0xd8d2c2 })
  const foundationMat = new THREE.MeshLambertMaterial({ color: 0x8a8578 })
  // v74 «КЕРАМИКА»: кирпичный цоколь (twostory/townhouse) и печная
  // труба — отдельные материалы с трипланарной кладкой (не lam-кэш:
  // у каждого свой onBeforeCompile; v71-труба была из досок — странно)
  const foundationBrickMat = new THREE.MeshLambertMaterial({ color: 0x6e6a5e })
  const chimneyBrickMat = new THREE.MeshLambertMaterial({ color: 0x7c624c })
  const woodFloorMat = new THREE.MeshLambertMaterial({ color: 0x8a6a48 })
  const concreteFloorMat = new THREE.MeshLambertMaterial({ color: 0x74777b })
  const seamMat = new THREE.MeshLambertMaterial({ color: 0x6e523a })
  const boxGeo = new THREE.BoxGeometry(1, 1, 1)

  // ---- УЛЬТРА-текстуры: процедурные, трипланарные в мировых
  // координатах — кирпич/доски/металл везде реального размера ----
  // v187 «ФОТО»: пиксельные 256px canvas заменены качественными
  // PBR-фото PolyHaven CC0 (1024px, grayscale-множители). Старые
  // canvas-функции остаются как fallback и для прочих вызовов.
  applyWorldTexture(wallMats.house, loadPhotoTexture('plastered_wall_diff.webp', makePlasterTexture), 0.14, 0.55)
  applyWorldTexture(wallMats.house2, loadPhotoTexture('planks_diff.webp', makePlankTexture), 0.35, 0.5)
  applyWorldTexture(wallMats.twostory, loadPhotoTexture('brick_wall02_diff.webp', makeBrickTexture), 0.42, 0.62)
  applyWorldTexture(wallMats.townhouse, loadPhotoTexture('brick_wall02_diff.webp', makeBrickTexture), 0.4, 0.6)
  // v188: профнастил corrugated_iron — склады/ангары теперь из настоящего
  // гофролиста (v187 metal_plate был слишком «плоским»)
  applyWorldTexture(wallMats.warehouse, loadPhotoTexture('corrugated_iron_diff.webp', makeMetalTexture), 0.28, 0.62)
  applyWorldTexture(wallMats.shed, loadPhotoTexture('planks_diff.webp', makePlankTexture), 0.32, 0.5)
  applyWorldTexture(wallMats.barn, loadPhotoTexture('weathered_planks_diff.webp', makePlankTexture), 0.26, 0.55)
  applyWorldTexture(wallMats.ruin, loadPhotoTexture('brick_wall02_diff.webp', makeBrickTexture), 0.4, 0.6)
  applyWorldTexture(roofMats.house, loadPhotoTexture('roof_shingle_diff.webp', makeShingleTexture), 0.35, 0.68)
  applyWorldTexture(ridgeTileMat, loadPhotoTexture('roof_shingle_diff.webp', makeShingleTexture), 0.35, 0.68)
  applyWorldTexture(roofMats.barn, loadPhotoTexture('planks_diff.webp', makePlankTexture), 0.3, 0.55)
  applyWorldTexture(roofMats.warehouse, loadPhotoTexture('corrugated_iron_diff.webp', makeMetalTexture), 0.24, 0.6)
  applyWorldTexture(roofMats.ruin, loadPhotoTexture('concrete_diff.webp', makeConcreteTexture), 0.24, 0.45)
  applyWorldTexture(foundationMat, loadPhotoTexture('concrete_diff.webp', makeConcreteTexture), 0.22, 0.5)
  applyWorldTexture(foundationBrickMat, loadPhotoTexture('brick_wall02_diff.webp', makeBrickTexture), 0.38, 0.58)
  applyWorldTexture(chimneyBrickMat, loadPhotoTexture('brick_wall02_diff.webp', makeBrickTexture), 0.18, 0.65)
  applyWorldTexture(woodFloorMat, loadPhotoTexture('planks_diff.webp', makePlankTexture), 0.34, 0.75)
  applyWorldTexture(concreteFloorMat, loadPhotoTexture('concrete_diff.webp', makeConcreteTexture), 0.26, 0.55)
  // v239 «ЗИМА»: полы внутри домов остаются без снега
  if (isWinter()) {
    ;(woodFloorMat as unknown as { __noSnow?: boolean }).__noSnow = true
    ;(concreteFloorMat as unknown as { __noSnow?: boolean }).__noSnow = true
  }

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

  function addWindow(cx: number, cy: number, cz: number, horiz: boolean, mullions = true) {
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
    // v64 «ФАСАД»: переплёт — вертикальный и горизонтальный импосты
    // (окна перестали быть «наклеенными прямоугольниками» — у жилых
    // читаются 4 стекла). Импосты ВЫСТУПАЮТ за плоскость рамы —
    // рельеф ловит свет и тень. frameMat общий — склейка v60 не страдает
    if (mullions) {
      const mV = new THREE.Mesh(boxGeo, frameMat)
      mV.scale.set(horiz ? 0.09 : 0.19, 1.06, horiz ? 0.19 : 0.09)
      mV.position.set(cx, cy, cz)
      staticRoot.add(mV)
      const mH = new THREE.Mesh(boxGeo, frameMat)
      mH.scale.set(horiz ? 1.08 : 0.19, 0.09, horiz ? 0.19 : 1.08)
      mH.position.set(cx, cy, cz)
      staticRoot.add(mH)
    }
  }

  // окна на стенах (2 этажа для twostory/townhouse); выносятся НАРУЖУ от стены
  // v64 «ФАСАД»: ряд окон СДВИГАЕТСЯ от дверного проёма (дом с дверью
  // на восток/запад при малой глубине d≤6: окно наезжало на наличник),
  // склады — без переплётов (промышленные ленты)
  function addWindows(b: Building, baseY: number) {
    if (!hi) return
    const floors = b.type === 'twostory' || b.type === 'townhouse' ? 2 : 1
    const step = b.type === 'warehouse' ? 3.4 : b.type === 'townhouse' ? 1.15 : 2.0
    const mullions = b.type === 'house' || b.type === 'twostory' || b.type === 'townhouse'
    // безопасный отступ от проёма двери на СТОРОНЕ двери
    const doorOnNS = b.doorSide === 0 || b.doorSide === 2
    const offX = doorOnNS ? Math.max(b.w / 4, 1.55) : b.w / 4
    const offZ = !doorOnNS ? Math.max(b.d / 4, 1.55) : b.d / 4
    for (let f = 0; f < floors; f++) {
      const y = baseY + step + f * 3.2
      // север/юг (длинные стены): центр окна за внешней гранью стены
      if (b.w > 5) {
        for (const dz of [-b.d / 2 - 0.19, b.d / 2 + 0.19]) {
          addWindow(b.cx - offX, y, b.cz + dz, true, mullions)
          addWindow(b.cx + offX, y, b.cz + dz, true, mullions)
        }
      }
      // восток/запад
      if (b.d > 5) {
        for (const dx of [-b.w / 2 - 0.19, b.w / 2 - 0.19]) {
          addWindow(b.cx + dx, y, b.cz - offZ, false, mullions)
          addWindow(b.cx + dx, y, b.cz + offZ, false, mullions)
        }
      }
    }
  }

  /** v219 «АРЕНА»: НАСТОЯЩИЕ окна — ПРОЁМ в стене (дырка насквозь),
   *  стекло в проёме. До этого: стекло висело НАКЛАДНЫМ на сплошную
   *  стену (внутрь дом не видно — репорт «не вижу прозрачные окна»).
   *  Стена теперь кладётся СЕГМЕНТАМИ вокруг проёма (как дверная),
   *  под/над проёмом — перемычки. Вызывается из buildHouse для
   *  НЕ-дверных стен вместо addWall-сплошной. */
  function wallWithWindowOpenings(
    wx: number, wz: number, horiz: boolean, wallLen: number, h: number, y0: number,
    rot: number, mat: THREE.Material,
    winAt: number[],   // центры окон по оси стены (вдоль wallLen), м от края
    winW = 1.24, winH = 1.04, winY0 = 2.0,
  ) {
    const T = 0.35
    // сортировка и отсечение за пределы
    const wins = winAt.map(c => c).filter(c => c > winW / 2 + 0.4 && c < wallLen - winW / 2 - 0.4).sort((a, b2) => a - b2)
    if (!wins.length) { addWall(wx, y0 + h / 2, wz, horiz ? wallLen : T, h, horiz ? T : wallLen, rot, mat); return }
    // сегменты между окнами + края
    const edges: number[] = [0]
    for (const c of wins) { edges.push(c - winW / 2, c + winW / 2) }
    edges.push(wallLen)
    for (let e = 0; e < edges.length - 1; e += 2) {
      const a = edges[e], b2 = edges[e + 1]
      const len = b2 - a
      if (len < 0.05) continue
      const mid = (a + b2) / 2
      if (horiz) addWall(wx - wallLen / 2 + mid, y0 + h / 2, wz, len, h, T, rot, mat)
      else addWall(wx, y0 + h / 2, wz - wallLen / 2 + mid, T, h, len, rot, mat)
    }
    // подоконная часть (низ) и перемычка (верх) в каждом проёме
    for (const c of wins) {
      const lo = winY0, hiY = winY0 + winH
      // низ: от y0 до lo
      const hh0 = lo - 0
      if (horiz) {
        addWall(wx - wallLen / 2 + c, y0 + hh0 / 2, wz, winW, hh0, T, rot, mat)
        const hh1 = h - hiY
        if (hh1 > 0.05) addWall(wx - wallLen / 2 + c, y0 + hiY + hh1 / 2, wz, winW, hh1, T, rot, mat)
      } else {
        addWall(wx, y0 + hh0 / 2, wz - wallLen / 2 + c, T, hh0, winW, rot, mat)
        const hh1 = h - hiY
        if (hh1 > 0.05) addWall(wx, y0 + hiY + hh1 / 2, wz - wallLen / 2 + c, T, hh1, winW, rot, mat)
      }
      // стекло + рама В ПРОЁМЕ
      const mid = winY0 + winH / 2
      const m = new THREE.Mesh(boxGeo, (wx + wz + c) % 3 < 1 ? winMatLit : winMat)
      m.scale.set(horiz ? winW - 0.12 : 0.09, winH - 0.12, horiz ? 0.09 : winW - 0.12)
      m.position.set(horiz ? wx - wallLen / 2 + c : wx, y0 + mid, horiz ? wz : wz - wallLen / 2 + c)
      staticRoot.add(m)
      const frame = new THREE.Mesh(boxGeo, frameMat)
      frame.scale.set(horiz ? winW + 0.12 : 0.2, winH + 0.16, horiz ? 0.2 : winW + 0.12)
      frame.position.copy(m.position)
      staticRoot.add(frame)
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
    // v74 «КЕРАМИКА»: КОНЁК-ЧЕРЕПИЦА — скруглённый полуцилиндр вдоль
    // гребня (нижняя половина скрыта в коньковом брусе) посветлее
    // ската — читается как ряд коньковых черепиц
    const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, w + 0.9, 12), ridgeTileMat)
    ridgeCap.rotation.z = Math.PI / 2
    ridgeCap.position.set(cx, baseY + h + rise + 0.2, cz)
    ridgeCap.castShadow = hi
    staticRoot.add(ridgeCap)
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
    // v244 «СОСУЛЬКИ ВИДНЫ»: два карниза — нижние кромки скатов
    // СЕВЕР/ЮГ. Скат длиной hypot(half,rise)+0.35 центрирован на
    // линии «стена→конёк», значит за стену он выступает на 0.175 по
    // наклону: кромка на z = ±(half + 0.175·cos), низ плиты на
    // 0.175·sin + 0.09·cos ниже верха стены. Сосульки растут ИЗ
    // кромки — видно с земли, как у настоящих домов
    {
      const over = 0.175
      const eaveZ = half + over * Math.cos(ang)
      const eaveY = baseY + h - over * Math.sin(ang) - 0.09 * Math.cos(ang)
      const ex = (w + 0.7) / 2 - 0.12
      ICICLE_HOMES.push(
        { x1: cx - ex, z1: cz - eaveZ, x2: cx + ex, z2: cz - eaveZ, y: eaveY },
        { x1: cx - ex, z1: cz + eaveZ, x2: cx + ex, z2: cz + eaveZ, y: eaveY },
      )
    }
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
  // v46: dir 'e'/'w' — марши вдоль оси X (пирс Каменки; run 0.5 по X,
  // ширина 1.15 по Z — меш поворачивается на π/2, коллайдер меняет стороны)
  function addStairs(x: number, z: number, baseY: number, steps: number, dir: 'n' | 's' | 'e' | 'w') {
    for (let i = 0; i < steps; i++) {
      const y1 = baseY + 0.32 * (i + 1)
      const m = new THREE.Mesh(boxGeo, wallMats.house2)
      m.scale.set(1.15, 0.32, 0.5)
      const off = 0.25 + i * 0.5
      let px = x, pz = z
      if (dir === 'n') pz = z - off
      else if (dir === 's') pz = z + off
      else if (dir === 'w') px = x - off
      else px = x + off
      m.position.set(px, y1 - 0.16, pz)
      if (dir === 'e' || dir === 'w') m.rotation.y = Math.PI / 2
      m.castShadow = hi
      staticRoot.add(m)
      const ew = dir === 'e' || dir === 'w'
      // v53 «ПОДЪЁМ»: stair-флаг — расширенный порог шаг-апа в физике
      colliders.push({ kind: 'box', cx: px, cz: pz, y0: y1 - 0.32, y1, hx: ew ? 0.25 : 0.575, hz: ew ? 0.575 : 0.25, stair: true })
    }
  }

  // v64 «ФАСАД»: крыльцо жилого дома — дощатая платформа, пара
  // столбов и навес-козырёк с уклоном НАРУЖУ (дождь стекает).
  // toY (таунхаус): столбы доходят до ПЛИТЫ БАЛКОНА — несут её,
  // козырёк не ставится (балкон = навес). Коллайдеры — по осям.
  const T_PORCH = 0.35 // толщина стены (синхронно с T в buildHouse)
  function addPorch(wx: number, y0: number, wz: number, side: 0 | 1 | 2 | 3, doorW: number, toY?: number) {
    const out: [number, number] = side === 0 ? [0, -1] : side === 1 ? [1, 0] : side === 2 ? [0, 1] : [-1, 0]
    const horiz = side % 2 === 0 // дверь в горизонтальной (север/юг) стене
    const platD = 1.44
    const pcx = wx + out[0] * (T_PORCH / 2 + 0.72), pcz = wz + out[1] * (T_PORCH / 2 + 0.72)
    // платформа-крыльцо (деревянные доски)
    const plat = new THREE.Mesh(boxGeo, woodFloorMat)
    if (horiz) plat.scale.set(doorW + 0.7, 0.18, platD)
    else plat.scale.set(platD, 0.18, doorW + 0.7)
    plat.position.set(pcx, y0 + 0.09, pcz)
    plat.castShadow = hi
    plat.receiveShadow = hi
    staticRoot.add(plat)
    colliders.push({
      kind: 'box', cx: pcx, cz: pcz, y0, y1: y0 + 0.18,
      hx: horiz ? (doorW + 0.7) / 2 : platD / 2,
      hz: horiz ? platD / 2 : (doorW + 0.7) / 2,
    })
    // столбы (у таунхауса — до низа плиты балкона: колонны-несущие)
    // v64-багфикс «столбы сквозь козырёк / мимо плиты» (VLM-дефектовка
    // с 3.5 м): (1) козырёк УКЛОНЁН наружу на 0.17 — у столбов (0.62 м
    // наружу от центра козырька) его низ на sin(0.17)·0.62 ≈ 0.10 м
    // ниже центра; рубка на 2.55 (=центр козырька + 0.03) протыкала
    // наклонённый козырёк на ~0.19 м. Верх столба теперь = НИЗ
    // козырька в точке столба. (2) у таунхауса колонны НЕСУТ плиту
    // балкона (кромка на 1.35 от плоскости стены), а стояли на 1.415 —
    // ЗА кромкой: вершины «повисали» сбоку. Под балконом колонны
    // ставим ПОД плиту (0.955 от стены — кромка минус 0.4), у простых
    // крылец — у внешнего края платформы, под козырьком
    const postTop = toY !== undefined ? toY : y0 + 2.52 - 0.05 - Math.sin(0.17) * (0.72 + platD / 2 - 0.2 - 0.62)
    const postOff = toY !== undefined ? 0.06 : platD / 2 - 0.2
    const postH = postTop - (y0 + 0.18)
    for (const s of [-1, 1]) {
      const px = pcx + out[0] * postOff + (horiz ? 1 : 0) * s * (doorW / 2 + 0.18)
      const pz = pcz + out[1] * postOff + (horiz ? 0 : 1) * s * (doorW / 2 + 0.18)
      const post = new THREE.Mesh(boxGeo, lam(0x8f7a5a))
      post.scale.set(0.12, postH, 0.12)
      post.position.set(px, y0 + 0.18 + postH / 2, pz)
      post.castShadow = hi
      staticRoot.add(post)
      colliders.push({ kind: 'box', cx: px, cz: pz, y0: y0 + 0.18, y1: postTop, hx: 0.06, hz: 0.06 })
      // балясина-капитель у колонн таунхауса
      if (toY !== undefined) {
        const cap = new THREE.Mesh(boxGeo, lam(0xd8d2c4))
        cap.scale.set(0.22, 0.1, 0.22)
        cap.position.set(px, postTop - 0.12, pz)
        staticRoot.add(cap)
      }
    }
    // козырёк над дверью (уклон наружу) — только без балкона сверху
    if (toY === undefined) {
      const cx = wx + out[0] * (T_PORCH / 2 + 0.62), cz = wz + out[1] * (T_PORCH / 2 + 0.62)
      const canopy = new THREE.Mesh(boxGeo, roofMats.house)
      if (horiz) canopy.scale.set(doorW + 1.1, 0.1, 1.6)
      else canopy.scale.set(1.6, 0.1, doorW + 1.1)
      canopy.position.set(cx, y0 + 2.52, cz)
      if (horiz) canopy.rotation.x = (side === 2 ? 1 : -1) * 0.17
      else canopy.rotation.z = (side === 1 ? -1 : 1) * 0.17
      canopy.castShadow = hi
      staticRoot.add(canopy)
      // v64: фасадная планка по переднему ребру козырька — читается
      // с любого ракурса (тонкая плита с ребра была невидима)
      {
        const fcx = cx + out[0] * 0.78, fcz = cz + out[1] * 0.78
        const fascia = new THREE.Mesh(boxGeo, lam(0x6b5b45))
        if (horiz) fascia.scale.set(doorW + 1.1, 0.2, 0.09)
        else fascia.scale.set(0.09, 0.2, doorW + 1.1)
        fascia.position.set(fcx, y0 + 2.48, fcz)
        fascia.castShadow = hi
        staticRoot.add(fascia)
      }
      colliders.push({
        kind: 'box', cx, cz, y0: y0 + 2.44, y1: y0 + 2.6,
        hx: horiz ? (doorW + 1.1) / 2 : 0.85,
        hz: horiz ? 0.85 : (doorW + 1.1) / 2,
      })
    }
  }

  // v64 «ФАСАД»: СЕЙФ «ШИФР» — несгораемый шкаф в жилых зданиях.
  // Корпус/ножки статичны (staticRoot → склейка v60), створка и
  // диск живут в scene (мутируют при взломе). Взлом — в game.ts
  function addSafe(sx: number, y0: number, sz: number) {
    const steelMat = lam(0x4a4f55)
    const darkMat = lam(0x363b41)
    // корпус на ножках
    const body = new THREE.Mesh(boxGeo, steelMat)
    body.scale.set(0.72, 0.66, 0.58)
    body.position.set(sx, y0 + 0.47, sz)
    body.castShadow = hi
    staticRoot.add(body)
    for (const [lx, lz] of [[-0.28, -0.2], [0.28, -0.2], [-0.28, 0.2], [0.28, 0.2]] as [number, number][]) {
      const leg = new THREE.Mesh(boxGeo, darkMat)
      leg.scale.set(0.07, 0.14, 0.07)
      leg.position.set(sx + lx, y0 + 0.09, sz + lz)
      staticRoot.add(leg)
    }
    colliders.push({ kind: 'box', cx: sx, cz: sz, y0: y0 + 0.02, y1: y0 + 0.8, hx: 0.36, hz: 0.31 })
    // створка на петлях (левый край) + кодовый диск + рукоять
    const doorPiv = new THREE.Group()
    doorPiv.position.set(sx - 0.31, y0 + 0.47, sz + 0.3)
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.54, 0.05), darkMat)
    leaf.position.set(0.31, 0, 0)
    leaf.castShadow = hi
    doorPiv.add(leaf)
    const dialPiv = new THREE.Group()
    dialPiv.position.set(0.42, 0.03, 0.04)
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 12), lam(0x23262a))
    disc.rotation.x = Math.PI / 2
    dialPiv.add(disc)
    for (let k = 0; k < 3; k++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.05), lam(0x8a9096))
      spoke.rotation.z = (k / 3) * Math.PI * 2
      dialPiv.add(spoke)
    }
    doorPiv.add(dialPiv)
    const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.06), lam(0x8a9096))
    hdl.position.set(0.56, -0.16, 0.05)
    doorPiv.add(hdl)
    scene.add(doorPiv)
    SAFES.push({ x: sx, y: y0, z: sz, dial: 0, opened: false, doorPiv, dialPiv })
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
    // v74: кирпичным домам — кирпичный цоколь (кладка видна у земли)
    const foundation = new THREE.Mesh(boxGeo,
      type === 'twostory' || type === 'townhouse' ? foundationBrickMat : foundationMat)
    foundation.scale.set(w + 0.35, 0.95, d + 0.35)
    // v160 «СЕРЫЙ ПОЛ» (репорт: «нет деревянного пола»): цоколь был
    // сплошным боксом до y0+0.555 и ЗАКРЫВАЛ досчатый пол интерьера
    // (верх y0+0.07) — внутри домов виднелась бетонная плита, а
    // мебель v159 стояла в ней по пояс. Опускаем цоколь ПОД пол:
    // верх y0+0.055 < y0+0.07 — доски снова видны, мебель на них
    foundation.position.set(cx, y0 - 0.42, cz)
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
    // v64 «ФАСАД»: у жилых домов проём ЧЕЛОВЕЧЕСКОЙ высоты 2.2 м
    // (было h-1.0: у двухэтажек «ворота» 5.4 м — репорт «двери кривые»),
    // над проёмом — перемычка до конька + окно-фрамуга у высоких,
    // снаружи — крыльцо с козырьком. Склады/амбары — ворота как было
    const doorW = type === 'warehouse' ? 3.2 : type === 'barn' ? 2.6 : type === 'townhouse' ? 1.5 : 1.25
    const HUMAN_DOOR = 2.2
    // v64: габариты балконного проёма таунхауса (стена + балкон +
    // балконная дверь используют одни константы)
    const BALC_W = 1.9, BALC_H0 = 3.325, BALC_H1 = 5.425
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
        const balcW = BALC_W, balcH0 = BALC_H0, balcH1 = BALC_H1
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
        // v64: крыльцо с КОЛОННАМИ до плиты балкона (несут балкон,
        // «приклеенные» кронштейны упразднены) — см. блок балкона
        addPorch(wx, y0, wz, 2, doorW, y0 + 3.105)
      } else if (isDoor) {
        // v64: ворота (склад/амбар) во всю высоту, жилая дверь 2.2 м
        const gate = type === 'warehouse' || type === 'barn'
        const doorH = gate ? h - 1.0 : HUMAN_DOOR
        if (sd.sx > sd.sz) { // горизонтальная стена
          const segW = (sd.sx - doorW) / 2
          addWall(wx - (doorW / 2 + segW / 2), y0 + h / 2, wz, segW, h, T, rot, mat)
          addWall(wx + (doorW / 2 + segW / 2), y0 + h / 2, wz, segW, h, T, rot, mat)
          addWall(wx, y0 + (doorH + h) / 2, wz, doorW, h - doorH, T, rot, mat)
          // наличники проёма
          addTrim(wx - (doorW / 2 + 0.11), y0 + doorH / 2, wz, 0.22, doorH, T + 0.16)
          addTrim(wx + (doorW / 2 + 0.11), y0 + doorH / 2, wz, 0.22, doorH, T + 0.16)
          addTrim(wx, y0 + doorH + 0.1, wz, doorW + 0.44, 0.2, T + 0.16)
          // v64: окно-фрамуга над входом (высокий простенок двухэтажек,
          // встаёт В РЯД с окнами 2 этажа — шаг 2.0+3.2)
          if (!gate && h - doorH > 2.6) {
            addWindow(wx, y0 + 5.2, wz + (idx === 0 ? -1 : 1) * (T / 2 + 0.19), true)
          }
          if (!gate) {
            // v64: крыльцо — платформа, столбы, козырёк (навес над входом)
            addPorch(wx, y0, wz, idx as 0 | 1 | 2 | 3, doorW)
          } else {
            // порог-ступень снаружи (ворота склада/амбара)
            const oz = wz + (idx === 0 ? -1 : 1) * (T / 2 + 0.5)
            const step = new THREE.Mesh(boxGeo, foundationMat)
            step.scale.set(doorW + 0.6, 0.18, 1.0)
            step.position.set(wx, y0 + 0.09, oz)
            step.castShadow = hi
            step.receiveShadow = hi
            staticRoot.add(step)
            colliders.push({ kind: 'box', cx: wx, cz: oz, y0, y1: y0 + 0.18, hx: (doorW + 0.6) / 2, hz: 0.5 })
          }
        } else {
          const segW = (sd.sz - doorW) / 2
          addWall(wx, y0 + h / 2, wz - (doorW / 2 + segW / 2), T, h, segW, rot, mat)
          addWall(wx, y0 + h / 2, wz + (doorW / 2 + segW / 2), T, h, segW, rot, mat)
          addWall(wx, y0 + (doorH + h) / 2, wz, T, h - doorH, doorW, rot, mat)
          // наличники проёма
          addTrim(wx, y0 + doorH / 2, wz - (doorW / 2 + 0.11), T + 0.16, doorH, 0.22)
          addTrim(wx, y0 + doorH / 2, wz + (doorW / 2 + 0.11), T + 0.16, doorH, 0.22)
          addTrim(wx, y0 + doorH + 0.1, wz, T + 0.16, 0.2, doorW + 0.44)
          // v64: фрамуга над входом (вертикальная стена, ряд 2 этажа)
          if (!gate && h - doorH > 2.6) {
            addWindow(wx + (idx === 1 ? 1 : -1) * (T / 2 + 0.19), y0 + 5.2, wz, false)
          }
          if (!gate) {
            addPorch(wx, y0, wz, idx as 0 | 1 | 2 | 3, doorW)
          } else {
            const ox = wx + (idx === 1 ? 1 : -1) * (T / 2 + 0.5)
            const step = new THREE.Mesh(boxGeo, foundationMat)
            step.scale.set(1.0, 0.18, doorW + 0.6)
            step.position.set(ox, y0 + 0.09, wz)
            step.castShadow = hi
            step.receiveShadow = hi
            staticRoot.add(step)
            colliders.push({ kind: 'box', cx: ox, cz: wz, y0, y1: y0 + 0.18, hx: 0.5, hz: (doorW + 0.6) / 2 })
          }
        }
      } else {
        // v219 «АРЕНА»: ПРОЁМЫ ОКОН В СТЕНЕ (см. wallWithWindowOpenings):
        // до этого стена была сплошной, стекло — накладное снаружи
        // (внутрь ничего не видно). Теперь: сегменты + подоконник +
        // перемычка + стекло В ПРОЁМЕ. Окна 2 этажа у двухэтажек —
        // на высоте 5.2 (как фрамуги v64, тем же шагом ряда)
        const horiz = sd.sx > sd.sz
        const wallLen = horiz ? sd.sx : sd.sz
        const nWin = Math.max(0, Math.floor(wallLen / 2.7) - 1)
        const winAt: number[] = []
        for (let wi = 1; wi <= nWin; wi++) winAt.push(wallLen * wi / (nWin + 1))
        const winY0 = h > 5.4 ? 5.2 - 1.04 / 2 : 2.0
        const winH = 1.04
        // склад/амбар — окна повыше/поменьце; жилые — стандарт
        if (nWin === 0) {
          addWall(wx, y0 + h / 2, wz, sd.sx, h, sd.sz, rot, mat)
        } else {
          wallWithWindowOpenings(wx, wz, horiz, wallLen, h, y0, rot, mat, winAt, 1.24, winH, winY0)
        }
      }
    })

    // ---- дверь в проёме (жилые дома): открывается по F ----
    if (type === 'house' || type === 'twostory' || type === 'townhouse') {
      const sd = sides[doorSide]
      const horizontal = sd.sx > sd.sz
      const wx = cx + sd.dx, wz = cz + sd.dz
      const dw = doorW
      // v64 «ФАСАД»: у ВСЕХ жилых дверей — проём 2.2 м и полотно под
      // него (было h-1.0: полотно 5.34 м у двухэтажек — «церковные
      // ворота», репорт «двери кривые»)
      const dh = HUMAN_DOOR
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
      // диагональные планки (филёнки — нижняя/верхняя + 2 диагонали)
      for (const sgn of [-1, 1]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.88, 0.12, 0.02), plankMatD)
        brace.position.set(dir * pw / 2, ph * 0.45 + sgn * ph * 0.2, 0.055)
        brace.rotation.z = sgn * 0.45
        pivot.add(brace)
      }
      // v64: горизонтальные филёнки-пояса (полотно выше — читается
      // как дверь, а не как штакетник)
      for (const fy of [0.28, ph * 0.62]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.92, 0.11, 0.02), plankMatD)
        rail.position.set(dir * pw / 2, fy, 0.055)
        pivot.add(rail)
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
    // v219 «АРЕНА»: окна домов/складов ТЕПЕРЬ В ПРОЁМАХ СТЕН
    // (wallWithWindowOpenings). Накладные addWindows (стекло поверх
    // сплошной стены) убраны — вызовов здесь больше нет; addWindow
    // остаётся для фрамуг над входом (выше в этой функции).

    // ставни у жилых домов (общий материал)
    // v64 «ФАСАД»: вынесены ЗА габарит окна (были ±0.76 — наезжали
    // на стекло/наличники) + перекладины-навершия для читаемости
    if (hi && type === 'house' && w > 5 && d > 5) {
      const shutMat = lam(0x67788a)
      const shutMat2 = lam(0x5a6a78)
      for (const dz of [-d / 2 - 0.16, d / 2 + 0.16]) {
        for (const wx2 of [cx - w / 4, cx + w / 4]) {
          for (const sgn of [-1, 1]) {
            const sh = new THREE.Mesh(boxGeo, shutMat)
            sh.scale.set(0.34, 1.04, 0.07)
            sh.position.set(wx2 + sgn * 0.9, baseY + 2.0, cz + dz)
            sh.castShadow = hi
            staticRoot.add(sh)
            // диагональная планка ставня
            const sb = new THREE.Mesh(boxGeo, shutMat2)
            sb.scale.set(0.3, 0.09, 0.085)
            sb.position.set(wx2 + sgn * 0.9, baseY + 2.52, cz + dz)
            staticRoot.add(sb)
          }
        }
      }
    }

    // v159 «МЕБЕЛЬ»: дома больше не пустые — кровать (каркас+матрас+
    // подушка+одеяло), шкаф с дверцами, стол и табурет (паттерны:
    // нары ИТК-9, столовая, весовая элеватора). Всё боксами с
    // толщиной — копланарных плоскостей нет, мерцание исключено
    if (type === 'house' || type === 'twostory' || type === 'townhouse') {
      const fy = baseY + 0.07 // верх деревянного пола
      const bedX = cx - w / 2 + 1.15, bedZ = cz - d / 2 + 1.1
      const bedFrame = new THREE.Mesh(boxGeo, lam(0x7a5a38))
      bedFrame.scale.set(1.15, 0.3, 2.05)
      bedFrame.position.set(bedX, fy + 0.15, bedZ)
      bedFrame.castShadow = hi
      staticRoot.add(bedFrame)
      const mattress = new THREE.Mesh(boxGeo, lam(0xb8b0a2))
      mattress.scale.set(1.02, 0.13, 1.9)
      mattress.position.set(bedX, fy + 0.37, bedZ)
      staticRoot.add(mattress)
      const pillow = new THREE.Mesh(boxGeo, lam(0xe9e5d9))
      pillow.scale.set(0.66, 0.1, 0.4)
      pillow.position.set(bedX, fy + 0.48, bedZ - 0.68)
      staticRoot.add(pillow)
      const blanket = new THREE.Mesh(boxGeo, lam(0x5f7d8c))
      blanket.scale.set(1.04, 0.06, 0.95)
      blanket.position.set(bedX, fy + 0.47, bedZ + 0.42)
      staticRoot.add(blanket)
      colliders.push({ kind: 'box', cx: bedX, cz: bedZ, y0: fy, y1: fy + 0.44, hx: 0.6, hz: 1.05 })
      if (((cx * 7 + cz * 13) % 10) < 4) {
        lootSpots.push({ x: bedX, z: bedZ + 0.3, y: fy + 0.55, tier: 'common', inside: true })
      }
      const wrX = cx + w / 2 - 0.5, wrZ = cz - d / 2 + 0.85
      const wardrobe = new THREE.Mesh(boxGeo, lam(0x6b4d2f))
      wardrobe.scale.set(0.62, 1.92, 1.15)
      wardrobe.position.set(wrX, fy + 0.96, wrZ)
      wardrobe.castShadow = hi
      staticRoot.add(wardrobe)
      for (const dz2 of [-0.29, 0.29]) {
        const wrDoor = new THREE.Mesh(boxGeo, lam(0x84643f))
        wrDoor.scale.set(0.05, 1.72, 0.5)
        wrDoor.position.set(wrX - 0.33, fy + 0.96, wrZ + dz2)
        staticRoot.add(wrDoor)
      }
      colliders.push({ kind: 'box', cx: wrX, cz: wrZ, y0: fy, y1: fy + 1.92, hx: 0.33, hz: 0.6 })
      const tabX = cx + w / 2 - 1.6, tabZ = cz + d / 2 - 1.3
      const table = new THREE.Mesh(boxGeo, lam(0x8a6a44))
      table.scale.set(1.25, 0.08, 0.7)
      table.position.set(tabX, fy + 0.74, tabZ)
      table.castShadow = hi
      staticRoot.add(table)
      for (const lx of [-0.5, 0.5]) {
        const leg = new THREE.Mesh(boxGeo, lam(0x6b4d2f))
        leg.scale.set(0.07, 0.72, 0.07)
        leg.position.set(tabX + lx, fy + 0.36, tabZ)
        staticRoot.add(leg)
      }
      colliders.push({ kind: 'box', cx: tabX, cz: tabZ, y0: fy, y1: fy + 0.78, hx: 0.65, hz: 0.35 })
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.44, 8), lam(0x8a6a44))
      stool.position.set(tabX - 0.9, fy + 0.22, tabZ + 0.2)
      stool.castShadow = hi
      staticRoot.add(stool)
      colliders.push({ kind: 'cylinder', cx: tabX - 0.9, cz: tabZ + 0.2, y0: fy, y1: fy + 0.44, r: 0.22 })
      // v160 «ЧЕРДАК»: у одноэтажных домов — полумансарда под коньком:
      // перекрытие над дальней половиной + лестница, лут-тайник наверху.
      // v160-2 (репорт: «ступени к потолку, парящие»): лестница шла
      // В СПЛОШНУЮ плиту (верхние ступени внутри неё) и кубы висели
      // без опоры. Теперь: ЛАЗ в плите над лестницей (плита восточнее
      // лаза), 8 ступеней с КОСОУРАМИ-досками под ними
      if (type === 'house' && w > 5.5 && d > 5.5 && h >= 2.75) {
        const loftY = baseY + 2.62
        const stairX = cx - w / 2 + 1.05
        const z0 = cz + d / 2 - 0.55
        const holeW = 1.5
        const lx0 = stairX + holeW / 2
        const lx1 = cx + w / 2 - 0.35
        if (lx1 - lx0 > 0.8) {
          const loft = new THREE.Mesh(boxGeo, woodFloorMat)
          loft.scale.set(lx1 - lx0, 0.1, d / 2 - 0.5)
          loft.position.set((lx0 + lx1) / 2, loftY, cz - d / 4)
          loft.castShadow = hi; loft.receiveShadow = hi
          staticRoot.add(loft)
          colliders.push({ kind: 'box', cx: (lx0 + lx1) / 2, cz: cz - d / 4, y0: loftY - 0.1, y1: loftY, hx: (lx1 - lx0) / 2, hz: (d / 2 - 0.5) / 2 })
          lootSpots.push({ x: (lx0 + lx1) / 2, z: cz - d / 4, y: loftY + 0.3, tier: 'mid', inside: true })
        }
        addStairs(stairX, z0, baseY, 8, 'n')
        const runLen = 3.5, rise = 2.56
        const pitch = Math.atan2(rise, runLen)
        for (const sx of [stairX - 0.52, stairX + 0.52]) {
          const board = new THREE.Mesh(boxGeo, wallMats.house2)
          board.scale.set(0.07, 0.2, Math.hypot(runLen, rise) + 0.3)
          board.position.set(sx, baseY + rise / 2 - 0.1, z0 - runLen / 2 - 0.25)
          board.rotation.x = pitch
          staticRoot.add(board)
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

    // печная труба (жилые дома) — v64: стройнее (0.44) и выше
    // (была «пеньком» 0.56 в рост стены)
    if (type === 'house' || type === 'twostory') {
      const rise = type === 'house' ? Math.max(1.3, w * 0.24) : 1.4
      const chx = cx + (rand01(cx, cz) < 0.5 ? -1 : 1) * w * 0.22
      const chz = cz + (rand01(cx, cz + 7) < 0.5 ? -1 : 1) * d * 0.15
      const chH = rise + 1.6
      const chim = new THREE.Mesh(boxGeo, chimneyBrickMat)
      chim.scale.set(0.44, chH, 0.44)
      chim.position.set(chx, baseY + h + chH / 2 - 0.35, chz)
      chim.castShadow = hi
      staticRoot.add(chim)
      const cap = new THREE.Mesh(boxGeo, roofMats.house)
      cap.scale.set(0.62, 0.14, 0.62)
      cap.position.set(chx, baseY + h + chH - 0.3, chz)
      staticRoot.add(cap)
      colliders.push({ kind: 'box', cx: chx, cz: chz, y0: baseY + h, y1: baseY + h + chH - 0.3, hx: 0.23, hz: 0.23 })
      // v240 «СВЕЖИЙ СНЕГ»: оголовок трубы — центр дыма (зимой);
      // сосульки регистрирует addGableRoof (край кровли, v244)
      CHIMNEY_SPOTS.push({ x: chx, y: baseY + h + chH - 0.25, z: chz })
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
      // v64 «ФАСАД» (репорт «балконы кривые»): плита УЖЕ (2.35 —
      // была 3.2 и перекрывала окна 2 этажа), перила со СТОЙКАМИ-
      // балясинами, «приклеенные» кронштейны заменены КОЛОННАМИ
      // крыльца (несут плиту снизу), в проёме — распахнутая
      // балконная дверь (полотно, без коллайдера — проход жив)
      if (type === 'townhouse') {
        const balcY = floorY + 0.125
        const bw = 2.35, bd = 1.35
        const bcz = cz + d / 2 + bd / 2
        const bfloor = new THREE.Mesh(boxGeo, concreteFloorMat)
        bfloor.scale.set(bw, 0.22, bd)
        bfloor.position.set(cx, balcY - 0.11, bcz)
        bfloor.castShadow = hi; bfloor.receiveShadow = hi
        staticRoot.add(bfloor)
        colliders.push({ kind: 'box', cx, cz: bcz, y0: balcY - 0.22, y1: balcY, hx: bw / 2, hz: bd / 2 })
        // перила: дальний край + бока, сверху поручень
        const railMat = lam(0x2f3338)
        const railTopMat = lam(0x8a9096)
        for (const [px, pz, sx, sz] of [
          [0, bd / 2 - 0.07, bw, 0.1], [-bw / 2 + 0.06, 0, 0.1, bd], [bw / 2 - 0.06, 0, 0.1, bd],
        ] as [number, number, number, number][]) {
          const rail = new THREE.Mesh(boxGeo, railMat)
          rail.scale.set(sx, 1.05, sz)
          rail.position.set(cx + px, balcY + 0.525, bcz + pz)
          rail.castShadow = hi
          staticRoot.add(rail)
          const top = new THREE.Mesh(boxGeo, railTopMat)
          top.scale.set(sx + 0.08, 0.07, sz + 0.08)
          top.position.set(cx + px, balcY + 1.09, bcz + pz)
          staticRoot.add(top)
          colliders.push({ kind: 'box', cx: cx + px, cz: bcz + pz, y0: balcY, y1: balcY + 1.05, hx: sx / 2, hz: sz / 2 })
        }
        // v64: балясины-стойки перил (перила больше не «парят»)
        {
          const balMat = lam(0x555b62)
          const nF = Math.max(3, Math.round(bw / 0.42))
          for (let i = 1; i < nF; i++) {
            const px = -bw / 2 + 0.08 + (bw - 0.16) * i / nF
            const bal = new THREE.Mesh(boxGeo, balMat)
            bal.scale.set(0.05, 0.95, 0.05)
            bal.position.set(cx + px, balcY + 0.475, bcz + bd / 2 - 0.07)
            staticRoot.add(bal)
          }
          const nS = Math.max(2, Math.round(bd / 0.42))
          for (const sgn of [-1, 1]) {
            for (let i = 1; i < nS; i++) {
              const pz = -bd / 2 + 0.08 + (bd - 0.16 - bd / 2 + 0.2) * i / nS
              const bal = new THREE.Mesh(boxGeo, balMat)
              bal.scale.set(0.05, 0.95, 0.05)
              bal.position.set(cx + sgn * (bw / 2 - 0.06), balcY + 0.475, bcz + pz)
              staticRoot.add(bal)
            }
          }
        }
        // v64: балконная дверь — две створки, распахнуты ВНУТРЬ
        // (комнату «проветривают»; проход свободен — коллайдера нет)
        {
          const leafW = BALC_W / 2 - 0.04
          const balcDoorMat = lam(0x71513a)
          const liteMat = winMat
          for (const sgn of [-1, 1]) {
            const piv = new THREE.Group()
            piv.position.set(cx + sgn * (leafW + 0.04), y0 + BALC_H0, cz + d / 2)
            piv.rotation.y = sgn * 0.42
            const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, BALC_H1 - BALC_H0 - 0.08, 0.07), balcDoorMat)
            leaf.position.set(-sgn * leafW / 2, (BALC_H1 - BALC_H0) / 2, 0)
            leaf.castShadow = hi
            piv.add(leaf)
            for (const ly of [0.55, 1.5]) {
              const lite = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.24, 0.62, 0.02), liteMat)
              lite.position.set(-sgn * leafW / 2, ly, 0.045)
              piv.add(lite)
            }
            // статичные полотна — в staticRoot (склейка v60)
            staticRoot.add(piv)
          }
        }
        // v64: НИЖНИЙ пояс балкона — фриз между балконной плитой и
        // козырьком входа (закрывает щель плита/стена на фасаде)
        {
          const frieze = new THREE.Mesh(boxGeo, mat)
          frieze.scale.set(bw, 0.34, 0.1)
          frieze.position.set(cx, balcY - 0.34, cz + d / 2 + 0.05)
          staticRoot.add(frieze)
        }
        lootSpots.push({ x: cx, z: bcz, y: balcY + 0.3, tier, inside: false })
      }
    }

    // лут внутри (первый этаж)
    const innerCount = type === 'warehouse' ? 4 : 2 + Math.floor(Math.random() * 2)
    for (let i = 0; i < innerCount; i++) {
      lootSpots.push({ x: cx + (Math.random() - 0.5) * (w - 2.4), z: cz + (Math.random() - 0.5) * (d - 2.4), y: baseY + 0.25, tier, inside: true })
    }

    // v64 «ФАСАД»: СЕЙФ «ШИФР» — в ~половине таунхаусов/двухэтажек,
    // северо-восточный угол (подальше от лестницы вдоль западной
    // стены). Детерминированно от координат — тесты воспроизводимы
    if ((type === 'townhouse' || type === 'twostory') && rand01(cx * 0.31 + 11, cz * 0.7) < 0.55) {
      addSafe(cx + w / 2 - 1.05, y0, cz - d / 2 + 0.55)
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
      // v179 ФИКС: база дома — по ВИДИМОМУ рельефу (meshHeight):
      // на склонах сетка выше функции до 2 м — дома «утопали».
      // Двор-пятна городов плоские, тут расходение мало, но краевые
      // дома/хутора сидели в земле
      const baseY = Math.max(terrainHeight(b.cx, b.cz), meshHeight(b.cx, b.cz))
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
  // v218 «СЛОМАННЫЕ КАК ПОСЛЕ АВАРИИ/ВЗРЫВА» (репорт: «фоновые
  // машины, в которых нельзя ехать, замени на сломанные — как при
  // аварии или взрыве»): 2 варианта — (а) обгорелая после пожара:
  // угольно-чёрный кузов, закопчённые стёкла, сиденье выгорело,
  // капот/крышка багажника ПРИОТКРЫТЫ (вверх под углом — рваные
  // петли после взрыва), кузов перекошен (поворот вокруг X),
  // передок смят (короче/ниже); (б) битая: вмятина-скос, но родной
  // цвет. Оба стоят с наклоном на обочине (крен ~4°, одно колесо
  // спущено — ниже). Колёса у обгорелой — на дисках (резина сгорела).
  const carPaintMats = [0x6a4a3a, 0x565a5e, 0x6a6a4c, 0x4a5a62, 0x7a5a40].map(c => lam(c))
  const carBurntMat = lam(0x17181a)       // уголь после пожара
  const carBurntMat2 = lam(0x232528)      // лёгкий прогар
  const carGlassMat = lam(0x22303c)
  const carGlassBurntMat = lam(0x0a0c10)  // закопчённое
  const carWheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 10)
  const carWheelMat = lam(0x1d1d1d)

  // ---- v222 «БИТЫЕ МАШИНЫ»: развалина из СКАЧАННЫХ raw-scan моделей ----
  // (Sketchfab CC-BY → Objaverse-HF, как парк машин и природа).
  // Репорт юзера: «фоновые машины не должны быть как клоны наших, а
  // скачать битые непригодные — по графике как наши, но не в прямом
  // смысле». До этого: buildVehicleModel('jeep'|'pickup') — тот же
  // GLB, что у ездящих машин, перекрашенный в уголь = «клоны наших».
  // Теперь: 5 настоящих сканов-развалин (Destroyed Car 01/03/06/07,
  // Destroyed Cars) — фотограмметрия как парк, но ДРУГИЕ машины.
  // Фолбэк: не загрузились сканы → прежняя геометрия v218 (боксы).
  function buildWreckFromGLB(_kind: 'jeep' | 'pickup' | 'any', _burnt: boolean): THREE.Group | null {
    // v222: приоритет — НАСТОЯЩИЕ скан-развалины из wrecks3d
    // (v223: _kind/_burnt не используются — сканы сами «битые»)
    const kinds = wreckKinds()
    if (!kinds.length) return null
    const kind = kinds[Math.floor(Math.random() * kinds.length)]
    const g = buildWreckModel(kind)
    if (!g) return null
    // лёгкая вариация каждого экземпляра: крен/поворот уже в addCarWreck
    // (rotation.y = rotY, rotation.z крен); масштаб 0.92-1.08 —
    // один и тот же скан в толпе не выглядит штампованным
    g.scale.setScalar(0.92 + Math.random() * 0.16)
    return g
  }

  function addCarWreck(x: number, z: number, rotY: number) {
    // v42: развалина не на полотне (жёсткий предохранитель)
    if (onAnyRoad(x, z, 5.5)) return
    const y = terrainHeight(x, z)
    if (y < 1.8) return
    // v223 «СТАРЫЕ МОДЕЛЬКИ»: УДАЛЁН фолбэк v218 (боксы-«целые»
    // машины — юзер: «старые фоновые модельки машин нужно удалить»;
    // VLM по скрину: «два целых тёмных силуэта-плейсхолдера»).
    // Это были тёмные боксы-кузова + стёкла + колёса, которые
    // ставились, когда GLB-сканы не успели загрузиться — и висели
    // как «целые машины» навсегда. Теперь: нет скана — нет развалины
    // (пусто лучше фейковой целой; сканы грузятся в старте матча).
    const glb = buildWreckFromGLB('any', false)
    if (!glb) return
    glb.position.set(x, y, z)
    glb.rotation.y = rotY
    glb.rotation.z = (Math.random() - 0.5) * 0.12
    staticRoot.add(glb)
    const swap = Math.abs(Math.sin(rotY)) > 0.5
    colliders.push({ kind: 'box', cx: x, cz: z, y0: y, y1: y + 1.9, hx: swap ? 0.95 : 2.1, hz: swap ? 2.1 : 0.95 })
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
    // v44 «ЛУЧ»: парк — зона аттракционов, случайные бочки/разбитые
    // машины не в духе места: колесо/карусель/будки ставим вручную
    if (t.kind === 'park') continue
    // v49 «ВЕЕР»: метеостанция — научный пост: весь реквизит вручную
    // (мачта/будка/домик/щит — блок ниже), случайные бочки не в духе
    if (t.kind === 'meteo') continue
    // v62 «ФАКЕЛ»: сигнальная вышка — весь реквизит вручную (башня/
    // марш/кабина/костёр — блок ниже), случайные бочки не в духе
    if (t.kind === 'signal') continue
    // v63 «ВЁСНА»: пионерлагерь — корпуса/линейка/кострище ставим
    // вручную (блок ниже); случайные бочки не в духе лагеря
    if (t.kind === 'camp') continue
    // v68 «КОЛОС»: элеватор — весь реквизит вручную (башня/силосы/
    // весовая/нория — блок ниже); случайные бочки и машины на
    // заготовительном пункте не место
    if (t.kind === 'elevator') continue
    // v71 «КОНТУР»: ГСК — весь реквизит вручную (ракушки/эстакада/
    // верстак/бочки/стирки — блок ниже); случайные бочки кольцом
    // 12–30 м от центра падали ПРЯМО В ПРОУЛОК между рядами
    // (живой зонд: бочка r 0.46 внутри площадки)
    if (t.kind === 'garages') continue
    // v54 «ВЫМПЕЛ»: промысел — весь реквизит вручную (вышка/факел/
    // качалки/резервуары/бытовка); бочки ставим СВОИ у резервуаров
    // (случайный разброс мог закинуть бочку внутрь цистерны)
    if (t.kind === 'oilfield') continue
    // v55 «ПРИЛИВ»: ГЭС — весь реквизит вручную (плотина/зал/пирс);
    // случайные бочки/развалины на гребне не в духе гидроузла
    if (t.kind === 'ges') continue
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
      WRECK_SPOTS.push({ x: px, z: pz, rotY: Math.floor(rand2() * 2) * Math.PI / 2 + (rand2() - 0.5) * 0.4, burnt: Math.random() < 0.45 })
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
    // v178 «ТОПЛИВО»: фирменные КАНИСТРЫ у заправки (forceId — без
    // рандома: на АЗС бензин ЕСТЬ всегда, иначе заправленный бак —
    // рулетка) — по одной у каждой колонки + пара у склада
    {
      const [fx, fz] = toW(3.6, 2.6)
      const [gx, gz] = toW(-5.6, 2.2)
      const [hx, hz] = toW(5.4, -2.6)
      lootSpots.push({ x: fx, z: fz, y: terrainHeight(fx, fz) + 0.25, tier: 'mid', inside: false, forceId: 'fuelcan' })
      lootSpots.push({ x: gx, z: gz, y: terrainHeight(gx, gz) + 0.25, tier: 'mid', inside: false, forceId: 'fuelcan' })
      lootSpots.push({ x: hx, z: hz, y: terrainHeight(hx, hz) + 0.25, tier: 'mid', inside: false, forceId: 'fuelcan' })
    }
    lootSpots.push({ x: cx, z: cz - 4.4, y: y + 0.25, tier: 'mid', inside: true })
  }

  // АЗС «Галоген» на Р-10 (Порт → Железногорск): 22 м от оси дороги,
  // осево-выровненная площадка на плоском краю «плашки» Порта
  addGasStation(465, 172)

  // ============================================================
  // v170 «МОЙКА»: зона самообслуживания на юго-западном углу
  // площадки АЗС — врезанный в бетон лоток с решёткой, шланг на
  // катушке, знак «МОЙКА» и painted-рамка зоны. Стоящая в зоне
  // машина отмывается от грязи за ~6 с (game.ts)
  // ============================================================
  {
    const cx = 465, cz = 172
    const y = meshHeight(cx, cz)
    if (y > 2.5) {
      const g = new THREE.Group()
      g.position.set(cx, y, cz)
      // зона в ЛОКАЛЬНЫХ координатах станции (pad 15×11, верх +0.12):
      // юго-западный сектор, не задевая колонки (z=+1.6) и киоск
      const wx = -4.2, wz = 3.6           // центр зоны
      // врезанный лоток-мойка: тёмная плита чуть ниже уровня бетона
      const bayMat = lam(0x3a3d42)
      const bay = new THREE.Mesh(boxGeo, bayMat)
      bay.scale.set(5.0, 0.1, 2.4)
      bay.position.set(wx, 0.1, wz)
      bay.receiveShadow = hi
      g.add(bay)
      // решётка-«грязеуловитель» вдоль лотка (тёмные полосы)
      for (let i = -2; i <= 2; i++) {
        const bar = new THREE.Mesh(boxGeo, lam(0x23252a))
        bar.scale.set(0.34, 0.11, 2.2)
        bar.position.set(wx + i * 1.05, 0.115, wz)
        g.add(bar)
      }
      // пенный столбик-мойдодыр с щёткой (западный торец зоны)
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.25, 10), lam(0x4a7f6f))
      post.position.set(wx - 2.9, 0.7, wz)
      post.castShadow = hi
      g.add(post)
      const brushHead = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 10), lam(0x2e6d54))
      brushHead.position.set(wx - 2.9, 1.45, wz)
      brushHead.castShadow = hi
      g.add(brushHead)
      // шланг на катушке у столбика
      const reel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 8, 14), lam(0x8a9096))
      reel.position.set(wx - 2.9, 0.85, wz + 0.45)
      reel.rotation.y = Math.PI / 2
      g.add(reel)
      // знак «МОЙКА» на столбике (лицом на зону, на север)
      const sign = textPanel(1.7, 0.75, (gc, w, h) => {
        gc.fillStyle = '#1d6e50'
        gc.fillRect(0, 0, w, h)
        gc.strokeStyle = '#d8f5e8'
        gc.lineWidth = 4
        gc.strokeRect(4, 4, w - 8, h - 8)
        gc.fillStyle = '#eafff4'
        gc.font = 'bold 46px Arial'
        gc.textAlign = 'center'
        gc.textBaseline = 'middle'
        gc.fillText('МОЙКА', w / 2, h / 2)
      })
      sign.position.set(wx - 2.9, 1.95, wz)
      g.add(sign)
      const signBack = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.75), lam(0x14503b))
      signBack.position.set(wx - 2.7, 1.95, wz)
      signBack.rotation.y = Math.PI
      g.add(signBack)
      // painted-рамка зоны на бетоне (белые уголки)
      const frame = new THREE.Group()
      for (const [dx, dz, sx, sz] of [
        [-2.4, -1.15, 2.2, 0.14], [2.4, -1.15, 2.2, 0.14],
        [-2.4, 1.15, 2.2, 0.14], [2.4, 1.15, 2.2, 0.14],
        [-2.4, -1.15, 0.14, 2.2], [-2.4, 1.15, 0.14, 2.2],
        [2.4, -1.15, 0.014, 2.2], [2.4, 1.15, 0.14, 2.2],
      ] as [number, number, number, number][]) {
        const seg = new THREE.Mesh(boxGeo, lam(0xe8e4d8))
        seg.scale.set(sx, 0.02, sz)
        seg.position.set(wx + dx, 0.125, wz + dz)
        frame.add(seg)
      }
      g.add(frame)
      staticRoot.add(g)
      // экспорт зоны для game.ts (триггер мойки): мировые координаты
      WASH_ZONE.x = cx + wx
      WASH_ZONE.z = cz + wz
      WASH_ZONE.r = 2.6
    }
  }

  // ============================================================
  // v17 «БЕРЁЗА»: ВОЕННЫЙ АЭРОДРОМ — ВПП 170×26 м с разметкой и
  // огнями, разбитый Ан-2 на полосе, диспетчерская вышка (2 марша,
  // обзорная площадка + навес), ветровой конус, рулёжная площадка.
  // Полоса — часть физики мира: плоская «плашка» towns-layout.
  // ============================================================
  // v49 «ВЕЕР»: живые приборы (объявлены РАНЬШЕ своего блока —
  // ветровой конус ВПП v51 заполняет их ещё в аэродромной секции)
  const meteoAnim: {
    anemometer: THREE.Object3D
    vane: THREE.Object3D
    windsock: THREE.Group
    windsockCone: THREE.Object3D
  } = {
    anemometer: new THREE.Group(),
    vane: new THREE.Group(),
    windsock: new THREE.Group(),
    windsockCone: new THREE.Group(),
  }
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
      applyWorldTexture(asphMat as THREE.MeshLambertMaterial, loadPhotoTexture('asphalt_diff.webp', makeConcreteTexture), 0.3, 0.4, 'xz')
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
      // v190 «ФОТО 2.0»: щебень-обочина — фото-текстура gravel (PolyHaven CC0)
      const shMat = lam(0x8a8070)
      applyWorldTexture(shMat, loadPhotoTexture('gravel_diff.webp', makeConcreteTexture), 0.06, 0.5, 'xz')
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
      // v51 «ИКАР»: конус ЖИВОЙ — поворачивается по «ветру» острова
      // (тот же meteoWindDir, что у флюгера метеостанции), при штиле
      // повисает, при шквале — натягивается горизонтально (game.ts)
      {
        const sx = 636, sz = -158
        const sy = terrainHeight(sx, sz)
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 8), lam(0xd8d4c8))
        pole.position.set(sx, sy + 2.1, sz)
        pole.castShadow = hi
        staticRoot.add(pole)
        colliders.push({ kind: 'cylinder', cx: sx, cz: sz, y0: sy, y1: sy + 4.2, r: 0.14 })
        // полосатый конус на шарнире-пивоте (ось конуса локально +X)
        const sockMat = lam(0xd8642a)
        // v52 БАГФИКС «МЁРТВЫЕ ПРИБОРЫ» (критично): конус/анемометр/
        // флюгер складывались в staticRoot, который в конце сборки
        // СКЛЕИВАЕТСЯ и УДАЛЯЕТСЯ (bakeStaticRoot) — «живые» группы
        // отвязывались от сцены, вращался только невидимый оригинал,
        // а на карте оставалась замороженная статическая копия.
        // Теперь — как турбины/маяки/колесо — сразу в scene
        const sock = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.6, 8, 1, true), sockMat)
        sock.rotation.z = -Math.PI / 2
        // v52 БАГФИКС «ПРОВИС НЕ У ШАРНИРА»: конус вращался вокруг
        // СВОЕГО центроида — широкий рот отрывался от столба вверх,
        // кольца-полосы оставались на месте. Выносим конус+кольца
        // в hinge-группу у топа столба (широкий конец = шарнир)
        sock.position.set(1.3, 0, 0)
        const hinge = new THREE.Group()
        hinge.position.set(0.3, 0, 0)
        hinge.add(sock)
        const windsock = new THREE.Group()
        windsock.position.set(sx, sy + 3.9, sz)
        windsock.rotation.y = 0.9
        windsock.add(hinge)
        // кольца-полосы (едут вместе с конусом — дети шарнира)
        for (const off of [-0.8, 0.3]) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 10), lam(0xe8e4da))
          ring.rotation.y = Math.PI / 2
          ring.position.set(1.3 + off, 0, 0)
          hinge.add(ring)
        }
        scene.add(windsock)
        meteoAnim.windsock = windsock
        meteoAnim.windsockCone = hinge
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

      // ---- v51 «ИКАР»: СТОЯНКА МОТОДЕЛЬТАПЛАНА (юг ВПП, севернее
      // Ан-2): разметка-уголки «ящика» 7×6, щит «АЭРОКЛУБ» на двух
      // столбиках, гарантированный лут (обыскать обломки Ан-2) ----
      {
        // уголки стоянки на полотне (как парковочный «ящик»)
        const mk = Math.PI / 2
        const corner = (cx: number, cz: number, ix: number, iz: number) => {
          const m1 = new THREE.Mesh(boxGeo, paintMat)
          m1.scale.set(0.32, 0.02, 1.6)
          m1.position.set(cx + ix * 0.64, baseY + 0.16, cz + iz * 0.8)
          staticRoot.add(m1)
          const m2 = new THREE.Mesh(boxGeo, paintMat)
          m2.scale.set(1.6, 0.02, 0.32)
          m2.position.set(cx + ix * 0.8, baseY + 0.16, cz + iz * 0.64)
          staticRoot.add(m2)
        }
        corner(651.5, -51, 1, 1); corner(658.5, -51, -1, 1)
        corner(651.5, -45, 1, -1); corner(658.5, -45, -1, -1)
        // щит «АЭРОКЛУБ» на двух столбиках — лицом на восток (к полосе)
        const ax = 646.5, az = -58
        const ay = terrainHeight(ax, az)
        for (const ox of [-0.8, 0.8]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 6), lam(0x8a9096))
          post.position.set(ax + ox, ay + 0.95, az)
          post.castShadow = hi
          staticRoot.add(post)
          // v52 БАГФИКС «ЩИТ БЕЗ НОГ»: у остальных щитов столбы
          // материальны (как ВПП-щит выше) — эти проскочили
          colliders.push({ kind: 'cylinder', cx: ax + ox, cz: az, y0: ay, y1: ay + 1.9, r: 0.1 })
        }
        const ap = textPanel(2.3, 1.35, (gc, w, h) => {
          gc.fillStyle = '#1e2c3a'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#7fd0e8'
          gc.lineWidth = 4
          gc.strokeRect(4, 4, w - 8, h - 8)
          gc.fillStyle = '#7fd0e8'
          gc.font = 'bold 26px Arial'
          gc.textAlign = 'center'
          gc.textBaseline = 'middle'
          gc.fillText('АЭРОКЛУБ', w / 2, 24)
          gc.fillStyle = '#ffffff'
          gc.font = 'bold 17px Arial'
          gc.fillText('«БЕРЁЗА»', w / 2, 50)
          gc.fillStyle = '#cfe2d0'
          gc.font = 'bold 13px Arial'
          gc.fillText('МОТОДЕЛЬТАПЛАН «ИКАР»', w / 2, 72)
          gc.fillStyle = '#ffe066'
          gc.font = 'bold 13px Arial'
          gc.fillText('[F] — ВЗЛЁТ · ОСН. 1951', w / 2, h - 18)
        })
        ap.position.set(ax, ay + 1.55, az + 0.05)
        ap.rotation.y = mk
        staticRoot.add(ap)
        const ab = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.35), lam(0x9aa0a6))
        ab.position.set(ax, ay + 1.55, az - 0.05)
        ab.rotation.y = mk + Math.PI
        staticRoot.add(ab)
        // гарантированный лут: энергетик у щита + медпакет у обломков Ан-2
        lootSpots.push({ x: ax + 1.2, z: az + 1.6, y: ay + 0.12, tier: 'mid', inside: false, guaranteed: true, forceId: 'energy' })
        lootSpots.push({ x: 651, z: -30, y: terrainHeight(651, -30) + 0.12, tier: 'mid', inside: false, guaranteed: true, forceId: 'medkit' })
      }
    }
  }

  // ---------- v16: взрывные бочки у складов/промзон ----------
  {
    const randB = mulberry32(777)
    for (const t of towns) {
      // v32 «БЛАГОВЕСТ»: у церкви бочек нет (см. skip пропсов)
      if (t.kind === 'watertower') continue
      // v49 «ВЕЕР»: у метеостанции бочек нет — приборный пост, не склад
      if (t.kind === 'meteo') continue
      // v54 «ВЫМПЕЛ»: у промысла — свои бочки у резервуаров (ручные,
      // см. блок ниже: без пересечений с цистернами/качалками)
      if (t.kind === 'oilfield') continue
      // v71 «КОНТУР»: у ГСК свои бочки у эстакады (случайные
      // взрывные могли встать в проулке у мото/багги)
      if (t.kind === 'garages') continue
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
      // v239 «ЗИМА»: чаша фонтана замёрзла (мутный лёд вместо воды)
      const water = new THREE.Mesh(fountainWaterGeo, lam(isWinter() ? 0xb3cfdf : 0x4a7d94))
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

  // ---------- v160 «ДОРОГА»: зебры + лежачий полицейский перед
  // каждым городом на трассе; знак города — стойка НА ОСЕВОЙ ЛИНИИ
  // полотна (v159-гантри убран: столбы 5 м на склоне висели в
  // воздухе — «палки»). Зебра: полосы длинной стороной ПОПЕРЁК
  // полотна, смещение ВДОЛЬ оси трассы (v159 сдвигал поперёк —
  // полосы ложились вдоль дороги кучей сбоку)
  const zebraMat = lam(0xe8e6df)
  const humpMat = lam(0x3d4046)
  const humpPaint = lam(0xd8b73c)
  for (let j = 0; j < TOWNS_LAYOUT.length; j++) {
    const town = TOWNS_LAYOUT[j]
    const link = ROAD_LINKS.find(([ai, bi]) => ai === j || bi === j)
    if (!link) continue
    const other = link[0] === j ? TOWNS_LAYOUT[link[1]] : TOWNS_LAYOUT[link[0]]
    const dx = other.x - town.x, dz = other.z - town.z
    const len = Math.hypot(dx, dz)
    const ux = dx / len, uz = dz / len
    const rotY = Math.atan2(ux, uz)
    const tZ = (town.radius + 10) / len
    const zx = town.x + dx * tZ, zz = town.z + dz * tZ
    const zy = meshHeight(zx, zz)
    if (zy <= 1.6) continue
    // «зебра»: 6 белых полос; смещение — ВДОЛЬ дороги (ux,uz),
    // полоса (7.0 по X при rotY) ложится поперёк полотна
    for (let s = 0; s < 6; s++) {
      const off = (s - 2.5) * 0.62
      const stripe = new THREE.Mesh(boxGeo, zebraMat)
      stripe.scale.set(7.0, 0.04, 0.34)
      stripe.position.set(zx + ux * off, zy + 0.1, zz + uz * off)
      stripe.rotation.y = rotY
      stripe.receiveShadow = hi
      staticRoot.add(stripe)
    }
    // лежачий полицейский — на оси, чуть дальше зебры ВДОЛЬ дороги
    const hx2 = zx + ux * 3.1, hz2 = zz + uz * 3.1
    const hump = new THREE.Mesh(boxGeo, humpMat)
    hump.scale.set(7.0, 0.22, 1.15)
    hump.position.set(hx2, zy + 0.15, hz2)
    hump.rotation.y = rotY
    hump.castShadow = hi; hump.receiveShadow = hi
    staticRoot.add(hump)
    const face = new THREE.Mesh(boxGeo, humpPaint)
    face.scale.set(7.0, 0.1, 0.16)
    face.position.set(hx2 - ux * 0.62, zy + 0.2, hz2 - uz * 0.62)
    face.rotation.y = rotY
    staticRoot.add(face)
    // v162 «ПОЛИЦЕЙСКИЙ»: коллайдер — ЧЕСТНАЯ полоса 7×1.2 м (был
    // квадрат 7.2×7.2: машина билась в невидимую «стену» и не могла
    // проехать) + флаг bump: переезжаемая неровность (подвеска
    // глотает), а не препятствие — см. physics.ts bump-ветку
    colliders.push({ kind: 'box', cx: hx2, cz: hz2, y0: zy, y1: zy + 0.26, hx: 3.5, hz: 0.6, stair: true, bump: true })
    // v163: якорь гребня для подвески (профиль колёсам) и тестов
    BUMP_SPOTS.push({ x: hx2, z: hz2, y: zy, ux, uz, h: 0.26 })
    // знак города — НА ОБОЧИНЕ полотна (v175: юзер просил убрать
    // знаки из середины дороги — стойка на осевой мешала езде;
    // сдвигаем на 4.4 м наружу от оси, лицом едущим): обычная
    // дорожная стойка 2.6 м + щит с названием
    const tP = (town.radius + 24) / len
    const gx = town.x + dx * tP - uz * 4.4, gz = town.z + dz * tP + ux * 4.4
    const gy = meshHeight(gx, gz)
    if (gy <= 1.6) continue
    const sg = new THREE.Group()
    sg.position.set(gx, gy + 0.1, gz)
    sg.rotation.y = rotY
    const pole = new THREE.Mesh(roadSignPoleGeo, lam(0x7a7f85))
    pole.position.set(0, 1.3, 0)
    pole.castShadow = hi
    sg.add(pole)
    const panel = textPanel(1.9, 1.0, (gc, w, h) => {
      gc.fillStyle = '#15508a'
      gc.fillRect(0, 0, w, h)
      gc.strokeStyle = '#ffffff'
      gc.lineWidth = 5
      gc.strokeRect(5, 5, w - 10, h - 10)
      gc.fillStyle = '#ffffff'
      gc.textAlign = 'center'
      gc.textBaseline = 'middle'
      gc.font = 'bold 30px Arial'
      gc.fillText(SHORT_NAMES[j], w / 2, 34)
      gc.font = 'bold 22px Arial'
      gc.fillStyle = '#ffd24a'
      gc.fillText('60', w / 2, 72)
    })
    panel.position.set(0, 2.25, 0.04)
    sg.add(panel)
    staticRoot.add(sg)
    colliders.push({ kind: 'cylinder', cx: gx, cz: gz, y0: gy, y1: gy + 2.6, r: 0.1 })
  }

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
  applyWorldTexture(fenceConcreteMat, loadPhotoTexture('concrete_diff.webp', makeConcreteTexture), 0.22, 0.5)
  const fenceWoodMat = new THREE.MeshLambertMaterial({ color: 0x8a7a5a })
  // v188: заборы из фото-досок (было пиксельное 256px canvas)
  applyWorldTexture(fenceWoodMat, loadPhotoTexture('weathered_planks_diff.webp', makePlankTexture), 0.3, 0.5)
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
      // v59 БАГФИКС «рельсы над водой»: путь тянулся до s 207.5, но
      // вода по оси начинается с s 199 — последние ~8.5 м ШПАЛ/РЕЛЬСОВ
      // висели НАД ЗАЛИВОМ без опор, и дрезина каталась по «воздушным»
      // рельсам (высадка на хвосте — прямо в воду). Теперь путь
      // заканчивается у берега честным упором-брусом (s ~194.5),
      // maxS дрезины — 192 (drezina.ts)
      const RAIL_END_S = 195
      const railY = (s: number) => Math.max(terrainHeight(sx + rux * s, sz + ruz * s), 0.4) + 0.09
      // шпалы (шаг 1.4 м) + две нитки рельсов сегментами по 5.6 м
      for (let s = 6; s < RAIL_END_S; s += 1.4) {
        const cx = sx + rux * s, cz = sz + ruz * s
        const cy = railY(s)
        const sl = new THREE.Mesh(boxGeo, sleeperMat)
        sl.scale.set(0.85, 0.09, 0.22)
        sl.position.set(cx, cy - 0.045, cz)
        sl.rotation.y = Math.atan2(rux, ruz)
        staticRoot.add(sl)
      }
      for (let s = 6; s < RAIL_END_S; s += 5.6) {
        const segLen = Math.min(5.6, RAIL_END_S - s)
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
      // v59: УПОР-БУРС в конце пути (у кромки воды) — путь
      // «разобран/оборван у залива», как у настоящих брошенных веток
      {
        const bs = 194.2
        const bx = sx + rux * bs, bz = sz + ruz * bs
        const by = railY(bs)
        const beam = new THREE.Mesh(boxGeo, darkMat2)
        beam.scale.set(1.7, 0.5, 0.4)
        beam.position.set(bx, by + 0.28, bz)
        beam.rotation.y = Math.atan2(rux, ruz)
        beam.castShadow = hi
        staticRoot.add(beam)
        colliders.push({ kind: 'box', cx: bx, cz: bz, y0: by, y1: by + 0.55, hx: 0.35, hz: 0.9 })
        for (const o of [-0.62, 0.62]) {
          const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.7, 6), rustMat)
          pile.position.set(bx + rpx * o, by - 0.3, bz + rpz * o)
          pile.rotation.x = 0.3
          staticRoot.add(pile)
        }
      }
      // v59 БАГФИКС «дрезина сквозь вагоны»: сцеп стоял НА ГЛАВНОМ
      // пути (s 38–47) — дрезина (7–192, без проверки препятствий)
      // ПРОЕЗЖАЛА СКВОЗЬ ~13 м сплошных вагонеток и брёвен (пули при
      // этом в их коллайдерах ОСТАНАВЛИВАЛИСЬ — укрытие и движение
      // спорили). Теперь у станции — настоящий ЗАПАСНОЙ ПУТЬ: отвод
      // 12 м от стрелки и прямая ветка в 4.6 м от главного пути;
      // сцеп отставлен ТАМ (см. mkFlatcar ниже), главный путь свободен
      {
        const swS = 22
        const offAt = (sl: number) => (sl <= 0 ? 0.5 : sl >= 12 ? 4.6 : 0.5 + sl * (4.1 / 12))
        const rotAt = (sl: number) => Math.atan2(rux, ruz) + Math.min(sl, 12) * 0.028
        for (let s = 0; s < 36; s += 1.4) {
          const cx = sx + rux * (swS + s) + rpx * offAt(s)
          const cz = sz + ruz * (swS + s) + rpz * offAt(s)
          const cy = railY(swS + s)
          const sl = new THREE.Mesh(boxGeo, sleeperMat)
          sl.scale.set(0.85, 0.09, 0.22)
          sl.position.set(cx, cy - 0.045, cz)
          sl.rotation.y = rotAt(s)
          staticRoot.add(sl)
        }
        // рельсы ветки — две нитки сегментами 5.6 м (по кривой отвода)
        for (let s = 0; s < 33.2; s += 5.6) {
          const segLen = Math.min(5.6, 33.2 - s)
          for (const off of [-0.36, 0.36]) {
            const o1 = offAt(s), o2 = offAt(Math.min(33.2, s + segLen))
            const cx = sx + rux * (swS + s + segLen / 2) + rpx * ((o1 + o2) / 2 + off)
            const cz = sz + ruz * (swS + s + segLen / 2) + rpz * ((o1 + o2) / 2 + off)
            const cy = (railY(swS + s) + railY(swS + s + segLen)) / 2
            const rg = new THREE.Mesh(boxGeo, railMat)
            rg.scale.set(0.07, 0.12, segLen)
            rg.position.set(cx, cy + 0.02, cz)
            rg.rotation.y = rotAt(s + segLen / 2)
            rg.castShadow = hi
            staticRoot.add(rg)
          }
        }
      }

      // ---- сцеп из 3 вагонеток с брёвнами (на ЗАПАСНОМ пути, v59) ----
      const mkFlatcar = (s: number, off: number, derailed: boolean): { x: number; z: number; y: number } => {
        const cx = sx + rux * s + rpx * off, cz = sz + ruz * s + rpz * off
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
      const car1 = mkFlatcar(38, 4.6, false)
      const car2 = mkFlatcar(42.4, 4.6, false)
      const car3 = mkFlatcar(46.8, 4.6, true) // сошедшая с рельсов — у конца ветки
      // лут на вагонетках — ВПЛОТНУЮ к грузу (не «висит в воздухе»):
      // car.y = верх брёвен + 0.02; лут-меш добавит своё смещение
      lootSpots.push({ x: car1.x + 0.3, z: car1.z, y: car1.y - 0.03, tier: 'mid', inside: false })
      lootSpots.push({ x: car3.x - 0.3, z: car3.z + 0.3, y: car3.y - 0.03, tier: 'military', inside: false })
      lootSpots.push({ x: car2.x, z: car2.z + 0.6, y: car2.y - 0.03, tier: 'common', inside: false })

      // ---- ВОДОКАЧКА: 4 ноги + бак + коническая крыша + лестница ----
      // v46 БАГФИКС «башня в колее»: башня стояла на (sx+16, sz-20)
      // — северо-восточная нога в 0.27 м от ОСИ узкоколейки (в
      // колее!), верх лестницы тоже заходил на путь (VLM-аудит:
      // «ступени пересекают ж/д рельсы»; подтверждено геометрией:
      // путь идёт на ЮВ, любая лестница «с юга» на срезает его).
      // Перенос на 12 м север: все ноги ≥14 м от оси, лестница
      // теперь приходит С СЕВЕРА (проверено: не пересекает ни
      // путь, ни Р-16, ни здания вокзала, ни мост).
      {
        const wx = sx + 16, wz = sz - 32
        const wy = terrainHeight(wx, wz)
        V46_DEBUG.towerWx = wx; V46_DEBUG.towerWz = wz
        const legMat = lam(0x4a4438)
        const tankMat = lam(0x7d8288)
        const roofMat = lam(0x5c3a2e)
        // v74 «КЕРАМИКА»: клёпаный стальной бак — профлист с
        // заклёпками и потёками ржавчины (трипланар, Lambert)
        // v188: фото-металл (пиксельный canvas — в fallback)
        applyWorldTexture(tankMat, loadPhotoTexture('metal_plate_diff.webp', makeMetalTexture), 0.3, 0.62)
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
        // перила по периметру: восток/запад/юг — сплошные,
        // СЕВЕР — с ПРОЁМОМ под приход лестницы (x_rel 0.925..2.075)
        const railSides: [number, number, number, number][] = [
          [-2.62, 0, 0.1, 5.4], [2.62, 0, 0.1, 5.4], [0, 2.62, 5.4, 0.1],
          [-0.8875, -2.62, 3.625, 0.1], [2.3875, -2.62, 0.625, 0.1],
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
        // ЛЕСТНИЦА на площадку: марш с СЕВЕРА на юг, приходит в
        // ЦЕНТР северной стороны (проём в перилах); якорь подобран так,
        // чтобы верхняя ступень ЗАХОДИЛА на платформу (стык без щели).
        // v46: с юга марш срезал путь (см. комментарий выше) — разворот
        addStairs(wx + 1.5, wz - 14.5, wy, 24, 's')
        // лут наверху: снайперское гнездо с военным тиром
        lootSpots.push({ x: wx - 1.2, z: wz - 1.2, y: platY + 0.35, tier: 'military', inside: false })
        lootSpots.push({ x: wx + 1.4, z: wz + 1.0, y: platY + 0.35, tier: 'mid', inside: false })
      }

      // ---- СЕМАФОР у станции (мачта + крыло + линза) ----
      // v46: крыло было в 1.0 м от мачты БЕЗ крепления — читалось
      // «жёлтый шлагбаум висит в воздухе» (VLM-аудит у горловины).
      // Теперь крыло у самой мачты (0.55 м) + шарнир-муфта соединяет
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
        wing.position.set(mx, my + 4.6, mz + 0.55)
        wing.rotation.z = 0.5
        wing.rotation.y = Math.atan2(rux, ruz)
        staticRoot.add(wing)
        // v46: шарнир-муфта от мачты к крылу (крепление видно)
        const hinge = new THREE.Mesh(boxGeo, darkMat2)
        hinge.scale.set(0.22, 0.22, 0.55)
        hinge.position.set(mx, my + 4.6, mz + 0.3)
        hinge.rotation.y = Math.atan2(rux, ruz)
        staticRoot.add(hinge)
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

      // ---- ДРЕЗИНА (ручная): v46 «МУРАВЕЙ» — КАТАЕМАЯ ----
      // (статичный пропс на тупике убран — на главном пути стоит
      // настоящая дрезина с посадкой по F: см. drezina.ts; тупик
      // стрелочного перевода остаётся пустым декором пути)
      {
        // лут у тупика (на место убранного пропса — «бросили ящик»)
        const dx2 = sx + rux * 30 + rpx * 2.2
        const dz2 = sz + ruz * 30 + rpz * 2.2
        lootSpots.push({ x: dx2 + 1.2, z: dz2 + 0.4, y: railY(30) + 0.3, tier: 'common', inside: false })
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
      // v46 БАГФИКС «мосток в берме»: прежний ЛИНЕЙНЫЙ профиль
      // (3.4 → 0.79) нырял ПОД уступ-2 на первых ~8 сегментах —
      // из песка торчали только сваи (VLM с уровня земли:
      // «мосток утоплен/засыпан бермой»). Правильный профиль:
      // по берме (рельеф+0.15) до кромки воды (z=-126, dq≈51),
      // дальше 12-м спуск к земснаряду. Свыше этот дефект с
      // aired-аудитов не ловился — вид сверху читался нормально.
      {
        const px = -451
        const shoreZ = -146, deckY0 = terrainHeight(px, shoreZ) + 0.15
        const segs = 12
        const segLen = 2.667
        const walkEnd = shoreZ + segs * segLen   // -114
        const benchEnd = -126                    // кромка спуска (dq≈51)
        const topAt = (cz: number) => {
          if (cz >= benchEnd) return deckY0
          const k = Math.max(0, Math.min(1, (benchEnd - cz) / (benchEnd - walkEnd)))
          return deckY0 * (1 - k) + 0.79 * k
        }
        const plankMat = lam(0x8a7452)
        for (let i = 0; i < segs; i++) {
          const cz = shoreZ + (i + 0.5) * segLen
          const top = topAt(cz)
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
        // v46 «РЫБАЛКА»: точка ужения на СПУСКЕ сходни (z=-116,
        // над подводным откосом) — заброс на запад в озеро котлована
        FISHING_SPOTS.push({ name: 'ПОНТОНЫ КАРЬЕРА', x: px, z: -116, y: topAt(-116) + 0.01, yaw: -Math.PI / 2 })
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

      // ---- 11. v53 «ПОДЪЁМ»: ПРЫЖКОВАЯ ВЫШКА «ЧАЙКА» на южном
      // берегу озера (серпантин — восток, мостки земснаряда —
      // север, юг свободен). Винт-лестница паттерном башни
      // «СТРЕЛА» (ради проверки физики v53 — ступени stair,
      // палуба-полукольцо с ОТКРЫТОЙ половиной к воде), палуба
      // +6.0 над берегом, консоль-трамплин 3.4 м на север —
      // прыжок с 9.4 м в воду котлована (глубина до 9 м;
      // приводнение гасит скорость — безопасно). Награда за
      // подъём — лут mid на палубе ----
      {
        // ствол на кромке воды: dq = 50.4 от центра котлована
        const tx = -455, tz = -25.4
        const gy = 3.4                 // берег уступа 2
        const DECK = 6.0
        const R = 1.25
        const N = 20, rise = 0.3
        const DA = Math.PI * 2 / N
        // приход винта (верх) — на СЕВЕР, к воде: открытая
        // половина палубы = прыжковый сектор
        const a0 = -Math.PI / 2 - (N - 1) * DA
        const woodMat2 = lam(0x8a6a42)   // ступени/перила (тёмное дерево)
        const woodMat3 = lam(0x7a5c38)   // палуба/настил/ствол (крепёжное дерево)
        const steel2Mat = lam(0x4a5054)
        const concMat = lam(0x8f8a80)
        // ствол-опора (толстый, ступени врезаются)
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, DECK + 1.2, 10), woodMat3)
        trunk.position.set(tx, gy + (DECK + 1.2) / 2, tz)
        trunk.castShadow = hi
        staticRoot.add(trunk)
        colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: gy, y1: gy + DECK + 1.2, r: 0.36 })
        const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.3, 10), concMat)
        boot.position.set(tx, gy + 0.15, tz)
        boot.receiveShadow = hi
        staticRoot.add(boot)
        // винт-лестница: консольные ступени, кронштейн каждые 3
        for (let i = 0; i < N; i++) {
          const a = a0 + i * DA
          const sx = tx + Math.cos(a) * R
          const sz = tz + Math.sin(a) * R
          const y1 = gy + rise * (i + 1)
          const step = new THREE.Mesh(boxGeo, woodMat2)
          step.scale.set(2.1, rise, 1.05)
          step.position.set(sx, y1 - rise / 2, sz)
          step.rotation.y = -a
          step.castShadow = hi; step.receiveShadow = hi
          staticRoot.add(step)
          const hx = Math.abs(Math.sin(a)) * 0.52 + Math.abs(Math.cos(a)) * 1.05
          const hz = Math.abs(Math.cos(a)) * 0.52 + Math.abs(Math.sin(a)) * 1.05
          colliders.push({ kind: 'box', cx: sx, cz: sz, y0: y1 - rise, y1, hx, hz, stair: true })
          if (i % 3 === 0) {
            const bx = tx + Math.cos(a) * 1.0
            const bz = tz + Math.sin(a) * 1.0
            const br = new THREE.Mesh(boxGeo, steel2Mat)
            br.scale.set(1.7, 0.5, 0.16)
            br.position.set(bx, y1 - rise - 0.25, bz)
            br.rotation.y = -a
            staticRoot.add(br)
          }
        }
        // палуба-полукольцо: открытая половина — К ВОДЕ (приход
        // винта = прыжковый сектор), закрытая — с перилами
        const arrival = (a0 + (N - 1) * DA) % (Math.PI * 2)
        const platY = gy + DECK
        const PR = 1.5
        const SEGN = 10
        for (let i = 0; i < SEGN; i++) {
          const a = (i + 0.5) / SEGN * Math.PI * 2
          let daA = Math.abs(a - arrival)
          if (daA > Math.PI) daA = Math.PI * 2 - daA
          const railHere = daA > 1.9
          const hatch = daA < 1.9
          if (hatch) continue
          const cxp = tx + Math.cos(a) * PR
          const czp = tz + Math.sin(a) * PR
          const segLen = 2 * Math.PI * PR / SEGN - 0.09
          const seg = new THREE.Mesh(boxGeo, woodMat3)
          seg.scale.set(2.3, 0.18, segLen)
          seg.position.set(cxp, platY - 0.09, czp)
          seg.rotation.y = -a
          seg.castShadow = hi; seg.receiveShadow = hi
          staticRoot.add(seg)
          const hx = Math.abs(Math.sin(a)) * (segLen / 2) + Math.abs(Math.cos(a)) * 1.15
          const hz = Math.abs(Math.cos(a)) * (segLen / 2) + Math.abs(Math.sin(a)) * 1.15
          colliders.push({ kind: 'box', cx: cxp, cz: czp, y0: platY - 0.18, y1: platY, hx, hz, stair: true })
          if (railHere) {
            const post = new THREE.Mesh(boxGeo, steel2Mat)
            post.scale.set(0.09, 0.95, 0.09)
            post.position.set(tx + Math.cos(a) * (PR + 1.0), platY + 0.48, tz + Math.sin(a) * (PR + 1.0))
            staticRoot.add(post)
            const rail = new THREE.Mesh(boxGeo, woodMat2)
            rail.scale.set(0.09, 0.09, segLen)
            rail.position.set(tx + Math.cos(a) * (PR + 1.0), platY + 0.95, tz + Math.sin(a) * (PR + 1.0))
            rail.rotation.y = -a
            staticRoot.add(rail)
            const rail2 = new THREE.Mesh(boxGeo, woodMat2)
            rail2.scale.set(0.07, 0.07, segLen)
            rail2.position.set(tx + Math.cos(a) * (PR + 1.0), platY + 0.55, tz + Math.sin(a) * (PR + 1.0))
            rail2.rotation.y = -a
            staticRoot.add(rail2)
          }
        }
        // раскосы: 4 тяги от ствола под палубу
        for (let i = 0; i < 4; i++) {
          const a = arrival + Math.PI * 0.5 + i * (Math.PI / 2)
          const topX = tx + Math.cos(a) * (PR + 0.4)
          const topZ = tz + Math.sin(a) * (PR + 0.4)
          const topY = platY - 0.14
          const botY = gy + 3.6
          const dx = topX - tx, dy = topY - botY, dz = topZ - tz
          const len = Math.hypot(dx, dy, dz)
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 5), steel2Mat)
          rod.position.set((tx + topX) / 2, (botY + topY) / 2, (tz + topZ) / 2)
          rod.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(dx / len, dy / len, dz / len),
          )
          staticRoot.add(rod)
        }
        // КОНСОЛЬ-ТРАМПЛИН на север (к воде): настил + 2 сваи
        {
          const jx = tx, jz = tz - PR - 1.7   // центр настила
          const deck = new THREE.Mesh(boxGeo, woodMat3)
          deck.scale.set(1.5, 0.14, 3.4)
          deck.position.set(jx, platY - 0.07, jz)
          deck.castShadow = hi; deck.receiveShadow = hi
          staticRoot.add(deck)
          colliders.push({ kind: 'box', cx: jx, cz: jz, y0: platY - 0.14, y1: platY, hx: 0.75, hz: 1.7, stair: true })
          // балка-консоль от ствола к настилу
          const beam = new THREE.Mesh(boxGeo, steel2Mat)
          beam.scale.set(0.16, 0.16, 3.6)
          beam.position.set(tx, platY - 0.25, (tz + jz) / 2)
          staticRoot.add(beam)
          // сваи в воду (до дна)
          for (const sz2 of [jz - 1.2, jz + 1.2]) {
            const bottom = terrainHeight(jx, sz2)
            const hPile = platY - 0.1 - bottom
            const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, hPile, 8), steel2Mat)
            pile.position.set(jx, bottom + hPile / 2, sz2)
            pile.castShadow = hi
            staticRoot.add(pile)
            colliders.push({ kind: 'cylinder', cx: jx, cz: sz2, y0: bottom, y1: platY - 0.1, r: 0.12 })
          }
        }
        // щит на палубе (у прихода): «ПРЫГАЙ!»
        {
          const sg = new THREE.Group()
          sg.position.set(tx + Math.cos(arrival + 2.2) * 1.3, platY, tz + Math.sin(arrival + 2.2) * 1.3)
          sg.rotation.y = Math.atan2(Math.cos(arrival + 2.2), Math.sin(arrival + 2.2))
          const sp = new THREE.Mesh(boxGeo, steel2Mat)
          sp.scale.set(0.07, 1.15, 0.07)
          sp.position.set(0, 0.6, 0)
          sg.add(sp)
          const panel = textPanel(1.4, 0.9, (gc, w, h) => {
            gc.fillStyle = '#1d5c8c'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#ffffff'
            gc.lineWidth = 5
            gc.strokeRect(6, 6, w - 12, h - 12)
            gc.fillStyle = '#ffffff'
            gc.font = 'bold 24px Arial'
            gc.textAlign = 'center'
            gc.fillText('ПРЫГАЙ!', w / 2, 34)
            gc.font = 'bold 16px Arial'
            gc.fillStyle = '#cfe8ff'
            gc.fillText('ГЛУБИНА 9 М', w / 2, 62)
            gc.font = '12px Arial'
            gc.fillText('ВОДА ГАСИТ ПАДЕНИЕ', w / 2, h - 16)
          })
          panel.position.set(0, 1.35, 0.02)
          sg.add(panel)
          staticRoot.add(sg)
          colliders.push({ kind: 'cylinder', cx: sg.position.x, cz: sg.position.z, y0: platY, y1: platY + 1.8, r: 0.09 })
        }
        // щит у подножия (на берегу, лицом к подходящему с юга)
        {
          const g2 = new THREE.Group()
          g2.position.set(tx + 1.9, gy, tz + 3.1)
          g2.rotation.y = Math.PI
          const pole2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), steel2Mat)
          pole2.position.set(0, 1.2, 0)
          g2.add(pole2)
          const p2 = textPanel(1.7, 1.0, (gc, w, h) => {
            gc.fillStyle = '#b8862a'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#2a2118'
            gc.lineWidth = 5
            gc.strokeRect(6, 6, w - 12, h - 12)
            gc.fillStyle = '#ffffff'
            gc.font = 'bold 22px Arial'
            gc.textAlign = 'center'
            gc.fillText('ВЫШКА «ЧАЙКА»', w / 2, 34)
            gc.font = 'bold 15px Arial'
            gc.fillStyle = '#fff3d0'
            gc.fillText('ПРЫЖОК В ВОДУ · 9 М', w / 2, 60)
            gc.font = '12px Arial'
            gc.fillText('подъём — винтовая лестница', w / 2, h - 16)
          })
          p2.position.set(0, 1.75, 0.02)
          g2.add(p2)
          staticRoot.add(g2)
          colliders.push({ kind: 'cylinder', cx: g2.position.x, cz: g2.position.z, y0: gy, y1: gy + 2.6, r: 0.08 })
        }
        // лут: награда за подъём + у подножия
        lootSpots.push({ x: tx + Math.cos(arrival + 2.2) * 0.5, z: tz + Math.sin(arrival + 2.2) * 0.5, y: platY + 0.25, tier: 'mid', inside: false })
        lootSpots.push({ x: tx + 1.5, z: tz + 2.2, y: gy + 0.25, tier: 'common', inside: false })
      }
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
      const glassM = lam(0x8fa8b4, { transparent: true, opacity: 0.42 })  // v176: прозрачное стекло окон (было тёмное 0x2a3e46)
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
        // v46 «РЫБАЛКА»: Т-головка пирса — ужение в бухту (на восток)
        FISHING_SPOTS.push({ name: 'ПИРС САНАТОРИЯ', x: headX, z: S.pierZ, y: PY + 0.01, yaw: Math.PI / 2 })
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
  // v47 «СТАЯ»: ПЛЯЖНАЯ ЗОНА САНАТОРИЯ — зонты, шезлонги,
  // полотенца, надувной круг и мяч на песчаной полке под пирсом
  // (бенч 1.25 м: x 220..224, z 184..206). Пирс (z≈195) не задет;
  // коллайдеры — стойки зонтов и лежаки (низкие, 0.4 м)
  // ============================================================
  {
    const poleM = lam(0xd8d4c8)
    const umCols = [lam(0xd84848), lam(0x4878d8), lam(0xe8c848), lam(0x4aa860), lam(0xd878b8)]
    const woodB = lam(0xb08a5a)
    const woodBD = lam(0x8a6a42)
    const towelM = [lam(0xd84848), lam(0x4878d8), lam(0xe8d848)]
    // 5 зонтов: стойка 2.2 м + конус-тент r 1.25 (лёгкий наклон на юг);
    // координаты по зонду рельефа: сухой песок h≥0.4 — x≤221 при
    // z≤201, x≤220 при z≈203 (южнее 204 всё под водой)
    const umbrellas: [number, number][] = [
      [219.2, 188.2], [219.8, 190.8], [219.4, 199.4], [219.9, 201.6], [218.6, 203.2],
    ]
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.055, 2.2, 6)
    const canGeo = new THREE.ConeGeometry(1.25, 0.55, 10)
    for (const [ux, uz] of umbrellas) {
      const gy = meshHeight(ux, uz)
      const pole = new THREE.Mesh(poleGeo, poleM)
      pole.position.set(ux, gy + 1.1, uz)
      pole.castShadow = hi
      staticRoot.add(pole)
      const can = new THREE.Mesh(canGeo, umCols[(Math.abs(ux + uz) | 0) % umCols.length])
      can.position.set(ux, gy + 2.3, uz)
      can.rotation.z = 0.12
      can.castShadow = hi
      staticRoot.add(can)
      colliders.push({ kind: 'cylinder', cx: ux, cz: uz, y0: gy - 1, y1: gy + 2.0, r: 0.07 })
    }
    // 7 шезлонгов (лёжа головой к променаду, ногами к воде —
    // поворот π/2: длинная ось по X)
    const loungers: [number, number, number][] = [
      [217.6, 187.4, 0.12], [218.3, 189.6, -0.08], [220.3, 192.4, 0.2],
      [217.9, 198.2, -0.15], [218.6, 200.6, 0.1], [220.2, 201.8, -0.05], [218.0, 203.4, 0.16],
    ]
    for (const [lx, lz, rj] of loungers) {
      const gy = meshHeight(lx, lz)
      const g = new THREE.Group()
      g.position.set(lx, gy, lz)
      g.rotation.y = Math.PI / 2 + rj
      const seat = new THREE.Mesh(boxGeo, woodB)
      seat.scale.set(0.62, 0.09, 1.15)
      seat.position.set(0, 0.34, 0.25)
      g.add(seat)
      const back = new THREE.Mesh(boxGeo, woodB)
      back.scale.set(0.62, 0.09, 0.78)
      back.position.set(0, 0.56, -0.48)
      back.rotation.x = -0.62
      g.add(back)
      for (const sz of [-1, 1]) {
        const runner = new THREE.Mesh(boxGeo, woodBD)
        runner.scale.set(0.07, 0.3, 1.9)
        runner.position.set(sz * 0.26, 0.15, 0)
        g.add(runner)
      }
      g.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = hi })
      staticRoot.add(g)
      colliders.push({ kind: 'box', cx: lx, cz: lz, y0: gy, y1: gy + 0.4, hx: 0.95, hz: 0.4 })
    }
    // полотенца на песке
    const towels: [number, number, number][] = [[217.4, 188.6, 0], [220.6, 199.2, 1], [217.2, 202.6, 2]]
    for (const [tx, tz, i] of towels) {
      const gy = meshHeight(tx, tz)
      const tw = new THREE.Mesh(boxGeo, towelM[i])
      tw.scale.set(0.78, 0.03, 0.5)
      tw.position.set(tx, gy + 0.03, tz)
      tw.rotation.y = i * 0.7
      staticRoot.add(tw)
    }
    // пляжный мяч (полосатые «пояса») + надувной круг на песке
    {
      const bmx = 219.4, bmz = 191.6
      const gy = meshHeight(bmx, bmz)
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), lam(0xe8e4dc))
      ball.position.set(bmx, gy + 0.23, bmz)
      ball.castShadow = hi
      staticRoot.add(ball)
      for (const [ry, col] of [[0, 0xd84848], [Math.PI / 3, 0x4878d8], [-Math.PI / 3, 0xe8c848]] as [number, number][]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.231, 0.012, 6, 20), lam(col))
        band.position.copy(ball.position)
        band.rotation.y = ry
        staticRoot.add(band)
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.13, 10, 18), lam(0xe87ab0))
      const rg = meshHeight(218.2, 189.8)
      ring.position.set(218.2, rg + 0.15, 189.8)
      ring.rotation.x = Math.PI / 2 - 0.35
      ring.castShadow = hi
      staticRoot.add(ring)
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
  // v44 «ЛУЧ» БАГФИКС «жёлтое поверх асфальта»: поле у Лугового
  // лежало углом НА ПОЛОТНЕ Р-12 (плоскость +0.07 накрывала плиту
  // полотна +0.06 — сверху читалось как «жёлтый параллелограмм
  // перекрывает дорогу»; живой замер: угол (−196,−130) в 4.4 м от
  // оси). Теперь addField проверяет ВСЕ 4 угла против всех осей
  // дорог (запас 8.5 м = полотно+бленд) — поле с дороги убрано
  // (новое место в «клине» Р-12/Р-15, углы ≥22 м), а список FIELDS
  // экспортирован для юнит-тестов
  function addField(cx: number, cz: number, w: number, d: number) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
      const px = cx + sx * w / 2, pz = cz + sz * d / 2
      for (const ax of ROAD_AXES) {
        const abx = ax.bx - ax.ax, abz = ax.bz - ax.az
        const L2 = abx * abx + abz * abz || 1e-9
        const t = Math.max(0, Math.min(1, ((px - ax.ax) * abx + (pz - ax.az) * abz) / L2))
        if (Math.hypot(px - (ax.ax + abx * t), pz - (ax.az + abz * t)) < 8.5) {
          console.warn(`[world] поле (${cx},${cz}) на дороге — пропущено`)
          return
        }
      }
    }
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
    FIELDS.push({ cx, cz, w, d })
  }
  // поле у Лугового — в клине между Р-12 и Р-15 (углы ≥22 м от осей)
  addField(-259, -117, 28, 20)

  // ============================================================
  // v47 «СТАЯ»: СТОГА СЕНА — на пшеничном поле в клину Р-12/Р-15
  // (сено с луга) + кормовой ряд у Фермы «Заречье». Ставятся
  // только вне полотна/строений/хуторов — предохранитель как у
  // бочек v42 (спиральные ретраи ±12 м)
  // ============================================================
  {
    const hayOk = (x: number, z: number): boolean => {
      if (onAnyRoad(x, z, 5)) return false
      if (terrainHeight(x, z) < 2) return false
      for (const t of towns) {
        for (const b of t.buildings) {
          if (Math.abs(x - b.cx) < b.w / 2 + 3.2 && Math.abs(z - b.cz) < b.d / 2 + 3.2) return false
        }
      }
      for (const p of HAMLET_PADS) {
        if (Math.abs(x - p.x) < p.hw + 3.2 && Math.abs(z - p.z) < p.hd + 3.2) return false
      }
      return true
    }
    // 3 стога на пшеничном поле (внутри плоскости) + 3 у Фермы;
    // каждая точка проходит предохранитель (спиральные ретраи ±12 м)
    const haySpots: { x: number; z: number }[] = [
      { x: -270, z: -111 }, { x: -248, z: -114 }, { x: -266, z: -124 },
      { x: 8, z: 236 }, { x: 24, z: 246 }, { x: 10, z: 260 },
    ]
    const hayM = lam(0xd8b25a)
    const hayD = lam(0xba9342)
    const hayGeoC = new THREE.CylinderGeometry(1.05, 1.15, 1.5, 12)
    const hayGeoK = new THREE.ConeGeometry(1.2, 1.0, 12)
    for (const sp of haySpots) {
      let x = sp.x, z = sp.z
      {
        let ok = hayOk(x, z)
        for (let r = 4; !ok && r <= 12; r += 4) {
          for (let a = 0; a < 8 && !ok; a++) {
            const cx2 = sp.x + Math.cos(a * Math.PI / 4) * r
            const cz2 = sp.z + Math.sin(a * Math.PI / 4) * r
            if (hayOk(cx2, cz2)) { x = cx2; z = cz2; ok = true }
          }
        }
        if (!ok) { console.warn(`[world] стог (${sp.x},${sp.z}) не нашёл места — пропущен`); continue }
      }
      const gy = meshHeight(x, z)
      const s = 0.92 + (Math.abs(x * 7 + z * 3) % 10) * 0.02
      const g = new THREE.Group()
      g.position.set(x, gy, z)
      g.rotation.y = (Math.abs(x + z) % 4) * 0.4
      g.scale.setScalar(s)
      const cyl = new THREE.Mesh(hayGeoC, hayM)
      cyl.position.y = 0.75
      cyl.castShadow = hi; cyl.receiveShadow = hi
      g.add(cyl)
      const cap = new THREE.Mesh(hayGeoK, hayD)
      cap.position.y = 2.0
      cap.castShadow = hi
      g.add(cap)
      staticRoot.add(g)
      colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: gy, y1: gy + 2.4 * s, r: 1.12 * s })
      HAYSTACKS.push({ x, z })
    }
  }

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
    for (let iter = 0; iter < 8; iter++) {   // v44: 8 — коррекция ползёт по линии со скоростью 1 пролёт/итерацию
      for (let i = 0; i < poles.length - 1; i++) {
        const A = poles[i], B = poles[i + 1]
        const sag = wireSag(Math.hypot(B.x - A.x, B.z - A.z))
        let need = 0
        for (let s = 1; s < 32; s++) {
          const t = s / 32
          const wx = A.x + (B.x - A.x) * t, wz = A.z + (B.z - A.z) * t
          const wy = A.top + (B.top - A.top) * t - sag * 4 * t * (1 - t)
          // v44 «ЛУЧ» БАГФИКС «провод лежит на асфальте»: клиренс
          // 1.3 м выглядел опасно низко — живой замер: 1.79 м над
          // спуском Р-4 у (124,121), VLM дважды «провод почти на
          // дороге / втыкается в склон». Теперь ≥4.5 м над рельефом
          // и ≥6.0 м над дорожным коридором (полотно+3) — как
          // настоящая ЛЭП; верхушки опор вытягивает клиренс-цикл
          // (итераций 3→4: большой подъём за один проход)
          const minClear = onAnyRoad(wx, wz, 6.5) ? 6.0 : 4.5
          need = Math.max(need, terrainHeight(wx, wz) + minClear - wy)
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
      // v44: сэмплы провода — для юнит-теста клиренса (грунт-правда)
      for (let i = 0; i < wirePts.length; i += 3) {
        POWER_WIRE_PTS.push(wirePts[i], wirePts[i + 1], wirePts[i + 2])
      }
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
  // v221: процедурные турбины целиком (для удаления при успехе HQ)
  const windProc: THREE.Group[] = []
  // v221: роторы отдельно (они в scene, не в staticRoot)
  const turbineProcHide: THREE.Group[] = []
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

      // ---- v197 «HD-ВЕТРОГЕНЕРАТОРЫ»: геометрия лопасти — настоящее
      // аэродинамическое сечение NACA (капля: скруглённая входящая
      // кромка + острая выходящая), скрутка вдоль длины (профиль
      // поворачивается от 24° у комля к 4° на кончике — как у
      // реальных ВЭУ), сужение хорды wRoot→wTip. Сечение строим
      // полигоном 16 точек, лофт по 12 сегментам длины, кончик —
      // заострение в 3%. Было: BoxGeometry со сужением (v30) —
      // «пиццерия», теперь профиль как у скан-моделей.
      function taperedBladeGeo(len: number, wRoot: number, wTip: number, thick: number): THREE.BufferGeometry {
        const SEGS = 12, RING = 16
        const posArr: number[] = [], idx: number[] = []
        // профиль NACA-подобный (X — вдоль хорды, Y — толщина):
        // половинки верх/низ, входящая кромка круглая, выходящая острая
        const profile: [number, number][] = []
        for (let k = 0; k <= 8; k++) {
          const t = k / 8
          profile.push([t, 0.30 * Math.sin(Math.PI * Math.pow(t, 0.62))])        // верх
        }
        for (let k = 7; k >= 0; k--) {
          const t = k / 8
          profile.push([t, -0.22 * Math.sin(Math.PI * Math.pow(t, 0.72))])       // низ
        }
        const RINGS = profile.length // 17
        for (let s = 0; s <= SEGS; s++) {
          const t = s / SEGS
          const yy = t * len
          const chord = wRoot + (wTip - wRoot) * t
          const twist = (0.42 - 0.28 * t) // рад: 24°→8°
          const cx = Math.cos(twist), sx = Math.sin(twist)
          for (let r = 0; r < RINGS; r++) {
            const [px, py] = profile[r]
            const x = px * chord, y = py * thick
            // скрутка вокруг оси лопасти (Y)
            posArr.push(x * cx - y * sx, yy, x * sx + y * cx)
          }
        }
        for (let s = 0; s < SEGS; s++) {
          for (let r = 0; r < RINGS - 1; r++) {
            const a = s * RINGS + r, b = a + 1, c = a + RINGS, d = c + 1
            idx.push(a, c, b, b, c, d)
          }
        }
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3))
        // v198 БАГФИКС: у CylinderGeometry (ступица) есть uv — merge
        // требует одинаковый набор атрибутов; лофт-лопасть без uv
        // роняла merge → new Mesh(null) → КРАХ ДВИЖКА при создании
        // мира. Добавляем uv (хорда×длина — для будущих текстур).
        const uvArr: number[] = []
        for (let s = 0; s <= SEGS; s++) {
          for (let r = 0; r < RINGS; r++) {
            uvArr.push(r / (RINGS - 1), s / SEGS)
          }
        }
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2))
        geo.setIndex(idx)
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
        // носовой обтекатель ступицы (спиннер — вращается с ротором)
        const spinner = new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)
        spinner.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI))
        spinner.translate(0, 0, -1.05)
        rotorGeoParts.push(spinner)
        for (let b = 0; b < 3; b++) {
          const bg = taperedBladeGeo(WINDFARM.bladeLen, 0.72, 0.16, 0.22)
          bg.translate(0, 1.15 + WINDFARM.bladeLen / 2, 0)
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
        // v221: ВСЕ визуальные части турбины (башня/фланцы/гондола/
        // вал/хвост/огонь/ротор) собираются в группу turbineProc и
        // кладутся в staticRoot; при успехе HQ-модели (windfarmhq)
        // группа УДАЛЯЕТСЯ целиком — «старых ветрогенераторов» под
        // новой моделью больше нет. Фундамент-диск и дверца остаются
        // (они у HQ-модели свои, но наши не мешают: бетонное основание
        // — честная часть площадки). Лестница Т3 — отдельный код ниже.
        // v222 ФИКС «СТАРЫЕ НЕ УДАЛИЛИСЬ»: turbineProc кладём в scene
        // ПРЯМО, не в staticRoot — иначе bakeStaticRoot в конце
        // buildWorld СКЛЕИВАЕТ группу в статические меши и ссылки
        // в windProc становятся мёртвыми (parent.remove() удалял
        // уже отвалившиеся объекты — старые башни оставались под
        // HQ-моделью). Живые группы в scene удаляются честно.
        const turbineProc = new THREE.Group()
        turbineProc.position.set(0, 0, 0)
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(WINDFARM.towerR1, WINDFARM.towerR0, WINDFARM.towerH, 20), whiteMat)
        tower.position.set(tx, gy + WINDFARM.towerH / 2, tz)
        tower.castShadow = hi; tower.receiveShadow = hi
        turbineProc.add(tower)
        colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: gy, y1: gy + WINDFARM.towerH + 2.2, r: 1.5 })
        for (const fy of [10, 20]) {
          const flange = new THREE.Mesh(new THREE.CylinderGeometry(1.08 - fy * 0.012, 1.08 - fy * 0.012, 0.28, 16), whiteMat2)
          flange.position.set(tx, gy + fy, tz)
          turbineProc.add(flange)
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
        // v197 «HD»: обтекаемая гондола-капля (лофт по 10 сечениям:
        // круглое с носа → максимум в 1/3 → сужение к хвосту),
        // а не коробка; высота та же — коллизия не меняется.
        const nacY = gy + WINDFARM.towerH + 0.95
        {
          const SEGN = 14, LEN = 5.6, MAXW = 1.05, MAXH = 1.1
          const npos: number[] = [], nidx: number[] = []
          for (let s = 0; s <= SEGN; s++) {
            const t = s / SEGN
            // профиль капли: нос круглый, хвост заострён
            const w = MAXW * Math.sin(Math.PI * (0.12 + 0.88 * t)) * (1 - 0.25 * t * t)
            const h = MAXH * Math.sin(Math.PI * (0.12 + 0.88 * t)) * (1 - 0.20 * t * t)
            const zloc = (t - 0.5) * LEN
            for (let r = 0; r < 12; r++) {
              const a = (r / 12) * Math.PI * 2
              npos.push(Math.cos(a) * w, Math.sin(a) * h, zloc)
            }
          }
          for (let s = 0; s < SEGN; s++) {
            for (let r = 0; r < 12; r++) {
              const a = s * 12 + r, b = s * 12 + (r + 1) % 12
              const c = a + 12, d = s * 12 + (r + 1) % 12 + 12
              nidx.push(a, c, b, b, c, d)
            }
          }
          const nacGeo = new THREE.BufferGeometry()
          nacGeo.setAttribute('position', new THREE.Float32BufferAttribute(npos, 3))
          const nuv: number[] = []
          for (let s = 0; s <= SEGN; s++) for (let r = 0; r < 12; r++) nuv.push(r / 12, s / SEGN)
          nacGeo.setAttribute('uv', new THREE.Float32BufferAttribute(nuv, 2))
          nacGeo.setIndex(nidx)
          nacGeo.computeVertexNormals()
          const nac = new THREE.Mesh(nacGeo, whiteMat2)
          nac.position.set(tx, nacY, tz - 0.9)
          nac.castShadow = hi
          turbineProc.add(nac)
        }
        // вал-удлинитель к ротору (от носа гондолы до ступицы)
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 2.0, 10), whiteMat2)
        shaft.rotation.x = Math.PI / 2
        shaft.position.set(tx, nacY, tz - 3.95)
        turbineProc.add(shaft)
        // хвост-холодильник + вентиляция сверху
        const tail = new THREE.Mesh(boxGeo, steelGreen)
        tail.scale.set(1.6, 1.4, 0.5)
        tail.position.set(tx, nacY, tz + 1.35)
        turbineProc.add(tail)
        // авиационный огонь (красный, светится всегда — заметен
        // на закате v29)
        const avi = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a1a }))
        avi.position.set(tx, nacY + 1.05, tz - 0.9)
        turbineProc.add(avi)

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
        // v221: ротор прячем вместе с остальным (HQ крутит лопасти
        // микшером); фолбэк-спин в game.ts остаётся на случай отказа
        turbineProcHide.push(rotor)
        // v222: в scene, НЕ в staticRoot (bake склеивал группу —
        // старые турбины становились неудаляемыми)
        scene.add(turbineProc)
        windProc.push(turbineProc)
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
          // v53 «ПОДЪЁМ»: stair — винт флагмана проходим (порог 1.25)
          colliders.push({ kind: 'box', cx: sx, cz: sz, y0: y1 - rise, y1, hx, hz, stair: true })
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
          // v53 «ПОДЪЁМ»: ОТКРЫТАЯ ПОЛОВИНА палубы в секторе винта
          // (как пожарные лестницы водокачек): винт Т3 целиком идёт
          // ПОД кольцом — узкого люка мало, спуск запирался (floor
          // держала палуба над всеми ступенями). Полукруг открыт —
          // подъём и спуск свободны, остальное — рабочая площадка
          const hatch = da < 1.6
          if (hatch) continue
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
          // v53: stair — выход с винта на палубу (голова проходит
          // сквозь кольцо над верхними ступенями без WALL-пуша)
          colliders.push({ kind: 'box', cx: cxp, cz: czp, y0: platY - 0.2, y1: platY, hx, hz, stair: true })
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

        // ---- v67 «СЕТЬ»: АНКЕР троса «СЕВЕР» — консоль от ствола Т3
        // ЗА западным краем сервисного кольца (36.7×-548, ay 41.2):
        // балка на высоте 41.05 проходит НАД перилами кольца (40.45),
        // муфта за внешним краем палубы (r 4.0) — седок висит в
        // воздухе западнее площадки, ноги НЕ задевают настил.
        // Диагональная тяга от топа ствола (43 м); ротор в 4.5 м
        // СЕВЕРНЕЕ плоскости троса — не задет. 222 м вдоль северного
        // берега к РУИНАМ
        {
          const z5 = ZIPLINES[4]
          const rdx = z5.ax - cx, rdz = z5.az - cz
          const rr = Math.hypot(rdx, rdz)
          const armY5 = z5.ay - 0.15
          // балка ствол→анкер над перилами (от r=1.0 у ствола до r=rr)
          const arm5 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, rr - 1.0, 6), darkMat)
          arm5.position.set(cx + (rr + 1) / 2 * (rdx / rr), armY5, cz + (rr + 1) / 2 * (rdz / rr))
          arm5.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(rdx / rr, 0, rdz / rr),
          )
          arm5.castShadow = hi
          staticRoot.add(arm5)
          // тяга от топа ствола (43 м) к анкеру
          const topY = gy + WINDFARM.towerH + 2.2
          const dxT = z5.ax - cx, dyT = z5.ay - topY, dzT = z5.az - cz
          const lenT = Math.hypot(dxT, dyT, dzT)
          const tie5 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, lenT, 5), darkMat)
          tie5.position.set((cx + z5.ax) / 2, (topY + z5.ay) / 2, (cz + z5.az) / 2)
          tie5.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(dxT / lenT, dyT / lenT, dzT / lenT),
          )
          staticRoot.add(tie5)
          // муфта-анкер
          const aM5 = new THREE.Mesh(boxGeo, darkMat)
          aM5.scale.set(0.26, 0.26, 0.26)
          aM5.position.set(z5.ax, z5.ay, z5.az)
          aM5.castShadow = hi
          staticRoot.add(aM5)
          // щиток на периле западного сектора: «СЕВЕР → РУИНЫ»
          const tag5 = textPanel(1.3, 0.55, (gc, w, h) => {
            gc.fillStyle = '#3c4046'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#ffe066'
            gc.lineWidth = 4
            gc.strokeRect(4, 4, w - 8, h - 8)
            gc.fillStyle = '#ffffff'
            gc.font = 'bold 16px Arial'
            gc.textAlign = 'center'
            gc.textBaseline = 'middle'
            gc.fillText('ТРОС «СЕВЕР»', w / 2, 18)
            gc.font = '11px Arial'
            gc.fillStyle = '#ffe066'
            gc.fillText('→ РУИНЫ · 223 М · [F]', w / 2, 37)
          })
          tag5.position.set(cx + rdx / rr * 3.6, platY + 1.25, cz + rdz / rr * 3.6)
          // v67-доводка: щиток ЛИЦОМ К ПЛОЩАДКЕ (на восток, к читателю;
          // textPanel односторонний — нормаль (sin rotY, 0, cos rotY))
          tag5.rotation.y = Math.atan2(-rdx / rr, -rdz / rr)
          staticRoot.add(tag5)
        }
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
  // v44 «ЛУЧ»: ПАРК КУЛЬТУРЫ И ОТДЫХА «ЛУЧ» — колесо обозрения
  // (вращается, 8 кабинок висят вертикально + покачиваются),
  // карусель с лошадками (платформа крутится, лошадки
  // подпрыгивают), качели, билетная будка, ларьки, топиарии,
  // плаза-аллея, живая изгородь с проёмом под Р-21, парадный
  // портал «ПАРК «ЛУЧ» · 1961». Анимация — game.ts по parkAnim.
  // ============================================================
  const parkAnim: {
    wheel: THREE.Group; gondolas: THREE.Group[]
    carousel: THREE.Group; horses: THREE.Group[]; horseBaseY: number[]
    wheelSpin: number; carouselSpin: number
    jet: THREE.Mesh | null; balloons: THREE.Group | null
    towerSock: THREE.Group | null; towerSockCone: THREE.Object3D | null
  } = {
    wheel: new THREE.Group(), gondolas: [],
    carousel: new THREE.Group(), horses: [], horseBaseY: [],
    wheelSpin: PARK.wheelSpin, carouselSpin: PARK.carouselSpin,
    jet: null, balloons: null,
    towerSock: null, towerSockCone: null,
  }
  // (meteoAnim объявлен выше — у блока аэродрома «БЕРЁЗА», см. v51:
  //  ветровой конус ВПП заполняет его раньше метеостанции)
  {
    const pk = towns.find(t => t.kind === 'park')
    if (pk) {
      const gy = PARK.baseH
      const steelMat = lam(0x8a8f96)
      const steel2Mat = lam(0x61666e)
      const redMat = lam(0xb03028)
      const whiteMat = lam(0xe8e4da)
      const woodMat = lam(0x7d5838)
      const darkMat = lam(0x2e3134)
      const gravelMat = lam(0x9a9186)

      // ---- ПЛАЗА + АЛЛЕИ (декали по рельефу, +0.04 — под плитами) ----
      {
        const mkDisc = (cx: number, cz: number, r: number) => {
          const geo = new THREE.CircleGeometry(r, 24)
          geo.rotateX(-Math.PI / 2)
          const p = geo.attributes.position as THREE.BufferAttribute
          for (let i = 0; i < p.count; i++) p.setY(i, terrainHeight(p.getX(i) + cx, p.getZ(i) + cz) - gy + 0.04)
          geo.computeVertexNormals()
          const m = new THREE.Mesh(geo, gravelMat)
          m.position.set(cx, gy, cz)
          m.receiveShadow = hi
          staticRoot.add(m)
        }
        const mkStrip = (ax: number, az: number, bx: number, bz: number, w: number) => {
          const dx = bx - ax, dz = bz - az
          const len = Math.hypot(dx, dz)
          const geo = new THREE.PlaneGeometry(w, len, 2, 8)
          geo.rotateX(-Math.PI / 2)
          const p = geo.attributes.position as THREE.BufferAttribute
          for (let i = 0; i < p.count; i++) {
            const lx = p.getX(i), lz = p.getZ(i)
            p.setY(i, terrainHeight(ax + lx, az + lz) - gy + 0.04)
          }
          geo.computeVertexNormals()
          const m = new THREE.Mesh(geo, gravelMat)
          m.position.set((ax + bx) / 2, gy, (az + bz) / 2)
          // длинная ось стрипа после rotateX лежит вдоль ЛОКАЛЬНОГО Z:
          // поворот Y поджимает её на (dx,dz) — θ = atan2(dx,dz)
          m.rotation.y = Math.atan2(dx, dz)
          m.receiveShadow = hi
          staticRoot.add(m)
        }
        mkDisc(PARK.x, PARK.plazaZ, PARK.plazaR)                    // плаза у конца Р-21
        mkStrip(PARK.x, 506, PARK.wheelX, PARK.wheelZ - 5.5, 3.4)   // к колесу
        mkStrip(112, PARK.plazaZ - 4, PARK.carouselX + 6.5, PARK.carouselZ, 3.0) // к карусели
        mkStrip(128, PARK.plazaZ + 2, PARK.swingX - 5, PARK.swingZ - 3, 2.6)     // к качелям
      }

      // ---- КОЛЕСО ОБОЗРЕНИЯ «ЛУЧ-22» ----
      const wheel = parkAnim.wheel
      wheel.position.set(PARK.wheelX, gy + PARK.hubH, PARK.wheelZ)
      const gondolas = parkAnim.gondolas
      {
        const R = PARK.wheelR
        // обод: внешний + внутренний тор + спицы + раскосы — ОДИН меш
        const parts: THREE.BufferGeometry[] = []
        const rim = new THREE.TorusGeometry(R, 0.15, 6, 28)
        parts.push(rim)
        const rimIn = new THREE.TorusGeometry(R * 0.58, 0.09, 6, 20)
        parts.push(rimIn)
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4
          const spoke = new THREE.BoxGeometry(0.14, R, 0.12)
          spoke.translate(0, R / 2, 0)
          spoke.rotateZ(a)
          parts.push(spoke)
          // раскос внутренний→внешний (ферма)
          const brace = new THREE.BoxGeometry(0.09, R * 0.42, 0.09)
          brace.translate(Math.cos(a + Math.PI / 8) * R * 0.79, Math.sin(a + Math.PI / 8) * R * 0.79, 0)
          brace.rotateZ(a + Math.PI / 8 + Math.PI / 2)
          parts.push(brace)
        }
        const wheelMesh = new THREE.Mesh(mergeGeometries(parts, false)!, steelMat)
        wheelMesh.castShadow = hi
        wheel.add(wheelMesh)
        // ступица (вращается вместе с колесом)
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.8, 12), steel2Mat)
        hub.rotation.x = Math.PI / 2
        wheel.add(hub)
        // кабинки: группа на ободе — в game.ts контр-вращение
        for (let k = 0; k < PARK.gondolas; k++) {
          const a = k * Math.PI * 2 / PARK.gondolas
          const g = new THREE.Group()
          g.position.set(Math.cos(a) * R, Math.sin(a) * R, 0)
          const col = lam(PARK.gondolaColors[k % PARK.gondolaColors.length])
          // подвес: две тяги к кабинке
          for (const sgn of [-1, 1]) {
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.06), steel2Mat)
            arm.position.set(0, -0.72, sgn * 0.5)
            g.add(arm)
          }
          // кабинка: корпус + крыша-дуга + скамья
          const cab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 0.95), col)
          cab.position.y = -1.85
          cab.castShadow = hi
          g.add(cab)
          const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.18, 10), whiteMat)
          roof.position.y = -1.28
          g.add(roof)
          const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.7), woodMat)
          seat.position.y = -2.1
          g.add(seat)
          // проёмы-окна: СТЕКЛО (как кабина канатки v28 — тонированное
          // снаружи, прозрачное изнутри). v45 «ПРОКАТ»: раньше были
          // тёмными НЕПРОЗРАЧНЫМИ панелями — с глазом райдера ВНУТРИ
          // кабинки (стены бокса невидимы изнутри, backface culling)
          // они перекрывали треть кадра «чёрным мешом» (поймал
          // VLM-облёт колеса); теперь из кабинки видно мир
          const winMat = new THREE.MeshLambertMaterial({
            color: 0x9fc3d0, transparent: true, opacity: 0.42,
          })
          for (const sgn of [-1, 1]) {
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.55, 0.75), winMat)
            win.position.set(sgn * 0.585, -1.8, 0)
            g.add(win)
          }
          wheel.add(g)
          gondolas.push(g)
        }
        // опоры: ДВЕ А-рамы по бокам плоскости колеса (z ±2.2)
        for (const sz of [PARK.wheelZ - 2.2, PARK.wheelZ + 2.2]) {
          for (const sx of [-1, 1]) {
            const legLen = Math.hypot(4.2, PARK.hubH) * 1.03
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, legLen, 8), steel2Mat)
            leg.position.set(PARK.wheelX + sx * 2.1, gy + PARK.hubH / 2, sz)
            leg.rotation.z = sx * Math.atan2(4.2, PARK.hubH)
            leg.castShadow = hi
            staticRoot.add(leg)
            // коллайдер у основания (низ ноги — где игрок)
            colliders.push({ kind: 'cylinder', cx: PARK.wheelX + sx * 4.0, cz: sz, y0: gy, y1: gy + 3.2, r: 0.55 })
          }
          // затяжка между ногами (на земле)
          const tie = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.16, 0.16), steel2Mat)
          tie.position.set(PARK.wheelX, gy + 0.9, sz)
          staticRoot.add(tie)
        }
        // ось (статичная — сквозь ступицу) + мотор-короб на юге
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.4, 10), steelMat)
        axle.rotation.x = Math.PI / 2
        axle.position.set(PARK.wheelX, gy + PARK.hubH, PARK.wheelZ)
        staticRoot.add(axle)
        const motor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 1.2), darkMat)
        motor.position.set(PARK.wheelX, gy + PARK.hubH - 0.5, PARK.wheelZ + 3.1)
        motor.castShadow = hi
        staticRoot.add(motor)
        colliders.push({ kind: 'box', cx: PARK.wheelX, cz: PARK.wheelZ + 3.1, y0: gy + PARK.hubH - 1.05, y1: gy + PARK.hubH + 0.55, hx: 0.75, hz: 0.6 })
        scene.add(wheel)
      }

      // ---- СЛУЖЕБНЫЙ БАЛКОН южной опоры (лестница + лут) ----
      {
        const by = gy + PARK.balconyY
        const plat = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.16, 1.9), steel2Mat)
        plat.position.set(PARK.wheelX + 4.6, by, PARK.wheelZ + 2.2)
        plat.castShadow = hi; plat.receiveShadow = hi
        staticRoot.add(plat)
        colliders.push({ kind: 'box', cx: PARK.wheelX + 4.6, cz: PARK.wheelZ + 2.2, y0: by - 0.08, y1: by + 0.08, hx: 1.5, hz: 0.95 })
        // перила (запад и юг — восток примыкает к ногам)
        {
          const railW = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 1.9), steel2Mat)
          railW.position.set(PARK.wheelX + 4.6 - 1.45, by + 0.58, PARK.wheelZ + 2.2)
          staticRoot.add(railW)
          const railS = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.0, 0.12), steel2Mat)
          railS.position.set(PARK.wheelX + 4.6, by + 0.58, PARK.wheelZ + 2.2 + 1.0)
          staticRoot.add(railS)
        }
        // стойки балкона к земле (2 подкоса)
        for (const sgn of [-0.7, 0.7]) {
          const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, PARK.balconyY, 0.14), steel2Mat)
          strut.position.set(PARK.wheelX + 4.6 + sgn, gy + PARK.balconyY / 2, PARK.wheelZ + 2.2 + 0.8)
          staticRoot.add(strut)
        }
        // лестница к балкону: старт 9 м к ЮГУ от платформы, подъём
        // на север — верхняя ступень приходит РОВНО на южную кромку
        // (v44-дефектовка: первая версия шла на юг ОТ балкона — верх
        // висел в воздухе; VLM: «верхний конец ни к чему не ведёт»)
        addStairs(PARK.wheelX + 4.6, PARK.wheelZ + 11.9, gy, 18, 'n')
        lootSpots.push({ x: PARK.wheelX + 4.6, z: PARK.wheelZ + 2.2, y: by + 0.6, tier: 'mid', inside: false })
      }

      // ---- КАРУСЕЛЬ ----
      const carousel = parkAnim.carousel
      carousel.position.set(PARK.carouselX, gy, PARK.carouselZ)
      const horses = parkAnim.horses
      {
        const CR = PARK.carouselR
        // статично: центральная колонна + крыша-конус + 6 столбов + флагшток
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 4.7, 10), steel2Mat)
        pole.position.set(PARK.carouselX, gy + 2.35, PARK.carouselZ)
        pole.castShadow = hi
        staticRoot.add(pole)
        colliders.push({ kind: 'cylinder', cx: PARK.carouselX, cz: PARK.carouselZ, y0: gy, y1: gy + 4.7, r: 0.4 })
        const roof = new THREE.Mesh(new THREE.ConeGeometry(CR + 1.2, 2.3, 16), redMat)
        roof.position.set(PARK.carouselX, gy + 5.6, PARK.carouselZ)
        roof.castShadow = hi
        staticRoot.add(roof)
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), whiteMat)
        finial.position.set(PARK.carouselX, gy + 6.85, PARK.carouselZ)
        staticRoot.add(finial)
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 3 + 0.26
          const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.4, 8), steelMat)
          rp.position.set(PARK.carouselX + Math.cos(a) * (CR + 0.6), gy + 2.2, PARK.carouselZ + Math.sin(a) * (CR + 0.6))
          staticRoot.add(rp)
        }
        // вращается: платформа-диск (цилиндр) + бортовая юбка
        const platf = new THREE.Mesh(new THREE.CylinderGeometry(CR, CR, 0.3, 20), woodMat)
        platf.position.y = 0.32
        platf.receiveShadow = hi
        carousel.add(platf)
        const skirt = new THREE.Mesh(new THREE.CylinderGeometry(CR + 0.06, CR + 0.06, 0.5, 20), redMat)
        skirt.position.y = 0.14
        carousel.add(skirt)
        // лошадки: 6 групп на радиусе 3.9, носом по ходу
        for (let k = 0; k < PARK.horses; k++) {
          const a = k * Math.PI * 2 / PARK.horses
          const h = new THREE.Group()
          h.position.set(Math.cos(a) * 3.9, 1.05, Math.sin(a) * 3.9)
          h.rotation.y = -a + Math.PI / 2   // нос по касательной
          const horseCol = lam([0xd8d0c0, 0xb03028, 0xd8d0c0, 0x2a6a9a, 0xd8d0c0, 0x3f7a3a][k])
          const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.5, 0.34), horseCol)
          body.castShadow = hi
          h.add(body)
          const neck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 0.24), horseCol)
          neck.position.set(0.48, 0.32, 0)
          neck.rotation.z = -0.5
          h.add(neck)
          const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.22), horseCol)
          head.position.set(0.68, 0.52, 0)
          h.add(head)
          for (const [lx, lz] of [[-0.38, 0.13], [-0.38, -0.13], [0.38, 0.13], [0.38, -0.13]] as number[][]) {
            const legH = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.55, 0.09), horseCol)
            legH.position.set(lx, -0.5, lz)
            legH.rotation.z = lx > 0 ? -0.45 : 0.45
            h.add(legH)
          }
          const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.4), lam(0x6e4a32))
          saddle.position.y = 0.3
          h.add(saddle)
          // шест сквозь лошадь (от платформы к крыше — вращается вместе)
          const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.1, 8), steelMat)
          stick.position.y = 1.55
          h.add(stick)
          carousel.add(h)
          horses.push(h)
          parkAnim.horseBaseY.push(1.05)
        }
        // коллайдер платформы (диск — круглый, вращение не важно)
        colliders.push({ kind: 'cylinder', cx: PARK.carouselX, cz: PARK.carouselZ, y0: gy, y1: gy + 0.6, r: CR })
        scene.add(carousel)
        lootSpots.push({ x: PARK.carouselX, z: PARK.carouselZ, y: gy + 0.75, tier: 'common', inside: false })
      }

      // ---- КАЧЕЛИ (2 каркаса × 3 места) ----
      {
        const sx = PARK.swingX, sz = PARK.swingZ
        const yaw = -0.62
        const c = Math.cos(yaw), s = Math.sin(yaw)
        const L = (lx: number, lz: number): [number, number] => [sx + lx * c + lz * s, sz - lx * s + lz * c]
        for (const px of [-2.6, 2.6]) {
          for (const sgn of [-1, 1]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.1, 8), steelMat)
            const [wx, wz] = L(px, sgn * 1.7)
            leg.position.set(wx, gy + 1.55, wz)
            // А-рама: ноги разведены по локальному Z, сходятся вершиной
            leg.rotation.x = -sgn * 0.45 * (px < 0 ? 1 : 1)
            leg.rotation.y = -yaw
            leg.castShadow = hi
            staticRoot.add(leg)
          }
          const [cx2, cz2] = L(px, 0)
          colliders.push({ kind: 'cylinder', cx: cx2, cz: cz2, y0: gy, y1: gy + 2.6, r: 0.3 })
        }
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6.0, 8), steelMat)
        const [bxm, bzm] = L(0, 0)
        beam.position.set(bxm, gy + 2.95, bzm)
        // цилиндр вдоль Y → локальный X (rotation.z=π/2), затем yaw вокруг Y
        beam.rotation.set(0, -yaw, Math.PI / 2)
        beam.castShadow = hi
        staticRoot.add(beam)
        // 3 сиденья на цепях-стержнях
        for (const px of [-1.8, 0, 1.8]) {
          for (const sgn of [-1, 1]) {
            const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 6), darkMat)
            const [wx, wz] = L(px, sgn * 0.28)
            chain.position.set(wx, gy + 2.2, wz)
            staticRoot.add(chain)
          }
          const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.34), woodMat)
          const [wx, wz] = L(px, 0)
          seat.position.set(wx, gy + 1.48, wz)
          seat.rotation.y = -yaw
          seat.castShadow = hi
          staticRoot.add(seat)
        }
        lootSpots.push({ x: sx, z: sz, y: gy + 0.55, tier: 'common', inside: false })
      }

      // ---- v58 «ДЕСАНТ»: ВЫШКА ДЕСАНТА «ПРЫЖОК» ----
      // Парашютная вышка на юго-восточном газоне. Подъём паттерном
      // радиовышки v13: марш 1 СНАРУЖИ вдоль южной стороны (восток),
      // марш 2 СНАРУЖИ вдоль северной (запад) — лестница не проходит
      // под перекрытиями. Учебная площадка 12.2 м, боевая 24.3 м с
      // ПРЫЖКОВЫМ ПРОЁМОМ на юг (низкая перекладина, как у реальных
      // прыжковых вышек). Прыжок = свободное падение v58 → купол
      // (автораскрытие срабатывает сразу — 24 м < 110 м) → фларе.
      // На газоне к югу — песчаная мишень посадки и 2 мата
      {
        const TX = PARK.jumpTowerX, TZ = PARK.jumpTowerZ
        const gy2 = terrainHeight(TX, TZ)          // 9.2 — всё на плато
        const H1 = 12.16, H2 = 24.32               // 38×0.32 и 76×0.32
        const deckMat = lam(0x8a6a42)              // деревянный настил
        // v190 «ФОТО 2.0»: настил вышки — фото-доски planks_oak (CC0)
        applyWorldTexture(deckMat, loadPhotoTexture('planks_oak_diff.webp', makePlankTexture), 0.35, 0.5, 'xz')
        const steel2 = lam(0x4a5054)

        // площадки (учебная L1 — восточная, боевая P2 — западная)
        const mkPlat = (cx: number, cz: number, w: number, d: number, topY: number) => {
          const plat = new THREE.Mesh(boxGeo, deckMat)
          plat.scale.set(w, 0.22, d)
          plat.position.set(cx, topY - 0.11, cz)
          plat.castShadow = hi; plat.receiveShadow = hi
          staticRoot.add(plat)
          colliders.push({ kind: 'box', cx, cz, y0: topY - 0.22, y1: topY, hx: w / 2, hz: d / 2 })
        }
        mkPlat(TX + 7.5, TZ + 0.5, 6.4, 6.0, gy2 + H1)   // L1 «учебная» (155.5, 522.5)
        mkPlat(TX - 9.0, TZ, 6.2, 6.2, gy2 + H2)          // P2 «боевая» (139, 522)

        // перила: планка-поручень + коллайдер. ГЕОМЕТРИЯ ПРОЁМОВ
        // (живые пробы v58, 3 итерации): марш 1 идёт по z 526.3 —
        // СНАРУЖИ южной кромки L1 (525.5): подъём «изнутри» площадки
        // выталкивал игрока коллайдером плиты (голова ниже y0+1.25);
        // теперь марш приходит СНАРУЖИ и входит через проём в периле
        // (x 155.5..157.5). Север L1 прикрыт маршем 2 + угловым стабом,
        // у P2 север открыт — приход марша 2 (падение = прыжок, фича)
        const mkRail = (cx: number, cz: number, len: number, alongX: boolean, topY: number, hgt = 1.0) => {
          const r = new THREE.Mesh(boxGeo, steel2)
          r.scale.set(alongX ? len : 0.08, hgt, alongX ? 0.08 : len)
          r.position.set(cx, topY + hgt / 2, cz)
          r.castShadow = hi
          staticRoot.add(r)
          colliders.push({ kind: 'box', cx, cz, y0: topY, y1: topY + hgt, hx: alongX ? len / 2 : 0.04, hz: alongX ? 0.04 : len / 2 })
        }
        // L1 «учебная» (плато x 152.3..158.7, z 519.5..525.5):
        mkRail(151.45, TZ + 3.4, 8.1, true, gy2 + H1)   // юг — с проёмом прихода марша
        mkRail(158.1, TZ + 3.4, 1.2, true, gy2 + H1)
        mkRail(158.25, TZ - 2.4, 0.7, true, gy2 + H1)   // СВ-угол (север прикрыт маршем 2)
        mkRail(152.34, TZ + 0.5, 6.0, false, gy2 + H1)  // запад
        mkRail(158.66, TZ + 0.5, 6.0, false, gy2 + H1)  // восток
        // P2 «боевая» (плато x 135.9..142.1, z 518.9..525.1):
        // юг — ПРЫЖКОВЫЙ ПРОЁМ 2.6 м с низкой перекладиной (0.45,
        // перекатывается шаг-апом); север — открыт (приход марша 2)
        mkRail(136.6, TZ + 3.1, 1.4, true, gy2 + H2)
        mkRail(141.0, TZ + 3.1, 2.2, true, gy2 + H2)
        mkRail(138.6, TZ + 3.1, 2.6, true, gy2 + H2, 0.45)  // перекладина проёма
        mkRail(135.94, TZ, 6.2, false, gy2 + H2)          // запад P2
        mkRail(142.06, TZ, 6.2, false, gy2 + H2)          // восток P2

        // марши: марш 1 — СНАРУЖИ южной кромки L1 (z 526.3), вход на
        // площадку через проём перила; марш 2 — вдоль северной кромки
        // L1 (z 519.0), низ стыкуется с площадкой, верх — в P2
        addStairs(TX - 10.0, TZ + 4.3, gy2, 38, 'e')
        addStairs(TX + 9.5, TZ - 3.0, gy2 + H1, 38, 'w')

        // ноги: 4 под боевой (до 24.6) + 4 под учебной (до 12.4)
        for (const [lx, lz, lh] of [
          [TX - 11.5, TZ - 2.5, H2], [TX - 6.5, TZ - 2.5, H2],
          [TX - 11.5, TZ + 2.5, H2], [TX - 6.5, TZ + 2.5, H2],
          [TX + 5.0, TZ - 2.0, H1], [TX + 10.2, TZ - 2.0, H1],
          [TX + 5.0, TZ + 2.5, H1], [TX + 10.2, TZ + 2.5, H1],
        ] as [number, number, number][]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, lh + 0.3, 8), steel2)
          leg.position.set(lx, gy2 + (lh + 0.3) / 2, lz)
          leg.castShadow = hi
          staticRoot.add(leg)
          colliders.push({ kind: 'cylinder', cx: lx, cz: lz, y0: gy2, y1: gy2 + lh + 0.3, r: 0.19 })
        }
        // стойки под маршами (визуальные опоры, паттерн радиовышки)
        for (const fx of [143, 148, 153, 156.5]) {
          const i = Math.round((fx - TX + 10.0 - 0.25) / 0.5)
          const sh = Math.max(0.5, 0.32 * (i + 1))
          const sup = new THREE.Mesh(boxGeo, steel2)
          sup.scale.set(0.14, sh, 0.14)
          sup.position.set(fx, gy2 + sh / 2, TZ + 4.3)
          staticRoot.add(sup)
        }
        for (const fx of [152, 147, 142]) {
          const i = Math.round((TX + 9.5 - 0.25 - fx) / 0.5)
          const sh = H1 + Math.max(0.5, 0.32 * (i + 1))
          const sup = new THREE.Mesh(boxGeo, steel2)
          sup.scale.set(0.14, sh, 0.14)
          sup.position.set(fx, gy2 + sh / 2, TZ - 3.0)
          staticRoot.add(sup)
        }

        // ВЕТРОВОЙ КОНУС на боевой площадке — ЖИВОЙ (game.ts, общий
        // островной ветер с конусом ВПП и флюгером; урок v52: в scene,
        // НЕ в staticRoot — иначе «замороженная копия» после клея)
        {
          const wx = TX - 7.0, wz = TZ + 2.0
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.5, 8), whiteMat)
          pole.position.set(wx, gy2 + H2 + 0.75, wz)
          staticRoot.add(pole)
          const sock = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.1, 8, 1, true), lam(0xd8642a))
          sock.rotation.z = -Math.PI / 2
          sock.position.set(1.05, 0, 0)
          const hinge = new THREE.Group()
          hinge.position.set(0.25, 0, 0)
          hinge.add(sock)
          for (const off of [-0.7, 0.25]) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 10), lam(0xe8e4da))
            ring.rotation.y = Math.PI / 2
            ring.position.set(1.05 + off, 0, 0)
            hinge.add(ring)
          }
          const wsGroup = new THREE.Group()
          wsGroup.position.set(wx, gy2 + H2 + 1.45, wz)
          wsGroup.rotation.y = 0.9
          wsGroup.add(hinge)
          scene.add(wsGroup)
          parkAnim.towerSock = wsGroup
          parkAnim.towerSockCone = hinge
        }

        // песчаная мишень посадки на газоне + 2 мата
        {
          const sx = TX - 9.0, sz = TZ + 11.0
          const sand = new THREE.Mesh(new THREE.CircleGeometry(4.2, 22), lam(0xd8c8a0))
          sand.rotation.x = -Math.PI / 2
          sand.position.set(sx, gy2 + 0.05, sz)
          sand.receiveShadow = hi
          staticRoot.add(sand)
          const bull = new THREE.Mesh(new THREE.CircleGeometry(1.5, 18), lam(0xe8e4d4))
          bull.rotation.x = -Math.PI / 2
          bull.position.set(sx, gy2 + 0.07, sz)
          staticRoot.add(bull)
          for (const [mxp, mzp] of [[sx - 4.5, sz - 2], [sx + 4.5, sz - 2]] as [number, number][]) {
            const mat = new THREE.Mesh(boxGeo, lam(0xc8a86a))
            mat.scale.set(2.4, 0.55, 1.6)
            mat.position.set(mxp, gy2 + 0.275, mzp)
            mat.castShadow = hi; mat.receiveShadow = hi
            staticRoot.add(mat)
            colliders.push({ kind: 'box', cx: mxp, cz: mzp, y0: gy2, y1: gy2 + 0.55, hx: 1.2, hz: 0.8 })
          }
        }

        // щит «ВЫШКА ДЕСАНТА» у основания марша 1 (лицом на запад — к аллее)
        {
          const px = TX - 11.0, pz = TZ + 6.0
          const py = terrainHeight(px, pz)
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 8), steel2)
          pole.position.set(px, py + 1.3, pz)
          pole.castShadow = hi
          staticRoot.add(pole)
          const panel = textPanel(3.6, 1.15, (gc, w, h) => {
            gc.fillStyle = '#2e5a8a'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#ffe9a8'
            gc.lineWidth = 5
            gc.strokeRect(7, 7, w - 14, h - 14)
            gc.fillStyle = '#ffe9a8'
            gc.font = 'bold 30px Arial'
            gc.textAlign = 'center'
            gc.textBaseline = 'middle'
            gc.fillText('ВЫШКА ДЕСАНТА «ПРЫЖОК»', w / 2, h / 2 - 14)
            gc.font = 'bold 17px Arial'
            gc.fillStyle = '#ffffff'
            gc.fillText('ПРЫЖОК НА МИШЕНЬ · ПРОБЕЛ — ФЛАРЕ', w / 2, h / 2 + 18)
          })
          panel.position.set(px + 0.06, py + 2.25, pz)
          panel.rotation.y = -Math.PI / 2
          staticRoot.add(panel)
          colliders.push({ kind: 'box', cx: px, cz: pz, y0: py, y1: py + 2.6, hx: 0.15, hz: 0.15 })
        }

        // лут: коробка ДСЭ на боевой (mid + энергетик — « перед прыжком»),
        // на учебной — common
        lootSpots.push({ x: TX - 10.6, z: TZ - 1.6, y: gy2 + H2 + 0.3, tier: 'mid', inside: false })
        lootSpots.push({ x: TX - 7.4, z: TZ - 1.8, y: gy2 + H2 + 0.12, tier: 'mid', inside: false, guaranteed: true, forceId: 'energy' })
        lootSpots.push({ x: TX + 6.2, z: TZ - 1.4, y: gy2 + H1 + 0.3, tier: 'common', inside: false })
        // v61 «ЗАРНИЦА»: фирменный сигнальный пистолет РСП — на БОЕВОЙ
        // площадке вышки (с неё и прыгать, и снабжение звать: выстрел
        // в небо виден полкарты, транспортник приходит к звезде) +
        // гарантированная пачка сигнальных 26,5 мм рядом
        lootSpots.push({ x: TX - 9.2, z: TZ - 1.9, y: gy2 + H2 + 0.12, tier: 'mid', inside: false, guaranteed: true, forceId: 'flare' })
        lootSpots.push({ x: TX - 8.0, z: TZ + 0.9, y: gy2 + H2 + 0.12, tier: 'mid', inside: false, guaranteed: true, forceId: 'flare', forceKind: 'ammo' })
      }

      // ---- v62 «ПОЛИГОН»: СИГНАЛЬНЫЙ ПОЛИГОН «ЗАРНИЦА» на северо-
      // восточном газоне (урок вышки: РСП → выстрел → транспортник).
      // Огневой рубеж: 3 мешочные позиции (мешки в 2 ряда со сдвигом),
      // линия щитов-мишеней через газон (22 м, кольца на канвасе),
      // сигнальный флагшток, цинки у позиций. Раскладка проверена
      // от реквизита парка: ТИР (100,469.5) 28 м, велопрокат
      // (143,470.5) 7 м от флагштока, качели 43 м, аллея-3 z 500 —
      // 12 м к югу от щитов, клумба (146,486) 8 м от восточного щита
      {
        const PGX = 133, PGZ = 466          // центр огневого рубежа
        const gyP = terrainHeight(PGX, PGZ) // ~9.2 — плато парка
        const bagM = lam(0xa89a70)          // мешок песочный
        const bag2M = lam(0x8a815e)         // мешок оливковый
        const woodP = lam(0x7d5838)
        const steelP = lam(0x5a5f64)
        // 3 позиции: мешки 2×(1,1 и 2 ряда) + коллайдер-бруствер
        for (const off of [-5, 0, 5]) {
          const bx = PGX + off, bz = PGZ + 0.6
          for (let row = 0; row < 2; row++) {
            const bags = row === 0 ? 3 : 2
            for (let i = 0; i < bags; i++) {
              const bag = new THREE.Mesh(boxGeo, row === 0 ? bagM : bag2M)
              bag.scale.set(0.85, 0.28, 0.42)
              bag.position.set(bx + (i - (bags - 1) / 2) * 0.9 + (row === 1 ? 0.45 : 0), gyP + 0.14 + row * 0.28, bz + row * 0.46)
              bag.rotation.y = (i % 2 ? 0.03 : -0.02)
              bag.castShadow = hi; bag.receiveShadow = hi
              staticRoot.add(bag)
            }
          }
          colliders.push({ kind: 'box', cx: bx, cz: bz + 0.25, y0: gyP, y1: gyP + 0.58, hx: 1.45, hz: 0.55 })
        }
        // цинки-подставки позади позиций (лут)
        for (const [cx2, cz2] of [[PGX - 2.5, PGZ - 1.6], [PGX + 2.5, PGZ - 1.6]] as [number, number][]) {
          const crate = new THREE.Mesh(boxGeo, woodP)
          crate.scale.set(0.9, 0.5, 0.55)
          crate.position.set(cx2, gyP + 0.25, cz2)
          crate.castShadow = hi; crate.receiveShadow = hi
          staticRoot.add(crate)
          colliders.push({ kind: 'box', cx: cx2, cz: cz2, y0: gyP, y1: gyP + 0.5, hx: 0.45, hz: 0.28 })
        }
        // линия мишеней (22 м к югу): щиты с кольцами на канвасе
        for (const off of [-5, 0, 5]) {
          const tx = PGX + off, tz = PGZ + 22
          const ty = terrainHeight(tx, tz)
          for (const [px2, pz2] of [[-0.55, 0], [0.55, 0]] as [number, number][]) {
            const post = new THREE.Mesh(boxGeo, woodP)
            post.scale.set(0.1, 2.2, 0.1)
            post.position.set(tx + px2, ty + 1.1, tz + pz2)
            post.castShadow = hi
            staticRoot.add(post)
            colliders.push({ kind: 'box', cx: tx + px2, cz: tz, y0: ty, y1: ty + 2.2, hx: 0.06, hz: 0.06 })
          }
          const board = textPanel(1.35, 1.6, (gc, w, h) => {
            gc.fillStyle = '#d9cdb0'
            gc.fillRect(0, 0, w, h)
            const cxr = w / 2, cyr = h / 2
            for (const [r, col] of [[0.46, '#2a2a2a'], [0.32, '#c03028'], [0.19, '#2a2a2a'], [0.07, '#c03028']] as [number, string][]) {
              gc.fillStyle = col
              gc.beginPath()
              gc.arc(cxr, cyr, Math.min(w, h) * r, 0, Math.PI * 2)
              gc.fill()
            }
            gc.fillStyle = '#2a2a2a'
            gc.font = 'bold 13px Arial'
            gc.textAlign = 'center'
            gc.fillText('СИГНАЛЬНЫЕ УЧЕНИЯ', w / 2, h - 8)
          })
          board.position.set(tx, ty + 1.55, tz)
          board.rotation.y = Math.PI   // лицом на север — к рубежу
          staticRoot.add(board)
        }
        // сигнальный флагшток полигона (красный вымпел)
        {
          const mx = PGX + 12.5, mz = PGZ - 0.5
          const my = terrainHeight(mx, mz)
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 6.4, 8), woodP)
          mast.position.set(mx, my + 3.2, mz)
          mast.castShadow = hi
          staticRoot.add(mast)
          colliders.push({ kind: 'cylinder', cx: mx, cz: mz, y0: my, y1: my + 6.4, r: 0.12 })
          const flag = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(1.2, -0.25, 0),
          ]), new THREE.MeshBasicMaterial({ color: 0xc03028, side: THREE.DoubleSide }))
          flag.position.set(mx + 0.04, my + 6.1, mz)
          staticRoot.add(flag)
        }
        // щит полигона (лицом на юг — от плазы)
        {
          const sx = PGX, sz = PGZ - 4.2
          const sy = terrainHeight(sx, sz)
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.5, 8), steelP)
          pole.position.set(sx, sy + 1.25, sz)
          pole.castShadow = hi
          staticRoot.add(pole)
          const panel = textPanel(3.5, 1.15, (gc, w, h) => {
            gc.fillStyle = '#8a3a20'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#ffe0b0'
            gc.lineWidth = 5
            gc.strokeRect(7, 7, w - 14, h - 14)
            gc.fillStyle = '#ffe0b0'
            gc.font = 'bold 30px Arial'
            gc.textAlign = 'center'
            gc.textBaseline = 'middle'
            gc.fillText('ПОЛИГОН «ЗАРНИЦА»', w / 2, h / 2 - 14)
            gc.font = 'bold 17px Arial'
            gc.fillStyle = '#ffffff'
            gc.fillText('СИГНАЛЬНЫЙ ОГОНЬ · РАКЕТОМ — В НЕБО', w / 2, h / 2 + 18)
          })
          panel.position.set(sx, sy + 2.15, sz)
          panel.rotation.y = 0    // лицом на юг — к плазе/аллее
          staticRoot.add(panel)
          colliders.push({ kind: 'box', cx: sx, cz: sz, y0: sy, y1: sy + 2.5, hx: 0.14, hz: 0.14 })
        }
        // лут: патроны у позиций (common) + фирменная пачка сигнальных
        // на восточном цинке (запас к РСП с вышки — «подпитка» полигона)
        lootSpots.push({ x: PGX - 2.5, z: PGZ - 1.6, y: gyP + 0.52, tier: 'common', inside: false })
        lootSpots.push({ x: PGX + 2.5, z: PGZ - 1.6, y: gyP + 0.52, tier: 'common', inside: false, guaranteed: true, forceId: 'flare', forceKind: 'ammo' })
      }

      // ---- v59 «СТРЕЛА-2»: ВЕЛОПРОКАТ у аллеи (стойка + щит;
      // сами велосипеды спавнит game.ts по BICYCLE_SPOTS) ----
      {
        const rx = 143, rz = 470.5
        const ry = terrainHeight(rx, rz)
        const steel = lam(0x5a5f64)
        const wood = lam(0x7d5838)
        for (const off of [-1.5, 1.5]) {
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 8), steel)
          rail.rotation.z = Math.PI / 2
          rail.position.set(rx, ry + 0.55, rz + off)
          staticRoot.add(rail)
          for (const px of [-1.8, 0, 1.8]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 6), steel)
            post.position.set(rx + px, ry + 0.31, rz + off)
            staticRoot.add(post)
          }
        }
        for (const hOff of [0.55, 0.35]) {
          const cross = new THREE.Mesh(boxGeo, steel)
          cross.scale.set(3.8, 0.08, 0.08)
          cross.position.set(rx, ry + hOff, rz)
          staticRoot.add(cross)
        }
        // щит «ВЕЛОПРОКАТ»
        const panel = textPanel(1.9, 1.0, (gc, w, h) => {
          gc.fillStyle = '#3f6a30'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#ffd84d'
          gc.lineWidth = 4
          gc.strokeRect(4, 4, w - 8, h - 8)
          gc.fillStyle = '#ffffff'
          gc.font = 'bold 15px Arial'
          gc.textAlign = 'center'
          gc.textBaseline = 'middle'
          gc.fillText('ВЕЛОПРОКАТ', w / 2, h / 2 - 9)
          gc.fillStyle = '#ffd84d'
          gc.fillText('«СТРЕЛА»', w / 2, h / 2 + 11)
        })
        panel.position.set(rx, ry + 1.75, rz - 1.6)
        staticRoot.add(panel)
        const back = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.0), lam(0x33492c))
        back.position.set(rx, ry + 1.75, rz - 1.65)
        back.rotation.y = Math.PI
        staticRoot.add(back)
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 6), wood)
        pole.position.set(rx, ry + 0.6, rz - 2.05)
        staticRoot.add(pole)
      }

      // ---- БИЛЕТНАЯ БУДКА + ЛАРЬКИ ----
      {
        // будка: окошко к дороге (северо-запад), навес в полоску
        // v46 БАГФИКС «будка в воздухе»: стояла на PARK.baseH (9.2),
        // а земля у въезда (165,480) — 7.56: склон от портала к
        // плато + КАРВ Р-21 (дорога подрезает меш). terrainHeight
        // карва НЕ знает — берём meshHeight (билинейно по сетке
        // ПОСЛЕ карвинга, как у знаков) → зазора под корпусом нет
        // (VLM: «здание парит над землёй, виден просвет»)
        const bx = PARK.boothX, bz = PARK.boothZ
        const gyB = meshHeight(bx, bz) - 0.05
        V46_DEBUG.boothY = gyB
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.5, 2.4), lam(0xc9c2b2))
        body.position.set(bx, gyB + 1.25, bz)
        body.castShadow = hi; body.receiveShadow = hi
        staticRoot.add(body)
        const roofB = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 2.9), redMat)
        roofB.position.set(bx, gyB + 2.6, bz)
        roofB.castShadow = hi
        staticRoot.add(roofB)
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 0.06), lam(0x1e262e))
        win.position.set(bx - 0.72, gyB + 1.5, bz)
        win.rotation.y = Math.PI / 2
        staticRoot.add(win)
        // полосатый тент-навес над окошком
        const awn = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.9), whiteMat)
        awn.position.set(bx - 1.35, gyB + 2.12, bz)
        awn.rotation.z = 0.3
        staticRoot.add(awn)
        colliders.push({ kind: 'box', cx: bx, cz: bz, y0: gyB, y1: gyB + 2.5, hx: 1.2, hz: 1.2 })
        lootSpots.push({ x: bx, z: bz, y: gyB + 0.55, tier: 'mid', inside: false })

        // ларьки ×2: прилавок открыт на юг, тент
        const kiosk = (kx: number, kz: number) => {
          const kb = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.3, 2.2), lam(0xbfae94))
          kb.position.set(kx, gy + 1.15, kz)
          kb.castShadow = hi; kb.receiveShadow = hi
          staticRoot.add(kb)
          const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.5), woodMat)
          counter.position.set(kx, gy + 1.0, kz + 1.25)
          staticRoot.add(counter)
          const awn2 = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 1.5), redMat)
          awn2.position.set(kx, gy + 2.5, kz + 0.55)
          awn2.rotation.x = -0.22
          awn2.castShadow = hi
          staticRoot.add(awn2)
          // v46: стойки под ПЕРЕДНЕЙ кромкой тента (VLM дважды:
          // «красная балка парит над ящиком без опоры» — передний
          // край тента висел; теперь две стойки от земли до кромки)
          for (const sx3 of [-1.55, 1.55]) {
            const awnY = gy + 2.5 - 1.25 * Math.sin(0.22)
            const post2 = new THREE.Mesh(boxGeo, woodMat)
            post2.scale.set(0.07, awnY - gy, 0.07)
            post2.position.set(kx + sx3, gy + (awnY - gy) / 2, kz + 1.22)
            staticRoot.add(post2)
          }
          colliders.push({ kind: 'box', cx: kx, cz: kz, y0: gy, y1: gy + 2.3, hx: 1.6, hz: 1.1 })
          lootSpots.push({ x: kx, z: kz + 0.5, y: gy + 0.55, tier: 'common', inside: false })
        }
        kiosk(PARK.kiosk1X, PARK.kiosk1Z)
        kiosk(PARK.kiosk2X, PARK.kiosk2Z)
      }

      // ---- ПАРАДНЫЙ ПОРТАЛ «ПАРК «ЛУЧ» · 1961» (над Р-21, на плато) ----
      // v44: вдоль 50 дорога ещё на подъёме с моста (рельеф ~5 м) —
      // портал бы «парил»; на along 28 дорога уже вышла на плато 9.2
      {
        // ось Р-21: парк → Железногорск
        const zh = TOWNS_LAYOUT[3]
        const dx = zh.x - PARK.x, dz = zh.z - PARK.z
        const len = Math.hypot(dx, dz)
        const ux = dx / len, uz = dz / len
        const px = PARK.x + ux * 28, pz = PARK.z + uz * 28
        const py = terrainHeight(px, pz)
        const rotY = Math.atan2(uz, ux)
        const g2 = new THREE.Group()
        g2.position.set(px, py, pz)
        g2.rotation.y = rotY
        for (const sgn of [-1, 1]) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5.2, 0.7), whiteMat)
          pillar.position.set(0, 2.6, sgn * 6.3)
          pillar.castShadow = hi
          g2.add(pillar)
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 0.95), redMat)
          cap.position.set(0, 5.35, sgn * 6.3)
          g2.add(cap)
          // локальный (0, sgn·6.3) при rotation.y=rotY → мир (sinθ, cosθ)·sgn·6.3
          const pcx = px + Math.sin(rotY) * sgn * 6.3, pcz = pz + Math.cos(rotY) * sgn * 6.3
          colliders.push({ kind: 'box', cx: pcx, cz: pcz, y0: py, y1: py + 5.2, hx: 0.45, hz: 0.45 })
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 13.5), redMat)
        beam.position.set(0, 5.0, 0)
        beam.castShadow = hi
        g2.add(beam)
        // табличка лицом к приезжающим (нормаль +X локально)
        const panel = textPanel(6.4, 1.5, (gc, w, h) => {
          gc.fillStyle = '#b03028'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#ffe9a8'
          gc.lineWidth = 6
          gc.strokeRect(8, 8, w - 16, h - 16)
          gc.fillStyle = '#ffe9a8'
          gc.font = 'bold 34px Arial'
          gc.textAlign = 'center'
          gc.textBaseline = 'middle'
          gc.fillText('ПАРК «ЛУЧ»', w / 2, h / 2 - 18)
          gc.font = 'bold 18px Arial'
          gc.fillStyle = '#ffffff'
          gc.fillText('ОСН. 1961', w / 2, h / 2 + 22)
        })
        panel.position.set(0.45, 5.0, 0)
        panel.rotation.y = Math.PI / 2
        g2.add(panel)
        staticRoot.add(g2)
      }

      // ---- ЖИВАЯ ИЗГОРОДЬ R 46 (проём ±24° под Р-21) + ТОПИАРИИ ----
      {
        const roadA = Math.atan2(TOWNS_LAYOUT[3].z - PARK.z, TOWNS_LAYOUT[3].x - PARK.x)
        const hedgeMat = lam(0x4a6a3a)
        for (let k = 0; k < 16; k++) {
          const a = k * Math.PI / 8 + Math.PI / 16
          let da = Math.abs(a - roadA)
          if (da > Math.PI) da = Math.PI * 2 - da
          const hx = PARK.x + Math.cos(a) * PARK.hedgeR
          const hz = PARK.z + Math.sin(a) * PARK.hedgeR
          // v58 «ДЕСАНТ»: второй проём — к вышке десанта (юго-восток):
          // изгородь не лезет под площадки/марши конструкции
          if (Math.hypot(hx - PARK.jumpTowerX, hz - PARK.jumpTowerZ) < 15) continue
          if (da < 0.42) continue // проём под дорогу (ширина ~38 м)
          // v44: внешний обвод плато местами на бленде/дорожном плече —
          // каждый блок сэмплирует СВОЙ рельеф (не gy), низ чуть заглублён
          const hy = terrainHeight(hx, hz) - 0.06
          const hedge = new THREE.Mesh(new THREE.BoxGeometry(17.5, 1.0, 1.1), hedgeMat)
          hedge.position.set(hx, hy + 0.5, hz)
          hedge.rotation.y = -a + Math.PI / 2
          hedge.castShadow = hi; hedge.receiveShadow = hi
          staticRoot.add(hedge)
          // коллайдеры каждые ~2.8 м по хорде (тангенс угла a)
          // v59 БАГФИКС «изгородь-решето»: 3 бокса на хорду 17.5 м
          // оставляли ДЫРЫ ~3.2 м — визуально сплошной куст был
          // проходим и для игрока, и для ботов (проём к ВЫШКЕ,
          // сделанный v58, был «избыточен» — лазили везде). Теперь
          // 6 боксов — щели ~0.2 м (пули летят, тела нет)
          for (const tt of [-0.4, -0.24, -0.08, 0.08, 0.24, 0.4]) {
            colliders.push({
              kind: 'box',
              cx: hx + -Math.sin(a) * 17.5 * tt,
              cz: hz + Math.cos(a) * 17.5 * tt,
              y0: hy, y1: hy + 1.0, hx: 1.3, hz: 1.3,
            })
          }
        }
        // топиарии-шары у портала
        const topMat = lam(0x3f6a30)
        for (const [tx, tz] of [[PARK.x + 38, PARK.z - 18], [PARK.x + 38, PARK.z + 14], [PARK.x + 20, PARK.z - 34], [PARK.x + 16, PARK.z + 34]] as [number, number][]) {
          const ty = terrainHeight(tx, tz)
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.1, 8), woodMat)
          stem.position.set(tx, ty + 0.55, tz)
          staticRoot.add(stem)
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), topMat)
          ball.position.set(tx, ty + 1.7, tz)
          ball.castShadow = hi
          staticRoot.add(ball)
          colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: ty, y1: ty + 2.4, r: 0.5 })
        }
      }

      // ---- ПАРКОВЫЕ ФОНАРИ-ШАРЫ (глоу ночью — v33 lampGlowMats) ----
      {
        const zh = TOWNS_LAYOUT[3]
        const dx = zh.x - PARK.x, dz = zh.z - PARK.z
        const len = Math.hypot(dx, dz)
        const ux = dx / len, uz = dz / len
        const lampSpotsPark: [number, number][] = [
          [PARK.x + ux * 14 - uz * 6, PARK.z + uz * 14 + ux * 6],
          [PARK.x + ux * 28 + uz * 6, PARK.z + uz * 28 - ux * 6],
          [PARK.x + ux * 42 - uz * 6, PARK.z + uz * 42 + ux * 6],
          [PARK.x - 4, PARK.z + 6],
          [PARK.x + 6, PARK.z + 20],
          [PARK.x - 10, PARK.z - 2],
        ]
        for (const [lx, lz] of lampSpotsPark) {
          // v44: фонари вдоль Р-21 стоят на бленде плеча подъёма —
          // каждый сэмплирует свой рельеф (не gy)
          const ly = terrainHeight(lx, lz)
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.1, 8), darkMat)
          pole.position.set(lx, ly + 1.55, lz)
          pole.castShadow = hi
          staticRoot.add(pole)
          const globeMat = new THREE.MeshLambertMaterial({ color: 0x8a857a })
          const globe = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), globeMat)
          globe.position.set(lx, ly + 3.25, lz)
          staticRoot.add(globe)
          lampGlowMats.push(globeMat)   // v33: тёплый натриевый глоу ночью
          lampSpots.push({ x: lx, z: lz, y: ly + 3.25 })
          colliders.push({ kind: 'cylinder', cx: lx, cz: lz, y0: ly, y1: ly + 3.1, r: 0.16 })
        }
      }

      // ---- СКАМЕЙКИ У ПЛАЗЫ ----
      {
        for (const [bx, bz, ry] of [
          [PARK.x - 9, PARK.z + 10, Math.PI / 2],
          [PARK.x + 9, PARK.z + 12, -Math.PI / 2],
          [PARK.x - 2, PARK.z + 18, 0],
        ] as [number, number, number][]) {
          const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.55), woodMat)
          bench.position.set(bx, gy + 0.5, bz)
          bench.rotation.y = ry
          bench.castShadow = hi
          staticRoot.add(bench)
          for (const sgn of [-0.9, 0.9]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.5), darkMat)
            leg.position.set(bx + Math.cos(ry) * sgn, gy + 0.23, bz - Math.sin(ry) * sgn)
            staticRoot.add(leg)
          }
          colliders.push({ kind: 'box', cx: bx, cz: bz, y0: gy, y1: gy + 0.55, hx: 1.15, hz: 0.3 })
        }
      }

      // ---- v45 «ПРОКАТ»: ФОНТАН В ЦЕНТРЕ ПЛАЗЫ ----
      // чаша-бассейн + тумба-пьедестал с чашей; струя — конус,
      // ПУЛЬСИРУЕТ (parkAnim.jet в game.ts). Р-21 заканчивается
      // у плазы (конец оси в (120,490), фонтан в (120,498)) —
      // не на полотне; аллеи расходятся юго-запад/юго-восток
      // в ≥7 м от чаши
      {
        const fx = PARK.x, fz = PARK.plazaZ
        const fy = terrainHeight(fx, fz)
        const stoneMat = whiteMat
        // v239 «ЗИМА»: вода в чашах — мутный лёд, струя замёрзла
        const waterMat = new THREE.MeshLambertMaterial({
          color: isWinter() ? 0xb3cfdf : 0x5a94b8, transparent: !isWinter(), opacity: 0.82,
        })
        // бассейн: толстое кольцо-стенка (наружный цилиндр + вода)
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(PARK.fountainR, PARK.fountainR + 0.2, 0.78, 20), stoneMat)
        basin.position.set(fx, fy + 0.39, fz)
        basin.castShadow = hi; basin.receiveShadow = hi
        staticRoot.add(basin)
        const water = new THREE.Mesh(new THREE.CylinderGeometry(PARK.fountainR - 0.28, PARK.fountainR - 0.28, 0.06, 20), waterMat)
        water.position.set(fx, fy + 0.66, fz)
        staticRoot.add(water)
        // тумба + верхняя чаша
        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 1.35, 12), stoneMat)
        pedestal.position.set(fx, fy + 0.7, fz)
        pedestal.castShadow = hi
        staticRoot.add(pedestal)
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.78, 0.24, 14), stoneMat)
        bowl.position.set(fx, fy + 1.42, fz)
        bowl.castShadow = hi
        staticRoot.add(bowl)
        const bowlWater = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.05, 14), waterMat)
        bowlWater.position.set(fx, fy + 1.55, fz)
        staticRoot.add(bowlWater)
        // СТРУЯ: конус с началом в основании (геометрия поднята),
        // пульс — scale.y в game.ts (0.85..1.18); НЕ в staticRoot —
        // анимированная, в сцене напрямую
        const jetGeo = new THREE.ConeGeometry(0.3, 1.75, 10)
        jetGeo.translate(0, 0.875, 0)
        const jet = new THREE.Mesh(jetGeo, waterMat)
        jet.position.set(fx, fy + 1.58, fz)
        jet.visible = !isWinter()
        scene.add(jet)
        parkAnim.jet = jet
        // струйки-капли по бортам чаши (статичные «язычки»)
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4
          const spout = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.5, 6), waterMat)
          spout.position.set(fx + Math.cos(a) * 0.82, fy + 1.32, fz + Math.sin(a) * 0.82)
          spout.rotation.x = Math.PI + 0.6 * Math.sin(a)
          spout.rotation.z = 0.6 * Math.cos(a)
          staticRoot.add(spout)
        }
        // чаша — сплошной барьер (не запрыгнуть, вода «настоящая»)
        colliders.push({ kind: 'cylinder', cx: fx, cz: fz, y0: fy, y1: fy + 0.82, r: PARK.fountainR + 0.1 })
        colliders.push({ kind: 'cylinder', cx: fx, cz: fz, y0: fy, y1: fy + 1.55, r: 0.55 })
      }

      // ---- v45: КЛУМБЫ у аллей (6 пятен; цветы на тёмной земле) ----
      {
        const soilMat = lam(0x4a3826)
        const flowerCols = [0xd83838, 0xe8c832, 0xe87ab0, 0xf0f0e0, 0xd86820]
        const spots: [number, number][] = [
          [135, 504],   // южнее развилки к качелям (аллея на (128,500)→(147,502) — ≥3.2 м)
          [109, 496],   // у аллеи к карусели
          [124, 504],   // южный край плазы (у фонтана)
          [97, 515],    // у ларьков
          [146, 486],   // подход к качелям с востока
          [85, 478],    // северо-запад, к ТИРу
        ]
        for (const [bx2, bz2] of spots) {
          const by = terrainHeight(bx2, bz2)
          const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.22, 0.28, 12), woodMat)
          rim.position.set(bx2, by + 0.14, bz2)
          rim.castShadow = hi; rim.receiveShadow = hi
          staticRoot.add(rim)
          const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.08, 12), soilMat)
          soil.position.set(bx2, by + 0.3, bz2)
          staticRoot.add(soil)
          // 10 цветов детерминированным узором (без rand)
          for (let f = 0; f < 10; f++) {
            const fa = f * Math.PI * 2 / 10 + (bx2 + bz2) * 0.13
            const fr = 0.3 + (f % 3) * 0.28
            const flower = new THREE.Mesh(
              new THREE.SphereGeometry(0.1, 8, 6),
              lam(flowerCols[(f + bx2) % flowerCols.length]))
            flower.position.set(bx2 + Math.cos(fa) * fr, by + 0.42 + (f % 2) * 0.06, bz2 + Math.sin(fa) * fr)
            staticRoot.add(flower)
          }
        }
      }

      // ---- v45: СВЯЗКА ВОЗДУШНЫХ ШАРОВ над порталом ----
      // 6 шаров на нитках от перекладины (выс. 5.5) — качаются
      // (parkAnim.balloons в game.ts); НЕ в staticRoot
      {
        const zh = TOWNS_LAYOUT[3]
        const dx = zh.x - PARK.x, dz = zh.z - PARK.z
        const len = Math.hypot(dx, dz)
        const ux = dx / len, uz = dz / len
        const px = PARK.x + ux * 28, pz = PARK.z + uz * 28
        const py = terrainHeight(px, pz)
        const rotY = Math.atan2(uz, ux)
        const balloons = new THREE.Group()
        balloons.position.set(px, py, pz)
        balloons.rotation.y = rotY
        const balloonCols = [0xd83838, 0x3878d8, 0xe8c832, 0x3fa050, 0xe87ab0, 0xf0f0f0]
        const stringMat = new THREE.MeshBasicMaterial({ color: 0xd8d4c8 })
        for (let b = 0; b < 6; b++) {
          const bg = new THREE.Group()
          const bx3 = (b % 3 - 1) * 0.95
          const bz3 = (b < 3 ? -1 : 1) * 0.8
          const bh = 6.6 + (b % 3) * 0.85
          const balloon = new THREE.Mesh(
            new THREE.SphereGeometry(0.42, 12, 10),
            lam(balloonCols[b]))
          balloon.scale.y = 1.18
          balloon.position.set(bx3, bh, bz3)
          bg.add(balloon)
          // нитка к перекладине портала (верх 5.5)
          const sLen = bh - 5.5
          const str = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, sLen, 4), stringMat)
          str.position.set(bx3, 5.5 + sLen / 2, bz3)
          bg.add(str)
          bg.userData.baseY = bh
          balloons.add(bg)
        }
        scene.add(balloons)
        parkAnim.balloons = balloons
      }

      // ---- v45: ЛУТ У ТИРА (2 точки на флангах павильона —
      // не под столешницей: прилавок hx 1.75 закрывал бы меш) ----
      lootSpots.push({ x: TIR.x - 2.4, z: TIR.z + 0.9, y: gy + 0.55, tier: 'common', inside: false })
      lootSpots.push({ x: TIR.x + 2.4, z: TIR.z + 0.9, y: gy + 0.55, tier: 'common', inside: false })
    }
  }

  // ============================================================
  // v46 «РЫБАЛКА»: РЫБАЦКИЙ ПИРС «КАМЕНКА» — новый объект карты
  // (западный берег, 90 м от деревни). Настил 21 м на сваях над
  // уходящим под воду пляжем: вход по ступеням с верха пляжа,
  // головка 3.2×3.2 над глубиной ~2.5 м — Точка ужения №1.
  // Дека 2.2 м над прибоем (урок пирса санатория: гребни +1.4).
  // Мини-игра и снасти — fishing.ts, здесь геометрия + коллайдеры.
  // ============================================================
  {
    const entX = -639, entZ = 477          // верх пляжа
    // v46: meshHeight (видимый рельеф) — на склоне берега функция
    // занижает до 2 м (знаки/столбы ставим по мешу — урок из
    // комментариев buildWorld): terrainHeight здесь −0.8, а меш +1.15
    const baseY = meshHeight(entX, entZ)
    const STEPS = 3
    const deckY = baseY + 0.32 * STEPS + 0.02
    const headX = entX - 21                // -660: глубина ≈ 2.9 м
    V46_DEBUG.pierDeckY = deckY
    const pierMat = lam(0x8a7452)
    const pileMat = lam(0x5c4a34)
    // ступени с берега на настил (марш на запад)
    addStairs(entX + 1.5, entZ, baseY, STEPS, 'w')
    // настил сегментами 3.5 м (ширина 2.2)
    for (let px = entX - 1.75; px > headX + 1.6; px -= 3.5) {
      const deck = new THREE.Mesh(boxGeo, pierMat)
      deck.scale.set(3.5, 0.16, 2.2)
      deck.position.set(px, deckY - 0.08, entZ)
      deck.castShadow = hi; deck.receiveShadow = hi
      staticRoot.add(deck)
      colliders.push({ kind: 'box', cx: px, cz: entZ, y0: deckY - 0.16, y1: deckY, hx: 1.75, hz: 1.1 })
      // сваи-пары от дна до деки (дно — по мешу)
      for (const side of [-1, 1]) {
        const bed = meshHeight(px, entZ + side * 1.05)
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1, 8), pileMat)
        pile.scale.y = Math.max(0.8, deckY - bed + 0.5)
        pile.position.set(px, (deckY + Math.min(bed, deckY)) / 2 - 0.15, entZ + side * 1.05)
        pile.castShadow = hi
        staticRoot.add(pile)
      }
    }
    // головка 3.2×3.2
    const head = new THREE.Mesh(boxGeo, pierMat)
    head.scale.set(3.2, 0.18, 3.2)
    head.position.set(headX, deckY - 0.09, entZ)
    head.castShadow = hi; head.receiveShadow = hi
    staticRoot.add(head)
    colliders.push({ kind: 'box', cx: headX, cz: entZ, y0: deckY - 0.18, y1: deckY, hx: 1.6, hz: 1.6 })
    for (const [dx2, dz2] of [[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]] as [number, number][]) {
      const bed = meshHeight(headX + dx2, entZ + dz2)
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 1, 8), pileMat)
      pile.scale.y = Math.max(1.0, deckY - bed + 0.6)
      pile.position.set(headX + dx2, (deckY + Math.min(bed, deckY)) / 2 - 0.2, entZ + dz2)
      staticRoot.add(pile)
    }
    // лееры по бокам прямой части (стойки + поручень)
    for (const side of [-1, 1]) {
      for (let px = entX - 1; px > headX + 1.7; px -= 3.5) {
        const post = new THREE.Mesh(boxGeo, pileMat)
        post.scale.set(0.09, 0.9, 0.09)
        post.position.set(px, deckY + 0.45, entZ + side * 1.02)
        staticRoot.add(post)
      }
      const rail = new THREE.Mesh(boxGeo, pileMat)
      rail.scale.set(entX - headX - 2.5, 0.07, 0.07)
      rail.position.set((entX + headX) / 2, deckY + 0.9, entZ + side * 1.02)
      staticRoot.add(rail)
      colliders.push({ kind: 'box', cx: (entX + headX) / 2, cz: entZ + side * 1.02, y0: deckY, y1: deckY + 0.95, hx: (entX - headX - 2.5) / 2, hz: 0.06 })
    }
    // лут на пирсе + Точка ужения №1 (лицом на запад, в открытое море)
    lootSpots.push({ x: entX - 6, z: entZ + 0.6, y: deckY + 0.25, tier: 'common', inside: false })
    // v52 БАГФИКС «ПОПЛАВОК НА КАТЕРЕ»: заброс шёл ровно на запад —
    // ровнехонько на стоянку «СТРИЖА» (−667,477): поплавок в корпусе.
    // Доворачиваем точку на ЮЮЗ (+0.5 рад) — заброс ложится ~4 м
    // южнее корпуса, в чистую воду
    FISHING_SPOTS.push({ name: 'РЫБАЦКИЙ ПИРС «КАМЕНКА»', x: headX + 0.4, z: entZ, y: deckY + 0.01, yaw: -Math.PI / 2 + 0.5, pier: true })
    // v48 «ВОЛНА»: третья стоянка КАТЕРА «СТРИЖ» — 7 м западнее
    // головки (глубина −3.6, чистый зазор до коллайдера пирса —
    // VLM-волна просила визуально развести нос и настил), носом на
    // запад в открытое море: маршрут «пирс → ШХЕРЫ (−740,570 — 123 м)
    // → маяк РУМБ». yaw −π/2: fwd=(sin,cos)=(−1,0) — на запад
    BOAT_SPOTS.push({ x: -667, z: 477, yaw: -Math.PI / 2 })
  }

  // ============================================================
  // v48 «ВОЛНА»: ШХЕРЫ — декор островков (рельеф уже поднят блоком
  // в terrainHeight; сюда приходит КАТЕР «СТРИЖ» с пирса Каменки
  // — третья стоянка плавсредств добавлена в блоке пирса выше).
  // Каждая шхера: кольцо валунов по кромке + песчаная шапка +
  // точка лута; на «Беляке» — пара кривых сосен и перевёрнутый
  // вельбот (отсылка к старой лодке-декорации у пирса санатория),
  // на «Румбовской» — военный зелёный «схрон»-ящик под сетью,
  // на «Губастом» — тригонометрический маячок.
  // Детерминизм: углы/размеры от индексов — снимки не «пляшут»
  // между перегенерациями
  // ============================================================
  {
    const sandMat = lam(0xd6c496)
    const rockMat2 = lam(0x6f6a66)
    const darkRock = lam(0x59544f)
    const woodMat3 = lam(0x6e5236)
    const netMat = lam(0x3c4a3c)
    const rockGeo2 = new THREE.DodecahedronGeometry(1, 0)
    const sandGeo = new THREE.CylinderGeometry(1, 1.15, 1, 12)
    for (let ii = 0; ii < ISLETS.length; ii++) {
      const isl = ISLETS[ii]
      const topY = terrainHeight(isl.x, isl.z)
      // песчаная шапка (плоская «пляжная» вершинка)
      const cap = new THREE.Mesh(sandGeo, sandMat)
      cap.scale.set(isl.r * 0.62, 0.5, isl.r * 0.62)
      cap.position.set(isl.x, topY - 0.06, isl.z)
      cap.receiveShadow = hi
      staticRoot.add(cap)
      // кольцо валунов по кромке (7..11 камней, детерминировано)
      // v221 «НЕ КЛОНЫ»: каждый валун получает индивидуальную
      // сплюснутость (0.55..0.95 по Y), наклон по X/Z (до 18°) и
      // поворот — ринг из одинаковых додекаэдров выглядел рядами
      // клонов; теперь «осколки скалы», каждый свой
      const nRocks = 7 + (ii * 2)
      for (let ri = 0; ri < nRocks; ri++) {
        const ang = (ri / nRocks) * Math.PI * 2 + ii * 0.7
        const rr = isl.r * (0.72 + ((ri * 37 + ii * 11) % 23) / 23 * 0.26)
        const rx = isl.x + Math.cos(ang) * rr
        const rz = isl.z + Math.sin(ang) * rr
        const rh = terrainHeight(rx, rz)
        if (rh < 0.25) continue           // камень в воду не ставим
        const s = 0.9 + ((ri * 53 + ii * 29) % 17) / 17 * 1.6
        const flatY = 0.55 + ((ri * 13 + ii * 7) % 40) / 40 * 0.4   // 0.55..0.95
        const rock = new THREE.Mesh(rockGeo2, ri % 3 === 0 ? darkRock : rockMat2)
        rock.scale.set(s, s * flatY, s * (0.85 + ((ri * 19) % 30) / 30 * 0.3))
        rock.rotation.y = ang + ri
        rock.rotation.x = ((ri * 29 + ii * 3) % 31) / 31 * 0.32 - 0.16   // ±9°
        rock.rotation.z = ((ri * 11 + ii * 17) % 23) / 23 * 0.32 - 0.16
        rock.position.set(rx, rh + 0.35 * s * flatY, rz)
        rock.castShadow = hi; rock.receiveShadow = hi
        staticRoot.add(rock)
        if (s > 1.5) colliders.push({ kind: 'cylinder', cx: rx, cz: rz, y0: rh, y1: rh + s * flatY * 0.9, r: s * 0.85 })
      }
      // лут по центру (tier из ISLETS); «Румбовская» — сбоку от схрона
      // (центр занимает ящик-коллайдер, v48 loot.spawn вытолкнул бы).
      // guaranteed: шхеры — УДАЛЁННАЯ цель (катер/заплыв) — пустой
      // остров после 123 м ходы обесценивает экспедицию; рандом-пропуск
      // 22% сюда не распространяется
      if (ii === 2) lootSpots.push({ x: isl.x + 1.5, z: isl.z - 0.9, y: topY + 0.25, tier: isl.tier, inside: false, guaranteed: true })
      else lootSpots.push({ x: isl.x, z: isl.z, y: topY + 0.25, tier: isl.tier, inside: false, guaranteed: true })
    }
    // ---- «Беляк»: сосны + перевёрнутый вельбот ----
    // v183: процедурные ёлки (конус на цилиндре) убраны — шхеру
    // озеленяет game.ts сосной-сканом pine_lod (initNatureIsland 5c);
    // коллайдеры стволов сохранены (модель по радиусу кроны)
    {
      const isl = ISLETS[0]
      for (const [ox, oz, s] of [[-6.5, 4.5, 1.15], [7.5, -3.5, 0.9]] as [number, number, number][]) {
        const px = isl.x + ox, pz = isl.z + oz
        const py = terrainHeight(px, pz)
        colliders.push({ kind: 'cylinder', cx: px, cz: pz, y0: py, y1: py + 4 * s, r: 0.4 })
      }
      // перевёрнутый вельбот (килем вверх) — старая «рыбацкая» история
      const wx = isl.x + 2, wz = isl.z + 7.5
      const wy = terrainHeight(wx, wz)
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 3.4, 8, 1, false, 0, Math.PI), woodMat3)
      hull.rotation.z = Math.PI / 2
      hull.rotation.y = 0.6
      hull.position.set(wx, wy + 0.52, wz)
      hull.castShadow = hi
      staticRoot.add(hull)
      const keel = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.12, 0.14), woodMat3)
      keel.rotation.y = 0.6 + Math.PI / 2
      keel.position.set(wx, wy + 1.14, wz)
      staticRoot.add(keel)
      colliders.push({ kind: 'box', cx: wx, cz: wz, y0: wy, y1: wy + 1.15, hx: 1.7, hz: 0.75 })
    }
    // ---- «Румбовская»: военный схрон под маскировочной сетью ----
    {
      const isl = ISLETS[2]
      const topY = terrainHeight(isl.x, isl.z)
      const crate = new THREE.Mesh(boxGeo, lam(0x4a5340))
      crate.scale.set(1.6, 0.9, 0.9)
      crate.position.set(isl.x, topY + 0.45, isl.z)
      crate.castShadow = hi
      staticRoot.add(crate)
      colliders.push({ kind: 'box', cx: isl.x, cz: isl.z, y0: topY, y1: topY + 0.9, hx: 0.8, hz: 0.45 })
      // сеть на дугах над ящиком
      const net = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.6, 10, 1, true, 0, Math.PI * 0.85), netMat)
      net.rotation.z = Math.PI / 2
      net.rotation.y = 0.3
      net.position.set(isl.x, topY + 0.75, isl.z)
      net.material = new THREE.MeshLambertMaterial({ color: 0x3c4a3c, transparent: true, opacity: 0.85 })
      staticRoot.add(net)
      lootSpots.push({ x: isl.x - 1.9, z: isl.z + 1.2, y: topY + 0.25, tier: 'mid', inside: false, guaranteed: true })
    }
    // ---- «Губастый»: только маячок-тригонометрический пункт ----
    {
      const isl = ISLETS[1]
      const topY = terrainHeight(isl.x, isl.z)
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.1, 6), lam(0xb8b0a4))
      mast.position.set(isl.x, topY + 1.55, isl.z)
      mast.castShadow = hi
      staticRoot.add(mast)
      const mark = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 6), lam(0xd04030))
      mark.position.set(isl.x, topY + 3.3, isl.z)
      staticRoot.add(mark)
      colliders.push({ kind: 'cylinder', cx: isl.x, cz: isl.z, y0: topY, y1: topY + 3, r: 0.2 })
    }
  }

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
      const glassMat = lam(0x8fa8b4, { transparent: true, opacity: 0.42 })  // v176: прозрачное стекло (было 0x1e2a32)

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
        // v69 «ПОБЕГ»: АНКЕР ЗИПЛАЙНА L6 — кронштейн ЮЗ УГЛА
        // кабины ЮВ вышки (ti 3): полка от угловой стойки + якорь-бокс
        // + вымпел. Трос уходит под свес шатровой кровли на ЮЗ — в поле
        // к КОЛОДЦАМ ПОДКОПА (см. ZIPLINES[5]). УГОЛ — не середина
        // парапета: [F] у середины глотает турель «УТЁС» (r 1.75);
        // прожектор/пулемёт/ноги не задеты
        if (ti === 3) {
          const zP = ZIPLINES.find(z => z.name === 'ПОБЕГ')
          if (zP) {
            const shelf = new THREE.Mesh(boxGeo, steelMat)
            shelf.scale.set(0.62, 0.09, 0.56)
            shelf.position.set(tx - 1.62, gy + th + 1.02, tz + 1.58)
            shelf.castShadow = hi
            staticRoot.add(shelf)
            for (const sz2 of [-0.21, 0.21]) {
              const strut = new THREE.Mesh(boxGeo, steelMat)
              strut.scale.set(0.08, 0.82, 0.08)
              strut.position.set(tx - 1.62, gy + th + 0.61, tz + 1.58 - sz2)
              staticRoot.add(strut)
            }
            const anchorP = new THREE.Mesh(boxGeo, steelMat)
            anchorP.scale.set(0.26, 0.26, 0.26)
            anchorP.position.set(zP.ax, zP.ay, zP.az)
            anchorP.castShadow = hi
            staticRoot.add(anchorP)
            const pennant = new THREE.Mesh(
              new THREE.PlaneGeometry(0.62, 0.3),
              new THREE.MeshLambertMaterial({ color: 0xc03028, side: THREE.DoubleSide }),
            )
            pennant.position.set(zP.ax, zP.ay + 0.42, zP.az)
            pennant.rotation.y = Math.PI / 2
            staticRoot.add(pennant)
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
        // трап-полупалубка: 11 ступеней 0.6×0.4 (56°), верх — вровень
        // с землёй, НИЗ — НА ПОЛУ хода 3.0 (v69 «ВХОД»: было 3.5 —
        // у устья голова игрока 5.3 чиркала потолок и горизонталь
        // блокировалась перемычкой — репорт «не могу войти из 2
        // сторон»). Оба трапа идут от СЕВЕРНОЙ грани (внутр. стенка
        // шахты): 11×0.4 = 4.4 — ступени в проекции сверху закрывают
        // ВЕСЬ проём настила — мембрана рельефа не просвечивает (VLM-фикс:
        // при шаге 0.30 у южной кромки оставалась полоса «травы в люке»).
        // ВХОД: спуск на юг (верх у северной кромки); ВЫХОД: зеркало по
        // Y — нижняя ступень у устья (3.0), верх у южного настила (9.0) —
        // сквозное движение «на юг» без разворотов
        for (let i = 0; i < T.rungs; i++) {
          const ry = mouthSide === 1 ? gy - i * T.rise : F + i * T.rise
          const rz = cz - T.shaftHalfZ + (i + 0.5) * T.run
          const rung = new THREE.Mesh(boxGeo, rungMat)
          rung.scale.set(T.clearW, 0.11, T.run)
          rung.position.set(TX, ry - 0.055, rz)
          rung.castShadow = hi
          staticRoot.add(rung)
          // v69: stair:true — шаг-ап 1.25 (иначе «перекрытый» трап:
          // соседняя+1 ступень +1.2 м > 0.8 — зона выталкивания
          // перекрывала зону примыкания и подъём замуровывало)
          colliders.push({ kind: 'box', cx: TX, cz: rz, y0: ry - T.rise, y1: ry, hx: hx, hz: T.run / 2, stair: true })
        }
        // тетивы: 2 балки под трапом (у выхода — подъём на юг)
        {
          const len = Math.hypot(T.rungs * T.run, T.rungs * T.rise) + 0.4
          const midZ = cz - T.shaftHalfZ + (T.rungs * T.run) / 2
          const midY = mouthSide === 1 ? (gy + gy - T.rungs * T.rise) / 2 : (F + gy) / 2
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
        // крышка-щит: откинута В СТОРОНУ — запад от настила, на
        // траве двора («ход уже раскопан — щит откинут») — v69:
        // раньше лежала ПОВЕРХ борта и верхней ступени, лаз
        // читался «заваренным»; сверху — пара досок-подпорок.
        // Всё без наклона — ничего не врезается в рельеф (VLM-фикс)
        const lid = new THREE.Mesh(boxGeo, lidMat)
        lid.scale.set(T.clearW, 0.1, T.shaftHalfZ * 2 - 0.3)
        lid.position.set(TX - 2.6, gy + 0.06, T.inZ - 0.2)
        lid.rotation.x = -0.04
        lid.castShadow = hi
        staticRoot.add(lid)
        for (const [dx, dz] of [[-2.75, -0.9], [-1.75, -1.4]] as [number, number][]) {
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
          // тачка землекопов (к югу от входа; v69: сдвинута ВПЛОТНУЮ
          // к восточной стене — стояла по центру хода и оставляла
          // западу 19-см щель: не пройти)
          const wz = 652
          const tray = new THREE.Mesh(boxGeo, beamMat)
          tray.scale.set(0.62, 0.26, 0.95)
          tray.position.set(TX + 0.64, F + 0.2, wz)
          tray.rotation.x = 0.06
          tray.castShadow = hi
          staticRoot.add(tray)
          colliders.push({ kind: 'box', cx: TX + 0.64, cz: wz, y0: F, y1: F + 0.34, hx: 0.31, hz: 0.5 })
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 10), lidMat)
          wheel.rotation.z = Math.PI / 2
          wheel.position.set(TX + 0.64, F + 0.16, wz - 0.6)
          staticRoot.add(wheel)
          // ножки-упоры тачки (днище не «парит» — VLM-фикс)
          for (const [lx, lz] of [[-0.22, 0.42], [0.22, 0.42], [-0.22, -0.35], [0.22, -0.35]] as [number, number][]) {
            const leg = new THREE.Mesh(boxGeo, beamMat)
            leg.scale.set(0.05, 0.14, 0.05)
            leg.position.set(TX + 0.64 + lx, F + 0.07, wz + lz)
            staticRoot.add(leg)
          }
          const handle = new THREE.Mesh(boxGeo, beamMat)
          handle.scale.set(0.05, 0.05, 0.8)
          handle.position.set(TX + 0.64, F + 0.42, wz + 0.85)
          handle.rotation.x = 0.45
          staticRoot.add(handle)
          // горка отборной земли из тачки (v69: к самой тачке, у стены)
          const pile = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), dirtCeilMat)
          pile.scale.set(1.1, 0.5, 1.0)
          pile.position.set(TX + 0.55, F + 0.1, wz + 1.5)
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
        // выход прикрыт: ЩИТ откинут дальше НА ЮГ от колодца (v69:
        // раньше лежал ПОВЕРХ южного борта и верхней ступени —
        // выход читался «заваренным») + кусты/камни (полупрозрачная
        // масксеть убрана после VLM-дефектовки: полупрозрачное
        // полотно + кусты давали нечитаемые пересечения)
        {
          const lid = new THREE.Mesh(boxGeo, lidMat)
          lid.scale.set(T.clearW, 0.1, T.shaftHalfZ * 2 - 0.3)
          lid.position.set(TX, gy + 0.06, cz + T.shaftHalfZ + 2.6)
          lid.rotation.x = -0.04
          lid.castShadow = hi
          staticRoot.add(lid)
        }
        // кусты и камни вокруг выхода — НЕ ЗАДЕВАЮТ настил
        // (|смещение| ≥ 2.9: габарит куста не достаёт до полос
        // и с ракурса камеры не «налезает» на настил); v69: куст
        // [0.1,4.0] уехал на [2.4,4.4] — из-под откинутого южнее
        // щита (и из-под финишной площадки L6 «ПОБЕГ»)
        for (const [dx, dz, r] of [
          [-2.9, -2.1, 0.75], [3.0, -1.8, 0.9], [-3.6, 3.4, 0.7], [3.4, 3.0, 0.7], [2.4, 4.4, 0.8],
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

  // ============================================================
  // v62 «ФАКЕЛ»: СИГНАЛЬНАЯ ВЫШКА — 28-я локация, мыс восточной
  // бухты. Пожарно-дозорная вышка лесника: две опорные секции
  // (западная держит кабину-гнездо 18,6 м, восточная — дозорную
  // площадку 9,3 м), два наружных марша зигзагом (юг → площадка →
  // север → кабина) — паттерн v58 «ПРЫЖОК», подогнанный под 2×29
  // ступеней: коллайдеры маршей перекрывают кромки плато внахлёст.
  // Кабина: пол 4,4×4,4, парапет 1,15 с проёмом прихода марша,
  // 4 угловых стойки, шатровая крыша-конус, красный сигнальный
  // фонарь на коньке (ориентир). Лут: 2 mid + ФИРМЕННЫЕ сигнальные
  // 26,5 мм к РСП «ЗАРНИЦА» (пара к вышке «ПРЫЖОК»); внизу — костёр
  // дозорного, флагшток с вымпелом, щит профиля. kind 'signal' —
  // skip в циклах пропсов, деревья чистит radius 26 + 12
  // ============================================================
  {
    const sg = towns.find(t => t.kind === 'signal')
    if (sg) {
      const CX = SIGNAL.x, CZ = SIGNAL.z
      const gy = SIGNAL.baseH
      const H1 = 9.28, HC = SIGNAL.cabY          // дозорная площадка и пол кабины
      const woodM = lam(0x6e5236)                // тёмное бревно
      const wood2M = lam(0x7d5838)               // светлый пилёный брус
      const darkM = lam(0x4a3a26)                // обгоревший низ
      const steelM = lam(0x8a8f94)
      const redM = lam(0xb03418)
      const sandM = lam(0x9a9078)

      // ---- опорная секция ЗАПАД (кабина): 4 наклонных бревна ----
      for (const [lx, lz] of [[-11.0, -2.0], [-7.0, -2.0], [-7.0, 2.0], [-11.0, 2.0]] as [number, number][]) {
        const bx = CX + lx * 1.0, bz = CZ + lz * 1.30   // понизу шире
        const tx = CX + lx * 1.0, tz = CZ + lz * 0.86   // вершины — под углы пола кабины
        const dy = HC + 0.5
        const dx = tx - bx, dz = tz - bz
        const len = Math.hypot(dx, dy, dz)
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, len, 8), woodM)
        leg.position.set((bx + tx) / 2, gy + dy / 2, (bz + tz) / 2)
        leg.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(dx / len, dy / len, dz / len),
        )
        leg.castShadow = hi
        staticRoot.add(leg)
        colliders.push({ kind: 'cylinder', cx: (bx + tx) / 2, cz: (bz + tz) / 2, y0: gy, y1: gy + HC, r: 0.26 })
      }
      // раскосы-кресты на западной грани (визуальный силовой набор)
      for (const zz of [-2.55, 2.55]) {
        for (const tilt of [0.42, -0.42]) {
          const brace = new THREE.Mesh(boxGeo, wood2M)
          brace.scale.set(0.09, 8.6, 0.16)
          brace.position.set(CX - 9.0, gy + 4.8, CZ + zz)
          brace.rotation.x = tilt * (zz > 0 ? 1 : -1)
          brace.castShadow = hi
          staticRoot.add(brace)
        }
      }
      // обвязки-балки западной секции
      for (const by of [5.2, 10.4, 15.6]) {
        for (const [ax2, az2, alongX] of [[CX - 9.0, CZ - 2.35, true], [CX - 9.0, CZ + 2.35, true], [CX - 10.8, CZ, false], [CX - 7.2, CZ, false]] as [number, number, boolean][]) {
          const beam = new THREE.Mesh(boxGeo, wood2M)
          beam.scale.set(alongX ? 4.2 : 0.13, 0.15, alongX ? 0.13 : 4.2)
          beam.position.set(ax2, gy + by, az2)
          staticRoot.add(beam)
        }
      }

      // ---- опорная секция ВОСТОК (дозорная площадка) ----
      for (const [lx, lz] of [[4.8, -0.6], [9.2, -0.6], [9.2, 2.8], [4.8, 2.8]] as [number, number][]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, H1 + 0.4, 8), woodM)
        leg.position.set(CX + lx, gy + (H1 + 0.4) / 2, CZ + lz)
        leg.castShadow = hi
        staticRoot.add(leg)
        colliders.push({ kind: 'cylinder', cx: CX + lx, cz: CZ + lz, y0: gy, y1: gy + H1, r: 0.22 })
      }

      // ---- дозорная площадка L1 (верх 9,28) + перила ----
      {
        const plat = new THREE.Mesh(boxGeo, wood2M)
        plat.scale.set(4.6, 0.22, 5.2)
        plat.position.set(CX + 7.0, gy + H1 - 0.11, CZ + 1.1)
        plat.castShadow = hi; plat.receiveShadow = hi
        staticRoot.add(plat)
        colliders.push({ kind: 'box', cx: CX + 7.0, cz: CZ + 1.1, y0: gy + H1 - 0.22, y1: gy + H1, hx: 2.3, hz: 2.6 })
        const mkRail = (cx2: number, cz2: number, len: number, alongX: boolean, hgt = 1.0) => {
          const r = new THREE.Mesh(boxGeo, woodM)
          r.scale.set(alongX ? len : 0.09, hgt, alongX ? 0.09 : len)
          r.position.set(cx2, gy + H1 + hgt / 2, cz2)
          r.castShadow = hi
          staticRoot.add(r)
          colliders.push({ kind: 'box', cx: cx2, cz: cz2, y0: gy + H1, y1: gy + H1 + hgt, hx: alongX ? len / 2 : 0.05, hz: alongX ? 0.05 : len / 2 })
        }
        // юг: проём прихода марша 1 (верхняя ступень x CX+5.2)
        mkRail(CX + 7.55, CZ + 3.7, 3.5, true)
        mkRail(CX + 5.2, CZ + 3.7, 1.2, true, 0.45)      // перекладина проёма
        // север: проём схода на марш 2 (первая ступень x CX+5.5)
        mkRail(CX + 7.7, CZ - 1.5, 3.2, true)
        mkRail(CX + 5.5, CZ - 1.5, 1.2, true, 0.45)      // перекладина проёма
        mkRail(CX + 4.7, CZ + 1.1, 5.2, false)           // запад
        mkRail(CX + 9.3, CZ + 1.1, 5.2, false)           // восток
      }

      // ---- кабина-гнездо (пол 18,56) ----
      {
        const plat = new THREE.Mesh(boxGeo, wood2M)
        plat.scale.set(4.4, 0.22, 4.4)
        plat.position.set(CX - 9.0, gy + HC - 0.11, CZ)
        plat.castShadow = hi; plat.receiveShadow = hi
        staticRoot.add(plat)
        colliders.push({ kind: 'box', cx: CX - 9.0, cz: CZ, y0: gy + HC - 0.22, y1: gy + HC, hx: 2.2, hz: 2.2 })
        // парапет 1,15 с проёмом на севере (приход марша 2, x CX-8.5)
        const mkPar = (cx2: number, cz2: number, len: number, alongX: boolean, hgt = 1.15) => {
          const w = new THREE.Mesh(boxGeo, woodM)
          w.scale.set(alongX ? len : 0.12, hgt, alongX ? 0.12 : len)
          w.position.set(cx2, gy + HC + hgt / 2, cz2)
          w.castShadow = hi
          staticRoot.add(w)
          colliders.push({ kind: 'box', cx: cx2, cz: cz2, y0: gy + HC, y1: gy + HC + hgt, hx: alongX ? len / 2 : 0.06, hz: alongX ? 0.06 : len / 2 })
        }
        mkPar(CX - 10.9, CZ + 2.2, 2.6, true)   // юг: слева от стола-карты
        mkPar(CX - 7.6, CZ + 2.2, 1.6, true)    // юг: справа от стола
        mkPar(CX - 10.2, CZ - 0.85, 2.0, true)  // север: проём x CX-9.2..CX-7.8
        mkPar(CX - 7.3, CZ - 0.85, 1.0, true)
        mkPar(CX - 8.5, CZ - 0.85, 1.4, true, 0.45)      // север: перекладина проёма (под верхнюю ступень)
        mkPar(CX - 11.1, CZ - 1.15, 1.6, false)
        mkPar(CX - 6.9, CZ - 1.15, 1.6, false)
        mkPar(CX - 11.1, CZ + 1.15, 1.6, false)
        mkPar(CX - 6.9, CZ + 1.15, 1.6, false)
        // 4 угловые стойки под крышу
        for (const [px2, pz2] of [[-11.0, -2.0], [-7.0, -2.0], [-7.0, 2.0], [-11.0, 2.0]] as [number, number][]) {
          const post = new THREE.Mesh(boxGeo, woodM)
          post.scale.set(0.16, 2.05, 0.16)
          post.position.set(CX + px2, gy + HC + 1.02, CZ + pz2)
          post.castShadow = hi
          staticRoot.add(post)
        }
        // шатровая крыша-конус (4-скатная) + красный фонарь на коньке
        const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.9, 4), darkM)
        roof.position.set(CX - 9.0, gy + HC + 2.05 + 0.95, CZ)
        roof.rotation.y = Math.PI / 4
        roof.castShadow = hi
        staticRoot.add(roof)
        const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), steelM)
        lampPole.position.set(CX - 9.0, gy + HC + 3.3, CZ)
        staticRoot.add(lampPole)
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), redM)
        lamp.position.set(CX - 9.0, gy + HC + 3.6, CZ)
        staticRoot.add(lamp)
        // стол-карта в кабине (лут на нём)
        const table = new THREE.Mesh(boxGeo, wood2M)
        table.scale.set(1.1, 0.08, 0.75)
        table.position.set(CX - 9.0, gy + HC + 0.82, CZ + 2.05)
        table.castShadow = hi
        staticRoot.add(table)
        for (const [tx2, tz2] of [[-9.45, 2.05 - 0.28], [-8.55, 2.05 - 0.28], [-9.45, 2.05 + 0.28], [-8.55, 2.05 + 0.28]] as [number, number][]) {
          const leg = new THREE.Mesh(boxGeo, woodM)
          leg.scale.set(0.07, 0.78, 0.07)
          leg.position.set(CX + tx2, gy + HC + 0.39, CZ + tz2)
          staticRoot.add(leg)
        }

        // ---- v67 «СЕТЬ»: АНКЕР троса «ФАКЕЛ» — кронштейн ВОСТОЧНОГО
        // парапета кабины (над его верхом 26.21, под свесом шатровой
        // кровли — трос «выходит из-под выноса», как навесной);
        // трасса 119 м на юг АЭРОДРОМА. Диагональная тяга от конька
        // кровли (визуальный якорь) + муфта
        {
          const z4 = ZIPLINES[3]
          const yaw4 = Math.atan2(z4.bx - z4.ax, z4.bz - z4.az)
          // v67-доводка VLM «парящий кронштейн»: вертикальная стойка
          // на верху парапета (498.1, 26.21) до анкера — кронштейн
          // читается смонтированным, а не висящим в воздухе
          const strut = new THREE.Mesh(boxGeo, steelM)
          strut.scale.set(0.14, 0.62, 0.14)
          strut.position.set(498.25, gy + HC + 1.46, -235.35)
          strut.castShadow = hi
          staticRoot.add(strut)
          // балка-кронштейн от парапета (498.1) наружу к анкеру
          const armB = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 6), steelM)
          armB.rotation.z = Math.PI / 2
          armB.rotation.y = yaw4
          armB.position.set((498.1 + z4.ax) / 2, z4.ay - 0.05, (CZ + z4.az) / 2)
          armB.castShadow = hi
          staticRoot.add(armB)
          // тяга от кромки кровли (r 3.6 от центра кабины) вниз к анкеру
          const rdx = z4.ax - (CX - 9.0), rdz = z4.az - CZ
          const rr = Math.hypot(rdx, rdz)
          const eaveX = (CX - 9.0) + rdx / rr * 3.6, eaveZ = CZ + rdz / rr * 3.6
          const eaveY = gy + HC + 2.05 + 0.95 - 1.9 / 2   // кромка конуса
          const dxT = z4.ax - eaveX, dyT = z4.ay - eaveY, dzT = z4.az - eaveZ
          const lenT = Math.hypot(dxT, dyT, dzT)
          const tie4 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, lenT, 5), steelM)
          tie4.position.set((eaveX + z4.ax) / 2, (eaveY + z4.ay) / 2, (eaveZ + z4.az) / 2)
          tie4.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(dxT / lenT, dyT / lenT, dzT / lenT),
          )
          staticRoot.add(tie4)
          const aM4 = new THREE.Mesh(boxGeo, steelM)
          aM4.scale.set(0.24, 0.24, 0.24)
          aM4.position.set(z4.ax, z4.ay, z4.az)
          aM4.castShadow = hi
          staticRoot.add(aM4)
          // щиток-напоминание на столе-карте: «ФАКЕЛ → АЭРОДРОМ»
          const tag = textPanel(1.15, 0.5, (gc, w, h) => {
            gc.fillStyle = '#5a3a20'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#ffe066'
            gc.lineWidth = 4
            gc.strokeRect(4, 4, w - 8, h - 8)
            gc.fillStyle = '#ffe066'
            gc.font = 'bold 15px Arial'
            gc.textAlign = 'center'
            gc.textBaseline = 'middle'
            gc.fillText('ТРОС «ФАКЕЛ»', w / 2, 16)
            gc.font = '11px Arial'
            gc.fillStyle = '#e8dcc8'
            gc.fillText('→ АЭРОДРОМ · [F]', w / 2, 34)
          })
          tag.position.set(CX - 9.0, gy + HC + 0.92, CZ + 1.7)
          tag.rotation.y = 0
          staticRoot.add(tag)
        }
      }

      // ---- марши (внахлёст на кромки плато — паттерн v58) ----
      addStairs(CX - 9.05, CZ + 4.3, gy, 29, 'e')              // марш 1: юг → площадка
      addStairs(CX + 5.75, CZ - 2.0, gy + H1, 29, 'w')         // марш 2: площадка → кабина

      // ---- земля: костёр дозорного, флагшток, ящик, щит ----
      {
        // сигнальный костёр: каменное кольцо + обгоревшие брёвна
        const fx = CX - 2.5, fz = CZ + 6.5
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2
          const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + (i % 2) * 0.07, 0), sandM)
          stone.position.set(fx + Math.cos(a) * 0.85, gy + 0.14, fz + Math.sin(a) * 0.85)
          stone.rotation.set(i, i * 0.7, 0)
          stone.castShadow = hi
          staticRoot.add(stone)
        }
        const ash = new THREE.Mesh(new THREE.CircleGeometry(0.7, 14), darkM)
        ash.rotation.x = -Math.PI / 2
        ash.position.set(fx, gy + 0.03, fz)
        staticRoot.add(ash)
        for (const la of [0.4, 1.9, 3.4]) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 6), darkM)
          log.position.set(fx + Math.cos(la) * 0.3, gy + 0.12, fz + Math.sin(la) * 0.3)
          log.rotation.set(Math.PI / 2 - 0.35, la, 0)
          staticRoot.add(log)
        }
        // флагшток с ало-оранжевым вымпелом («днём — флаг»)
        const mastX = CX + 3.2, mastZ = CZ - 6.0
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 7.2, 8), woodM)
        mast.position.set(mastX, gy + 3.6, mastZ)
        mast.castShadow = hi
        staticRoot.add(mast)
        colliders.push({ kind: 'cylinder', cx: mastX, cz: mastZ, y0: gy, y1: gy + 7.2, r: 0.14 })
        const pennant = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.55, 0), new THREE.Vector3(1.35, -0.27, 0),
        ]), new THREE.MeshBasicMaterial({ color: 0xd84a20, side: THREE.DoubleSide }))
        pennant.position.set(mastX + 0.05, gy + 6.9, mastZ)
        staticRoot.add(pennant)
        // ящик рундука у костра
        const crate = new THREE.Mesh(boxGeo, wood2M)
        crate.scale.set(1.1, 0.62, 0.7)
        crate.position.set(CX - 4.6, gy + 0.31, CZ + 7.4)
        crate.castShadow = hi; crate.receiveShadow = hi
        staticRoot.add(crate)
        colliders.push({ kind: 'box', cx: CX - 4.6, cz: CZ + 7.4, y0: gy, y1: gy + 0.62, hx: 0.55, hz: 0.35 })
      }

      // ---- лут: кабина (2 mid ГАРАНТИРОВАННО — награда за 138 ступеней,
      // паттерн энергетика v58 + фирменные сигнальные), земля (common) ----
      lootSpots.push({ x: CX - 9.6, z: CZ - 1.3, y: gy + HC + 0.12, tier: 'mid', inside: true, guaranteed: true })
      lootSpots.push({ x: CX - 8.2, z: CZ - 1.3, y: gy + HC + 0.12, tier: 'mid', inside: true, guaranteed: true })
      // v62 «ФАКЕЛ»: фирменные СИГНАЛЬНЫЕ 26,5 мм — на столе-карте
      // кабины (к РСП «ЗАРНИЦА» с вышки «ПРЫЖОК»; выстрел прямо
      // с вышки — транспортник приходит к маяку на мысу)
      lootSpots.push({ x: CX - 9.0, z: CZ + 2.05, y: gy + HC + 0.86, tier: 'mid', inside: true, guaranteed: true, forceId: 'flare', forceKind: 'ammo' })
      lootSpots.push({ x: CX - 4.6, z: CZ + 7.4, y: gy + 0.64, tier: 'common', inside: false })
      lootSpots.push({ x: CX + 7.0, z: CZ + 1.1, y: gy + H1 + 0.12, tier: 'common', inside: false })

      // ---- щит профиля у основания марша 1 (лицом на юг — к воде) ----
      {
        const px = CX - 9.05, pz = CZ + 6.2
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 8), woodM)
        pole.position.set(px, gy + 1.3, pz)
        pole.castShadow = hi
        staticRoot.add(pole)
        const panel = textPanel(3.4, 1.1, (gc, w, h) => {
          gc.fillStyle = '#5a3d22'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#ffd9a0'
          gc.lineWidth = 5
          gc.strokeRect(7, 7, w - 14, h - 14)
          gc.fillStyle = '#ffd9a0'
          gc.font = 'bold 30px Arial'
          gc.textAlign = 'center'
          gc.textBaseline = 'middle'
          gc.fillText('ВЫШКА «ФАКЕЛ» · ПОЖАРНЫЙ ДОЗОР', w / 2, h / 2 - 14)
          gc.font = 'bold 17px Arial'
          gc.fillStyle = '#ffffff'
          gc.fillText('СИГНАЛЬНЫЕ 26,5 ММ — НАВЕРХУ · 138 СТУПЕНЕЙ', w / 2, h / 2 + 18)
        })
        panel.position.set(px, gy + 2.25, pz)
        panel.rotation.y = 0
        staticRoot.add(panel)
        colliders.push({ kind: 'box', cx: px, cz: pz, y0: gy, y1: gy + 2.6, hx: 0.15, hz: 0.15 })
      }
    }
  }

  // ============================================================
  // v68 «КОЛОС»: ЭЛЕВАТОР «КОЛОС» — 30-я локация, холм у Радиостанции
  // (146 м, между Железногорском/Портом/Аэродромом). Запрос игрока:
  // часовню «НИКОЛА» СНЯТЬ, поставить взамен что-то новое. ВАРИАНТ
  // v68 — ЗЕРНОВОЙ ЭЛЕВАТОР (третий узел агро-цепочки острова:
  // ФЕРМА → ЛУГОВОЕ → «КОЛОС»): рабочая БАШНЯ 7×7×22 из кирпича
  // (окна-щели 3 ярусов, арка входа с ЗАПАДА, пояса-карнизы) +
  // ЛЕСТНИЦА-ОБХОД 4 маршами по фасадам (16+16+16+20 = 68 ступеней
  // 0.32 → ГАЛЕРЕЯ 22.08: юг→восток→север→запад→юг, площадки 1.7
  // на углах, верхний марш приходит ВНАХЛЁСТ на кромку плиты);
  // ЗАПАДНЕЕ — ряд из 3 СИЛОСОВ r 2.2 (h 19.2, конусные крыши,
  // хомуты) с НАДСИЛОСНОЙ ГАЛЕРЕЕЙ-коробом (пол 19.44, лут,
  // кровля с грибками) и МОСТОМ-лесенкой от башни с БЕГУЩЕЙ
  // ПОЛОСАТОЙ ЛЕНТОЙ (текстура скроллится, как турбины — в scene);
  // ЮЗ — ВЕСОВАЯ 4×3.2 с РЫЧАГОМ НОРИИ на стене: [F] → ГРОХОТ
  // привода + зерно СЫПЛЕТСЯ из жёлоба (люк 2-го яруса северного
  // фасада) на ЗЕРНО-ГОРКУ с мешками — грохот приманивает ботов
  // в 120 м (преемник слота колокола-«бейт» v64). Спуск с галереи
  // силосов — прыжок с парашютом (v58: высота > 6 м = freefall +
  // купол). Трасса троса «МАГИСТРАЛЬ» (v67) финиширует у столбов
  // в 14 м ЮВ — двор. Деревья чистит onRoadOrTown radius 46 + 12.
  // Лут: 2 military ГАРАНТИРОВАННО (галерея силосов — дальний
  // конец моста) + 1 military + 1 mid (галерея башни) + 1 mid +
  // 1 common (башня) + 1 mid + ГАРАНТИРОВАННАЯ аптечка (весовая)
  // + 2 common (горка).
  // ============================================================
  {
    const ev = towns.find(t => t.kind === 'elevator')
    if (ev) {
      const CX = ELEVATOR.x, CZ = ELEVATOR.z
      const gy = ELEVATOR.baseH
      const P = (dx: number, dz: number) => [CX + dx, CZ + dz] as [number, number]
      const brickM = lam(0x9a6248)      // кирпич (север/запад)
      const brickM2 = lam(0x8a573e)     // кирпич (восток/юг — перемежка)
      // v74 «КЕРАМИКА»: НАСТОЯЩАЯ кладка на башне элеватора
      // (v33/v68 строили её из плоского lam() — была гладкая)
      // v188: фото-кирпич (пиксельный canvas — в fallback)
      applyWorldTexture(brickM, loadPhotoTexture('brick_wall02_diff.webp', makeBrickTexture), 0.42, 0.62)
      applyWorldTexture(brickM2, loadPhotoTexture('brick_wall02_diff.webp', makeBrickTexture), 0.4, 0.6)
      const concM = lam(0x8f8b84)       // бетон: пояса/плиты/фундамент
      const steelM = lam(0x9aa0a6)       // светлая сталь: жёлоб/весы
      const steelDkM = lam(0x565b60)    // тёмная сталь: лестница/нория
      const roofM = lam(0x51554f)        // кровля силосов
      const woodM = lam(0x6e5236)       // стол/табурет весовой
      const grainM = lam(0xd8b84a)      // зерно горки
      const sackM = lam(0xa89062)       // мешки
      const darkM = new THREE.MeshBasicMaterial({ color: 0x241f1a })
      const redM = lam(0xc03028)        // рычаг нории

      // ---- локальная лестница: стальные ступени (как addStairs,
      // но материал тёмная сталь — промышленный обход) ----
      const addSteelStairs = (x: number, z: number, baseY: number, steps: number, dir: 'n' | 's' | 'e' | 'w') => {
        for (let i = 0; i < steps; i++) {
          const y1 = baseY + 0.32 * (i + 1)
          const m = new THREE.Mesh(boxGeo, steelDkM)
          m.scale.set(1.15, 0.32, 0.5)
          const off = 0.25 + i * 0.5
          let px = x, pz = z
          if (dir === 'n') pz = z - off
          else if (dir === 's') pz = z + off
          else if (dir === 'w') px = x - off
          else px = x + off
          m.position.set(px, y1 - 0.16, pz)
          if (dir === 'e' || dir === 'w') m.rotation.y = Math.PI / 2
          m.castShadow = hi
          staticRoot.add(m)
          const ew = dir === 'e' || dir === 'w'
          colliders.push({ kind: 'box', cx: px, cz: pz, y0: y1 - 0.32, y1, hx: ew ? 0.25 : 0.575, hz: ew ? 0.575 : 0.25, stair: true })
        }
      }
      // подкос-диагональ от земли к маршу (setFromUnitVectors)
      const addBrace = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
        const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0
        const len = Math.hypot(dx, dy, dz)
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 6), steelDkM)
        rod.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
        rod.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(dx / len, dy / len, dz / len),
        )
        rod.castShadow = hi
        staticRoot.add(rod)
      }
      // площадка-переход 1.7×1.7 на углу (верх вровень со ступенью)
      const addLanding = (dx: number, dz: number, topY: number) => {
        const [lx, lz] = P(dx, dz)
        const plat = new THREE.Mesh(boxGeo, steelDkM)
        plat.scale.set(1.7, 0.2, 1.7)
        plat.position.set(lx, topY - 0.1, lz)
        plat.castShadow = hi; plat.receiveShadow = hi
        staticRoot.add(plat)
        colliders.push({ kind: 'box', cx: lx, cz: lz, y0: topY - 0.2, y1: topY, hx: 0.85, hz: 0.85 })
        // стойка-опора от земли
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, topY - 0.2, 8), steelDkM)
        leg.position.set(lx, gy + (topY - 0.2) / 2, lz)
        leg.castShadow = hi
        staticRoot.add(leg)
        colliders.push({ kind: 'cylinder', cx: lx, cz: lz, y0: gy, y1: topY - 0.2, r: 0.12 })
        // столбики перил по внешнему углу
        for (const [ox, oz] of [[0.7, 0.7], [-0.7, -0.7]] as [number, number][]) {
          const post = new THREE.Mesh(boxGeo, steelDkM)
          post.scale.set(0.07, 0.9, 0.07)
          post.position.set(lx + ox, topY + 0.45, lz + oz)
          staticRoot.add(post)
        }
      }

      // ---- БАШНЯ: фундамент + стены + окна-щели + пояса + нория ----
      {
        const W = 7, D = 7, H = 22.08, T = 0.35
        const dW = 1.4, dH = 2.3
        // фундамент-плита (пол двора/башни, верх gy+0.4)
        const f = new THREE.Mesh(boxGeo, concM)
        f.scale.set(W + 1.6, 0.4, D + 1.6)
        f.position.set(CX, gy + 0.2, CZ)
        f.castShadow = hi; f.receiveShadow = hi
        staticRoot.add(f)
        colliders.push({ kind: 'box', cx: CX, cz: CZ, y0: gy, y1: gy + 0.4, hx: (W + 1.6) / 2, hz: (D + 1.6) / 2 })
        // стены: север/восток/юг глухие (2 тона кирпича)
        addWall(CX, gy + 0.4 + H / 2, CZ - D / 2, W, H, T, 0, brickM)
        addWall(CX + W / 2, gy + 0.4 + H / 2, CZ, T, H, D, 0, brickM2)
        addWall(CX, gy + 0.4 + H / 2, CZ + D / 2, W, H, T, 0, brickM2)
        // запад — арка входа (2 сегмента + перемычка + наличники)
        {
          const ax = CX - W / 2, az = CZ
          const segW = (D - dW) / 2
          addWall(ax, gy + 0.4 + H / 2, az - (dW / 2 + segW / 2), T, H, segW, 0, brickM)
          addWall(ax, gy + 0.4 + H / 2, az + (dW / 2 + segW / 2), T, H, segW, 0, brickM)
          addWall(ax, gy + 0.4 + (dH + H) / 2, az, T, H - dH, dW, 0, brickM)
          addTrim(ax, gy + 0.4 + dH / 2, az - (dW / 2 + 0.11), T + 0.16, dH, 0.22)
          addTrim(ax, gy + 0.4 + dH / 2, az + (dW / 2 + 0.11), T + 0.16, dH, 0.22)
          addTrim(ax, gy + 0.4 + dH + 0.1, az, T + 0.16, 0.2, dW + 0.44)
          // порог-ступень снаружи (запад, пол-переход 0.2)
          const step = new THREE.Mesh(boxGeo, concM)
          step.scale.set(1.0, 0.2, dW + 0.6)
          step.position.set(ax - 0.85, gy + 0.1, az)
          step.castShadow = hi; step.receiveShadow = hi
          staticRoot.add(step)
          colliders.push({ kind: 'box', cx: ax - 0.85, cz: az, y0: gy, y1: gy + 0.2, hx: 0.5, hz: (dW + 0.6) / 2 })
          // тёмная глубина проёма
          const back = new THREE.Mesh(boxGeo, darkM)
          back.scale.set(0.06, dH - 0.04, dW - 0.04)
          back.position.set(ax, gy + 0.4 + dH / 2, az)
          staticRoot.add(back)
        }
        // окна-щели: 3 яруса (5.5/11/16.5) на севере/востоке/юге
        for (const wy of [5.5, 11, 16.5]) {
          for (const [wdx, wdz, hor] of [[0, -D / 2 - 0.03, true], [W / 2 + 0.03, 0, false], [0, D / 2 + 0.03, true]] as [number, number, boolean][]) {
            const win = new THREE.Mesh(boxGeo, darkM)
            win.scale.set(hor ? 0.7 : 0.06, 1.1, hor ? 0.06 : 0.7)
            win.position.set(CX + wdx, gy + 0.4 + wy, CZ + wdz)
            staticRoot.add(win)
          }
        }
        // пояса-карнизы (не шире стен — марши в 0.125 м от грани)
        for (const by of [7.4, 14.7]) {
          const belt = new THREE.Mesh(boxGeo, concM)
          belt.scale.set(W + 0.3, 0.34, D + 0.3)
          belt.position.set(CX, gy + 0.4 + by, CZ)
          belt.castShadow = hi
          staticRoot.add(belt)
        }
        // НОРИЯ-стояк: вертикальный короб-шахта внутри (до плиты)
        const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 21.1, 10), steelDkM)
        riser.position.set(CX, gy + 0.4 + 21.1 / 2, CZ)
        riser.castShadow = hi
        staticRoot.add(riser)
        colliders.push({ kind: 'cylinder', cx: CX, cz: CZ, y0: gy + 0.4, y1: gy + 21.5, r: 0.62 })
        // воронка-приёмник у пола (зерно из кузовов — в нории)
        const hopper = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.9, 10), steelM)
        hopper.rotation.x = Math.PI
        hopper.position.set(CX, gy + 0.85, CZ)
        hopper.castShadow = hi
        staticRoot.add(hopper)
        // лут внутри башни
        lootSpots.push({ x: CX + 1.9, z: CZ + 1.4, y: gy + 0.7, tier: 'mid', inside: true })
        lootSpots.push({ x: CX - 1.9, z: CZ + 1.6, y: gy + 0.7, tier: 'common', inside: true })
      }

      // ---- ЛЕСТНИЦА-ОБХОД: 4 марша по фасадам (68 ступеней) ----
      {
        // марш А: юг, с запада на восток (16 ступеней → 5.12)
        addSteelStairs(CX - 4.65, CZ + 4.35, gy, 16, 'e')
        addBrace(CX - 0.5, gy, CZ + 5.6, CX - 0.5, gy + 2.6, CZ + 4.35)
        addLanding(4.25, 4.25, gy + 5.12)
        // марш Б: восток, с юга на север (16 → 10.24)
        addSteelStairs(CX + 4.35, CZ + 4.65, gy + 5.12, 16, 'n')
        addBrace(CX + 5.6, gy + 5.12, CZ + 0, CX + 4.35, gy + 7.7, CZ + 0)
        addLanding(4.25, -4.25, gy + 10.24)
        // марш В: север, с востока на запад (16 → 15.36)
        addSteelStairs(CX + 4.65, CZ - 4.35, gy + 10.24, 16, 'w')
        addBrace(CX + 0, gy + 10.24, CZ - 5.6, CX + 0, gy + 12.8, CZ - 4.35)
        addLanding(-4.25, -4.25, gy + 15.36)
        // марш Г: запад, с севера на юг (20 → 21.76, верх внахлёст)
        addSteelStairs(CX - 4.35, CZ - 4.65, gy + 15.36, 20, 's')
        addBrace(CX - 5.6, gy + 15.36, CZ - 0.5, CX - 4.35, gy + 18.4, CZ - 0.5)
      }

      // ---- ГАЛЕРЕЯ БАШНИ: плита 9×9 на 22.08 + перила + головка ----
      {
        const platY = gy + ELEVATOR.galleryY
        const plat = new THREE.Mesh(boxGeo, concM)
        plat.scale.set(9, 0.4, 9)
        plat.position.set(CX, platY - 0.2, CZ)
        plat.castShadow = hi; plat.receiveShadow = hi
        staticRoot.add(plat)
        colliders.push({ kind: 'box', cx: CX, cz: CZ, y0: platY - 0.4, y1: platY, hx: 4.5, hz: 4.5 })
        // перила: север/восток сплошные; юг — проём прихода марша Г
        // (западная половина); запад — проём моста к силосам (центр)
        const mkRail = (dx: number, dz: number, len: number, alongX: boolean) => {
          for (const [ry, rh] of [[0.95, 0.1], [0.55, 0.08]] as [number, number][]) {
            const rail = new THREE.Mesh(boxGeo, steelDkM)
            rail.scale.set(alongX ? len : 0.09, rh, alongX ? 0.09 : len)
            rail.position.set(CX + dx, platY + ry, CZ + dz)
            staticRoot.add(rail)
          }
          colliders.push({ kind: 'box', cx: CX + dx, cz: CZ + dz, y0: platY, y1: platY + 1.05, hx: alongX ? len / 2 : 0.05, hz: alongX ? 0.05 : len / 2 })
        }
        mkRail(0, -4.5, 9, true)                    // север
        mkRail(4.5, 0, 9, false)                    // восток
        mkRail(0.55, 4.5, 7.9, true)                // юг (восток от проёма)
        mkRail(-4.5, -3.25, 2.5, false)             // запад-юг (до проёма моста)
        mkRail(-4.5, 2.25, 4.5, false)              // запад-север (после проёма)
        // столбики перил: углы + края проёмов
        for (const [px, pz] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5], [0, -4.5], [4.5, 0], [-1.9, 4.5], [-3.4, 4.5], [-4.5, -2.0], [-4.5, 0.0]] as [number, number][]) {
          const post = new THREE.Mesh(boxGeo, steelDkM)
          post.scale.set(0.08, 1.05, 0.08)
          post.position.set(CX + px, platY + 0.52, CZ + pz)
          staticRoot.add(post)
        }
        // ГОЛОВКА нории над плитой (шахта выходит на галерею)
        const head = new THREE.Mesh(boxGeo, steelDkM)
        head.scale.set(1.4, 1.2, 1.4)
        head.position.set(CX, platY + 0.6, CZ)
        head.castShadow = hi
        staticRoot.add(head)
        colliders.push({ kind: 'box', cx: CX, cz: CZ, y0: platY, y1: platY + 1.2, hx: 0.7, hz: 0.7 })
        const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 10), steelM)
        motor.rotation.z = Math.PI / 2
        motor.position.set(CX + 1.15, platY + 0.5, CZ)
        motor.castShadow = hi
        staticRoot.add(motor)
        // грибки-вентиляторы ×3
        for (const [gx, gz] of [[-2.4, -2.4], [2.4, 1.2], [0.8, 2.6]] as [number, number][]) {
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 8), steelDkM)
          stem.position.set(CX + gx, platY + 0.25, CZ + gz)
          staticRoot.add(stem)
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 10), steelM)
          cap.position.set(CX + gx, platY + 0.62, CZ + gz)
          cap.castShadow = hi
          staticRoot.add(cap)
        }
        // молниеотвод (восточный край)
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 6), steelM)
        mast.position.set(CX + 4.1, platY + 1.3, CZ - 3.9)
        staticRoot.add(mast)
        // лут галереи башни
        lootSpots.push({ x: CX + 3.4, z: CZ - 3.4, y: platY + 0.3, tier: 'military', inside: false })
        lootSpots.push({ x: CX - 0.9, z: CZ + 2.6, y: platY + 0.3, tier: 'mid', inside: false })
      }

      // ---- СИЛОСНЫЙ РЯД (3 × r2.2, h19.2) + НАДСИЛОСНАЯ ГАЛЕРЕЯ ----
      {
        const siloXs = [-9, -13.4, -17.8]
        for (const sx of siloXs) {
          const [cx, cz] = P(sx, -1)
          const body = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 19.2, 16), concM)
          body.position.set(cx, gy + 9.6, cz)
          body.castShadow = hi; body.receiveShadow = hi
          staticRoot.add(body)
          colliders.push({ kind: 'cylinder', cx, cz, y0: gy, y1: gy + 19.2, r: 2.25 })
          // хомуты
          for (const hy of [5, 10, 15]) {
            const hoop = new THREE.Mesh(new THREE.TorusGeometry(2.24, 0.05, 6, 20), steelDkM)
            hoop.rotation.x = Math.PI / 2
            hoop.position.set(cx, gy + hy, cz)
            staticRoot.add(hoop)
          }
          // конус-крыша + грибок-люк
          const cone = new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.1, 16), roofM)
          cone.position.set(cx, gy + 19.2 + 0.55, cz)
          cone.castShadow = hi
          staticRoot.add(cone)
          const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 8), steelDkM)
          vent.position.set(cx, gy + 19.2 + 1.2, cz)
          staticRoot.add(vent)
        }
        // галерея-короб над силосами: пол-плита 13.6×2.4 на 19.44
        const gcx = CX - 13.4, gcz = CZ - 1
        const floor = new THREE.Mesh(boxGeo, concM)
        floor.scale.set(13.6, 0.24, 2.4)
        floor.position.set(gcx, gy + 19.2 + 0.12, gcz)
        floor.castShadow = hi; floor.receiveShadow = hi
        staticRoot.add(floor)
        colliders.push({ kind: 'box', cx: gcx, cz: gcz, y0: gy + 19.2, y1: gy + 19.44, hx: 6.8, hz: 1.2 })
        // стены-щиты с «окнами» (длинные стороны)
        for (const sz of [-1.2, 1.2]) {
          const wall = new THREE.Mesh(boxGeo, steelDkM)
          wall.scale.set(13.6, 0.9, 0.08)
          wall.position.set(gcx, gy + 19.44 + 0.45, gcz + sz)
          wall.castShadow = hi
          staticRoot.add(wall)
          for (let i = 0; i < 7; i++) {
            const win = new THREE.Mesh(boxGeo, darkM)
            win.scale.set(0.8, 0.5, 0.1)
            win.position.set(gcx - 5.4 + i * 1.8, gy + 19.44 + 0.5, gcz + sz * 1.06)
            staticRoot.add(win)
          }
        }
        // кровля галереи
        const roof = new THREE.Mesh(boxGeo, roofM)
        roof.scale.set(13.6, 0.2, 2.4)
        roof.position.set(gcx, gy + 20.44, gcz)
        roof.castShadow = hi
        staticRoot.add(roof)
        colliders.push({ kind: 'box', cx: gcx, cz: gcz, y0: gy + 20.34, y1: gy + 20.54, hx: 6.8, hz: 1.2 })
        // грибки на кровле
        for (const dx of [-4.8, -1.6, 1.6, 4.8]) {
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.26, 10), steelM)
          cap.position.set(gcx + dx, gy + 20.7, gcz)
          staticRoot.add(cap)
        }
        // западный торец — глухой щит (восточный открыт — мост)
        const westCap = new THREE.Mesh(boxGeo, steelDkM)
        westCap.scale.set(0.08, 0.9, 2.4)
        westCap.position.set(gcx - 6.8, gy + 19.44 + 0.45, gcz)
        staticRoot.add(westCap)
        // лут надсилосной галереи (дальний конец — жирнее, guaranteed)
        lootSpots.push({ x: gcx - 5.4, z: gcz - 0.5, y: gy + 19.74, tier: 'military', inside: false, guaranteed: true })
        lootSpots.push({ x: gcx - 4.2, z: gcz + 0.5, y: gy + 19.74, tier: 'military', inside: false, guaranteed: true })
        lootSpots.push({ x: gcx + 1.5, z: gcz, y: gy + 19.74, tier: 'mid', inside: false })
      }

      // ---- МОСТ башня↔силосы: лесенка-8 + БЕГУЩАЯ ЛЕНТА ----
      {
        // 8 ступеней от пола галереи силосов (19.44) к галерее башни
        addSteelStairs(CX - 7.1, CZ - 1, gy + 19.44, 8, 'e')
        // поручни-наклонные (2 стороны)
        for (const sz of [-1.05, 1.05]) {
          const dx0 = -7.35, dx1 = -3.85
          const y0 = gy + 19.7, y1 = gy + 22.3
          const len = Math.hypot(dx1 - dx0, y1 - y0)
          const hand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 6), steelM)
          hand.position.set(CX + (dx0 + dx1) / 2, (y0 + y1) / 2, CZ - 1 + sz)
          hand.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3((dx1 - dx0) / len, (y1 - y0) / len, 0),
          )
          staticRoot.add(hand)
          for (const hx of [-6.6, -4.6]) {
            const post = new THREE.Mesh(boxGeo, steelM)
            post.scale.set(0.06, 2.4, 0.06)
            post.position.set(CX + hx, gy + 20.7, CZ - 1 + sz)
            staticRoot.add(post)
          }
        }
        // ПОЛОСАТАЯ ЛЕНТА под маршами (текстура бежит — v68)
        // (mesh в scene, НЕ в staticRoot — bake замораживает матрицы)
        if (ELEVATOR_ANIM.beltTex) ELEVATOR_ANIM.beltTex.dispose()
        ELEVATOR_ANIM.grains.length = 0
        const beltCanvas = document.createElement('canvas')
        beltCanvas.width = 128; beltCanvas.height = 32
        const bc = beltCanvas.getContext('2d')!
        bc.fillStyle = '#3a3e42'; bc.fillRect(0, 0, 128, 32)
        for (let i = 0; i < 8; i++) {
          bc.fillStyle = i % 2 === 0 ? '#565b60' : '#454a4e'
          bc.fillRect(i * 16, 0, 16, 32)
        }
        bc.fillStyle = '#a03028'; bc.fillRect(0, 0, 128, 3); bc.fillRect(0, 29, 128, 3)
        const beltTex = new THREE.CanvasTexture(beltCanvas)
        beltTex.wrapS = THREE.RepeatWrapping
        beltTex.repeat.set(4, 1)
        ELEVATOR_ANIM.beltTex = beltTex
        const beltMat = new THREE.MeshBasicMaterial({ map: beltTex, side: THREE.DoubleSide })
        const belt = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.05), beltMat)
        // наклон в плоскости X-Y (мост идёт по X): rotation.z
        const bx0 = CX - 7.5, bx1 = CX - 3.7
        const by0 = gy + 19.3, by1 = gy + 21.6
        belt.rotation.z = Math.atan2(by1 - by0, bx1 - bx0)
        belt.position.set((bx0 + bx1) / 2, (by0 + by1) / 2, CZ - 1)
        scene.add(belt)
      }

      // ---- ВЕСОВАЯ (ЮЗ): коробка 4×3.2 + весы + РЫЧАГ НОРИИ ----
      {
        const [wx, wz] = P(-9.5, 11)
        const wW = 4, wD = 3.2, wH = 2.7, wT = 0.2
        // фундамент
        const wf = new THREE.Mesh(boxGeo, concM)
        wf.scale.set(wW + 0.6, 0.2, wD + 0.6)
        wf.position.set(wx, gy + 0.1, wz)
        wf.castShadow = hi; wf.receiveShadow = hi
        staticRoot.add(wf)
        colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy, y1: gy + 0.2, hx: (wW + 0.6) / 2, hz: (wD + 0.6) / 2 })
        // стены: север/юг/запад глухие; восток — проём входа 1.1×2.05
        addWall(wx, gy + 0.2 + wH / 2, wz - wD / 2, wW, wH, wT, 0, brickM)
        addWall(wx, gy + 0.2 + wH / 2, wz + wD / 2, wW, wH, wT, 0, brickM)
        addWall(wx - wW / 2, gy + 0.2 + wH / 2, wz, wT, wH, wD, 0, brickM)
        const segW = (wW - 1.1) / 2
        addWall(wx + wW / 2, gy + 0.2 + wH / 2, wz - (1.1 / 2 + segW / 2), wT, wH, segW, 0, brickM)
        addWall(wx + wW / 2, gy + 0.2 + wH / 2, wz + (1.1 / 2 + segW / 2), wT, wH, segW, 0, brickM)
        addWall(wx + wW / 2, gy + 0.2 + (2.05 + wH) / 2, wz, wT, wH - 2.05, 1.1, 0, brickM)
        // окна на юге (2 вставки) — v221: прозрачное стекло вместо
        // глухой тёмной панели (тёмные вставки выглядели как фанера)
        const kppGlass = new THREE.MeshLambertMaterial({ color: 0xd8ecf4, transparent: true, opacity: 0.45, depthWrite: false })
        for (const ox of [-1.1, 1.1]) {
          const win = new THREE.Mesh(boxGeo, kppGlass)
          win.scale.set(0.8, 0.6, 0.06)
          win.position.set(wx + ox, gy + 0.2 + 1.5, wz + wD / 2 + 0.03)
          staticRoot.add(win)
        }
        // плоская кровля + парапет
        const wr = new THREE.Mesh(boxGeo, roofM)
        wr.scale.set(wW + 0.4, 0.15, wD + 0.4)
        wr.position.set(wx, gy + 0.2 + wH + 0.075, wz)
        wr.castShadow = hi
        staticRoot.add(wr)
        colliders.push({ kind: 'box', cx: wx, cz: wz, y0: gy + 0.2 + wH, y1: gy + 0.2 + wH + 0.15, hx: (wW + 0.4) / 2, hz: (wD + 0.4) / 2 })
        // ШКАФ-ПУСКАТЕЛЬ с РЫЧАГОМ (северная стена изнутри)
        const cab = new THREE.Mesh(boxGeo, steelDkM)
        cab.scale.set(0.5, 0.7, 0.18)
        cab.position.set(wx, gy + 0.2 + 1.15, wz - wD / 2 + 0.2)
        cab.castShadow = hi
        staticRoot.add(cab)
        const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), redM)
        lever.position.set(wx, gy + 0.2 + 1.2, wz - wD / 2 + 0.34)
        lever.rotation.x = 0.7
        staticRoot.add(lever)
        const leverKnob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), redM)
        leverKnob.position.set(wx, gy + 0.2 + 1.31, wz - wD / 2 + 0.44)
        staticRoot.add(leverKnob)
        // табличка «НОРИЯ» на шкафу
        const tag = textPanel(0.5, 0.28, (gc, w2, h2) => {
          gc.fillStyle = '#c8b92a'; gc.fillRect(0, 0, w2, h2)
          gc.strokeStyle = '#2a2620'; gc.lineWidth = 3
          gc.strokeRect(2, 2, w2 - 4, h2 - 4)
          gc.fillStyle = '#1e1c16'
          gc.font = 'bold 15px Arial'
          gc.textAlign = 'center'; gc.textBaseline = 'middle'
          gc.fillText('НОРИЯ [F]', w2 / 2, h2 / 2)
        })
        tag.position.set(wx, gy + 0.2 + 1.62, wz - wD / 2 + 0.31)
        staticRoot.add(tag)
        // стол + табурет
        const table = new THREE.Mesh(boxGeo, woodM)
        table.scale.set(1.2, 0.08, 0.6)
        table.position.set(wx + 0.9, gy + 0.2 + 0.75, wz + 0.4)
        table.castShadow = hi
        staticRoot.add(table)
        colliders.push({ kind: 'box', cx: wx + 0.9, cz: wz + 0.4, y0: gy + 0.2, y1: gy + 0.2 + 0.79, hx: 0.6, hz: 0.3 })
        for (const lx of [0.5, 1.3]) {
          const leg = new THREE.Mesh(boxGeo, woodM)
          leg.scale.set(0.07, 0.75, 0.07)
          leg.position.set(wx + lx, gy + 0.2 + 0.375, wz + 0.4)
          staticRoot.add(leg)
        }
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 8), woodM)
        stool.position.set(wx + 0.9, gy + 0.2 + 0.225, wz - 0.8)
        stool.castShadow = hi
        staticRoot.add(stool)
        colliders.push({ kind: 'cylinder', cx: wx + 0.9, cz: wz - 0.8, y0: gy + 0.2, y1: gy + 0.65, r: 0.24 })
        // ВЕСЫ-платформа у восточного входа
        const scales = new THREE.Mesh(boxGeo, steelM)
        scales.scale.set(1.5, 0.12, 1.5)
        scales.position.set(wx + wW / 2 + 1.4, gy + 0.26, wz)
        scales.castShadow = hi; scales.receiveShadow = hi
        staticRoot.add(scales)
        colliders.push({ kind: 'box', cx: wx + wW / 2 + 1.4, cz: wz, y0: gy, y1: gy + 0.32, hx: 0.75, hz: 0.75 })
        // щиток «ВЕСОВАЯ» над входом
        const wsign = textPanel(1.0, 0.5, (gc, w2, h2) => {
          gc.fillStyle = '#2e5a2e'; gc.fillRect(0, 0, w2, h2)
          gc.strokeStyle = '#ffe066'; gc.lineWidth = 4
          gc.strokeRect(4, 4, w2 - 8, h2 - 8)
          gc.fillStyle = '#ffffff'
          gc.font = 'bold 22px Arial'
          gc.textAlign = 'center'; gc.textBaseline = 'middle'
          gc.fillText('ВЕСОВАЯ', w2 / 2, h2 / 2)
        })
        wsign.position.set(wx + wW / 2 + 0.12, gy + 0.2 + 2.35, wz)
        wsign.rotation.y = Math.PI / 2
        staticRoot.add(wsign)
        // лут весовой: mid на столе + ГАРАНТИРОВАННАЯ аптечка у шкафа
        lootSpots.push({ x: wx + 0.9, z: wz + 0.4, y: gy + 1.05, tier: 'mid', inside: true })
        lootSpots.push({ x: wx - 0.6, z: wz - 0.9, y: gy + 0.5, tier: 'mid', inside: true, guaranteed: true, forceId: 'medkit' })
      }

      // ---- ЖЁЛОБ (люк 2 яруса, север) + ЗЕРНО-ГОРКА + СТРУЯ ----
      {
        // люк северного фасада на 6.2 (жёлоб наружу)
        const hatch = new THREE.Mesh(boxGeo, darkM)
        hatch.scale.set(0.6, 0.5, 0.08)
        hatch.position.set(CX - 0.8, gy + 6.2, CZ - 3.55)
        staticRoot.add(hatch)
        const hatchFrame = new THREE.Mesh(boxGeo, steelDkM)
        hatchFrame.scale.set(0.72, 0.62, 0.1)
        hatchFrame.position.set(CX - 0.8, gy + 6.2, CZ - 3.58)
        staticRoot.add(hatchFrame)
        // жёлоб: от люка вниз-север к горке (наклонная коробка)
        const gx0 = CX - 0.8, gz0 = CZ - 3.75
        const gx1 = CX + 0.8, gz1 = CZ - 10.2
        const gy0 = gy + 6.0, gy1 = gy + 3.9
        const glen = Math.hypot(gx1 - gx0, gz1 - gz0, gy1 - gy0)
        const chute = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, glen), steelM)
        chute.rotation.order = 'YXZ'
        chute.rotation.y = Math.atan2(gx1 - gx0, gz1 - gz0)
        chute.rotation.x = -Math.atan2(gy1 - gy0, Math.hypot(gx1 - gx0, gz1 - gz0))
        chute.position.set((gx0 + gx1) / 2, (gy0 + gy1) / 2, (gz0 + gz1) / 2)
        chute.castShadow = hi
        staticRoot.add(chute)
        // борта жёлоба
        for (const sgn of [-1, 1]) {
          const board = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, glen), steelM)
          board.rotation.order = 'YXZ'
          board.rotation.y = Math.atan2(gx1 - gx0, gz1 - gz0)
          board.rotation.x = -Math.atan2(gy1 - gy0, Math.hypot(gx1 - gx0, gz1 - gz0))
          board.position.set((gx0 + gx1) / 2 + sgn * 0.29 * Math.cos(chute.rotation.y), (gy0 + gy1) / 2 + 0.13, (gz0 + gz1) / 2 - sgn * 0.29 * Math.sin(chute.rotation.y))
          staticRoot.add(board)
        }
        // опоры жёлоба ×2 (до оси жёлоба в точке опоры)
        for (const [ox, oz, len] of [[CX - 0.8, CZ - 5.6, 5.4], [CX + 0.35, CZ - 8.9, 4.3]] as [number, number, number][]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 6), steelDkM)
          leg.position.set(ox, gy + len / 2, oz)
          leg.castShadow = hi
          staticRoot.add(leg)
          colliders.push({ kind: 'cylinder', cx: ox, cz: oz, y0: gy, y1: gy + len, r: 0.07 })
        }
        // ЗЕРНО-ГОРКА: конус + подсыпь + мешки + цин
        const hx = CX + 1.2, hz = CZ - 11.2
        const mound = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.3, 14), grainM)
        mound.position.set(hx, gy + 0.65, hz)
        mound.castShadow = hi; mound.receiveShadow = hi
        staticRoot.add(mound)
        const skirt = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.3, 0.08, 14), grainM)
        skirt.position.set(hx, gy + 0.04, hz)
        skirt.receiveShadow = hi
        staticRoot.add(skirt)
        colliders.push({ kind: 'cylinder', cx: hx, cz: hz, y0: gy, y1: gy + 1.3, r: 2.4 })
        for (const [mx, mz, mr] of [[-2.9, -1.4, 0.4], [-1.8, 2.2, 1.1], [2.4, 1.6, 0.2], [3.0, -0.8, 0.5], [-0.6, -3.1, 0.9], [1.7, 3.1, 1.6]] as [number, number, number][]) {
          const sx2 = hx + mx, sz2 = hz + mz
          const sack = new THREE.Mesh(boxGeo, sackM)
          sack.scale.set(0.8, 0.42, 0.45)
          sack.position.set(sx2, gy + 0.21, sz2)
          sack.rotation.y = mr
          sack.castShadow = hi
          staticRoot.add(sack)
          colliders.push({ kind: 'box', cx: sx2, cz: sz2, y0: gy, y1: gy + 0.42, hx: 0.42, hz: 0.26 })
        }
        const bin = new THREE.Mesh(boxGeo, steelDkM)
        bin.scale.set(0.9, 0.5, 0.6)
        bin.position.set(hx + 3.6, gy + 0.25, hz + 0.8)
        staticRoot.add(bin)
        colliders.push({ kind: 'box', cx: hx + 3.6, cz: hz + 0.8, y0: gy, y1: gy + 0.5, hx: 0.45, hz: 0.3 })
        const binGrain = new THREE.Mesh(boxGeo, grainM)
        binGrain.scale.set(0.82, 0.08, 0.52)
        binGrain.position.set(hx + 3.6, gy + 0.52, hz + 0.8)
        staticRoot.add(binGrain)
        // ЗЕРНО-СТРУЯ: 8 квадриков у конца жёлоба (mesh в scene —
        // анимация в updateElevatorAnim, v68)
        const grainGeo = new THREE.PlaneGeometry(0.16, 0.16)
        const grainMat = new THREE.MeshBasicMaterial({ color: 0xe8c860, side: THREE.DoubleSide })
        for (let i = 0; i < 8; i++) {
          const g = new THREE.Mesh(grainGeo, grainMat)
          // y = ELEVATOR.grainY0 (абсолютный старт струи = gy+3.9)
          g.position.set(gx1 + Math.cos(i * 0.785) * 0.22, ELEVATOR.grainY0, gz1 + Math.sin(i * 0.785) * 0.22)
          g.visible = false
          scene.add(g)
          ELEVATOR_ANIM.grains.push(g)
        }
        // лут горки
        lootSpots.push({ x: hx - 2.9, z: hz - 1.4, y: gy + 0.6, tier: 'common', inside: false })
        lootSpots.push({ x: hx + 3.6, z: hz + 0.8, y: gy + 0.75, tier: 'common', inside: false })
      }

      // ---- ТАБЛИЧКА-ПАСПОРТ у арки входа (запад) ----
      {
        const [sx, sz] = P(-6.2, 2.6)
        const sy = terrainHeight(sx, sz)
        const g = new THREE.Group()
        g.position.set(sx, sy + 0.1, sz)
        g.rotation.y = -0.5
        for (const px of [-1.05, 1.05]) {
          const pole = new THREE.Mesh(signPoleGeo, signPoleMat)
          pole.position.set(px, 1.3, 0)
          pole.castShadow = hi
          g.add(pole)
        }
        const panel = textPanel(2.3, 1.3, (gc, w, h) => {
          gc.fillStyle = '#8a6a42'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#3a2a18'
          gc.lineWidth = 5
          gc.strokeRect(6, 6, w - 12, h - 12)
          gc.fillStyle = '#ffd9a0'
          gc.font = 'bold 26px Arial'
          gc.textAlign = 'center'
          gc.fillText('ЭЛЕВАТОР «КОЛОС»', w / 2, 40)
          gc.font = 'bold 18px Arial'
          gc.fillStyle = '#fff4dc'
          gc.fillText('ЗАГОТПУНКТ · ПРИЁМ ЗЕРНА 8–20', w / 2, 70)
          gc.font = '13px Arial'
          gc.fillStyle = '#e8dcc8'
          gc.fillText('ГАЛЕРЕЯ 22 М · НОРИЯ [F] — В ВЕСОВОЙ', w / 2, h - 22)
        })
        panel.position.set(0, 2.0, 0.05)
        g.add(panel)
        staticRoot.add(g)
        colliders.push({ kind: 'cylinder', cx: sx, cz: sz, y0: sy, y1: sy + 2.6, r: 0.13 })
      }

      // ---- погрузочная плита у арки + пара мешков у входа ----
      {
        const pad = new THREE.Mesh(boxGeo, steelM)
        pad.scale.set(2.6, 0.12, 2.6)
        pad.position.set(CX - 5.6, gy + 0.46, CZ)
        pad.castShadow = hi; pad.receiveShadow = hi
        staticRoot.add(pad)
        colliders.push({ kind: 'box', cx: CX - 5.6, cz: CZ, y0: gy + 0.4, y1: gy + 0.52, hx: 1.3, hz: 1.3 })
        for (const [mx, mz, mr] of [[-5.4, 1.6, 0.3], [-5.9, -1.4, 1.0]] as [number, number, number][]) {
          const [sx2, sz2] = P(mx, mz)
          const sack = new THREE.Mesh(boxGeo, sackM)
          sack.scale.set(0.8, 0.42, 0.45)
          sack.position.set(sx2, gy + 0.73, sz2)
          sack.rotation.y = mr
          sack.castShadow = hi
          staticRoot.add(sack)
          colliders.push({ kind: 'box', cx: sx2, cz: sz2, y0: gy + 0.52, y1: gy + 0.94, hx: 0.42, hz: 0.26 })
        }
      }
    }
  }
  // ============================================================
  // v71 «КОНТУР»: ГСК — гаражно-строительный кооператив (32-я
  // локация, западный карман — карьер/свалка/маяк без колёс).
  // Центр (−614,−110): восточная геометрия (эстакада −601.5) вне
  // кольца карьера (dq ≥ 150 > 144 — зонд v71_diag: старый центр
  // (−602,−106) резал восток блендом к берме 13.5).
  // РЯДЫ «РАКУШЕК» 2×7 боксов с арочными крышами и проулком-
  // «улицей» 12 м; 3 бокса с ПОДНЯТЫМИ воротами (рольставня-вал
  // над проёмом): лут внутри, в южной дальней — ГАРАНТИРОВАННЫЙ
  // военный схрон. СМОТРОВАЯ ЭСТАКАДА (0.56 м — заход шагом) у
  // восточного торца, АРКА входа со щитом у западного. Реквизит:
  // верстак с тисками, шины стопками, бочки, аккумуляторный
  // стеллаж, канистра. Транспорт в проулке — ГАРАНТИРОВАННЫЕ
  // «ВЕПРЬ» + «ШИЛО» (GARAGE_SPOTS → спавн в game.ts).
  // Караулка/кладовая — фиксированные buildings генератора
  // (двери [F] на восток, лут внутри)
  // ============================================================
  {
    const gk = towns.find(t => t.kind === 'garages')
    if (gk) {
      const CX = GARAGES.x, CZ = GARAGES.z, gy = GARAGES.baseH
      const asphM = lam(0x43464a)       // асфальт площадки
      const shedA = lam(0x77837c)       // гофрированная ракушка (ряд A)
      const shedB = lam(0x6d7a70)       // ряд B — вторая тональность
      const gateM = lam(0x59645e)      // воротное полотно
      const rustM2 = lam(0x7a5a42)    // бочки/канистра
      const tireM = lam(0x232326)     // шины
      const steelM2 = lam(0x9aa0a6)   // эстакада/верстак
      const woodM3 = lam(0x6e5236)    // козлы/столб арки
      const darkM3 = new THREE.MeshBasicMaterial({ color: 0x1c1e1f })
      const shedSideA = new THREE.MeshLambertMaterial({ color: 0x77837c, side: THREE.DoubleSide })
      const shedSideB = new THREE.MeshLambertMaterial({ color: 0x6d7a70, side: THREE.DoubleSide })

      // ---- асфальтовая площадка (визуальная плита; пол = флаттен gy) ----
      {
        const plate = new THREE.Mesh(boxGeo, asphM)
        plate.scale.set(48, 0.06, 34)
        plate.position.set(CX, gy + 0.03, CZ)
        plate.receiveShadow = hi
        staticRoot.add(plate)
      }

      // ---- ряд «ракушек»: 7 боксов, ворота в проулок ----
      const addRow = (zc: number, face: 'n' | 's', openIdx: number[], mat: THREE.Material, sideMat: THREE.Material) => {
        const W = 3.5, D = 5.4, H = 2.55
        const gz = face === 's' ? zc + D / 2 : zc - D / 2   // линия ворот
        const bz = face === 's' ? zc - D / 2 : zc + D / 2   // задняя стена
        for (let i = 0; i < 7; i++) {
          const cx = CX - 10.8 + 3.6 * i
          const isOpen = openIdx.includes(i)
          // задняя стена (глухая)
          addWall(cx, gy + H / 2, bz, W, H, 0.12, 0, mat)
          // перегородки между боксами (по краям)
          for (const sgn of [-1, 1]) {
            addWall(cx + sgn * (W / 2 + 0.06), gy + H / 2, zc, 0.12, H, D - 0.3, 0, mat)
          }
          if (isOpen) {
            // проём: воротные столбики по краям + рольставня-вал НАД проёмом
            for (const sgn of [-1, 1]) {
              addWall(cx + sgn * (W / 2 - 0.16), gy + H / 2, gz, 0.34, H, 0.24, 0, mat)
            }
            const pw = W - 0.7
            const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, pw, 10), steelM2)
            roll.rotation.z = Math.PI / 2
            roll.position.set(cx, gy + H + 0.12, gz + (face === 's' ? -0.12 : 0.12))
            roll.castShadow = hi
            staticRoot.add(roll)
            // полотно-козырёк: полоска нависает внутрь проёма
            const awn = new THREE.Mesh(boxGeo, gateM)
            awn.scale.set(pw, 0.05, 1.1)
            awn.position.set(cx, gy + H + 0.1, gz + (face === 's' ? -0.62 : 0.62))
            awn.castShadow = hi
            staticRoot.add(awn)
          } else {
            // закрытые ворота: полотно 2.1 + перемычка сверху
            addWall(cx, gy + 1.05 + 0.1, gz, W, 2.1, 0.1, 0, gateM)
            addWall(cx, gy + H - 0.225, gz, W, 0.45, 0.12, 0, mat)
            // рёбра полотна (2 горизонтальных)
            for (const ry of [0.62, 1.5]) {
              const rib = new THREE.Mesh(boxGeo, darkM3)
              rib.scale.set(W - 0.12, 0.06, 0.05)
              rib.position.set(cx, gy + ry, gz + (face === 's' ? 0.09 : -0.09))
              staticRoot.add(rib)
            }
          }
        }
        // арочная крыша ряда: полуцилиндр вдоль X, приплюснутый в
        // эллипс (апекс +1.8 — профиль «ракушки»; виден снизу — DoubleSide)
        const roof = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 25.1, 24, 1, true, 0, Math.PI), sideMat)
        roof.rotation.z = Math.PI / 2
        // сжатие по ЛОКАЛЬНОЙ X (после поворота она смотрит ВВЕРХ):
        // эллиптическая арка вместо полуокружности — профиль ракушки
        roof.scale.x = 0.66
        roof.position.set(CX, gy + H, zc)
        roof.castShadow = hi; roof.receiveShadow = hi
        staticRoot.add(roof)
        // кровля-коллайдер (плоский «конёк» над рядом: прыжки/гранаты)
        colliders.push({ kind: 'box', cx: CX, cz: zc, y0: gy + H, y1: gy + H + 1.0, hx: 12.55, hz: 2.3 })
      }
      addRow(GARAGES.rowAz, 's', GARAGES.openA, shedA, shedSideA)   // ряд A: ворота на юг (в проулок)
      addRow(GARAGES.rowBz, 'n', GARAGES.openB, shedB, shedSideB)   // ряд B: ворота на север

      // ---- СМОТРОВАЯ ЭСТАКАДА (восточный торец улицы) ----
      {
        const [rx, rz] = [GARAGES.rampX, GARAGES.rampZ]
        const plat = new THREE.Mesh(boxGeo, steelM2)
        plat.scale.set(4.0, 0.28, 2.4)
        plat.position.set(rx, gy + 0.42, rz)
        plat.castShadow = hi; plat.receiveShadow = hi
        staticRoot.add(plat)
        colliders.push({ kind: 'box', cx: rx, cz: rz, y0: gy, y1: gy + 0.56, hx: 2.0, hz: 1.2 })
        // стойки-опоры по углам
        for (const [ox, oz] of [[-1.7, -0.9], [1.7, -0.9], [-1.7, 0.9], [1.7, 0.9]] as [number, number][]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 8), steelM2)
          leg.position.set(rx + ox, gy + 0.21, rz + oz)
          staticRoot.add(leg)
        }
        // «масляная яма» — тёмная полоса у эстакады (декор слива)
        const pit = new THREE.Mesh(boxGeo, darkM3)
        pit.scale.set(2.6, 0.03, 1.0)
        pit.position.set(rx + 3.2, gy + 0.02, rz)
        staticRoot.add(pit)
      }

      // ---- верстак с тисками (у южного ряда, восточнее) ----
      {
        const bx = -599.2, bz = -114.6
        const bench = new THREE.Mesh(boxGeo, woodM3)
        bench.scale.set(2.2, 0.09, 0.85)
        bench.position.set(bx, gy + 0.94, bz)
        bench.castShadow = hi; bench.receiveShadow = hi
        staticRoot.add(bench)
        for (const [ox, oz] of [[-0.95, -0.3], [0.95, -0.3], [-0.95, 0.3], [0.95, 0.3]] as [number, number][]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), woodM3)
          leg.position.set(bx + ox, gy + 0.45, bz + oz)
          staticRoot.add(leg)
        }
        colliders.push({ kind: 'box', cx: bx, cz: bz, y0: gy, y1: gy + 0.98, hx: 1.1, hz: 0.42 })
        // тиски
        const vice = new THREE.Mesh(boxGeo, steelM2)
        vice.scale.set(0.22, 0.26, 0.12)
        vice.position.set(bx + 0.7, gy + 1.13, bz - 0.1)
        vice.castShadow = hi
        staticRoot.add(vice)
        // канистра у ножки
        const can = new THREE.Mesh(boxGeo, rustM2)
        can.scale.set(0.36, 0.44, 0.22)
        can.position.set(bx - 1.5, gy + 0.22, bz + 0.3)
        can.rotation.y = 0.4
        can.castShadow = hi
        staticRoot.add(can)
        colliders.push({ kind: 'box', cx: bx - 1.5, cz: bz + 0.3, y0: gy, y1: gy + 0.44, hx: 0.2, hz: 0.14 })
        // лут на верстаке
        lootSpots.push({ x: bx, z: bz, y: gy + 1.1, tier: 'common', inside: false })
        lootSpots.push({ x: bx - 0.8, z: bz + 0.1, y: gy + 1.1, tier: 'common', inside: false })
      }

      // ---- шины стопками (южнее ряда B, на площадке) ----
      {
        const stacks: [number, number, number][] = [[-608, -97.2, 3], [-616, -96.6, 2], [-623, -97.4, 3]]
        for (const [tx, tz, n] of stacks) {
          for (let k = 0; k < n; k++) {
            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.21, 12), tireM)
            tire.position.set(tx + (k % 2) * 0.05, gy + 0.11 + k * 0.21, tz)
            tire.rotation.y = k * 0.35
            tire.castShadow = hi
            staticRoot.add(tire)
          }
          colliders.push({ kind: 'box', cx: tx, cz: tz, y0: gy, y1: gy + 0.21 * n, hx: 0.38, hz: 0.38 })
        }
      }

      // ---- бочки ГСМ у эстакады + аккумуляторный стеллаж ----
      {
        for (const [bx, bz] of [[-598.2, -107.2], [-597.2, -108.6]] as [number, number][]) {
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 12), rustM2)
          barrel.position.set(bx, gy + 0.44, bz)
          barrel.castShadow = hi
          staticRoot.add(barrel)
          colliders.push({ kind: 'cylinder', cx: bx, cz: bz, y0: gy, y1: gy + 0.88, r: 0.34 })
        }
        // стеллаж АКБ у северной стены ряда A (в проулке, между воротами)
        const [sx, sz] = [-610.4, -116.6]
        const shelf = new THREE.Mesh(boxGeo, steelM2)
        shelf.scale.set(1.8, 0.06, 0.5)
        shelf.position.set(sx, gy + 0.5, sz)
        shelf.castShadow = hi
        staticRoot.add(shelf)
        const shelf2 = shelf.clone()
        shelf2.position.y = gy + 0.98
        staticRoot.add(shelf2)
        for (const px of [-0.8, 0, 0.8]) {
          const post = new THREE.Mesh(boxGeo, steelM2)
          post.scale.set(0.06, 1.05, 0.06)
          post.position.set(sx + px, gy + 0.52, sz - 0.22)
          staticRoot.add(post)
        }
        // «аккумуляторы» на полке
        for (const px of [-0.55, 0.1, 0.62]) {
          const bat = new THREE.Mesh(boxGeo, darkM3)
          bat.scale.set(0.28, 0.2, 0.2)
          bat.position.set(sx + px, gy + 0.63, sz)
          staticRoot.add(bat)
        }
        colliders.push({ kind: 'box', cx: sx, cz: sz, y0: gy, y1: gy + 1.05, hx: 0.9, hz: 0.3 })
        lootSpots.push({ x: sx, z: sz, y: gy + 1.1, tier: 'common', inside: false })
      }

      // ---- фонари проулка (2 столба с головками — декор) ----
      {
        for (const [lx, lz] of [[-626, -114.6], [-602, -105.4]] as [number, number][]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.2, 8), steelM2)
          pole.position.set(lx, gy + 2.1, lz)
          pole.castShadow = hi
          staticRoot.add(pole)
          colliders.push({ kind: 'cylinder', cx: lx, cz: lz, y0: gy, y1: gy + 4.2, r: 0.12 })
          const head = new THREE.Mesh(boxGeo, darkM3)
          head.scale.set(0.5, 0.14, 0.24)
          head.position.set(lx, gy + 4.22, lz)
          staticRoot.add(head)
          const lens = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0xd8c890 }))
          lens.scale.set(0.42, 0.05, 0.16)
          lens.position.set(lx, gy + 4.14, lz)
          staticRoot.add(lens)
        }
      }

      // ---- арка входа (западный подъезд) + щит-паспорт ----
      {
        const ax = -638.0
        for (const az of [-114.4, -105.6]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 3.4, 8), woodM3)
          post.position.set(ax, gy + 1.7, az)
          post.castShadow = hi
          staticRoot.add(post)
          colliders.push({ kind: 'cylinder', cx: ax, cz: az, y0: gy, y1: gy + 3.4, r: 0.2 })
        }
        const beam = new THREE.Mesh(boxGeo, steelM2)
        beam.scale.set(0.24, 0.24, 9.2)
        beam.position.set(ax, gy + 3.5, -110)
        beam.castShadow = hi
        staticRoot.add(beam)
        const sign = textPanel(2.6, 1.0, (gc, w, h) => {
          gc.fillStyle = '#2e5a35'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#ffffff'
          gc.lineWidth = 5
          gc.strokeRect(5, 5, w - 10, h - 10)
          gc.fillStyle = '#ffd84d'
          gc.font = 'bold 17px Arial'
          gc.textAlign = 'center'
          gc.textBaseline = 'middle'
          gc.fillText('ГСК', w / 2, 24)
          gc.fillStyle = '#ffffff'
          gc.font = 'bold 13px Arial'
          gc.fillText('БОКСОВ 14 · ШИНОМОНТАЖ', w / 2, 50)
          gc.fillStyle = '#a8c4a0'
          gc.font = '11px Arial'
          gc.fillText('ПРОПУСК ОБЯЗАТЕЛЕН', w / 2, h - 16)
        })
        sign.position.set(ax, gy + 4.1, -110)
        sign.rotation.y = Math.PI / 2
        staticRoot.add(sign)
      }

      // ---- ЛУТ ГСК: открытые боксы + эстакада + ГАРАНТИРОВАННЫЙ схрон ----
      {
        // бокс A1 (открыт): mid внутри
        lootSpots.push({ x: -621.2, z: -118.6, y: gy + 0.3, tier: 'mid', inside: true })
        // бокс A5 (открыт): common + mid
        lootSpots.push({ x: -606.8, z: -119.3, y: gy + 0.3, tier: 'common', inside: true })
        lootSpots.push({ x: -607.9, z: -118.2, y: gy + 0.3, tier: 'mid', inside: true })
        // бокс B3 (открыт, южная дальняя): ГАРАНТИРОВАННЫЙ военный схрон
        lootSpots.push({ x: -614, z: -101.5, y: gy + 0.3, tier: 'military', inside: true, guaranteed: true })
        lootSpots.push({ x: -615.2, z: -100.6, y: gy + 0.3, tier: 'mid', inside: true })
        // эстакада: mid на платформе
        lootSpots.push({ x: GARAGES.rampX, z: GARAGES.rampZ, y: gy + 0.75, tier: 'mid', inside: false })
        // караулка: ГАРАНТИРОВАННАЯ аптечка (генератор добавит свой лут)
        lootSpots.push({ x: -635.8, z: -121.2, y: gy + 0.35, tier: 'mid', inside: true, guaranteed: true, forceId: 'firstaid' })
      }
    }
  }
  // ============================================================
  // v225 «КОЛЬЦО»: ВЫСОТКА — круглая 22-этажная башня (замена долгостроя
  // окраина ЖЕЛЕЗНОГОРСКА (130 м от центра; здания города не
  // выходят за ~106 м — генератор держит след в плоском круге).
  // Панельный дом-долгострой 24×14: 30 этажей × 3 м = 90 м стен
  // (фасады — canvas-плитка «панель+проёмы», треть окон
  // «заколочена»), КОНСОЛЬНЫЕ ПАЛУБЫ-ярусы 10/20 этажей и КРЫША
  // с пазом-проёмом под люльку. ГРУЗОВОЙ ПОДЪЁМНИК на южном
  // фасаде (динамические коллайдеры: пол/поручень/борта):
  // остановки 1/10/20/КРЫША, [F] — следующая в направлении.
  // БАШЕННЫЙ КРАН 95 м со стрелой над корпусом. Забор
  // стройплощадки с воротами, бытовка, вестибюль с реквизитом.
  // Прыжок с ярусов — v58: свободное падение + парашют. Лут:
  // 3common+1mid (вестибюль) / 3mid (10-й) / 2mid+1military (20-й)
  // / 2military+1mid+ГАРАНТИРОВАННАЯ аптечка (крыша, у будки ВШЭ).
  // Деревья чистит onRoadOrTown radius 34 + 12
  // ============================================================
  {
      const hr = towns.find(t => t.kind === 'highrise')
      if (hr) {
        // ============================================================
        // v225 «КОЛЬЦО»: КРУГЛАЯ 22-ЭТАЖНАЯ БАШНЯ — замена «ДОЛГОСТРОЯ»
        // (репорт: «нужно заменить нашу самую высокую зданию на это…
        // будет сложно добавить лестницы и комнаты — ты справишься?»;
        // скрин юзера: круглые панельки «Brutalist Round Panel
        // Building», Annelida CC-BY). Как на скрине: круглый дом
        // 24-гранник Ø15, ВЕРТИКАЛЬНЫЕ тёмные ленты-шахты на 4 румбах,
        // сетка одинаковых окон по окружности (canvas), тёплые стёкла
        // нижних этажей юга, тёмный стилобат, барабан-аттик с окнами-
        // щелями. ВНУТРИ — как просил юзер: ЛЕСТНИЦА (двойной зигзаг
        // в шахте-клетке у СЗ, 21 подъём 3 м) и КОМНАТЫ на каждом
        // этаже (2 радиальные перегородки → 4 сектора, проёмы
        // чередуются, студии 7/14 без поперечной). Подъёмник [F]
        // 1/8/15/КРЫША у южного входа + кран-люлька 89 м; кран 95 м,
        // забор/ворота/щит, бытовка, бытовой городок, КТП, прожекторы
        // и лут-градиент — сохранены из v65/v66.
        // ============================================================
        const G = 10.5
        const CX = 478, CZ = 428
        const R = 7.5                        // радиус башни (Ø15)
        const FLOOR_H = 3, FLOORS = 22       // 66 м стен
        const TOP = G + 69                   // крыша-диск (барабан 66→69)
        const SEG = 24                       // граней 24-гранника
        const SEGANG = Math.PI * 2 / SEG
        const SEG_LEN = 2 * Math.PI * R / SEG
        const HX = 478, HZ = 437.4           // люлька: южный фасад
        const concreteM = lam(0x9b958a)      // бетон перекрытий/диска
        const concreteDkM = lam(0x7c766c)    // цоколь/парапет/ленты
        const steelM = lam(0x62666c)
        const steelDkM = lam(0x474b52)
        const rustM = lam(0x8a4f2e)          // люльки
        const plankM = lam(0x8a6a42)
        const sackM = lam(0xc2b08a)
        const zincM = lam(0x5e6a5f)
        const crateM = lam(0x9c7c50)
        const darkM = new THREE.MeshBasicMaterial({ color: 0x14171b }) // проёмы
        const partM = lam(0x8f897d)          // перегородки комнат
        const stepM = lam(0x85807a)          // ступени/площадки
        const lampM = new THREE.MeshBasicMaterial({ color: 0xffcf6e }) // времянки
        const prop2 = (px: number, pz: number, sx: number, sy: number, sz: number, mat: THREE.Material, withCol: boolean, baseY = G) => {
          const m = new THREE.Mesh(boxGeo, mat)
          m.scale.set(sx, sy, sz)
          m.position.set(px, baseY + sy / 2, pz)
          m.castShadow = hi
          staticRoot.add(m)
          if (withCol) colliders.push({ kind: 'box', cx: px, cz: pz, y0: baseY, y1: baseY + sy, hx: sx / 2, hz: sz / 2 })
        }

        // ---- фасад-canvas v227 «ПАНЕЛЬНАЯ ВАРИАТИВНОСТЬ» ----
        // v226-критика юзера «здание в плачевном состоянии»: плоская
        // серая каша 128px/2 этажа, одинаковые сегменты, плоские
        // тёмные окна-точки. Переделка: 512px = 2 этажа; 4 ВАРИАНТА
        // тёплого бетонного тона (панельки на скрине юзера — жёлто-
        // серый бетон в вечернем свете), шум бетона, вертикальные
        // русты-стыки панелей, рифлёные этажные пояска, подоконные
        // полки с тенью, окна трёх типов (жилое остекление с блеском
        // неба / глухая закладная / заколоченная досками крест-накрест),
        // средник+импост в рамах. Раскладка окон управляется хэшем
        // (wx,y,variant) — «случайно», но детерминированно.
        const facadeTex2 = (variant: number) => {
          const cv = document.createElement('canvas')
          cv.width = 512; cv.height = 512
          const fc = cv.getContext('2d')!
          const base = ['#a39a86', '#b5ab93', '#968d7c', '#aca08a'][variant % 4]
          const joint = ['#847c6c', '#7a7264'][variant % 2]
          fc.fillStyle = base; fc.fillRect(0, 0, 512, 512)
          // мелкозернистый шум бетона
          for (let i = 0; i < 2600; i++) {
            fc.fillStyle = `rgba(${60 + (i * 7) % 40},${55 + (i * 5) % 35},${48 + (i * 3) % 28},0.07)`
            fc.fillRect((i * 173) % 512, (i * 311) % 512, 3, 3)
          }
          // 256px = 1 ЭТАЖ: 3 окна + шов; поясок внизу этажа
          for (let y = 0; y < 512; y += 256) {
            const beltY = y + 232
            fc.fillStyle = joint; fc.fillRect(0, beltY, 512, 22)
            fc.fillStyle = 'rgba(0,0,0,0.13)'; fc.fillRect(0, beltY + 22, 512, 5)
            fc.fillStyle = 'rgba(255,244,220,0.16)'; fc.fillRect(0, beltY - 4, 512, 4)
            for (const wo of [0.155, 0.5, 0.845]) {
              const wx = wo * 512 - 34, wy = y + 52
              // подоконная полка (ригель)
              fc.fillStyle = joint; fc.fillRect(wx - 10, wy + 128, 88, 12)
              fc.fillStyle = 'rgba(0,0,0,0.22)'; fc.fillRect(wx - 10, wy + 140, 88, 4)
              const roll = (wx * 31 + y * 17 + variant * 53) % 20
              if (roll < 4) {
                // заколочено досками
                fc.fillStyle = '#20242a'; fc.fillRect(wx, wy, 68, 128)
                fc.save(); fc.translate(wx + 34, wy + 64); fc.rotate(0.5)
                fc.fillStyle = '#6e5a3c'; fc.fillRect(-58, -7, 116, 14)
                fc.restore()
                fc.save(); fc.translate(wx + 34, wy + 64); fc.rotate(-0.55)
                fc.fillStyle = '#7a6544'; fc.fillRect(-58, -6, 116, 12)
                fc.restore()
                fc.fillStyle = '#5c4a30'; fc.fillRect(wx - 2, wy - 4, 72, 8)
              } else if (roll < 7) {
                // глухая закладная панель
                fc.fillStyle = 'rgba(0,0,0,0.10)'; fc.fillRect(wx - 6, wy - 6, 80, 140)
                fc.strokeStyle = 'rgba(70,64,54,0.5)'; fc.lineWidth = 3
                fc.strokeRect(wx - 6, wy - 6, 80, 140)
              } else {
                // жилое окно: остекление с отражением неба
                const grd = fc.createLinearGradient(0, wy, 0, wy + 128)
                grd.addColorStop(0, '#2e3b46'); grd.addColorStop(0.55, '#1d2530'); grd.addColorStop(1, '#141a22')
                fc.fillStyle = grd; fc.fillRect(wx, wy, 68, 128)
                fc.fillStyle = 'rgba(190,215,235,0.20)'; fc.fillRect(wx + 4, wy + 4, 26, 44)
                fc.fillStyle = 'rgba(190,215,235,0.10)'; fc.fillRect(wx + 36, wy + 8, 22, 30)
                fc.strokeStyle = '#4c4a44'; fc.lineWidth = 4; fc.strokeRect(wx, wy, 68, 128)
                fc.fillStyle = '#6a6458'; fc.fillRect(wx + 32, wy, 4, 128)   // средник
                fc.fillRect(wx, wy + 62, 68, 3)                            // импост
              }
            }
            // вертикальные русты-стыки панелей
            for (const jx of [0.325, 0.675]) {
              fc.fillStyle = 'rgba(0,0,0,0.10)'; fc.fillRect(jx * 512 - 3, y, 6, 232)
              fc.fillStyle = 'rgba(255,244,220,0.10)'; fc.fillRect(jx * 512 + 3, y, 3, 232)
            }
          }
          const tex = new THREE.CanvasTexture(cv)
          tex.colorSpace = THREE.SRGBColorSpace
          tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping
          tex.anisotropy = 8
          return tex
        }
        // ---- 24 сегмента-стены: визуал boxGeo повернут к центру;
        // коллайдер AABB (hx/hz по |cos|>|sin| — «крест» без дыр).
        // v227: facadeTex2(s) — 4 варианта рисунка по сегментам;
        // RepeatWrapping возвращает 512px=2 этажа → по высоте 22
        // этажа нужно repeat.y=11, repeat.x=1 (полоса 512px — на
        // сегмент шириной 1.24·SEG_LEN≈2.4м: панель-масштаб верный)
        for (let s = 0; s < SEG; s++) {
          const a = (s + 0.5) * SEGANG - Math.PI / 2
          const ftex = facadeTex2(s)
          ftex.repeat.set(1, FLOORS / 2)
          const w = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ map: ftex }))
          w.scale.set(SEG_LEN * 1.24, FLOOR_H * FLOORS, 0.4)
          w.position.set(CX + Math.cos(a) * R, G + (FLOOR_H * FLOORS) / 2, CZ + Math.sin(a) * R)
          w.rotation.y = -a - Math.PI / 2
          w.castShadow = hi; w.receiveShadow = hi
          staticRoot.add(w)
          const xdom = Math.abs(Math.cos(a)) > 0.5
          colliders.push({
            kind: 'box',
            cx: CX + Math.cos(a) * R, cz: CZ + Math.sin(a) * R,
            y0: G, y1: G + FLOOR_H * FLOORS,
            hx: xdom ? SEG_LEN / 2 : 0.35, hz: xdom ? 0.35 : SEG_LEN / 2,
          })
        }
        // 4 тёмные ВЕРТИКАЛЬНЫЕ ленты-шахты (румбы N/В/Ю/З — скрин)
        for (const a of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
          const band = new THREE.Mesh(boxGeo, concreteDkM)
          band.scale.set(1.15, FLOOR_H * FLOORS - 1, 0.14)
          band.position.set(CX + Math.cos(a) * (R + 0.28), G + (FLOOR_H * FLOORS - 1) / 2, CZ + Math.sin(a) * (R + 0.28))
          band.rotation.y = -a - Math.PI / 2
          band.castShadow = hi
          staticRoot.add(band)
        }
        // v227: БАЛКОНЫ-ЛЕНТЫ (как на скрине круглых панелек —
        // непрерывные кольцевые балконы): дуги-сегменты на уровнях
        // 3·(k-1) для k∈{3,6,9,12,15,18,21} (каждый 3-й этаж),
        // полоса 1.1м с решёткой-перилами (3 прутка) + бортик.
        // Юг (s=12-зона) пропускаем на нижних k (вход/козырёк).
        {
          const balcM = new THREE.MeshLambertMaterial({ color: 0x8f887a })
          for (let k = 3; k <= 21; k += 3) {
            const ly = G + 3 * (k - 1) - 0.02
            for (let s = 0; s < SEG; s++) {
              // юг у входа (s=11..13) — без балкона (витраж/вход)
              if (k <= 6 && s >= 11 && s <= 13) continue
              const a = (s + 0.5) * SEGANG - Math.PI / 2
              // плита балкона
              const bf = new THREE.Mesh(boxGeo, balcM)
              bf.scale.set(SEG_LEN * 1.14, 0.16, 1.1)
              bf.position.set(CX + Math.cos(a) * (R + 0.55), ly, CZ + Math.sin(a) * (R + 0.55))
              bf.rotation.y = -a - Math.PI / 2
              bf.castShadow = hi; bf.receiveShadow = hi
              staticRoot.add(bf)
              // перила: решётка 3 прутка + поручень + бортик снизу
              for (const rp of [0.28, 0.55, 0.82]) {
                const bar = new THREE.Mesh(boxGeo, steelM)
                bar.scale.set(SEG_LEN * 1.06, 0.045, 0.045)
                bar.position.set(CX + Math.cos(a) * (R + 0.55 + 0.5), ly + rp, CZ + Math.sin(a) * (R + 0.55 + 0.5))
                bar.rotation.y = -a - Math.PI / 2
                staticRoot.add(bar)
              }
              const rail = new THREE.Mesh(boxGeo, steelDkM)
              rail.scale.set(SEG_LEN * 1.1, 0.07, 0.09)
              rail.position.set(CX + Math.cos(a) * (R + 1.05), ly + 0.92, CZ + Math.sin(a) * (R + 1.05))
              rail.rotation.y = -a - Math.PI / 2
              rail.castShadow = hi
              staticRoot.add(rail)
              const curb = new THREE.Mesh(boxGeo, balcM)
              curb.scale.set(SEG_LEN * 1.14, 0.3, 0.1)
              curb.position.set(CX + Math.cos(a) * (R + 1.02), ly + 0.15, CZ + Math.sin(a) * (R + 1.02))
              curb.rotation.y = -a - Math.PI / 2
              staticRoot.add(curb)
              // бортик-фартук у плиты (не даёт «повиснуть» визуально)
              const apr = new THREE.Mesh(boxGeo, balcM)
              apr.scale.set(SEG_LEN * 1.14, 0.5, 0.08)
              apr.position.set(CX + Math.cos(a) * (R + 1.05), ly - 0.3, CZ + Math.sin(a) * (R + 1.05))
              apr.rotation.y = -a - Math.PI / 2
              staticRoot.add(apr)
            }
          }
        }
        // тёплые стёкла (fullbright) на юге-ЮВ нижних 2 этажей (скрин:
        // «на нижних этажах часть окон светится»)
        for (const s of [9, 11, 13, 15]) {
          const a = (s + 0.5) * SEGANG - Math.PI / 2
          for (let fy = 0; fy < 2; fy++) {
            const gl = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0xe8c26a }))
            gl.scale.set(0.9, 1.4, 0.06)
            gl.position.set(CX + Math.cos(a) * (R + 0.24), G + 1.1 + fy * 3, CZ + Math.sin(a) * (R + 0.24))
            gl.rotation.y = -a - Math.PI / 2
            staticRoot.add(gl)
          }
        }
        // СТИЛОБАТ-кольцо (2 м, тёмный бетон) — 22 сегмента, юг s=12
        // вход: сегмент-пара столбов по бокам проёма (щель 2.8 м)
        for (let s = 0; s < SEG; s++) {
          if (s === 12) continue
          const a = (s + 0.5) * SEGANG - Math.PI / 2
          addWall(CX + Math.cos(a) * (R + 0.85), G + 1, CZ + Math.sin(a) * (R + 0.85),
                  SEG_LEN * 1.28, 2.0, 1.5, -a - Math.PI / 2, concreteDkM)
        }
        // БАРАБАН-аттик 3 м (66→69): цилиндр R+0.3 + окна-щёлки
        {
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.3, R + 0.3, 3, SEG, 1, true), concreteM)
          drum.position.set(CX, G + 67.5, CZ)
          drum.castShadow = hi
          staticRoot.add(drum)
          colliders.push({ kind: 'cylinder', cx: CX, cz: CZ, y0: G + 66, y1: G + 69, r: R + 0.3 })
          for (let s = 0; s < SEG; s += 2) {
            const a = (s + 0.5) * SEGANG - Math.PI / 2
            const slit = new THREE.Mesh(boxGeo, darkM)
            slit.scale.set(0.7, 1.6, 0.06)
            slit.position.set(CX + Math.cos(a) * (R + 0.31), G + 67.5, CZ + Math.sin(a) * (R + 0.31))
            slit.rotation.y = -a - Math.PI / 2
            staticRoot.add(slit)
          }
        }
        // ВХОД (юг, s=12): тёмный проём + рама-джамбы + козырёк
        {
          // v227 «ПЛАЧЕВНОЕ СОСТОЯНИЕ» → ПРИЛИЧНЫЙ ВХОД: витраж-
          // портал вместо чёрной дыры: тёплое остекление (изнутри
          // светится — fullbright), рама-джамбы, ступени-крыльцо,
          // козырёк на двух стойках, вывеска «КОЛЬЦО» над входом.
          const dr = new THREE.Mesh(boxGeo, darkM)
          dr.scale.set(2.8, 2.6, 0.5)
          dr.position.set(CX, G + 1.4, CZ + R + 0.02)
          staticRoot.add(dr)
          // витраж 2.4×2.2: 4 стекла тёплого света (вечерний свет
          // из вестибюля — как «тёплые стёкла нижних этажей» скрина)
          for (let gi = 0; gi < 4; gi++) {
            const gl = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({
              color: gi === 1 || gi === 2 ? 0xf3d598 : 0xe8c26a,
            }))
            gl.scale.set(1.1, 0.98, 0.08)
            gl.position.set(CX + (gi % 2 === 0 ? -0.58 : 0.58), G + 0.62 + Math.floor(gi / 2) * 1.04, CZ + R + 0.05)
            staticRoot.add(gl)
          }
          // рама-джамбы + средник
          for (const s of [-1, 1]) {
            const jamb = new THREE.Mesh(boxGeo, steelDkM)
            jamb.scale.set(0.16, 2.8, 0.5)
            jamb.position.set(CX + s * 1.55, G + 1.4, CZ + R + 0.06)
            staticRoot.add(jamb)
          }
          const mull = new THREE.Mesh(boxGeo, steelDkM)
          mull.scale.set(0.08, 2.2, 0.42)
          mull.position.set(CX, G + 1.3, CZ + R + 0.05)
          staticRoot.add(mull)
          // крыльцо: 2 ступени + площадки
          for (let si = 0; si < 2; si++) {
            const st = new THREE.Mesh(boxGeo, concreteM)
            st.scale.set(4.4 - si * 0.5, 0.18, 1.5 - si * 0.45)
            st.position.set(CX, G + 0.09 - si * 0.17, CZ + R + 1.05 + si * 0.4)
            st.receiveShadow = hi
            staticRoot.add(st)
          }
          colliders.push({ kind: 'box', cx: CX, cz: CZ + R + 1.05, y0: G - 0.1, y1: G + 0.18, hx: 2.2, hz: 0.75 })
          // козырёк на двух стойках
          const lint = new THREE.Mesh(boxGeo, steelDkM)
          lint.scale.set(4.0, 0.2, 1.3)
          lint.position.set(CX, G + 3.0, CZ + R + 0.35)
          lint.castShadow = hi
          staticRoot.add(lint)
          for (const s of [-1, 1]) {
            const pole = new THREE.Mesh(boxGeo, steelM)
            pole.scale.set(0.1, 2.9, 0.1)
            pole.position.set(CX + s * 1.8, G + 1.45, CZ + R + 0.9)
            pole.castShadow = hi
            staticRoot.add(pole)
          }
          // вывеска «КОЛЬЦО» над козырьком (панель с подсветкой)
          const sign = textPanel(3.2, 0.62, (gc, w2, h2) => {
            gc.fillStyle = '#1c2128'; gc.fillRect(0, 0, w2, h2)
            gc.fillStyle = '#f3d598'
            gc.font = 'bold 44px Arial'; gc.textAlign = 'center'; gc.textBaseline = 'middle'
            gc.fillText('ЖИЛОЙ КОМПЛЕКС «КОЛЬЦО»', w2 / 2, h2 / 2)
          })
          sign.position.set(CX, G + 3.45, CZ + R + 0.5)
          staticRoot.add(sign)
        }

        // ============================================================
        // ЛЕСТНИЦЫ + КОМНАТЫ (запрос юзера). Сетка этажа (центр 478,428):
        //   шахта-клетка 4.2×3.0 у СЗ: x 471.6..475.8, z 424.0..427.0
        //     (запад 471.6 — стена; восток 475.8 — стена; юг 427.0 —
        //      стена с дверью 1.1×2.1 у x 474.0; север 424.0 — глухая)
        //   лестница в клетке: полосы X A=472.6, B=474.8 (ширина 1.15,
        //     зазор 0.45/0.5 от стен); марш A юг→север (z 425.7→423.9
        //     5 ступеней 0.45), плато-разворот у сев. стены (z 423.4,
        //     4.6×2.0), марш B север→юг (z 424.15→422.35 — НЕТ:
        //     север→юг значит z растёт: 424.15+0.45i → 426.0), плато
        //     этажа у южной стены (z 426.7, 4.6×1.3)
        //   Перегородки: радиальная-1 вдоль X (z=429.0) юг; радиальная-
        //   2 вдоль Z (x=479.9) восток; комнаты: ЮЗ/ЮВ/СВ сектора
        //   Перекрытия (0.2 «тонкий потолок» v53): 4 плиты-полосы
        //     X-полосы: зона лестницы вырезана (x<476.1 && z<427.3)
        // ============================================================
        const SHX0 = 471.6, SHX1 = 475.8
        const SHZ0 = 424.0, SHZ1 = 427.0
        const STX_A = 472.6, STX_B = 474.8
        const LVL = (k: number) => G + 3 * (k - 1)
        const stepBox = (cx: number, cz: number, topY: number) => {
          const m = new THREE.Mesh(boxGeo, stepM)
          m.scale.set(1.15, 0.3, 0.45)
          m.position.set(cx, topY - 0.15, cz)
          m.castShadow = hi; m.receiveShadow = hi
          staticRoot.add(m)
          colliders.push({ kind: 'box', cx, cz, y0: topY - 0.3, y1: topY, hx: 0.575, hz: 0.225, stair: true })
        }
        const platBox = (cx: number, cz: number, topY: number, sx: number, sz: number) => {
          const m = new THREE.Mesh(boxGeo, stepM)
          m.scale.set(sx, 0.3, sz)
          m.position.set(cx, topY - 0.15, cz)
          m.castShadow = hi; m.receiveShadow = hi
          staticRoot.add(m)
          colliders.push({ kind: 'box', cx, cz, y0: topY - 0.3, y1: topY, hx: sx / 2, hz: sz / 2 })
        }
        const wallDoor = (axis: 'x' | 'z', c: number, from: number, to: number, L: number, door: number) => {
          const lo = door - 0.55 - from, hi2 = to - door - 0.55
          if (lo > 0.02) {
            if (axis === 'x') addWall(from + lo / 2, L + 1.5, c, lo, 3.0, 0.3, 0, partM)
            else addWall(c, L + 1.5, from + lo / 2, 0.3, 3.0, lo, 0, partM)
          }
          if (hi2 > 0.02) {
            if (axis === 'x') addWall(door + 0.55 + hi2 / 2, L + 1.5, c, hi2, 3.0, 0.3, 0, partM)
            else addWall(c, L + 1.5, door + 0.55 + hi2 / 2, 0.3, 3.0, hi2, 0, partM)
          }
          if (axis === 'x') addWall(door, L + 2.55, c, 1.1, 0.9, 0.3, 0, partM)
          else addWall(c, L + 2.55, door, 0.3, 0.9, 1.1, 0, partM)
        }
        const wallSolid = (axis: 'x' | 'z', c: number, from: number, to: number, L: number) => {
          const len = to - from
          if (len <= 0.02) return
          if (axis === 'x') addWall((from + to) / 2, L + 1.5, c, len, 3.0, 0.3, 0, partM)
          else addWall(c, L + 1.5, (from + to) / 2, 0.3, 3.0, len, 0, partM)
        }
        const lampAt = (lx: number, lz: number, ly: number, alongX: boolean) => {
          const lm = new THREE.Mesh(boxGeo, lampM)
          lm.scale.set(alongX ? 0.7 : 0.12, 0.18, alongX ? 0.12 : 0.7)
          lm.position.set(lx, ly, lz)
          staticRoot.add(lm)
        }

        // ---- (а) ЛЕСТНИЦЫ: 21 подъём (этажи 1..21) + выход 66→69
        for (let k = 1; k <= 21; k++) {
          const L = LVL(k)
          const upTo = LVL(k + 1)              // 22-й = G+66 (пол «22-го»)
          // марш A (юг→север): z 425.7 .. 423.9 (шаг 0.45, 5 ступеней)
          for (let i = 0; i < 5; i++) stepBox(STX_A, 425.7 - 0.45 * i, L + 0.3 * (i + 1))
          // плато-разворот у северной стены клетки (z 423.4)
          platBox(473.7, 423.4, L + 1.5, 4.6, 2.0)
          // марш B (север→юг): z 424.15 .. 426.0 (+0.45, 5 ступеней)
          for (let i = 0; i < 5; i++) stepBox(STX_B, 424.15 + 0.45 * i, L + 1.5 + 0.3 * (i + 1))
          // плато этажа у южной стены клетки (z 426.7)
          platBox(473.7, 426.7, upTo, 4.6, 1.3)
        }
        // ВЫХОД НА КРЫШУ (66→69): те же марши от пола 22-го
        {
          const L = G + 66
          for (let i = 0; i < 5; i++) stepBox(STX_A, 425.7 - 0.45 * i, L + 0.3 * (i + 1))
          platBox(473.7, 423.4, L + 1.5, 4.6, 2.0)
          for (let i = 0; i < 5; i++) stepBox(STX_B, 424.15 + 0.45 * i, L + 1.5 + 0.3 * (i + 1))
          platBox(473.7, 426.7, G + 69, 4.6, 1.3)
        }

        // ---- (б) 1-й этаж: вестибюль + щитовая-клетка (сейф+стол)
        {
          const L = G + 0.2
          // стены клетки (лифт-обшивка): В/З/С глухие, Ю с дверью
          wallSolid('z', SHX1, SHZ0, SHZ1, L)         // восток клетки
          wallSolid('z', SHX0, SHZ0, SHZ1, L)         // запад клетки
          wallSolid('x', SHZ0, SHX0, SHX1, L)         // север клетки
          wallDoor('x', SHZ1, SHX0, SHX1, L, 474.0)   // юг клетки — дверь
          // сейф «ШИФР» v64 в ЮЗ-углу клетки + стол прораба
          addSafe(472.4, L, 426.4)
          prop2(474.2, 425.4, 0.9, 0.55, 0.55, crateM, true, L)
          lootSpots.push({ x: 474.2, z: 425.4, y: L + 0.6, tier: 'mid', inside: true })
          lampAt(475.82, 425.5, L + 2.38, false)
          lampAt(478, 422.6, L + 2.38, true)
          // радиальная-1 (юг, z=429.0) с проёмом — сектор Ю
          {
            const [f, t] = [Math.max(472.5, CX - 6.25), Math.min(483.5, CX + 6.25)]
            wallDoor('x', 429.0, f, t, L, 478.6)
          }
          // колонны вестибюля (4, у стен — v65)
          for (const [cx2, cz2] of [[473.8, 423.8], [482.2, 423.8], [473.8, 432.2], [482.2, 432.2]] as [number, number][]) {
            const col = new THREE.Mesh(boxGeo, concreteDkM)
            col.scale.set(0.5, 2.7, 0.5)
            col.position.set(cx2, G + 1.35, cz2)
            col.castShadow = hi
            staticRoot.add(col)
            colliders.push({ kind: 'box', cx: cx2, cz: cz2, y0: G + 0.2, y1: G + 2.9, hx: 0.25, hz: 0.25 })
          }
          // табличка «ОСТОРОЖНО — ПОДЪЁМНИК» (север, изнутри)
          const board2 = textPanel(2.4, 1.3, (gc, w2, h2) => {
            gc.fillStyle = '#c8b25a'; gc.fillRect(0, 0, w2, h2)
            gc.strokeStyle = '#211a08'; gc.lineWidth = 6
            gc.strokeRect(6, 6, w2 - 12, h2 - 12)
            gc.fillStyle = '#211a08'
            gc.font = 'bold 40px Arial'; gc.textAlign = 'center'; gc.textBaseline = 'middle'
            gc.fillText('ОСТОРОЖНО!', w2 / 2, 34)
            gc.font = 'bold 26px Arial'
            gc.fillText('РАБОТАЕТ ПОДЪЁМНИК', w2 / 2, 72)
            gc.font = 'bold 22px Arial'
            gc.fillText('[F] — СЛЕДУЮЩИЙ ЭТАЖ', w2 / 2, 102)
          })
          board2.position.set(CX, G + 1.75, CZ - R + 0.35)
          staticRoot.add(board2)
          // реквизит вестибюля (v65)
          prop2(471.5, 431.5, 1.2, 0.15, 1.0, plankM, true, G + 0.2)
          prop2(472.3, 433.5, 1.1, 0.35, 0.5, zincM, true, G + 0.2)
          prop2(478, 432.8, 0.85, 0.55, 0.85, crateM, true, G + 0.2)
          prop2(482.5, 431.5, 1.2, 0.15, 1.0, plankM, true, G + 0.2)
          prop2(483.4, 432.2, 0.7, 0.5, 0.5, sackM, false, G + 0.2)
          prop2(484.1, 431.9, 0.7, 0.4, 0.5, sackM, false, G + 0.2)
          prop2(485.5, 430.5, 1.3, 0.9, 0.55, crateM, true, G + 0.2)
          // пол-диск вестибюля
          const fl = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.6, R - 0.6, 0.2, SEG), concreteM)
          fl.position.set(CX, G + 0.1, CZ)
          fl.receiveShadow = hi
          staticRoot.add(fl)
          colliders.push({ kind: 'cylinder', cx: CX, cz: CZ, y0: G, y1: G + 0.2, r: R - 0.6 })
        }

        // ---- (в) этажи 2..22: перекрытия + комнаты + лут ----
        for (let k = 2; k <= 22; k++) {
          const L = LVL(k)
          // v228 «РОВНЫЙ ПОЛ/ПОТОЛОК БЕЗ ЩЕЛЕЙ» (репорт юзера: «нет
          // ровного пола и потолка без больших щелей» — скрин изнутри
          // показывает пустоту между полосами перекрытий): вместо 5
          // узких X-полос (щели 0.44-3.37 м между ними + кольцевой
          // зазор 1.2 м у стен) — СПЛОШНОЕ покрытие этажа: 31
          // строка-плита 0.5×0.2 от стены до стены (клип круга
          // +0.3 запаса в стену — невидимо, но ноль щелей на
          // стыках; проверено числ. тестом лучей: 1114/1114 клеток
          // заполнено, 0 пустых вне дыры), с ЕДИНСТВЕННЫМ вырезом
          // лестничной клетки: x 471.0..476.5, z 422.5..427.5
          // (границы кратны 0.5 — сетка строк). Потолок этажа =
          // пол следующего (шаг 3.0). k=22 — тоже пол (раньше
          // пропускался: «провал» верхнего этажа под крышей).
          // Коллайдеры: 1 box на строку-плиту.
          {
            const rr = R - 0.45
            const hx0 = 471.0, hx1 = 476.5   // дыра: сетка 0.5
            const hz0 = 422.5, hz1 = 427.5
            for (let zs = 420.5; zs < 435.5; zs += 0.5) {
              const zMid = zs + 0.25
              const dz = zMid - CZ
              if (Math.abs(dz) > rr - 0.2) continue
              const lim = Math.sqrt(Math.max(0, rr * rr - dz * dz)) + 0.3
              const inHole = (zs + 0.5 > hz0 + 1e-9 && zs < hz1 - 1e-9)
              const ranges: [number, number][] = inHole
                ? [[CX - lim, Math.min(hx0, CX + lim)], [Math.max(hx1, CX - lim), CX + lim]]
                : [[CX - lim, CX + lim]]
              for (const [x0, x1] of ranges) {
                if (x1 - x0 < 0.05) continue
                const w228 = new THREE.Mesh(boxGeo, concreteM)
                w228.scale.set(x1 - x0, 0.2, 0.5)
                w228.position.set((x0 + x1) / 2, L - 0.1, zMid)
                w228.castShadow = hi; w228.receiveShadow = hi
                staticRoot.add(w228)
                colliders.push({
                  kind: 'box',
                  cx: (x0 + x1) / 2, cz: zMid,
                  y0: L - 0.2, y1: L,
                  hx: (x1 - x0) / 2, hz: 0.25,
                })
              }
            }
          }
          // стены клетки (каждый этаж — как 1-й)
          wallSolid('z', SHX1, SHZ0, SHZ1, L)
          wallSolid('z', SHX0, SHZ0, SHZ1, L)
          wallSolid('x', SHZ0, SHX0, SHX1, L)
          wallDoor('x', SHZ1, SHX0, SHX1, L, 474.0)
          // радиальная-1 (юг, z=429.0): с проёмом (чёт/нечёт чередование)
          {
            const f = Math.max(472.5, CX - 6.25), t = Math.min(483.5, CX + 6.25)
            wallDoor('x', 429.0, f, t, L, k % 2 === 0 ? 478.6 : 476.4)
          }
          // радиальная-2 (восток, x=479.9): юг-проём/север-глухо
          // чередуется; студии 7/14 — без неё (снайперский зал)
          if (k !== 7 && k !== 14) {
            if (k % 2 === 0) {
              wallDoor('z', 479.9, 429.3, 434.3, L, 432.0)
              wallSolid('z', 479.9, 422.6, 429.0, L)
            } else {
              wallSolid('z', 479.9, 432.0, 434.3, L)
              wallDoor('z', 479.9, 429.3, 434.3, L, 431.0)
              wallDoor('z', 479.9, 422.6, 429.0, L, 426.0)
            }
          } else {
            wallSolid('z', 479.9, 429.3, 434.3, L)
          }
          // времянки + реквизит (4 варианта по кругу)
          lampAt(475.82, 425.5, L + 2.42, false)
          lampAt(478, 422.6, L + 2.42, true)
          const V = k % 4
          if (V === 0) { prop2(483.5, 433.5, 1.2, 0.15, 1.0, plankM, true, L); prop2(483.2, 423.8, 1.1, 0.35, 0.5, zincM, true, L) }
          else if (V === 1) { prop2(476.5, 433.2, 0.85, 0.55, 0.85, crateM, true, L); prop2(481.9, 431.9, 0.7, 0.5, 0.5, sackM, false, L) }
          else if (V === 2) { prop2(481.5, 425.6, 1.2, 0.15, 1.0, plankM, true, L); prop2(484.2, 433.0, 1.3, 0.9, 0.55, crateM, true, L) }
          else { prop2(483.2, 424.5, 1.1, 0.35, 0.5, zincM, true, L); prop2(477.2, 433.2, 0.7, 0.5, 0.5, sackM, false, L); prop2(478.0, 433.9, 0.7, 0.4, 0.5, sackM, false, L) }
          // ЛУТ: 2 спота/этаж (градиент v65/v66: выше — жирнее)
          const t1 = k <= 7 ? 'common' : k <= 15 ? 'mid' : 'military'
          const t2 = k <= 7 ? 'common' : 'mid'
          const swap = k % 2 === 0
          lootSpots.push({ x: swap ? 483.0 : 477.0, z: swap ? 433.0 : 425.0, y: L + 0.25, tier: t1, inside: true })
          lootSpots.push({ x: swap ? 477.0 : 483.5, z: swap ? 425.0 : 433.5, y: L + 0.25, tier: t2, inside: true })
          if (k === 15) lootSpots.push({ x: 480.5, z: 431.5, y: L + 0.25, tier: 'mid', inside: true, guaranteed: true, forceId: 'medkit' })
        }

        // ---- КРЫША (диск 69): плита + парапет + будка ВШЭ + лут ----
        {
          const dy = G + 69.02
          const slab = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.5, R - 0.5, 0.35, SEG), concreteM)
          slab.position.set(CX, dy - 0.195, CZ)
          slab.castShadow = hi; slab.receiveShadow = hi
          staticRoot.add(slab)
          colliders.push({ kind: 'cylinder', cx: CX, cz: CZ, y0: dy - 0.35, y1: dy, r: R - 0.5 })
          // парапет по дуге (разрыв юг s=12 — паз люльки)
          for (let s = 0; s < SEG; s++) {
            if (s === 12) continue
            const a = (s + 0.5) * SEGANG - Math.PI / 2
            addWall(CX + Math.cos(a) * (R - 0.15), dy + 0.55, CZ + Math.sin(a) * (R - 0.15),
                    SEG_LEN * 1.32, 1.1, 0.22, -a - Math.PI / 2, concreteDkM)
          }
          // будка ВШЭ (СВ, +0.5 над диском; дверь на восток)
          {
            const bx = CX + 3.5, bz = CZ - 2.5, bw = 3, bd = 2.4, bh = 2.3
            addWall(bx, dy + bh / 2 + 0.05, bz - bd / 2, bw, bh, 0.3, 0, concreteDkM)
            addWall(bx - bw / 2, dy + bh / 2 + 0.05, bz, 0.3, bh, bd, 0, concreteDkM)
            addWall(bx, dy + bh / 2 + 0.05, bz + bd / 2, bw, bh, 0.3, 0, concreteDkM)
            addWall(bx + bw / 2, dy + bh + 0.5, bz, 0.3, 0.9, bd, 0, concreteDkM)
            const doorV = new THREE.Mesh(boxGeo, darkM)
            doorV.scale.set(0.9, 1.9, 0.32)
            doorV.position.set(bx + bw / 2, dy + 1.05, bz)
            staticRoot.add(doorV)
            const cap = new THREE.Mesh(boxGeo, steelM)
            cap.scale.set(bw + 0.4, 0.16, bd + 0.4)
            cap.position.set(bx, dy + bh + 0.12, bz)
            cap.castShadow = hi
            staticRoot.add(cap)
          }
          // вентвыходы ×2 + мачта молниезащиты
          for (const [vx, vz] of [[CX - 4.5, CZ + 2.5], [CX + 1.5, CZ + 4.3]] as [number, number][]) {
            addWall(vx, dy + 0.45, vz, 0.9, 0.9, 0.7, 0, concreteM)
            const cap2 = new THREE.Mesh(boxGeo, steelDkM)
            cap2.scale.set(1.1, 0.1, 0.9)
            cap2.position.set(vx, dy + 0.95, vz)
            staticRoot.add(cap2)
          }
          const rodM = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.6, 6), steelDkM)
          rodM.position.set(CX - 6.05, dy + 2.3, CZ - 6.05)
          rodM.castShadow = hi
          staticRoot.add(rodM)

          // ---- АНКЕР-МАЧТА «МАГИСТРАЛИ» (СВ крыши): ay 77.9 —
          // 2.3 м над диском (75.6 abs: G+69−0.35+2.25); мачта 2.25
          {
            const z3 = ZIPLINES[2]
            const mastX = z3.ax - Math.sin(Math.atan2(z3.bx - z3.ax, z3.bz - z3.az)) * 1.1
            const mastZ = z3.az - Math.cos(Math.atan2(z3.bx - z3.ax, z3.bz - z3.az)) * 1.1
            const mast = new THREE.Mesh(boxGeo, steelDkM)
            mast.scale.set(0.16, 2.25, 0.16)
            mast.position.set(mastX, dy + 2.25 / 2 - 0.05, mastZ)
            mast.castShadow = hi
            staticRoot.add(mast)
            colliders.push({ kind: 'box', cx: mastX, cz: mastZ, y0: dy, y1: dy + 2.2, hx: 0.09, hz: 0.09 })
            const bdx = z3.ax - mastX, bdz = z3.az - mastZ, bdy = z3.ay - (dy + 2.2)
            const blen = Math.hypot(bdx, bdy, bdz)
            const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, blen, 6), steelM)
            bar.position.set((mastX + z3.ax) / 2, (dy + 2.2 + z3.ay) / 2, (mastZ + z3.az) / 2)
            bar.quaternion.setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              new THREE.Vector3(bdx / blen, bdy / blen, bdz / blen),
            )
            bar.castShadow = hi
            staticRoot.add(bar)
            const tdx = z3.ax - mastX, tdy = z3.ay - (dy + 2.2), tdz = z3.az - mastZ
            const tlen = Math.hypot(tdx, tdy, tdz)
            const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, tlen, 5), steelDkM)
            tie.position.set((mastX + z3.ax) / 2, (dy + 2.2 + z3.ay) / 2, (mastZ + z3.az) / 2)
            tie.quaternion.setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              new THREE.Vector3(tdx / tlen, tdy / tlen, tdz / tlen),
            )
            staticRoot.add(tie)
            const aM = new THREE.Mesh(boxGeo, steelM)
            aM.scale.set(0.26, 0.26, 0.26)
            aM.position.set(z3.ax, z3.ay, z3.az)
            aM.castShadow = hi
            staticRoot.add(aM)
            const sg = new THREE.Group()
            sg.position.set(mastX - 0.9, dy + 0.05, mastZ + 0.6)
            sg.rotation.y = Math.PI * 0.75
            const sp = new THREE.Mesh(boxGeo, steelDkM)
            sp.scale.set(0.07, 1.3, 0.07)
            sp.position.set(0, 0.65, 0)
            sg.add(sp)
            const panel = textPanel(1.6, 0.9, (gc, w, h) => {
              gc.fillStyle = '#5a3a20'
              gc.fillRect(0, 0, w, h)
              gc.strokeStyle = '#ffe066'
              gc.lineWidth = 5
              gc.strokeRect(6, 6, w - 12, h - 12)
              gc.fillStyle = '#ffffff'
              gc.font = 'bold 19px Arial'
              gc.textAlign = 'center'
              gc.fillText('ТРОС «МАГИСТРАЛЬ»', w / 2, 28)
              gc.font = 'bold 15px Arial'
              gc.fillStyle = '#ffe066'
              gc.fillText('→ ЭЛЕВАТОР · 393 М', w / 2, 54)
              gc.font = '12px Arial'
              gc.fillStyle = '#e8dcc8'
              gc.fillText('[F] — ПОЕХАЛИ · F — ПАРАШЮТ', w / 2, h - 16)
            })
            panel.position.set(0, 1.5, 0.02)
            sg.add(panel)
            staticRoot.add(sg)
            colliders.push({ kind: 'cylinder', cx: sg.position.x, cz: sg.position.z, y0: dy, y1: dy + 1.95, r: 0.09 })
          }
        }

        // ---- ПОДЪЁМНИК [F]: мачты у южного фасада (вне стилобата) ----
        // люлька HZ=437.4; остановки 1/8/15/КРЫША (полы вровень)
        {
          const MZ = CZ + R + 2.2
          for (const mx of [HX - 1.45, HX + 1.45]) {
            for (const dx of [-0.1, 0.1]) {
              const col = new THREE.Mesh(boxGeo, steelDkM)
              col.scale.set(0.11, TOP - G + 4.2, 0.11)
              col.position.set(mx + dx, G + (TOP - G + 4.2) / 2, MZ + (dx > 0 ? 0.1 : -0.1))
              col.castShadow = hi
              staticRoot.add(col)
            }
          }
          for (let y = G + 3; y < TOP + 4; y += 6) {
            const brace = new THREE.Mesh(boxGeo, steelDkM)
            brace.scale.set(2.9, 0.15, 0.15)
            brace.position.set(HX, y, MZ)
            staticRoot.add(brace)
            for (const mx of [HX - 1.45, HX + 1.45]) {
              const tie = new THREE.Mesh(boxGeo, steelDkM)
              tie.scale.set(0.14, 0.14, 0.55)
              tie.position.set(mx, y, MZ - 0.35)
              staticRoot.add(tie)
            }
          }
          const head = new THREE.Mesh(boxGeo, steelDkM)
          head.scale.set(3.4, 0.34, 0.34)
          head.position.set(HX, TOP + 4.3, MZ)
          head.castShadow = hi
          staticRoot.add(head)
          for (const hx2 of [HX - 1.45, HX + 1.45]) {
            const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.34, 10), rustM)
            pulley.rotation.z = Math.PI / 2
            pulley.position.set(hx2, TOP + 3.95, MZ)
            staticRoot.add(pulley)
          }
          // ЛЮЛЬКА (scene: ездит; [F]-остановки 1/8/15/КРЫША)
          const cage = new THREE.Group()
          cage.position.set(HX, G, HZ)
          const floor = new THREE.Mesh(boxGeo, rustM)
          floor.scale.set(2.6, 0.26, 2.0)
          floor.position.set(0, -0.13, 0)
          floor.castShadow = hi; floor.receiveShadow = hi
          cage.add(floor)
          const deckPlank = new THREE.Mesh(boxGeo, plankM)
          deckPlank.scale.set(2.5, 0.05, 1.9)
          deckPlank.position.set(0, 0.025, 0)
          deckPlank.receiveShadow = hi
          cage.add(deckPlank)
          const railN = new THREE.Mesh(boxGeo, rustM)
          railN.scale.set(2.6, 0.07, 0.07)
          railN.position.set(0, 1.05, -0.97)
          cage.add(railN)
          const railN2 = new THREE.Mesh(boxGeo, rustM)
          railN2.scale.set(2.6, 0.07, 0.07)
          railN2.position.set(0, 0.55, -0.97)
          cage.add(railN2)
          for (const px of [-1.25, 1.25]) {
            for (const pz of [-0.93, 0.9]) {
              const post = new THREE.Mesh(boxGeo, rustM)
              post.scale.set(0.08, 1.16, 0.08)
              post.position.set(px, 0.58, pz)
              post.castShadow = hi
              cage.add(post)
            }
          }
          for (const bx of [-1.26, 1.26]) {
            const curb = new THREE.Mesh(boxGeo, rustM)
            curb.scale.set(0.07, 0.34, 2.0)
            curb.position.set(bx, 0.17, 0)
            cage.add(curb)
          }
          for (const cy of [0.86, 0.45]) {
            for (const px of [-0.75, 0, 0.75]) {
              const ch = new THREE.Mesh(boxGeo, steelM)
              ch.scale.set(0.045, 0.06, 1.86)
              ch.position.set(px, cy, 0)
              cage.add(ch)
            }
          }
          scene.add(cage)
          const floorCol: Collider = { kind: 'box', cx: HX, cz: HZ, y0: G - 0.26, y1: G, hx: 1.3, hz: 1.0 }
          const railCol: Collider = { kind: 'box', cx: HX, cz: HZ - 0.97, y0: G, y1: G + 1.08, hx: 1.3, hz: 0.035 }
          const curbColW: Collider = { kind: 'box', cx: HX - 1.26, cz: HZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 1.0 }
          const curbColE: Collider = { kind: 'box', cx: HX + 1.26, cz: HZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 1.0 }
          dynamicColliders.push(floorCol, railCol, curbColW, curbColE)
          HOISTS.push({
            x: HX, z: HZ, baseY: G,
            stops: [G, G + 24, G + 45, TOP],
            floors: [1, 8, 15, 22],
            stopIdx: 0, dir: 1, moving: false, targetY: G, speed: 3.2,
            cageY: G, cage,
            floorCol, railCol, curbColW, curbColE,
          })
        }

        // ---- БАШЕННЫЙ КРАН 95 м (сохранён v65) ----
        {
          const CRX = 462, CRZ = 415
          const base = new THREE.Mesh(boxGeo, concreteDkM)
          base.scale.set(4.2, 0.8, 4.2)
          base.position.set(CRX, G + 0.4, CRZ)
          base.castShadow = hi
          staticRoot.add(base)
          colliders.push({ kind: 'box', cx: CRX, cz: CRZ, y0: G, y1: G + 0.8, hx: 2.1, hz: 2.1 })
          for (const [ox, oz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]] as [number, number][]) {
            const leg = new THREE.Mesh(boxGeo, steelM)
            leg.scale.set(0.16, 95, 0.16)
            leg.position.set(CRX + ox, G + 0.8 + 47.5, CRZ + oz)
            leg.castShadow = hi
            staticRoot.add(leg)
          }
          for (let y = G + 3; y < G + 95; y += 6) {
            for (const s of [-0.75, 0.75]) {
              const bx1 = new THREE.Mesh(boxGeo, steelDkM)
              bx1.scale.set(1.5, 0.1, 0.1)
              bx1.position.set(CRX, y, CRZ + s)
              staticRoot.add(bx1)
              const bz1 = new THREE.Mesh(boxGeo, steelDkM)
              bz1.scale.set(0.1, 0.1, 1.5)
              bz1.position.set(CRX + s, y, CRZ)
              staticRoot.add(bz1)
            }
          }
          colliders.push({ kind: 'cylinder', cx: CRX, cz: CRZ, y0: G, y1: G + 96, r: 1.15 })
          const jib = new THREE.Mesh(boxGeo, steelDkM)
          jib.scale.set(17, 0.7, 0.7)
          jib.position.set(CRX + 8.5 + 0.75, G + 94.4, CRZ)
          jib.castShadow = hi
          staticRoot.add(jib)
          const cjib = new THREE.Mesh(boxGeo, steelDkM)
          cjib.scale.set(6, 0.6, 0.6)
          cjib.position.set(CRX - 3.0, G + 94.4, CRZ)
          cjib.castShadow = hi
          staticRoot.add(cjib)
          for (const bx of [CRX - 4.6, CRX - 5.4]) {
            const ballast = new THREE.Mesh(boxGeo, concreteM)
            ballast.scale.set(0.8, 1.1, 1.2)
            ballast.position.set(bx, G + 93.6, CRZ)
            ballast.castShadow = hi
            staticRoot.add(ballast)
          }
          const cab = new THREE.Mesh(boxGeo, rustM)
          cab.scale.set(1.3, 1.5, 1.2)
          cab.position.set(CRX + 1.5, G + 93.6, CRZ)
          cab.castShadow = hi
          staticRoot.add(cab)
          const apex = new THREE.Mesh(boxGeo, steelDkM)
          apex.scale.set(0.5, 2.2, 0.5)
          apex.position.set(CRX, G + 96.4, CRZ)
          apex.castShadow = hi
          staticRoot.add(apex)
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 92.5, 6), steelDkM)
          cable.position.set(CRX + 15.5, G + 48.3, CRZ)
          staticRoot.add(cable)
          // КРАН-ЛЮЛЬКА [F] (у крюка: ЗЕМЛЯ↔СТРЕЛА 89 м)
          const KX = 477.5, KZ = 415
          const cage2 = new THREE.Group()
          cage2.position.set(KX, G, KZ)
          const fl2 = new THREE.Mesh(boxGeo, rustM)
          fl2.scale.set(1.6, 0.22, 1.6)
          fl2.position.set(0, -0.11, 0)
          fl2.castShadow = hi; fl2.receiveShadow = hi
          cage2.add(fl2)
          const dp2 = new THREE.Mesh(boxGeo, plankM)
          dp2.scale.set(1.5, 0.05, 1.5)
          dp2.position.set(0, 0.025, 0)
          dp2.receiveShadow = hi
          cage2.add(dp2)
          const hanger = new THREE.Mesh(boxGeo, steelDkM)
          hanger.scale.set(0.1, 1.15, 0.1)
          hanger.position.set(0, 0.62, 0)
          cage2.add(hanger)
          const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 8), rustM)
          arm2.position.set(0, 1.28, 0)
          cage2.add(arm2)
          for (const ry of [1.05, 0.55]) {
            const rail2 = new THREE.Mesh(boxGeo, rustM)
            rail2.scale.set(1.6, 0.07, 0.07)
            rail2.position.set(0, ry, 0.75)
            cage2.add(rail2)
          }
          for (const px of [-0.74, 0.74]) {
            for (const pz of [-0.72, 0.72]) {
              const post2 = new THREE.Mesh(boxGeo, rustM)
              post2.scale.set(0.08, 1.16, 0.08)
              post2.position.set(px, 0.58, pz)
              post2.castShadow = hi
              cage2.add(post2)
            }
          }
          for (const bx of [-0.77, 0.77]) {
            const curb2 = new THREE.Mesh(boxGeo, rustM)
            curb2.scale.set(0.07, 0.34, 1.6)
            curb2.position.set(bx, 0.17, 0)
            cage2.add(curb2)
          }
          for (const cy of [0.86, 0.45]) {
            for (const px of [-0.5, 0, 0.5]) {
              const ch2 = new THREE.Mesh(boxGeo, steelM)
              ch2.scale.set(0.045, 0.06, 1.5)
              ch2.position.set(px, cy, -0.75)
              cage2.add(ch2)
            }
          }
          scene.add(cage2)
          const floorCol2: Collider = { kind: 'box', cx: KX, cz: KZ, y0: G - 0.22, y1: G, hx: 0.8, hz: 0.8 }
          const railCol2: Collider = { kind: 'box', cx: KX, cz: KZ + 0.75, y0: G, y1: G + 1.08, hx: 0.8, hz: 0.035 }
          const curb2W: Collider = { kind: 'box', cx: KX - 0.77, cz: KZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 0.8 }
          const curb2E: Collider = { kind: 'box', cx: KX + 0.77, cz: KZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 0.8 }
          dynamicColliders.push(floorCol2, railCol2, curb2W, curb2E)
          HOISTS.push({
            x: KX, z: KZ, baseY: G,
            stops: [G, G + 89], floors: [0, 89],
            stopIdx: 0, dir: 1, moving: false, targetY: G, speed: 3.2,
            cageY: G, cage: cage2,
            floorCol: floorCol2, railCol: railCol2, curbColW: curb2W, curbColE: curb2E,
            crane: true,
          })
        }

      // ---- ЗАБОР стройплощадки (бетонные плиты 2.4×2.6) ----
      const fenceLine = (x0: number, z0: number, x1: number, z1: number, gateLo: number, gateHi: number) => {
        const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0)
        const len = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0)
        const n = Math.max(1, Math.round(len / 2.4))
        const ux = (x1 - x0) / n, uz = (z1 - z0) / n
        for (let i = 0; i < n; i++) {
          const cx = x0 + ux * (i + 0.5), cz = z0 + uz * (i + 0.5)
          const along = horiz ? cx : cz
          if (along > gateLo && along < gateHi) continue
          addWall(cx, G + 1.3, cz, horiz ? 2.4 : 0.15, 2.6, horiz ? 0.15 : 2.4, 0, concreteDkM)
        }
      }
      fenceLine(454, 410, 502, 410, 9999, -9999)   // север — глухая
      fenceLine(502, 410, 502, 446, 9999, -9999)   // восток — глухая
      fenceLine(454, 446, 502, 446, 475, 479)      // юг — ворота к берегу
      fenceLine(454, 410, 454, 446, 426, 430)      // запад — ворота от Ж-ска
      // створки ворот (приоткрыты, без коллайдера)
      for (const [gx, gz, rot] of [[454.6, 426.9, 0.55], [454.6, 429.1, -0.55], [475.9, 446.4, 0.5], [478.1, 446.4, -0.5]] as [number, number, number][]) {
        const leaf = new THREE.Mesh(boxGeo, steelM)
        leaf.scale.set(1.95, 2.2, 0.1)
        leaf.position.set(gx, G + 1.15, gz)
        leaf.rotation.y = rot
        leaf.castShadow = hi
        staticRoot.add(leaf)
      }
      // щит-паспорт стройки у западных ворот
      const board = textPanel(2.6, 1.5, (gc, w2, h2) => {
        gc.fillStyle = '#8a6a42'; gc.fillRect(0, 0, w2, h2)
        gc.strokeStyle = '#3a2a18'; gc.lineWidth = 6
        gc.strokeRect(7, 7, w2 - 14, h2 - 14)
        gc.fillStyle = '#ffdc9e'
        gc.font = 'bold 42px Arial'; gc.textAlign = 'center'; gc.textBaseline = 'middle'
        gc.fillText('ВЫСОТКА', w2 / 2, 34)
        gc.font = 'bold 24px Arial'
        gc.fillText('БАШНЯ «КОЛЬЦО» · 22 ЭТАЖА', w2 / 2, 70)
        gc.fillStyle = '#e8d7b0'
        gc.font = 'bold 20px Arial'
        gc.fillText('сдача: IV кв. — отменена', w2 / 2, 100)
        gc.fillText('22 этажа · лестница СЗ · КРАН-ЛЮЛЬКА [F]', w2 / 2, 124)
      })
      board.position.set(452.9, G + 1.9, 428)
      board.rotation.y = -Math.PI / 2
      staticRoot.add(board)

      // ---- БЫТОВКА (вагончик у северной плиты, лут внутри) ----
      {
        const bx = 494, bz = 413.6, bw = 6, bd = 2.6, bh = 2.5
        addWall(bx, G + bh / 2, bz - bd / 2, bw, bh, 0.25, 0, steelM)   // север
        addWall(bx, G + bh / 2, bz + bd / 2, bw, bh, 0.25, 0, steelM)   // юг
        addWall(bx - bw / 2, G + bh / 2, bz, 0.25, bh, bd, 0, steelM)  // запад
        // восток: дверной проём 1.2×1.9 в центре
        addWall(bx + bw / 2, G + bh / 2, bz - 0.95, 0.25, bh, 0.7, 0, steelM)
        addWall(bx + bw / 2, G + bh / 2, bz + 0.95, 0.25, bh, 0.7, 0, steelM)
        addWall(bx + bw / 2, G + 1.9 + (bh - 1.9) / 2, bz, 0.25, bh - 1.9, 1.2, 0, steelM) // перемычка
        const doorV2 = new THREE.Mesh(boxGeo, darkM)
        doorV2.scale.set(0.3, 1.9, 1.2)
        doorV2.position.set(bx + bw / 2, G + 0.95, bz)
        staticRoot.add(doorV2)
        const roof2 = new THREE.Mesh(boxGeo, steelDkM)
        roof2.scale.set(bw + 0.5, 0.12, bd + 0.5)
        roof2.position.set(bx, G + bh + 0.06, bz)
        roof2.castShadow = hi
        staticRoot.add(roof2)
        // окошко на западной стене
        const win2 = new THREE.Mesh(boxGeo, darkM)
        win2.scale.set(0.06, 0.7, 1.1)
        win2.position.set(bx - bw / 2 - 0.05, G + 1.9, bz)
        staticRoot.add(win2)
        prop2(bx - 1.5, bz, 1.1, 0.5, 0.6, crateM, true)
        prop2(bx + 0.5, bz + 0.5, 0.9, 0.4, 0.6, sackM, false)
      }

      // ---- реквизит площадки: песок/кирпичи/поддоны ----
      {
        const sand = new THREE.Mesh(boxGeo, sackM)
        sand.scale.set(3.2, 1.0, 2.4)
        sand.position.set(462.5, G + 0.5, 434)
        sand.castShadow = hi; sand.receiveShadow = hi
        staticRoot.add(sand)
        colliders.push({ kind: 'box', cx: 462.5, cz: 434, y0: G, y1: G + 1.0, hx: 1.6, hz: 1.2 })
        prop2(457.5, 414.5, 1.2, 0.15, 1.0, plankM, true)
        prop2(458.3, 415.8, 1.1, 0.3, 0.8, plankM, true)
        prop2(497.5, 441.5, 1.2, 0.15, 1.0, plankM, true)
        // кирпичные стопки
        for (const [kx, kz] of [[495.5, 413.5], [498.2, 414.2]] as [number, number][]) {
          prop2(kx, kz, 0.9, 0.62, 0.9, crateM, true)
        }
      }

      // ============================================================
      // v66 «ЭТАЖИ»: БЫТОВОЙ ГОРОДОК у южных ворот + КТП +
      // ПРОЖЕКТОРНЫЕ МАЧТЫ. Юг забора (446) → берег: прорабская и
      // столовая-вагоны лицом друг к другу, душ-каркас с баком,
      // сушилка-стенд с «полотнами», штабель плит; у северной
      // бытовки — КТП-подстанция (кабель-лоток), у обоих ворот —
      // прожекторные мачты (визуальный свет на закате). Всё — в
      // плоском круге флаттена 46 (отметка 10.5), вода ≥28 м южнее
      // ============================================================
      {
        const WAG = (bx: number, bz: number, doorWest: boolean) => {
          const bw = 6, bd = 2.6, bh = 2.5
          addWall(bx, G + bh / 2, bz - bd / 2, bw, bh, 0.25, 0, steelM)
          addWall(bx, G + bh / 2, bz + bd / 2, bw, bh, 0.25, 0, steelM)
          if (doorWest) {
            addWall(bx + bw / 2, G + bh / 2, bz, 0.25, bh, bd, 0, steelM)
            addWall(bx - bw / 2, G + bh / 2, bz - 0.95, 0.25, bh, 0.7, 0, steelM)
            addWall(bx - bw / 2, G + bh / 2, bz + 0.95, 0.25, bh, 0.7, 0, steelM)
            addWall(bx - bw / 2, G + 1.9 + (bh - 1.9) / 2, bz, 0.25, bh - 1.9, 1.2, 0, steelM)
          } else {
            addWall(bx - bw / 2, G + bh / 2, bz, 0.25, bh, bd, 0, steelM)
            addWall(bx + bw / 2, G + bh / 2, bz - 0.95, 0.25, bh, 0.7, 0, steelM)
            addWall(bx + bw / 2, G + bh / 2, bz + 0.95, 0.25, bh, 0.7, 0, steelM)
            addWall(bx + bw / 2, G + 1.9 + (bh - 1.9) / 2, bz, 0.25, bh - 1.9, 1.2, 0, steelM)
          }
          const roofW = new THREE.Mesh(boxGeo, steelDkM)
          roofW.scale.set(bw + 0.5, 0.12, bd + 0.5)
          roofW.position.set(bx, G + bh + 0.06, bz)
          roofW.castShadow = hi
          staticRoot.add(roofW)
          const winW = new THREE.Mesh(boxGeo, darkM)
          winW.scale.set(0.06, 0.7, 1.1)
          winW.position.set(bx + (doorWest ? bw / 2 + 0.05 : -bw / 2 - 0.05), G + 1.9, bz)
          staticRoot.add(winW)
          // v66-fix (VLM волна 2): петля — НА ЛИЦЕВОЙ ГРАНИ стены (не
          // внутри коробки: hinge x = центр стены ± 0.15 = грань), лист
          // приоткрыт на 52° (109° читалось «фронтальной панелью» с
          // большинства ракурсов); ручка — у свободной кромки. Низ на
          // +7 см; без коллайдера — проём проходной
          const leafW = new THREE.Mesh(boxGeo, rustM)
          leafW.scale.set(0.1, 1.84, 1.14)
          leafW.position.set(0, 0, 0.57)
          leafW.castShadow = hi
          const hingeW = new THREE.Group()
          hingeW.position.set(bx + (doorWest ? -bw / 2 - 0.15 : bw / 2 + 0.15), G + 0.99, bz - 0.55)
          hingeW.rotation.y = doorWest ? -0.9 : 0.9
          hingeW.add(leafW)
          const handleW = new THREE.Mesh(boxGeo, darkM)
          handleW.scale.set(0.05, 0.05, 0.22)
          handleW.position.set(doorWest ? 0.09 : -0.09, 0.03, 1.0)
          hingeW.add(handleW)
          staticRoot.add(hingeW)
        }
        WAG(487, 452.5, true)    // ПРОРАБСКАЯ — дверь на запад (к воротам)
        WAG(472, 452.5, false)   // СТОЛОВАЯ — дверь на восток (двором)
        // стол прораба + рундук в прорабской
        prop2(488.2, 451.6, 1.1, 0.75, 0.6, crateM, true, G)
        prop2(485.2, 453.4, 0.9, 0.45, 0.5, sackM, false, G)
        // столы-скамьи столовой (2 стола + 4 скамьи-бруса)
        for (const dx of [-1.4, 1.4]) {
          prop2(472 + dx, 451.9, 1.6, 0.75, 0.55, plankM, true, G)
          prop2(472 + dx, 453.1, 1.6, 0.45, 0.25, plankM, true, G + 0.75)
          prop2(472 + dx, 450.7, 1.6, 0.45, 0.25, plankM, true, G + 0.75)
        }
        // ---- душ-каркас с баком (северо-запад дворика) ----
        {
          const dx0 = 462, dz0 = 451.2
          for (const [ox, oz] of [[-1.0, -1.0], [1.0, -1.0], [-1.0, 1.0], [1.0, 1.0]] as [number, number][]) {
            addWall(dx0 + ox, G + 1.2, dz0 + oz, 0.12, 2.4, 0.12, 0, steelM)
          }
          for (const s of [-1, 1]) {
            const brace2 = new THREE.Mesh(boxGeo, steelM)
            brace2.scale.set(2.12, 0.09, 0.09)
            brace2.position.set(dx0, G + 2.3, dz0 + s)
            staticRoot.add(brace2)
          }
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12), steelDkM)
          tank.position.set(dx0, G + 2.95, dz0)
          tank.castShadow = hi
          staticRoot.add(tank)
          // шторки-полотнища (визуальные)
          for (const s of [-1, 1]) {
            const curt = new THREE.Mesh(boxGeo, lam(0xc9d6dd))
            curt.scale.set(2.0, 1.9, 0.05)
            curt.position.set(dx0, G + 1.15, dz0 + s * 0.98)
            staticRoot.add(curt)
          }
        }
        // ---- сушилка-стенд (восток дворика) ----
        {
          const sx0 = 495.5, sz0 = 451.5
          for (const px of [sx0 - 1.2, sx0 + 1.2]) {
            addWall(px, G + 1.1, sz0, 0.1, 2.2, 0.1, 0, steelM)
          }
          for (const ry of [2.05, 1.45]) {
            const bar2 = new THREE.Mesh(boxGeo, steelM)
            bar2.scale.set(2.4, 0.07, 0.07)
            bar2.position.set(sx0, G + ry, sz0)
            staticRoot.add(bar2)
          }
          // «полотна» на верёвке — роба монтажников (визуальные)
          const rags: [number, number, number][] = [[-0.8, 0.62, 0xc9d6dd], [-0.2, 0.55, 0xd9c9b8], [0.45, 0.66, 0xb98f6a], [0.95, 0.5, 0xc9d6dd]]
          for (const [rx, rw, col] of rags) {
            const rag = new THREE.Mesh(boxGeo, lam(col))
            rag.scale.set(rw, 1.15, 0.04)
            rag.position.set(sx0 + rx, G + 1.45, sz0)
            staticRoot.add(rag)
          }
        }
        // ---- штабель плит у южных ворот + стопка поддонов ----
        prop2(470.5, 448.6, 2.8, 0.5, 1.2, concreteDkM, true, G)
        prop2(470.5, 447.7, 2.6, 0.5, 1.1, concreteDkM, true, G + 0.5)
        prop2(473.5, 448.3, 1.2, 0.15, 1.0, plankM, true, G)
        // ---- КТП у северной бытовки (питание подъёмника/крана) ----
        {
          const kx0 = 497.5, kz0 = 418.2
          addWall(kx0, G + 0.95, kz0, 1.8, 1.9, 1.6, 0, concreteDkM)
          for (let ly = 0.35; ly < 1.6; ly += 0.42) {
            const vent = new THREE.Mesh(boxGeo, steelDkM)
            vent.scale.set(1.5, 0.1, 0.06)
            vent.position.set(kx0, G + ly, kz0 - 0.81)
            staticRoot.add(vent)
          }
          const doorK = new THREE.Mesh(boxGeo, darkM)
          doorK.scale.set(0.7, 1.7, 0.08)
          doorK.position.set(kx0 + 0.55, G + 0.87, kz0 + 0.81)
          staticRoot.add(doorK)
          // кабель-лоток от КТП к северной бытовке (воздушный)
          for (let i = 0; i < 4; i++) {
            const tray = new THREE.Mesh(boxGeo, steelDkM)
            tray.scale.set(0.16, 0.1, 1.15)
            tray.position.set(497.15 - i * 0.9, G + 2.6, 417.2 - i * 1.2)
            staticRoot.add(tray)
          }
          const insul = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8), lam(0xb8c4c9))
          insul.position.set(497.15, G + 2.85, 417.2)
          staticRoot.add(insul)
        }
        // ---- ПРОЖЕКТОРНЫЕ МАЧТЫ у обоих ворот (свет на площадку) ----
        for (const [mx0, mz0] of [[455.5, 424.8], [477, 447.6]] as [number, number][]) {
          const mast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.5, 8), steelM)
          mast2.position.set(mx0, G + 2.75, mz0)
          mast2.castShadow = hi
          staticRoot.add(mast2)
          colliders.push({ kind: 'cylinder', cx: mx0, cz: mz0, y0: G, y1: G + 5.5, r: 0.16 })
          const head2 = new THREE.Mesh(boxGeo, steelDkM)
          head2.scale.set(0.55, 0.3, 0.35)
          head2.position.set(mx0, G + 5.55, mz0)
          head2.castShadow = hi
          staticRoot.add(head2)
          const glow2 = new THREE.Mesh(boxGeo, lampM)
          glow2.scale.set(0.5, 0.22, 0.3)
          glow2.position.set(mx0, G + 5.42, mz0 - 0.03)
          staticRoot.add(glow2)
        }
      }

      // ---- ЛУТ (вертикальный градиент: выше — жирнее) ----
      lootSpots.push({ x: 471, z: 426.5, y: G + 0.45, tier: 'common', inside: true })
      lootSpots.push({ x: 484, z: 429, y: G + 0.45, tier: 'common', inside: true })
      lootSpots.push({ x: 476, z: 431.5, y: G + 0.45, tier: 'common', inside: true })
      lootSpots.push({ x: 481, z: 425, y: G + 0.45, tier: 'mid', inside: true })
      lootSpots.push({ x: 466.5, z: 430, y: G + 27.25, tier: 'mid', inside: false })
      lootSpots.push({ x: 482, z: 434.2, y: G + 27.25, tier: 'mid', inside: false })
      lootSpots.push({ x: 487, z: 429, y: G + 27.25, tier: 'mid', inside: false })
      lootSpots.push({ x: 466.5, z: 432, y: G + 57.25, tier: 'mid', inside: false })
      lootSpots.push({ x: 482, z: 434.2, y: G + 57.25, tier: 'mid', inside: false })
      lootSpots.push({ x: 487, z: 429, y: G + 57.25, tier: 'military', inside: false })
      // v66-fix (регресс v65_live): военный лут крыши — ГАРАНТИРОВАН
      // (споты не проходят 22%-скип — после сдвига rand-потока от
      // v66-этажей оба просели и тест «крыша — military» флакал)
      lootSpots.push({ x: 470, z: 429, y: G + 90.55, tier: 'military', inside: false, guaranteed: true })
      lootSpots.push({ x: 477, z: 433.5, y: G + 90.55, tier: 'military', inside: false, guaranteed: true })
      lootSpots.push({ x: 486.5, z: 431.5, y: G + 90.55, tier: 'mid', inside: false })
      // ГАРАНТИРОВАННАЯ аптечка у будки ВШЭ на крыше («аптечка монтажника»)
      lootSpots.push({ x: 486.6, z: 424.5, y: G + 90.55, tier: 'mid', inside: false, guaranteed: true, forceId: 'medkit' })
      // бытовка — 2 common
      lootSpots.push({ x: 492.5, z: 413.6, y: G + 0.45, tier: 'common', inside: true })
      lootSpots.push({ x: 495.2, z: 414.5, y: G + 0.45, tier: 'common', inside: true })
      // v66 «ЭТАЖИ»: бытовой городок у южных ворот
      // (прорабская: mid у рундука + common; столовая: 2 common;
      // штабель плит у ворот: common)
      lootSpots.push({ x: 485.2, z: 453.4, y: G + 0.45, tier: 'mid', inside: true })
      lootSpots.push({ x: 488.6, z: 453.2, y: G + 0.45, tier: 'common', inside: true })
      lootSpots.push({ x: 470.6, z: 453.3, y: G + 0.45, tier: 'common', inside: true })
      lootSpots.push({ x: 473.4, z: 453.3, y: G + 0.45, tier: 'common', inside: true })
      lootSpots.push({ x: 469.2, z: 447.7, y: G + 0.45, tier: 'common', inside: false })
    }
  }

  // v63 «ВЁСНА»: ПИОНЕРЛАГЕРЬ «ВЁСНА» — 29-я локация, лесная поляна
  // юго-западнее МЕТЕО (133 м — пик «ВЕЕРА» не тронут), 151 м от
  // ЛУГОВОГО и 163 от КАРЬЕРА (флаттен-изоляция чиста; флаттен 95
  // вырезает террасу 22 м на склоне). Три бревенчатых корпуса с
  // дощатыми крыльцами, столовая с верандой и трубой, линейка с
  // ФЛАГОМ на 8-м флагштоке, кострище в каменном кольце,
  // спортплощадка с воротами, качели, обелиск «Аллеи героев».
  // ГАРАНТИРОВАННЫЙ дрон «ФИЛИН» — на вожатском столе столовой
  // (кружок юных техников: запуск [V]). Дорога Р-22 от ЛУГОВОГО;
  // деревья чистит onRoadOrTown radius 58 + 12; случайные бочки —
  // skip (kind 'camp').
  // ============================================================
  {
    const cp = towns.find(t => t.kind === 'camp')
    if (cp) {
      const CX = -330, CZ = -180
      const gy = 22
      const P = (dx: number, dz: number) => [CX + dx, CZ + dz] as [number, number]
      const logM = lam(0x7a5636)        // бревно стены
      const log2M = lam(0x6b4a2c)       // бревно тёмное (торцы)
      const roofM = lam(0x4a6a3a)       // зелёная кровля корпусов
      const roof2M = lam(0x51554f)      // серая кровля столовой
      const trimM = lam(0xd8d2c4)       // белые наличники/столбы
      const darkM = new THREE.MeshBasicMaterial({ color: 0x241f1a })
      const redM = lam(0xb03028)        // флаг/звезда
      const stoneM = lam(0x8a8a80)      // камни кострища
      const pathM = lam(0x9a8f78)       // плиты дорожки
      const steelM = lam(0x9aa0a6)      // трубы ворот

      // ---- КОРПУС: бревенчатый, 7.2×5.0, фронт ОТКРЫТ на восток ----
      // (3 стены addWall — коллайдеры автоматически; двускатная крыша,
      // крыльцо в 2 ступени, табличка номера над фронтоном)
      const mkCabin = (dx: number, dz: number, num: string, cabinTier: 'mid' | 'common') => {
        const [bx, bz] = P(dx, dz)
        const w = 7.2, d = 5.0, h = 2.5
        // пол дощатый
        const floor = new THREE.Mesh(boxGeo, woodFloorMat)
        floor.scale.set(w - 0.3, 0.1, d - 0.3)
        floor.position.set(bx, gy + 0.05, bz)
        floor.receiveShadow = hi
        staticRoot.add(floor)
        // 3 стены: запад (глухая), север и юг; восток — открытый вход
        addWall(bx - w / 2, gy + h / 2, bz, 0.34, h, d, 0, logM)
        addWall(bx, gy + h / 2, bz - d / 2, w, h, 0.34, 0, logM)
        addWall(bx, gy + h / 2, bz + d / 2, w, h, 0.34, 0, logM)
        // бревенчатая фактура: горизонтальные «торцы» по стенам
        for (let r = 0; r < 5; r++) {
          const ry = gy + 0.32 + r * 0.48
          for (const sz2 of [-d / 2 + 0.35, d / 2 - 0.35]) {
            const knot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 6), log2M)
            knot.rotation.z = Math.PI / 2
            knot.position.set(bx - w / 2 - 0.06, ry, bz + sz2)
            staticRoot.add(knot)
          }
        }
        // двускатная крыша: 2 наклонных ската + конёк
        for (const s of [-1, 1]) {
          const slope = new THREE.Mesh(boxGeo, roofM)
          slope.scale.set(w + 0.7, 0.14, d * 0.62)
          slope.position.set(bx, gy + h + 0.62, bz + s * d * 0.245)
          slope.rotation.x = s * 0.52
          slope.castShadow = hi
          staticRoot.add(slope)
        }
        const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, w + 0.9, 6), log2M)
        ridge.rotation.z = Math.PI / 2
        ridge.position.set(bx, gy + h + 1.12, bz)
        staticRoot.add(ridge)
        // фронтоны (треугольные щиты — боксом под конёк)
        for (const fx of [-w / 2 + 0.2, w / 2 - 0.2]) {
          const gable = new THREE.Mesh(boxGeo, logM)
          gable.scale.set(0.3, 1.3, d * 0.5)
          gable.position.set(bx + fx, gy + h + 0.55, bz)
          gable.rotation.x = 0
          staticRoot.add(gable)
        }
        // окно на северной стене
        addWindow(bx - 1.9, gy + 1.55, bz - d / 2 - 0.05, true)
        addWindow(bx + 1.9, gy + 1.55, bz - d / 2 - 0.05, true)
        // крыльцо: 2 ступени + навес
        for (let s2 = 0; s2 < 2; s2++) {
          const step = new THREE.Mesh(boxGeo, log2M)
          step.scale.set(2.2, 0.14, 0.42)
          step.position.set(bx + w / 2 + 0.25 + s2 * 0.4, gy + 0.1 - s2 * 0.12, bz)
          step.receiveShadow = hi
          staticRoot.add(step)
        }
        const porchRoof = new THREE.Mesh(boxGeo, roofM)
        porchRoof.scale.set(2.0, 0.1, 2.2)
        porchRoof.position.set(bx + w / 2 + 0.7, gy + 2.35, bz)
        porchRoof.rotation.z = -0.22
        porchRoof.castShadow = hi
        staticRoot.add(porchRoof)
        for (const pz2 of [-1.0, 1.0]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.3, 6), trimM)
          post.position.set(bx + w / 2 + 1.45, gy + 1.15, bz + pz2)
          post.castShadow = hi
          staticRoot.add(post)
        }
        // табличка номера корпуса
        const nb = textPanel(1.5, 0.55, (gc, w2, h2) => {
          gc.fillStyle = '#5a3d22'; gc.fillRect(0, 0, w2, h2)
          gc.strokeStyle = '#ffd9a0'; gc.lineWidth = 4
          gc.strokeRect(4, 4, w2 - 8, h2 - 8)
          gc.fillStyle = '#ffd9a0'
          gc.font = 'bold 34px Arial'
          gc.textAlign = 'center'; gc.textBaseline = 'middle'
          gc.fillText(num, w2 / 2, h2 / 2)
        })
        nb.position.set(bx + w / 2 + 1.1, gy + 2.9, bz + 1.5)
        nb.rotation.y = Math.PI / 2
        staticRoot.add(nb)
        // лут внутри корпуса
        lootSpots.push({ x: bx - 1.6, z: bz - 0.8, y: gy + 0.25, tier: cabinTier, inside: true })
        lootSpots.push({ x: bx + 1.2, z: bz + 0.8, y: gy + 0.25, tier: cabinTier, inside: true })
      }
      mkCabin(-30, -26, '1', 'mid')
      mkCabin(-30, -8, '2', 'common')
      mkCabin(-30, 10, '3', 'common')

      // ---- СТОЛОВАЯ: 10×6.5, фронт открыт, труба, веранда со столами ----
      {
        const [sx, sz] = P(4, -22)
        const w = 10, d = 6.5, h = 2.9
        const floor = new THREE.Mesh(boxGeo, woodFloorMat)
        floor.scale.set(w - 0.3, 0.1, d - 0.3)
        floor.position.set(sx, gy + 0.05, sz)
        floor.receiveShadow = hi
        staticRoot.add(floor)
        addWall(sx - w / 2, gy + h / 2, sz, 0.34, h, d, 0, logM)
        addWall(sx, gy + h / 2, sz - d / 2, w, h, 0.34, 0, logM)
        addWall(sx, gy + h / 2, sz + d / 2, w, h, 0.34, 0, logM)
        // высокая двускатная крыша
        for (const s of [-1, 1]) {
          const slope = new THREE.Mesh(boxGeo, roof2M)
          slope.scale.set(w + 0.8, 0.16, d * 0.62)
          slope.position.set(sx, gy + h + 0.75, sz + s * d * 0.245)
          slope.rotation.x = s * 0.55
          slope.castShadow = hi
          staticRoot.add(slope)
        }
        const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, w + 1, 6), log2M)
        ridge.rotation.z = Math.PI / 2
        ridge.position.set(sx, gy + h + 1.38, sz)
        staticRoot.add(ridge)
        // печная труба над коньком
        const chimney = new THREE.Mesh(boxGeo, stoneM)
        chimney.scale.set(0.7, 1.6, 0.7)
        chimney.position.set(sx - 2.5, gy + h + 1.9, sz)
        chimney.castShadow = hi
        staticRoot.add(chimney)
        addWindow(sx - 3.2, gy + 1.75, sz - d / 2 - 0.05, true)
        addWindow(sx + 0.6, gy + 1.75, sz - d / 2 - 0.05, true)
        addWindow(sx - 3.2, gy + 1.75, sz + d / 2 + 0.05, true)
        // веранда: столбы + перила + 2 стола со скамьями
        const vx = sx + w / 2 + 2.0
        for (const pz of [-d / 2 + 0.4, 0, d / 2 - 0.4]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 6), trimM)
          post.position.set(vx, gy + 1.3, sz + pz)
          post.castShadow = hi
          staticRoot.add(post)
        }
        const vroof = new THREE.Mesh(boxGeo, roof2M)
        vroof.scale.set(4.4, 0.1, d + 1.4)
        vroof.position.set(vx, gy + 2.68, sz)
        vroof.rotation.z = -0.12
        vroof.castShadow = hi
        staticRoot.add(vroof)
        for (const tzz of [-2.0, 2.0]) {
          const table = new THREE.Mesh(boxGeo, trimM)
          table.scale.set(1.6, 0.09, 0.8)
          table.position.set(vx + 0.4, gy + 0.82, sz + tzz)
          table.castShadow = hi
          staticRoot.add(table)
          for (const lzz of [-0.5, 0.5]) {
            const leg = new THREE.Mesh(boxGeo, log2M)
            leg.scale.set(0.09, 0.8, 0.09)
            leg.position.set(vx + 0.4 + (lzz > 0 ? 0.6 : -0.6), gy + 0.4, sz + tzz + lzz)
            staticRoot.add(leg)
            const bench = new THREE.Mesh(boxGeo, logM)
            bench.scale.set(1.7, 0.08, 0.32)
            bench.position.set(vx + 0.4, gy + 0.46, sz + tzz + lzz * 1.4)
            bench.castShadow = hi
            staticRoot.add(bench)
          }
        }
        // ВОЖАТСКИЙ стол ВНУТРИ: длинный стол с картой кружка —
        // на нём ГАРАНТИРОВАННЫЙ дрон «ФИЛИН» (кружок юных техников)
        const wtable = new THREE.Mesh(boxGeo, trimM)
        wtable.scale.set(3.2, 0.1, 1.1)
        wtable.position.set(sx - 1.5, gy + 0.86, sz - 1.2)
        wtable.castShadow = hi
        staticRoot.add(wtable)
        for (const lx of [-1.4, 0, 1.4]) {
          const leg = new THREE.Mesh(boxGeo, log2M)
          leg.scale.set(0.1, 0.84, 0.1)
          leg.position.set(sx - 1.5 + lx, gy + 0.42, sz - 1.2)
          staticRoot.add(leg)
        }
        lootSpots.push({ x: sx - 1.5, z: sz - 1.2, y: gy + 0.98, tier: 'mid', inside: true, guaranteed: true, forceId: 'drone' })
        lootSpots.push({ x: sx - 1.5 + 0.6, z: sz - 1.2 + 0.25, y: gy + 0.98, tier: 'mid', inside: true })
        lootSpots.push({ x: sx + 2.0, z: sz + 1.0, y: gy + 0.25, tier: 'mid', inside: true })
        // вывеска «СТОЛОВАЯ» над верандой
        const sb = textPanel(2.6, 0.7, (gc, w2, h2) => {
          gc.fillStyle = '#5a3d22'; gc.fillRect(0, 0, w2, h2)
          gc.strokeStyle = '#ffd9a0'; gc.lineWidth = 5
          gc.strokeRect(5, 5, w2 - 10, h2 - 10)
          gc.fillStyle = '#ffd9a0'
          gc.font = 'bold 44px Arial'
          gc.textAlign = 'center'; gc.textBaseline = 'middle'
          gc.fillText('СТОЛОВАЯ', w2 / 2, h2 / 2)
        })
        sb.position.set(vx, gy + 2.95, sz)
        sb.rotation.y = Math.PI / 2
        staticRoot.add(sb)
      }

      // ---- ЛИНЕЙКА: флагшток 8 м с пионерским флагом + трибуна ----
      {
        const [fx, fz] = P(22, 6)
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 8.0, 8), trimM)
        mast.position.set(fx, gy + 4.0, fz)
        mast.castShadow = hi
        staticRoot.add(mast)
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), redM)
        knob.position.set(fx, gy + 8.05, fz)
        staticRoot.add(knob)
        colliders.push({ kind: 'cylinder', cx: fx, cz: fz, y0: gy, y1: gy + 8, r: 0.25 })
        // флаг: алое полотнище с эмблемой (двустороннее)
        const flagGeo = new THREE.PlaneGeometry(2.1, 1.3)
        const flagCv = document.createElement('canvas')
        flagCv.width = 256; flagCv.height = 160
        const fc = flagCv.getContext('2d')!
        fc.fillStyle = '#b03028'; fc.fillRect(0, 0, 256, 160)
        fc.fillStyle = '#ffd9a0'
        fc.font = 'bold 64px Arial'
        fc.textAlign = 'center'; fc.textBaseline = 'middle'
        fc.fillText('ВЁСНА', 128, 62)
        fc.font = 'bold 30px Arial'
        fc.fillText('пионерлагерь', 128, 118)
        const flagMat = new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(flagCv), side: THREE.DoubleSide })
        const flag = new THREE.Mesh(flagGeo, flagMat)
        flag.position.set(fx - 1.15, gy + 7.1, fz)
        flag.rotation.y = 0
        staticRoot.add(flag)
        // трибуна-помост
        const podium = new THREE.Mesh(boxGeo, logM)
        podium.scale.set(2.6, 0.55, 1.4)
        podium.position.set(fx + 2.6, gy + 0.28, fz)
        podium.castShadow = hi; podium.receiveShadow = hi
        staticRoot.add(podium)
        colliders.push({ kind: 'box', cx: fx + 2.6, cz: fz, y0: gy, y1: gy + 0.55, hx: 1.3, hz: 0.7 })
        lootSpots.push({ x: fx - 1.5, z: fz + 2.5, y: gy + 0.25, tier: 'common', inside: false })
      }

      // ---- КОСТРИЩЕ: каменное кольцо + пеньки + запас дров ----
      {
        const [fx, fz] = P(4, 20)
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * Math.PI * 2
          const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + (i % 2) * 0.08, 0), stoneM)
          stone.position.set(fx + Math.cos(a) * 1.05, gy + 0.14, fz + Math.sin(a) * 1.05)
          stone.rotation.set(i, i * 0.7, 0)
          stone.castShadow = hi
          staticRoot.add(stone)
        }
        const ash = new THREE.Mesh(new THREE.CircleGeometry(0.85, 14), darkM)
        ash.rotation.x = -Math.PI / 2
        ash.position.set(fx, gy + 0.03, fz)
        staticRoot.add(ash)
        // «угли» — тёплое свечение ночью не делаем (костёр погас давно)
        for (const la of [0.5, 2.1, 3.7]) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 6), log2M)
          log.position.set(fx + Math.cos(la) * 0.3, gy + 0.12, fz + Math.sin(la) * 0.3)
          log.rotation.set(Math.PI / 2 - 0.3, la, 0)
          staticRoot.add(log)
        }
        // пеньки-сиденья вокруг
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 + 0.35
          const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.5, 8), logM)
          stump.position.set(fx + Math.cos(a) * 2.6, gy + 0.25, fz + Math.sin(a) * 2.6)
          stump.castShadow = hi; stump.receiveShadow = hi
          staticRoot.add(stump)
          colliders.push({ kind: 'cylinder', cx: fx + Math.cos(a) * 2.6, cz: fz + Math.sin(a) * 2.6, y0: gy, y1: gy + 0.5, r: 0.38 })
        }
        // поленница у костра
        for (let i = 0; i < 7; i++) {
          const wood = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.2, 6), logM)
          wood.rotation.z = Math.PI / 2
          wood.position.set(fx + 3.4, gy + 0.12 + Math.floor(i / 4) * 0.19, fz - 2.6 + (i % 4) * 0.21)
          wood.castShadow = hi
          staticRoot.add(wood)
        }
      }

      // ---- СПОРТПЛОЩАДКА: футбольные ворота + разметка ----
      {
        const [gx, gz] = P(38, 28)
        const mkGoal = (cx: number, cz: number, rot: number) => {
          for (const sx of [-1.8, 1.8]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.0, 8), steelM)
            post.position.set(cx + Math.sin(rot) * sx, gy + 1.0, cz + Math.cos(rot) * sx)
            post.castShadow = hi
            staticRoot.add(post)
            colliders.push({ kind: 'cylinder', cx: cx + Math.sin(rot) * sx, cz: cz + Math.cos(rot) * sx, y0: gy, y1: gy + 2.0, r: 0.1 })
          }
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.7, 8), steelM)
          bar.rotation.z = Math.PI / 2
          bar.rotation.y = rot
          bar.position.set(cx, gy + 1.98, cz)
          bar.castShadow = hi
          staticRoot.add(bar)
        }
        mkGoal(gx - 11, gz, 0)
        mkGoal(gx + 11, gz, 0)
        // разметка: боковые линии «пятна»
        for (const s of [-7, 7]) {
          const line = new THREE.Mesh(boxGeo, trimM)
          line.scale.set(0.14, 0.04, 22)
          line.position.set(gx + s, gy + 0.03, gz)
          staticRoot.add(line)
        }
        lootSpots.push({ x: gx - 9, z: gz + 8, y: gy + 0.25, tier: 'common', inside: false })
      }

      // ---- КАЧЕЛИ: 2 А-стойки, перекладина, сиденья на цепях ----
      {
        const [kx, kz] = P(30, -14)
        for (const fx2 of [-1.6, 1.6]) {
          for (const fz2 of [-0.8, 0.8]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6), log2M)
            leg.position.set(kx + fx2, gy + 1.1, kz + fz2)
            leg.rotation.x = fz2 * 0.32
            leg.rotation.z = -fx2 * 0.28
            leg.castShadow = hi
            staticRoot.add(leg)
          }
        }
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.8, 8), logM)
        beam.rotation.z = Math.PI / 2
        beam.position.set(kx, gy + 2.2, kz)
        beam.castShadow = hi
        staticRoot.add(beam)
        colliders.push({ kind: 'cylinder', cx: kx, cz: kz, y0: gy, y1: gy + 2.2, r: 0.4 })
        for (const sx of [-0.8, 0.8]) {
          const seat = new THREE.Mesh(boxGeo, trimM)
          seat.scale.set(0.5, 0.07, 0.34)
          seat.position.set(kx + sx, gy + 0.62, kz)
          seat.castShadow = hi
          staticRoot.add(seat)
          for (const cz2 of [-0.16, 0.16]) {
            const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 4), steelM)
            chain.position.set(kx + sx, gy + 1.37, kz + cz2)
            staticRoot.add(chain)
          }
        }
      }

      // ---- ОБЕЛИСК «Аллея героев» ----
      {
        const [ox, oz] = P(12, 6)
        const base = new THREE.Mesh(boxGeo, stoneM)
        base.scale.set(1.3, 0.5, 1.3)
        base.position.set(ox, gy + 0.25, oz)
        base.castShadow = hi; base.receiveShadow = hi
        staticRoot.add(base)
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.6, 4), stoneM)
        pillar.position.set(ox, gy + 1.8, oz)
        pillar.rotation.y = Math.PI / 4
        pillar.castShadow = hi
        staticRoot.add(pillar)
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), redM)
        star.position.set(ox, gy + 3.35, oz)
        star.rotation.y = Math.PI / 4
        star.castShadow = hi
        staticRoot.add(star)
        colliders.push({ kind: 'box', cx: ox, cz: oz, y0: gy, y1: gy + 3.4, hx: 0.65, hz: 0.65 })
      }

      // ---- ЩИТ ЛАГЕРЯ у входа (Р-22 от ЛУГОВОГО) ----
      {
        const [ex, ez] = P(28, 38)
        for (const sx of [-0.5, 0.5]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 2.4, 6), log2M)
          post.position.set(ex + sx, gy + 1.2, ez)
          post.castShadow = hi
          staticRoot.add(post)
        }
        const board = textPanel(2.6, 1.3, (gc, w2, h2) => {
          gc.fillStyle = '#8a6a42'; gc.fillRect(0, 0, w2, h2)
          gc.strokeStyle = '#3a2a18'; gc.lineWidth = 6
          gc.strokeRect(6, 6, w2 - 12, h2 - 12)
          gc.fillStyle = '#ffd9a0'
          gc.font = 'bold 52px Arial'
          gc.textAlign = 'center'; gc.textBaseline = 'middle'
          gc.fillText('ПИОНЕРЛАГЕРЬ «ВЁСНА»', w2 / 2, 38)
          gc.font = 'bold 26px Arial'
          gc.fillStyle = '#fff4dc'
          gc.fillText('кружок юных техников · дрон «ФИЛИН» в столовой', w2 / 2, 86)
          gc.font = 'bold 22px Arial'
          gc.fillText('Р-22 ← ЛУГОВОЕ · берегите природу', w2 / 2, 118)
        })
        board.position.set(ex, gy + 1.85, ez)
        board.rotation.y = -0.65
        staticRoot.add(board)
        colliders.push({ kind: 'box', cx: ex, cz: ez, y0: gy, y1: gy + 2.4, hx: 0.15, hz: 0.15 })
      }

      // ---- дорожка от входа к линейке: плиты-«пенёчки» ----
      for (let i = 0; i < 7; i++) {
        const t = i / 6
        const px = 28 - t * 12, pz = 38 - t * 30
        const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 10), pathM)
        slab.position.set(CX + px, gy + 0.04, CZ + pz)
        slab.receiveShadow = hi
        staticRoot.add(slab)
      }
    }
  }

  // ============================================================
  // v49 «ВЕЕР»: МЕТЕОСТАНЦИЯ «ВЕЕР» — 23-я локация, высшая точка
  // острова. Решётчатая мачта 12 м с ЖИВЫМИ приборами (анимация
  // в game.ts по meteoAnim): анемометр — 3 чашки, крутятся тем
  // быстрее, чем злее погода; флюгер — стрелка, держит «ветер»
  // (медленно блуждающее направление с порывами). Будка-психрометр
  // Слосская (белая, жалюзи, двойная крышка), осадкомер, щит АКБ,
  // домик наблюдателя (вход, окно, печная труба) с лутом.
  // Табличка у южного края плато. Всё вручную (kind 'meteo' —
  // skip в циклах пропсов/бочек, деревья чистит onRoadOrTown
  // radius 16 + 12).
  // ============================================================
  {
    const mt = towns.find(t => t.kind === 'meteo')
    if (mt) {
      const gy = METEO.baseH
      const P = (dx: number, dz: number) => [METEO.x + dx, METEO.z + dz] as [number, number]
      const steelMat = lam(0x9aa0a6)
      const steel2Mat = lam(0x61666e)
      const whiteMat = lam(0xe8e6de)
      const woodMat = lam(0x6e5236)
      const wood2Mat = lam(0x7d5838)
      const roofMat = lam(0x51554f)
      const darkMat = new THREE.MeshBasicMaterial({ color: 0x241f1a })
      const concMat = lam(0x8f8b84)
      const redMat = lam(0xb03028)

      // ---- МАЧТА: 3 телескопических сегмента + муфты + оттяжки ----
      const [mx, mz] = P(0, 0)
      {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.3, 12), concMat)
        base.position.set(mx, gy + 0.15, mz)
        base.castShadow = hi; base.receiveShadow = hi
        staticRoot.add(base)
        const segs: [number, number, number][] = [
          [0.19, 4.0, gy + 2.0],
          [0.14, 4.0, gy + 6.0],
          [0.09, 4.0, gy + 10.0],
        ]
        for (const [r, h, y] of segs) {
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.015, h, 8), steelMat)
          seg.position.set(mx, y, mz)
          seg.castShadow = hi
          staticRoot.add(seg)
        }
        for (const [r, y] of [[0.24, gy + 4.0], [0.19, gy + 8.0]] as [number, number][]) {
          const muff = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.34, 8), steel2Mat)
          muff.position.set(mx, y, mz)
          staticRoot.add(muff)
        }
        colliders.push({ kind: 'cylinder', cx: mx, cz: mz, y0: gy, y1: gy + METEO.mastH, r: 0.3 })
        // оттяжки: 3 троса от верхушки к анкерам (визуал, тонкие)
        const topY = gy + METEO.mastH
        for (const a of [Math.PI / 2, Math.PI / 2 + 2.094, Math.PI / 2 + 4.189]) {
          const ax = mx + Math.cos(a) * 4.6, az = mz + Math.sin(a) * 4.6
          const dx = ax - mx, dy = gy - topY, dz = az - mz
          const len = Math.hypot(dx, dy, dz)
          const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, len, 4), steel2Mat)
          wire.position.set((mx + ax) / 2, (topY + gy) / 2, (mz + az) / 2)
          wire.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(dx / len, dy / len, dz / len),
          )
          staticRoot.add(wire)
          const anchor = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 6), steel2Mat)
          anchor.position.set(ax, gy + 0.25, az)
          staticRoot.add(anchor)
        }
        // шапка-громоотвод
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), redMat)
        cap.position.set(mx, topY + 0.5, mz)
        staticRoot.add(cap)
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 4), steelMat)
        rod.position.set(mx, topY + 0.24, mz)
        staticRoot.add(rod)
      }

      // ---- АНЕМОМЕТР: 3 чашки на крестовине (meteoAnim.anemometer) ----
      {
        const g = new THREE.Group()
        g.position.set(mx, gy + METEO.mastH + 0.62, mz)
        const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.55, 6), steelMat)
        g.add(axis)
        for (let i = 0; i < 3; i++) {
          const a = i / 3 * Math.PI * 2
          const spoke = new THREE.Mesh(boxGeo, steelMat)
          spoke.scale.set(0.4, 0.022, 0.022)
          spoke.rotation.y = a
          spoke.position.set(Math.cos(a) * 0.2, 0.1, -Math.sin(a) * 0.2)
          g.add(spoke)
          const cup = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 5), redMat)
          cup.position.set(Math.cos(a) * 0.4, 0.1, -Math.sin(a) * 0.4)
          g.add(cup)
        }
        // v52 «МЁРТВЫЕ ПРИБОРЫ»: в scene, не в staticRoot (см. конус ВПП)
        scene.add(g)
        meteoAnim.anemometer = g
      }

      // ---- ФЛЮГЕР: стрелка-плавник (meteoAnim.vane) ----
      {
        const g = new THREE.Group()
        g.position.set(mx, gy + METEO.mastH - 1.15, mz)
        // ось-втулка
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 6), steel2Mat)
        g.add(hub)
        // «нос» — конус навстречу ветру (локальный +X)
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 6), steelMat)
        nose.rotation.z = -Math.PI / 2
        nose.position.set(0.32, 0, 0)
        g.add(nose)
        // хвост — два расходящихся плавника
        for (const s of [-1, 1]) {
          const fin = new THREE.Mesh(boxGeo, redMat)
          fin.scale.set(0.42, 0.2, 0.025)
          fin.position.set(-0.34, 0, s * 0.09)
          fin.rotation.y = s * 0.28
          g.add(fin)
        }
        // v52 «МЁРТВЫЕ ПРИБОРЫ»: в scene, не в staticRoot (см. конус ВПП)
        scene.add(g)
        meteoAnim.vane = g
      }

      // ---- ДОМИК НАБЛЮДАТЕЛЯ: 4.2×3.4, дверь с юга, окно восток ----
      {
        const [hx, hz] = P(6.5, 4)
        const W2 = 4.2, D2 = 3.4, H2 = 2.5, T2 = 0.15
        const dW = 0.95, dH = 2.05
        const sides: [number, number, number, number, boolean][] = [
          [0, -D2 / 2, W2, T2, false],   // север
          [W2 / 2, 0, T2, D2, false],    // восток
          [0, D2 / 2, W2, T2, true],     // юг — дверь
          [-W2 / 2, 0, T2, D2, false],   // запад
        ]
        for (const [dx, dz, sx, sz, door] of sides) {
          const wx = hx + dx, wz = hz + dz
          if (door) {
            const segW = (W2 - dW) / 2
            addWall(wx - (dW / 2 + segW / 2), gy + H2 / 2, wz, segW, H2, T2, 0, woodMat)
            addWall(wx + (dW / 2 + segW / 2), gy + H2 / 2, wz, segW, H2, T2, 0, woodMat)
            addWall(wx, gy + (dH + H2) / 2, wz, dW, H2 - dH, T2, 0, woodMat)
            // наличники
            addTrim(wx - (dW / 2 + 0.08), gy + dH / 2, wz, 0.16, dH, T2 + 0.12)
            addTrim(wx + (dW / 2 + 0.08), gy + dH / 2, wz, 0.16, dH, T2 + 0.12)
            addTrim(wx, gy + dH + 0.08, wz, dW + 0.32, 0.16, T2 + 0.12)
            // тёмная глубина проёма
            const back = new THREE.Mesh(boxGeo, darkMat)
            back.scale.set(dW - 0.04, dH - 0.04, 0.05)
            back.position.set(wx, gy + dH / 2, wz)
            staticRoot.add(back)
          } else {
            addWall(wx, gy + H2 / 2, wz, sx, H2, sz, 0, woodMat)
          }
        }
        // окно на восточной стене (тёмное, с рамой)
        {
          const wnd = new THREE.Mesh(boxGeo, darkMat)
          wnd.scale.set(0.06, 0.75, 0.95)
          wnd.position.set(hx + W2 / 2 + 0.02, gy + 1.45, hz)
          staticRoot.add(wnd)
          const frame = new THREE.Mesh(boxGeo, wood2Mat)
          frame.scale.set(0.05, 0.87, 1.07)
          frame.position.set(hx + W2 / 2 - 0.01, gy + 1.45, hz)
          staticRoot.add(frame)
        }
        // пол
        const fl = new THREE.Mesh(boxGeo, wood2Mat)
        fl.scale.set(W2 - 2 * T2 + 0.08, 0.08, D2 - 2 * T2 + 0.08)
        fl.position.set(hx, gy + 0.04, hz)
        fl.receiveShadow = hi
        staticRoot.add(fl)
        // двускатная крыша + конёк + труба
        for (const s of [-1, 1]) {
          const slope = new THREE.Mesh(boxGeo, roofMat)
          slope.scale.set(W2 + 0.5, 0.1, 2.15)
          slope.position.set(hx, gy + H2 + 0.62, hz + s * 0.83)
          slope.rotation.x = s * 0.42
          slope.castShadow = hi
          staticRoot.add(slope)
        }
        const ridge = new THREE.Mesh(boxGeo, wood2Mat)
        ridge.scale.set(W2 + 0.56, 0.14, 0.24)
        ridge.position.set(hx, gy + H2 + 1.05, hz)
        ridge.castShadow = hi
        staticRoot.add(ridge)
        const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.75, 8), concMat)
        chimney.position.set(hx + 1.35, gy + H2 + 1.0, hz - 0.6)
        chimney.castShadow = hi
        staticRoot.add(chimney)
        // коллайдер кровли (плоский AABB по следу — парашютист садится)
        colliders.push({ kind: 'box', cx: hx, cz: hz, y0: gy + H2, y1: gy + H2 + 0.14, hx: W2 / 2 + 0.25, hz: D2 / 2 + 0.25 })
        // крыльцо-ступень у двери
        const step = new THREE.Mesh(boxGeo, concMat)
        step.scale.set(dW + 0.5, 0.16, 0.7)
        step.position.set(hx, gy + 0.08, hz + D2 / 2 + 0.3)
        step.receiveShadow = hi
        staticRoot.add(step)
        colliders.push({ kind: 'box', cx: hx, cz: hz + D2 / 2 + 0.3, y0: gy, y1: gy + 0.16, hx: (dW + 0.5) / 2, hz: 0.35 })
        // лут внутри домика (v49: гарантированный — фирменная точка
        // локации, как шхеры v48: экспедиция на высшую точку не
        // должна остаться пустой из-за 22%-пропуска)
        lootSpots.push({ x: hx - 1.2, z: hz - 0.7, y: gy + 0.3, tier: 'mid', inside: true, guaranteed: true })
        lootSpots.push({ x: hx + 1.1, z: hz + 0.5, y: gy + 0.3, tier: 'common', inside: true, guaranteed: true })
      }

      // ---- БУДКА-ПСИХРОМЕТР СЛОССКАЯ: жалюзи + двойная крышка ----
      {
        const [bx, bz] = P(-5.5, 4.5)
        for (const [ox, oz] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]] as [number, number][]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.25, 6), wood2Mat)
          leg.position.set(bx + ox, gy + 0.62, bz + oz)
          leg.castShadow = hi
          staticRoot.add(leg)
        }
        const body = new THREE.Mesh(boxGeo, whiteMat)
        body.scale.set(1.15, 0.95, 1.15)
        body.position.set(bx, gy + 1.72, bz)
        body.castShadow = hi; body.receiveShadow = hi
        staticRoot.add(body)
        // жалюзи-планки по 4 сторонам (вентилируемая будка)
        for (const [dx, dz, sx, sz] of [[0, -0.61, 1.0, 0.05], [0, 0.61, 1.0, 0.05], [-0.61, 0, 0.05, 1.0], [0.61, 0, 0.05, 1.0]] as [number, number, number, number][]) {
          for (let i = 0; i < 4; i++) {
            const slat = new THREE.Mesh(boxGeo, whiteMat)
            slat.scale.set(sx, 0.13, sz)
            slat.position.set(bx + dx, gy + 1.38 + i * 0.21, bz + dz)
            slat.rotation.x = dz !== 0 ? 0.35 : 0
            slat.rotation.z = dx !== 0 ? 0.35 : 0
            staticRoot.add(slat)
          }
        }
        // двойная крышка (воздушная прослойка)
        const lid1 = new THREE.Mesh(boxGeo, whiteMat)
        lid1.scale.set(1.35, 0.07, 1.35)
        lid1.position.set(bx, gy + 2.24, bz)
        lid1.castShadow = hi
        staticRoot.add(lid1)
        const lid2 = new THREE.Mesh(boxGeo, whiteMat)
        lid2.scale.set(1.5, 0.09, 1.5)
        lid2.position.set(bx, gy + 2.38, bz)
        lid2.castShadow = hi
        staticRoot.add(lid2)
        colliders.push({ kind: 'box', cx: bx, cz: bz, y0: gy, y1: gy + 2.4, hx: 0.75, hz: 0.75 })
      }

      // ---- ОСАДКОМЕР: столбик + ведро-воронка ----
      {
        const [px2, pz2] = P(-3, -6.5)
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.95, 6), wood2Mat)
        post.position.set(px2, gy + 0.48, pz2)
        post.castShadow = hi
        staticRoot.add(post)
        const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.4, 10), steelMat)
        bucket.position.set(px2, gy + 1.12, pz2)
        bucket.castShadow = hi
        staticRoot.add(bucket)
        const funnel = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 10, 1, true), steel2Mat)
        funnel.position.set(px2, gy + 1.38, pz2)
        staticRoot.add(funnel)
        colliders.push({ kind: 'cylinder', cx: px2, cz: pz2, y0: gy, y1: gy + 1.2, r: 0.16 })
      }

      // ---- ЩИТ АКБ: металлический ящик с лутом ----
      {
        const [cx2, cz2] = P(5, -5.5)
        const box = new THREE.Mesh(boxGeo, steel2Mat)
        box.scale.set(0.95, 1.05, 0.6)
        box.position.set(cx2, gy + 0.55, cz2)
        box.castShadow = hi; box.receiveShadow = hi
        staticRoot.add(box)
        const lid = new THREE.Mesh(boxGeo, steelMat)
        lid.scale.set(1.02, 0.09, 0.68)
        lid.position.set(cx2, gy + 1.12, cz2)
        lid.castShadow = hi
        staticRoot.add(lid)
        // молниеобразующая наклейка-табличка
        const mark = new THREE.Mesh(boxGeo, redMat)
        mark.scale.set(0.22, 0.22, 0.05)
        mark.position.set(cx2, gy + 0.8, cz2 + 0.31)
        staticRoot.add(mark)
        colliders.push({ kind: 'box', cx: cx2, cz: cz2, y0: gy, y1: gy + 1.15, hx: 0.51, hz: 0.34 })
        lootSpots.push({ x: cx2, z: cz2 + 0.9, y: gy + 0.3, tier: 'mid', inside: false, guaranteed: true })
      }

      // ---- ТАБЛИЧКА у южного края плато (атлас знаков) ----
      {
        const [sx, sz] = P(1.5, 13.5)
        const g = new THREE.Group()
        g.position.set(sx, gy + 0.1, sz)
        g.rotation.y = 0.1
        for (const px of [-0.95, 0.95]) {
          const pole = new THREE.Mesh(signPoleGeo, signPoleMat)
          pole.position.set(px, 1.3, 0)
          pole.castShadow = hi
          g.add(pole)
        }
        const panel = textPanel(2.1, 1.25, (gc, w, h) => {
          gc.fillStyle = '#0e4a3a'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#ffe066'
          gc.lineWidth = 6
          gc.strokeRect(8, 8, w - 16, h - 16)
          gc.fillStyle = '#ffffff'
          gc.font = 'bold 22px Arial'
          gc.textAlign = 'center'
          gc.fillText('МЕТЕОСТАНЦИЯ «ВЕЕР»', w / 2, 38)
          gc.font = 'bold 16px Arial'
          gc.fillStyle = '#ffe066'
          gc.fillText('ВЫСОТА 27 М · ОСН. 1949', w / 2, 66)
          gc.fillStyle = '#dfe8df'
          gc.font = '12px Arial'
          gc.fillText('МАЧТА 12 М · АНЕМОМЕТР', w / 2, h - 20)
        })
        panel.position.set(0, 1.95, 0.05)
        g.add(panel)
        staticRoot.add(g)
        colliders.push({ kind: 'cylinder', cx: sx, cz: sz, y0: gy, y1: gy + 2.6, r: 0.13 })
      }

      // ---- v52 «СТРЕЛА»/v67 «СЕТЬ»: СМОТРОВАЯ БАШНЯ-ХАБ + СТАРТ
      // ДВУХ ТРОСОВ (винт-лестница вокруг ствола — паттерн ФЛАГМАН
      // Т3; палуба-кольцо, проёмы перил у прихода лестницы и у
      // СТАРТОВ ОБОИХ тросов; вылет-консоли с анкерами за краем
      // палубы: «СТРЕЛА» — на ЛУГОВОЕ (восток), «ВЁСНА» — на лагерь
      // (СЗ) — башня работает узлом сети)
      {
        const [tx, tz] = P(11, 10.5)
        const DECK = 6.0
        const R = 1.25            // радиус винта (ступени 0.2..2.3 — врезаются в ствол)
        const N = 19, rise = 0.3  // 19×0.3 = 5.7; палуба 6.0 — шаг 0.3 вверх
        const DA = Math.PI * 2 / N
        const a0 = -2.33            // подход с ЮЗ (от центра станции)
        const au = Math.atan2(ZIPLINE.ax - tx, ZIPLINE.az - tz) // курс на финиш «СТРЕЛЫ»
        // v67: курс на анкер 2-й линии «ВЁСНА» (СЗ сторона башни)
        const au2 = Math.atan2(ZIPLINES[1].ax - tx, ZIPLINES[1].az - tz)
        // ствол-опора (толстый — ступени врезаются в него; чуть выше
        // палубы держит консоль)
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, DECK + 1.2, 10), woodMat)
        trunk.position.set(tx, gy + (DECK + 1.2) / 2, tz)
        trunk.castShadow = hi
        staticRoot.add(trunk)
        colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: gy, y1: gy + DECK + 1.2, r: 0.36 })
        const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.3, 10), concMat)
        boot.position.set(tx, gy + 0.15, tz)
        boot.receiveShadow = hi
        staticRoot.add(boot)
        // винт-лестница: консольные ступени, врезанные в ствол;
        // кронштейн-ребро каждые 3 ступени «привязывает» винт (урок
        // VLM v52: без частых рёбер читалось «висит в воздухе»)
        for (let i = 0; i < N; i++) {
          const a = a0 + i * DA
          const sx = tx + Math.cos(a) * R
          const sz = tz + Math.sin(a) * R
          const y1 = gy + rise * (i + 1)
          const step = new THREE.Mesh(boxGeo, wood2Mat)
          step.scale.set(2.1, rise, 1.05)
          step.position.set(sx, y1 - rise / 2, sz)
          step.rotation.y = -a
          step.castShadow = hi; step.receiveShadow = hi
          staticRoot.add(step)
          const hx = Math.abs(Math.sin(a)) * 0.52 + Math.abs(Math.cos(a)) * 1.05
          const hz = Math.abs(Math.cos(a)) * 0.52 + Math.abs(Math.sin(a)) * 1.05
          // v53 «ПОДЪЁМ»: stair — винт башни «СТРЕЛА» проходим (порог 1.25)
          colliders.push({ kind: 'box', cx: sx, cz: sz, y0: y1 - rise, y1, hx, hz, stair: true })
          if (i % 3 === 0) {
            const bx = tx + Math.cos(a) * 1.0
            const bz = tz + Math.sin(a) * 1.0
            const br = new THREE.Mesh(boxGeo, steel2Mat)
            br.scale.set(1.7, 0.5, 0.16)
            br.position.set(bx, y1 - rise - 0.25, bz)
            br.rotation.y = -a
            staticRoot.add(br)
          }
        }
        // палуба-кольцо (10 широких сегментов, ШИРЕ винта — читается
        // кольцом с палубы и с земли; перила с проёмами: приход
        // лестницы ЮЗ ±0.42 и секторы СТАРТОВ ОБОИХ тросов ±0.4)
        const arrival = (a0 + (N - 1) * DA) % (Math.PI * 2)
        const auN = au % (Math.PI * 2)
        // v67: сектор 2-го анкера («ВЁСНА») — тоже без перил
        const au2N = au2 % (Math.PI * 2)
        const platY = gy + DECK
        const PR = 1.5              // радиус кольца палубы (0.35..2.65)
        const SEGN = 10
        for (let i = 0; i < SEGN; i++) {
          const a = (i + 0.5) / SEGN * Math.PI * 2
          let daA = Math.abs(a - arrival)
          if (daA > Math.PI) daA = Math.PI * 2 - daA
          let daU = Math.abs(a - auN)
          if (daU > Math.PI) daU = Math.PI * 2 - daU
          let daU2 = Math.abs(a - au2N)
          if (daU2 > Math.PI) daU2 = Math.PI * 2 - daU2
          const railHere = daA > 0.42 && daU > 0.4 && daU2 > 0.4
          // v53 «ПОДЪЁМ»: ОТКРЫТАЯ ПОЛОВИНА палубы в секторе винта:
          // узкий люк не решал спуск (floor держала палуба над
          // всеми 19 ступенями — винт целиком под кольцом).
          // Полукруг открыт: подъём/спуск свободны; закрытая
          // половина с перилами — рабочая палуба башни
          const hatch = daA < 1.9
          if (hatch) continue
          const cxp = tx + Math.cos(a) * PR
          const czp = tz + Math.sin(a) * PR
          const segLen = 2 * Math.PI * PR / SEGN - 0.09
          const seg = new THREE.Mesh(boxGeo, woodMat)
          seg.scale.set(2.3, 0.18, segLen)
          seg.position.set(cxp, platY - 0.09, czp)
          seg.rotation.y = -a
          seg.castShadow = hi; seg.receiveShadow = hi
          staticRoot.add(seg)
          const hx = Math.abs(Math.sin(a)) * (segLen / 2) + Math.abs(Math.cos(a)) * 1.15
          const hz = Math.abs(Math.cos(a)) * (segLen / 2) + Math.abs(Math.sin(a)) * 1.15
          // v53: stair — выход с винта на палубу (голова проходит
          // сквозь кольцо над верхними ступенями без WALL-пуша)
          colliders.push({ kind: 'box', cx: cxp, cz: czp, y0: platY - 0.18, y1: platY, hx, hz, stair: true })
          if (railHere) {
            const post = new THREE.Mesh(boxGeo, steel2Mat)
            post.scale.set(0.09, 0.95, 0.09)
            post.position.set(tx + Math.cos(a) * (PR + 1.0), platY + 0.48, tz + Math.sin(a) * (PR + 1.0))
            staticRoot.add(post)
            const rail = new THREE.Mesh(boxGeo, wood2Mat)
            rail.scale.set(0.09, 0.09, segLen)
            rail.position.set(tx + Math.cos(a) * (PR + 1.0), platY + 0.95, tz + Math.sin(a) * (PR + 1.0))
            rail.rotation.y = -a
            staticRoot.add(rail)
            // средний прогон перил — читается непрерывным ограждением
            const rail2 = new THREE.Mesh(boxGeo, wood2Mat)
            rail2.scale.set(0.07, 0.07, segLen)
            rail2.position.set(tx + Math.cos(a) * (PR + 1.0), platY + 0.55, tz + Math.sin(a) * (PR + 1.0))
            rail2.rotation.y = -a
            staticRoot.add(rail2)
            colliders.push({ kind: 'box', cx: tx + Math.cos(a) * (PR + 1.0), cz: tz + Math.sin(a) * (PR + 1.0), y0: platY, y1: platY + 1.0, hx: 0.1, hz: 0.1 })
          }
        }
        // v52 (VLM-волна 2): раскосы кольца палубы — 5 диагональных
        // тяг от ствола под палубу + 2 косых кронштейна верхних
        // витков (без них кольцо читалось «приклеенным»)
        for (let i = 0; i < 5; i++) {
          const a = au + Math.PI * 0.35 + i * (Math.PI * 2 / 5)
          const topX = tx + Math.cos(a) * (PR + 0.5)
          const topZ = tz + Math.sin(a) * (PR + 0.5)
          const topY = platY - 0.16
          const botY = gy + 3.7
          const dx = topX - tx, dy = topY - botY, dz = topZ - tz
          const len = Math.hypot(dx, dy, dz)
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, len, 5), steel2Mat)
          rod.position.set((tx + topX) / 2, (botY + topY) / 2, (tz + topZ) / 2)
          rod.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(dx / len, dy / len, dz / len),
          )
          staticRoot.add(rod)
        }
        for (const si of [13, 16]) {
          const aa = a0 + si * DA
          const sx = tx + Math.cos(aa) * 2.0
          const sz = tz + Math.sin(aa) * 2.0
          const sy = gy + rise * (si + 1)
          const botY = gy + 1.9
          const dx = sx - tx, dy = sy - botY, dz = sz - tz
          const len = Math.hypot(dx, dy, dz)
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, len, 5), steel2Mat)
          rod.position.set((tx + sx) / 2, (botY + sy) / 2, (tz + sz) / 2)
          rod.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(dx / len, dy / len, dz / len),
          )
          staticRoot.add(rod)
        }
        // вылет-консоль анкера: горизонтальная балка ствол→анкер
        // (+0.75 над палубой) + диагональная тяга от топа ствола
        const armY = gy + DECK + 0.75
        const armLen = Math.hypot(ZIPLINE.ax - tx, ZIPLINE.az - tz)
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, armLen, 6), steelMat)
        arm.position.set((tx + ZIPLINE.ax) / 2, armY, (tz + ZIPLINE.az) / 2)
        arm.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3((ZIPLINE.ax - tx) / armLen, 0, (ZIPLINE.az - tz) / armLen),
        )
        arm.castShadow = hi
        staticRoot.add(arm)
        {
          const dx = ZIPLINE.ax - tx, dy = armY - (gy + DECK + 1.2), dz = ZIPLINE.az - tz
          const len = Math.hypot(dx, dy, dz)
          const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 5), steel2Mat)
          tie.position.set((tx + ZIPLINE.ax) / 2, (gy + DECK + 1.2 + armY) / 2, (tz + ZIPLINE.az) / 2)
          tie.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(dx / len, dy / len, dz / len),
          )
          staticRoot.add(tie)
        }
        // анкер-муфта (трос стартует здесь)
        const anchor = new THREE.Mesh(boxGeo, steelMat)
        anchor.scale.set(0.26, 0.26, 0.26)
        anchor.position.set(ZIPLINE.ax, ZIPLINE.ay, ZIPLINE.az)
        anchor.castShadow = hi
        staticRoot.add(anchor)
        // ---- v67 «СЕТЬ»: 2-я консоль-анкер «ВЁСНА» (СЗ сторона,
        // напротив «СТРЕЛЫ» — башня = узел сети). Та же балка
        // ствол→анкер (+0.75 над палубой) + своя диагональная тяга
        // от топа ствола: две консоли читаются крестом креплений
        {
          const z2 = ZIPLINES[1]
          const armLen2 = Math.hypot(z2.ax - tx, z2.az - tz)
          const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, armLen2, 6), steelMat)
          arm2.position.set((tx + z2.ax) / 2, armY, (tz + z2.az) / 2)
          arm2.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3((z2.ax - tx) / armLen2, 0, (z2.az - tz) / armLen2),
          )
          arm2.castShadow = hi
          staticRoot.add(arm2)
          const dx = z2.ax - tx, dy = armY - (gy + DECK + 1.2), dz = z2.az - tz
          const len = Math.hypot(dx, dy, dz)
          const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 5), steel2Mat)
          tie.position.set((tx + z2.ax) / 2, (gy + DECK + 1.2 + armY) / 2, (tz + z2.az) / 2)
          tie.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(dx / len, dy / len, dz / len),
          )
          staticRoot.add(tie)
          const anchor2 = new THREE.Mesh(boxGeo, steelMat)
          anchor2.scale.set(0.26, 0.26, 0.26)
          anchor2.position.set(z2.ax, z2.ay, z2.az)
          anchor2.castShadow = hi
          staticRoot.add(anchor2)
        }
        // щит на палубе: хаб-указатель ОБЕИХ линий (лицом к приходу)
        {
          const sg = new THREE.Group()
          sg.position.set(tx + Math.cos(arrival) * 1.1, platY, tz + Math.sin(arrival) * 1.1)
          sg.rotation.y = Math.atan2(Math.cos(arrival), Math.sin(arrival))
          const sp = new THREE.Mesh(boxGeo, steel2Mat)
          sp.scale.set(0.07, 1.15, 0.07)
          sp.position.set(0, 0.6, 0)
          sg.add(sp)
          const panel = textPanel(1.5, 0.9, (gc, w, h) => {
            gc.fillStyle = '#5a3a20'
            gc.fillRect(0, 0, w, h)
            gc.strokeStyle = '#ffe066'
            gc.lineWidth = 5
            gc.strokeRect(6, 6, w - 12, h - 12)
            gc.fillStyle = '#ffffff'
            gc.font = 'bold 20px Arial'
            gc.textAlign = 'center'
            gc.fillText('ТРОС «СТРЕЛА»', w / 2, 26)
            gc.font = 'bold 15px Arial'
            gc.fillStyle = '#ffe066'
            gc.fillText('→ ЛУГОВОЕ · 138 М', w / 2, 50)
            gc.fillText('← ЛАГЕРЬ «ВЁСНА» · 106 М', w / 2, 68)
            gc.font = '12px Arial'
            gc.fillStyle = '#e8dcc8'
            gc.fillText('[F] у анкера — ПОЕХАЛИ', w / 2, h - 16)
          })
          panel.position.set(0, 1.35, 0.02)
          sg.add(panel)
          staticRoot.add(sg)
          colliders.push({ kind: 'cylinder', cx: sg.position.x, cz: sg.position.z, y0: platY, y1: platY + 1.8, r: 0.09 })
        }
        // награда за подъём: лут на палубе (у сектора старта)
        lootSpots.push({ x: tx + Math.cos(au) * 1.0, z: tz + Math.sin(au) * 1.0, y: platY + 0.25, tier: 'mid', inside: false })
      }
    }
  }

  // ============================================================
  // v52 «СТРЕЛА»/v67 «СЕТЬ»: ТРОСЫ ВСЕХ 5 ЛИНИЙ (сегменты с провисом
  // + вымпелы) и ФИНИШИ — приёмные столбы с тормозным брусом,
  // гравийная площадка, щит-указатель «ОТКУДА · N М ↑», скамейка/
  // поленница, лут-привал. Геометрия СТАРТОВ (анкеры) — в блоках
  // своих локаций (МЕТЕО-башня — 2 консоли-хаб, крыша ВЫСОТКИ,
  // кабина ФАКЕЛА, кольцо Т3 ВЕТРОПАРКА); физика — zipline.ts
  // ============================================================
  {
    const cableMat = lam(0x4a4e52)
    const flagMat = new THREE.MeshLambertMaterial({ color: 0xc03028, side: THREE.DoubleSide })
    const woodMat2 = lam(0x6e5236)
    const wood2Mat2 = lam(0x7d5838)
    const logMat = lam(0x8a6a44)
    // щит финиша: [имя линии] → откуда подъём (обратный путь)
    const finishInfo: Record<string, [string, string]> = {
      'СТРЕЛА': ['МЕТЕО «ВЕЕР»', 'ПОДЪЁМ — ВИНТ-ЛЕСТНИЦА БАШНИ'],
      'ВЁСНА': ['МЕТЕО «ВЕЕР»', 'ПОДЪЁМ — ВИНТ-ЛЕСТНИЦА БАШНИ'],
      'МАГИСТРАЛЬ': ['ВЫСОТКА «КОЛЬЦО»', 'ПОДЪЁМ — ЛЕСТНИЦА СЗ / [F] ЛЮЛЬКА'],
      'ФАКЕЛ': ['ВЫШКА «ФАКЕЛ»', 'ПОДЪЁМ — 2 МАРША · РСП НАВЕРХУ'],
      // СЕВЕР': ['ВЕТРОПАРК «СЕВЕРНЫЙ» Т3', 'ПОДЪЁМ — ВИНТ-ЛЕСТНИЦА Т3'],
      'ПОБЕГ': ['ТЮРЬМА «ЮЖНАЯ» · ЮВ ВЫШКА', 'ПОДЪЁМ — ЛЕСТНИЦА ВЫШКИ / [F] У ПАРАПЕТА'],
    }
    for (const li of ZIPLINES) {
      const A = new THREE.Vector3(li.ax, li.ay, li.az)
      const B = new THREE.Vector3(li.bx, li.by, li.bz)
      const yaw = Math.atan2(B.x - A.x, B.z - A.z)   // курс трассы
      const L = Math.hypot(B.x - A.x, B.z - A.z)
      const pt = (t: number) => new THREE.Vector3(
        A.x + (B.x - A.x) * t,
        A.y + (B.y - A.y) * t - li.sag * Math.sin(Math.PI * t),
        A.z + (B.z - A.z) * t,
      )
      // трос: сегменты-цилиндры ~5.4 м (длинные линии — длиннее
      // набор), ориентированные кватернионом
      const SEG = Math.max(26, Math.ceil(L / 5.4))
      for (let i = 0; i < SEG; i++) {
        const p1 = pt(i / SEG), p2 = pt((i + 1) / SEG)
        const len = p1.distanceTo(p2)
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 5), cableMat)
        seg.position.copy(p1).add(p2).multiplyScalar(0.5)
        seg.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          p2.clone().sub(p1).normalize(),
        )
        staticRoot.add(seg)
      }
      // красные вымпелы-метки (читаемость трассы с земли/в езде)
      for (let i = 2; i < SEG; i += 4) {
        const p = pt(i / SEG)
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.36), flagMat)
        flag.position.set(p.x, p.y - 0.24, p.z)
        flag.rotation.y = yaw + Math.PI / 2
        staticRoot.add(flag)
        // мачточка-нить от троса к вымпелу
        const twine = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 4), cableMat)
        twine.position.set(p.x, p.y - 0.12, p.z)
        staticRoot.add(twine)
      }
      // ---- ФИНИШ: приёмные столбы + тормозной брус ----
      const gy = terrainHeight(li.bx, li.bz)
      for (const s of [-1, 1]) {
        const px = li.bx + Math.cos(yaw) * 1.15 * s
        const pz = li.bz + Math.sin(yaw) * 1.15 * s
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.3, 8), woodMat2)
        post.position.set(px, gy + 1.15, pz)
        post.castShadow = hi
        staticRoot.add(post)
        colliders.push({ kind: 'cylinder', cx: px, cz: pz, y0: gy, y1: gy + 2.3, r: 0.13 })
      }
      // тормозной брус между столбами (трос приходит ровно в него)
      {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.3, 8), wood2Mat2)
        beam.rotation.z = Math.PI / 2
        beam.rotation.y = yaw
        beam.position.set(li.bx, li.by, li.bz)
        beam.castShadow = hi
        staticRoot.add(beam)
        // тормозные шпонки-«клинья» на брусе (визуальный тормоз)
        for (const off of [-0.7, 0, 0.7]) {
          const wedge = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 6), lam(0xc03028))
          wedge.rotation.z = Math.PI / 2
          wedge.rotation.y = yaw
          wedge.position.set(
            li.bx + Math.sin(yaw) * off,
            li.by - 0.14,
            li.bz + Math.cos(yaw) * off,
          )
          staticRoot.add(wedge)
        }
      }
      // гравийная площадка финиша
      {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.07, 4.2), lam(0x9a948a))
        pad.position.set(li.bx + Math.sin(yaw) * 1.6, gy + 0.035, li.bz + Math.cos(yaw) * 1.6)
        pad.rotation.y = yaw
        pad.receiveShadow = hi
        staticRoot.add(pad)
      }
      // щит «ОТКУДА · N М ↑» (лицом назад по трассе — прибывшему)
      {
        const info = finishInfo[li.name] ?? [li.to, '']
        const g = new THREE.Group()
        g.position.set(li.bx + Math.cos(yaw) * 2.6, gy, li.bz + Math.sin(yaw) * 2.6)
        g.rotation.y = yaw + Math.PI
        const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 6), lam(0x8a9096))
        sp.position.set(0, 0.95, 0)
        g.add(sp)
        const panel = textPanel(1.5, 0.9, (gc, w, h) => {
          gc.fillStyle = '#5a3a20'
          gc.fillRect(0, 0, w, h)
          gc.strokeStyle = '#ffe066'
          gc.lineWidth = 5
          gc.strokeRect(6, 6, w - 12, h - 12)
          gc.fillStyle = '#ffffff'
          gc.font = 'bold 20px Arial'
          gc.textAlign = 'center'
          gc.fillText(`ТРОС «${li.name}»`, w / 2, 30)
          gc.font = 'bold 16px Arial'
          gc.fillStyle = '#ffe066'
          gc.fillText(`${info[0]} · ${Math.round(L)} М ↑`, w / 2, 58)
          gc.font = '12px Arial'
          gc.fillStyle = '#e8dcc8'
          gc.fillText(info[1], w / 2, h - 16)
        })
        panel.position.set(0, 1.45, 0.02)
        g.add(panel)
        staticRoot.add(g)
        colliders.push({ kind: 'cylinder', cx: g.position.x, cz: g.position.z, y0: gy, y1: gy + 1.9, r: 0.1 })
      }
      // скамейка + поленница у финиша (кто ждёт смельчака)
      {
        const bx = li.bx + Math.cos(yaw) * 2.2 - Math.sin(yaw) * 2.4
        const bz = li.bz + Math.sin(yaw) * 2.2 - Math.cos(yaw) * 2.4
        const benchMat = wood2Mat2
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.45), benchMat)
        seat.position.set(bx, gy + 0.45, bz)
        seat.rotation.y = yaw
        seat.castShadow = hi
        staticRoot.add(seat)
        for (const lx of [-0.7, 0.7]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.4), benchMat)
          leg.position.set(bx + Math.sin(yaw) * lx, gy + 0.22, bz + Math.cos(yaw) * lx)
          leg.rotation.y = yaw
          staticRoot.add(leg)
        }
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.3, 0.06), benchMat)
        back.position.set(bx - Math.cos(yaw) * 0.24, gy + 0.72, bz - Math.sin(yaw) * 0.24)
        back.rotation.y = yaw
        staticRoot.add(back)
        colliders.push({ kind: 'box', cx: bx, cz: bz, y0: gy, y1: gy + 0.5, hx: 0.9, hz: 0.3 })
        // поленница: 6 брёвнышек пирамидкой
        const fx = li.bx + Math.cos(yaw) * 2.2 + Math.sin(yaw) * 2.6
        const fz = li.bz + Math.sin(yaw) * 2.2 + Math.cos(yaw) * 2.6
        const rows = [[-0.55, 0.55], [-0.18, 0.18]]
        for (let r = 0; r < 2; r++) for (const off of rows[r]) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.1, 7), logMat)
          log.rotation.z = Math.PI / 2
          log.rotation.y = yaw
          log.position.set(fx + Math.sin(yaw) * off, gy + 0.14 + r * 0.26, fz + Math.cos(yaw) * off)
          log.castShadow = hi
          staticRoot.add(log)
        }
        const logTop = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.1, 7), logMat)
        logTop.rotation.z = Math.PI / 2
        logTop.rotation.y = yaw
        logTop.position.set(fx, gy + 0.54, fz)
        logTop.castShadow = hi
        staticRoot.add(logTop)
        colliders.push({ kind: 'box', cx: fx, cz: fz, y0: gy, y1: gy + 0.7, hx: 0.8, hz: 0.3 })
      }
      // лут у финиша (привал путешественника; длинные линии — жирнее:
      // МАГИСТРАЛЬ/СЕВЕР — mid, короткие — common)
      lootSpots.push({
        x: li.bx + Math.cos(yaw) * 2.0 + Math.sin(yaw) * 1.0,
        z: li.bz + Math.sin(yaw) * 2.0 + Math.cos(yaw) * 1.0,
        y: gy + 0.3,
        tier: (li.name === 'МАГИСТРАЛЬ' || li.name === 'СЕВЕР') ? 'mid' : 'common',
        inside: false,
      })
    }
  }

  // ============================================================
  // v54 «ВЫМПЕЛ»: живые механизмы промысла (объявлены до блока —
  // качалки/факел/свет анимируются в game.ts, как meteoAnim)
  const oilAnim: {
    jacks: { beam: THREE.Object3D; crank: THREE.Object3D }[]
    flame: THREE.Group
    light: THREE.PointLight
  } = {
    jacks: [],
    flame: new THREE.Group(),
    light: new THREE.PointLight(0xff8a33, 0, 0),
  }

  // ============================================================
  // v54 «ВЫМПЕЛ»: НЕФТЕПРОМЫСЕЛ на полуострове над южной бухтой.
  // 24-я локация острова: буровая ВЫШКА с пожарной лестницей-
  // змейкой (6 маршей × 11 ступеней + 5 промежуточных площадок,
  // верхняя палуба +21.5 с военным лутом — награда за подъём),
  // ГАЗОВЫЙ ФАКЕЛ с живым огнём (конус-пламя + PointLight —
  // ориентир днём и ночью, отсвет на воду бухты), 2 КАЧАЛКИ-
  // НАСОСА (живая анимация в game.ts: балансир качает, кривошип
  // крутится), 2 РЕЗЕРВУАРА-цистерны, труба-нефтепровод на
  // опорах, БЫТОВКА оператора (common лут), НАСОСНАЯ-ЩИТОВАЯ
  // (mid + военный щит АКБ). Грунтовка от Разъезда «ПОЛДЕНЬ» —
  // OILFIELD_PATH (лента-митровка как у карьерной, ниже).
  // Физика: ступени/площадки — stair-флаг (паттерн v53 «ПОДЪЁМ»),
  // резервуары — высокие цилиндры (стены), трубы на опорах —
  // тонкие боксы (перешагиваются), оголовок кронблока —
  // «тонкий потолок» (голове мягко)
  // ============================================================
  {
    const of_ = towns.find(t => t.kind === 'oilfield')
    if (of_) {
      const DX = OILFIELD.x, DZ = OILFIELD.z
      const gy = OILFIELD.baseH
      const P = (dx: number, dz: number) => [DX + dx, DZ + dz] as [number, number]
      const steelMat = lam(0x8a8f94)
      const steel2Mat = lam(0x565b60)
      const rustMat = lam(0x8a4f30)
      const rust2Mat = lam(0x743f28)
      const concMat = lam(0x8f8b84)
      const warnMat = lam(0xd9a020)
      const darkMat = new THREE.MeshBasicMaterial({ color: 0x1c1a16 })

      // ---- 1. ГРУНТОВКА (митрованная лента, паттерн карьерной) ----
      {
        const curve = new THREE.CatmullRomCurve3(
          OILFIELD_PATH.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3)
        const NSEG = Math.max(8, Math.ceil(curve.getLength() / 3))
        const rpts = curve.getSpacedPoints(NSEG)
        const HW = 4.25
        const L: number[][] = [], R: number[][] = []
        for (let i = 0; i <= NSEG; i++) {
          const p0 = rpts[Math.max(0, i - 1)], p1 = rpts[Math.min(NSEG, i + 1)]
          let dx = p1.x - p0.x, dz = p1.z - p0.z
          const dl = Math.hypot(dx, dz) || 1e-6
          dx /= dl; dz /= dl
          L.push([rpts[i].x - dz * HW, rpts[i].z + dx * HW])
          R.push([rpts[i].x + dz * HW, rpts[i].z - dx * HW])
        }
        const pos: number[] = [], nrm: number[] = []
        const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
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
        for (let i = 0; i < NSEG; i++) pushQuad(L[i], R[i], R[i + 1], L[i + 1])
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
        const road = new THREE.Mesh(g, lam(0x6e6046))
        road.receiveShadow = hi
        staticRoot.add(road)
        // колеи: тёмный пунктир по обеим сторонам (читается как
        // укатанная грунтовка, как у карьерной)
        const trk = lam(0x5c5240)
        for (let i = 0; i < NSEG; i += 2) {
          for (const s of [-1, 1]) {
            const mx = (rpts[i].x + rpts[i + 1].x) / 2 + (rpts[i + 1].z - rpts[i].z) / (Math.hypot(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z) || 1) * 1.7 * s
            const mz = (rpts[i].z + rpts[i + 1].z) / 2 - (rpts[i + 1].x - rpts[i].x) / (Math.hypot(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z) || 1) * 1.7 * s
            const rut = new THREE.Mesh(boxGeo, trk)
            rut.scale.set(0.9, 0.06, 2.4)
            rut.position.set(mx, terrainHeight(mx, mz) + 0.27, mz)
            rut.rotation.y = Math.atan2(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z)
            rut.receiveShadow = hi
            staticRoot.add(rut)
          }
        }
      }

      // ---- 2. БУРОВАЯ ВЫШКА (решётчатая, 21.5 м) ----
      // ноги: 4 наклонных ствола от ±3.4 (земля) к ±2.3 (верх);
      // лестница-змейка 6-ю маршами по ЮЖНОЙ грани в ДВУХ ДОРОЖКАХ
      // (запад x=59.0 — нечётные марши на север; восток x=61.1 —
      // чётные на юг): дорожки разведены по X, вертикальный ШАГ
      // дорожки 7.04 м — головной клиренс как в здании (пробой
      // v54-debug: одно-дорожечная змейка держала над головой
      // «потолочные» ступени в 1.6 м — подъём запирался на 3-й
      // ступени). Палуба +21.5 с военным лутом
      {
        const TOP = OILFIELD.derrickTop
        // бетонный фундамент-плита
        const pad = new THREE.Mesh(boxGeo, concMat)
        pad.scale.set(9.4, 0.3, 9.4)
        pad.position.set(DX, gy + 0.15, DZ)
        pad.receiveShadow = hi
        staticRoot.add(pad)
        colliders.push({ kind: 'box', cx: DX, cz: DZ, y0: gy, y1: gy + 0.3, hx: 4.7, hz: 4.7, stair: true })
        // ноги: визуал — наклонные стволы (кватернион), физика —
        // 2 яруса вертикальных цилиндров (низ у базовых углов,
        // верх у вершинных ±2.3 — дорожки лестницы x 58.35..61.75
        // между ними не задевают)
        const LEG_BASE = 3.4, LEG_TOP = 2.3
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as [number, number][]) {
          const bx = DX + sx * LEG_BASE, bz = DZ + sz * LEG_BASE
          const tx2 = DX + sx * LEG_TOP, tz2 = DZ + sz * LEG_TOP
          const dy = TOP
          const len = Math.hypot(tx2 - bx, dy, tz2 - bz)
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, len, 7), steelMat)
          leg.position.set((bx + tx2) / 2, gy + dy / 2, (bz + tz2) / 2)
          leg.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3((tx2 - bx) / len, dy / len, (tz2 - bz) / len))
          leg.castShadow = hi
          staticRoot.add(leg)
          // коллайдеры: нижний ярус у базы, верхний — у вершины
          colliders.push({ kind: 'cylinder', cx: bx, cz: bz, y0: gy, y1: gy + TOP / 2 + 1, r: 0.17 })
          colliders.push({ kind: 'cylinder', cx: tx2, cz: tz2, y0: gy + TOP / 2, y1: gy + TOP, r: 0.13 })
        }
        // обвязка-ригели и раскосы на 4 ярусах (визуал); конус
        // сужения ±3.4 → ±2.3 согласован с коллайдерами ног
        const lvl = (k: number) => gy + TOP * k / 4
        const half = (k: number) => 3.4 - 1.1 * k / 4
        for (let k = 1; k <= 3; k++) {
          const h2 = half(k), y = lvl(k)
          for (const [x1, z1, x2, z2] of [[-h2, -h2, h2, -h2], [h2, -h2, h2, h2], [h2, h2, -h2, h2], [-h2, h2, -h2, -h2]] as [number, number, number, number][]) {
            const [ax, az] = P(x1, z1), [bx, bz] = P(x2, z2)
            const len = Math.hypot(bx - ax, bz - az)
            const girt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 5), steel2Mat)
            girt.position.set((ax + bx) / 2, y, (az + bz) / 2)
            girt.rotation.y = Math.PI / 2 - Math.atan2(bz - az, bx - ax)
            girt.rotation.z = Math.PI / 2
            staticRoot.add(girt)
          }
          // диагонали на гранях (Х-раскос — читается решёткой)
          for (const [x1, z1, x2, z2] of [[-h2, -h2, h2, -h2], [h2, -h2, h2, h2], [h2, h2, -h2, h2], [-h2, h2, -h2, -h2]] as [number, number, number, number][]) {
            const [ax, az] = P(x1, z1), [bx, bz] = P(x2, z2)
            const dy = TOP / 4
            const len = Math.hypot(bx - ax, dy, bz - az)
            const br = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 5), steel2Mat)
            br.position.set((ax + bx) / 2, y - dy / 2, (az + bz) / 2)
            br.quaternion.setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              new THREE.Vector3((bx - ax) / len, dy / len, (bz - az) / len))
            staticRoot.add(br)
          }
        }
        // лестница-змейка: 6 МАРШЕЙ × 11 ступеней (0.32 м) = 21.12 м
        // + 0.3 плиты = 21.42, палуба 21.5 (выход в уровень). 5 проме-
        // жуточных площадок на ТЕ ЖЕ уровни, что верхи маршей (без
        // «ступеньки на площадке»). Паттерн: марш (n) → северная
        // площадка → марш (s) → южная → … сменяя направление
        // площадка-промежутка (сталь, stair-флаг)
        const flight = (fx: number, fz: number, baseY: number, steps: number, dirN: boolean) => {
          for (let i = 0; i < steps; i++) {
            const y1 = baseY + 0.32 * (i + 1)
            const off = 0.25 + i * 0.5
            const px = fx, pz = fz + (dirN ? -off : off)
            const st = new THREE.Mesh(boxGeo, steel2Mat)
            st.scale.set(1.3, 0.07, 0.5)
            st.position.set(px, y1 - 0.035, pz)
            st.castShadow = hi; st.receiveShadow = hi
            staticRoot.add(st)
            colliders.push({ kind: 'box', cx: px, cz: pz, y0: y1 - 0.32, y1, hx: 0.65, hz: 0.25, stair: true })
          }
          // косоур (тетива) под ступенями + поручень над ними
          const len = steps * 0.5 + 0.3
          const slope = Math.atan2(0.32 * steps, steps * 0.5)
          const sy = baseY + 0.32 * steps / 2 + 0.1
          const sz = fz + (dirN ? -1 : 1) * (steps * 0.5) / 2
          const stringer = new THREE.Mesh(boxGeo, rustMat)
          stringer.scale.set(0.16, 0.24, len / Math.cos(slope))
          stringer.position.set(fx - 0.72, sy - 0.14, sz)
          stringer.rotation.x = dirN ? -slope : slope
          staticRoot.add(stringer)
          const stringer2 = stringer.clone()
          stringer2.position.x = fx + 0.72
          staticRoot.add(stringer2)
          const rail = new THREE.Mesh(boxGeo, warnMat)
          rail.scale.set(0.07, 0.07, len / Math.cos(slope))
          rail.position.set(fx + 0.78, sy + 0.95, sz)
          rail.rotation.x = dirN ? -slope : slope
          staticRoot.add(rail)
          for (let i = 0; i <= steps; i += 3) {
            const post = new THREE.Mesh(boxGeo, warnMat)
            post.scale.set(0.07, 1.05, 0.07)
            post.position.set(fx + 0.78, baseY + 0.32 * i + 0.5, fz + (dirN ? -1 : 1) * (0.25 + i * 0.5))
            staticRoot.add(post)
          }
        }
        // площадка-промежутка (сталь с рифлением, stair-флаг)
        const platform = (px: number, pz: number, py: number, w: number, d: number) => {
          const pl = new THREE.Mesh(boxGeo, steel2Mat)
          pl.scale.set(w, 0.14, d)
          pl.position.set(px, py - 0.07, pz)
          pl.castShadow = hi; pl.receiveShadow = hi
          staticRoot.add(pl)
          colliders.push({ kind: 'box', cx: px, cz: pz, y0: py - 0.14, y1: py, hx: w / 2, hz: d / 2, stair: true })
        }
        // марши: ДВЕ ДОРОЖКИ (запад x=59.0 — нечётные, на север;
        // восток x=61.1 — чётные, на юг). Высоты маршей:
        // 0.3 → 3.82 → 7.34 → 10.86 → 14.38 → 17.9 (по 3.52 на
        // марш); палуба 21.5 — выход «в уровень» с последней
        // ступенью (21.42). Дорожки разведены по X на 2.1 м —
        // головной клиренс 7.04 м (одно-дорожечная схема билась
        // головой в «потолочные» ступени — проба v54-debug)
        const LANE_W = 59.0, LANE_E = 61.1
        flight(LANE_W, DZ + 5.6, gy + 0.3, 11, true)     // марш 1 (вход с плиты, запад)
        platform(DX, DZ - 0.9, gy + 3.82, 2.6, 2.6)      // северная А
        flight(LANE_E, DZ - 1.2, gy + 3.82, 11, false)   // марш 2 (восток)
        platform(DX, DZ + 5.3, gy + 7.34, 2.6, 2.6)      // южная Б
        flight(LANE_W, DZ + 5.6, gy + 7.34, 11, true)    // марш 3
        platform(DX, DZ - 0.9, gy + 10.86, 2.6, 2.6)     // северная В
        flight(LANE_E, DZ - 1.2, gy + 10.86, 11, false)  // марш 4
        platform(DX, DZ + 5.3, gy + 14.38, 2.6, 2.6)     // южная Г
        flight(LANE_W, DZ + 5.6, gy + 14.38, 11, true)   // марш 5
        platform(DX, DZ - 0.9, gy + 17.9, 2.6, 2.6)      // северная Д
        flight(LANE_E, DZ - 1.2, gy + 17.9, 11, false)   // марш 6 → палуба
        // ВЕРХНЯЯ ПАЛУБА +21.5: настил с перилами по 3 сторонам
        // (север/запад/восток; юг — приход марша 6), кронблок
        const deckY = gy + TOP
        platform(DX, DZ + 1.2, deckY, 4.6, 5.8)
        // перила: стойки + 2 прогона, КОЛЛАЙДЕР — низкая стенка
        // (север/запад/восток; юг — открыт, там приход марша 6)
        for (const [rx, rz, rw, rd] of [
          [DX, DZ - 1.7, 4.6, 0.1], [DX - 2.3, DZ + 1.2, 0.1, 5.8], [DX + 2.3, DZ + 1.2, 0.1, 5.8],
        ] as [number, number, number, number][]) {
          colliders.push({ kind: 'box', cx: rx, cz: rz, y0: deckY, y1: deckY + 1.05, hx: rw / 2, hz: rd / 2 })
          const segN = Math.max(2, Math.floor(Math.max(rw, rd) / 0.9))
          for (let i = 0; i <= segN; i++) {
            const t = i / segN
            const post = new THREE.Mesh(boxGeo, warnMat)
            post.scale.set(0.08, 1.1, 0.08)
            post.position.set(rx + (rw > rd ? (t - 0.5) * rw : 0), deckY + 0.55, rz + (rd > rw ? (t - 0.5) * rd : 0))
            staticRoot.add(post)
          }
          for (const ry of [deckY + 0.62, deckY + 1.08]) {
            const rail = new THREE.Mesh(boxGeo, warnMat)
            rail.scale.set(rw > rd ? rw : 0.08, 0.08, rd > rw ? rd : 0.08)
            rail.position.set(rx, ry, rz)
            staticRoot.add(rail)
          }
        }
        // кронблок над головой (тонкий потолок ≤0.25 — мягкий)
        const crown = new THREE.Mesh(boxGeo, steel2Mat)
        crown.scale.set(1.6, 0.22, 1.2)
        crown.position.set(DX, deckY + 3.1, DZ)
        crown.castShadow = hi
        staticRoot.add(crown)
        colliders.push({ kind: 'box', cx: DX, cz: DZ, y0: deckY + 3.0, y1: deckY + 3.22, hx: 0.8, hz: 0.6 })
        // талевый блок на канате (визуал) под кронблоком
        const line = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 5), steel2Mat)
        line.position.set(DX, deckY + 1.8, DZ)
        staticRoot.add(line)
        const tblock = new THREE.Mesh(boxGeo, rustMat)
        tblock.scale.set(0.5, 0.6, 0.4)
        tblock.position.set(DX, deckY + 0.62, DZ)
        tblock.castShadow = hi
        staticRoot.add(tblock)
        // ведро-«ведро» у плиты (визуальный реквизит) + лут на палубе:
        // военный ящик (награда за 21.5 м подъёма) + mid у перил
        lootSpots.push({ x: DX - 1.0, z: DZ + 0.6, y: deckY + 0.3, tier: 'military', inside: false, guaranteed: true })
        lootSpots.push({ x: DX + 1.3, z: DZ + 2.0, y: deckY + 0.3, tier: 'mid', inside: false })
        // привал на северной площадке В (+10.9 м — половина подъёма)
        lootSpots.push({ x: DX, z: DZ - 0.9, y: gy + 10.86 + 0.3, tier: 'mid', inside: false })
      }

      // ---- 3. ГАЗОВЫЙ ФАКЕЛ (труба 15 м + живое пламя) ----
      {
        const [fx, fz] = P(0, -26)
        const stackH = OILFIELD.flareH
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.5, stackH, 10), steel2Mat)
        stack.position.set(fx, gy + stackH / 2, fz)
        stack.castShadow = hi
        staticRoot.add(stack)
        colliders.push({ kind: 'cylinder', cx: fx, cz: fz, y0: gy, y1: gy + stackH, r: 0.5 })
        // юбка-обжига и площадка обслуживания внизу
        const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.5, 10), concMat)
        skirt.position.set(fx, gy + 0.25, fz)
        skirt.receiveShadow = hi
        staticRoot.add(skirt)
        colliders.push({ kind: 'cylinder', cx: fx, cz: fz, y0: gy, y1: gy + 0.5, r: 1.0 })
        // скобы-лестница на трубе (визуал) и оголовок-сопло
        for (let i = 0; i < 18; i++) {
          const rung = new THREE.Mesh(boxGeo, steelMat)
          rung.scale.set(0.5, 0.05, 0.05)
          rung.position.set(fx, gy + 1.2 + i * 0.75, fz + 0.42)
          staticRoot.add(rung)
        }
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.8, 8), rustMat)
        tip.position.set(fx, gy + stackH + 0.4, fz)
        staticRoot.add(tip)
        // ПЛАМЯ: 3 конуса — КРУПНЫЕ (настоящие факелы видны за
        // километры) с ГЛУБОКИМИ оранжевыми цветами (проба v54:
        // бледно-жёлтый внутренний конус через тонмаппинг выцветал
        // до БЕЛОГО пятна, оранжевые слои не читались); группа в
        // SCENE — живёт анимацией в game.ts
        const flame = new THREE.Group()
        flame.position.set(fx, gy + stackH + 1.35, fz)
        const flameIn = new THREE.Mesh(
          new THREE.ConeGeometry(0.72, 3.4, 8),
          new THREE.MeshBasicMaterial({ color: 0xffb14a, transparent: true, opacity: 0.98, fog: false }))
        flameIn.position.y = 1.5
        flame.add(flameIn)
        const flameMid = new THREE.Mesh(
          new THREE.ConeGeometry(1.15, 4.6, 8),
          new THREE.MeshBasicMaterial({ color: 0xff7a1e, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
        flameMid.position.y = 1.9
        flame.add(flameMid)
        const flameOut = new THREE.Mesh(
          new THREE.ConeGeometry(1.7, 6.4, 8),
          new THREE.MeshBasicMaterial({ color: 0xff4a10, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
        flameOut.position.y = 2.4
        flame.add(flameOut)
        scene.add(flame)
        const light = new THREE.PointLight(0xff8a33, 3.2, 170, 1.7)
        light.position.set(fx, gy + stackH + 2.0, fz)
        scene.add(light)
        // GLOW-спрайт: радиальный градиент — читается пятном огня
        // с любой дистанции (конусы на 50+ м мелкие/бледные)
        {
          const gc = document.createElement('canvas')
          gc.width = 64; gc.height = 64
          const gg = gc.getContext('2d')!
          const grad = gg.createRadialGradient(32, 32, 2, 32, 32, 32)
          grad.addColorStop(0, 'rgba(255,190,90,0.95)')
          grad.addColorStop(0.35, 'rgba(255,120,40,0.55)')
          grad.addColorStop(1, 'rgba(255,80,20,0)')
          gg.fillStyle = grad
          gg.fillRect(0, 0, 64, 64)
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({
            map: new THREE.CanvasTexture(gc),
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false,
          }))
          glow.scale.set(9, 11, 1)
          // позиция — ОТНОСИТЕЛЬНО группы flame (центр чуть выше конусов)
          glow.position.set(0, 1.25, 0)
          flame.add(glow)
        }
        oilAnim.flame = flame
        oilAnim.light = light
        lootSpots.push({ x: fx + 2.2, z: fz + 1.2, y: gy + 0.3, tier: 'common', inside: false })
      }

      // ---- 4. КАЧАЛКИ-НАСОСЫ ×2 (анимация балансира) ----
      const jackAt = (jx: number, jz: number, face: number) => {
        // фундамент + А-стойка + балансир с конской головой и
        // противовесом + кривошип-диск; physics: стойка + плита
        const base = new THREE.Mesh(boxGeo, concMat)
        base.scale.set(4.4, 0.3, 3.2)
        base.position.set(jx, gy + 0.15, jz)
        base.receiveShadow = hi
        staticRoot.add(base)
        colliders.push({ kind: 'box', cx: jx, cz: jz, y0: gy, y1: gy + 0.3, hx: 2.2, hz: 1.6, stair: true })
        // А-образная стойка: 2 наклонные пластины ПОЩЕ (v54-фикс
        // читаемости: тонкие «парили») + бетонный цоколь под осью
        for (const s of [-1, 1]) {
          const legA = new THREE.Mesh(boxGeo, steelMat)
          legA.scale.set(0.3, 3.4, 0.42)
          legA.position.set(jx + s * 0.78, gy + 1.75, jz - s * 0.4 * face)
          legA.rotation.x = s * 0.24 * face
          legA.castShadow = hi
          staticRoot.add(legA)
        }
        const pedestal = new THREE.Mesh(boxGeo, concMat)
        pedestal.scale.set(1.1, 1.6, 0.9)
        pedestal.position.set(jx, gy + 0.8, jz)
        pedestal.castShadow = hi
        staticRoot.add(pedestal)
        colliders.push({ kind: 'box', cx: jx, cz: jz, y0: gy + 0.3, y1: gy + 1.6, hx: 0.55, hz: 0.45 })
        colliders.push({ kind: 'cylinder', cx: jx, cz: jz, y0: gy, y1: gy + 3.3, r: 0.32 })
        // БАЛАНСИР: группа в SCENE (анимация rotation.z) — коромысло
        // с конской головой (перед) и противовесом (зад)
        const beam = new THREE.Group()
        beam.position.set(jx, gy + 3.3, jz)
        const beamM = new THREE.Mesh(boxGeo, steel2Mat)
        beamM.scale.set(5.6, 0.3, 0.34)
        beamM.castShadow = hi
        beam.add(beamM)
        const head = new THREE.Mesh(boxGeo, rustMat)
        head.scale.set(0.9, 1.1, 0.5)
        head.position.set(-2.9, -0.35, 0)
        head.rotation.z = 0.5
        beam.add(head)
        const cw = new THREE.Mesh(boxGeo, rust2Mat)
        cw.scale.set(1.4, 1.5, 0.6)
        cw.position.set(2.6, -0.2, 0)
        beam.add(cw)
        scene.add(beam)
        // кривошип-диск (крутится) + шатун к заднему концу
        const crank = new THREE.Group()
        crank.position.set(jx + 2.6 * 0.99, gy + 1.1, jz + 0.35)
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.16, 14), steel2Mat)
        disc.rotation.x = Math.PI / 2
        disc.castShadow = hi
        crank.add(disc)
        const pin = new THREE.Mesh(boxGeo, warnMat)
        pin.scale.set(0.16, 0.5, 0.16)
        pin.position.set(0, 0.62, 0)
        crank.add(pin)
        scene.add(crank)
        oilAnim.jacks.push({ beam, crank })
        // сальник-труба у передней головы (визуал) + лут
        const well = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 8), rustMat)
        well.position.set(jx - 3.1, gy + 0.55, jz)
        staticRoot.add(well)
        colliders.push({ kind: 'cylinder', cx: jx - 3.1, cz: jz, y0: gy, y1: gy + 1.1, r: 0.22 })
        lootSpots.push({ x: jx + 0.4, z: jz + 2.4, y: gy + 0.3, tier: 'common', inside: false })
      }
      jackAt(...P(-26, 18), 1)
      jackAt(...P(26, 18), -1)

      // ---- 5. РЕЗЕРВУАРЫ ×2 + нефтепровод ----
      {
        const tanks: [number, number][] = [P(-30, -15), P(-18, -26)]
        for (const [tx2, tz2] of tanks) {
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 4.4, 18), rustMat)
          tank.position.set(tx2, gy + 2.2, tz2)
          tank.castShadow = hi; tank.receiveShadow = hi
          staticRoot.add(tank)
          colliders.push({ kind: 'cylinder', cx: tx2, cz: tz2, y0: gy, y1: gy + 4.4, r: 3.1 })
          // крышка- купол + лаз + вышка-лестница (визуал)
          const lid = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.3, 18), rust2Mat)
          lid.position.set(tx2, gy + 4.5, tz2)
          staticRoot.add(lid)
          const hatch = new THREE.Mesh(boxGeo, steel2Mat)
          hatch.scale.set(0.8, 0.3, 0.8)
          hatch.position.set(tx2 + 1.1, gy + 4.7, tz2 + 0.6)
          staticRoot.add(hatch)
          for (let i = 0; i < 10; i++) {
            const rung = new THREE.Mesh(boxGeo, steelMat)
            rung.scale.set(0.6, 0.05, 0.05)
            rung.position.set(tx2 + 3.0, gy + 0.5 + i * 0.42, tz2)
            staticRoot.add(rung)
          }
        }
        // нефтепровод: вышка → резервуар 1 → резервуар 2 → факел
        // (трубы на низких опорах; коллайдер тонкий — перешагивается)
        const pipeSeg = (x1: number, z1: number, x2: number, z2: number) => {
          const len = Math.hypot(x2 - x1, z2 - z1)
          const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, len, 7), steelMat)
          pipe.position.set((x1 + x2) / 2, gy + 0.52, (z1 + z2) / 2)
          pipe.rotation.y = Math.PI / 2 - Math.atan2(z2 - z1, x2 - x1)
          pipe.rotation.z = Math.PI / 2
          pipe.castShadow = hi
          staticRoot.add(pipe)
          colliders.push({ kind: 'box', cx: (x1 + x2) / 2, cz: (z1 + z2) / 2, y0: gy + 0.4, y1: gy + 0.62, hx: Math.abs(x2 - x1) / 2 + 0.12, hz: Math.abs(z2 - z1) / 2 + 0.12, stair: true })
          for (let t = 0.15; t < 0.9; t += 0.28) {
            const st = new THREE.Mesh(boxGeo, steel2Mat)
            st.scale.set(0.16, 0.5, 0.16)
            st.position.set(x1 + (x2 - x1) * t, gy + 0.25, z1 + (z2 - z1) * t)
            staticRoot.add(st)
          }
        }
        const [f1x, f1z] = P(0, -26)
        pipeSeg(DX - 4.2, DZ - 4.2, tanks[0][0] + 3.0, tanks[0][1])
        pipeSeg(tanks[0][0] - 2.2, tanks[0][1] - 2.2, tanks[1][0] + 2.9, tanks[1][1] + 0.8)
        pipeSeg(tanks[1][0] + 2.9, tanks[1][1] - 0.9, f1x - 0.8, f1z + 0.8)
        // СВОИ взрывные бочки у резервуаров (промзона!)
        barrelSpots.push({ x: tanks[0][0] + 4.6, z: tanks[0][1] - 2.6 })
        barrelSpots.push({ x: tanks[0][0] + 5.6, z: tanks[0][1] - 1.4 })
        barrelSpots.push({ x: tanks[1][0] - 4.4, z: tanks[1][1] + 1.8 })
        barrelSpots.push({ x: tanks[1][0] - 3.6, z: tanks[1][1] + 3.0 })
        barrelSpots.push({ x: DX + 6.4, z: DZ + 3.2 })
        lootSpots.push({ x: (tanks[0][0] + tanks[1][0]) / 2 + 1.4, z: (tanks[0][1] + tanks[1][1]) / 2 + 1.6, y: gy + 0.3, tier: 'common', inside: false })
      }

      // ---- 6. БЫТОВКА ОПЕРАТОРА (контейнер 6×2.9) ----
      {
        const [hx, hz] = P(26, -12)
        const W3 = 6.0, D3 = 2.9, H3 = 2.5, T3 = 0.12
        const contMat = lam(0x7d8a6a)
        const doorW = 0.95, doorH = 2.05
        // стены: дверь — запад, окно — юг
        const sides: [number, number, number, number, boolean][] = [
          [0, -D3 / 2, W3, T3, false],   // север
          [0, D3 / 2, W3, T3, false],    // юг (окно режем визуально)
          [W3 / 2, 0, T3, D3, false],    // восток
          [-W3 / 2, 0, T3, D3, true],    // запад — дверь
        ]
        for (const [dx, dz, sx, sz, door] of sides) {
          const wx = hx + dx, wz = hz + dz
          if (door) {
            const segW = (D3 - doorW) / 2
            addWall(wx, gy + H3 / 2, wz - (doorW / 2 + segW / 2), T3, H3, segW, 0, contMat)
            addWall(wx, gy + H3 / 2, wz + (doorW / 2 + segW / 2), T3, H3, segW, 0, contMat)
            addWall(wx, gy + (doorH + H3) / 2, wz, T3, H3 - doorH, doorW, 0, contMat)
          } else {
            addWall(wx, gy + H3 / 2, wz, sx, H3, sz, 0, contMat)
          }
        }
        // окно на юге (тёмное + рама)
        {
          const wnd = new THREE.Mesh(boxGeo, darkMat)
          wnd.scale.set(1.5, 0.8, 0.06)
          wnd.position.set(hx + 0.8, gy + 1.5, hz + D3 / 2 + 0.02)
          staticRoot.add(wnd)
          const frame = new THREE.Mesh(boxGeo, steel2Mat)
          frame.scale.set(1.62, 0.92, 0.05)
          frame.position.set(hx + 0.8, gy + 1.5, hz + D3 / 2 - 0.01)
          staticRoot.add(frame)
        }
        // пол + плоская крыша с бортиком (пара­шют-collider)
        const fl = new THREE.Mesh(boxGeo, steel2Mat)
        fl.scale.set(W3 - 0.2, 0.1, D3 - 0.2)
        fl.position.set(hx, gy + 0.06, hz)
        fl.receiveShadow = hi
        staticRoot.add(fl)
        const roof = new THREE.Mesh(boxGeo, rust2Mat)
        roof.scale.set(W3 + 0.3, 0.16, D3 + 0.3)
        roof.position.set(hx, gy + H3 + 0.08, hz)
        roof.castShadow = hi
        staticRoot.add(roof)
        colliders.push({ kind: 'box', cx: hx, cz: hz, y0: gy + H3, y1: gy + H3 + 0.16, hx: W3 / 2 + 0.15, hz: D3 / 2 + 0.15 })
        // крылечко-ступень у двери (запад)
        const step = new THREE.Mesh(boxGeo, concMat)
        step.scale.set(0.8, 0.18, doorW + 0.4)
        step.position.set(hx - W3 / 2 - 0.35, gy + 0.09, hz)
        step.receiveShadow = hi
        staticRoot.add(step)
        colliders.push({ kind: 'box', cx: hx - W3 / 2 - 0.35, cz: hz, y0: gy, y1: gy + 0.18, hx: 0.4, hz: (doorW + 0.4) / 2 })
        lootSpots.push({ x: hx - 1.6, z: hz - 0.6, y: gy + 0.3, tier: 'common', inside: true })
        lootSpots.push({ x: hx + 1.8, z: hz + 0.5, y: gy + 0.3, tier: 'common', inside: true })
        lootSpots.push({ x: hx + 0.2, z: hz + 0.8, y: gy + 0.3, tier: 'mid', inside: true, guaranteed: true })
      }

      // ---- 7. НАСОСНАЯ-ЩИТОВАЯ (домик 3.4×2.6 + щит АКБ) ----
      {
        const [sx, sz] = P(-26, 6)
        const W4 = 3.4, D4 = 2.6, H4 = 2.2, T4 = 0.12
        const shedMat = lam(0x9aa0a6)
        const doorW = 0.9, doorH = 1.9
        // дверь — восток (к вышке)
        const sides: [number, number, number, number, boolean][] = [
          [0, -D4 / 2, W4, T4, false],
          [0, D4 / 2, W4, T4, false],
          [W4 / 2, 0, T4, D4, true],    // восток — дверь
          [-W4 / 2, 0, T4, D4, false],
        ]
        for (const [dx, dz, sxw, szw, door] of sides) {
          const wx = sx + dx, wz = sz + dz
          if (door) {
            const segW = (D4 - doorW) / 2
            addWall(wx, gy + H4 / 2, wz - (doorW / 2 + segW / 2), T4, H4, segW, 0, shedMat)
            addWall(wx, gy + H4 / 2, wz + (doorW / 2 + segW / 2), T4, H4, segW, 0, shedMat)
            addWall(wx, gy + (doorH + H4) / 2, wz, T4, H4 - doorH, doorW, 0, shedMat)
          } else {
            addWall(wx, gy + H4 / 2, wz, sxw, H4, szw, 0, shedMat)
          }
        }
        const roof = new THREE.Mesh(boxGeo, rust2Mat)
        roof.scale.set(W4 + 0.25, 0.14, D4 + 0.25)
        roof.position.set(sx, gy + H4 + 0.07, sz)
        roof.castShadow = hi
        staticRoot.add(roof)
        colliders.push({ kind: 'box', cx: sx, cz: sz, y0: gy + H4, y1: gy + H4 + 0.14, hx: W4 / 2 + 0.12, hz: D4 / 2 + 0.12 })
        // ЩИТ АКБ (военный лут) внутри + батарейный стеллаж
        const cab = new THREE.Mesh(boxGeo, steel2Mat)
        cab.scale.set(1.1, 1.5, 0.5)
        cab.position.set(sx - 0.8, gy + 0.75, sz - 0.5)
        cab.castShadow = hi
        staticRoot.add(cab)
        lootSpots.push({ x: sx - 0.4, z: sz - 0.4, y: gy + 0.3, tier: 'military', inside: true, guaranteed: true })
        lootSpots.push({ x: sx + 0.8, z: sz + 0.6, y: gy + 0.3, tier: 'mid', inside: true })
      }

      // ---- 8. ЩИТ-ТАБЛИЦА У ВЪЕЗДА (лицом к грунтовке) ----
      addTownSign(DX - 10, DZ + 6.5, Math.atan2(-0.78, -0.63), 'ВЫМПЕЛ', 'oilfield')
      // веха-ограждение вдоль въезда (столбики с полосой)
      for (let i = 0; i < 5; i++) {
        const [bx, bz] = [46 - i * 8.5, 372 - i * 5.2]
        const post = new THREE.Mesh(boxGeo, warnMat)
        post.scale.set(0.12, 1.0, 0.12)
        post.position.set(bx - 4.6, gy + 0.5, bz + 2.6)
        post.castShadow = hi
        staticRoot.add(post)
      }
    }
  }

  // ============================================================
  // v55 «ПРИЛИВ»: ГЭС — плотина с гребнем-променадом, водослив-
  // водопад в эстуарий, машинный зал у подошвы, диспетчерская на
  // восточном устое, западная лестница на гребень, пирс с вёсельной
  // лодкой на водохранилище «ТИХОЕ». Вода озера — вторым планом
  // (waterMesh ниже); чаша/канал — в terrainHeight выше
  // ============================================================
  const gesAnim: {
    sheets: THREE.Mesh[]         // водяные полотнища водослива (текстура бежит вниз)
    foam: THREE.Mesh[]           // «кипение» у подошвы (пульс масштаба)
    emit: THREE.Vector3[]        // точки спрея для частиц (game.ts)
  } = { sheets: [], foam: [], emit: [] }
  {
    const G = GES
    const CXD = (G.x0 + G.x1) / 2
    const hx0 = G.hallCx, hz0 = G.hallCz
    // v55: бетон с фактурой (дороги уже так делают — applyWorldTexture
    // с готовой makeConcreteTexture; VLM: «гладкие плоскости без
    // потёков» — теперь шов/зерно читается на теле и грани)
    const conc = lam(0x9a978f)
    // v188: фото-бетон (пиксельный canvas — в fallback)
    applyWorldTexture(conc, loadPhotoTexture('concrete_diff.webp', makeConcreteTexture), 0.30, 0.42, 'triplanar')
    const concDark = lam(0x82807a)
    // v188: фото-бетон (пиксельный canvas — в fallback)
    applyWorldTexture(concDark, loadPhotoTexture('concrete_diff.webp', makeConcreteTexture), 0.34, 0.5, 'triplanar')
    const steel = lam(0x8a8f94)
    const steelDark = lam(0x565b60)
    const rust = lam(0x8a4f30)
    const wood = lam(0x6e5236)
    const woodDark = lam(0x5a4229)
    const dark = new THREE.MeshBasicMaterial({ color: 0x1c1a16 })
    const CREST = G.crest + 0.4      // 10.4 — верх дорожки
    const addBox = (mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) => {
      const m = new THREE.Mesh(boxGeo, mat)
      m.scale.set(sx, sy, sz)
      m.position.set(x, y, z)
      m.rotation.y = ry
      m.castShadow = hi
      m.receiveShadow = hi
      staticRoot.add(m)
      return m
    }
    const addCol = (mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, stair = false) => {
      colliders.push({ kind: 'box', cx: x, cz: z, y0: y - sy / 2, y1: y + sy / 2, hx: sx / 2, hz: sz / 2, stair })
    }

    // ---- 1. ТЕЛО ПЛОТИНЫ (гравитационное, 95 м) ----
    // z 200..206, подошва -2 (врезана в перемёт), верх 10.4
    addBox(conc, CXD, (G.base + CREST) / 2, G.axisZ, G.x1 - G.x0, CREST - G.base, 6)
    addCol(conc, CXD, (G.base + CREST) / 2, G.axisZ, G.x1 - G.x0, CREST - G.base, 6)
    // низовой откос — ступени (кроме водосливного пролёта):
    // классика гравитационной плотины, читается с воды бухты
    for (const [x0, x1] of [[G.x0 - 1, G.spillX0 - 1], [G.spillX1 + 1, G.x1 + 1]] as [number, number][]) {
      const w = x1 - x0, cx = (x0 + x1) / 2
      const steps: [number, number][] = [[7.6, 2.2], [4.6, 3.0], [1.4, 3.8]]
      for (const [sy, sz] of steps) {
        const zc = G.axisZ + 3 + sz / 2
        addBox(concDark, cx, sy / 2 + 0.2, zc, w, sy, sz)
        addCol(concDark, cx, sy / 2 + 0.2, zc, w, sy, sz)
      }
    }
    // верховой парапет-зуб в чашу (держит воду 6.5, верх 7.2 — с
    // гребня видно озеро; в пролётах водослива — разрыв: вода
    // уходит через ворота)
    for (const [tx0, tx1] of [[G.x0 - 0.6, G.spillX0 + 0.5], [G.spillX1 - 0.5, G.x1 + 0.6]] as [number, number][]) {
      const tw = tx1 - tx0
      addBox(concDark, (tx0 + tx1) / 2, (G.base + 7.2) / 2, G.axisZ - 3.1, tw, 9.2, 0.5)
      addCol(concDark, (tx0 + tx1) / 2, (G.base + 7.2) / 2, G.axisZ - 3.1, tw, 9.2, 0.5)
    }
    // ---- 2. ГРЕБЕНЬ-ПРОМЕНАД ----
    // плита дорожки (4.6 м) — верх 10.4; перила-парапеты по кромкам
    // (сквозной, включая павильон водосброса — стойки павильона ВНУТРИ
    // линии; разрывы: запад — сход с лестницы, восток — выход на холм)
    addBox(concDark, CXD, CREST - 0.2, G.axisZ, G.x1 - G.x0, 0.42, 4.6)
    for (const ez of [G.axisZ - 2.3, G.axisZ + 2.3]) {
      addWall((G.x0 + 3.5 + G.spillX1) / 2, CREST + 0.5, ez, G.spillX1 - G.x0 - 3.5, 1.0, 0.24, 0, concDark)
      addWall((G.spillX1 + G.x1 - 4.5) / 2, CREST + 0.5, ez, G.x1 - 4.5 - G.spillX1, 1.0, 0.24, 0, concDark)
    }
    // ---- 3. ВОДОСЛИВ: ворота, полотнища-водопад, павильон ----
    {
      const gates: [number, number][] = [[-134, -128], [-122, -116]]
      // водосливная грань (гладкая, «оги») — наклонная плита
      for (const [gx0, gx1] of gates) {
        const gxc = (gx0 + gx1) / 2
        // грань темнее основного бетона: белые струи читаются
        // (VLM-урок: на светлом бетоне «занавес» терялся)
        const face = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 10.4), lam(0x6b6963))
        face.position.set(gxc, 3.8, G.axisZ + 3.45)
        face.rotation.x = -0.32
        face.receiveShadow = hi
        staticRoot.add(face)
        // ворота: тёмный проём в верховой грани + ребро-затвор
        // (z 199.5 — ПЕРЕД «зубом» грани, без z-файта)
        addBox(dark, gxc, 7.1, G.axisZ - 3.52, 5.6, 3.0, 0.2)
        addBox(steel, gxc, 8.75, G.axisZ - 3.48, 5.6, 0.5, 0.34)
        // ПОЛОТНИЩЕ водопада: вертикальная «вода» с бегущей
        // текстурой. VLM-ДИЕТА v55 (3 ракурса «полоса сухого
        // бетона под струёй»): наклон грани (0.32) БЫЛ круче
        // наклона полотнища (0.22) — внизу грань выступала вперёд
        // и ОККЛЮЗИРОВАЛА низ струи. Теперь полотнище наклонено
        // не меньше грани и вынесено от неё на 0.3..0.6 м —
        // струя на всю высоту ПЕРЕД бетоном, низ — в воде ковша
        // v239 «ЗИМА»: водослив ЗАМЁРЗ — вместо бегущей воды ледяной
        // панцирь (непрозрачный, с натёками) и сосульки по кромке;
        // анимации полотнища нет (в gesAnim.sheets не попадает)
        const frozenFall = isWinter()
          ? new THREE.MeshPhongMaterial({ map: makeIcicleTexture(), shininess: 80, specular: 0xeaf6ff })
          : null
        const sheet = new THREE.Mesh(
          new THREE.PlaneGeometry(5.9, 10.8),
          frozenFall ?? new THREE.MeshBasicMaterial({
            map: makeWaterfallTexture(), transparent: true, opacity: 0.92,
            depthWrite: false, side: THREE.DoubleSide,
          }))
        sheet.position.set(gxc, 3.4, G.axisZ + 4.0)
        sheet.rotation.x = -0.30
        staticRoot.add(sheet)
        if (frozenFall) {
          for (let k = 0; k < 9; k++) {
            const len = 0.9 + ((k * 37) % 5) * 0.55
            const ic = new THREE.Mesh(new THREE.ConeGeometry(0.2 + (k % 3) * 0.06, len, 6), frozenFall)
            ic.rotation.x = Math.PI
            ic.position.set(gxc - 2.6 + k * 0.65, 7.75 - len / 2, G.axisZ + 3.5 + (k % 2) * 0.25)
            staticRoot.add(ic)
          }
        }
        if (!frozenFall) gesAnim.sheets.push(sheet)
        // «кипение» у подошвы — белые пятна в бухте (VLM-урок:
        // r 3.4/0.5 было незаметно — увеличиваем и усиливаем)
        // v239 «ЗИМА»: зимой пены нет — вода под льдом
        const foam = frozenFall ? null : new THREE.Mesh(
          new THREE.CircleGeometry(4.8, 14),
          new THREE.MeshBasicMaterial({ color: 0xeef6f9, transparent: true, opacity: 0.8, depthWrite: false }))
        if (foam) {
          foam.rotation.x = -Math.PI / 2
          foam.position.set(gxc, 0.14, G.axisZ + 8.6)
          staticRoot.add(foam)
          gesAnim.foam.push(foam)
        }
        const foam2 = frozenFall ? null : new THREE.Mesh(
          new THREE.CircleGeometry(2.4, 10),
          new THREE.MeshBasicMaterial({ color: 0xf6fbfd, transparent: true, opacity: 0.9, depthWrite: false }))
        if (foam2) {
          foam2.rotation.x = -Math.PI / 2
          foam2.position.set(gxc, 0.16, G.axisZ + 6.9)
          staticRoot.add(foam2)
          gesAnim.foam.push(foam2)
        }
        gesAnim.emit.push(new THREE.Vector3(gxc, 7.9, G.axisZ - 3.2))
        gesAnim.emit.push(new THREE.Vector3(gxc, 0.6, G.axisZ + 8.2))
      }
      // павильон водосброса НАД гребнем: стойки + кровля + подъёмные лебёдки
      const PX0 = G.spillX0 - 1.5, PX1 = G.spillX1 + 1.5
      for (const px of [PX0 + 0.6, PX1 - 0.6]) for (const pz of [G.axisZ - 2.0, G.axisZ + 2.0]) {
        addBox(steel, px, CREST + 2.0, pz, 0.5, 4.0, 0.5)
        addCol(steel, px, CREST + 2.0, pz, 0.5, 4.0, 0.5)
      }
      addBox(steelDark, (PX0 + PX1) / 2, CREST + 4.2, G.axisZ, PX1 - PX0 + 1.6, 0.34, 6.6)
      addCol(steelDark, (PX0 + PX1) / 2, CREST + 4.2, G.axisZ, PX1 - PX0 + 1.6, 0.34, 6.6)
      for (const gxc of [-131, -119]) {
        addBox(rust, gxc, CREST + 4.75, G.axisZ, 2.4, 1.0, 1.6)
        // трос лебёдки к затвору
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4, 4), steelDark)
        cable.position.set(gxc, CREST + 2.6, G.axisZ - 2.4)
        staticRoot.add(cable)
      }
    }
    // ---- 4. ЗАПАДНАЯ ЛЕСТНИЦА НА ГРЕБЕНЬ ----
    // с берега перемёта (запад, ~2 м) на гребень 10.4: прямой марш
    // вдоль верховой грани, 19 ступеней; наверху — площадка на гребень
    {
      const bx = G.x0 - 13.5, bz = G.axisZ - 4.4
      const baseY = terrainHeight(bx, bz)
      const n = 19, rise = (CREST - baseY) / n
      for (let i = 0; i < n; i++) {
        const sx = bx + (i + 0.5) * (13.2 / n)
        const sz = bz + (i + 0.5) * (2.6 / n)
        const sy = baseY + (i + 1) * rise
        // ступень: проступь ~0.7 вдоль марша (X), ширина 2.0 (Z)
        addBox(concDark, sx, sy - 0.09, sz, 0.95, 0.24, 2.0)
        addCol(concDark, sx, sy - 0.09, sz, 0.95, 0.24, 2.0, true)
      }
      // косоуры-направляющие вдоль марша (визуал)
      for (const off of [-1.05, 1.05]) {
        const str = addBox(steelDark, bx + 6.6, (baseY + CREST) / 2, bz + 1.3 + off, 14.4, 0.2, 0.2, Math.atan2(2.6, 13.2))
        str.position.y = (baseY + CREST) / 2 + 0.55
      }
      // площадка схода на гребень (стык с торцом устоя)
      addBox(conc, G.x0 - 0.6, CREST - 0.2, G.axisZ - 3.3, 2.8, 0.42, 3.4)
      addCol(conc, G.x0 - 0.6, CREST - 0.2, G.axisZ - 3.3, 2.8, 0.42, 3.4, true)
    }
    // ---- 5. МАШИННЫЙ ЗАЛ (у подошвы, восточнее водослива) ----
    {
      const hx = hx0, hz = hz0, W = G.hallW, D = G.hallD
      const fy = G.hallFloor, top = fy + G.hallH   // 7.8
      const wallMat = conc
      // север (к плотине): сплошная + 2 пенетрации напорных труб
      addWall(hx, fy + G.hallH / 2, hz - D / 2, W, G.hallH, 0.3, 0, wallMat)
      // юг: главный проём ворот 8×4.6 по центру + два окна
      const doorW = 8.0, doorH = 4.6
      const segW = (W - doorW) / 2
      addWall(hx - doorW / 2 - segW / 2, fy + G.hallH / 2, hz + D / 2, segW, G.hallH, 0.3, 0, wallMat)
      addWall(hx + doorW / 2 + segW / 2, fy + G.hallH / 2, hz + D / 2, segW, G.hallH, 0.3, 0, wallMat)
      addWall(hx, fy + (doorH + G.hallH) / 2, hz + D / 2, doorW, G.hallH - doorH, 0.3, 0, wallMat)
      // ворота-ставни (открыты настежь, декор)
      for (const s of [-1, 1]) {
        const gate = addBox(rust, hx + s * (doorW / 2 + 0.9), fy + 2.3, hz + D / 2 + 1.1, 0.18, 4.6, 1.8)
        gate.rotation.y = s * 0.5
      }
      // запад (глухая + окна) / восток (боковая дверь)
      addWall(hx - W / 2, fy + G.hallH / 2, hz, 0.3, G.hallH, D, 0, wallMat)
      const sdW = 1.1, sdH = 2.2
      const eSeg = (D - sdW) / 2
      addWall(hx + W / 2, fy + G.hallH / 2, hz - sdW / 2 - eSeg / 2, 0.3, G.hallH, eSeg, 0, wallMat)
      addWall(hx + W / 2, fy + G.hallH / 2, hz + sdW / 2 + eSeg / 2, 0.3, G.hallH, eSeg, 0, wallMat)
      addWall(hx + W / 2, fy + (sdH + G.hallH) / 2, hz, 0.3, G.hallH - sdH, sdW, 0, wallMat)
      // окна-ленты по югу (над сплошными сегментами, не над проёмом) и западу
      for (const [wx, wz, ww] of [[hx - 8.7, hz + D / 2 + 0.02, 3.4], [hx + 8.7, hz + D / 2 + 0.02, 3.4], [hx - W / 2 - 0.02, hz - 3, 3.4], [hx - W / 2 - 0.02, hz + 3, 3.4]] as [number, number, number][]) {
        const wnd = new THREE.Mesh(boxGeo, dark)
        wnd.scale.set(ww, 1.5, 0.1)
        wnd.position.set(wx, fy + 5.0, wz)
        staticRoot.add(wnd)
      }
      // пол + кровля (по ней ходят: парашют/соседние тропы)
      addBox(concDark, hx, fy + 0.08, hz, W - 0.4, 0.2, D - 0.4)
      addBox(steelDark, hx, top + 0.2, hz, W + 0.5, 0.4, D + 0.5)
      addCol(steelDark, hx, top + 0.2, hz, W + 0.5, 0.4, D + 0.5)
      // парапет кровли (по периметру: длинные стороны + торцы —
      // VLM: без торцов силуэт читался «рваным» краем)
      for (const pz of [hz - D / 2 - 0.25, hz + D / 2 + 0.25]) addWall(hx, top + 0.65, pz, W + 0.5, 0.5, 0.2, 0, concDark)
      for (const pxx of [hx - W / 2 - 0.25, hx + W / 2 + 0.25]) addWall(pxx, top + 0.65, hz, 0.2, 0.5, D + 0.5, 0, concDark)
      // напорные трубопроводы сквозь тело плотины (визуал)
      for (const px of [hx - 6, hx + 6]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 10.5, 10), steel)
        pipe.rotation.x = Math.PI / 2 - 0.12
        pipe.position.set(px, fy + 3.6, hz - D / 2 - 4.6)
        pipe.castShadow = hi
        staticRoot.add(pipe)
      }
      // агрегаты ×2: плита-фундамент, генератор-«бочка», возбудитель
      for (const ax of [hx - 6, hx + 6]) {
        addBox(concDark, ax, fy + 0.45, hz, 3.0, 0.9, 4.6)
        addCol(concDark, ax, fy + 0.45, hz, 3.0, 0.9, 4.6)
        const gen = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 1.9, 14), steel)
        gen.position.set(ax, fy + 1.85, hz - 0.6)
        gen.castShadow = hi
        staticRoot.add(gen)
        colliders.push({ kind: 'cylinder', cx: ax, cz: hz - 0.6, y0: fy + 0.9, y1: fy + 2.8, r: 1.2 })
        addBox(steelDark, ax, fy + 1.3, hz + 1.8, 1.1, 0.8, 1.4)
        // турбинная шахта в полу
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 10), dark)
        shaft.position.set(ax, fy + 0.2, hz - 2.0)
        staticRoot.add(shaft)
      }
      // щит управления вдоль западной стены + мостовой кран
      for (let i = 0; i < 4; i++) {
        addBox(steelDark, hx - W / 2 + 0.8, fy + 1.0, hz - 4 + i * 2.6, 0.7, 1.9, 1.9)
        addCol(steelDark, hx - W / 2 + 0.8, fy + 1.0, hz - 4 + i * 2.6, 0.7, 1.9, 1.9)
      }
      for (const rz of [hz - 4.6, hz + 4.6]) {
        addBox(rust, hx, fy + 5.6, rz, W - 1.5, 0.3, 0.3)
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 6), steelDark)
        col.position.set(hx + 2, fy + 5.1, rz)
        staticRoot.add(col)
      }
      // лут машинного зала
      lootSpots.push({ x: hx - 6, z: hz + 0.4, y: fy + 1.4, tier: 'mid', inside: true, guaranteed: true })
      lootSpots.push({ x: hx + 6, z: hz + 0.4, y: fy + 1.4, tier: 'mid', inside: true })
      lootSpots.push({ x: hx - W / 2 + 1.6, z: hz - 4, y: fy + 0.35, tier: 'mid', inside: true })
      lootSpots.push({ x: hx, z: hz + 2.5, y: top + 0.55, tier: 'common', inside: false })
    }
    // ---- 6. ДИСПЕТЧЕРСКАЯ-ЩИТОВАЯ внутри зала (стеклянная перегородка
    // в СВ углу) + радио-мачта на кровле. Отдельный домик на устое
    // отклонён: восточный холм крут (10→14 м на 8 м) — врезка площадки
    // дала бы клин-обрыв у стены
    {
      const dx = hx0 + 9.5, dz = hz0 - 3.6
      const crW = 6.4, crD = 3.6, crH = 2.6
      const fyC = G.hallFloor
      // стеклянная перегородка с дверью (юг) и глухая север
      const glassMat = lam(0x9fb6c2, { transparent: true, opacity: 0.45 })
      for (const [wx, wz, sw, sd] of [
        [dx, dz - crD / 2, crW, 0],
        [dx - crW / 2, dz, crD, Math.PI / 2],
        [dx + crW / 2, dz, crD, Math.PI / 2],
      ] as [number, number, number, number][]) {
        const swap = Math.abs(Math.sin(sd)) > 0.5
        const glass = new THREE.Mesh(boxGeo, glassMat)
        glass.scale.set(swap ? 0.08 : sw, crH - 0.1, swap ? sw : 0.08)
        glass.position.set(wx, fyC + crH / 2 + 0.1, wz)
        staticRoot.add(glass)
        const mull = new THREE.Mesh(boxGeo, steelDark)
        mull.scale.set(swap ? 0.12 : sw + 0.06, crH, swap ? sw + 0.06 : 0.12)
        mull.position.set(wx, fyC + crH / 2 + 0.1, wz)
        staticRoot.add(mull)
      }
      // пульт диспетчера + стеллажи + лампа
      addBox(steelDark, dx - 1.6, fyC + 0.55, dz - 1.2, 2.4, 1.1, 0.8)
      addCol(steelDark, dx - 1.6, fyC + 0.55, dz - 1.2, 2.4, 1.1, 0.8)
      addBox(rust, dx + 2.2, fyC + 1.0, dz + 0.4, 0.7, 2.0, 1.6)
      addCol(rust, dx + 2.2, fyC + 1.0, dz + 0.4, 0.7, 2.0, 1.6)
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.22, 10), lam(0xf2ead2, { emissive: 0x665522 }))
      lamp.position.set(dx, fyC + G.hallH - 0.35, dz)
      staticRoot.add(lamp)
      lootSpots.push({ x: dx + 0.6, z: dz + 0.9, y: fyC + 0.35, tier: 'mid', inside: true })
      // радио-мачта на кровле зала (восточный конец)
      const mx = hx0 + G.hallW / 2 - 1.2, mz = hz0 + 2
      const topY = G.hallFloor + G.hallH + 0.4
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 6.2, 6), steelDark)
      mast.position.set(mx, topY + 3.1, mz)
      mast.castShadow = hi
      staticRoot.add(mast)
      colliders.push({ kind: 'cylinder', cx: mx, cz: mz, y0: topY, y1: topY + 6.2, r: 0.22 })
      // щит-указатель у ворот зала (лицом к югу, к бухте)
      addTownSign(hx0 + 2, hz0 + G.hallD / 2 + 7.5, Math.atan2(0.08, 1), 'ПРИЛИВ', 'ges')
    }
    // ---- 7. ПИРС НА «ТИХОМ» + вёсельная лодка ----
    {
      const px = G.pierX, pz = G.pierZ
      // настил ВЫШЕ берега: вода+0.75 (у кромки берег 7.0 — при
      // +0.45deck вход в настил был ПОД землёй и пирс прятался
      // за береговым валом с северного ракурса)
      const deckY = RESERVOIR.water + 0.75
      // настил от берега (z pz-4) над водой (z pz+7)
      const deck = addBox(wood, px, deckY, pz + 1.5, 2.2, 0.14, 11)
      deck.receiveShadow = hi
      colliders.push({ kind: 'box', cx: px, cz: pz + 1.5, y0: deckY - 0.07, y1: deckY + 0.07, hx: 1.1, hz: 5.5, stair: true })
      // сваи (по 4 с каждой стороны, в ложе)
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5.4, 6), woodDark)
        const pzx = px + s * 0.95, pzz = pz - 3.5 + i * 3.4
        post.position.set(pzx, deckY - 2.6, pzz)
        post.castShadow = hi
        staticRoot.add(post)
      }
      // кнехты-кабестаны на конце + сход-лесенка к воде
      for (const s of [-1, 1]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.32, 8), woodDark)
        bollard.position.set(px + s * 0.85, deckY + 0.2, pz + 6.6)
        staticRoot.add(bollard)
      }
      // ВЁСЕЛЬНАЯ ЛОДКА у пирса (декор; сидит на зеркале «ТИХОГО»)
      {
        const bx = px + 2.6, bz = pz + 4.9, by = RESERVOIR.water + 0.12
        const hull = addBox(wood, bx, by, bz, 1.15, 0.5, 3.3)
        hull.scale.set(1.15, 0.5, 3.3)
        const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.5, 3), wood)
        bow.rotation.z = Math.PI / 2
        bow.rotation.y = Math.PI / 6
        bow.scale.set(1, 1, 1)
        bow.position.set(bx, by + 0.06, bz - 1.95)
        staticRoot.add(bow)
        addBox(woodDark, bx, by + 0.34, bz, 0.85, 0.1, 2.6)          // слань-дно
        for (const bz2 of [bz - 0.8, bz + 0.7]) addBox(wood, bx, by + 0.32, bz2, 1.05, 0.07, 0.3) // банки
        for (const s of [-1, 1]) addBox(woodDark, bx + s * 0.58, by + 0.3, bz, 0.08, 0.12, 3.0)   // фальшборты
        // весла
        for (const s of [-1, 1]) {
          const oar = addBox(wood, bx + s * 0.75, by + 0.35, bz - 0.3, 0.07, 0.07, 2.6, s * 0.3)
          oar.rotation.z = 0.16
        }
        // якорь-канат к кабестану пирса
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 4), woodDark)
        rope.rotation.z = Math.PI / 2 - 0.35
        rope.position.set(bx - 1.15, by + 0.18, pz + 5.6)
        staticRoot.add(rope)
        colliders.push({ kind: 'box', cx: bx, cz: bz, y0: by - 0.3, y1: by + 0.42, hx: 0.65, hz: 1.9, stair: true })
        lootSpots.push({ x: bx, z: bz, y: by + 0.5, tier: 'common', inside: false, guaranteed: true })
      }
      lootSpots.push({ x: px, z: pz - 3.2, y: terrainHeight(px, pz - 3.2) + 0.25, tier: 'common', inside: false })
      // v56 «КЛЁВ»: РЫБАЛКА с пирса «ТИХОГО» — заброс на юг, в
      // глубокую часть (зонд: castTo (-95.6,144.6) — ложе 2.6,
      // глубина ~3.9). Пресноводный улов: карась/лещ/окунь/щука
      FISHING_SPOTS.push({ name: 'ПИРС «ТИХОГО»', x: px - 0.5, z: pz + 4.2, y: deckY, yaw: 0.12 })
      // табличка у схода на пирс
      addTownSign(px + 3.2, pz - 6.0, Math.atan2(-0.2, 0.98), 'ПРИЛИВ', 'ges')
    }
  }

  // ============================================================
  // v56 «КЛЁВ»: ОСТРОВ «КАРАСЬ» — рыбацкий островок в центре
  // «ТИХОГО» (26-я локация). Хижина рыбака с лутом mid, вешала
  // для сетей, костровище, пара берёз; спот рыбалки на западном
  // пляже. Доступ — вплавь или на вёсельной лодке от пирса ГЭС
  // ============================================================
  {
    const it = towns.find(t => t.kind === 'island')
    if (it) {
      const wood = lam(0x7a5c3c)
      const woodDark = lam(0x54402a)
      const birch = lam(0xd8d4c8)
      const leaf = lam(0x9ab064)
      const charMat = lam(0x28241e)
      const netMat = new THREE.MeshBasicMaterial({ color: 0x8a8a7a, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
      const IX = ISLAND_K.cx, IZ = ISLAND_K.cz
      const addIsle = (mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) => {
        const m = new THREE.Mesh(boxGeo, mat)
        m.scale.set(sx, sy, sz)
        m.position.set(x, y, z)
        m.rotation.y = ry
        m.castShadow = hi
        m.receiveShadow = hi
        staticRoot.add(m)
        return m
      }

      // ---- 1. ХИЖИНА РЫБАКА (3.6×2.8, гнилые доски, провисшая
      // кровля со сбором воды; порог на вершине, дверь на юг) ----
      {
        const hx = IX - 0.8, hz = IZ + 0.4          // чуть к западу от вершины
        const fy = terrainHeight(hx, hz)
        const W = 3.6, D = 2.8, H = 2.15
        // настил-пол (чуть выше травы) + лаги
        addIsle(woodDark, hx, fy + 0.12, hz, W, 0.24, D)
        colliders.push({ kind: 'box', cx: hx, cz: hz, y0: fy, y1: fy + 0.24, hx: W / 2, hz: D / 2, stair: true })
        // стены: север (глухая), запад, восток; юг — два куска с
        // дверным проёмом 0.9 м
        const wall = (x: number, z: number, w: number, d: number) => {
          addIsle(wood, x, fy + 0.24 + H / 2, z, w, H, d)
          colliders.push({ kind: 'box', cx: x, cz: z, y0: fy + 0.24, y1: fy + 0.24 + H, hx: w / 2, hz: d / 2 })
        }
        wall(hx, hz - D / 2 + 0.09, W, 0.18)                      // север
        wall(hx - W / 2 + 0.09, hz, 0.18, D)                      // запад
        wall(hx + W / 2 - 0.09, hz, 0.18, D)                      // восток
        wall(hx - 1.05, hz + D / 2 - 0.09, 1.5, 0.18)             // юг слева от двери
        wall(hx + 1.35, hz + D / 2 - 0.09, 0.9, 0.18)             // юг справа
        // кровля: ДВЕ плоскости с прогибом (западная ниже — «села»);
        // конёк вдоль X
        const roofW = W / 2 + 0.55
        const r1 = addIsle(woodDark, hx, fy + 0.24 + H + 0.42, hz - D / 4 - 0.05, roofW, 0.12, D / 2 + 0.75)
        r1.rotation.x = -0.34
        const r2 = addIsle(woodDark, hx, fy + 0.24 + H + 0.30, hz + D / 4 + 0.05, roofW, 0.12, D / 2 + 0.75)
        r2.rotation.x = 0.42
        // столбик под прогнувшийся угол
        addIsle(woodDark, hx + roofW * 0.8, fy + 0.24 + H / 2 - 0.15, hz + D / 2 - 0.35, 0.14, H + 0.3, 0.14)
        // нары + столик + ведро (быт рыбака)
        addIsle(wood, hx - 1.0, fy + 0.62, hz - 0.5, 1.4, 0.14, 1.8)
        addIsle(woodDark, hx + 0.7, fy + 0.66, hz + 0.3, 0.8, 0.08, 0.8)
        addIsle(woodDark, hx + 0.7 - 0.3, fy + 0.5, hz + 0.3, 0.1, 0.72, 0.1)
        addIsle(woodDark, hx + 0.7 + 0.3, fy + 0.5, hz + 0.3, 0.1, 0.72, 0.1)
        // лут mid внутри хижины (один гарантированный) + common на нарах
        lootSpots.push({ x: hx - 0.9, z: hz - 0.45, y: fy + 0.75, tier: 'mid', inside: true, guaranteed: true })
        lootSpots.push({ x: hx + 0.6, z: hz + 0.75, y: fy + 0.55, tier: 'common', inside: false })
      }

      // ---- 2. ВЕШАЛА ДЛЯ СЕТЕЙ (две рамки с провисшими сетями
      // к востоку от хижины) + лодочный якорь-рыма ----
      for (const off of [2.6, 4.4]) {
        const rx = IX + off - 1.0, rz = IZ - 1.2
        const ry = terrainHeight(rx, rz)
        // стойки
        for (const s of [-1, 1]) {
          addIsle(woodDark, rx + s * 1.0, ry + 0.85, rz, 0.12, 1.7, 0.12)
          colliders.push({ kind: 'box', cx: rx + s * 1.0, cz: rz, y0: ry, y1: ry + 1.7, hx: 0.06, hz: 0.06 })
        }
        addIsle(woodDark, rx, ry + 1.66, rz, 2.15, 0.09, 0.09)
        // сеть: провисшее полотнище (средние колонки вершин — вниз,
        // локальная Y после rotation.y всё равно смотрит в мир −Y)
        const net = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.25, 6, 4), netMat)
        net.position.set(rx, ry + 0.95, rz)
        net.rotation.y = Math.PI / 2
        staticRoot.add(net)
        {
          const p = net.geometry.attributes.position as THREE.BufferAttribute
          for (let i = 0; i < 35; i++) {
            const col = i % 7
            const sag = col === 3 ? 0.26 : (col === 2 || col === 4) ? 0.15 : 0
            if (sag) p.setY(i, p.getY(i) - sag)
          }
          net.geometry.attributes.position.needsUpdate = true
          net.geometry.computeVertexNormals()
        }
      }
      lootSpots.push({ x: IX + 2.4, z: IZ - 1.2, y: terrainHeight(IX + 2.4, IZ - 1.2) + 0.25, tier: 'common', inside: false })

      // ---- 3. КОСТРОВИЩЕ (южный пляж: кольцо камней, обгорелые
      // брёвна, рогатина-шампур) ----
      {
        const fx = IX + 0.3, fz = IZ + 3.2
        const fy = terrainHeight(fx, fz)
        for (let i = 0; i < 7; i++) {
          const a = i / 7 * Math.PI * 2
          const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + (i % 2) * 0.05, 0), charMat)
          st.position.set(fx + Math.cos(a) * 0.75, fy + 0.1, fz + Math.sin(a) * 0.75)
          st.castShadow = hi
          staticRoot.add(st)
        }
        addIsle(charMat, fx, fy + 0.12, fz, 0.9, 0.16, 0.16, 0.4)
        addIsle(charMat, fx + 0.1, fy + 0.12, fz + 0.25, 0.8, 0.14, 0.14, -0.5)
        const spit = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 5), woodDark)
        spit.rotation.z = Math.PI / 2 - 0.25
        spit.position.set(fx + 0.1, fy + 0.55, fz + 0.1)
        spit.castShadow = hi
        staticRoot.add(spit)
      }

      // ---- 4. БЕРЁЗЫ (пара на северном склоне — «лысый» остров
      // с двумя берёзами читается силуэтом с любого берега) ----
      for (const [bx, bz] of [[IX - 1.6, IZ - 3.0], [IX - 2.2, IZ - 2.2]] as [number, number][]) {
        const by = terrainHeight(bx, bz)
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 4.4, 6), birch)
        tr.position.set(bx, by + 2.2, bz)
        tr.castShadow = hi
        staticRoot.add(tr)
        colliders.push({ kind: 'cylinder', cx: bx, cz: bz, y0: by, y1: by + 4.4, r: 0.2 })
        for (const [ox, oy, oz, r] of [[0, 3.6, 0, 1.5], [0.7, 2.8, 0.4, 1.0], [-0.6, 3.1, -0.3, 0.9]] as [number, number, number, number][]) {
          const cr = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 6), leaf)
          cr.position.set(bx + ox, by + oy, bz + oz)
          cr.castShadow = hi
          staticRoot.add(cr)
        }
      }

      // ---- 5. СПOT РЫБАЛКИ на западном пляже (заброс на запад,
      // в глубокую чашу; ложе там 2.5 — глубина ~4 м) ----
      FISHING_SPOTS.push({
        name: 'ОСТРОВ «КАРАСЬ»',
        x: ISLAND_K.cx - ISLAND_K.r - 1.4, z: IZ,
        y: terrainHeight(ISLAND_K.cx - ISLAND_K.r - 1.4, IZ),
        yaw: -Math.PI / 2,
      })
    }
  }

  // ============================================================
  // v56 «КЛЁВ»: ПОДЪЕЗДНАЯ ГРУНТОВКА к пирсу ГЭС — от Р-1 по
  // сухому склону северного берега (митрованная лента + колеи,
  // паттерн промысла v54) + щит-указатель у примыкания
  // ============================================================
  {
    const curve = new THREE.CatmullRomCurve3(
      GES_PATH.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3)
    const NSEG = Math.max(8, Math.ceil(curve.getLength() / 3))
    const rpts = curve.getSpacedPoints(NSEG)
    const HW = 4.25
    const L: number[][] = [], R: number[][] = []
    for (let i = 0; i <= NSEG; i++) {
      const p0 = rpts[Math.max(0, i - 1)], p1 = rpts[Math.min(NSEG, i + 1)]
      let dx = p1.x - p0.x, dz = p1.z - p0.z
      const dl = Math.hypot(dx, dz) || 1e-6
      dx /= dl; dz /= dl
      L.push([rpts[i].x - dz * HW, rpts[i].z + dx * HW])
      R.push([rpts[i].x + dz * HW, rpts[i].z - dx * HW])
    }
    const pos: number[] = [], nrm: number[] = []
    const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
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
    for (let i = 0; i < NSEG; i++) pushQuad(L[i], R[i], R[i + 1], L[i + 1])
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
    const road = new THREE.Mesh(g, lam(0x6e6046))
    road.receiveShadow = hi
    staticRoot.add(road)
    // колеи: тёмный пунктир по обеим сторонам
    const trk = lam(0x5c5240)
    for (let i = 0; i < NSEG; i += 2) {
      for (const s of [-1, 1]) {
        const mx = (rpts[i].x + rpts[i + 1].x) / 2 + (rpts[i + 1].z - rpts[i].z) / (Math.hypot(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z) || 1) * 1.7 * s
        const mz = (rpts[i].z + rpts[i + 1].z) / 2 - (rpts[i + 1].x - rpts[i].x) / (Math.hypot(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z) || 1) * 1.7 * s
        const rut = new THREE.Mesh(boxGeo, trk)
        rut.scale.set(0.9, 0.06, 2.4)
        rut.position.set(mx, terrainHeight(mx, mz) + 0.27, mz)
        rut.rotation.y = Math.atan2(rpts[i + 1].x - rpts[i].x, rpts[i + 1].z - rpts[i].z)
        rut.receiveShadow = hi
        staticRoot.add(rut)
      }
    }
    // щит у примыкания к Р-1 (лицом к трассе, западному потоку)
    addTownSign(-118.5, 100.0, Math.atan2(-0.94, 0.34), 'ПРИЛИВ', 'ges')
  }

  // ============================================================
  // v59 «ОТВАЛ»: СВАЛКА на западном берегу — террасы лома,
  // козловой кран с магнитом, пресс-кузовов, забор из плит,
  // сторожка/веломастерская (здания — из generateTowns)
  // ============================================================
  {
    const rustMat = lam(0x6e5238)
    const rustDark = lam(0x55402c)
    const scrapMat = lam(0x7d7468)   // смесь металла
    const scrap2 = lam(0x8a8378)
    const concMat = lam(0x8f8d86)
    const tireMat = lam(0x1a1b1d)
    const whiteMat = lam(0xb8b4ac)   // ржавая «белая техника»
    const greenMat = lam(0x4e6a4a)   // бункер
    const jbox = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
      const m = new THREE.Mesh(boxGeo, mat)
      m.scale.set(w, h, d)
      m.position.set(x, y, z)
      m.rotation.y = ry
      m.castShadow = hi
      m.receiveShadow = hi
      staticRoot.add(m)
      return m
    }
    const jy = (x: number, z: number) => terrainHeight(x, z)

    // ---- ЗАБОР из плит ПО-2 (периметр ~64×52, ворота на восток) ----
    // ворота: восточная сторона z 87..103 — проём 16 м
    const slabFence = (x0: number, z0: number, x1: number, z1: number, skip?: (z: number) => boolean) => {
      const dx = x1 - x0, dz = z1 - z0
      const len = Math.hypot(dx, dz)
      const n = Math.floor(len / 2.75)
      const ry = Math.atan2(dx, dz) + Math.PI / 2
      // v59: коллайдер — AABB-приближение повёрнутой плиты (как
      // ячейки палубы мостов): длинная ось локальная X
      const chx = Math.abs(Math.cos(ry)) * 1.28 + Math.abs(Math.sin(ry)) * 0.14
      const chz = Math.abs(Math.sin(ry)) * 1.28 + Math.abs(Math.cos(ry)) * 0.14
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const px = x0 + dx * t, pz = z0 + dz * t
        if (skip && skip(pz)) continue
        const py = jy(px, pz)
        jbox(2.55, 1.85, 0.22, concMat, px, py + 0.92, pz, ry)
        colliders.push({ kind: 'box', cx: px, cz: pz, y0: py, y1: py + 1.85, hx: chx, hz: chz })
      }
    }
    slabFence(-642, 70, -578, 70)                       // север
    slabFence(-642, 122, -578, 122)                     // юг
    slabFence(-642, 70, -642, 122)                      // запад (к обрыву)
    slabFence(-578, 70, -578, 122, z => z > 85 && z < 105) // восток — ворота 20 м
    // ---- ВОРОТА: створки-распахнуты + знак ----
    jbox(0.12, 2.2, 4.4, rustMat, -577.5, jy(-577.5, 87.2) + 1.1, 87.2, 0.8)
    jbox(0.12, 2.2, 4.4, rustMat, -577.5, jy(-577.5, 102.8) + 1.1, 102.8, -0.8)
    // v59 БАГФИКС «знак в створе ворот»: стойка знака (цилиндр r0.14)
    // стояла в ЦЕНТРЕ проёма (−576.5, 95) — пешеход/джип строго по
    // оси ворот тыкался в неё (живой тест: проход встал на x −576.0).
    // Перенесены к северному крылу — у проёма, но не в створе
    addTownSign(-576.5, 106, Math.PI / 2, 'ОТВАЛ', 'junkyard')

    // ---- КОЗЛОВОЙ КРАН (портал 20×10, магнит на цепи) ----
    {
      const legs: [number, number][] = [[-612, 86], [-598, 86], [-612, 104], [-598, 104]]
      for (const [lx, lz] of legs) {
        const ly = jy(lx, lz)
        jbox(0.55, 7.2, 0.55, rustMat, lx, ly + 3.6, lz)
        colliders.push({ kind: 'box', cx: lx, cz: lz, y0: ly, y1: ly + 7.2, hx: 0.28, hz: 0.28 })
      }
      // пролётное строение
      jbox(15.4, 1.15, 1.0, rustDark, -605, jy(-605, 95) + 7.75, 95)
      jbox(15.4, 0.14, 1.6, rustMat, -605, jy(-605, 95) + 8.45, 95)
      // кабина-тележка + цепь + магнит-диск
      jbox(1.7, 1.1, 1.4, rustDark, -601, jy(-601, 95) + 6.6, 95)
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.2, 6), scrapMat)
      chain.position.set(-601, jy(-601, 95) + 4.4, 95)
      staticRoot.add(chain)
      const magnet = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.35, 12), rustDark)
      magnet.position.set(-601, jy(-601, 95) + 2.6, 95)
      magnet.castShadow = hi
      staticRoot.add(magnet)
      colliders.push({ kind: 'cylinder', cx: -601, cz: 95, y0: jy(-601, 95) + 2.4, y1: jy(-601, 95) + 2.95, r: 0.75 })
      // под магнитом — сплющенный куб (то, что «поднимали»)
      jbox(1.5, 0.55, 1.5, scrapMat, -601, jy(-601, 95) + 0.3, 95, 0.3)
    }

    // ---- ПРЕСС-КУЗОВОВ (бетонный бокс, проём на восток) ----
    {
      const px = -626, pz = 108
      const py = jy(px, pz)
      const W = 6.2, D = 5.2, H = 3.6
      // задняя (запад), боковые (север/юг) стены + крыша
      jbox(0.4, H, D, concMat, px - W / 2 + 0.2, py + H / 2, pz)
      colliders.push({ kind: 'box', cx: px - W / 2 + 0.2, cz: pz, y0: py, y1: py + H, hx: 0.2, hz: D / 2 })
      jbox(W, H, 0.4, concMat, px, py + H / 2, pz - D / 2 + 0.2)
      colliders.push({ kind: 'box', cx: px, cz: pz - D / 2 + 0.2, y0: py, y1: py + H, hx: W / 2, hz: 0.2 })
      jbox(W, H, 0.4, concMat, px, py + H / 2, pz + D / 2 - 0.2)
      colliders.push({ kind: 'box', cx: px, cz: pz + D / 2 - 0.2, y0: py, y1: py + H, hx: W / 2, hz: 0.2 })
      jbox(W, 0.45, D, concMat, px, py + H + 0.22, pz)
      colliders.push({ kind: 'box', cx: px, cz: pz, y0: py + H, y1: py + H + 0.45, hx: W / 2, hz: D / 2 })
      // гидроцилиндр-пресс (внутри, вертикальный шток с плитой)
      jbox(1.6, 1.6, 1.6, scrapMat, px, py + 0.8, pz - 0.9, 0.25)
      jbox(1.1, 1.4, 1.1, rustDark, px, py + 2.6, pz - 0.9)
      // лут: схрон military в глубине пресса
      lootSpots.push({ x: px - 1.2, z: pz + 0.8, y: py + 0.5, tier: 'military', inside: true, guaranteed: true })
    }

    // ---- ТЕРРАСЫ ЛОМА (4 кучи: конус + торчащий реквизит) ----
    const mound = (mx: number, mz: number, r: number, hgt: number, ry: number) => {
      const my = jy(mx, mz)
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, hgt, 9), scrapMat)
      cone.position.set(mx, my + hgt / 2 - 0.25, mz)
      cone.rotation.y = ry
      cone.castShadow = hi
      cone.receiveShadow = hi
      staticRoot.add(cone)
      colliders.push({ kind: 'cylinder', cx: mx, cz: mz, y0: my, y1: my + hgt * 0.62, r: r * 0.72 })
      // торчащий реквизит: ржавые листы + колёса + труба
      jbox(1.7, 0.1, 1.1, scrap2, mx + r * 0.5, my + hgt * 0.55, mz + r * 0.3, ry + 0.7)
      jbox(1.2, 0.1, 0.8, scrap2, mx - r * 0.42, my + hgt * 0.4, mz - r * 0.36, ry - 0.5)
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.1, 8), rustMat)
      pipe.position.set(mx + r * 0.24, my + hgt * 0.75, mz - r * 0.3)
      pipe.rotation.z = 0.5
      pipe.rotation.y = ry
      pipe.castShadow = hi
      staticRoot.add(pipe)
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12), tireMat)
      wheel.rotation.z = Math.PI / 2
      wheel.rotation.y = ry + 0.4
      wheel.position.set(mx - r * 0.3, my + hgt * 0.5, mz + r * 0.42)
      wheel.castShadow = hi
      staticRoot.add(wheel)
    }
    mound(-632, 82, 4.2, 3.4, 0.4)
    mound(-634, 110, 4.6, 3.8, 1.9)
    mound(-596, 112, 3.8, 3.0, 2.8)
    mound(-596, 78, 3.2, 2.4, 4.6)
    lootSpots.push({ x: -632, z: 86, y: jy(-632, 86) + 0.3, tier: 'common', inside: false })
    lootSpots.push({ x: -634, z: 105.5, y: jy(-634, 105.5) + 0.3, tier: 'common', inside: false })
    lootSpots.push({ x: -599, z: 115, y: jy(-599, 115) + 0.3, tier: 'common', inside: false })
    lootSpots.push({ x: -594, z: 75, y: jy(-594, 75) + 0.3, tier: 'mid', inside: false, guaranteed: true })

    // ---- РАЗБИТЫЕ МАШИНЫ ×3 (остовы без колёс, ржавые) ----
    const wreck = (wx: number, wz: number, ry: number, col: THREE.Material) => {
      const wy = jy(wx, wz)
      jbox(4.3, 1.05, 1.85, col, wx, wy + 0.55, wz, ry)
      jbox(2.0, 0.85, 1.7, col, wx - 0.25, wy + 1.45, wz, ry)
      // выбитые стёкла — тёмные проёмы-накладки
      jbox(1.6, 0.5, 1.72, tireMat, wx - 0.25, wy + 1.5, wz, ry)
      jbox(1.7, 0.5, 0.12, tireMat, wx + 1.9, wy + 0.95, wz, ry)
      // колёса-остатки
      for (const [ox, oz] of [[-1.5, 0.85], [1.5, 0.85], [-1.5, -0.85], [1.5, -0.85]] as [number, number][]) {
        const c = Math.cos(ry), s = Math.sin(ry)
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10), tireMat)
        wheel.rotation.z = Math.PI / 2
        wheel.rotation.y = ry
        wheel.position.set(wx + ox * c - oz * s, wy + 0.34, wz + ox * s + oz * c)
        staticRoot.add(wheel)
      }
      // v59: AABB повёрнутого остова (длинная ось локальная Z)
      const whx = Math.abs(Math.sin(ry)) * 2.15 + Math.abs(Math.cos(ry)) * 0.95
      const whz = Math.abs(Math.cos(ry)) * 2.15 + Math.abs(Math.sin(ry)) * 0.95
      colliders.push({ kind: 'box', cx: wx, cz: wz, y0: wy, y1: wy + 1.9, hx: whx, hz: whz })
    }
    wreck(-588, 114, 0.6, rustMat)
    wreck(-622, 92, -0.9, scrap2)
    wreck(-604, 70.5, 2.4, rustDark)

    // ---- ШТАБЕЛИ ШИН ×3 + БУНКЕР-КОНТЕЙНЕР ----
    const tires = (tx: number, tz: number, n: number) => {
      const ty = jy(tx, tz)
      for (let i = 0; i < n; i++) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.26, 12), tireMat)
        t.position.set(tx + (i % 2 ? 0.08 : -0.06), ty + 0.14 + i * 0.26, tz)
        t.rotation.y = i * 0.4
        t.castShadow = hi
        staticRoot.add(t)
      }
      colliders.push({ kind: 'cylinder', cx: tx, cz: tz, y0: ty, y1: ty + n * 0.26 + 0.1, r: 0.5 })
    }
    tires(-585, 100, 4)
    tires(-636, 96, 3)
    tires(-607, 117, 4)
    {
      const bx = -618, bz = 118
      const by = jy(bx, bz)
      jbox(2.6, 1.35, 1.5, greenMat, bx, by + 0.7, bz, 0.35)
      jbox(2.5, 0.12, 1.4, rustDark, bx, by + 1.42, bz, 0.35)
      colliders.push({ kind: 'box', cx: bx, cz: bz, y0: by, y1: by + 1.45, hx: 1.25, hz: 0.8 })
      lootSpots.push({ x: bx + 1.6, z: bz + 0.6, y: by + 0.25, tier: 'common', inside: false })
    }

    // ---- БЕЛАЯ ТЕХНИКА (холодильник/стиралка — прим. свалки) ----
    jbox(0.75, 1.7, 0.7, whiteMat, -594, jy(-594, 88) + 0.85, 88, 0.3)
    jbox(0.65, 0.85, 0.65, whiteMat, -595.5, jy(-595.5, 90) + 0.43, 90, -0.4)
    jbox(0.75, 1.7, 0.7, whiteMat, -630, jy(-630, 118) + 0.85, 118, 1.2)

    // ---- ВЕЛОСТОЙКА у мастерской (две трубы + щит «ПРОКАТ») ----
    {
      const rx = -607, rz = 80
      const ry = jy(rx, rz)
      for (const off of [-1.1, 1.1]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 8), scrapMat)
        rail.rotation.z = Math.PI / 2
        rail.position.set(rx, ry + 0.55, rz + off)
        staticRoot.add(rail)
      }
      jbox(3.6, 0.08, 0.08, scrapMat, rx, ry + 0.55, rz)
      // щит «ВЕЛОПРОКАТ · СТРЕЛА»
      const panel = textPanel(1.9, 1.0, (gc, w, h) => {
        gc.fillStyle = '#3f6a30'
        gc.fillRect(0, 0, w, h)
        gc.strokeStyle = '#ffd84d'
        gc.lineWidth = 4
        gc.strokeRect(4, 4, w - 8, h - 8)
        gc.fillStyle = '#ffffff'
        gc.font = 'bold 15px Arial'
        gc.textAlign = 'center'
        gc.textBaseline = 'middle'
        gc.fillText('ВЕЛОПРОКАТ', w / 2, h / 2 - 9)
        gc.fillStyle = '#ffd84d'
        gc.fillText('«СТРЕЛА»', w / 2, h / 2 + 11)
      })
      panel.position.set(rx, ry + 1.75, rz)
      staticRoot.add(panel)
      const back = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.0), lam(0x33492c))
      back.position.set(rx, ry + 1.75, rz - 0.05)
      back.rotation.y = Math.PI
      staticRoot.add(back)
      jbox(0.08, 1.2, 0.08, scrapMat, rx, ry + 0.6, rz - 0.55)
    }
    // лут у мастерской (запчасти)
    lootSpots.push({ x: -611, z: 75.5, y: jy(-611, 75.5) + 0.25, tier: 'mid', inside: false })
  }

  // ---------- Деревья (инстансинг: ели + лиственные) ----------
  // v55 «ПРИЛИВ»: гидроузел — режимная зона: лес вырублен
  // (плотина/зал/эстакада труб и подход к пирсу)
  const onGesSite = (x: number, z: number): boolean =>
    (x > -175 && x < -46 && z > 184 && z < 238)
    || (x > -114 && x < -78 && z > 118 && z < 148)
  // v59 «ОТВАЛ»: свалка — расчищенная площадка (террасы лома
  // не должны прорастать ёлками)
  const onJunkSite = (x: number, z: number): boolean =>
    x > -648 && x < -572 && z > 64 && z < 128
  // v173 «ФОТОРЕАЛ-СКАНЫ»: роща GLB-сканов у Лугового (−180,−250,
  // r=28) — процедурные ели/лиственные там вырублены, чтобы
  // low-poly конусы не торчали между скан-деревьями
  const onGroveSite = (x: number, z: number): boolean =>
    Math.hypot(x + 180, z + 250) < 28
  // v186 «ЛЕС»: плотность как в настоящем лесу. v185 было ~1710
  // деревьев на 256 га = 6.7/га — по лесоводным нормам это саванна
  // (паркland 15-150/га, лес 300-1000/га; FAO: посадки 2×2м=2500/га,
  // старый сосняк 15-150/га). Джиттер-сетка 12 м + шум полян:
  // в среднем ~150-250 дер/га с полянами и чащами → ~40-55К точек.
  // Сверхлёгкие LOD (pine_lod2 673 трис, oak_group_lod 3.9К,
  // birch_scan_lod 5.2К, bush_lod3 2.3К) + ячейки 200 м в nature.ts
  // держат бюджет ~3М трис (sweet spot по three.js forum).
  const coniferCount = ultra ? 1150 : hi ? 950 : 520
  const decidCount = ultra ? 560 : hi ? 460 : 240
  // v217 «УДАЛИ ВСЕ ДЕРЕВЬЯ БУКВАЛЬНО»: примитивы ели/берёзы
  // (ствол-цилиндр + крона-конус/сфера) и материалы v10 — СНЯТЫ.
  // placeTrees ниже — только ГЕНЕРАТОР ТОЧЕК NATURE_SPOTS (по нему
  // game.ts сажал GLB-деревья; рассадка v217 удалена). Геометрий
  // деревьев больше не существует ни в одной ветке кода.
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
    // v52 «СТРЕЛА»/v67 «СЕТЬ»: коридоры ВСЕХ тросов сети — под
    // тросом чисто (ель 6-8 м у посадки упёрлась бы в трос на
    // снижении; коридор 5 м — «тросовая просека», L5 режет лес
    // вдоль северного берега читаемой полосой)
    for (const zs of ZIPLINES) {
      const zbx = zs.bx - zs.ax, zbz = zs.bz - zs.az
      const zt = Math.max(0, Math.min(1, ((x - zs.ax) * zbx + (z - zs.az) * zbz) / (zbx * zbx + zbz * zbz)))
      if (Math.hypot(x - (zs.ax + zbx * zt), z - (zs.az + zbz * zt)) < 5) return true
    }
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
    // v56 «КЛЁВ»: подъезд к пирсу ГЭС — без ёлок посреди полотна
    for (let s = 0; s < GES_PATH.length - 1; s++) {
      const [ax, az] = GES_PATH[s], [bx2, bz2] = GES_PATH[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 7) return true
    }
    return false
  }
  /** v186: onRoadOrTown БЕЗ запрета городов — города фильтруются
   *  в placeTrees отдельно (жилым разрешены дворовые деревья)
   *  v188: коридоры сужены (7→5-5.5 м) — просека читается, но
   *  не выжигает полосу леса; котлован 10→6 м */
  function onRoadOrTownNoTowns(x: number, z: number): boolean {
    if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 6) return true
    if (x > 176 && x < 226 && z > 176 && z < 214) return true
    if (onCableRoute(x, z, 9)) return true
    for (const zs of ZIPLINES) {
      const zbx = zs.bx - zs.ax, zbz = zs.bz - zs.az
      const zt = Math.max(0, Math.min(1, ((x - zs.ax) * zbx + (z - zs.az) * zbz) / (zbx * zbx + zbz * zbz)))
      if (Math.hypot(x - (zs.ax + zbx * zt), z - (zs.az + zbz * zt)) < 5) return true
    }
    for (const [ai, bi] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
      const abx = b.x - a.x, abz = b.z - a.z
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)) < 5) return true
    }
    if (onRunwayPad(x, z)) return true
    for (let s = 0; s < ARTESIAN_PATH.length - 1; s++) {
      const [ax, az] = ARTESIAN_PATH[s], [bx2, bz2] = ARTESIAN_PATH[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 4) return true
    }
    for (let s = 0; s < DIRT_ROAD_PTS.length - 1; s++) {
      const [ax, az] = DIRT_ROAD_PTS[s], [bx2, bz2] = DIRT_ROAD_PTS[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 5.5) return true
    }
    for (let s = 0; s < GES_PATH.length - 1; s++) {
      const [ax, az] = GES_PATH[s], [bx2, bz2] = GES_PATH[s + 1]
      const abx = bx2 - ax, abz = bz2 - az
      const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz)))
      if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < 5.5) return true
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

  // v50 «ГРИБ»: координаты посаженных деревьев — съедобные грибы
  // растут У ДЕРЕВЬЕВ (лес, а не поле/город)
  const treePts: number[] = []
  // v179 «ПОЛНАЯ ИНТЕГРАЦИЯ»: точки рассадки деревьев/кустов для
  // GLB-кита (nature.ts). conifer=true → сосна/ель-сканы,
  // false → лиственные. После buildWorld массивы копируются в
  // экспорт NATURE_SPOTS/BUSH_SPOTS (см. конец buildWorld)
  NATURE_SPOTS.length = 0
  BUSH_SPOTS.length = 0
  GRASS_SPOTS.length = 0
  let placeTreesConifer = true
  // v186: счётчик посаженных деревьев (для лога) + инструментка
  // фильтр-воронки (временно, для отладки плотности)
  let placed186 = 0
  const dbg186 = {
    h: 0, water: 0, site: 0, road: 0, hamlet: 0, density: 0,
    // v188-диагностика: чем именно режется лес
    townMil: 0, townRes: 0, roadCor: 0, hamlet2: 0,
  }
  // v186 «ЛЕС»: шум полян/чащ — та же октавная структура, что у
  // рельефа (масштаб ~90 м), чтобы лес рос «клочьями», а не
  // равномерным ковром: густые чащи ↔ поляны с кустарником
  const forestNoise = createNoise2D(() => 4242)
  const fDensity = (x: number, z: number): number => {
    // базовая густота 0..1 (двухоктавный шум, крупка + поляны).
    // v188: база 0.85 — глухой лес, поляны редки (даёт прострел
    // редких полян; на пригодной земле ~110-160/га)
    const n1 = forestNoise(x * 0.008 + 50, z * 0.008 + 50)      // поляны ~125 м
    const n2 = forestNoise(x * 0.028 + 900, z * 0.028 + 900)    // чащи ~36 м
    return Math.max(0, Math.min(1, 0.85 + n1 * 0.40 + n2 * 0.14))
  }
  // v186: коллайдеры НЕ каждому дереву: физика живёт в spatial-
  // grid (physics.ts CELL=40), 40К цилиндров переполнили бы ячейки
  // у дорог. Ставим коллайдер только если дерево в «игровой зоне» —
  // в 18 м от оси дороги/тропы/города (там ходит игрок) или на
  // редком геройском дереве. Остальное — визуал (стволы видны,
  // но сквозь чащу в глубине леса игрок не пойдёт)
  // v190 «НЕВИДИМЫЕ СТЕНЫ»: раньше здесь стоял слепой colliders.push
  // (цилиндр вслепую — по факту «капсула-коллайдер» Unity: коллайдер
  // есть, а дерева может не быть, если модель не загрузилась).
  // Теперь — только ФЛАГ road в NATURE_SPOTS; game.ts ставит коллайдер
  // ТОЛЬКО если дерево реально отрисовано (placeNatureInstanced=true)
  // и добавляет его в живую сетку (addCollidersToGrid)
  const forestNearRoad = (x: number, z: number, _h: number, _s: number): boolean => {
    void _h; void _s
    return onRoadOrTown(x, z, 6)
  }
  function placeTrees(count: number) {   // v217: гео/мат-параметры сняты — примитивов деревьев нет
    // v179 «ПОЛНАЯ ИНТЕГРАЦИЯ ПРИРОДЫ»: процедурные ели/берёзы
    // (конус на цилиндре) УБРАНЫ — точки рассадки копятся в
    // NATURE_SPOTS (экспорт), по ним game.ts рассаживает GLB-модели
    // деревьев (InstancedMesh, 1 draw call на вид).
    // v217: сигнатура сокращена — примитивов деревьев больше нет
    // v186 «ЛЕС»: ДЖИТТЕР-СЕТКА вместо чистого рандома: сетка 12 м
    // (против кластеризации «два ствола вплотную, потом 60 м
    // пусто»), джиттер ±4 м, вероятность посадки — fDensity(x,z)
    // (поляны/чащи). Хвойность решает ВТОРОЙ шум (крупные массивы
    // хвойного леса ↔ лиственные рощи, а не шахматная доска).
    // ОДИН проход (v186-фикс: чётность сетки резала 50% мест,
    // а две волны ещё 50% — выходило 980 деревьев вместо 6-8К).
    if (!placeTreesConifer) return  // вторая волна больше не нужна
  // v188 «ГЛУХОЙ ЛЕС»: v186 давала ~3400 деревьев (13/га всей
  // карты / ~27/га суши — саванна; юзер: «деревья в прежнем
  // месте»). Причина воронки: фильтр дорог/городов выкашивал 60%
  // пригодной земли. Меры: сетка 9→7 м (×1.65 узлов), шум
  // плотнее (база 0.85), коридоры дорог 7→5 м, деревьям у жиле
  // зелёный свет чаще (0.22→0.30). Цель ~10-13К деревьев =
  // 80-150/га суши — по лесоводным нормам «лес», не «парк».
  // Бюджет держат СВЕРХЛЁГКИЕ масс-LOD (v188): oak_group_lod2
  // 1.3К, birch_lod2 1.6К, pine_lod2 673 + ячеистая видимость
  // (nature.ts updateNatureCellVisibility).
  const GRID = 6
  const JITTER = 2.5
    const coniferNoise = createNoise2D(() => 777)
    let node = 0
    const half = MAP_SIZE * 0.46
    for (let gx = -half; gx <= half; gx += GRID) {
      for (let gz = -half; gz <= half; gz += GRID) {
        node++
        const x = gx + (Math.random() - 0.5) * 2 * JITTER
        const z = gz + (Math.random() - 0.5) * 2 * JITTER
        const h = terrainHeight(x, z)
        if (h < 3 || h > 34) { dbg186.h++; continue }
        // v55 «ПРИЛИВ»: вода — и в чашке/канале (дно 2.5..4.9 выше
        // порога h<3!) — ель в воде невозможна
        if (isWater(x, z)) { dbg186.water++; continue }
        // v55: площадка ГЭС чиста — плотина/зал/подход к пирсу
        if (onGesSite(x, z) || onJunkSite(x, z) || onGroveSite(x, z)) { dbg186.site++; continue }
        // v186-ФИКС «ПЛОТНОСТЬ»: раньше onRoadOrTown(x,z,12) выкашивал
        // 27% карты городами (r+12 у 29 локаций) — лес был саванной.
        // Теперь: ЖИЛЫЕ города (village/town/farm/sanatorium) разрешают
        // РЕДКИЕ дворовые деревья (в 3 раза реже леса, не на зданиях),
        // военные/промышленные зоны по-прежнему выкошены начисто.
        // Дороги — коридор 6 м (просека читается, но не выжигает полосу)
        let roadCut = false
        for (const t of towns) {
          const d = Math.hypot(x - t.x, z - t.z)
          if (d < t.radius + 6) {
            const residential = t.kind === 'village' || t.kind === 'town' || t.kind === 'farm' || t.kind === 'sanatorium'
            // v188-ФИКС «САВАННА»: фильтр воен/пром зон выкашивал 33 га
            // (25% суши) — в полёте было видно, что промзоны и маяки
            // стоят посреди СТЕПИ. Правила теперь:
            //  • военные (база/аэродром/тюрьма/радио) — чисто: бой-зоны
            //    читаются, налёт леса не путает ИИ-маршруты;
            //  • прочие зоны (маяк/порт/руины/разъезд/обсерватория/
            //    лагерь/нефтепромысел) — здания отсекает overlapsBuilding,
            //    окраины зарастают лесом как в жизни (ценз 0.5);
            //  • жилые — дворовые рощицы (ценз 0.30).
            if (t.tier === 'military') { roadCut = true; dbg186.townMil++; break }
            if (overlapsBuilding(x, z, 5) || Math.random() > (residential ? 0.30 : 0.50)) {
              roadCut = true; dbg186.townRes++; break
            }
          }
        }
        if (roadCut) { dbg186.road++; continue }
        // дороги/коридоры/площадки — как в onRoadOrTown, но БЕЗ
        // повторного запрета городов (выше уже разрешили жилые)
        if (onRoadOrTownNoTowns(x, z)) { dbg186.road++; dbg186.roadCor++; continue }
        // v41 «УЛИЦЫ»: ёлки не на «пятнах» хуторов — ровный двор без
        // деревьев сквозь дом/сарай (пятно накрывает и двор с сараем)
        let onHamletPad = false
        for (const p of HAMLET_PADS) {
          if (Math.abs(x - p.x) < p.hw + 2 && Math.abs(z - p.z) < p.hd + 2) { onHamletPad = true; break }
        }
        if (onHamletPad) { dbg186.hamlet++; continue }
        // v186: шум решает — поляна (пропуск) или чаща (дерево)
        if (Math.random() > fDensity(x, z)) { dbg186.density++; continue }
        const s = 0.8 + Math.random() * 0.6
        // v190: флаг «у дороги» вместо слепого коллайдера (см. лес выше)
        const road = forestNearRoad(x, z, h, s)
        // v186: хвойность — шум массивов (масштаб ~150 м): юг-восток
        // в основном лиственный, север-запад — хвойный, как в мире
        const conifer = coniferNoise(x * 0.0066 + 33, z * 0.0066 + 33) > -0.15
        NATURE_SPOTS.push({ x, z, h, s, conifer, road })
        // v50 «ГРИБ»: дерево записано — грибы растут у деревьев.
        // v188: деревьев теперь ~12К — treePts подвыборкой (каждый
        // ~60-й узел — плотность грибов не раздуваем), не полный список
        if ((node % 60) === 0) treePts.push(x, z, h)
        placed186++
      }
    }
  }
  // v179: обе волны — хвойные, потом лиственные
  // v186: count-параметры больше не лимитируют (сетка решает сама),
  // волны делят узлы по чётности — хвойных ~55%, лиственных ~45%
  placeTreesConifer = true
  placeTrees(coniferCount)
  placeTreesConifer = false
  placeTrees(decidCount)   // v217: вторая волна внутри сразу return
  // v217: лог переименован — это ТОЧКИ рельефа для кустов/грибов,
  // НИ ОДНОГО дерева по ним не ставится (рассадка деревьев удалена)
  console.log('[forest] v217 точек рельефа:', NATURE_SPOTS.length, '(деревьев НЕТ —',
    'все сняты; точки кормят кусты/грибы; воронка фильтра: высота −', dbg186.h,
    'вода −', dbg186.water, 'площадки −', dbg186.site, 'дороги −', dbg186.road,
    'воен/пром −', dbg186.townMil, 'жилые −', dbg186.townRes, 'коридоры −', dbg186.roadCor,
    'хуторы −', dbg186.hamlet, 'шум −', dbg186.density, ')')

  // ---------- Кусты ----------
  // ФИКС «ПРОСВЕЧИВАНИЯ»: кусты и трава больше не спавнятся
  // внутри зданий — раньше они прорастали сквозь пол и стены.
  // v45 «ПРОКАТ»: реквизит парка чист от кустов/травы — плаза
  // (гравий), аллеи, фонтан, клумбы, огневой рубеж ТИРа «МИШЕНЬ»
  // (куст у столба утки в живом матче читался «проросшим сквозь
  // мишень»; Math.random-жёлоб не сидит — вырезаем зону целиком)
  const onParkProps = (x: number, z: number): boolean => {
    // плаза-диск (гравий) + чаша фонтана
    if (Math.hypot(x - PARK.x, z - PARK.plazaZ) < PARK.plazaR + 1.2) return true
    // три аллеи (гравий ±2.5 м)
    const strips: [number, number, number, number][] = [
      [PARK.x, 506, PARK.wheelX, PARK.wheelZ - 5.5],
      [112, PARK.plazaZ - 4, PARK.carouselX + 6.5, PARK.carouselZ],
      [128, PARK.plazaZ + 2, PARK.swingX - 5, PARK.swingZ - 3],
    ]
    for (const [ax, az, bx, bz] of strips) {
      const dx = bx - ax, dz = bz - az
      const L2 = dx * dx + dz * dz
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2))
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 2.5) return true
    }
    // ТИР: прилавок + утки на столбах
    if (Math.hypot(x - TIR.x, z - TIR.z) < 5) return true
    for (const d of TIR.ducks) {
      if (Math.hypot(x - d.x, z - d.z) < 3) return true
    }
    // клумбы (6 пятен, синхронно с блоком геометрии выше)
    for (const [bx, bz] of [[135, 504], [109, 496], [124, 504], [97, 515], [146, 486], [85, 478]] as [number, number][]) {
      if (Math.hypot(x - bx, z - bz) < 2.5) return true
    }
    // v62 «ПОЛИГОН»: зона сигнального полигона «ЗАРНИЦА» (рубеж
    // мешков, линия мишеней, флагшток, цинки, щит) — трава/кусты
    // не прорастают сквозь реквизит
    if (x > 124 && x < 148 && z > 459 && z < 492) return true
    return false
  }

  const bushCount = ultra ? 5600 : hi ? 3000 : 900   // v188: подлесок гуще под глухой лес
  // v179 «ИНТЕГРАЦИЯ»: процедурные сферы-кусты УБРАНЫ — точки
  // копятся в BUSH_SPOTS, game.ts рассаживает куст-скан GLB
  // (InstancedMesh). Радиус коллайдера — по модели
  const bushes = { count: 0 }   // совместимость имени для счётчика ниже
  let placedBush = 0
  let guard = 0
  outer_bush:
  while (placedBush < bushCount && guard < bushCount * 8) {
    guard++
    const x = (Math.random() - 0.5) * MAP_SIZE * 0.9
    const z = (Math.random() - 0.5) * MAP_SIZE * 0.9
    const h = terrainHeight(x, z)
    if (h < 2.5) continue
    // v55 «ПРИЛИВ»: кусты не в воде озера (дно чаши как раз
    // 2.5-6.5 — выше старого порога!) и не на площадке ГЭС
    if (isWater(x, z)) continue
    if (onGesSite(x, z) || onJunkSite(x, z) || onGroveSite(x, z)) continue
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
    // v45: кусты не прорастают сквозь реквизит парка (ТИР/фонтан/
    // клумбы/аллеи/плаза)
    if (onParkProps(x, z)) continue
    const s = 0.7 + Math.random() * 0.9
    BUSH_SPOTS.push({ x, z, h, s })
    placedBush++
  }
  bushes.count = placedBush

  // ---------- Трава (только high/ultra; не сквозь полы домов) ----------
  // v183 «ТРАВА-GLB»: процедурные конусы (ConeGeometry, до 2600
  // инстансов) заменены моделью grass_yard.glb (5.2К трис, со скринов
  // юзера) — статик-упаковка в nature.ts + InstancedMesh. Точки
  // копятся в GRASS_SPOTS (экспорт), рассадка в game.ts (initNatureIsland);
  // пучки анимированной травы у городов остаются клонами (микшеры).
  // v186 «ТРАВА НА ВСЮ КАРТУ»: чистый рандом давал 2400 пучков на
  // 256 га = 1 пучок на 1000 м² (юзер видел «траву только рядом»).
  // Теперь джиттер-сетка 9 м (~20К пучков ultra): пучок каждые
  // ~80-100 м² при радиусе видимости пучка ~1.5 м. Дистанцию
  // отсечения даёт НЕ сетка, а материал (game.ts: fade после 140 м),
  // как в AAA (Skyrim Ultra 100 м, Unity max 250 м, GoT 83К травинок)
  if (hi) {
    const grassCount = ultra ? 2400 : 1400  // совместимость (не используется сеткой)
    void grassCount
    const GGRID = ultra ? 9 : 11           // сетка пучков, м
    const GJIT = 3
    let placedGrass = 0
    const ghalf = MAP_SIZE * 0.45
    for (let gx = -ghalf; gx <= ghalf; gx += GGRID) {
      for (let gz = -ghalf; gz <= ghalf; gz += GGRID) {
        const x = gx + (Math.random() - 0.5) * 2 * GJIT
        const z = gz + (Math.random() - 0.5) * 2 * GJIT
        const h = terrainHeight(x, z)
        if (h < 2.5 || h > 28) continue
        // v55 «ПРИЛИВ»: трава не в воде озера и не на площадке ГЭС
        if (isWater(x, z)) continue
        if (onGesSite(x, z) || onJunkSite(x, z) || onGroveSite(x, z)) continue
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
        // v45: трава не сквозь гравий плузы/аллей и реквизит парка
        if (onParkProps(x, z)) continue
        GRASS_SPOTS.push({ x, z, h })
        placedGrass++
      }
    }
    console.log('[grass] v186 сетка', GGRID + 'м:', placedGrass, 'пучков травы')
    // (меш травы не строим — рассадит game.ts по GRASS_SPOTS)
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
    // v55 «ПРИЛИВ»: валуны не в воде озера и не на площадке ГЭС
    if (isWater(x, z)) continue
    if (onGesSite(x, z) || onJunkSite(x, z) || onGroveSite(x, z)) continue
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

  // ============================================================
  // v50 «ГРИБ»: ТИХАЯ ОХОТА. Третий продовольственный контур
  // после охоты (дичь, T) и рыбалки (рыба, 6): съедобные грибы —
  // лут-споты У ДЕРЕВЬЕВ + гарантированная ГРИБНАЯ ПОЛЯНА с
  // реквизитом (пенёк, корзина грибника, табличка, брёвнышко).
  // Подбор F, трапеза Y (+35 HP). Мухоморы — ДЕКОР (не собираются):
  // красные шляпки в крапинку, чтобы поляна читалась «грибной».
  // ============================================================
  {
    const rand5 = mulberry32(5050)
    // ---- поиск места для ГРИБНОЙ ПОЛЯНЫ: сухая поляна в лесу
    let gx = 0, gz = 0, gh = 0, gladeFound = false
    for (let tries = 0; tries < 600 && !gladeFound; tries++) {
      const x = (rand5() - 0.5) * MAP_SIZE * 0.62
      const z = (rand5() - 0.5) * MAP_SIZE * 0.62
      const h = terrainHeight(x, z)
      if (h < 5 || h > 24) continue
      // уклон ≤ 1.2 м / 4 м — реквизит стоит ровно
      if (Math.abs(terrainHeight(x + 4, z) - h) > 1.2) continue
      if (Math.abs(terrainHeight(x, z + 4) - h) > 1.2) continue
      let bad = false
      for (const t of towns) { if (Math.hypot(x - t.x, z - t.z) < t.radius + 35) { bad = true; break } }
      if (bad) continue
      if (onAnyRoad(x, z, 26)) continue
      if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 45) continue
      if (Math.hypot(x - PARK.x, z - PARK.z) < 95) continue
      if (Math.hypot(x - METEO.x, z - METEO.z) < 40) continue
      if (Math.hypot(x - WINDFARM.x, z - WINDFARM.z) < 95) continue
      if (onCableRoute(x, z, 25)) continue
      if (onRunwayPad(x, z)) continue
      for (const f of FIELDS) { if (Math.hypot(x - f.cx, z - f.cz) < Math.max(f.w, f.d) / 2 + 16) { bad = true; break } }
      if (bad) continue
      for (const p of HAMLET_PADS) { if (Math.abs(x - p.x) < p.hw + 26 && Math.abs(z - p.z) < p.hd + 26) { bad = true; break } }
      if (bad) continue
      gx = x; gz = z; gh = h; gladeFound = true
    }
    MUSHROOM_GLADE.x = gx; MUSHROOM_GLADE.z = gz; MUSHROOM_GLADE.found = gladeFound
    // ---- реквизит поляны ----
    if (gladeFound) {
      const g = new THREE.Group()
      g.position.set(gx, gh, gz)
      // пенёк с годовыми кольцами
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.63, 0.7, 10), lam(0x6b4a2f))
      stump.position.set(0, 0.35, 0)
      stump.castShadow = hi
      g.add(stump)
      const rings = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.045, 10), lam(0xc9a877))
      rings.position.set(0, 0.72, 0)
      g.add(rings)
      // корзина грибника с «уловом»
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.42, 9), lam(0xb08a5a))
      basket.position.set(1.35, 0.21, 0.55)
      basket.rotation.y = 0.6
      basket.castShadow = hi
      g.add(basket)
      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 6, 12), lam(0x9a7648))
      brim.rotation.x = Math.PI / 2
      brim.position.set(1.35, 0.43, 0.55)
      g.add(brim)
      for (let b = 0; b < 3; b++) {
        const capB = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 5), lam(b === 1 ? 0x8a6a42 : 0xf1e8d2))
        capB.scale.y = 0.6
        capB.position.set(1.29 + b * 0.07, 0.47 + (b % 2) * 0.03, 0.55 - b * 0.06)
        g.add(capB)
      }
      // брёвнышко-сиденье
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 1.8, 8), lam(0x7a5636))
      log.rotation.z = Math.PI / 2
      log.position.set(-1.5, 0.21, 0.45)
      log.castShadow = hi
      g.add(log)
      // деревянная табличка «ГРИБНОЕ МЕСТО»
      const sign = new THREE.Group()
      for (const sx of [-0.55, 0.55]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.2, 6), lam(0x8a6a42))
        post.position.set(sx, 0.6, 0)
        post.castShadow = hi
        sign.add(post)
      }
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.55, 0.07), lam(0xa8845a))
      board.position.set(0, 1.02, 0)
      board.castShadow = hi
      sign.add(board)
      {
        const cv = document.createElement('canvas')
        cv.width = 512; cv.height = 192
        const cc = cv.getContext('2d')!
        cc.fillStyle = '#a8845a'; cc.fillRect(0, 0, 512, 192)
        cc.strokeStyle = '#7a5a38'; cc.lineWidth = 8
        cc.strokeRect(6, 6, 500, 180)
        cc.fillStyle = '#3a2a18'
        cc.textAlign = 'center'
        cc.font = 'bold 64px Arial'
        cc.fillText('ГРИБНОЕ МЕСТО', 256, 86)
        cc.font = 'bold 38px Arial'
        cc.fillStyle = '#5a4028'
        cc.fillText('тихая охота · [F] сбор · [Y] ужин', 256, 148)
        const face = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.5),
          new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(cv) }))
        face.position.set(0, 1.02, 0.045)
        sign.add(face)
      }
      sign.position.set(0, 0, -2.4)
      g.add(sign)
      staticRoot.add(g)
      colliders.push({ kind: 'cylinder', cx: gx, cz: gz, y0: gh, y1: gh + 0.75, r: 0.68 })
      colliders.push({ kind: 'cylinder', cx: gx + 1.35, cz: gz + 0.55, y0: gh, y1: gh + 0.5, r: 0.4 })
      colliders.push({ kind: 'cylinder', cx: gx - 1.5, cz: gz + 0.45, y0: gh, y1: gh + 0.45, r: 0.25 })
      // 12 гарантированных грибов вокруг поляны (поляна + опушка)
      for (let m = 0; m < 12; m++) {
        const ang = rand5() * Math.PI * 2, rr = 2.4 + rand5() * 8
        const x = gx + Math.cos(ang) * rr, z = gz + Math.sin(ang) * rr
        const h = terrainHeight(x, z)
        if (h < 2.5) continue
        lootSpots.push({ x, z, y: h, tier: 'common', inside: false, guaranteed: true, forceId: 'mushroom' })
        MUSHROOMS.push({ x, z })
      }
    }
    // ---- лесные грибы у деревьев (~78 семеек) ----
    const wantForest = hi ? 78 : 52
    let placedSh = 0, sguard = 0
    const treeN = treePts.length / 3
    while (placedSh < wantForest && sguard < wantForest * 12 && treeN > 0) {
      sguard++
      const ti = (Math.floor(rand5() * treeN)) * 3
      const ang = rand5() * Math.PI * 2, off = 1.6 + rand5() * 2.4
      const x = treePts[ti] + Math.cos(ang) * off
      const z = treePts[ti + 1] + Math.sin(ang) * off
      const h = terrainHeight(x, z)
      if (h < 2.5) continue
      if (onAnyRoad(x, z, 6.5)) continue
      if (overlapsBuilding(x, z, 1.6)) continue
      if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.rimR + 12) continue
      if (onParkProps(x, z)) continue
      // не кучкуемся: ≥ 6 м от уже посаженных
      let close = false
      for (const m of MUSHROOMS) {
        if (Math.hypot(x - m.x, z - m.z) < 6) { close = true; break }
      }
      if (close) continue
      lootSpots.push({ x, z, y: h, tier: 'common', inside: false, guaranteed: true, forceId: 'mushroom' })
      MUSHROOMS.push({ x, z })
      placedSh++
    }
    // ---- МУХОМОРЫ: декор (красные в крапинку, не собираются) ----
    {
      const speck = document.createElement('canvas')
      speck.width = 64; speck.height = 64
      const sc = speck.getContext('2d')!
      sc.fillStyle = '#c23b22'; sc.fillRect(0, 0, 64, 64)
      sc.fillStyle = '#f4ece0'
      for (let d = 0; d < 26; d++) {
        const r = 2 + Math.random() * 3
        sc.beginPath()
        sc.arc(Math.random() * 64, Math.random() * 64, r, 0, Math.PI * 2)
        sc.fill()
      }
      const flyCapMat = new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(speck) })
      const flyStemMat = new THREE.MeshLambertMaterial({ color: 0xf1e8d2 })
      const flyCapGeo = new THREE.ConeGeometry(0.15, 0.13, 8)
      const flyStemGeo = new THREE.CylinderGeometry(0.04, 0.055, 0.13, 6)
      const flyN = hi ? 64 : 36
      const caps = new THREE.InstancedMesh(flyCapGeo, flyCapMat, flyN)
      const stems = new THREE.InstancedMesh(flyStemGeo, flyStemMat, flyN)
      let placedF = 0, fguard = 0
      while (placedF < flyN && fguard < flyN * 10 && treeN > 0) {
        fguard++
        let x: number, z: number
        if (gladeFound && placedF < 12) {
          // дюжина мухоморов — на самой поляне (она читается «грибной»)
          const ang = rand5() * Math.PI * 2, rr = 1.8 + rand5() * 9
          x = gx + Math.cos(ang) * rr; z = gz + Math.sin(ang) * rr
        } else {
          const ti = (Math.floor(rand5() * treeN)) * 3
          const ang = rand5() * Math.PI * 2, off = 1.4 + rand5() * 2.2
          x = treePts[ti] + Math.cos(ang) * off
          z = treePts[ti + 1] + Math.sin(ang) * off
        }
        const h = terrainHeight(x, z)
        if (h < 2.5) continue
        if (onAnyRoad(x, z, 6.5)) continue
        const s = 0.8 + rand5() * 0.5
        m4.makeScale(s, s, s).setPosition(x, h + 0.07 * s, z)
        stems.setMatrixAt(placedF, m4)
        m4.makeScale(s, s, s).setPosition(x, h + 0.16 * s, z)
        caps.setMatrixAt(placedF, m4)
        placedF++
      }
      caps.count = placedF; stems.count = placedF
      caps.castShadow = hi
      scene.add(caps); scene.add(stems)
    }
  }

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
  // v60: + дедупликация материалов по сигнатуре (см. bakeStaticRoot)
  const noMergeMats = new Set<THREE.Material>(lampGlowMats as THREE.Material[])
  noMergeMats.add(lampPoolMat)
  for (const bm of beaconMats) noMergeMats.add(bm)
  const staticMeshes = bakeStaticRoot(staticRoot, scene, noMergeMats)

  // ---------- v60 «ПЛАВНОСТЬ»: дистанционное отсечение стационарных групп ----------
  // НЕзапечённые структуры (вышки/турели/дворы/охотничьи вышки…)
  // в замере чистой комнаты давали 683 draw calls — вся карта в кадре.
  // Группа скрывается ЦЕЛИКОМ за туманом (как bake-чанки). Исключены
  // камера-следящие (небо/солнце/луна/звёзды/облака/вода/рельеф),
  // анимированные на месте корни (аттракционы/метео/промысел/ГЭС/
  // маяки/турбины) и прожекторы (их visible переключает game.ts
  // по сумеркам — не должны драться с куллом).
  const staticGroupCull: { obj: THREE.Object3D; cx: number; cz: number; rr: number }[] = []
  {
    const noCull = new Set<THREE.Object3D>()
    const keep = (o: THREE.Object3D | null | undefined) => { if (o) noCull.add(o) }
    keep(skyMesh); keep(sunGroup); keep(moonGroup); keep(stars); keep(milky); keep(clouds)
    // v78: сияние/метеоры/светлячки — камера-следящие и управляемые
    // флагом видимости из game.ts — в дистанционный кулл не идут
    keep(aurora)
    for (const mv of meteorPool) keep(mv.mesh)
    for (const f of fireflies) keep(f.pts)
    keep(terrainMesh); keep(waterMesh)
    for (const b of beacons) keep(b)
    for (const t of turbines) keep(t)
    for (const s of searchlights) keep(s.group)
    keep(parkAnim.wheel); keep(parkAnim.carousel)
    keep(parkAnim.jet); keep(parkAnim.balloons); keep(parkAnim.towerSock)
    keep(meteoAnim.anemometer); keep(meteoAnim.vane); keep(meteoAnim.windsock)
    for (const j of oilAnim.jacks) { keep(j.beam); keep(j.crank) }
    keep(oilAnim.flame)
    for (const s of gesAnim.sheets) keep(s)
    for (const f of gesAnim.foam) keep(f)
    scene.updateMatrixWorld(true)
    const box = new THREE.Box3()
    for (const c of scene.children) {
      if ((c as THREE.Mesh).isMesh || noCull.has(c)) continue
      let hasMesh = false
      c.traverse(o => { if ((o as THREE.Mesh).isMesh) hasMesh = true })
      if (!hasMesh) continue
      box.setFromObject(c)
      if (box.isEmpty()) continue
      const cx = (box.min.x + box.max.x) / 2
      const cz = (box.min.z + box.max.z) / 2
      // высоту НЕ учитываем: срез по XZ; +30 м запас на габарит
      const rr = Math.max(10, Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2) + 30
      staticGroupCull.push({ obj: c, cx, cz, rr })
    }
  }

  // ---------- Карта (миникарта изображение) ----------
  // v245 «ЗИМНЯЯ МИНИКАРТА»: в зимнем режиме палитра зимняя (лёд/снег)
  const minimapImage = renderMinimap(512, isWinter())

  // v42 «ПЕРЕСМОТР»: взрывчатые бочки — финальный фильтр «не на
  // полотне»: жёлоб 4480 не проверял дороги вообще, ручные пуши
  // (мастерская Ветропарка) тоже; фильтр в одном месте ловит всех.
  // v45 «ПРОКАТ»: + огневой рубеж ТИРа «МИШЕНЬ» — бочка в 2.1 м
  // от утки выглядел «слипшейся» с мишенью (поймал VLM-облёт);
  // вырезаем 4-метровую зону вокруг прилавка и каждой утки
  const barrelSpotsFinal = barrelSpots.filter(s => {
    if (onAnyRoad(s.x, s.z, 4.3)) return false
    if (Math.hypot(s.x - TIR.x, s.z - TIR.z) < 4.5) return false
    for (const d of TIR.ducks) {
      if (Math.hypot(s.x - d.x, s.z - d.z) < 4.5) return false
    }
    return true
  })

  // ---------- v152R «ВОССТАНОВЛЕНИЕ»: локации из убитых коммитов ----------
  // v189: ПОДЗЕМНЫЙ ГОРОД УДАЛЁН ПОЛНОСТЬЮ (юзер: «не нужен прям вообще»):
  // ни мешей, ни коллайдеров, ни лута, ни дыр в terrain-меше.
  // v159: ПЕЩЕРА СТРАХА (v114) УБРАНА — стояла у самого аэродрома
  // «БЕРЁЗА» (450,−150 vs 560,−80); остров страха (560,620) остаётся
  const fi = buildFearIsland(scene, (x, z) => groundHeight(x, z, 999))
  colliders.push(...fi.colliders)
  lootSpots.push(...fi.lootSpots)

  // v179 «ФИКС ПРОВАЛИВАНИЯ»: физика земли (groundHeight в bridges.ts)
// теперь использует ВИДИМЫЙ рельеф — сэмплер меша, а не аналитическую
// функцию (расхождение на склонах до 2 м = «объекты в земле»)
setTerrainMeshSampler(meshHeight)

return { colliders, lootSpots, meshHeight, towns, barrelSpots: barrelSpotsFinal, minimapImage, terrainMesh, waterMesh, waterUniforms, skyMesh, sunGroup, skyUniforms, roads, roadMats: [roadMat, roadMat2], clouds, cloudMat, birds, staticGroupCull, beacons, turbines, windProc, searchlights, turrets: turretVisuals, stars, starsMat, milky, milkyMat, aurora, auroraMats, auroraTexs, meteorPool, fireflies, moonGroup, moonMats, lampGlowMats, beaconMats, lampSpots, lampPoolMat, staticMeshes, parkAnim, meteoAnim, oilAnim, gesAnim }
}

// ------------------------------------------------------------
// Рендер карты (высот → цвета + дороги + здания), для миникарты
// ------------------------------------------------------------
/** v245 «ЗИМНЯЯ МИНИКАРТА» (репорт юзера: «миникарта в зимнем режиме
 *  должна быть зимней»): тот же рельеф/дороги/подписи, что в летней,
 *  но палитра — зимняя: лёд вместо моря, снег вместо травы/песка,
 *  иней на скалах. Отдельная ЗИМНЯЯ трактовка высот + ватерлиния
 *  льда (зимой море замёрзло — карта читается «по-зимнему»). */
export function renderMinimap(size: number, winter = false): HTMLCanvasElement {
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
      if (winter) {
        // v245: ЗИМНЯЯ палитра — лёд/снег/иней по тем же высотам
        if (h <= 0.15) {
          // замёрзшее море: у берега — светлый припай, дальше —
          // серо-голубой лёд (в реале припай белее, дальний лёд темнее)
          const deep = Math.min(1, Math.hypot(x, z) / ISLAND_RADIUS - 0.95)
          const n = noise2D(x * 0.02, z * 0.02)
          const ice = 196 + n * 14
          r = ice - deep * 26; gg = ice - deep * 22; b = ice + 6 - deep * 14
        } else if (h < 2.4) {
          // прибрежный снег: чуть темнее чистого (влажный у кромки)
          const n = noise2D(x * 0.015 + 50, z * 0.015 + 50)
          r = 222 + n * 8; gg = 224 + n * 8; b = 232 + n * 6
        } else if (h > 30) {
          // скалы: серый камень с инеем
          const t = Math.min(1, (h - 30) / 25)
          r = 158 + t * 26; gg = 162 + t * 26; b = 172 + t * 24
        } else {
          // снег по холмам: выше — чуть светлее и холоднее
          const t = h / 30
          const n = noise2D(x * 0.01, z * 0.01)
          const n2 = noise2D(x * 0.035 + 300, z * 0.035 + 300)
          r = 208 + t * 26 + n * 6 - (n2 > 0.3 ? 8 : 0)
          gg = 210 + t * 26 + n * 6 - (n2 > 0.3 ? 6 : 0)
          b = 220 + t * 24 + n * 5 - (n2 > 0.3 ? 2 : 0)
        }
      } else if (h <= 0.15) {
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

  // поля (пшеница) — v44: из FIELDS (те же лоскуты, что в мире;
  // синхронизация с addField вместо дублирования координат).
  // v245: зимой поля СНЕГОМ не закрываем — стерня под снегом
  // читается жухлым пятном чуть темнее снега
  g.fillStyle = winter ? 'rgba(148,138,118,0.4)' : 'rgba(194,164,78,0.55)'
  const fieldRects: [number, number, number, number][] = FIELDS.length
    ? FIELDS.map(f => [f.cx, f.cz, f.w, f.d])
    : [[70, 226, 34, 26], [6, 200, 24, 18], [-259, -117, 28, 20]]
  for (const [fx, fz, fw, fd] of fieldRects) {
    g.fillRect(toPx(fx - fw / 2), toPx(fz - fd / 2), fw / MAP_SIZE * size, fd / MAP_SIZE * size)
  }

  // дороги. v245: зимой полотно припорошено — серее и мягче
  g.strokeStyle = winter ? 'rgba(150,148,146,0.7)' : 'rgba(200,190,170,0.6)'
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

  // v54 «ВЫМПЕЛ»: промысел — БУРОВАЯ ВЫШКА (силуэт-треугольник с
  // перекладиной), 2 цистерны-круга, ФАКЕЛ (оранжевая точка с
  // ореолом) + подпись (вынесена на ВОСТОК — к воде, чтобы не
  // тесниться с ПОЛДЕНЬ/Р-16). Читается как промзона у бухты
  {
    const ox = toPx(OILFIELD.x), oz = toPx(OILFIELD.z)
    // цистерны
    g.strokeStyle = 'rgba(140,80,50,0.95)'
    g.lineWidth = Math.max(1.4, size / 340)
    for (const [dx, dz] of [[-30, -15], [-18, -26]] as [number, number][]) {
      const tx = toPx(OILFIELD.x + dx), tz = toPx(OILFIELD.z + dz)
      g.fillStyle = 'rgba(120,66,40,0.85)'
      g.beginPath(); g.arc(tx, tz, Math.max(3.5, size / 128), 0, Math.PI * 2); g.fill(); g.stroke()
    }
    // вышка: треугольник + перекладины (масштаб крупнее — как
    // пиктограммы спец-локаций тюрьмы/парка)
    g.strokeStyle = 'rgba(245,245,240,0.95)'
    g.lineWidth = Math.max(1.6, size / 260)
    const bw = Math.max(7, size / 58)
    g.beginPath()
    g.moveTo(ox - bw, oz + bw * 0.7)
    g.lineTo(ox, oz - bw * 1.1)
    g.lineTo(ox + bw, oz + bw * 0.7)
    g.closePath()
    g.stroke()
    g.beginPath(); g.moveTo(ox - bw * 0.55, oz + bw * 0.1); g.lineTo(ox + bw * 0.55, oz + bw * 0.1); g.stroke()
    g.beginPath(); g.moveTo(ox - bw * 0.28, oz - bw * 0.5); g.lineTo(ox + bw * 0.28, oz - bw * 0.5); g.stroke()
    // факел: оранжевая точка с ореолом (к югу от вышки)
    const flx = toPx(OILFIELD.x), flz = toPx(OILFIELD.z - 26)
    g.fillStyle = 'rgba(255,140,50,0.30)'
    g.beginPath(); g.arc(flx, flz, Math.max(3.4, size / 120), 0, Math.PI * 2); g.fill()
    g.fillStyle = '#ff8a33'
    g.beginPath(); g.arc(flx, flz, Math.max(1.6, size / 260), 0, Math.PI * 2); g.fill()
    g.font = `bold ${Math.max(8, size / 64)}px Arial`
    g.fillStyle = 'rgba(255,214,150,0.95)'
    g.textAlign = 'left'
    g.fillText('ВЫМПЕЛ', ox + bw * 1.25, oz + bw * 0.9)
  }

  // v55 «ПРИЛИВ»: ГЭС — вода «ТИХОГО» (эллипс + канал, тон моря),
  // ПЛОТИНА (толстая светлая линия поперёк долины), машинный зал
  // (прямоугольник, +7 м к габариту — читается на 512 px) + подписи.
  // VLM-урок: эллипс 0.84 и подпись В ЦЕНТРЕ делали озеро невидимым
  // (9 px, накрыт текстом), «ГЭС «ПРИЛИВ»» наезжала на щит Р-16 —
  // теперь подпись вынесена В БУХТУ под зал, «ТИХОЕ» — под овал.
  // v56 «КЛЁВ»: полуоси 1.02→0.88 — реальный урез воды режет чашу
  // на ~0.84 полуосей, полоса суши 6–7 м вокруг озера была
  // закрашена водой; 0.88 — компромисс читаемости и честности
  // (минимальный «запас» на разрешение миникарты). Плюс на воде —
  // ОСТРОВ «КАРАСЬ» (песчаная точка с зелёным ядром)
  {
    const lx = toPx(RESERVOIR.cx), lz = toPx(RESERVOIR.cz)
    g.fillStyle = 'rgba(46,94,128,0.9)'
    g.beginPath()
    g.ellipse(lx, lz, RESERVOIR.rx * 0.88 / MAP_SIZE * size, RESERVOIR.rz * 0.88 / MAP_SIZE * size, 0, 0, Math.PI * 2)
    g.fill()
    // v56: ОСТРОВ «КАРАСЬ» — пляж + зелёное ядро (масштаб слегка
    // преувеличен для читаемости — как +7 м у прямоугольника зала:
    // честные 9 м = 2.9 px на 512 — VLM-волна не разглядела точку)
    const kx = toPx(ISLAND_K.cx), kz = toPx(ISLAND_K.cz)
    g.fillStyle = 'rgba(214,198,158,0.98)'
    g.beginPath()
    g.ellipse(kx, kz, 12 / MAP_SIZE * size, 12 / MAP_SIZE * size, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(112,138,84,0.98)'
    g.beginPath()
    g.ellipse(kx, kz, 7.5 / MAP_SIZE * size, 7.5 / MAP_SIZE * size, 0, 0, Math.PI * 2)
    g.fill()
    // подходный канал + зеркало до грани плотины
    g.fillRect(toPx(GES.chX0), toPx(GES.chZ0), (GES.chX1 - GES.chX0) / MAP_SIZE * size, (GES.chZ1 - GES.chZ0 + 2) / MAP_SIZE * size)
    // плотина — двойная линия «бетон» через долину
    g.strokeStyle = 'rgba(228,224,212,0.95)'
    g.lineWidth = Math.max(2.6, size / 150)
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(toPx(GES.x0), toPx(GES.axisZ))
    g.lineTo(toPx(GES.x1), toPx(GES.axisZ))
    g.stroke()
    g.lineCap = 'butt'
    // машинный зал — серый прямоугольник (+7 м — читаемость)
    g.fillStyle = 'rgba(150,148,142,0.95)'
    g.fillRect(toPx(GES.hallCx - GES.hallW / 2 - 4), toPx(GES.hallCz - GES.hallD / 2 - 3), (GES.hallW + 8) / MAP_SIZE * size, (GES.hallD + 6) / MAP_SIZE * size)
    // водослив — две голубые точки на плотине
    g.fillStyle = 'rgba(120,190,235,0.95)'
    for (const gx of [(GES.spillX0 + GES.spillX1) / 2 - 6, (GES.spillX0 + GES.spillX1) / 2 + 6]) {
      g.beginPath(); g.arc(toPx(gx), toPx(GES.axisZ), Math.max(1.6, size / 240), 0, Math.PI * 2); g.fill()
    }
    g.font = `bold ${Math.max(7, size / 72)}px Arial`
    g.textAlign = 'center'
    g.lineWidth = 2
    g.strokeStyle = 'rgba(30,26,22,0.85)'
    // «ТИХОЕ» — НАД овалом: снизу (z~225) наезжал на щит Р-16 (центр
    // щита z 215, x -30 — полоса y_px 314..336 совпадала с текстом)
    const ty = lz - RESERVOIR.rz * 0.88 / MAP_SIZE * size - 6
    g.strokeText('ТИХОЕ', lx, ty)
    g.fillStyle = 'rgba(220,238,250,0.95)'
    g.fillText('ТИХОЕ', lx, ty)
    // «ГЭС «ПРИЛИВ»» — в бухту ПОД зал (z 272: щит Р-16 кончается на
    // z~225 — VLM-волны показали наезд при z 252)
    g.font = `bold ${Math.max(8, size / 64)}px Arial`
    const gy = toPx(GES.hallCz + 54)
    g.strokeText('ГЭС «ПРИЛИВ»', toPx(GES.hallCx - 16), gy)
    g.fillStyle = 'rgba(255,238,180,0.95)'
    g.fillText('ГЭС «ПРИЛИВ»', toPx(GES.hallCx - 16), gy)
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

  // v160 «ОСТРОВ НА КАРТЕ» (репорт: «пещера страха не отображается
  // на карте»): маркер ОСТРОВА СТРАХА — фиолетовый кратер-диск с
  // обводкой + подпись; сектор в море юго-восточнее БЕРЁЗЫ
  {
    const fx = toPx(560), fz = toPx(620)
    const fr = Math.max(5, 34 / MAP_SIZE * size)
    g.beginPath()
    g.arc(fx, fz, fr, 0, Math.PI * 2)
    g.fillStyle = 'rgba(106,61,158,0.75)'
    g.fill()
    g.lineWidth = Math.max(1.5, size / 200)
    g.strokeStyle = 'rgba(230,210,255,0.95)'
    g.stroke()
    // «пасть» — тёмный зев на западе острова (вход x548)
    g.beginPath()
    g.arc(fx - fr * 0.55, fz, fr * 0.32, 0, Math.PI * 2)
    g.fillStyle = 'rgba(38,20,60,0.95)'
    g.fill()
    g.font = `bold ${Math.max(8, size / 64)}px Arial`
    g.textAlign = 'center'
    g.fillStyle = 'rgba(255,220,255,0.98)'
    g.fillText('ОСТРОВ СТРАХА', fx, fz + fr + 12)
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

  // v44 «ЛУЧ»: парк — «колесо обозрения» на карте: кружок со
  // спицами и точками-кабинками + подпись (читается как аттракцион)
  {
    const px = toPx(PARK.wheelX), pz = toPx(PARK.wheelZ)
    const rr = Math.max(5, size / 82)
    g.strokeStyle = 'rgba(255,238,180,0.95)'
    g.lineWidth = Math.max(1.4, size / 300)
    g.beginPath(); g.arc(px, pz, rr, 0, Math.PI * 2); g.stroke()
    for (let b = 0; b < 4; b++) {
      const a = b * Math.PI / 2 + 0.4
      g.beginPath(); g.moveTo(px, pz)
      g.lineTo(px + Math.cos(a) * rr, pz + Math.sin(a) * rr); g.stroke()
    }
    g.fillStyle = 'rgba(255,238,180,0.95)'
    for (let b = 0; b < 4; b++) {
      const a = b * Math.PI / 2 + 0.4
      g.beginPath(); g.arc(px + Math.cos(a) * rr, pz + Math.sin(a) * rr, 1.4, 0, Math.PI * 2); g.fill()
    }
    g.font = `bold ${Math.max(8, size / 64)}px Arial`
    g.fillStyle = 'rgba(255,238,180,0.95)'
    g.textAlign = 'center'
    g.fillText('ПАРК', toPx(PARK.x), toPx(PARK.z + 14) + 4)
  }

  // v58 «ДЕСАНТ»: ВЫШКА «ПРЫЖОК» на карте парка — трапеция-вышка
  // с перекладиной-площадкой, точка-мишень у подножия + подпись
  // (голубой «десантный» цвет — отличается от жёлтых аттракционов)
  {
    const px = toPx(PARK.jumpTowerX), pz = toPx(PARK.jumpTowerZ)
    const hIc = Math.max(7, size / 55)
    g.strokeStyle = 'rgba(120,200,255,0.95)'
    g.lineWidth = Math.max(1.6, size / 280)
    g.beginPath()
    g.moveTo(px - hIc * 0.42, pz + hIc * 0.5)
    g.lineTo(px - hIc * 0.2, pz - hIc * 0.5)
    g.lineTo(px + hIc * 0.2, pz - hIc * 0.5)
    g.lineTo(px + hIc * 0.42, pz + hIc * 0.5)
    g.closePath()
    g.stroke()
    g.beginPath(); g.moveTo(px - hIc * 0.34, pz - hIc * 0.5); g.lineTo(px + hIc * 0.34, pz - hIc * 0.5); g.stroke()
    g.fillStyle = 'rgba(230,200,140,0.95)'
    g.beginPath(); g.arc(px, pz + hIc * 0.75, Math.max(1.6, size / 240), 0, Math.PI * 2); g.fill()
    g.font = `bold ${Math.max(8, size / 64)}px Arial`
    g.fillStyle = 'rgba(190,230,255,0.95)'
    g.textAlign = 'center'
    g.fillText('ВЫШКА', px, pz + hIc * 0.5 + 12)
  }

  // v59 «ОТВАЛ»: свалка на карте — козловой кран (портал с
  // магнитом-точкой) + горка лома-треугольник (ржавый цвет)
  {
    const px = toPx(-610), pz = toPx(95)
    const hIc = Math.max(6, size / 60)
    g.strokeStyle = 'rgba(150,120,90,0.95)'
    g.lineWidth = Math.max(1.4, size / 300)
    // портал крана: две ноги + пролёт
    g.beginPath()
    g.moveTo(px - hIc * 0.45, pz + hIc * 0.5); g.lineTo(px - hIc * 0.45, pz - hIc * 0.5)
    g.lineTo(px + hIc * 0.45, pz - hIc * 0.5); g.lineTo(px + hIc * 0.45, pz + hIc * 0.5)
    g.stroke()
    // магнит на цепи
    g.beginPath(); g.moveTo(px, pz - hIc * 0.5); g.lineTo(px, pz - hIc * 0.1); g.stroke()
    g.fillStyle = 'rgba(150,120,90,0.95)'
    g.beginPath(); g.arc(px, pz, Math.max(1.5, size / 260), 0, Math.PI * 2); g.fill()
    // горка лома справа
    g.beginPath()
    g.moveTo(px + hIc * 0.75, pz + hIc * 0.45)
    g.lineTo(px + hIc * 1.15, pz - hIc * 0.35)
    g.lineTo(px + hIc * 1.55, pz + hIc * 0.45)
    g.closePath()
    g.fillStyle = 'rgba(125,116,104,0.95)'
    g.fill()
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

  // v62 «ФАКЕЛ»: сигнальная вышка — силуэт башенки (треугольник-
  // крыша на ножках) с алой искрой-фонарём + короткая подпись
  // ПОД точкой (как АЗС: с тёмной обводкой, без наезда на соседей)
  {
    const px = toPx(SIGNAL.x), py = toPx(SIGNAL.z)
    // ножки-трапеция
    g.strokeStyle = 'rgba(210,180,140,0.95)'
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(px - 3.4, py + 3.2); g.lineTo(px - 1.4, py - 1.2)
    g.moveTo(px + 3.4, py + 3.2); g.lineTo(px + 1.4, py - 1.2)
    g.stroke()
    // кабина-прямоугольник + крыша
    g.fillStyle = 'rgba(160,120,80,0.95)'
    g.fillRect(px - 2.2, py - 3.4, 4.4, 2.2)
    g.beginPath()
    g.moveTo(px - 2.8, py - 3.4); g.lineTo(px, py - 5.6); g.lineTo(px + 2.8, py - 3.4)
    g.closePath()
    g.fillStyle = 'rgba(120,90,60,0.95)'
    g.fill()
    // алая искра на коньке
    g.fillStyle = '#ff5a30'
    g.beginPath(); g.arc(px, py - 5.9, 1.3, 0, Math.PI * 2); g.fill()
    // подпись — ПОД точкой (стиль АЗС, с обводкой)
    g.font = 'bold 8px Arial'
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.lineWidth = 2.2
    g.strokeStyle = 'rgba(30,26,22,0.85)'
    g.strokeText('ФАКЕЛ', px, py + 5)
    g.fillStyle = 'rgba(255,205,160,0.95)'
    g.fillText('ФАКЕЛ', px, py + 5)
  }

  // v68 «КОЛОС»: элеватор — пиктограмма (башня со штрихами ярусов +
  // ряд из 3 силосов-кружков + мостик-штрих) + подпись ПОД точкой.
  // Радио 146 м, Аэродром 219 — без наездов
  {
    const px = toPx(ELEVATOR.x), py = toPx(ELEVATOR.z)
    // башня — высокий прямоугольник со штрихами ярусов
    g.fillStyle = 'rgba(214,178,138,0.95)'
    g.fillRect(px - 1.4, py - 8.4, 2.8, 6.2)
    g.strokeStyle = 'rgba(60,44,30,0.9)'
    g.lineWidth = 1
    g.strokeRect(px - 1.4, py - 8.4, 2.8, 6.2)
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.moveTo(px - 1.4, py - 7.1 + i * 1.9); g.lineTo(px + 1.4, py - 7.1 + i * 1.9)
      g.stroke()
    }
    // шпиль-молниеотвод
    g.strokeStyle = 'rgba(214,178,138,0.95)'
    g.lineWidth = 0.9
    g.beginPath()
    g.moveTo(px, py - 10.2); g.lineTo(px, py - 8.4)
    g.stroke()
    // ряд силосов — 3 кружка западнее
    g.fillStyle = 'rgba(200,200,196,0.95)'
    g.strokeStyle = 'rgba(60,44,30,0.9)'
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.arc(px - 4.6 - i * 2.6, py + 0.4, 1.15, 0, Math.PI * 2)
      g.fill(); g.stroke()
    }
    // мостик башня↔силосы — косой штрих
    g.beginPath()
    g.moveTo(px - 1.4, py - 4.6); g.lineTo(px - 3.4, py - 0.4)
    g.stroke()
    // подпись — под точкой (стиль ФАКЕЛА/ВЁСНЫ, с обводкой)
    g.font = 'bold 8px Arial'
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.lineWidth = 2.2
    g.strokeStyle = 'rgba(30,26,22,0.85)'
    g.strokeText('КОЛОС', px, py + 6)
    g.fillStyle = 'rgba(255,216,150,0.95)'
    g.fillText('КОЛОС', px, py + 6)
  }

  // v63 «ВЁСНА»: пионерлагерь — пиктограмма-костёр (пламя-треугольник
  // над брёвнами-штрихами) + подпись ПОД точкой (Метео 133 м,
  // ЛУГОВОЕ 151 — без наезда)
  {
    const px = toPx(-330), py = toPx(-180)
    // брёвна костра — два косых штриха
    g.strokeStyle = 'rgba(210,180,140,0.95)'
    g.lineWidth = 1.8
    g.beginPath()
    g.moveTo(px - 3.2, py + 3.6); g.lineTo(px + 3.2, py + 2.2)
    g.moveTo(px - 3.2, py + 2.2); g.lineTo(px + 3.2, py + 3.6)
    g.stroke()
    // пламя — остроконечный треугольник
    g.fillStyle = 'rgba(255,120,60,0.95)'
    g.beginPath()
    g.moveTo(px, py - 5.6)
    g.lineTo(px + 2.4, py + 1.2)
    g.lineTo(px - 2.4, py + 1.2)
    g.closePath()
    g.fill()
    g.strokeStyle = 'rgba(255,220,180,0.9)'
    g.lineWidth = 1
    g.stroke()
    // подпись — под точкой (стиль ФАКЕЛА, с обводкой)
    g.font = 'bold 8px Arial'
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.lineWidth = 2.2
    g.strokeStyle = 'rgba(30,26,22,0.85)'
    g.strokeText('ВЁСНА', px, py + 5)
    g.fillStyle = 'rgba(255,205,160,0.95)'
    g.fillText('ВЁСНА', px, py + 5)
  }

  // v65 «ВЫСОТКА»: пиктограмма — силуэт высотки (узкий прямо-
  // угольник со штрихами этажей) + кран-стрела над ним; подпись
  // ПОД точкой (Ж-ск 130 м — без наездов)
  {
    const px = toPx(478), py = toPx(428)
    // корпус высотки
    g.fillStyle = 'rgba(200,204,210,0.95)'
    g.fillRect(px - 2.1, py - 8.5, 4.2, 11)
    // штрихи этажей
    g.strokeStyle = 'rgba(40,44,50,0.9)'
    g.lineWidth = 0.7
    for (let i = 0; i < 6; i++) {
      g.beginPath()
      g.moveTo(px - 1.4, py - 7.4 + i * 1.75)
      g.lineTo(px + 1.4, py - 7.4 + i * 1.75)
      g.stroke()
    }
    // кран: мачта + стрела с крюком
    g.strokeStyle = 'rgba(255,150,60,0.95)'
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(px - 6.5, py - 8.5); g.lineTo(px - 6.5, py - 11.5)
    g.moveTo(px - 6.5, py - 11); g.lineTo(px + 3.5, py - 11)
    g.moveTo(px + 2.6, py - 11); g.lineTo(px + 2.6, py - 9.6)
    g.stroke()
    // подпись
    g.font = 'bold 8px Arial'
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.lineWidth = 2.2
    g.strokeStyle = 'rgba(30,26,22,0.85)'
    g.strokeText('ВЫСОТКА', px, py + 6)
    g.fillStyle = 'rgba(255,220,170,0.95)'
    g.fillText('ВЫСОТКА', px, py + 6)
  }

  // v71 «КОНТУР»: ГСК — две арки-«ракушки» (верхние полуэллипсы
  // с ножками) по бокам проулка, штрихи ворот + короткая подпись
  {
    const px = toPx(-614), py = toPx(-110)
    const hIc = Math.max(6, size / 60)
    g.strokeStyle = 'rgba(185,172,148,0.95)'
    g.lineWidth = Math.max(1.4, size / 300)
    for (const sgn of [-1, 1]) {
      const cy = py + sgn * hIc * 0.42        // центр ряда
      const baseY = cy - sgn * hIc * 0.14     // линия стен
      // ножки-стены
      g.beginPath()
      g.moveTo(px - hIc * 0.85, baseY); g.lineTo(px - hIc * 0.85, cy + sgn * hIc * 0.3)
      g.moveTo(px + hIc * 0.85, baseY); g.lineTo(px + hIc * 0.85, cy + sgn * hIc * 0.3)
      g.stroke()
      // арочная кровля (верхняя полуокружность)
      g.beginPath()
      g.arc(px, baseY, hIc * 0.85, Math.PI, 0, false)
      g.stroke()
    }
    // штрихи ворот в проулок
    g.strokeStyle = 'rgba(150,140,125,0.9)'
    for (let i = -1; i <= 1; i++) {
      g.beginPath()
      g.moveTo(px + i * hIc * 0.55, py - hIc * 0.1)
      g.lineTo(px + i * hIc * 0.55, py + hIc * 0.1)
      g.stroke()
    }
    g.font = 'bold 8px Arial'
    g.textAlign = 'center'
    g.textBaseline = 'top'
    g.lineWidth = 2.2
    g.strokeStyle = 'rgba(30,26,22,0.85)'
    g.strokeText('ГСК', px, py + hIc * 0.95)
    g.fillStyle = 'rgba(255,220,170,0.95)'
    g.fillText('ГСК', px, py + hIc * 0.95)
  }

  // подписи локаций
  // v54 БАГФИКС «двойные подписи»: спец-локации (ветропарк/тюрьма/
  // водокачка/парк) рисуют свою пиктограмму с именем ВЫШЕ по коду —
  // общий цикл подписывал их ПОВТОРНО полным именем («ТЮРЬМА» +
  // «ТЮРЬМА «ЮЖНАЯ»» в ~35 м друг от друга). Точку оставляем, имя —
  // только локациям без собственного блока
  const SKIP_NAMES: Set<string> = new Set(['windfarm', 'prison', 'watertower', 'park', 'oilfield', 'ges', 'island', 'signal', 'camp', 'elevator', 'highrise', 'garages'])
  for (const t of TOWNS_LAYOUT) {
    const px = toPx(t.x)
    const py = toPx(t.z)
    g.fillStyle = t.tier === 'military' ? '#e0b040' : 'rgba(255,255,255,0.85)'
    g.beginPath(); g.arc(px, py, t.tier === 'military' ? 5 : 3.5, 0, Math.PI * 2); g.fill()
    if (SKIP_NAMES.has(t.kind)) continue
    g.font = `${t.tier === 'military' ? 'bold ' : ''}${Math.max(8, size / 56)}px Arial`
    g.fillStyle = 'rgba(255,255,255,0.95)'
    g.textAlign = 'center'
    g.fillText(t.name, px, py - 7)
  }
  // v48 «ВОЛНА»: ШХЕРЫ — точка-«камешек» + короткая подпись
  // (полные имена длинные — на карте только «ШХЕРЫ», «КАМЕ…
  // «СКАЛА»; полные остаются навигатору HUD)
  // v230: +4 северных шхеры — short-подписи по каждому индексу
  // (7 всего: 3 старых + КОРШУН/СЕЛЬДЬ/ПРИБОЙ/ДВУХГОРБАЯ)
  {
    const short = ['ШХЕРЫ', 'КАМЕНЬ', 'СКАЛА', 'ШХЕРЫ', 'ШХЕРЫ', 'КАМЕНЬ', 'ШХЕРЫ']
    for (let i = 0; i < ISLETS.length; i++) {
      const px = toPx(ISLETS[i].x), py = toPx(ISLETS[i].z)
      g.fillStyle = 'rgba(230,222,204,0.95)'
      g.beginPath(); g.arc(px, py, 2.6, 0, Math.PI * 2); g.fill()
      g.strokeStyle = 'rgba(60,60,55,0.9)'
      g.lineWidth = 1
      g.stroke()
      g.font = `bold ${Math.max(7, size / 64)}px Arial`
      g.textAlign = 'center'
      g.lineWidth = 2
      g.strokeStyle = 'rgba(30,26,22,0.85)'
      g.strokeText(short[i], px, py + 6)
      g.fillStyle = 'rgba(255,255,255,0.92)'
      g.fillText(short[i], px, py + 6)
    }
  }
  // v52 «СТРЕЛА»/v67 «СЕТЬ»: ЗИПЛАЙН-СЕТЬ острова — коралловые
  // штриховые линии + точки-станции + короткие подписи у середин
  // (имена линий короткие: читаются и не гасят POI-подписи)
  {
    for (const zs of ZIPLINES) {
      const ax = toPx(zs.ax), az = toPx(zs.az)
      const bx = toPx(zs.bx), bz = toPx(zs.bz)
      g.strokeStyle = 'rgba(236,120,64,0.98)'
      // v67-доводка VLM: тонкий пунктир читался «белёсым» — толще
      // и насыщеннее (станции + подписи остаются)
      g.lineWidth = Math.max(2.2, size / 210)
      g.setLineDash([Math.max(4, size / 90), Math.max(3, size / 130)])
      g.beginPath()
      g.moveTo(ax, az)
      g.lineTo(bx, bz)
      g.stroke()
      g.setLineDash([])
      for (const [px, py] of [[ax, az], [bx, bz]] as [number, number][]) {
        g.fillStyle = '#e88c5a'
        g.beginPath(); g.arc(px, py, 2.6, 0, Math.PI * 2); g.fill()
        g.strokeStyle = 'rgba(255,255,255,0.9)'
        g.lineWidth = 1
        g.stroke()
      }
      // v67: подпись коротких линий (<150 м = ~48 px) уводится
      // ПЕРПЕНДИКУЛЯРНО трассе — не лежит на своих же штрихах
      const plen = Math.hypot(bx - ax, bz - az)
      const nx = (bz - az) / (plen || 1), nz2 = -(bx - ax) / (plen || 1)
      const labOff = plen < size / 10.5 ? 9 : 0
      const mx = (ax + bx) / 2 + nx * labOff, mz = (az + bz) / 2 + nz2 * labOff
      g.font = `bold ${Math.max(8, size / 78)}px Arial`
      g.fillStyle = 'rgba(255,220,190,0.95)'
      g.textAlign = 'center'
      g.lineWidth = 2
      g.strokeStyle = 'rgba(30,26,22,0.85)'
      g.strokeText(zs.name, mx, mz - 5)
      g.fillText(zs.name, mx, mz - 5)
    }
  }
  return cv
}

// ------------------------------------------------------------
// (физика коллизий/лучей — в physics.ts; здесь пере-экспорт выше)
// ------------------------------------------------------------
