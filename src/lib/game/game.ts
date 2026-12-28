// ============================================================
// Главный игровой движок: сцена, матч, самолёт, стрельба,
// трассеры, частицы, гранаты, бомбардировка
// ============================================================

import { detectGPU } from "./gpudetect"
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { WEAPONS, HEALS, ZONE_PHASES, ATTACHMENTS, TURRET, TURRET_WPN, MINE, NV, nvDarkK, nvExposureMul, MAP_SIZE } from './constants'
import { getGLTFLoader } from './gltfLoaders'
import type { WeaponDef } from './constants'
// v191 «Гарантированный лес»: процедурный слой (синхронный, без GLB)
// v192: + свап — по загрузке кита примитивы меняются на масс-ГЛБ
import { upgradeWrecksToGLB, buildWorld, terrainHeight, isWater, groundHeight, roadSurfaceY, bridgeAt, NATURE_SPOTS, BUSH_SPOTS, GRASS_SPOTS, raycastColliders, resolveCollisions, nearestDoor, toggleDoor, updateDoors, nearestSafe, nearestElevatorLever, updateElevatorAnim, nearestHoist, hoistCallNext, updateHoists, HOISTS, SAFES, ELEVATOR, ELEVATOR_ANIM, SUN_DIR, TOWNS_LAYOUT, floorHeight, TRUCK_SPOTS, PICKUP_SPOTS, BICYCLE_SPOTS, GARAGE_SPOTS, CABLECAR, CABLE_LEN, cableRopeY, inTunnelVoid, TURRET_SPOTS, ROAD_AXES, DIRT_ROAD_PTS, OILFIELD_PATH, GES_PATH, ARTESIAN_PATH, distToSeg2D, GAS_STATION, WASH_ZONE, ISLETS, collidersNear, dynamicColliders, __rcDbg, waterSurfaceAt, iceTopAt, FISHING_SPOTS, CHIMNEY_SPOTS, ICICLE_HOMES, BUMP_SPOTS, WELL_SPOTS, ZIPLINES, RAILWAY, RAIL_UX, RAIL_UZ, PARK, BUS_STOPS, GARAGES, PRISON_WIRE, PRISON_TOWER_SPOTS, animatedWorldNodes, worldStaticRoot, SIGNAL, RAIL_LEN, railYAt } from './world'
import { CableCarSystem } from './cablecar'
// v285: текстуры для потолка ENTERABLE-домов (профлист)
import { loadPhotoTexture, makeMetalTexture } from './textures'
import { createCampfire, Campfire } from './campfire'
import { DrezinaSystem, DREZ } from './drezina'
import { TrikeSystem, TRIKE } from './ultralight'
import { HelicopterSystem } from './helicopter'
import { VictoryScene } from './victory'
import { mergeStaticGroup } from './staticmerge'
import { ZiplineSystem } from './zipline'
import { FishingSystem } from './fishing'
import { FaunaSystem, type Animal } from './fauna'
import { BirdSystem, ButterflySystem, type Bird } from './birds'
import { dayStateAt, mkDayState, nightVisionMul, flashVisMul, spotVisMul, DAY_LOOP, DAY_FREE_START, dayPhaseLabel, auroraKAt } from './daycycle'
import type { DayState } from './daycycle'
// v239 «ЗИМА»: следы на снегу, снегопад, снег на материалах, зимний свет
// v240 «СВЕЖИЙ СНЕГ»: дым труб, блёстки, ледяной туман, позёмка, сосульки, пар дыхания
import { isWinter, SnowTracks, Snowfall, applySnowShaders, clearSnowShaders, winterizeDay, winterTempC, setWinter, ChimneySmoke, SnowGlints, IceFog, SnowDrift, BreathSteam, buildIcicles, SunHalo, SnowShed, VehicleExhaust, ChimneyMelt } from './winter'
import type { FootKind } from './winter'
import { probeLite } from './probe247'
import type { WorldData, TurretVisual } from './world'
import { LootManager, Airdrop, makeLootItem, crateWoodMat } from './loot'
import type { LootEntity } from './loot'
import { ZoneManager } from './zone'
import { BotManager } from './bots'
import type { Bot } from './bots'
import { net } from './net'
import { loadRealGuns, buildShooterGun, weaponLength, onRealGunsLoaded, animGunActions } from './weapons3d'
import { loadSoldierKit, createSoldierVisual, updateSoldierAnim, SOLDIER_FIRE_T, type SoldierAnim, type SoldierClipName } from './soldier'
import { PlayerController } from './player'
import type { EffStats } from './player'
import { VehicleManager, raycastVehicle, vehHalfExtents, isWatercraft } from './vehicles'
import type { Vehicle } from './vehicles'
import { loadVehicles } from './vehicles3d'
import { loadWrecks } from './wrecks3d'   // v222: raw-scan развалины
import { WindfarmHQ } from './windfarmhq'
import { updateNatureImpostors, disposeNatureImpostors, loadNatureKit, onNatureP0, buildNatureInstance, tickNature, placeNatureInstanced, placeStats, natureProtoStatus, natureInstCounts, natureCellMeshes, updateNatureShadowCulling, updateNatureCellVisibility, naturePacked, natureProfile, natureRadius, disposeNatureMixers } from './nature'
import { loadProps, buildFerrisWheel, loadCityProps, buildCityProp, loadWorldProps, buildWorldProp, getWorldPropClip, worldPropReady, onWorldPropLoaded, getFurniture, furnitureKeys, onFurnitureLoaded, registerExtraFurniture } from './props'
import { BRIDGES, bridgeDeckY } from './bridges'
import { BarrelManager } from './barrels'
import type { ExplosiveBarrel } from './barrels'
import { ConeManager, SlalomSystem, setConeGroundSampler, setConeFloorSampler, setConeTerrainSampler } from './cones'
import { SnowmanManager, DriftManager } from './snowmen'
import type { Snowman } from './snowmen'
import { FirDecor, h01, type FirKind } from './xmas'
import { updateMoonHiQ, updateMilkyDome, moonHiQReady, milkyDomeReady } from './skyv245'
import { addCollidersToGrid } from './physics'
import { voxelColliders, type VoxelDoor } from './voxelcollider'
// v189: подземный город УДАЛЁН по решению юзера («удали этот подземный город он не нужен прям вообще»):
// undercity.ts не собирается, лифты/входы/спавны/дыры убраны из всех точек вызова
import { SLALOM } from './cones'
import { FEAR_ISLAND } from './fearisland'
import { RideSystem } from './rides'
import { TirSystem } from './tir'
import { DroneSystem, DRONE } from './drone'
import { audio } from './audio'
import { EffectsSystem } from './effects'
import { WeatherSystem } from './weather'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'

export type GamePhase = 'plane' | 'playing' | 'over'
export type MatchResult = { win: boolean; place: number; total?: number; kills: number; damage: number; time: number; killer: string; winner?: string; accuracy?: number; headshots?: number; medals?: string[] } | null

export interface GameSettings {
  sensitivity: number
  fov: number
  volume: number
  quality: 'low' | 'high' | 'ultra'
  difficulty: string
  botCount: number
  nick?: string   // v15 «ПОЗЫВНОЙ»: ник игрока в килл-фиде
  /** v75 «СВОБОДНЫЙ МИР»: 'free' — прогулка по острову БЕЗ зоны,
  *  ботов и самолёта; смерть = возрождение в ЛУГОВОМ (снаряжение
  *  сохраняется). По умолчанию (undefined/'br') — обычный матч */
  mode?: 'br' | 'free' | 'winter' | 'victory'
  /** v239 «ЗИМА»: 'winter' — тот же остров ОТКРЫТЫМ МИРОМ, но зимой:
   *  море/озёра/пруды под льдом, снег, занос машин, следы. «Бой» и
   *  «Свободный мир» не затронуты */
  /** v250 «ПРЯМОЙ ЭФИР»: панель производительности как в Таркове —
   *  0 = выкл; 1 = компакт (FPS+мс+вызовы+трис); 2 = полный (память/
   *  геометрия/текстуры/программы + раскладка кадра). Ползунок —
   *  в главном меню И в паузе, во всех режимах */
  perfOverlay?: 0 | 1 | 2
  /** v290 «ARENA BREAKOUT НАСТРОЙКИ»: гранулярная графика к уже
   *  существующим (quality/FOV/чувствительность остаются). ВСЁ
   *  по умолчанию undefined = поведение v289 (ничего не меняется) */
  /** тени: 'off' — полностью выключить (как low), 'on' — включить */
  shadows?: 'off' | 'on'
  /** разрешение текстур: множитель атласов/текстур (1 = v289);
   *  0.5 — «половинные» текстуры (экономия VRAM ×4), 2 — макс */
  textureRes?: 0.5 | 1 | 2
  /** качество моделей: 'full' — все детальные (v289), 'decimated' —
   *  упрощённые варианты, где есть (кусты-LOD вместо сканов) */
  modelQuality?: 'full' | 'decimated'
  /** лимит FPS: 0 = без лимита (v289), 30/60/120 — целевой потолок */
  fpsCap?: 0 | 30 | 60 | 120
}

export interface KillFeedEntry { killer: string; victim: string; weapon: string; t: number }

export interface GameCallbacks {
  onHUD?: (s: HUDState) => void
  onKillFeed?: (e: KillFeedEntry) => void
  onMatchEnd?: (r: NonNullable<MatchResult>) => void
  onLootPrompt?: (label: string | null) => void
  onPickupToast?: (label: string) => void
  onPlaneUpdate?: (t: number, x: number, z: number) => void
  onSpectateEnd?: (winner: string | null) => void
  // v15 «ШТУРМ»: боевой тост (ПЕРВАЯ КРОВЬ, ДУБЛЬ, ...)
  onEventToast?: (title: string, sub: string) => void
}

export interface HUDState {
  hp: number; boost: number
  /** v270 «ОТДЫХ У КОСТРА»: игрок в зоне живого костра, HP<100 —
   *  плашка «🔥 отдых у костра +3 HP/с» над полосой HP */
  campfireRest: boolean
  ammoMag: number; ammoReserve: number
  weaponName: string; weaponCls: string
  alive: number; kills: number
  zoneLabel: string
  state: string
  reloading: boolean; healing: boolean; healProgress: number
  vestLevel: number; helmetLevel: number
  grenades: number
  planePrompt: boolean
  /** v199: титул интро — «СТАЛЬНОЙ РЕВЕРС» при облёте АН-2 */
  introTitle: boolean
  altitude: number
  /** v58 «ДЕСАНТ»: панель парашютиста — вертикальная/горизонтальная
   *  скорость (м/с), фаза купола и готовность выравнивания (фларе) */
  vspeed: number
  hspeed: number
  chutePhase: string
  flareReady: boolean
  hitMarker: number
  hitDmg: number
  hitKill: boolean
  damageDirs: { dir: number; t: number }[]
  scoped: boolean
  yaw: number
  driving: boolean
  speedKmh: number
  vehicleHp: number
  vehicleName: string
  /** v178 «ТОПЛИВО»: бак машины (л) — 0 у вёсельной/велосипеда
   *  (HUD тогда не показывает топливо) */
  vehicleFuel: number
  vehicleFuelMax: number
  /** v178 «КПП»: активная передача (0 N, 1..5, -1 R) */
  vehicleGear: number
  /** v242 «ПРИВОД»: схема привода (4×4 полный / ЗП задний / '' нет) */
  vehicleDrive: string
  /** v35 «ИСКАТЕЛЬ»: горит фара-прожектор «БАРСА» (ночная поездка) */
  vehicleSpot: boolean
  /** v256 «ФАРЫ»: фары включены */
  vehicleHeadlights: boolean
  /** v256 «АВАРИЙКИ»: поворотники мигают (удар/повреждение) */
  vehicleHazard: boolean
  fps: number
  renderPct: number
  /** v212: имя GPU (UNMASKED_RENDERER_WEBGL) для HUD */
  gpuInfo: string
  /** v260 «ЖЕЛЕЗО»: вердикт «работает ли видеокарта» (из gpudetect) */
  hwVerdict: string
  /** v260 «ЖЕЛЕЗО»: узкое место кадра — 'gpu' | 'cpu' | 'balanced' */
  bottleneck: 'gpu' | 'cpu' | 'balanced'
  /** v212: «CPU+GPUмс» раскладка кадра — пруф для юзера/отчёта */
  frameMs: string
  drawCalls: number
  tris: number
  /** v265 «ИИ-ОВЕРЛЕЙ»: живые (пересчитывающие матрицу) меши —
   *  эффект «заморозки статики» v264 и вход для ИИ-диагностики */
  liveMeshes: number
  /** v250 «ПРЯМОЙ ЭФИР»: мс обновления логики (CPU) */
  updateMs: number
  /** v250 «ПРЯМОЙ ЭФИР»: мс рендера (GPU) */
  renderMs: number
  /** v250 «ПРЯМОЙ ЭФИР»: память движка — геометрия, мегабайты (прив.) */
  memGeo: number
  /** v250 «ПРЯМОЙ ЭФИР»: память движка — текстуры, мегабайты (прив.) */
  memTex: number
  /** v250 «ПРЯМОЙ ЭФИР»: число шейдерных программ */
  programs: number
  /** v293 «КТО РИСУЕТ»: видимые в кадре меши по верхнеуровневым группам
   *  сцены (оценка вызовов рисования по системам), топ-8 по убыванию */
  drawBy: { name: string; n: number }[]
  /** v250 «ПРЯМОЙ ЭФИР»: JS-куча (performance.memory), МБ; -1 если нет */
  heapMb: number
  smokes: number          // дымовые гранаты в запасе
  molotovs: number        // коктейли Молотова
  flashes: number         // v13: светошумовые «ЗАРЯ»
  atts: string[]          // модули на активном оружии
  silenced: boolean       // активное оружие с глушителем
  stance: 'stand' | 'crouch' | 'kneel' | 'prone'
  lean: number            // v17 «ШТОРМА»: заглядывание Q/E (−1..1)
  rain: boolean           // идёт дождь
  fog: boolean            // v15 «ШТУРМ»: туман — видимость снижена
  /** v76 «ЦИКЛОН»: погода словами («ЯСНО/ОБЛАЧНО/ПАСМУРНО/ДОЖДЬ/
   *  ЛИВЕНЬ/ГРОЗА/ТУМАН») — фронт сейчас, для HUD */
  weatherLabel: string
  /** v76: время суток словами («УТРО/ДЕНЬ/…/НОЧЬ/РАССВЕТ») —
   *  в свободном мире это главные «часы» игрока */
  dayLabel: string
  stamina: number         // v15 «ШТУРМ»: выносливость спринта 0..100
  /** v260 «ДЫХАНИЕ»: 'hold' — задержано (Shift в прицеле),
   *  'debt' — кислородный долг (тряска), 'free' — дышит свободно */
  breath: 'hold' | 'debt' | 'free'
  hitSeq: number          // v15: номер попадания — ключ анимации урона
  nick: string            // v15 «ПОЗЫВНОЙ»: ник игрока
  spectating: boolean     // режим наблюдателя после смерти
  spectateName: string    // за кем наблюдаем
  place: string           // v9: ближайшая локация и дистанция («КАМЕНКА · 240 м»)
  spreadNow: number       // v12: динамический прицел — текущий разброс (рад)
  zoneRel: number | null   // v12: азимут на центр зоны относительно взгляда (рад); v75: null в свободном мире
  flashT: number          // v13 «ЗАРЯ»: сколько ещё секунд «белым бело» (0 = зрение в норме)
  flashPower: number      // v13: сила ослепления 0..1 (насколько плотная пелена)
  inRed: boolean          // v18 «БАРРАЖ»: игрок в круге обстрела
  redBombing: boolean     // v18: снаряды уже падают (красная виньетка)
  redRel: number | null   // v18: азимут на центр красной зоны (для компаса)
  freelook: boolean       // v22 «ПОЛДЕНЬ»: свободный обзор (прицел скрыт)
  binoc: boolean          // v25 «ЗЕНИТ»: сетка бинокля вместо снайперской
  /** v33 «НОЧНАЯ СМЕНА»: фонарик включён (индикатор + подсветка
   * прицела в темноте) */
  flashOn: boolean
  /** v33: 0 днём → 1 полная ночь (HUD: «стемнело») */
  nightK: number
  /** v38 «СОВА»: ПНВ включён — зелёная плёнка ЭОП + панель батареи */
  nvOn: boolean
  /** v38: остаток батареи ПНВ, с */
  nvCharge: number
  /** v38: ПНВ лежит в рюкзаке (для подсказок/инвентаря) */
  nvHas: boolean
  /** v34 «ПОДКОП»: игрок в подземном ходе ИТК-9 — темно и днём,
   * HUD подсказывает включить фонарик (L) */
  tunnelIn: boolean
  /** v75 «СВОБОДНЫЙ МИР»: панель HUD сверху — «N В ЖИВЫХ» и метка
   *  зоны заменяются на плашку режима; компас без ромба зоны */
  freeMode: boolean
  /** v276: зимний режим (кнопка «ЗИМНИЙ МИР» в меню) — HUD-подпись */
  winterMode: boolean
  /** v239 «ЗИМА»: плашка «ЗИМА · −N °C» и морозная кайма экрана */
  winter: boolean
  tempC: number
  riding: boolean         // v28 «ВЫСОТА»: едем в кабинке канатки
  cableAlt: number        // v28: высота кабины над рельефом (м)
  cableLeft: number       // v28: до конца трассы (м)
  /** v45 «ПРОКАТ»: на аттракционе парка — название (панель HUD);
   *  пустая строка = идём пешком */
  parkRide: string
  /** v45: попадания в ТИР «МИШЕНЬ» за матч (счёт в HUD) */
  tirHits: number
  /** v46 «МУРАВЕЙ»: панель дрезины (null = не едем) */
  drezina: { speed: number; toEnd: number } | null
  /** v51 «ИКАР»: панель пилота дельтаплана (null = не за ручкой) */
  trike: { speed: number; alt: number; gas: number; airborne: boolean } | null
  /** v252 «Ми-8»: панель пилота вертолёта */
  heli: { speed: number; alt: number; gas: number; airborne: boolean } | null
  /** v52 «СТРЕЛА»/v67 «СЕТЬ»: панель зиплайна (null = не катимся);
   *  name/len — имя линии и её длина для полосы прогресса */
  zipline: { speed: number; toEnd: number; name: string; len: number } | null
  /** v46 «РЫБАЛКА»: панель ужения (active=false = за удочку не взялись) */
  fishing: { active: boolean; phase: string; message: string; hint: string }
  /** v63 «ФИЛИН»: панель оператора дрона (null = борт в рюкзаке) */
  drone: { battery: number; alt: number; dist: number; marks: number; out: boolean } | null
  /** v63: борт в рюкзаке (заряд текущего, для инвентаря/подсказок) */
  droneHas: number
  droneCharge: number
  // ---- v36 «КАРАУЛ»: панель станкового «УТЁСА» ----
  turret: boolean         // игрок за пулемётом
  turretBelt: number      // патронов в ленте (0..50)
  turretHeat: number      // нагрев ствола 0..1
  turretLocked: boolean   // перегрев: вентиляция, огонь заблокирован
  turretReload: number    // идёт смена ленты (сек до конца, 0 = нет)
  // ---- v37 «ЗАПАДНЯ»: мины ----
  mines: number           // в рюкзаке
  minesActive: number     // поставленных (ловушки на карте)
}

/** v36 «КАРАУЛ»: состояние станкового «УТЁСА» (логика в game.ts,
 *  модель — в world.ts/TURRET_SPOTS; визуал связан по индексу) */
export interface TurretState {
  x: number; z: number; floorY: number
  baseYaw: number
  onTower: boolean
  /** визуал: head — азимут, inner — угол места */
  head: THREE.Group
  inner: THREE.Group
  /** точка дула в координатах inner (вспышка/дым перегрева) */
  muzzle: THREE.Vector3
  belt: number          // 0..TURRET.belt
  heat: number          // 0..1
  locked: boolean       // перегрев → вентиляция
  cooldown: number      // сек до следующего выстрела
  reloadT: number       // >0 — смена ленты
  /** «под нагрузкой»: <0.45 с после последнего выстрела — ствол
   *  НЕ остывает (очередь греет быстрее, чем радиатор остужает) */
  hotHold: number
}

// ------------------------------------------------------------
// Самолёт (транспортный C-130-класс): ПРОНИЦАЕМЫЙ ИНТЕРЬЕР —
// грузовой отсек с полом, потолком, шпангоутами, лавками, задней
// рампой и освещением. Игрок находится ВНУТРИ и прыгает с рампы.
// ------------------------------------------------------------
class Plane {
  mesh: THREE.Group
  propellers: THREE.Group[] = []
  /** v195: процедурные наружные части (снимаются, когда GLB АН-2
   *  загружен; интерьер/винт/свет остаются процедурными) */
  exterior: THREE.Object3D[] = []
  t = 0 // 0..1 прогресс пути
  from = new THREE.Vector2()
  to = new THREE.Vector2()
  dur = 42 // сек на пролет
  active = true
  cabinLight: THREE.PointLight

  constructor(scene: THREE.Scene, rand: () => number) {
    this.mesh = new THREE.Group()
    const hullMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a8, side: THREE.DoubleSide })
    const hullMat2 = new THREE.MeshLambertMaterial({ color: 0x848a92, side: THREE.DoubleSide })
    const stripeMat = new THREE.MeshLambertMaterial({ color: 0xb03a30 })
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x22262c })

    // ---- фюзеляж: сквозной цилиндр (виден и изнутри, и снаружи) ----
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 20, 18, 1, true), hullMat)
    body.rotation.z = Math.PI / 2
    this.mesh.add(body)
    this.exterior.push(body)
    // носовой конус
    const nose = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.5, 12), hullMat)
    nose.rotation.z = Math.PI / 2
    nose.position.x = -12.2
    this.mesh.add(nose)
    this.exterior.push(nose)
    // кабина экипажа (остекление — снаружи)
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 3.4), darkMat)
    cockpit.position.set(-10.2, 1.2, 0)
    this.mesh.add(cockpit)
    this.exterior.push(cockpit)
    // v16 БАГФИКС «красный потолок в салоне»: полоса была БОКСОМ
    // (16×0.5×4.72) шире корпуса (⌀4.6) — её нижняя грань висела
    // ВНУТРИ грузового отсека и заливала пол-экрана тёмно-красным
    // над головой игрока. Теперь это ПОЛЫЙ цилиндр-бандаж ⌀4.66
    // вокруг фюзеляжа: снаружи — полоса, изнутри не виден (backface)
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(2.33, 2.33, 16, 20, 1, true), stripeMat)
    stripe.rotation.z = Math.PI / 2
    stripe.position.set(0, 0.6, 0)
    this.mesh.add(stripe)
    this.exterior.push(stripe)
    // хвостовое оперение
    const tailV = new THREE.Mesh(new THREE.BoxGeometry(4.6, 6, 0.5), hullMat)
    tailV.position.set(11.4, 3.4, 0)
    this.mesh.add(tailV)
    this.exterior.push(tailV)
    const tailH = new THREE.Mesh(new THREE.BoxGeometry(3, 0.5, 11), hullMat)
    tailH.position.set(11.2, 1.4, 0)
    this.mesh.add(tailH)
    this.exterior.push(tailH)

    // ---- крыло (сверху фюзеляжа, снаружи) ----
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 36), hullMat)
    wing.position.set(-1.5, 1.7, 0)
    this.mesh.add(wing)
    this.exterior.push(wing)

    // ---- 4 двигателя с винтами ----
    for (const dz of [-11.5, -7.5, 7.5, 11.5]) {
      const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.75, 4.6, 10), hullMat2)
      nacelle.rotation.z = Math.PI / 2
      nacelle.position.set(-2.6, 0.9, dz)
      this.mesh.add(nacelle)
      this.exterior.push(nacelle)
      const prop = new THREE.Group()
      prop.position.set(-5.1, 0.9, dz)
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), darkMat)
      prop.add(hub)
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.4, 0.08), darkMat)
        const ang = (b / 4) * Math.PI * 2
        blade.rotation.x = ang
        const dir = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), ang)
        blade.position.copy(dir.multiplyScalar(1.7))
        prop.add(blade)
      }
      this.mesh.add(prop)
      this.propellers.push(prop)
    }

    // ================= ИНТЕРЬЕР ГРУЗОВОГО ОТСЕКА =================
    const floorMat = new THREE.MeshLambertMaterial({ color: 0x4a4d52 })
    const wallMatIn = new THREE.MeshLambertMaterial({ color: 0x6d737a, side: THREE.DoubleSide })
    const benchMat = new THREE.MeshLambertMaterial({ color: 0x5f6248 })
    const ribMat = new THREE.MeshLambertMaterial({ color: 0x565c63 })

    // пол отсека (x: -6.8..10)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(17, 0.25, 4.1), floorMat)
    floor.position.set(1.5, -1.95, 0)
    floor.name = 'v295 InteriorPart floor'
    this.mesh.add(floor)
    // порог/рама у выхода
    const threshold = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 4.2), new THREE.MeshLambertMaterial({ color: 0xb03a30 }))
    threshold.position.set(9.8, -1.85, 0)
    threshold.name = 'v295 InteriorPart threshold'
    this.mesh.add(threshold)
    // потолок
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(17, 0.2, 4.3), wallMatIn)
    ceiling.position.set(1.5, 2.0, 0)
    ceiling.name = 'v295 InteriorPart ceiling'
    this.mesh.add(ceiling)
    // передняя переборка с дверью (за кабиной)
    const bulk = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.3, 4.4), wallMatIn)
    bulk.position.set(-6.8, 0.05, 0)
    bulk.name = 'v295 InteriorPart bulk'
    this.mesh.add(bulk)
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 1.1), new THREE.MeshLambertMaterial({ color: 0x3a3f45 }))
    doorFrame.position.set(-6.65, -0.6, 1.2)
    doorFrame.name = 'v295 InteriorPart door'
    this.mesh.add(doorFrame)
    // шпангоуты-рёбра по бортам
    for (const rx of [-5, -2.5, 0, 2.5, 5, 7.5]) {
      for (const rz of [-2.02, 2.02]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.8, 0.16), ribMat)
        rib.position.set(rx, 0.1, rz)
        rib.name = 'v295 InteriorPart rib'
        this.mesh.add(rib)
      }
      const arc = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 3.4), ribMat)
      arc.position.set(rx, 1.9, 0)
      arc.name = 'v295 InteriorPart arc'
      this.mesh.add(arc)
    }
    // лавки вдоль бортов
    for (const bz of [-1.62, 1.62]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.16, 0.62), benchMat)
      bench.position.set(1.8, -1.3, bz)
      bench.name = 'v295 InteriorPart bench'
      this.mesh.add(bench)
      const back = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.6, 0.12), benchMat)
      back.position.set(1.8, -0.95, bz + Math.sign(bz) * 0.28)
      back.name = 'v295 InteriorPart back'
      this.mesh.add(back)
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), ribMat)
      leg1.position.set(-3.5, -1.55, bz)
      leg1.name = 'v295 InteriorPart leg'
      const leg2 = leg1.clone(); leg2.position.x = 7
      this.mesh.add(leg1, leg2)
    }
    // пристёгнутый груз у переборки (v193: фото-дерево вместо плоского цвета)
    const crateMat = crateWoodMat()
    for (const [cx2, cz2] of [[-5.6, -1.1], [-5.6, 0.4], [-5.6, 1.6]] as [number, number][]) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 1.0), crateMat)
      crate.position.set(cx2, -1.32, cz2)
      crate.name = 'v295 InteriorPart crate'
      this.mesh.add(crate)
    }
    // светящиеся полосы на потолке + тёплый свет внутри
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xffe9b8 })
    for (const sx of [-4.5, -1.5, 1.5, 4.5, 7]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.4), stripMat)
      strip.position.set(sx, 1.86, 0)
      strip.name = 'v295 InteriorPart strip'
      this.mesh.add(strip)
    }
    this.cabinLight = new THREE.PointLight(0xffe6bb, 60, 26, 1.7)
    this.cabinLight.position.set(2, 1.3, 0)
    this.mesh.add(this.cabinLight)

    // v295 «ИНТЕРЬЕР ОДНИМ МЕШЕМ»: до 24 процедурных боксов отсека
    // (лавки/рёбра/полосы/рампа/стойки) рисовались 24 отдельными
    // вызовами — при том что это статичные Lambert-боксы, которые
    // видны ТОЛЬКО изнутри салона. Склеиваем в один VC-меш (цвет
    // материала в вершинах, MeshLambertMaterial vertexColors):
    // 24 вызова → 1, вид тот же. Геометрия каждого бокса общая с
    // прежним мешем (клонируем с матрицей), свет/тени не меняются.
    const interiorGeos: THREE.BufferGeometry[] = []
    const interiorColors: THREE.Color[] = []
    for (const child of [...this.mesh.children]) {
      if (!(child as THREE.Mesh).isMesh) continue
      const cm = child as THREE.Mesh
      if (!cm.name.startsWith('v295 InteriorPart')) continue
      const mat = cm.material as THREE.MeshLambertMaterial
      const geo = cm.geometry.clone().applyMatrix4(cm.matrix)
      const n = geo.attributes.position.count
      const arr = new Float32Array(n * 3)
      const col = mat.color ?? new THREE.Color(0xffffff)
      for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
      interiorGeos.push(geo)
      interiorColors.push(col)
      cm.parent?.remove(cm)
      cm.geometry.dispose()
      mat.dispose()
    }
    if (interiorGeos.length > 1) {
      const mergedInt = mergeGeometries(interiorGeos, false)
      if (mergedInt) {
        const intMesh = new THREE.Mesh(mergedInt, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
        intMesh.name = 'c17_interior'
        intMesh.frustumCulled = false   // салон вокруг камеры — сфера не нужна
        this.mesh.add(intMesh)
        console.log(`[plane] v295 интерьер: ${interiorGeos.length} мешей → 1 (VC-запекание)`)
      } else {
        // merge не смог (разнобой атрибутов) — вернём меши на место
        for (const g2 of interiorGeos) g2.dispose()
      }
    }

    // задняя рампа (опущена вниз — выход)
    const rampMat = new THREE.MeshLambertMaterial({ color: 0x7d8288, side: THREE.DoubleSide })
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.22, 4.2), rampMat)
    ramp.position.set(12.5, -2.95, 0)
    ramp.rotation.z = -0.42
    ramp.name = 'v295 InteriorPart ramp'
    this.mesh.add(ramp)
    // бортики рампы
    for (const rz of [-2.1, 2.1]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.5, 0.12), rampMat)
      lip.position.set(12.5, -2.7, rz)
      lip.rotation.z = -0.42
      lip.name = 'v295 InteriorPart lip'
      this.mesh.add(lip)
    }
    // гидростойки рампы
    const strutMat = new THREE.MeshLambertMaterial({ color: 0x555b61 })
    for (const sz of [-1.6, 1.6]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.6, 8), strutMat)
      strut.position.set(11.6, -0.4, sz)
      strut.rotation.z = 0.5
      strut.name = 'v295 InteriorPart strut'
      this.mesh.add(strut)
    }
    // v295 (продолжение): рампа/бортики/стойки создаются ПОСЛЕ блока
    // склейки выше — доклеиваем их отдельным проходом в тот же
    // VC-меш (алгоритм тот же: имя-маркер → цвет в вершины → merge)
    {
      const lateGeos: THREE.BufferGeometry[] = []
      for (const child of [...this.mesh.children]) {
        const cm = child as THREE.Mesh
        if (!cm.isMesh || !cm.name.startsWith('v295 InteriorPart')) continue
        const mat = cm.material as THREE.MeshLambertMaterial
        const geo = cm.geometry.clone().applyMatrix4(cm.matrix)
        const n = geo.attributes.position.count
        const arr = new Float32Array(n * 3)
        const col = mat.color ?? new THREE.Color(0xffffff)
        for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b }
        geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
        lateGeos.push(geo)
        cm.parent?.remove(cm)
        cm.geometry.dispose()
        mat.dispose()
      }
      if (lateGeos.length) {
        const mergedLate = mergeGeometries(lateGeos, false)
        if (mergedLate) {
          const m2 = new THREE.Mesh(mergedLate, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
          m2.name = 'c17_interior'
          m2.frustumCulled = false
          this.mesh.add(m2)
          console.log(`[plane] v295 рампа+стойки: ${lateGeos.length} мешей → 1`)
        } else {
          for (const g2 of lateGeos) g2.dispose()
        }
      }
    }

    // путь через остров
    const ang = rand() * Math.PI * 2
    const cx = (rand() - 0.5) * 300
    const cz = (rand() - 0.5) * 300
    const dx = Math.cos(ang), dz = Math.sin(ang)
    this.from.set(cx - dx * 1100, cz - dz * 1100)
    this.to.set(cx + dx * 1100, cz + dz * 1100)
    scene.add(this.mesh)
    // v196 «БОЛЬШОЙ АН-2 + БОКОВОЙ БАГ»: GLB модели лежит
    // «на боку» — фюзеляж по X (12.5 ед), РАЗМАХ КРЫЛЬЕВ по Y (17.9),
    // высота по Z (6.0), винт у X=0. Поворот вокруг Y в v195 оставлял
    // крылья вертикально (самолёт «боком»). Правильная матрица
    // поворота: (x, y, z) → (x, z, −y) — фюзеляж остаётся по X
    // (нос −X), крылья ложатся по Z, высота поднимается по Y.
    // МАСШТАБ ×1.7 (юзер: «нужен большой самолёт»): фюзеляж ⌀2.6→4.5 м
    // — процедурный интерьер (лавки на ±1.62 м, отсек ⌀4.6) влезает
    // внутрь, размах 12.5→21 м. Винт: 4 мотогондолы снимаются (АН-2
    // ОДНОМОТОРНЫЙ), GLB-винт прячем, ставим один вращающийся у носа.
    const planeMesh = this.mesh
    const planeExterior = this.exterior
    const planeProps = this.propellers
    void (async () => {
      try {
        const loader = getGLTFLoader()
        // v250 «C-17 GLOBEMASTER»: новый самолёт для прыжков (выбор
        // юзера, Sketchfab runzew68, CC-BY). Старый АН-2 ОСТАЁТСЯ на
        // земле у аэродрома «БЕРЁЗА» (декорация an2_sf). C-17 больше
        // и быстрее: длина 53 м (масштаб по bbox), анимация двери в
        // корме (клип есть, в полёте не играем — дверь открыта).
        const res = await fetch('/models/vehicles/c17.glb')
        if (!res.ok) throw new Error('HTTP ' + res.status)
        const buf = await res.arrayBuffer()
        const g = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((resolve, reject) => {
          const tm = setTimeout(() => reject(new Error('parse timeout')), 30_000)
          loader.parse(buf, '', gg => { clearTimeout(tm); resolve(gg as { scene: THREE.Group; animations: THREE.AnimationClip[] }) }, e => { clearTimeout(tm); reject(e) })
        })
        // v250: масштаб ЧЕСТНЫЙ — длина C-17 53 м (у АН-2 было 21 м
        // при S=1.7). Модель носом в −X (как АН-2), шасси вниз —
        // пруф контакт-лист v250 (rot 0,0,0: шасси на земле, крылья
        // сверху, нос влево).
        const bb0 = new THREE.Box3().setFromObject(g.scene)
        const sz0 = bb0.getSize(new THREE.Vector3())
        const S = 53 / sz0.x
        const root = new THREE.Group()
        root.add(g.scene)
        root.scale.setScalar(S)
        // центрируем: центр bbox → (0, 1.15, 0) — ось нашего отсека
        const bb = new THREE.Box3().setFromObject(root)
        const c = bb.getCenter(new THREE.Vector3())
        const sz = bb.getSize(new THREE.Vector3())
        root.position.set(-c.x, -c.y + 1.15, -c.z)
        // материалы: сглаживаем (у 3DS-конверта все rough=0.6/met=0)
        root.traverse(o => {
          const m = o as THREE.Mesh
          if (m.isMesh) {
            m.castShadow = false; m.receiveShadow = false
            const mats = Array.isArray(m.material) ? m.material : [m.material]
            for (const mt of mats) {
              const std = mt as THREE.MeshStandardMaterial
              if (std.roughness !== undefined) std.roughness = 0.55
            }
          }
        })
        // статичный GLB-винт (лопасти у носа: узкие по X, широкие
        // по Y/Z): прячем ТОЛЬКО их — вместо статичных лопастей
        // крутится наш винт-диск у носа. Фюзеляж/крылья не трогаем
        // (v196-баг: propHidden-флаг прятал ВСЕ узлы после винта)
        g.scene.traverse(o => {
          const m = o as THREE.Mesh
          if (m.isMesh && m.geometry?.attributes?.position) {
            const pos = m.geometry.getAttribute('position')
            let maxX = -Infinity, minX = Infinity, maxY = -Infinity
            for (let i = 0; i < pos.count; i++) {
              const x = pos.getX(i)
              if (x > maxX) maxX = x; if (x < minX) minX = x
              const y = pos.getY(i); if (y > maxY) maxY = y
            }
            // лопасть: живёт у носа (X 0..1.1) и широкая (Y > 2.2)
            if (maxX < 1.1 && maxY > 2.2) {
              m.visible = false
              m.traverse(ch => { ch.visible = false })
            }
          }
        })
        // v197 «ИЗНУТРИ НИЧЕГО НЕ ВИДНО»: у GLB 15 flat-материалов
        // doubleSided — камера в отсеке видела ИЗНУТРИ борта GLB
        // (полосы металла на весь экран). Решение: (а) запечь GLB в
        // ОДНУ геометрию с vertexColors (как bakeStaticRoot — 1 draw
        // call вместо ~30 flat-материалов); (б) ВЫРЕЗАТЬ середину
        // фюзеляжа по |x|<7.2 и |y-1.15|<2.6 и |z|<2.3 — зона
        // грузового отсека, где живут камеры/бойцы; процедурный
        // цилиндр body+stripe ВОЗВРАЩАЕТСЯ как наружный борт
        // (FrontSide — изнутри невидим, снаружи самолёт целый),
        // интерьер (лавки/рёбра/свет) виден как раньше.
        const merged = this.bakeExterior(g.scene, S)
        if (merged) {
          merged.name = 'an2_shell'
          root.add(merged)
          root.remove(g.scene)
        }
        // v217 «НАЛОЖЕНИЕ САМОЛЁТОВ»: снимаем ВЕСЬ процедурный
        // exterior (интерьер/рампа/свет — «та часть, с которой
        // прыгаем» — остаются):
        for (const e of planeExterior) { planeMesh.remove(e) }
        // v250 «C-17»: проём рампы в корме. Длина 53 м (нос −26.5,
        // хвост +26.5, ось отсека y=1.15): корма x>19.5, окно по
        // высоте y −0.9..1.3, ширина |z|<2.0 (у C-17 проём шире —
        // десант идёт строем, самолёт-то военный). Скос к низу шире.
        const shell = root.getObjectByName('an2_shell')
        if (shell && (shell as THREE.Mesh).geometry) {
          const geo = (shell as THREE.Mesh).geometry
          const sh = geo.attributes.position as THREE.BufferAttribute
          const cnt2 = sh.count
          const cutTail = new Uint8Array(cnt2)
          for (let i = 0; i < cnt2; i++) {
            const rx = sh.getX(i), ry = sh.getY(i), rz = sh.getZ(i)
            // проём рампы: корма (x>19.5), ниже киля (y<1.3),
            // центральная ширина |z|<2.0 — скос к низу шире
            const inW = Math.abs(rz) < 2.0 + Math.max(0, (1.3 - ry)) * 0.35
            cutTail[i] = (rx > 19.5 && ry < 1.3 && inW) ? 0 : 1
          }
          const pos2 = geo.attributes.position as THREE.BufferAttribute
          const idx2: number[] = []
          for (let t = 0; t < cnt2; t += 3) {
            if (cutTail[t] && cutTail[t + 1] && cutTail[t + 2]) idx2.push(t, t + 1, t + 2)
          }
          // v295 «ИНДЕКС ФЮЗЕЛЯЖА»: bakeExterior склеил конверт в один
          // НЕИНДЕКСНЫЙ меш (toNonIndexed — v198). Вырез рампы копировал
          // вершины как есть: 142К вершин × 3 атрибута без индекса —
          // ~2× больше буферной памяти, чем нужно (стыки запечки
          // дублировали вершины по 2-6 раз). Пересборка с индексом:
          // тот же вид (те же треугольники), буфер вдвое меньше,
          // быстрее первый аплоад на видеокарту.
          const vmap = new Map<number, number>()
          const uniq: number[] = []
          const idxCompact: number[] = new Array(idx2.length)
          for (let i = 0; i < idx2.length; i++) {
            const vi = idx2[i]
            let m = vmap.get(vi)
            if (m === undefined) { m = uniq.length; vmap.set(vi, m); uniq.push(vi) }
            idxCompact[i] = m
          }
          const cutGeo = new THREE.BufferGeometry()
          for (const key of ['position', 'normal', 'color'] as const) {
            const src2 = geo.attributes[key] as THREE.BufferAttribute
            const item = src2.itemSize
            const sArr = src2.array as unknown as ArrayLike<number>
            const out2 = new Float32Array(uniq.length * item)
            for (let i = 0; i < uniq.length; i++) {
              for (let k = 0; k < item; k++) out2[i * item + k] = sArr[uniq[i] * item + k]
            }
            cutGeo.setAttribute(key, new THREE.BufferAttribute(out2, item))
          }
          cutGeo.setIndex(idxCompact)
          geo.dispose()
          ;(shell as THREE.Mesh).geometry = cutGeo
        }
        // v250: C-17 — ТУРБОРЕАКТИВНЫЙ (4 ТРДД на пилонах, в модели
        // есть), винта-диска НЕ ставим; старые процедурные винты
        // сняты вместе с exterior. Прозрачность кабины: остекление
        // C-17 чуть темнее (roughness 0.15) — виден блеск.
        for (const pr of planeProps) { planeMesh.remove(pr); pr.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry?.dispose?.() }) }
        planeProps.length = 0
        planeMesh.add(root)
        console.log('[plane] v250 C-17: запечён', merged ? '1 draw call' : 'сценой',
          '| проём рампы в корме | фюзеляж', (sz.x).toFixed(1), 'м | ТРДД в модели')
      } catch (e) {
        console.warn('[plane] v250 C-17 GLB не встал (остался процедурный):', (e as Error).message?.slice(0, 90))
      }
    })()
  }

  /**
   * v197 «АН-2 ОДНИМ ДРАВКОЛЛОМ»: запечь все меши GLB в одну
   * геометрию с vertexColors (15 flat-материалов → 1 Lambert) и
   * ВЫРЕЗАТЬ середину фюзеляжа — зону грузового отсека, где камера
   * игрока и десант: борта GLB doubleSided закрывали весь обзор
   * «текстурой самолёта» (репорт юзера). Вырез: |x|<7.2, |y-1.15|<2.6,
   * |z|<2.3 (после масштаба ×1.7 отсек ⌀4.7×15 м). Вершины отсека
   * отбрасываются, остальное запекается.
   */
  bakeExterior(src: THREE.Object3D, scale: number): THREE.Mesh | null {
    const meshes: THREE.Mesh[] = []
    src.updateMatrixWorld(true)
    src.traverse(o => {
      const m = o as THREE.Mesh
      if ((m as unknown as { isMesh?: boolean }).isMesh && m.visible !== false && m.geometry?.attributes?.position) meshes.push(m)
    })
    if (!meshes.length) return null
    const geos: THREE.BufferGeometry[] = []
    for (const m of meshes) {
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      const std = mats[0] as THREE.MeshStandardMaterial
      const geo = m.geometry.clone()
      // int16/uint16 (meshopt-конверты) → float32
      for (const an of ['position', 'normal'] as const) {
        const at = geo.attributes[an] as THREE.BufferAttribute | undefined
        if (at && !(at.array instanceof Float32Array)) {
          const sArr = at.array as unknown as ArrayLike<number>
          const k = at.normalized ? (sArr instanceof Int8Array ? 1 / 127 : sArr instanceof Uint8Array ? 1 / 255 : 1 / 32767) : 1
          const f32 = new Float32Array(at.count * at.itemSize)
          for (let i = 0; i < f32.length; i++) f32[i] = sArr[i] * k
          geo.setAttribute(an, new THREE.BufferAttribute(f32, at.itemSize))
        }
      }
      geo.applyMatrix4(m.matrixWorld)
      const n = geo.attributes.position.count
      if (!geo.attributes.normal) geo.computeVertexNormals()
      // v218 ФИКС «ЧАСТЬ ТЕКСТУРЫ САМОЛЁТА УБРАНА»: у АН-2-конверта
      // 8 главных поверхностей (фюзеляж Object_30, носовой кок Object_31,
      // верхнее крыло 24/26, шасси 27, хвост 28…) — ВЫВЕРНУТЫЙ winding
      // (отрицательный signed volume). С FrontSide они невидимы снаружи
      // = «дырки в обшивке». Лечение: объём<0 → разворот треугольников
      // (для indexed: i0,i2,i1) + нормали ×(−1).
      {
        const pos = geo.attributes.position as THREE.BufferAttribute
        const nor = geo.attributes.normal as THREE.BufferAttribute | undefined
        const idx = geo.index
        const cnt = pos.count
        const lim = Math.min(cnt, 30000)
        let vol = 0
        const v = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
        const tri = idx ? idx.count : cnt
        for (let t = 0; t < Math.min(tri, lim * 3 / 3 * 3); t += 3) {
          for (let k = 0; k < 3; k++) {
            const vi = idx ? idx.getX(t + k) : t + k
            v[k][0] = pos.getX(vi); v[k][1] = pos.getY(vi); v[k][2] = pos.getZ(vi)
          }
          vol += (v[0][0] * (v[1][1] * v[2][2] - v[2][1] * v[1][2])
            - v[0][1] * (v[1][0] * v[2][2] - v[2][0] * v[1][2])
            + v[0][2] * (v[1][0] * v[2][1] - v[2][0] * v[1][1])) / 6
        }
        if (vol < 0) {
          if (idx) {
            const ia = idx.array as unknown as ArrayLike<number>
            const flip = new Uint32Array(idx.count)
            for (let t = 0; t < idx.count; t += 3) {
              flip[t] = ia[t]; flip[t + 1] = ia[t + 2]; flip[t + 2] = ia[t + 1]
            }
            geo.setIndex(new THREE.BufferAttribute(flip, 1))
          } else {
            const pa = pos.array as unknown as Float32Array
            for (let t = 0; t < cnt; t += 3) {
              for (let k = 0; k < 3; k++) {
                const a = t * 3 + k * 3, b = t * 3 + ((k + 1) % 3) * 3
                const tx = pa[a], ty = pa[a + 1], tz = pa[a + 2]
                pa[a] = pa[b]; pa[a + 1] = pa[b + 1]; pa[a + 2] = pa[b + 2]
                pa[b] = tx; pa[b + 1] = ty; pa[b + 2] = tz
              }
            }
            pos.needsUpdate = true
          }
          if (nor) {
            const na = nor.array as unknown as Float32Array
            for (let i = 0; i < na.length; i++) na[i] = -na[i]
            nor.needsUpdate = true
          }
        }
      }
      // цвет материала → vertexColors (flat-палитра 3DS-конверта)
      const c = (std as unknown as { color?: THREE.Color }).color ?? new THREE.Color(0.8, 0.8, 0.8)
      const arr = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
      for (const key of Object.keys(geo.attributes)) {
        if (key !== 'position' && key !== 'normal' && key !== 'color') geo.deleteAttribute(key)
      }
      // v198 БАГФИКС: mergeGeometries требует одинаковый набор
      // атрибутов И одинаковую индексность. У АН-2-конверта 23 меша
      // без UV + 2 с TEXCOORD_0, часть indexed/часть нет — merge
      // падал «same number of attributes» → движок умирал целиком
      // («morphAttributes of null» — packModel получал null-геометрию).
      // Лечение: всем toNonIndexed (статике индексы не нужны).
      if (geo.index) {
        try { geos.push(geo.toNonIndexed()) } catch { /* морф-меши не конвертятся — пропускаем */ }
      } else {
        geos.push(geo)
      }
      geo.dispose()
    }
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
    if (!merged) return null
    // v218: вырез «отсека» УДАЛЁН: зона была задана в НЕВЕРНЫХ
    // координатах (|x|<4.24 в плоскости носа — срезала нос/брюхо —
    // «дырки в обшивке»). Обшивка теперь ЦЕЛАЯ с обеих сторон:
    // DoubleSide — изнутри видна внутренняя поверхность борта
    // (металлическая стенка кабины), снаружи — полный борт.
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(merged, mat)
    mesh.castShadow = false; mesh.receiveShadow = false
    mesh.frustumCulled = true
    return mesh
  }

  // локальная точка салона → мировые координаты
  localToWorld(lx: number, ly: number, lz: number): THREE.Vector3 {    const th = this.mesh.rotation.y
    const c = Math.cos(th), s = Math.sin(th)
    const p = this.pos()
    return new THREE.Vector3(p.x + lx * c + lz * s, p.y + ly, p.z - lx * s + lz * c)
  }

  // точка глаз игрока, стоящего в грузовом отсеке
  camAnchor(): THREE.Vector3 {
    return this.localToWorld(2.2, -0.25, 0)
  }

  // поза бота внутри салона: первые 14 — у лавок (стоя, v78),
  // остальные — стоят в проходе лицом к рампе
  seatPose(i: number): { pos: THREE.Vector3; yaw: number } {
    const th = this.mesh.rotation.y
    if (i < 14) {
      const side = i % 2 === 0 ? -1.62 : 1.62
      const row = Math.floor(i / 2)
      const x = -4.3 + row * 1.95
      // v79 «КАК В РЕАЛЕ»: сидячий клип Mixamo (Sitting_Idle_3 — сид
      // «на стуле»: бёдра ~+0.45 над обёрткой, колени вниз) — обёртка
      // ниже сиденья лавки, бёдра ложатся НА лавку, стопы свисают к полу
      return { pos: this.localToWorld(x, -1.67, side), yaw: i % 2 === 0 ? th : th + Math.PI }
    }
    const j = i - 14
    const x = -5.4 + (j % 8) * 1.6
    // v16: стоящие дальше от оси (±0.55 → ±0.85) — не лезут в камеру игрока
    const z = Math.floor(j / 8) % 2 === 0 ? -0.85 : 0.85
    // стоят в проходе, лицом к рампе (хвост)
    return { pos: this.localToWorld(x, -1.83, z), yaw: th + Math.PI / 2 }
  }

  // точка выхода с рампы (снаружи, за кормой)
  // v250: C-17 — корма на +26.5, выходим у проёма рампы (x>19.5)
  rampExit(): THREE.Vector3 {
    return this.localToWorld(21.5, -2.4, 0)
  }

  pos(): THREE.Vector3 {
    const x = this.from.x + (this.to.x - this.from.x) * this.t
    const z = this.from.y + (this.to.y - this.from.y) * this.t
    return new THREE.Vector3(x, 400, z)
  }

  dir(): THREE.Vector2 {
    return new THREE.Vector2(this.to.x - this.from.x, this.to.y - this.from.y).normalize()
  }

  update(dt: number): boolean {
    // v208 «ТЕЛЕМЕТРИЯ»: честные цифры кадра для живой консоли и
    // смоук-прогонов — где время (CPU update) и где GPU (render).
    // Без этого «низкий фпс» лечится вслепую.
    const __t0 = performance.now()
    let __renderSpan = 0
    this.t += dt / this.dur
    const p = this.pos()
    this.mesh.position.copy(p)
    // нос модели смотрит в -X → поворачиваем нос по движению
    this.mesh.rotation.y = Math.atan2(this.dir().y, -this.dir().x)
    // вращение винтов
    for (const pr of this.propellers) pr.rotation.x += dt * 32
    if (this.t >= 1) { this.active = false; this.mesh.visible = false; return false }
    return true
  }

  // v15 БАГФИКС «утечка GPU»: геометрии самолёта диспозим явно
  // (scene.remove раньше оставлял ~30 буферов в памяти — общий
  // traverse в game.dispose() их уже не видел, меш снят со сцены)
  dispose(scene: THREE.Scene) {
    const geos = new Set<THREE.BufferGeometry>()
    const mats = new Set<THREE.Material>()
    this.mesh.traverse(o => {
      const m = o as THREE.Mesh
      if (m.geometry) geos.add(m.geometry)
      const mm = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mm)) mm.forEach(x => mats.add(x))
      else if (mm) mats.add(mm)
    })
    for (const g of geos) g.dispose()
    for (const m of mats) m.dispose()
    scene.remove(this.mesh)
  }
}

// ------------------------------------------------------------
// v18 «БАРРАЖ»: транспортник-разведчик сбрасывает аирдроп.
// Компактный силуэт (фюзеляж + крыло + киль + 2 мотогондолы),
// летит через точку сброса на 240 м, 65 м/с. Ящик выпадает,
// когда самолёт над точкой — как в «настоящих» аирдропах.
// ------------------------------------------------------------
class CargoFlyover {
  private mesh: THREE.Group
  private from = new THREE.Vector2()
  private to = new THREE.Vector2()
  private alt: number
  private t = 0
  private dropped = false

  constructor(scene: THREE.Scene, dropX: number, dropZ: number, rand: () => number) {
    this.alt = 240
    const ang = rand() * Math.PI * 2
    const dx = Math.cos(ang), dz = Math.sin(ang)
    // путь ±700 м через точку сброса; полный пролёт ~21 с
    this.from.set(dropX - dx * 700, dropZ - dz * 700)
    this.to.set(dropX + dx * 700, dropZ + dz * 700)
    const mat = new THREE.MeshLambertMaterial({ color: 0x5d6b5a })
    const mat2 = new THREE.MeshLambertMaterial({ color: 0x4a5548 })
    this.mesh = new THREE.Group()
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 12, 8), mat)
    fus.rotation.z = Math.PI / 2
    this.mesh.add(fus)
    const wing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 20), mat)
    wing.position.y = 1.2
    this.mesh.add(wing)
    const fin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 0.3), mat2)
    fin.position.set(-5.2, 2.0, 0)
    this.mesh.add(fin)
    const stab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.25, 6.5), mat2)
    stab.position.set(-5.4, 1.2, 0)
    this.mesh.add(stab)
    for (const s of [-1, 1]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.6, 8), mat2)
      eng.rotation.z = Math.PI / 2
      eng.position.set(-0.8, 0.5, s * 6)
      this.mesh.add(eng)
    }
    this.mesh.rotation.y = Math.atan2(dz, dx)
    scene.add(this.mesh)
  }

  /** Точка сброса (центр маршрута) — v61: узнаёт ящик вызывного
   *  снабжения, когда дроп пропущен по dt-скачку */
  dropTarget(): { x: number; z: number } {
    return { x: (this.from.x + this.to.x) / 2, z: (this.from.y + this.to.y) / 2 }
  }

  /** Пролёт: { dropped } — один раз, когда самолёт над точкой сброса;
   * { done } — путь пройден, самолёт можно убрать */
  update(dt: number): { dropped: boolean; done: boolean } {
    this.t += dt * 65 / 1400
    const x = this.from.x + (this.to.x - this.from.x) * this.t
    const z = this.from.y + (this.to.y - this.from.y) * this.t
    this.mesh.position.set(x, this.alt, z)
    let dropped = false
    if (!this.dropped && Math.abs(this.t - 0.5) < dt * 65 / 1400) {
      this.dropped = true
      dropped = true
    }
    return { dropped, done: this.t >= 1 }
  }

  dispose(scene: THREE.Scene) {
    const geos = new Set<THREE.BufferGeometry>()
    const mats = new Set<THREE.Material>()
    this.mesh.traverse(o => {
      const m = o as THREE.Mesh
      if (m.geometry) geos.add(m.geometry)
      const mm = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mm)) mm.forEach(x => mats.add(x))
      else if (mm) mats.add(mm)
    })
    for (const g of geos) g.dispose()
    for (const m of mats) m.dispose()
    scene.remove(this.mesh)
  }
}

// ------------------------------------------------------------
// Частицы и гранаты
// ------------------------------------------------------------
interface Particle { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; maxLife: number; grav: number }
interface GrenadeEntity { mesh: THREE.Mesh; vel: THREE.Vector3; fuse: number; fromPlayer: boolean; smoke?: boolean; molotov?: boolean; flash?: boolean; thrower?: string }
interface SmokeCloud { pos: THREE.Vector3; t: number; dur: number }
interface FireZone { pos: THREE.Vector3; r: number; t: number; dur: number; crackleT: number }
// v23 «ГОРН»: реактивная граната ПГ-7В — прямой полёт 42 м/с,
// лёгкое падение, дымный след, детонация при любой встрече
interface RocketEntity { mesh: THREE.Group; vel: THREE.Vector3; life: number; fromPlayer: boolean; smokeT: number }
// v31 «ЗАСОВ»: болт арбалета — снаряд с гравитацией, залипает в препятствиях
interface BoltEntity { mesh: THREE.Group; vel: THREE.Vector3; life: number }
// v61 «ЗАРНИЦА»: сигнальная ракета — баллистическая звезда с шлейфом,
// светом и дымовым хвостом; после падения горит маяком и ВЫЗЫВАЕТ
// транспортник со снабжением в свою точку (прицельный аирдроп)
// v61: public — миникарта HUD рисует маркеры горящих маяков
export interface FlareEntity {
  mesh: THREE.Group        // корпус звезды + сноп искр
  light: THREE.PointLight // яркий точечный источник, едет с звездой
  vel: THREE.Vector3
  smokeT: number           // таймер порций шлейфа
  life: number             // до сгорания в полёте (сек)
  fromPlayer: boolean
  // фаза горения на земле (маяк): <0 — ещё в полёте
  burnT: number            // остаток горения маяка после падения
  burnMax: number
}
// v61 «ЗАРНИЦА»: ответный вызывной аирдроп — второй транспортник.
// Летит по своему маршруту к точке ракеты и сбрасывает ящик №2;
// далее бокс живёт в airdrop2box до вскрытия/конца матча
interface CargoFlyover61 {
  fly: CargoFlyover
  spawned: boolean          // ящик уже выпал из транспортника
}
// v37 «ЗАПАДНЯ»: поставленная мина «ЛЕПЕСТОК». Взвод 1.2 с (armT),
// потом ЛЮБОЙ пехотный/техника в радиусе — подрыв. LED мигает
// (мигающий material переиспользуем через ссылку ledMat)
export interface MineEntity {
  mesh: THREE.Group
  pos: THREE.Vector3
  armT: number          // >0 — взводится (не срабатывает)
  beepT: number         // таймер писка взвода
  ledMat: THREE.MeshBasicMaterial
  haloMat: THREE.MeshBasicMaterial
  ledOn: boolean
}

export class Game {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  clock = new THREE.Clock()
  world: WorldData
  loot: LootManager
  zone: ZoneManager
  bots: BotManager

  /**
   * v198 «МУЛЬТИПЛЕЕР»: сетевой тик. Отправка своей позиции 10 Гц
   * (когда сетевой слой активен), интерполяция чужих аватаров к
   * последним пакетам (lerp 12%/кадр — плавно при 10 Гц), спавн/
   * удаление мешей по составу лобби. Аватар: капсула-«боец»
   * цвета союзника + ник над головой (canvas-спрайт, виден сквозь
   * рельеф не далее 120 м).
   */
  private updateNet(dt: number): void {
    if (net.state !== 'hosting' && net.state !== 'connected') return
    const now = performance.now()
    // 1) отправка своих данных 10 Гц
    this.netTimer -= dt
    if (this.netTimer <= 0) {
      this.netTimer = 0.1
      const p = this.player
      net.sendPos(p.pos.x, p.pos.y, p.pos.z, p.viewYaw(), p.viewPitch(),
        Math.round(p.hp), p.stats.kills, this.phase === 'playing')
    }
    // 2) состав: создать недостающие аватары, удалить ушедших
    for (const [id, np] of net.players) {
      if (this.netAvatars.has(id)) continue
      const g = new THREE.Group()
      const bodyMat = new THREE.MeshLambertMaterial({ color: 0x3a7bd5 })
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.0, 4, 8), bodyMat)
      body.position.y = 0.9
      g.add(body)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshLambertMaterial({ color: 0xd9b38c }))
      head.position.y = 1.62
      g.add(head)
      // ник над головой
      const cv = document.createElement('canvas')
      cv.width = 256; cv.height = 64
      const cx = cv.getContext('2d')!
      cx.font = 'bold 34px Geist, Arial'
      cx.textAlign = 'center'
      cx.fillStyle = 'rgba(0,0,0,0.55)'
      cx.fillRect(0, 8, 256, 46)
      cx.fillStyle = '#ffd479'
      cx.fillText(np.nick.slice(0, 12), 128, 42)
      const tex = new THREE.CanvasTexture(cv)
      tex.colorSpace = THREE.SRGBColorSpace
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }))
      label.scale.set(2.2, 0.55, 1)
      label.position.y = 2.15
      g.add(label)
      g.position.set(np.x, np.y, np.z)
      this.scene.add(g)
      this.netAvatars.set(id, g)
    }
    for (const [id, g] of this.netAvatars) {
      if (!net.players.has(id)) {
        this.scene.remove(g)
        g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose() })
        this.netAvatars.delete(id)
      }
    }
    // 3) интерполяция к последним пакетам + таймаут-скрытие
    for (const [id, np] of net.players) {
      const g = this.netAvatars.get(id)
      if (!g) continue
      const fresh = now - np.lastMs < 5000
      g.visible = fresh && np.alive && this.phase !== 'plane'
      if (!g.visible) continue
      const k = Math.min(1, dt * 9)
      if (np.tx !== undefined) {
        g.position.x += (np.tx - g.position.x) * k
        g.position.y += (np.ty! - g.position.y) * k
        g.position.z += (np.tz! - g.position.z) * k
      }
      if (np.tyaw !== undefined) g.rotation.y += (np.tyaw - g.rotation.y) * k
    }
  }

  player: PlayerController
  vehicles: VehicleManager
  // v28 «ВЫСОТА»: канатная дорога «ЗАРЯ» (динамика кабин)
  cable: CableCarSystem
  // v269 «ЖИВОЙ КОСТЁР»: огонь костра дозорного на мысу SIGNAL
  campfire: Campfire
  /** v270 «ОТДЫХ У КОСТРА»: игрок стоит в зоне костра (для HUD) */
  campfireResting = false
  // v45 «ПРОКАТ»: аттракционы парка «ЛУЧ» — посадка на колесо/
  // карусель (флаг player.riding — стрельба разрешена)
  rides: RideSystem
  // v45: ТИР «МИШЕНЬ» — утки-поп-ап, призы за 3 попадания
  tir: TirSystem
  // v46 «МУРАВЕЙ»: катаемая дрезина на узкоколейке разъезда
  drezina: DrezinaSystem
  /** v51 «ИКАР»: летающий мотодельтаплан на ВПП «БЕРЁЗА» */
  trike: TrikeSystem
  /** v252 «Ми-8»: транспортный вертолёт на базе «ЩИТ» */
  heli: HelicopterSystem
  /** v52 «СТРЕЛА»: тросовый спуск МЕТЕО→ЛУГОВОЕ (башня/физика — zipline.ts) */
  zipline: ZiplineSystem
  // v46 «РЫБАЛКА»: ужение «на поплавок» (пирс Каменки/карьер/санаторий)
  fishing: FishingSystem
  // v63 «ФИЛИН»: разведывательный квадрокоптер ([V] — запуск/отзыв)
  drone: DroneSystem
  // v42 «ФАУНА»: олени + кабаны (дикая природа острова)
  fauna: FaunaSystem
  // v47 «СТАЯ»: чайки/вороны (отстрел) + бабочки (амбиент)
  birds: BirdSystem
  butterflies: ButterflySystem
  // v16 «ЗАПРАВКА»: взрывные бочки
  barrels: BarrelManager
  // v152R «ВОССТАНОВЛЕНИЕ»: сбиваемые конусы + слалом v141
  cones: ConeManager
  slalom: SlalomSystem
  // v243 «СНЕГОВИКИ И СУГРОБЫ»: зимние обитатели острова
  snowmen: SnowmanManager
  drifts: DriftManager
  plane: Plane | null = null
  airdrop: Airdrop | null = null
  settings: GameSettings
  callbacks: GameCallbacks
  rand: () => number

  phase: GamePhase = 'plane'
  matchTime = 0
  // v78 «СИЯНИЕ»: метеоры — редкие «падающие звёзды» по ночному
  // небу; таймер до следующего и счётчик для живых тестов
  private meteorTimer = 9
  meteorSeen = 0
  /** v75 «СВОБОДНЫЙ МИР»: без зоны/ботов/самолёта; смерть —
   *  возрождение в стартовой точке. Публично для HUD/миникарты */
  freeMode = false
  /** v290 «ЭВАКУАЦИЯ»: режим-просмотр кат-сцены победы (вертолёт
   *  прилетает через 5 минут после входа); победа в матче 'br'
   *  запускает ту же сцену сразу */
  victoryMode = false
  private victoryScene: VictoryScene | null = null
  private victoryTimer = 0
  /** v291: результат готов, но ждём 63-ю секунду кат-сцены */
  private victoryResultPending = false
  /** v239 «ЗИМА»: остров под снегом и льдом (правила свободного мира) */
  winterMode = false
  private snowTracks: SnowTracks | null = null
  private snowfall: Snowfall | null = null
  /** v240 «СВЕЖИЙ СНЕГ»: дым труб, блёстки, туман над льдом,
   *  позёмка, сосульки (InstancedMesh), пар дыхания */
  private chimneySmoke: ChimneySmoke | null = null
  private snowGlints: SnowGlints | null = null
  private iceFog: IceFog | null = null
  private snowDrift: SnowDrift | null = null
  private breathSteam: BreathSteam | null = null
  private icicles: THREE.Group | null = null
  /** v244 «НОВОГОДНИЕ ЁЛКИ»: гирлянды/шары/звёзды пихт (InstancedMesh) */
  private xmasDecor: FirDecor | null = null
  /** v244: посаженные ёлки (вид, точка, высота) — для тестов/зонда */
  readonly xmasTrees: { kind: string; x: number; y: number; z: number; h: number }[] = []
  /** v241 «СНЕГ ИДЁТ»: гало, снег с веток, выхлоп машин, проталины */
  private sunHalo: SunHalo | null = null
  private snowShed: SnowShed | null = null
  private vehicleExhaust: VehicleExhaust | null = null
  private chimneyMelt: ChimneyMelt | null = null
  private _exhaustT = 0
  private _snowSweepT = 0
  /** v239: дома (под крышей следов и снежной вязкости нет) */
  private _roofSpots: { x: number; z: number; w: number; d: number; c: number; s: number; y1: number }[] = []
  /** v156 «ТИМЛАПС»: пропустить GPU-проходы в update() (автотесты
   *  на слабых машинах; логика продолжает жить) */
  renderOff = false
  /** v75: точка старта/возрождения свободного мира (улица ЛУГОВОЕ) */
  private freeSpawn = { x: 0, y: 0, z: 0, yaw: 0 }
  // v55 «ПРИЛИВ»: такт впрыска спрея водослива (частицы)
  private gesSprayT = 0
  result: MatchResult = null
  playerKiller = ''
  hudTimer = 0
  /** v208 телеметрия: длительность логики и рендера прошлого кадра */
  __lastUpdateMs = 0
  __lastRenderMs = 0
  hitMarkerT = 0
  hitDmgVal = 0
  hitKillFlag = false
  damageDirs: { dir: number; t: number }[] = []
  // v48: поле killFeedLocal не использовалось ни разу (килл-фид
  // живёт в сторе) — удалено

  // ---- v15 «ШТУРМ»: боевые тосты + ник игрока ----
  private playerNick = 'ВЫ'
  private lastKillT = -999
  private killChain = 0
  private headChain = 0
  private hitSeqVal = 0

  private effects!: EffectsSystem
  private composer: EffectComposer | null = null
  private bloomPass: UnrealBloomPass | null = null
  // ---- v83 «ПЕРСОНАЖ» + v84 «ТЕЛО И В ПЕРВОМ ЛИЦЕ» ----
  private playerChar: THREE.Group | null = null
  private playerCharAnim: SoldierAnim | null = null
  private playerCharW = ''
  private playerCharFireT = 0
  private playerCharSpeed = 0
  /** v84: меши головы тела (в FP скрыты — камера внутри черепа) */
  private playerCharHeads: THREE.Mesh[] = []
  /** v179 «КАМЕРЫ В ТРАНСПОРТЕ»: цикл [X] из ТРЁХ видов 3-го лица:
   *  tp — прежняя v164 «погоня» (за кормой по курсу, сглаженный
   *  yaw, взгляд вперёд — как просил юзер «оставь как прежде»);
   *  orbit — v177 свободная орбита мышью вокруг сиденья;
   *  free — ПОЛНОСТЬЮ свободная камера (как у персонажа в fp:
   *  свой pitch/yaw, никакого автоповорота, можно смотреть в
   *  любую сторону включая салон/колёса). fp — как было. */
  camMode: 'fp' | 'tp' | 'orbit' | 'free' = 'fp'
  private _tpFwd = new THREE.Vector3()
  private _tpRight = new THREE.Vector3()
  private _tpHead = new THREE.Vector3()
  private _tpDir = new THREE.Vector3()
  private _upV = new THREE.Vector3(0, 1, 0)
  /** v149 «ЗА РУЛЁМ [X]» (восстановлено в v157): сглаженный курс
   *  машины для камеры-погони */
  private _chaseYaw = 0
  // v83: прошлая позиция ног — фактическая скорость шага (наземное
  // движение двигает pos напрямую, player.vel на земле всегда 0)
  private _tpPrev = new THREE.Vector3(1e9, 0, 1e9)
  // v84: сглаженные ЛОКАЛЬНЫЕ компоненты скорости (вперёд+/вправо+)
  // — по ним выбираются позы «вбок/назад» (жалоба «вправо/влево/назад»)
  private _tpFwdSm = 0
  private _tpSideSm = 0
  /** v84: тик чередования обновления теней (30 Гц) */
  private _shadowTick = 0
  private particles: Particle[] = []
  private grenades: GrenadeEntity[] = []
  // v23 «ГОРН»: летящие ракеты РПГ-7
  private rockets: RocketEntity[] = []
  // v31 «ЗАСОВ»: летящие болты арбалета «ЕГЕРЬ»
  private bolts: BoltEntity[] = []
  // v61 «ЗАРНИЦА»: летящие сигнальные ракеты + горящие маяки
  // (public — HUD рисует их на миникарте, как свои мины)
  flares: FlareEntity[] = []
  // v61: вызывной (прицельный) аирдроп №2 — только по ракете игрока,
  // не чаще 1 раза за матч (квота хранится здесь, не в LootManager)
  private airdrop2: CargoFlyover61 | null = null
  // v61: ящик вызывного снабжения (живёт до вскрытия — параллельно
  // обычному this.airdrop; отдельное поле, чтобы не затирались)
  airdrop2box: Airdrop | null = null
  private flareAirdropUsed = false
  // v64 «ФАСАД»: таймштамп последнего щелчка сейфа (performance.now)
  private safeLastClick = 0
  // v65 «ВЫСОТКА»: стук ярусов лебёдки (этаж смены) и флаг «играла ли
  // нода гула» — чтобы запускать/глушить hoistRun по рёбрам переходов
  private hoistLastFloor = -99
  private hoistWasMoving = false
  // v37 «ЗАПАДНЯ»: поставленные мины (public — миникарта рисует маркеры)
  mines: MineEntity[] = []
  private mineCd = 0
  // v54: кулдаун метательных — удержание/автоповтор клавиши не должен
  // выбрасывать весь запас «кластером» (одна точка — стопка взрывов)
  private throwCd = 0
  /** v285: кулдаун переката лёжа (Space в prone), сек */
  private playerRollCd = 0
  /** v285: игрок был в воздухе (фронт отрыва → jumpUp) */
  private playerAirWas = false
  /** v285: направление убийцы игрока — клип смерти по направлению */
  private playerDeathFromYaw: number | undefined
  /** v288: игрок убит хедшотом — клип death_back_headshot при выстреле в спину */
  private playerDeathHeadshot = false
  /** v288: сколько секунд игрок лежит (для перехода proneBackStart) */
  private playerProneT = 0
  /** v285: игрок в воде (для выхода из swimToEdge-позы на суше) */
  private playerInWater = false
  /** v286: сглаженная скорость рысканья игрока (рад/с, +влево) —
   *  поворот лёжа (proneTurn/proneTurnR) и будущие lean-позы */
  private _playerTurnRate = 0
  /** v286: прошлое значение yaw игрока (для производной) */
  private _playerYawWas = 0
  /** v286: была ли стойка КОЛЕНО в прошлый кадр (фронт → клип входа) */
  private _playerKneelWas = false
  /** v286: была ли стойка ЛЁЖА в прошлый кадр (фронт снятия → выход) */
  private _playerProneWas = false
  // v54: финал без наблюдателя зафиксирован (блокирует повторный колбэк)
  private concluded = false
  mineBoomCount = 0 // для тестов: сколько мин сработало
  private sunLight!: THREE.DirectionalLight
  private ambientLight!: THREE.HemisphereLight
  /** v89: направленный свет вьюмодели (слой 1) — текстуры читаются */
  private vmSun!: THREE.DirectionalLight
  private zoneTickTimer = 0
  private airdropDone = false
  // v18 «БАРРАЖ»: транспортник над аирдропом + отложенный сброс
  private cargoPlane: CargoFlyover | null = null
  private pendingDrop: { x: number; z: number } | null = null
  private redBombTimer = 0
  // v18 «БАРРАЖ»: тряска камеры от взрывов + планирующие снаряды
  private shakeT = 0
  private shakeAmp = 0
  shakeCount = 0 // для тестов: сколько взрывов трясли камеру
  /** v58 «ДЕСАНТ»: таймер 4 р/с обновления громкости ветра */
  private windTickT = 0
  /** v206: тик и флаг узла листвы (звук леса) */
  private leafTickT = 0
  private leafOn = false
  /** v59: узел ветра запущен (wind() наслаивает петли — гейт) */
  private windOn = false
  // v49 «ВЕЕР»: «направление ветра» для флюгера метеостанции —
  // медленно блуждает (два синуса с разными периодами)
  private meteoWindDir = 0.7
  private disposed = false
  /** v51: render target IBL-окружения (PMREM) — диспозится в dispose() */
  private envRT: THREE.WebGLRenderTarget | null = null
  private planeJumped = false
  private lastHudSent = 0
  private playerChute!: THREE.Group
  /** v274: экипировка на костях тела (helm1..3 / vest1..3 → GLB-группа) */
  private playerGear = new Map<string, THREE.Group>()
  /** v275: разовая анимация тела (openDoor/pickUp/pushButton) —
   *  таймер до сброса (сек); клипы Sketchfab CC-BY */
  private playerOneShot: SoldierClipName | null = null
  private playerOneShotT = 0
  /** v276: игрок плывёт (вода глубже пояса) — для показа тела в FP */
  private playerSwimming = false

  /** v275: запустить разовую анимацию тела (дверь/подбор/кнопка) */
  private playOneShot(clip: SoldierClipName, holdSec: number) {
    const anim = this.playerCharAnim
    if (!anim || !anim.actions[clip]) return
    this.playerOneShot = clip
    this.playerOneShotT = holdSec
  }

  /** v274: показать экипировку по текущим уровням брони игрока
   *  (вызывается при подборе шлема/жилета и после загрузки моделей) */
  private updatePlayerGear() {
    const hl = this.player?.inv?.helmetLevel ?? 0
    const vl = this.player?.inv?.vestLevel ?? 0
    for (const [key, g] of this.playerGear) {
      g.visible =
        (key.startsWith('helm') && parseInt(key.slice(5), 10) === hl) ||
        (key.startsWith('vest') && parseInt(key.slice(4), 10) === vl)
    }
  }
  debugSkipRender = false // для тестов: считать логику без отрисовки

  // ---- ОПТИМИЗАЦИЯ: пул частиц (без аллокаций на каждый взрыв) ----
  private particlePool: Particle[] = []
  private poolGeos: THREE.SphereGeometry[] = []

  // ---- АДАПТИВНОЕ РАЗРЕШЕНИЕ: стабильный ФПС ----
  private basePixelRatio = 1
  /** v290 «ЛИМИТ FPS»: минимальный мс между кадрами (0 = нет) */
  fpsMinMs = 0   // v290: публичный — RAF GameShell читает для лимита FPS
  private renderScale = 1
  /** v212: имя GPU из UNMASKED_RENDERER_WEBGL — для HUD (v293: читает
   *  и панель сбоя движка в GameShell) */
  gpuInfo = ''
  private fpsAvg = 60
  private scaleTimer = 0
  /** v212: анти-пинг-понг — метка последней смены качества (мс) */
  private lastScaleChange = 0
  /** v212: копим доказательства устойчивого запаса FPS перед подъёмом */
  private upsReadyMs = 0
  /** v195: сколько ступеней теневой карты сброшено (2048→1536→1024)
   *  до снижения разрешения; телеметрия в HUD-стате */
  shadowDrops = 0
  private lootCullTimer = 0
  private frameTimes: number[] = []

  // ---- v198 «МУЛЬТИПЛЕЕР»: P2P-аватары удалённых игроков ----
  private netTimer = 0
  /** v199 «ИНТРО»: таймер кинематографичного облёта АН-2 (0-6с) */
  private introT = 99
  /** v199: показывать титул «СТАЛЬНОЙ РЕВЕРС» (первые кадры интро) */
  introTitle = false
  /** v199: вороны над лесом (кружат, машут крыльями процедурно) */
  private crows: { g: THREE.Group; cx: number; cz: number; alt: number; r: number; speed: number; phase: number }[] = []
  private crowPhase = 0
  /** v200: световые шахты в лесу (лучи сквозь крону) */
  /** v201: HQ-ветропарк (модель турбин с анимацией лопастей) */
  private windfarmHQ: WindfarmHQ | null = null
  private netAvatars = new Map<string, THREE.Group>()

  // ---- ПОГОДА: дождь + молнии (≈35% матчей) ----
  private weather!: WeatherSystem
  private rainStarted = false
  /** v168 «КАПЛИ НА СТЕКЛЕ»: план-ребёнок камеры (1-е лицо) —
   *  CanvasTexture с каплями/потёками; перерисовка ~20 Гц.
   *  v169: + ЗАПОТЕВАНИЕ (fog α по wetness, проявляется медленнее
   *  дождя). v171: дворники УБРАНЫ по решению игрока — стекло
   *  чистится само (высыхание) и мойкой.
   *  v170: + muds — коричневые кляксы грязи с грунтовки (не
   *  сползают; раньше смахивались дворниками, теперь тают сами) */
  private dropsOverlay: { mesh: THREE.Mesh; tex: THREE.CanvasTexture; cv: HTMLCanvasElement; drops: { x: number; y: number; r: number; vy: number; life: number }[]; t: number; k: number; muds: { x: number; y: number; r: number; life: number }[] } | null = null
  /** v76 «ЦИКЛОН»: прогресс суток 0..1 — БР: min(1,t/630);
   *  свободный мир: непрерывный круг DAY_LOOP (день→ночь→РАССВЕТ) */
  private _dayP = 0
  /** v76: базовые границы тумана (погода водит их каждый кадр) */
  private _fogBaseNear = 140
  private _fogBaseFar = 950
  /** v76 «ЦИКЛОН»: погодные множители света текущего кадра
   *  (для отладочных проб и согласования с внешним светом) */
  private _sunW = 1
  private _ambW = 1
  private ambientBase = 1
  /** v219: текущая амбиент-зона (для смены через 2с) */
  private _ambZone: '' | 'forest' | 'town' | 'industry' | 'water' = ''

  // ---- ДЫМОВЫЕ ГРАНАТЫ: активные завесы ----
  private smokeClouds: SmokeCloud[] = []

  // ---- v13 «ЗАРЯ»: ослепление игрока ----
  private playerFlashT = 0
  private playerFlashPower = 0

  // ---- ОГНЕННЫЕ ЗОНЫ (молотов): урон по времени ----
  private fireZones: FireZone[] = []

  // ---- РЕЖИМ НАБЛЮДАТЕЛЯ ПОСЛЕ СМЕРТИ ----
  spectating = false
  private spectateBot: Bot | null = null

  // ---- ОПТИМИЗАЦИЯ: предсозданные объекты кадра (без new в цикле) ----
  private _sunOff = new THREE.Vector3(80, 140, 60)
  // v85 «МЕРЦАЮТ»: постельный снап фрустума теней — базис света и
  // вспомогательные векторы (без аллокаций в кадре)
  private _snapDir = new THREE.Vector3()
  private _snapR = new THREE.Vector3()
  private _snapU = new THREE.Vector3()
  private _snapT = new THREE.Vector3()
  private _snapX = new THREE.Vector3(1, 0, 0)
  private _snapY = new THREE.Vector3(0, 1, 0)
  /** v85: размер текселя карты теней в мире (2*ext/mapSize) */
  private _shadowTexel = 0.1
  // v15 «ШТУРМ»: цвет молочной дымки (низ неба в туман)
  private _milkColor = new THREE.Color(0xc5ccd0)
  // v29 «ЗАКАТ»: направление на солнце (едет по небу весь матч)
  // и базовая интенсивность (после погодных множителей)
  private _sunDir = new THREE.Vector3()
  private _sunBase = 1
  private _vehWetApplied = -1   // v166: последняя применённая мокрость кузовов

  /** v173 «ФОТОРЕАЛ-СКАНЫ»: роща из Sketchfab-фотограмметрии
   *  (как на скринах игрока: тот же путь — Sketchfab CC-BY) за
   *  ЛУГОВЫМ: дубы-сканы, сосна, берёзы + АНИМИРОВАННЫЕ травы
   *  с его же скринов. ТЕСТ: решение за игроком. */
  /** v179 «ПОЛНАЯ ИНТЕГРАЦИЯ ПРИРОДЫ»: ВСЕ деревья/кусты острова —
   *  GLB-модели со скринов юзера. Точки рассадки собрал buildWorld
   *  (NATURE_SPOTS/BUSH_SPOTS — вся карта, дороги/города/площадки
   *  уже исключены), ставим InstancedMesh-пулами (1 draw call на
   *  вид) по СЭМПЛЕРУ ВИДИМОГО РЕЛЬЕФА meshHeight (фикс провалов
   *  до 2 м на склонах: сетка меша ~9 м расходится с функцией).
   *  Анимированные деревья (ветер) — геройскими рощами: центр
   *  Лугового + опушки; травы анимированные — у городов/дорог. */
  /** v239 «ЗИМА»: точка под крышей дома (следов и снежной вязкости
   *  внутри нет); поворот дома — через локальные координаты */
  private underRoof(x: number, y: number, z: number): boolean {
    for (const r of this._roofSpots) {
      const dx = x - r.x, dz = z - r.z
      if (Math.abs(dx) > r.w + r.d || Math.abs(dz) > r.w + r.d) continue
      const lx = dx * r.c - dz * r.s
      const lz = dx * r.s + dz * r.c
      if (Math.abs(lx) <= r.w && Math.abs(lz) <= r.d && y <= r.y1) return true
    }
    return false
  }

  private initNatureIsland(): void {
    // v249.3 ЛАЙТ-ЗОНД (#probe?lite=1 — только автотест, в игре флага
    // нет): кит природы (37 моделей, ~1.5 ГБ декодированных текстур)
    // не грузится — иначе headless-рендер в песочнице 4 ГБ падает по
    // OOM раньше, чем соберётся паспорт расстановки. Вороны — пустые
    // (update их перебирает без проверки на null)
    if (probeLite()) { this.crows = []; return }
    // v193 ФИКС «СВАП ЖДАЛ ВЕСЬ КИТ»: регистрация onNatureP0 была
    // ВНУТРИ loadNatureKit().then(...) — .then резолвится после ВСЕХ
    // 37 моделей (герои 792К трис парсятся минутами; на headless до
    // дедлайна 15 мин), и свап откладывался на всё это время — юзер
    // видел «старые» примитивы. Регистрируем СНАРУЖИ: P0 готов
    // (первые 9 моделей кита) → свап немедленно; остальной кит
    // (герои/декор) грузится в фоне и доезжает позже.
    const rand = this.rand
    const meshY = this.world.meshHeight
    const hi2 = this.settings.quality !== 'low'
    // ---- 1. ЛЕС ПО ВСЕМУ ОСТРОВУ (статика, InstancedMesh) ----
    // v193 «КАЧЕСТВО ВЕЗДЕ + БЫСТРЫЙ СВАП» (юзер: «ничего не
    // изменилось, старые нужно заменить, не знаю в чём дело»).
    // Причин было ТРИ: (1) лайв не обновлялся — стейдж/.next
    // стёрлись при рецикле сэндбокса, деплой падал (401);
    // (2) свап v192 ждал ВЕСЬ кит из 37 моделей (герои 792К трис
    // парсятся минутами) — теперь срабатывает по P0-готовности
    // (первые 9 моделей кита, секунды после старта);
    // (3) масс-лес ставился сверхлёгкими lod2 (673-1600 трис,
    // «конусы») — теперь на hi2/ultra ВЕСЬ масс-лес идёт
    // ДЕТАЛЬНЫМИ сканами (pine_lod 7К / oak_group_lod 3.9К /
    // birch_lod 5.2К), lod2 — только fallback; 'low' — прежний
    // микс (мобильный бюджет вершин). Свап: ГЛБ встал на ≥50%
    // точек → примитивы procforest убираются; коллайдеры не
    // дублируем (procforest уже поставил их по тем же точкам,
    // ГЛБ встаёт ровно на места примитивов). Ячеистая видимость
    // режет дальние ячейки: деревья до 700 м, трава/кусты 170 м.
    // v217 «УДАЛИ ВСЕ ДЕРЕВЬЯ БУКВАЛЬНО» (репорт: «удали все
    // деревья с игры буквально я не знаю что это и почему у нас
    // каждый раз выходит ошибка с деревьями, но эти ошибки стоили
    // нам много времени»): масс-лес (свап v193/v205) — УДАЛЁН
    // ПОЛНОСТЬЮ: ни одной посадки деревьев не выполняется, свап
    // примитивов не нужен (их больше нет), onNatureP0-хук пуст.
    // Кусты/трава/папоротники/камни/грибы — остаются (не деревья).
    // v244: зимой в кит входят и новогодние ёлки (fir_pack/xmas_tree)
    loadNatureKit(this.winterMode).then(ok => {
      if (!ok || this.disposed) return
      const ultra = this.settings.quality === 'ultra'
      // v217: деревья-ГЕРОИ (дубы/сосны/рощи/великаны/изгибы) —
      // УДАЛЕНЫ вместе с масс-лесом: ни одного дерева на острове.
      // ---- 3. КУСТЫ ПО ВСЕМУ ОСТРОВУ (v186: кустов ×3 от v185;
      // масса — bush_lod3 2.3К трис, каждый 12-й детальный bush_lod2
      // 17.6К, каждый ~60-й — полный куст-скан 135К, герой) ----
      // v248: папоротники СНЯТЫ (юзер: «никогда не видел в этой
      // игре») — подлесок снова кусты трёх LOD-уровней; зимний
      // вариант ёлки-героя fir_ph добавлен в initNatureIsland
      let bushes = 0
      let bushI = 0
      for (const sp of BUSH_SPOTS) {
        const y = meshY(sp.x, sp.z)
        if (!isFinite(y)) continue
        const m = bushI++
        // v268 ОПТИМИЗАЦИЯ GPU-BOUND: доля героя-скана 135К трис
        // 1/60 → 1/240 (в ultra было 93 героя = 12.6М трис в пулах
        // — куст-герой зрительно отличим от lod3 2.3К только
        // ближе ~5 м, а в кадр ячейками попадали и 140-метровые);
        // lod2 17.5К: 1/12 → 1/36. Экономия пула: ~20М трис
        // v290 «КАЧЕСТВО МОДЕЛЕЙ»: decimated — только lod3 (2.3К),
        // герои-сканы 135К и lod2 17.6К не рассаживаются вовсе
        const decim = this.settings.modelQuality === 'decimated'
        const key = decim ? 'bush_lod3'
          : m % 240 === 0 ? 'bush' : m % 36 === 0 ? 'bush_lod2' : 'bush_lod3'
        if (placeNatureInstanced(this.scene, key, sp.x, sp.z, y, 1.1 + rand() * 0.9, 0.08)) bushes++
      }
      // ---- 3b. v198: КАМНИ-СКАНЫ 4K — герои у лесных троп ----
      // (rock_sf_mossy/park/forest 55-67К трис: не для массы — по
      // 2-3 на окрестность, рядом с густым лесом; вращение/масштаб
      // рандомные, чтобы не читалось «штамповкой»)
      let sfRocks = 0
      // v290: decimated — камни-сканы 55-67К не ставим (lod-камни world.ts остаются)
      if (this.settings.modelQuality !== 'decimated') {
        const ROCKS = ['rock_sf_mossy', 'rock_sf_park'] as const  // v217: rock_sf_forest снят — «лесных» камней без леса нет
        // точки: треть кустовых с густым лесом (s>1 — плотные
        // заросли), не подряд — каждая 137-я
        let ri = 0
        for (const sp of BUSH_SPOTS) {
          if (sp.s < 1.05) continue
          if (ri++ % 137 !== 0) continue
          const rk = ROCKS[ri % ROCKS.length]
          const y = meshY(sp.x, sp.z)
          if (!isFinite(y)) continue
          if (placeNatureInstanced(this.scene, rk, sp.x, sp.z, y, 1.2 + rand() * 1.6, 0.45)) sfRocks++
          if (sfRocks >= 24) break
        }
      }
      // ---- 3b-SF. v249 «ПРИРОДА ПОЛЬЗОВАТЕЛЯ»: пень-герой (7.1),
      // валежник (8.1), мшистый валун у воды (9.1) ----
      // пень — у каждой 89-й лесной точки (зимний скан, герои);
      // валежник — у каждой 53-й, лежит плашмя (rotation.y рандом);
      // мох-валун — у воды: высота рельефа < 3 м (берега/ручьи)
      {
        let stumps = 0, fallen = 0, mossrocks = 0, saplings = 0
        let si = 0
        for (const sp of NATURE_SPOTS) {
          const y = meshY(sp.x, sp.z)
          if (!isFinite(y)) continue
          const i = si++
          // v251: ПНИ и ВАЛЕЖНИК СНЯТЫ (скрин юзера 1: «мёртвые деревья/
          // столбы» на горе = dead_branch + пни + лежащие стволы; леса
          // на острове нет с v217 — остатки деревьев вводят в заблуждение)
          if (false && i % 89 === 0 && stumps < 18) {
            if (placeNatureInstanced(this.scene, 'stump_sf', sp.x, sp.z, y, 0.7 + rand() * 0.5, 0.05)) stumps++
          } else if (false && i % 53 === 2 && fallen < 30) {
            if (placeNatureInstanced(this.scene, 'fallen_sf', sp.x, sp.z, y, 3.5 + rand() * 2.5, 0.04)) fallen++
          } else if (i % 211 === 5 && mossrocks < 10 && y < 3) {
            if (placeNatureInstanced(this.scene, 'mossrock_sf', sp.x, sp.z, y, 1.5 + rand() * 1.4, 0.4)) mossrocks++
          } else if (this.winterMode && i % 71 === 3 && saplings < 40) {
            // v282: сосёнки-сеянцы (pine_sapling_small PH CC0, репорт
            // «эти я не видел») — молодая поросль у опушек масс-леса.
            // v289: ТОЛЬКО ЗИМОЙ (репорт юзера «деревья надо было в
            // зимний режим»): летом на острове деревьев нет (v217),
            // хвойная молодь — зимний элемент вместе с ёлками
            if (placeNatureInstanced(this.scene, 'sapling_sf', sp.x, sp.z, y, 0.9 + rand() * 0.8, 0.02)) saplings++
          }
        }
        console.log('[nature] v282 SF-декор: пней', stumps, '| валежника', fallen, '| мох-валунов', mossrocks, '| сосёнок', saplings)
      }
      // ---- 3c. v199: ГРИБЫ — лесной ярус у деревьев ----
      // (mushroom 2K PBR 672 трис: семейки по 2-4 у каждого 23-го
      // лесного спота — в тени деревьев, читается «старый лес»)
      let shrooms = 0
      {
        let mi = 0
        for (const sp of NATURE_SPOTS) {
          if (mi++ % 23 !== 0) continue
          const y = meshY(sp.x, sp.z)
          if (!isFinite(y)) continue
          const family = 2 + Math.floor(rand() * 3)   // 2-4 гриба
          for (let f = 0; f < family; f++) {
            const a = rand() * Math.PI * 2, rr = 1.5 + rand() * 3.5
            const gx = sp.x + Math.cos(a) * rr, gz = sp.z + Math.sin(a) * rr
            const gy = meshY(gx, gz)
            if (!isFinite(gy)) continue
            if (placeNatureInstanced(this.scene, 'mushroom', gx, gz, gy, 0.16 + rand() * 0.22, 0.02)) shrooms++
          }
          if (shrooms >= 320) break
        }
        console.log('[nature] v199 грибы:', shrooms)
      }
      // ---- 3d. v199 ВОРОНЫ — СНЯТЫ v276: «crow» НЕТ в ките природы
      // (buildNatureInstance('crow') всегда возвращал null — 0 птиц,
      // код-зомби). Живые птицы теперь ТОЛЬКО BirdSystem (birds.ts,
      // процедурные чайки/вороны с машущими крыльями) — включая
      // новую стаю над ВЕТРОПАРКОМ (репорт: «что за объекты в небе»)
      // ---- 4/4b. АНИМ-ДЕРЕВЬЯ: УДАЛЕНЫ ОКОНЧАТЕЛЬНО v216 ----
      // Репорт+скрин: «и снова эти летающие объекты или бумаги
      // удали их». VLM-разбор скрина (гроза, Луговое): кроны
      // аним-деревьев «срывает бурей» — рваные серо-зелёные лоскуты
      // в 1-3 м от камеры, 25-30% кадра, изнанка листьев белёсая
      // («бумажная» сторона). Это ровно тот дефект, по которому их
      // удалял v212; возврат v215 по «скачай все» оказался ошибкой.
      // Сняты из кита (не грузятся) и из рассадки (здесь).
      // ---- 5. АНИМИРОВАННАЯ ТРАВА у городов (со скринов юзера) ----
      // пучки у жилых кварталов: живая трава видна там, где игрок
      // ходит чаще всего; 12 микшеров на город — по бюджету CPU
      let grass = 0
      for (const t of this.world.towns) {
        if (t.kind !== 'village' && t.kind !== 'town' && t.kind !== 'sanatorium') continue
        for (let i = 0; i < 8; i++) {
          const a = rand() * Math.PI * 2, rr = t.radius * (0.4 + rand() * 0.55)
          const x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr
          const y = meshY(x, z)
          if (!isFinite(y)) continue
          const g = buildNatureInstance(i % 2 ? 'grass_anim' : 'grass_yard', 0.45 + rand() * 0.35)
          if (!g) continue
          g.position.set(x, y - 0.04, z)
          this.scene.add(g)
          grass++
        }
      }
      // ---- 5b. v183: СТАТИЧНАЯ ТРАВА-GLB по всему острову ----
      // (заменяет процедурные конусы world.ts; v188 — grass_lod
      // 775 трис вместо grass_yard 5173: 10К пучков было 51.6М трис,
      // теперь 7.7М; + ячейки видимости 170 м — взгляд вниз больше
      // не тянет вершины всего острова)
      {
        let staticGrass = 0
        // v284 «ГУСТО ПО МЕСТУ, НЕ КУЧКАМИ» (репорт юзера: «я не
        // хотел разбросать по карте по кускам — хотел густую траву
        // в зависимости от места, и модели травы не должны быть
        // кучками»). Переделка МИКСА v283:
        //  1) grass_chunks (дёрн-«плита») ПОЛНОСТЬЮ УБРАН из
        //     рассадки — именно он читался «куском». grass_lod
        //     (пучок) + grass_dry (сухой пучок) — остаются;
        //     сам grass_chunks остаётся в каталоге кита (текстуры
        //     чинит spec-gloss-плагин v284, но рассаживаем только
        //     пучки, как просил юзер).
        //  2) ГУСТОТА ПО МЕСТУ — кластерная: каждая «хорошая» точка
        //     (высота 2.5..20 м, не вода, не город) с вероятностью
        //     0.35 даёт КЛАСТЕР из 6-14 пучков в радиусе 2.5-5 м
        //     (равномерно-случайно — это заросль, а не «дёрн»);
        //     сухие возвышенности (y>14) — кластеры реже (0.15) и
        //     трава там grass_dry (жёлтая степная). Остальные точки
        //     — одиночный пучок (связность покрытия между
        //     кластерами). Масштаб пучков 0.25-0.6 (мельче = гуще
        //     на вид, у v283 «кочки» были 0.55-1.0).
        //  3) Бюджет инстансов: сетка world.ts 9 м даёт ~10К точек,
        //     после фильтров (вода/города) ~3.8К «хороших» →
        //     3.8К одиночных + ~1.1К кластеров × ~10 = ~15К
        //     инстансов (замер v284: 15021) — не выше ×2 от v283
        //     (10 032), потолок 26 000 соблюдён с запасом.
        // Фильтры — как у tryPlace ниже: вода (isWater), города
        // (towns, радиус+12 м); дороги уже отфильтровала сетка
        // GRASS_SPOTS в world.ts (onAnyRoad pad 8.5).
        let dryClusters = 0, greenClusters = 0   // v289: + meadows/forestEdges
        let meadows = 0, forestEdges = 0
        // v289 «ЛУГА»: ближайшие лесные точки (NATURE_SPOTS) — для
        // зон «опушка»: без сетки кубики дорого, берём грубую
        // пространственную сетку 40 м (собираем ОДИН проход)
        const forestGrid = new Map<string, number>()
        for (const ns of NATURE_SPOTS) {
          const k = Math.floor(ns.x / 40) + ':' + Math.floor(ns.z / 40)
          forestGrid.set(k, (forestGrid.get(k) ?? 0) + 1)
        }
        for (const sp of GRASS_SPOTS) {
          const y = meshY(sp.x, sp.z)
          if (!isFinite(y)) continue
          // вода/города — как в соседнем tryPlace (рассадка рельефа)
          if (isWater(sp.x, sp.z)) continue
          let inTown = false
          for (const t of this.world.towns) {
            if (Math.hypot(sp.x - t.x, sp.z - t.z) < t.radius + 12) { inTown = true; break }
          }
          if (inTown) continue
          // благоприятная высота для живой травы — 2.5..20 м
          const lush = y >= 2.5 && y <= 20
          const dry = y > 14
          // v288 «ГУСТО + ИНДИВИДУАЛЬНО» (ТЗ юзера: «заполняем
          // большой квадрат маленькими — ГУСТО; трава не должна
          // быть копией: одна больше, другая меньше, не шахматы»).
          // 4 принципа:
          //  1) ГУСТО: кластер 10-22 пучка на 2.2-4.5 м — почти
          //     сплошной ковёр у «хороших» точек (v284: 6-14 было);
          //     связные одиночки между кластерами остаются;
          //  2) МИКС МОДЕЛЕЙ: каждая точка берёт 2-3 вида из
          //     grass_lod/grass_ph/grass_dry (в зелёной зоне) —
          //     не «одна модель на весь остров» (v284 брал один
          //     ключ на кластер); сухие зоны — grass_dry + lod;
          //  3) ИНДИВИДУАЛЬНЫЙ МАСШТАБ: высота 0.22-0.72 —
          //     укороченные (0.22-0.3, молодь/вытоптано) и крупные
          //     (0.55-0.72, буйные) в ОДНОМ кластере; распределение
          //     НЕ равномерное (rand^0.7 смещает к средним, но
          //     края есть всегда);
          //  4) НЕ ШАХМАТЫ: позиция — голубой шум (poisson-подобно:
          //     r = R·sqrt(rand) уже не сетка), ротация случайна
          //     (в placeNatureInstanced), плюс ДЖИТТЕР высоты
          //     посадки ±0.03 и ЛЁГКИЙ наклон не нужен (инстансы
          //     вертикальны — наклон дал бы «уплывшие» пучки).
          // Бюджет: ~3.8К «хороших» точек × (1 одиночка + 45%·16)
          // ≈ 25-26К инстансов — потолок 26К соблюдён (замер ниже)
          // v288: grass_dry УДАЛЁН из микса — его текстура
          // однотонная заглушка (172,136,105 без деталей, RGB без
          // альфы) + битая развёртка UV 65535 → сухая трава была
          // «белыми/бумажными» пластинами (репорт юзера). Сухие
          // зоны — те же детальные модели, что и зелёные
          const GREEN_MIX = ['grass_lod', 'grass_ph', 'grass_lod', 'grass_ph'] as const
          const DRY_MIX = ['grass_lod', 'grass_ph'] as const
          // выбор вида с АНТИ-ПОВТОРОМ: не тот же, что предыдущий
          // (в кластере соседние пучки всегда разные модели)
          const pickMix = (mix: readonly string[], prev: string): string => {
            const pool = mix.filter(k2 => k2 !== prev)
            return pool[Math.floor(rand() * pool.length)]
          }
          // индивидуальная высота: НЕ равномерка — бимодаль к средним
          // с гарантией краёв (каждый 5-й — карлик/великан)
          const pickH = (): number => {
            if (rand() < 0.2) return 0.22 + rand() * 0.09      // карлики 20%
            if (rand() < 0.2) return 0.58 + rand() * 0.14      // буйные 16%
            return 0.31 + rand() * 0.26                        // средние 64%
          }
          // v289 «ЛУГА, НЕ ОСТРОВКИ» (репорт юзера: «трава разбросана,
          // сделай как в реале как луга — в каждом месте, зависимость
          // от места»). Вместо «кластер у 45% точек + пусто между»:
          // КАЖДЫЙ спот сетки 9 м получает пучки В ТОЧКЕ и вокруг
          // (r ≤ 3.2 м) — сплошной луг; густота зависит от МЕСТА:
          //   луг (низина 2.5-14 м, не у леса) — 3-4 пучка
          //   опушка/лес (лесных точек рядом ≥3) — 2-3 пучка,
          //     трава выше (конкуренция за свет — тянется вверх)
          //   поле/сухой склон (>14 м) — 1-2 пучка, ниже
          //   берег (2.5-4 м) — 2 пучка
          const nearForest = (forestGrid.get(Math.floor(sp.x / 40) + ':' + Math.floor(sp.z / 40)) ?? 0) >= 3
          const meadow = lush && !dry && !nearForest
          const shore = y < 4
          const baseH = meadow ? 0.34 : nearForest ? 0.42 : 0.3
          const nTufts = dry ? 2 + Math.floor(rand() * 2)
            : nearForest ? 3 + Math.floor(rand() * 3)
            : meadow ? 6 + Math.floor(rand() * 2)
            : shore ? 4 : lush ? 3 : 0
          if (nTufts <= 0) continue
          if (meadow) meadows++
          else if (nearForest) forestEdges++
          else if (dry) dryClusters++
          else greenClusters++
          const mix = GREEN_MIX
          let prevK = ''
          // первый пучок — точно в точке сетки (равномерность луга),
          // размер — индивидуальный вокруг базового зоны
          const sink0 = 0.02 + rand() * 0.05
          const h0 = rand() < 0.16 ? baseH * 0.55 : rand() < 0.2 ? baseH * 1.5 : baseH * (0.85 + rand() * 0.35)
          if (placeNatureInstanced(this.scene, pickMix(mix, prevK), sp.x, sp.z, y, h0, sink0)) staticGrass++
          // остальные — вокруг, равномерно по кругу (НЕ шахматы)
          for (let k = 1; k < nTufts; k++) {
            const a = rand() * Math.PI * 2
            const rr = Math.sqrt(rand()) * 4.2              // до 4.2 м — ковёр без дыр между спотами
            const gx = sp.x + Math.cos(a) * rr, gz = sp.z + Math.sin(a) * rr
            const gy = meshY(gx, gz)
            if (!isFinite(gy)) continue
            if (isWater(gx, gz)) continue                    // у кромки воды
            // вид — из микса, сосед — ДРУГАЯ модель (анти-повтор)
            const key = pickMix(mix, prevK)
            prevK = key
            const hh = rand() < 0.16 ? baseH * 0.55 : rand() < 0.2 ? baseH * 1.5 : baseH * (0.85 + rand() * 0.35)
            const sink2 = 0.02 + rand() * 0.05
            if (placeNatureInstanced(this.scene, key, gx, gz, gy, hh, sink2)) staticGrass++
          }
        }
        grass += staticGrass
        console.log('[nature] v289 трава ЛУГА:', staticGrass, 'пучков (луга:', meadows, '/ опушки:', forestEdges, '/ поля:', greenClusters, '/ сухие:', dryClusters, '; сплошное покрытие сетки 9м, микс lod+ph)')
      }
      // ---- 5c. v217: шхера «Беляк» — сосны УДАЛЕНЫ (репорт
      // «удали все деревья буквально»): на шхере только камни
      // ---- 6. v180 «РЕАЛИЗМ»: камни/пни/ветки (Poly Haven CC0) ----
      // валуны — у БЕРЕГА и на СКЛОНАХ (там им место в природе),
      // пни — в лесу (у NATURE_SPOTS, как остатки деревьев),
      // россыпь камней и сухие ветки — по всему острову редко
      {
        let placed6 = 0
        // валуны: случайные точки с фильтром воды (высота 2.5..6 м —
        // кромка берега по карте высот); дороги/здания не трогаем:
        // коллайдеров у декора нет, а стоит он по кромке воды
        const tryPlace = (key: string, hMin: number, hMax: number, size0: number, size1: number, tries: number, nearShore = false) => {
          let n = 0
          for (let i = 0; i < tries; i++) {
            const x = (rand() - 0.5) * MAP_SIZE * 0.9
            const z = (rand() - 0.5) * MAP_SIZE * 0.9
            const h = meshY(x, z)
            if (!isFinite(h) || h < hMin || h > hMax) continue
            if (isWater(x, z)) continue
            if (nearShore) {
              // «у берега» — высота 2.5..6 м (кромка воды по карте высот)
              if (h < 2.5 || h > 6) continue
            }
            // города/дороги отсекаем по деревням (towns) — их центры
            // известны; 12 м запас от края застройки
            let inTown = false
            for (const t of this.world.towns) {
              if (Math.hypot(x - t.x, z - t.z) < t.radius + 12) { inTown = true; break }
            }
            if (inTown) continue
            if (placeNatureInstanced(this.scene, key, x, z, h - 0.15, size0 + rand() * (size1 - size0), 0.05)) n++
          }
          return n
        }
        // v185 «НА ВСЮ КАРТУ + ФПС»: валуны/камни — МАССОВО на лёгких
        // децимациях (rock_*_lod / stones_lod 15-23К), каждый 6-й —
        // полный скан как герой; счёт попыток ~×3 против v180
        placed6 += tryPlace('rock_moss_lod', 2, 30, 0.8, 2.2, ultra ? 40 : hi2 ? 26 : 14, true)
        placed6 += tryPlace('rock_moss2_lod', 2, 30, 0.8, 2.0, ultra ? 34 : hi2 ? 22 : 12, true)
        placed6 += tryPlace('stones_lod', 2.5, 26, 0.5, 1.2, ultra ? 44 : hi2 ? 28 : 14)
        placed6 += tryPlace('rock_moss', 2, 30, 0.9, 2.4, ultra ? 8 : hi2 ? 5 : 3, true)
        placed6 += tryPlace('rock_moss2', 2, 30, 0.9, 2.2, ultra ? 6 : hi2 ? 4 : 2, true)
        placed6 += tryPlace('stones', 2.5, 26, 0.55, 1.3, ultra ? 8 : hi2 ? 5 : 3)
        // пни — у деревьев (лес): берём случайные NATURE_SPOTS и
        // отступаем 2-4 м, чтобы не совпадать со стволом;
        // v217: ПНЕЙ НЕТ — пни были «остатками деревьев леса»
        // (репорт: «удали все деревья буквально»); леса нет —
        // пни не оставляем, чтобы не напоминали о деревьях.
        // v251: СУХИЕ ВЕТКИ СНЯТЫ — по скрину юзера 1 гора была усыпана
        // «мёртвыми деревьями/столбами» (dead_branch 2.4 м выглядит
        // как сухостой); на острове без леса они не нужны
        // const branches = tryPlace('dead_branch', 2.5, 24, 0.8, 1.6, ultra ? 28 : hi2 ? 18 : 10)
        const branches = 0
        console.log('[nature] v251 рельеф-декор:', placed6, 'валунов/камней,', branches, 'веток (сухостой снят: v251)')
      }
      // v191: коллайдеры стволов у дорог ставит процедурный слой
      // (buildProceduralForest → addCollidersToGrid внутри procforest.ts)
      // — всегда ровно под поставленным деревом, «капсул Unity» нет
      console.log('[nature] v217 ДЕРЕВЬЕВ НЕТ (все удалены):', bushes, 'кустов,', grass, 'аним-трав |',
        'пулы:', JSON.stringify(natureInstCounts()),
        '| ячеек-мешей:', natureCellMeshes(), '(кусты/трава без деревьев)')
      // v244 «НОВОГОДНИЕ ЁЛКИ»: площади городов + рощицы (только зима)
      if (this.winterMode) this.placeXmasTrees()
    }).catch(() => { /* природа необязательна */ })
  }

  /** v244 «НОВОГОДНИЕ ЁЛКИ» (репорт: «ёлки номер 1 и 7 … скачай не
   *  все ёлки и наряди их»): 1) ЁЛКА-ГЕРОЙ — скан «XMas Tree» (anybody,
   *  CC-BY-4.0; гирлянда, шары, звезда и подарки уже в модели, 477К
   *  трис) — по одной на главную площадь каждого города (на «low» —
   *  только Луговое и Приморск, прочие площадки — наряженная
   *  пихта); 2) РОЩИЦЫ — объёмные пихты
   *  пака «Realistic fir trees pack» (LOLIPOP, CC-BY-4.0; LOD0,
   *  плоских «билбордов» из пака нет) группами по 4-7 у площадей и
   *  достопримечательностей, украшены генератором xmas.ts (гирлянда по
   *  реальной оболочке кроны, шары, звезда, отсвет на снегу).
   *  Точка посадки — только СВОБОДНАЯ: земля есть и ровная, не вода,
   *  не дом, не дорога, не чужой коллайдер; у ствола — коллайдер.
   *  Возле ёлок-героев Лугового и Приморска — снеговики (в v243 их
   *  точки этих двух городов стояли у Центрального — координаты
   *  были «от нуля карты», а не от центра города). */
  private placeXmasTrees(): void {
    const decor = this.xmasDecor
    if (!decor) return
    const q = this.settings.quality
    const heroMax = q === 'ultra' ? 8 : q === 'high' ? 6 : 2   // «low»: Луговое (высадка) и Приморск
    const meshY = this.world.meshHeight
    const rand = this.rand
    const placed: { x: number; z: number; r: number }[] = []
    const cols: Parameters<typeof addCollidersToGrid>[0] = []

    /** свободна ли точка (возвращает высоту земли или null) */
    const freeSpot = (x: number, z: number): number | null => {
      const y = meshY(x, z)
      if (!isFinite(y) || isWater(x, z)) return null
      if (this.underRoof(x, -1e9, z)) return null
      // склон: сумма перепадов высот в пятне ±2 м
      const slope = Math.abs(meshY(x + 2, z) - y) + Math.abs(meshY(x - 2, z) - y)
        + Math.abs(meshY(x, z + 2) - y) + Math.abs(meshY(x, z - 2) - y)
      if (!(slope <= 1.6)) return null
      for (const rd of ROAD_AXES) {
        if (distToSeg2D(x, z, rd.ax, rd.az, rd.bx, rd.bz) < rd.hw + 2.5) return null
      }
      // чужие коллайдеры (заборы, ящики, машины, снеговики) — не ближе 1.3 м
      for (const c of collidersNear(x, z)) {
        if (c.bump) continue
        if (c.y0 > y + 3 || c.y1 < y + 0.2) continue
        if (c.kind === 'box') {
          const dx = Math.max(Math.abs(x - c.cx) - (c.hx ?? 0), 0)
          const dz = Math.max(Math.abs(z - c.cz) - (c.hz ?? 0), 0)
          if (Math.hypot(dx, dz) < 1.3) return null
        } else if (Math.hypot(x - c.cx, z - c.cz) < (c.r ?? 0.5) + 1.3) return null
      }
      // не на точке высадки игрока и не в кроне уже посаженной ёлки
      if (this.freeSpawn && Math.hypot(x - this.freeSpawn.x, z - this.freeSpawn.z) < 4) return null
      for (const p of placed) {
        if (Math.hypot(x - p.x, z - p.z) < p.r + 1.2) return null
      }
      return y
    }

    /** посадить пихту вида kind высотой h и украсить её */
    const plantFir = (kind: FirKind, x: number, z: number, h: number, seed: number): boolean => {
      const y = freeSpot(x, z)
      if (y === null) return false
      const yaw = rand() * Math.PI * 2
      if (!placeNatureInstanced(this.scene, kind, x, z, y, h, 0.12, yaw)) return false
      placed.push({ x, z, r: natureRadius(kind, h) })
      decor.add(kind, x, y - 0.12, z, h, yaw, seed, natureProfile(kind))
      cols.push({ kind: 'cylinder', cx: x, cz: z, y0: y - 0.5, y1: y + h * 0.6, r: 0.12 + h * 0.022 })
      this.xmasTrees.push({ kind, x, y, z, h })
      return true
    }

    /** самое открытое место вокруг (cx, cz) — «площадь»: максимум
     *  расстояния до ближайшего дома, при равенстве — ближе к центру */
    const findSquare = (cx: number, cz: number, radius: number): { x: number; z: number } | null => {
      let best: { x: number; z: number; d: number } | null = null
      for (let ring = 1; ring <= 7; ring++) {
        const dist = radius * ring / 7
        for (let a = 0; a < 24; a++) {
          const ang = (a + (ring % 2) * 0.5) / 24 * Math.PI * 2
          const x = cx + Math.cos(ang) * dist
          const z = cz + Math.sin(ang) * dist
          if (freeSpot(x, z) === null) continue
          let clear = 60
          for (const t of this.world.towns) {
            if (Math.hypot(x - t.x, z - t.z) > t.radius + 20) continue
            for (const b of t.buildings) {
              const dx = x - b.cx, dz = z - b.cz
              const c = Math.cos(-b.rot), s = Math.sin(-b.rot)
              const ex = Math.abs(dx * c - dz * s) - b.w / 2
              const ez = Math.abs(dx * s + dz * c) - b.d / 2
              clear = Math.min(clear, Math.hypot(Math.max(ex, 0), Math.max(ez, 0)))
            }
          }
          const d = clear * 10 - dist
          if (!best || d > best.d) best = { x, z, d }
        }
      }
      return best ? { x: best.x, z: best.z } : null
    }

    // ---- 1. ЁЛКИ-ГЕРОИ: площади ----
    // города — по центрам из TOWNS_LAYOUT; парк и санаторий — точками
    const HERO: { name: string; x: number; z: number; radius: number; snowmen: boolean }[] = []
    for (const name of ['ЛУГОВОЕ', 'ПРИМОРСК', 'ЦЕНТРАЛЬНЫЙ', 'КАМЕНКА', 'ЖЕЛЕЗНОГОРСК', 'ДУБКИ']) {
      const t = this.world.towns.find(tw => tw.name === name)
      if (t) HERO.push({ name, x: t.x, z: t.z, radius: t.radius, snowmen: name === 'ЛУГОВОЕ' || name === 'ПРИМОРСК' })
    }
    HERO.push({ name: 'ПАРК «ЛУЧ»', x: PARK.x, z: PARK.z, radius: 46, snowmen: false })
    HERO.push({ name: 'САНАТОРИЙ', x: 160, z: 195, radius: 34, snowmen: false })
    let heroes = 0, firs = 0, snowmen = 0
    for (const [i, a] of HERO.entries()) {
      const spot = findSquare(a.x, a.z, a.radius)
      if (!spot) continue
      const hero = heroes < heroMax
      // v246 «ЁЛКИ ПИКСЕЛЬНЫЕ»: нарядная ёлка-скан «XMas Tree» несёт
      // текстуру 128×128 (у исходника другой и нет) — вблизи она
      // мылила. ГЕРОЙ площадей теперь ДЕТАЛЬНАЯ ПИХТА fir_large
      // (хвоя 2048², атлас 4096); нарядная ёлка остаётся ТОЛЬКО на
      // двух главных площадях (Луговое/Приморск, туда же снеговики) —
      // там она «работает» гирляндой издалека
      const useDecorTree = hero && (a.name === 'ЛУГОВОЕ' || a.name === 'ПРИМОРСК')
      const kind: FirKind = 'fir_large'
      const h = useDecorTree ? 5.4 : hero ? 8.0 : 7.2
      const yaw = rand() * Math.PI * 2
      const y = meshY(spot.x, spot.z)
      if (useDecorTree) {
        if (!placeNatureInstanced(this.scene, 'xmas_tree', spot.x, spot.z, y, h, 0.06, yaw)) continue
        heroes++
        decor.addPool(spot.x, y - 0.06, spot.z, 2.6, i * 3.7, [1.0, 0.8, 0.45])
      } else {
        if (!placeNatureInstanced(this.scene, kind, spot.x, spot.z, y, h, 0.12, yaw)) continue
        decor.add(kind, spot.x, y - 0.12, spot.z, h, yaw, i * 3.7, natureProfile(kind))
        if (hero) heroes++; else firs++
      }
      placed.push({ x: spot.x, z: spot.z, r: 2.2 })
      cols.push({ kind: 'cylinder', cx: spot.x, cz: spot.z, y0: y - 0.5, y1: y + h * 0.6, r: 0.22 })
      this.xmasTrees.push({ kind, x: spot.x, y, z: spot.z, h })
      // снеговики у ёлки (Луговое/Приморск): тройка на свободных местах
      if (a.snowmen && this.snowmen) {
        for (const [k, scale] of [1.15, 0.8, 0.55].entries()) {
          for (let t = 0; t < 24; t++) {
            const ang = (k * 2.1 + t * 0.618) % (Math.PI * 2)
            const dist = 4.2 + (t % 5) * 1.1
            const sx = spot.x + Math.cos(ang) * dist, sz = spot.z + Math.sin(ang) * dist
            const sy = freeSpot(sx, sz)
            if (sy === null) continue
            this.snowmen.spawn(sx, sz, scale, sy)
            placed.push({ x: sx, z: sz, r: 0.6 })
            snowmen++
            break
          }
        }
      }
    }

    // ---- 2. РОЩИЦЫ у площадей и достопримечательностей ----
    const GROVES: [number, number, number, number][] = [
      // [x, z, радиус, число пихт]
      ...HERO.map(a => [a.x, a.z, a.radius, 5] as [number, number, number, number]),
      [-262, -292, 22, 5],   // метеостанция «ВЕЕР»
      [-150, -420, 26, 5],   // обсерватория «ЗЕНИТ»
      [-110, 205, 24, 4],    // ГЭС
      [-60, 430, 22, 5],     // разъезд «Полдень»
      [-768, -135, 22, 4],   // маяк «Румб»
      [-380, 120, 26, 4],    // пилорама «Лесная»
      [40, 180, 22, 4],      // ферма «Заречье»
      [540, 100, 24, 4],     // порт «Затон»
      [-250, -560, 22, 4],   // руины «Старый форт»
    ]
    const KINDS: FirKind[] = ['fir_large', 'fir_mid', 'fir_large2', 'fir_small', 'fir_mid', 'fir_small', 'fir_large2']
    for (const [gi, [gx, gz, gr, gn]] of GROVES.entries()) {
      let n = 0
      for (let t = 0; t < 160 && n < gn; t++) {
        const ang = (h01(gi * 31 + t) * 7 + t * 0.618) % (Math.PI * 2)
        const dist = 7 + h01(gi * 17 + t * 3) * (gr - 7)
        // v248 «ЁЛКА ПОЛЬЗОВАТЕЛЯ» (выбор 1.4): в каждой роще ПЕРВОЕ
        // дерево — PH-скан fir_ph 226К трис (герой, клоны), остальные —
        // массовые пихты fir_pack (инстансы). Высота PH 9-12 м: она
        // заметно крупнее соседей, читается «главной ёлкой» рощи
        const kind: FirKind = n === 0 && gi % 2 === 0 ? 'fir_ph' : KINDS[(gi + n) % KINDS.length]
        const h = kind === 'fir_ph' ? 9 + rand() * 3
          : kind === 'fir_large' ? 6 + rand() * 2.4
          : kind === 'fir_large2' ? 5.5 + rand() * 2.4
          : kind === 'fir_mid' ? 4 + rand() * 2
          : 1.4 + rand() * 1.1
        if (plantFir(kind, gx + Math.cos(ang) * dist, gz + Math.sin(ang) * dist, h, gi * 101 + n * 7)) n++
      }
      firs += n
    }
    addCollidersToGrid(cols)
    decor.finalize(q)
    // v244: снег с веток — с реальных крон посаженных ёлок
    this.snowShed?.setTrees(this.xmasTrees.map(t => ({ x: t.x, z: t.z, base: t.y, top: t.h })))
    const st = decor.stats()
    console.log('[xmas] v244 ёлки: героев', heroes, '(лимит', heroMax + ') | пихт', firs, '| снеговиков у ёлок', snowmen,
      '| украшения: огоньки', st.bulbs, 'шары', st.balls, 'звёзды', st.stars, '| коллайдеров', cols.length)
  }

  /** v176 «КОЛЕСО ЗАГРУЗИЛОСЬ» + HQ: 1) колесо обозрения «Припять»
   *  (Yarik16, CC-BY, 103К вершин) заменяет процедурное «ЛУЧ-22»:
   *  снимаем процедурный обод/кабинки/опоры/ось/мотор, ставим
   *  HQ-спин в parkAnim.wheel (вращение v44 работает), HQ-опоры
   *  ровно на землю (hubLift — по геометрии модели), коллайдеры
   *  под ноги опор; gondolas-схема v45 сохранена (посадка F);
   *  2) Node_Art деревья (со скринов игрока) в рощу Лугового;
   *  3) деревянные окна (Colin.Greenall, CC-BY) на фронтоны жилых
   *  домов — фронтоны пустуют (addWindow ставит на фасады N/S/E/W),
   *  а фронтонное окно — классика жилой архитектуры */
  private initHQProps(): void {
    loadProps().then(ok => {
      if (!ok || this.disposed) return
      // v258-тест: lite=7 — без колеса/деревьев (headless-проба рассадки)
      const LITE7 = probeLite(7)
      // ---- 1. КОЛЕСО ОБОЗРЕНИЯ «ПРИПЯТЬ» ----
      {
        const pa = this.world.parkAnim
        const built = LITE7 ? null : buildFerrisWheel(PARK.wheelR)
        if (built && built.gondolas.length > 0) {
          // 1a. снять ВСЁ процедурное колесо: обод/ступицу/кабинки
          // (children parkAnim.wheel) и опоры/ось/мотор/затяжки
          // (staticRoot-меши вокруг wheelX/wheelZ) — HQ-модель
          // самодостаточна, процедурные трубы сквозь неё мешают
          this.removeProceduralWheel()
          // 1b. HQ-спин в wheel: pivot спина = ЦЕНТР колеса,
          // wheel.position ставим в ступицу — спин в (0,0,0)
          built.spin.position.set(0, 0, 0)
          built.spin.rotation.set(0, 0, 0)
          pa.wheel.add(built.spin)
          // 1c. HQ-опоры: pivot тоже в центре колеса; ступицу
          // опускаем так, чтобы низ опор HQ встал на землю:
          // hubLift = высота ступицы над землёй у этой модели
          const gy = PARK.baseH
          const hubY = gy + built.hubLift
          pa.wheel.position.set(PARK.wheelX, hubY, PARK.wheelZ)
          built.support.position.set(PARK.wheelX, hubY, PARK.wheelZ)
          this.scene.add(built.support)
          // 1d. кабинки: обёртки живут ВНУТРИ масштабированного
          // спина (контр-вращение game.ts крутит rotation.z);
          // регистрируем как gondolas
          pa.gondolas.length = 0
          for (const g of built.gondolas) pa.gondolas.push(g)
          // 1e. коллайдеры под ноги опор (замер пробы: ноги модели
          // в ±(0.7, ±0.6..0.97) от центра, ступица z=−0.04):
          // 4 цилиндра, чтобы игрок не проходил сквозь опоры
          const sc = PARK.wheelR / 1.57
          for (const [lx, lz] of [[-0.8, 0.6], [0.8, 0.6], [-0.8, -0.6], [0.8, -0.6]] as [number, number][]) {
            this.world.colliders.push({
              kind: 'cylinder', cx: PARK.wheelX + lx * sc, cz: PARK.wheelZ + lz * sc,
              y0: gy, y1: gy + 3.2, r: 0.5,
            })
          }
          console.log('[props] колесо «Припять» установлено:', built.gondolas.length, 'кабинок, ступица y=', hubY.toFixed(1),
            '(низ кабинок над землёй', (hubY - (PARK.wheelR + 0.35 * sc)).toFixed(1), 'м)')
        } else {
          console.warn('[props] колесо «Припять» НЕ собрано (кабинок 0) — остаётся процедурное')
        }
      }
      // ---- 2. NODE_ART ДЕРЕВЬЯ: УДАЛЕНЫ ОКОНЧАТЕЛЬНО v216 ----
      // Причина та же, что у блоков 4/4b («летающие бумаги»):
      // кроны node_* в грозу рвёт на белёсые лоскуты (VLM по
      // скрину юзера). v212 удалял — v215 вернул по «скачай все»
      // — юзер увидел их как летающие объекты. Больше не вернём.
      // ---- 3. HQ ОКНА v220: УДАЛЕНЫ ----
      // Репорт: «окна не прозрачные, удали старые». Деревянные GLB-окна
      // (Colin.Greenall) вешались НАКЛАДНЫМИ на фронтон поверх стены —
      // и перекрывали вид. Прозрачные стёкла теперь только в ПРОЁМАХ
      // (wallWithWindowOpenings, v219). v175-накладки снесены полностью.
      // ---- 4. v248 «ГОРОДСКИЕ ПРОПЫ ПОЛЬЗОВАТЕЛЯ» (PolyHaven CC0):
      // гидрант (42.1-доп), бетонный барьер (52.1), камеры (53.1) ----
      loadCityProps().then(ready => {
        if (!ready || this.disposed) return
        let placed = 0
        const put = (key: string, x: number, z: number, h: number, yaw: number): void => {
          const y = this.world.meshHeight(x, z)
          if (!isFinite(y)) return
          const b = buildCityProp(key, h)
          if (!b) return
          b.group.position.set(x, y, z)
          b.group.rotation.y = yaw
          this.scene.add(b.group)
          placed++
        }
        for (const [ti, t] of this.world.towns.entries()) {
          // гидранты: 1-2 на город, у края дороги (сдвиг от центра)
          const nh = t.radius > 60 ? 2 : 1
          for (let i = 0; i < nh; i++) {
            const a = (ti * 2.3 + i * 2.9) % (Math.PI * 2)
            put('hydrant', t.x + Math.cos(a) * (t.radius * 0.55), t.z + Math.sin(a) * (t.radius * 0.55), 0.75, a + Math.PI / 2)
          }
          // камеры: на столбах въездов (каждый город, 1 шт) — на
          // высоте 3.4 м: строим мини-столб + камеру сверху
          const ac = (ti * 1.7 + 0.9) % (Math.PI * 2)
          const cx = t.x + Math.cos(ac) * (t.radius + 8)
          const cz = t.z + Math.sin(ac) * (t.radius + 8)
          const cyc = this.world.meshHeight(cx, cz)
          if (isFinite(cyc)) {
            const pole = new THREE.Mesh(
              new THREE.CylinderGeometry(0.05, 0.06, 3.5, 6),
              new THREE.MeshLambertMaterial({ color: 0x3a4048 }))
            pole.position.set(cx, cyc + 1.75, cz)
            pole.castShadow = false
            this.scene.add(pole)
            const cam = buildCityProp('security_camera', 0.24)
            if (cam) {
              cam.group.position.set(cx, cyc + 3.55, cz)
              cam.group.rotation.y = ac + Math.PI // смотрит в город
              this.scene.add(cam.group)
              placed++
            }
          }
        }
        // барьеры: вдоль трассы Р-1 у КАМЕНКИ (знакомое место) —
        // 5 секций с шагом 2 м, поворот вдоль дороги
        const cam = this.world.towns.find(tw => tw.name === 'КАМЕНКА')
        if (cam) {
          for (let i = 0; i < 5; i++) {
            put('road_barrier', cam.x + 14 + i * 2.1, cam.z + cam.radius * 0.3, 0.85, 0.12)
          }
        }
        console.log('[props] v248 городские пропы:', placed, 'шт (гидранты/камеры/барьеры)')
      }).catch(() => { /* пропы необязательны */ })

      // ---- 5. v249 «ЗДАНИЯ ПОЛЬЗОВАТЕЛЯ» (Sketchfab CC-BY) ----
      loadWorldProps().then(ready => {
        if (!ready || this.disposed) return
        const meshY = this.world.meshHeight
        // v249.1 «КАПСУЛА» (репорт: «прохожу сквозь дачу»), v249.2 ПЕРЕДЕЛКА
        // (репорт: «из-за коллайдера не могу зайти и приблизиться»):
        // глухая коробка вокруг целого дома перекрыла вход. Теперь:
        //  - ENTERABLE (дача, сруб) — «обод» из 4 тонких стен по периметру
        //    с ПРОЁМОМ-дверью (2.2 м) в стороне +x; крыши нет — на дом
        //    можно запрыгнуть сверху (соседние крыши так и работают)
        //  - TOWER (маяк/вышки/кран/качалка) — цилиндр-«нога» радиусом
        //    0.35·ширины: к стене подходит, под кронами проходит
        //  - остальные (контейнер/бочка/палатка/снегоход/забор…) —
        //    коробка по bbox, но hx/hz ≤ 6 (защита от кривых bbox)
        // v249.3 «ДОКАЧАННОЕ»: те же три класса + два дополнения:
        //  - ENTER_DOOR_Z — обод с дверью в стене +z (магазин: двери
        //    и прилавок модели смотрят на +z);
        //  - CYL — цилиндр по стволу (нарядная ёлка);
        //  - BIG — коробка без обрезки hx/hz ≤ 6 (гаражи 19 м,
        //    элеватор 68 м, ангар-самолёт 18 м);
        //  - пожарная вышка — «нога»-цилиндр (под ней проходится)
        const ENTERABLE = new Set(['dacha_sf', 'logcabin_sf', 'shop_sf'])
        const ENTER_DOOR_Z = new Set(['shop_sf'])
        // v252: lighthouse_sf → tuas_lighthouse_sf (выбор юзера);
        // rural_house_sf — дом на ферме, BIG-коллайдер по bbox
        const TOWER = new Set(['tuas_lighthouse_sf', 'watertower_sf', 'radiotower_sf', 'watchtower_sf',
          'crane_sf', 'pumpjack_sf', 'fire_lookout_sf', 'radiotelescope_sf'])
        const CYL = new Set(['xmas_decorated_sf'])
        const BIG = new Set(['garages_sf', 'gasstation_sf', 'residential_sf',
          'ski_gondola_sf', 'an2_sf', 'shop_sf', 'rural_house_sf'])
        const SOLID = new Set([...ENTERABLE, ...TOWER, 'excavator_sf', 'hangar_sf',
          'container_sf', 'handcar_sf', 'oil_barrel_sf', 'tent_military_sf',
          'beach_kit_sf', 'fence_sf', 'bus_stop_sf', 'garages_sf', 'gasstation_sf',
          'residential_sf', 'old_pier_sf', 'snowman_sf', 'cones_sf', 'dnepr_sf',
          'fisher_boat_sf', 'an2_sf', 'ski_gondola_sf', 'furniture_sf',
          'meteo_sf', 'carousel_sf', 'xmas_decorated_sf', 'rural_house_sf',
          'well_wood_sf', 'well_stone_sf', 'bench6_sf', 'bench_old_sf2', 'chair_sf', 'sofa_sf'])
        const lateCols: Parameters<typeof addCollidersToGrid>[0] = []
        // v252 «ПОЛНАЯ ОПТИМИЗАЦИЯ»: группы НЕанимированных SF-пропсов
        // собираются сюда — после завершения расстановки склеиваются
        // mergeStaticGroup (VC-запекание + бакеты по материалу ×
        // клетке 320 м): 60+ зданий × 5-15 мешей = сотни draw calls
        // → десятки. Анимированные (качалка/карусель/дверь) и
        // входные (shop) НЕ клеим — им нужен живой subtree.
        // SF_MERGE — рубильник для A/B-теста производительности.
        const SF_MERGE = true
        const mergeQueue: THREE.Group[] = []
        const ANIMATED_KEYS = new Set(['pumpjack_sf', 'carousel_sf'])
        const ENTERABLE_KEYS = new Set(['dacha_sf', 'logcabin_sf', 'shop_sf'])
        // v254 «ВОЙТИ В МОДЕЛЬ» (репорт: «почему я не могу зайти в новые дома
        // и в новые объекты — краны, экскаваторы, радиостанции, вышки»):
        // вместо глухой коробки по bbox — коллайдеры по РЕАЛЬНЫМ
        // треугольникам модели (voxelcollider.ts): проходы под кроной крана,
        // между ног вышки, под кроной АЗС, сквозь открытые ворота ангара.
        // У закрытых моделей вырезается дверной проём (VOXEL_DOOR)
        const VOXEL = new Set(['garages_sf', 'gasstation_sf', 'residential_sf', 'hangar_sf',
          'rural_house_sf', 'excavator_sf', 'crane_sf', 'bus_stop_sf',
          'container_sf', 'an2_sf'])
        const VOXEL_DOOR: Record<string, VoxelDoor> = {
          garages_sf: { side: '+x', w: 3.2, h: 2.4 },          // ворота гаража (двери модели — +X)
          residential_sf: { side: '+z', w: 1.6, h: 2.2 },      // парадная +Z
          rural_house_sf: { side: '+z', w: 2.2, h: 2.4 },   // v282: дверь пошире/повыше — вход свободный
          hangar_sf: { side: '+x', w: 6, h: 4 },               // ворота ангара
        }
        const vxStat: Record<string, number> = {}
        // v280 «ПРОВАЛИВАЮСЬ»: пол ENTERABLE-домов (raycast при
        // установке) — footprint + высота пола; мебель этого дома
        // ставится НА пол, а не на рельеф под ним
        const SF_FLOORS: { cx: number; cz: number; hx: number; hz: number; y: number }[] = []
        // v249.3: паспорт поставленных моделей для живого зонда
        // (window.__sf249_3): вода/уклон/дорога/наложение на статику
        const sfList: { key: string; x: number; z: number; y: number; hx: number; hz: number; warn: string }[] = []
        const staticXZ: number[] = []
        for (const m of this.world.staticMeshes) {
          const p = m.getWorldPosition(new THREE.Vector3())
          staticXZ.push(p.x, p.z)
        }
        type PutOpt = { y?: number; dry?: boolean; rx?: number; sink?: number; anim?: boolean; shell?: boolean; slab?: boolean; baseSlab?: boolean }
        const putW = (key: string, x: number, z: number, height: number, yaw = 0, opt: PutOpt = {}): boolean => {
          const g = meshY(x, z)
          if (!isFinite(g)) return false
          if (opt.dry && waterSurfaceAt(x, z) !== null) return false
          const b = buildWorldProp(key, height)
          if (!b) return false
          const y = opt.y ?? g
          b.group.position.set(x, y - (opt.sink ?? 0.15), z)
          b.group.rotation.y = yaw
          if (opt.rx) b.group.rotation.x = opt.rx
          this.scene.add(b.group)
          // v251 ОПТИМИЗАЦИЯ: SF-пропс стоит НАВСЕГДА — после финальной
          // установки (slab-ветка может двинуть position.y ниже)
          // матрицы замораживаются, updateMatrixWorld всего дерева
          // сцены больше не пересчитывает сотни статичных корней
          if (!opt.slab) {
            b.group.updateMatrixWorld(true)
            b.group.matrixAutoUpdate = false
          }
          if (opt.slab) {
            // v249.3: мебельный набор стоит на чёрной плите-подставке
            // (диорама) — снимаем плиту, предметы опускаем на землю
            b.group.updateMatrixWorld(true)
            const gb = new THREE.Box3().setFromObject(b.group)
            const gs = gb.getSize(new THREE.Vector3())
            const drop: THREE.Object3D[] = []
            b.group.traverse(o => {
              const m = o as THREE.Mesh
              if (!m.isMesh) return
              const ms = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3())
              if (ms.y < gs.y * 0.2 && ms.x > gs.x * 0.8 && ms.z > gs.z * 0.8) drop.push(m)
            })
            for (const m of drop) m.parent?.remove(m)
            if (drop.length) {
              b.group.updateMatrixWorld(true)
              const fb = new THREE.Box3().setFromObject(b.group)
              b.group.position.y -= Math.max(0, fb.min.y - (y - (opt.sink ?? 0.15)))
            }
            // v251: заморозка матриц после финального сдвига (slab)
            b.group.updateMatrixWorld(true)
            b.group.matrixAutoUpdate = false
          }
          // v271 «ВЕРНИ ДОМ» baseSlab: каменный ЦОКОЛЬ под подошвой —
          // от нижней грани bbox группы вниз до земли. Ставится,
          // когда дом посажен по МАКСИМУМУ рельефа (opt.y=max): тогда
          // низкие края висят над склоном с щелью. Цоколь — коробка
          // чуть ШИРЕ bbox по X/Z (запас +0.4 м), тёмный камень
          // roughness 0.95 — выглядит как продолжение фундамента.
          // Высота = от y-подошвы вниз до min(рельеф) по 5 точкам
          // края (края+центр по углам опорного прямоугольника),
          // но НЕ ниже 0.05 и не выше 0.4 м (если склон совсем
          // пологий — цоколь тонкий, чисто декоративный шов).
          if (opt.baseSlab) {
            b.group.updateMatrixWorld(true)
            const gb = new THREE.Box3().setFromObject(b.group)
            const hw = (gb.max.x - gb.min.x) / 2, hd = (gb.max.z - gb.min.z) / 2
            const cx = (gb.min.x + gb.max.x) / 2, cz = (gb.min.z + gb.max.z) / 2
            let lo = Infinity
            for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]] as [number, number][]) {
              const h = meshY(cx + dx * hw, cz + dz * hd)
              if (isFinite(h)) lo = Math.min(lo, h)
            }
            if (!isFinite(lo)) lo = b.group.position.y
            const sole = b.group.position.y - (opt.sink ?? 0)
            let hgt = sole - lo
            if (hgt > 0.04) {
              hgt = Math.min(hgt, 2.2)
              const cyk = sole - hgt / 2
              const plinth = new THREE.Mesh(
                new THREE.BoxGeometry((gb.max.x - gb.min.x) + 0.4, hgt, (gb.max.z - gb.min.z) + 0.4),
                new THREE.MeshStandardMaterial({ color: 0x5e5a54, roughness: 0.95 }),
              )
              plinth.position.set(cx, cyk, cz)
              plinth.castShadow = true
              plinth.receiveShadow = true
              this.scene.add(plinth)
              // чтобы bbox-коллайдер дом не считал цоколь — он
              // добавлен отдельно в сцену (не в группу); зазор
              // цоколя по низу перекрыт +0.4 запасом по X/Z
            }
          }
          // анимированные (карусель «Take 001», дверь «loop») — клип
          // из прототипа (клоны три.js не переносят анимации)
          if (opt.anim) {
            const clip = getWorldPropClip(key)
            if (clip) { const mx = new THREE.AnimationMixer(b.group); mx.clipAction(clip).play(); this.sfMixers.push(mx) }
          }
          if (VOXEL.has(key)) {
            // v254 «войти в модель»: коллайдеры по реальной геометрии (VOXEL выше)
            try {
              const vx = voxelColliders(b.group, { door: VOXEL_DOOR[key] })
              if (!vx.length) throw new Error('пусто')
              for (const v of vx) lateCols.push(v)
              vxStat[key] = (vxStat[key] ?? 0) + vx.length
            } catch {
              // страховка — прежняя глухая коробка по bbox
              const lim0 = 60
              const vb = new THREE.Box3().setFromObject(b.group); lateCols.push({ kind: 'box', cx: (vb.min.x + vb.max.x) / 2, cz: (vb.min.z + vb.max.z) / 2, y0: vb.min.y, y1: vb.max.y, hx: Math.min((vb.max.x - vb.min.x) / 2, lim0), hz: Math.min((vb.max.z - vb.min.z) / 2, lim0) })
              vxStat[key] = -1
            }
          } else if (SOLID.has(key)) {
            b.group.updateMatrixWorld(true)
            const bb = new THREE.Box3().setFromObject(b.group)
            const sz = bb.getSize(new THREE.Vector3())
            const cy = bb.getCenter(new THREE.Vector3())
            const cos = Math.abs(Math.cos(yaw)), sin = Math.abs(Math.sin(yaw))
            const hx = (sz.x * cos + sz.z * sin) / 2
            const hz = (sz.x * sin + sz.z * cos) / 2
            const y0 = Math.min(bb.min.y, y - 0.2), y1 = bb.max.y
            // v249.3: паспорт (уклон под подошвой, вода, дорога, статики)
            {
              let lo = Infinity, hi = -Infinity, wet = 0
              for (const [sx, sz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]] as [number, number][]) {
                const px = x + sx * hx, pz = z + sz2 * hz
                const h = meshY(px, pz)
                if (isFinite(h)) { lo = Math.min(lo, h); hi = Math.max(hi, h) }
                if (waterSurfaceAt(px, pz) !== null) wet++
              }
              let road = Infinity
              for (const r of ROAD_AXES) {
                const d = distToSeg2D(x, z, r.ax, r.az, r.bx, r.bz)
                if (d < road) road = d
              }
              let over = 0
              const rr = Math.max(hx, hz)
              for (let i = 0; i < staticXZ.length; i += 2) {
                const dx = staticXZ[i] - x, dz = staticXZ[i + 1] - z
                if (dx * dx + dz * dz < rr * rr && Math.abs(dx) < hx && Math.abs(dz) < hz) over++
              }
              let own = 0
              for (const c of collidersNear(x, z)) {
                const q = c as { cx: number; cz: number; hx?: number; hz?: number; r?: number }
                const ex = q.hx ?? q.r ?? 0, ez = q.hz ?? q.r ?? 0
                if (Math.abs(q.cx - x) < ex && Math.abs(q.cz - z) < ez) own++
              }
              const warn: string[] = []
              if (!Number.isFinite(lo)) warn.push('нет земли')
              if (wet) warn.push(`вода ${wet}/5`)
              if (hi - lo > 1.2) warn.push(`уклон ${(hi - lo).toFixed(1)} м`)
              if (road < rr + 3.5) warn.push(`дорога ${road.toFixed(0)} м`)
              if (over > 3) warn.push(`статика ${over}`)
              if (own > 0) warn.push(`коллайдер ${own}`)
              sfList.push({ key, x, z, y: bb.min.y, hx, hz, warn: warn.join(', ') })
            }
            if (opt.shell) {
              // v249.3: наружная ОБОЛОЧКА интерьера магазина (в GLB только
              // пол, прилавок и стеллажи — ни стен, ни потолка): 4 стены
              // с проёмом-дверью 2.4 м в стене +z и плоская крыша со
              // свесом; стены — снаружи bbox интерьера (только yaw = 0)
              const T = 0.3, cx0 = (bb.min.x + bb.max.x) / 2, cz0 = (bb.min.z + bb.max.z) / 2
              const hw = (bb.max.x - bb.min.x) / 2, hd = (bb.max.z - bb.min.z) / 2
              const base = y - (opt.sink ?? 0.15), top = bb.max.y + 0.5, wh = top - base
              const door = 1.2
              const yc = base + wh / 2
              const mat = new THREE.MeshStandardMaterial({ color: 0xa79c88, roughness: 0.92 })
              const roofMat = new THREE.MeshStandardMaterial({ color: 0x4e5357, roughness: 0.85 })
              const slab = (w: number, h: number, d: number, px: number, py: number, pz: number, m: THREE.Material) => {
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
                mesh.position.set(px, py, pz)
                mesh.castShadow = true
                mesh.receiveShadow = true
                this.scene.add(mesh)
              }
              slab(2 * hw + 2 * T, wh, T, cx0, yc, cz0 - hd - T / 2, mat)                     // −z
              slab(T, wh, 2 * hd, cx0 - hw - T / 2, yc, cz0, mat)                              // −x
              slab(T, wh, 2 * hd, cx0 + hw + T / 2, yc, cz0, mat)                              // +x
              slab(hw - door, wh, T, cx0 + (hw + door) / 2, yc, cz0 + hd + T / 2, mat)         // +z, справа от двери
              slab(hw - door, wh, T, cx0 - (hw + door) / 2, yc, cz0 + hd + T / 2, mat)         // +z, слева от двери
              slab(2 * door, wh - 2.3, T, cx0, top - (wh - 2.3) / 2, cz0 + hd + T / 2, mat)   // перемычка над дверью
              slab(2 * hw + 2 * T + 1.4, 0.3, 2 * hd + 2 * T + 1.4, cx0, top + 0.15, cz0, roofMat) // крыша
            }
            if (ENTERABLE.has(key)) {
              // v249.2 «обод» стен с дверным проёмом: стена +x из двух
              // кусков вокруг проёма 2.2 м по центру, остальные 3 глухие;
              // в локальных осях модели (yaw учтён поворотом координат)
              const rot = (lx: number, lz: number): [number, number] =>
                [x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
                 z - lx * Math.sin(yaw) + lz * Math.cos(yaw)]
              const H = 0.15                       // полутолщина стены
              const doorW = 1.1                    // полуширина проёма
              // v280 «ПРОВАЛИВАЮСЬ» (репорт: «я вот по типу этих домов
              // и я проваливаюсь каждый раз», скрин: сруб на каменном
              // цоколе): у ENTERABLE-домов обод — ТОЛЬКО стены, пола
              // НЕТ: внутри floorHeight = рельеф, а видимый пол сруба
              // на цоколе ≈ +1 м над рельефом — игрок «проваливался»
              // под настил. Пол берём RAYCAST'ом по реальным мешам
              // модели (5 проб в центре/углах footprint): первое
              // попадание сверху = видимая поверхность (настил);
              // если модель стоит на земле (дача, +0.05) — рельеф
              // и так под ногами, пол не добавляем. Плюс ступени у
              // двери: пол цоколя выше шаг-апа 0.8 — без них не зайти.
              let floorY = -Infinity
              const rayDir = new THREE.Vector3(0, -1, 0)
              const probes: [number, number][] = [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]
              const soleRay = y - (opt.sink ?? 0.15)
              for (const [px, pz] of probes) {
                const [wx, wz] = rot(px * hx * 0.8, pz * hz * 0.8)
                const rc = new THREE.Raycaster(new THREE.Vector3(wx, bb.max.y - 0.3, wz), rayDir, 0, (bb.max.y - bb.min.y) + 1)
                const hits = rc.intersectObjects(b.group.children, true)
                // v285 «МЕБЕЛЬ В НЕБЕ»: hits[0] — это КРЫША/СКАТ (луч
                // идёт сверху вниз и первым встречает скат двускатной
                // крыши; живой замер GLB: сруб hits[0]=4.91 при настиле
                // 0.05, дача 6.15 при 0.02, магазин 1.31=столешница
                // прилавка при полу 0). Пол = НИЖАЙШЕЕ попадание выше
                // подошвы+0.2 — настил/плита всегда ниже ската. Старый
                // фильтр h < bb.max.y-0.5 пропускал СКАТ (скат ниже
                // конька на 1.5-3 м) → SF_FLOORS.y = высота ската →
                // мебель «в небе», пол-коллайдер забивал дом до крыши
                let best = Infinity
                for (const hit of hits) {
                  if (hit.point.y > soleRay + 0.2 && hit.point.y < best) best = hit.point.y
                }
                if (best < Infinity && best > floorY) floorY = best
              }
              const sole = y - (opt.sink ?? 0.15)
              if (floorY - sole > 0.25) {
                // пол-платформа: закрывает цоколь, игрок ходит по ней
                lateCols.push({
                  kind: 'box', cx: x, cz: z, y0: sole - 0.4, y1: floorY,
                  hx: Math.max(0.5, hx - H), hz: Math.max(0.5, hz - H),
                })
                // ступени у двери: пол выше шаг-апа (0.8) — лесенка
                // снаружи проёма (стена +x, дверь по центру торца);
                // флаг stair — расширенный порог 1.25 в applyCollider
                const steps = Math.min(3, Math.max(1, Math.ceil((floorY - sole) / 0.45)))
                for (let si = 0; si < steps; si++) {
                  const sy1 = floorY - (steps - 1 - si) * 0.4
                  const out = 0.45 + si * 0.42   // от стены наружу
                  const [stx, stz] = rot(hx + H + out, 0)
                  lateCols.push({
                    kind: 'box', cx: stx, cz: stz, y0: sy1 - 0.4, y1: sy1,
                    hx: 0.85, hz: 0.55, stair: true,
                  })
                }
                // v280: мебель этого дома ставим НА ПОЛ (floorY),
                // иначе она на рельефе «под домом» — см. putFurn ниже
                SF_FLOORS.push({ cx: x, cz: z, hx, hz, y: floorY })
                // v285 «ПОТОЛОК»: у dacha/logcabin в GLB нет внутреннего
                // потолка (изнутри видно небо сквозь конёк — backface
                // крыши). Плоский подпотолок из ПРОФЛИСТА (corrugated_rust,
                // тот же паттерн, что руины v191) на уровне верха стен —
                // чуть ниже конька, снаружи не виден (крыша непрозрачна),
                // изнутри закрывает небо. Двусторонний (виден снизу),
                // тени не бросает (иначе дом темнит). Магазину не нужен —
                // там shell-плита (roofMat выше)
                if (key !== 'shop_sf') {
                  const ceilY = y1 - 0.35
                  if (ceilY - floorY > 1.6) {
                    const ceilGeo = new THREE.PlaneGeometry(
                      Math.max(0.5, 2 * hx * 0.95), Math.max(0.5, 2 * hz * 0.95))
                    const ceilMat = new THREE.MeshLambertMaterial({
                      map: loadPhotoTexture('corrugated_rust_diff.webp', makeMetalTexture),
                      side: THREE.DoubleSide,
                    })
                    const ceil = new THREE.Mesh(ceilGeo, ceilMat)
                    ceil.rotation.x = Math.PI / 2   // нормаль ВНИЗ
                    ceil.rotation.z = -yaw          // ориентация по дому
                    const [cxw, czw] = rot(0, 0)
                    ceil.position.set(cxw, ceilY, czw)
                    ceil.receiveShadow = false
                    ceil.castShadow = false
                    this.scene.add(ceil)
                  }
                }
              }
              const wall = (cx0: number, cz0: number, lx: number, lz: number) => {
                const [wx, wz] = rot(cx0, cz0)
                // OBB-стенка → консервативная AABB по проекциям
                const ax = Math.abs(lx), az = Math.abs(lz)
                lateCols.push({
                  kind: 'box', cx: wx, cz: wz, y0, y1,
                  hx: (ax * cos + az * sin) / 2 + H, hz: (ax * sin + az * cos) / 2 + H,
                })
              }
              // стена +x с дверью: дверь в ТОРЦЕ (проём по z от
              // -doorW до +doorW, эффект. ширина 1.9 м), два куска
              // по бокам от неё, ЛЕЖАТ на грани +x
              if (ENTER_DOOR_Z.has(key)) {
                // v249.3: дверь в стене +z — два куска вдоль x по
                // бокам проёма, остальные три стены глухие
                wall((doorW + hx) / 2, hz - H / 2, hx - doorW, 2 * H)     // +z, справа
                wall(-(doorW + hx) / 2, hz - H / 2, hx - doorW, 2 * H)    // +z, слева
                wall(hx - H / 2, 0, 2 * H, 2 * hz)                        // +x
                wall(-(hx - H / 2), 0, 2 * H, 2 * hz)                     // −x
                wall(0, -(hz - H / 2), 2 * hx, 2 * H)                     // −z
              } else {
                wall(hx - H / 2, (doorW + hz) / 2, 2 * H, hz - doorW)   // +x, дальняя часть
                wall(hx - H / 2, -(doorW + hz) / 2, 2 * H, hz - doorW)  // +x, ближняя часть
                wall(0, hz - H / 2, 2 * hx, 2 * H)        // +z
                wall(0, -(hz - H / 2), 2 * hx, 2 * H)     // −z
                wall(-(hx - H / 2), 0, 2 * H, 2 * hz)     // −x
              }
            } else if (TOWER.has(key)) {
              // v249.2 нога-цилиндр: к вышке можно подойти вплотную
              lateCols.push({
                kind: 'cylinder', cx: x, cz: z, y0, y1,
                r: Math.max(0.8, Math.min(hx, hz) * 0.35),
              })
            } else if (CYL.has(key)) {
              // v249.3: ёлка — ствол-цилиндр, крона не блокирует
              lateCols.push({
                kind: 'cylinder', cx: x, cz: z, y0, y1,
                r: Math.max(0.35, Math.min(hx, hz) * 0.12),
              })
            } else {
              const lim = BIG.has(key) ? 60 : 6
              lateCols.push({
                kind: 'box', cx: cy.x, cz: cy.z, y0, y1,
                hx: Math.min(hx, lim), hz: Math.min(hz, lim),
              })
            }
          }
          // v252: статичный неанимированный пропс — в очередь склейки
          // (SF_MERGE=false — аварийный рубильник: склейка выключена)
          if (SF_MERGE && !opt.anim && !ANIMATED_KEYS.has(key) && !ENTERABLE_KEYS.has(key)) {
            mergeQueue.push(b.group)
          }
          return true
        }
        // ---- v254 «НОВОЕ ВМЕСТО СТАРОГО»: GLB-скамейки и качалки на
        // точках, где world.ts снял процедурные (world.newSpots).
        // Скамейки — в ОДИН корень → одна склейка (3 материала ×
        // клетки, а не 3 меша на каждую скамейку); качалки —
        // анимированные, живым деревом (микшер sfMixers)
        {
          const benchRoot = new THREE.Group()
          let nb = 0
          for (const s of this.world.newSpots.benches) {
            const b = buildWorldProp('bench_sf', 0)
            if (!b) break
            // v273: посадка по meshHeight — аналитический terrainHeight
            // (на склонах сетка выше до ~1 м) оставлял скамейки висящими
            const mB = meshY(s.x, s.z); if (isFinite(mB) && mB > s.y) s.y = mB
            // спинка модели −Z (как у процедурной) — yaw переносится 1:1
            b.group.position.set(s.x, s.y, s.z)
            b.group.rotation.y = s.yaw
            b.group.updateMatrixWorld(true)
            b.group.matrixAutoUpdate = false
            benchRoot.add(b.group)
            nb++
          }
          if (nb) { this.scene.add(benchRoot); if (SF_MERGE) mergeQueue.push(benchRoot) }
          let nj = 0
          const jackClip = getWorldPropClip('pumpjack_sf')
          for (const s of this.world.newSpots.jacks) {
            const b = buildWorldProp('pumpjack_sf', 7)
            if (!b) break
            // балансир модели вытянут по Z («конская голова» −Z, противовес
            // +Z) → поворот +90°: голова на −X, как у снятого процедурного
            b.group.position.set(s.x, s.y - 0.15, s.z)
            b.group.rotation.y = Math.PI / 2
            this.scene.add(b.group)
            if (jackClip) { const mx = new THREE.AnimationMixer(b.group); mx.clipAction(jackClip).play(); this.sfMixers.push(mx) }
            nj++
          }
          // v258 «ЗАБОР КАК В SKETCHFAB» (репорт юзера: плита-бокс с
          // проекцией текстуры выглядела плоской картинкой): ставим
          // ЧЕСТНУЮ геометрию fence_po2 (5630 трис — рельеф «ромбов»,
          // торцевые стойки, скосы) одним InstancedMesh — 1 draw call
          // на весь забор базы «ЩИТ» (~250 плит); 1.4М трис инстансинга
          // GPU держит лучше, чем 250 отдельных мешей
          let nf = 0
          if (this.world.newSpots.fences.length && worldPropReady('fence_sf')) {
            try {
              const proto = buildWorldProp('fence_sf', 0)
              const pg = proto!.group
              pg.updateMatrixWorld(true)
              const pb = new THREE.Box3().setFromObject(pg)
              const W0 = pb.max.x - pb.min.x, H0 = pb.max.y - pb.min.y
              // склеить все меши прототипа в одну геометрию (материал
              // один на модель — как мерж лута v257)
              const parts: THREE.BufferGeometry[] = []
              let fmat: THREE.Material | null = null
              pg.traverse((o) => {
                const mm = o as THREE.Mesh
                if (!mm.isMesh || !mm.geometry) return
                const g = mm.geometry.clone()
                g.applyMatrix4(mm.matrixWorld)
                // нормализация атрибутов (как staticmerge): без
                // tangent/skin, только position/normal/uv
                for (const key of Object.keys(g.attributes)) {
                  if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key)
                }
                const idx = g.index
                if (idx) {
                  // индексы → чистые группы (merge не любит смешанные)
                }
                if (!fmat) fmat = (Array.isArray(mm.material) ? mm.material[0] : mm.material) as THREE.Material
                parts.push(g)
              })
              const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false)
              if (merged && fmat) {
                // v259 ОПТИМИЗАЦИЯ: прежде ONE InstancedMesh на все 296 плит с
                // frustumCulled=false — рендерился ВСЕГДА весь (мир+тень: 1.7М
                // трис ×2 каждый кадр, даже когда забор за спиной). Теперь чанки
                // по CHUNK плит: дальние чанки отсекает frustum culling (у
                // чанка честный локальный bbox), теневой проход солнца (±105 м)
                // тоже кулит чанки. Вид не изменился — те же матрицы
                const CH = 20 as const
                const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), xAxis = new THREE.Vector3(1, 0, 0), dir = new THREE.Vector3()
                for (let ci = 0; ci < this.world.newSpots.fences.length; ci += CH) {
                const slice = this.world.newSpots.fences.slice(ci, ci + CH)
                const im = new THREE.InstancedMesh(merged, fmat, slice.length)
                im.castShadow = true
                im.receiveShadow = true
                let ci2 = 0
                for (const s of slice) {
                  pos.set(s.x, s.y - s.sy / 2, s.z)
                  if (s.dir) q.setFromUnitVectors(xAxis, dir.set(s.dir[0], s.dir[1], s.dir[2]).normalize())
                  // прототип уже нормирован buildWorldProp к (W0×H0);
                  // сегменты рассадки — в тех же единицах
                  scl.set(s.sx / W0, s.sy / H0, 1)
                  mtx.compose(pos, q, scl)
                  im.setMatrixAt(ci2++, mtx)
                }
                im.instanceMatrix.needsUpdate = true
                im.computeBoundingSphere()
                this.scene.add(im)
                nf += ci2
                }
              }
            } catch (e) {
              console.warn('[props] v258 забор-честная-геометрия не собрался:', (e as Error).message?.slice(0, 80))
            }
          }
          // v254 СТАНЦИЯ КАНАТКИ-МОДЕЛЬ (ski_gondola_station) у ГЛАВНОЙ
          // станции «Зенит»: павильон с опорой и шкивом ставится за
          // палубой (наружу от пролёта), длинной осью вдоль трассы.
          // Палуба со шкивом и КАБИНКИ старые остаются (на них ходит
          // канат и идёт посадка) — замена самой палубы требует
          // выверки по стыку каната, сделана в следующем заходе
          let gst = ''
          {
            const b = buildWorldProp('gondola_station_sf', 9)
            const cdx = CABLECAR.bx - CABLECAR.ax, cdz = CABLECAR.bz - CABLECAR.az
            const L = Math.hypot(cdx, cdz) || 1
            const ux = cdx / L, uz = cdz / L
            const px = CABLECAR.bx - ux * 14, pz = CABLECAR.bz - uz * 14
            const gy = meshY(px, pz)
            if (b && isFinite(gy)) {
              b.group.position.set(px, gy - 0.3, pz)
              b.group.rotation.y = Math.atan2(ux, uz) + Math.PI / 2
              this.scene.add(b.group)
              b.group.updateMatrixWorld(true)
              try { for (const c of voxelColliders(b.group)) lateCols.push(c) } catch { /* декор без коллайдеров */ }
              gst = `павильон станции в (${px.toFixed(0)}, ${pz.toFixed(0)})`
            } else gst = 'модель станции не загрузилась'
          }
          // v263 «НОВАЯ КОЛЮЧКА» (репорт: «я не говорил ставить старые
          // колючие проволоки — нужно было поставить новые, которые мы
          // скачали»): вместо процедурных торов v261 — GLB barbed_spool
          // (Sketchfab, скачан в v258): бухта егозы, нормированная к
          // спирали ~0.72 м диаметром. Секции встают ВСТЫК вдоль верха
          // бетонных плит ПО-2 (по 3.5 м), минус проёмы ворот — те же
          // сегменты newSpots.fences. Кронштейны-стойки остаются
          // процедурными (их в GLB нет — это просто Г-стойки)
          const putBarbed = (): boolean => {
            const protoBarbed = buildWorldProp('barbed_sf', 0)
            if (!protoBarbed) return false
            {
              // v263: сегменты = забор «ЩИТА» (newSpots.fences) + стены
              // ТЮРЬМЫ (PRISON_WIRE — y = верх стены, sx = длина)
              const wireSegs: { x: number; z: number; y: number; sx: number; dir: [number, number, number] }[] = [
                ...this.world.newSpots.fences.map(f => ({ x: f.x, z: f.z, y: f.y + f.sy / 2, sx: f.sx, dir: (f.dir ?? [1, 0, 0]) as [number, number, number] })),
                ...PRISON_WIRE,
              ]

              const pgB = protoBarbed.group
              pgB.updateMatrixWorld(true)
              const pbB = new THREE.Box3().setFromObject(pgB)
              // длина бухты — по Y модели (катушка лежит), диаметр — X/Z
              // v298.2: нормировка v263 (k = 0.72/DIA0, ось бухты Y → X)
              // была ошибочной — в модели ось спирали лежит по Z, а не по Y,
              // поэтому диаметр бухты получался 0.145 м вместо 0.72, а шаг
              // секций 0.15 м давал нахлёст ×4.8. Секции теперь строит
              // процедурная концертина WIRE_D/WIRE_L ниже; от прототипа
              // нужен только материал bmat (цвет/блеск проволоки).
              const LEN0 = pbB.max.y - pbB.min.y
              const DIA0 = Math.max(pbB.max.x - pbB.min.x, pbB.max.z - pbB.min.z)
              const parts: THREE.BufferGeometry[] = []
              let bmat: THREE.Material | null = null
              pgB.traverse((o) => {
                const mm = o as THREE.Mesh
                if (!mm.isMesh || !mm.geometry) return
                const g = mm.geometry.clone()
                g.applyMatrix4(mm.matrixWorld)
                for (const key of Object.keys(g.attributes)) {
                  if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key)
                }
                if (!bmat) bmat = (Array.isArray(mm.material) ? mm.material[0] : mm.material) as THREE.Material
                parts.push(g)
              })
              const mergedB = parts.length === 1 ? parts[0] : mergeGeometries(parts, false)
              if (mergedB && bmat) {
                // v298.2 «ЕГОЗА В ОДНУ ЛИНИЮ + БУХТА +30%» (репорт:
                // «егоз не должно быть так много, они должны быть как на
                // 2 скриншоте — в линию с забором... и она не должна
                // быть маленькой — увеличь на 30%"). РАЗБОР СТАРОГО
                // ВИДА: нормировка v263 перепутала оси бухты — в модели
                // barbed_spool ось спирали лежит по Z (164 ед.), а
                // диаметр — по X/Y (33 ед.); k = 0.72/164 посчитался от
                // ДЛИНЫ, поэтому диаметр бухты сжался до 0.145 м (проект
                // был 0.72!), а «длиной секции» стал те же 0.15 м →
                // плита 2.4 м получала 16 пружинок-обрезков ВНАХЛЁСТ
                // (перепись: 6540 секций = 4.7 км проволоки на ~1 км
                // забора, осью ПОПЕРЁК плиты). Теперь:
                // 1) спираль-концертина ОСЬЮ ВДОЛЬ забора (ось X —
                //    инстанс-поворот qB кладёт +X вдоль плиты);
                // 2) бухта D = 0.94 м — проектные 0.72 × 1.3
                //    («увеличь на 30%»), витки в плоскости YZ;
                // 3) секции ВСТЫК в одну линию: round(длина/0.94) штук
                //    на прогон, растяжка step/WIRE_L — точный тайлинг,
                //    без нахлёстов и без щелей;
                // 4) труба 8 витков × 8 сегментов × 6 граней = 768
                //    трис/секция → ~6540 → ~1100 секций, 63 млн →
                //    ~0.8 млн трис на ВСЮ проволоку острова.
                // Материал тот же (bmat от GLB barbed_spool) — цвет и
                // блеск один в один. Чанкование v294/v296 (клетка 20 м,
                // у чанка своя сфера видимости) сохранено.
                const WIRE_D = 0.94, WIRE_L = 0.94
                const wireTurns = 8, wireSeg = 8, wireSides = 6
                const wireR = WIRE_D / 2, wireTube = 0.016
                const wireTotal = wireTurns * wireSeg
                const wirePts: THREE.Vector3[] = []
                for (let i = 0; i <= wireTotal; i++) {
                  const t = (i / wireSeg) * Math.PI * 2
                  wirePts.push(new THREE.Vector3(-WIRE_L / 2 + (i / wireTotal) * WIRE_L, Math.cos(t) * wireR, Math.sin(t) * wireR))
                }
                const wireGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), wireTotal, wireTube, wireSides, false)
                const armMatB = new THREE.MeshLambertMaterial({ color: 0x494f55 })
                const armGeoB = new THREE.BoxGeometry(0.06, 0.7, 0.06)
                const armsIM = new THREE.InstancedMesh(armGeoB, armMatB, wireSegs.length + 8)
                const mtxB = new THREE.Matrix4()
                const posB = new THREE.Vector3(), sclB = new THREE.Vector3(1, 1, 1)
                const qB = new THREE.Quaternion(), upB = new THREE.Vector3(0, 1, 0)
                // v294 ОПТИМИЗАЦИЯ «ЕГОЗА» (перепись сцены без отрисовки): один
                // InstancedMesh на все ~6 540 секций по 9 628 трис (= 63 МЛН
                // треугольников) имел общую сферу видимости R=508 м — как только
                // в кадр попадал любой кусок забора, видеоплата прогоняла ВЕСЬ
                // забор острова (главная статья «12–148 млн трис» в панели).
                // Теперь секции разложены по чанкам, у каждого свой точный
                // boundingSphere — three.js отсекает чанки за спиной и сбоку.
                // Матрицы секций, геометрия и материал прежние: вид один в
                // один, меняется только ЧТО рисуется.
                // v296 «ЧАНК 20 М»: перепись v295d показала, что чанк 80 м
                // слишком груб: 301 плита егозы сгрудилась в 12 чанков по
                // ~545 секций (4.7 км проволоки в «клетке» 80×80 м) — глядя
                // на базу вдоль забора, видеокарта прогоняла и боковые, и
                // задние куски того же чанка (3885 из 4731 секций в кадре =
                // 82%: кадр 180° съедал 37.4 МЛН трис). Клетка 20 м режет
                // каждый периметр на честные куски: чанков ~5× больше
                // (каждый — маленький InstancedMesh, копейки), фрустум
                // отсекает забор за спиной и по бокам — в типичном кадре
                // рисуется лишь передняя дуга забора. Секция егозы
                // неразличима уже в 60 м (толщина спирали <1 пикселя),
                // так что потерять кусок чанка из виду невозможно.
                const WCH = 20
                const chunks = new Map<number, number[]>()
                let nab = 0
                for (const s of wireSegs) {
                  const top = s.y
                  const ux = s.dir ? s.dir[0] : 1, uz = s.dir ? s.dir[2] : 0
                  const L = Math.hypot(ux, uz) || 1
                  const fx = ux / L, fz = uz / L
                  const n = Math.max(1, Math.round(s.sx / WIRE_L))   // v298.2: встык, одна линия (было ceil(sx/0.15) → внахлёст ×4.8)
                  const step = s.sx / n
                  qB.setFromAxisAngle(upB, -Math.atan2(fz, fx))
                  for (let i = 0; i < n; i++) {
                    // центр секции i вдоль плиты
                    const t = (i + 0.5) / n - 0.5
                    posB.set(s.x + fx * s.sx * t, top + 0.4, s.z + fz * s.sx * t)
                    sclB.set(step / WIRE_L, 1, 1)   // точный тайлинг секций по прогону
                    mtxB.compose(posB, qB, sclB)
                    const key = (Math.floor((posB.x + 1600) / WCH) << 16) | Math.floor((posB.z + 1600) / WCH)
                    const arr = chunks.get(key)
                    if (arr) arr.push(...mtxB.elements)
                    else chunks.set(key, Array.from(mtxB.elements))
                  }
                  // Г-кронштейн (стойка вверх) в центре плиты — 0.7 м,
                  // держит бухту D0.94 изнутри (центр бухты top+0.4)
                  posB.set(s.x, top + 0.35, s.z)
                  qB.setFromAxisAngle(upB, Math.atan2(fx, fz))
                  mtxB.compose(posB, qB, new THREE.Vector3(1, 1, 1))
                  if (nab < armsIM.count) armsIM.setMatrixAt(nab++, mtxB)
                }
                let nb = 0
                for (const arr of chunks.values()) {
                  const cnt = arr.length >> 4
                  const im = new THREE.InstancedMesh(wireGeo, bmat, cnt)
                  for (let i = 0; i < cnt; i++) { mtxB.fromArray(arr, i << 4); im.setMatrixAt(i, mtxB) }
                  im.instanceMatrix.needsUpdate = true
                  im.castShadow = false
                  im.matrixAutoUpdate = false
                  im.updateMatrix()
                  im.computeBoundingSphere()
                  this.scene.add(im)
                  nb += cnt
                }
                armsIM.instanceMatrix.needsUpdate = true
                armsIM.castShadow = false
                this.scene.add(armsIM)
                console.log('[props] v298.2 ЕГОЗА В ОДНУ ЛИНИЮ:', nb, 'секций (было 6540), бухта D' + WIRE_D.toFixed(2) + 'м (+30%),', nab, 'кронштейнов,', (nb * (wireGeo.index ? wireGeo.index.count / 3 : wireGeo.attributes.position.count / 3) / 1e6).toFixed(2), 'млн трис на проволоку (было 63 млн); чанков', chunks.size)
              }
            }
            return true
          }
          try {
            if (!putBarbed()) onWorldPropLoaded(k => { if (k === 'barbed_sf') putBarbed() })
          } catch (e) {
            console.warn('[props] v263 егоза GLB не собралась:', (e as Error).message?.slice(0, 80))
          }
          // ======================================================
          // v255 «6 МОДЕЛЕЙ ПО ВЫБОРУ ИГРОКА» — установка
          // ======================================================
          let nlamp = 0, npole = 0, nhay = 0, ntankLog = 0
          // 1) ФОНАРИ street_lamp_sf (Yni Viar CC-BY): высота 10.4 м
          //    (столб 10.5 + головка на кронштейне); пятно «натрия» и
          //    ночные лампы — старые (world.ts), модель только вид
          if (this.world.newSpots.lamps.length && worldPropReady('street_lamp_sf')) {
            const root = new THREE.Group()
            for (const s of this.world.newSpots.lamps) {
              const b = buildWorldProp('street_lamp_sf', 0)
              if (!b) continue
              b.group.position.set(s.x, s.y, s.z)
              b.group.rotation.y = s.yaw
              root.add(b.group)
              // головка модели торчит по +X кронштейна; ночные
              // «лампы» world.ts рассчитаны на старую головку
              // (y+5.22, вынос 1.2) — оставляем как есть: пятно на
              // земле остаётся у дороги, как задумано v33
              lateCols.push({ kind: 'cylinder', cx: s.x, cz: s.z, y0: s.y, y1: s.y + 10.4, r: 0.25 })
              nlamp++
            }
            if (nlamp) { this.scene.add(root); if (SF_MERGE) mergeQueue.push(root) }
          }
          // 2) ЛЭП-ПАЙЛОНЫ pylon_sf (rhcreations CC-BY): модель 20.3 м,
          //    ноги ±5.2×2.6 м; провода (LineSegments) и верхушки
          //    остаются прежними — пайлон визуально их «держит»
          if (this.world.newSpots.powerpoles.length && worldPropReady('pylon_sf')) {
            const root = new THREE.Group()
            // v279 «БЕЛЫЕ СТОЛБЫ» (репорт: «столбы нашей новой
            // электролинии белые исправь»): у GLB шесть материалов,
            // из них White_Plastic_Material с почти белой текстурой —
            // опоры выглядели белыми/серыми, как пластик. Тинт из
            // WORLD_PROP_DEFS не работает (guard в props.ts красит
            // только материалы БЕЗ текстур). Красим traverse'ом
            // материалы клонов (у клонов они общие с прототипом —
            // одна перекраска красит все опоры) в тёмно-серый
            // оцинкованный металл 0x4a4f52, множитель поверх
            // текстуры затемняет белые места до металла
            let poleTinted = false
            const tintPole = (g: THREE.Object3D) => {
              if (poleTinted) return
              g.traverse(o => {
                const m = o as THREE.Mesh
                if (!m.isMesh) return
                const mats = Array.isArray(m.material) ? m.material : [m.material]
                for (const mm of mats) {
                  const cm = mm as THREE.MeshStandardMaterial
                  if (cm.color) cm.color.setHex(0x4a4f52)
                }
              })
              poleTinted = true
            }
            for (const s of this.world.newSpots.powerpoles) {
              const b = buildWorldProp('pylon_sf', 0)
              if (!b) continue
              // модель чуть выше опорных верхушек проводов (top):
              // масштабируем к top−y+1 м, чтобы траверсы выше провода
              const h = Math.max(8, s.top - s.y + 1)
              const b2 = buildWorldProp('pylon_sf', h)
              const g2 = b2!.group
              g2.position.set(s.x, s.y, s.z)
              tintPole(g2)
              root.add(g2)
              // ноги: решётка редкая, но сквозь неё не пройти
              lateCols.push({ kind: 'box', cx: s.x, cz: s.z, y0: s.y, y1: s.y + 3, hx: 1.4, hz: 1.4 })
              npole++
            }
            if (npole) { this.scene.add(root); if (SF_MERGE) mergeQueue.push(root) }
          }
          // 3) РУЛОНЫ СЕНА hay_bale_a/b_sf (FrodoUndead, Zbrojmistrz
          //    CC-BY): a — 3.5×1.8 м «колбаска», b — 1.1×0.6 «рулон»;
          //    чередуем по точкам фермы
          if (this.world.newSpots.hays.length && worldPropReady('hay_bale_a_sf')) {
            const root = new THREE.Group()
            let i = 0
            for (const s of this.world.newSpots.hays) {
              const key = i % 2 === 0 ? 'hay_bale_a_sf' : 'hay_bale_b_sf'
              const b = buildWorldProp(key, 0)
              if (!b) continue
              // v273: meshHeight (s.y был terrainHeight — стога висели)
              const mH = meshY(s.x, s.z); if (isFinite(mH) && mH > s.y) s.y = mH
              b.group.position.set(s.x, s.y, s.z)
              b.group.rotation.y = s.yaw
              root.add(b.group)
              const r = Math.max(b.size.x, b.size.z) / 2
              lateCols.push({ kind: 'cylinder', cx: s.x, cz: s.z, y0: s.y, y1: s.y + b.size.y, r })
              nhay++; i++
            }
            if (nhay) { this.scene.add(root); if (SF_MERGE) mergeQueue.push(root) }
          }
          // 4) ПАРК РЕЗЕРВУАРОВ storage_tanks_sf (Duane's Mind CC-BY):
          //    30×21 м с трубопроводом и лестницами; v273: СТАРЫЕ 2 цистерны
          //    СНЯТЫ (NEW_PROPS-гейт в world.ts) — модель теперь ЕДИНСТВЕННАЯ группа
          if (this.world.newSpots.tanks.length && worldPropReady('storage_tanks_sf')) {
            const root = new THREE.Group()
            let ntank = 0
            for (const s of this.world.newSpots.tanks) {
              const b = buildWorldProp('storage_tanks_sf', 0)
              if (!b) continue
              ntank++
              // v273 «РЕЗЕРВУАР ВИСИТ» (репорт юзера: «резервуар нефти
              // поднят с земли на 1 метр и более»): s.y пришёл из
              // world.ts как OILFIELD.baseH (АНАЛИТИКА плато), а видимый
              // рельеф — билинейная сетка meshHeight, на склонах выше
              // аналитики до ~2 м — парк висел в воздухе. Ставим по
              // meshHeight в точке (как весь putW) с прижимом −0.15.
              {
                const mh = meshY(s.x, s.z)
                if (isFinite(mh)) s.y = mh
              }
              b.group.position.set(s.x, s.y - 0.15, s.z)
              b.group.rotation.y = s.yaw
              root.add(b.group)
              // общий контур парка (внутри — свои цилиндры по voxelColliders)
              try { for (const c of voxelColliders(b.group)) lateCols.push(c) } catch { /* декор */ }
            }
            if (root.children.length) { this.scene.add(root); if (SF_MERGE) mergeQueue.push(root) }
            ntankLog = ntank
          }
          // 5) НОВЫЙ МАЯК lighthouse_kit_sf (aresdavide94 CC-BY) — НЕ
          //    замена Туасу: Туас стоит на РУМБЕ (западный мыс, лучи
          //    крутятся), новый — на СЕВЕРНОМ мысу «Студёный» (который
          //    южный край плато ВЕТРОПАРКА — у кромки моря, до турбин 100 м,
            //    до мастерской 122 м; второй навигационный огонь острова
          if (worldPropReady('lighthouse_kit_sf')) {
            const LX = 40, LZ = -650
            const gy2 = meshY(LX, LZ)
            if (isFinite(gy2) && gy2 > 2) {
              const b = buildWorldProp('lighthouse_kit_sf', 0)
              if (b) {
                b.group.position.set(LX, gy2 - 0.2, LZ)
                this.scene.add(b.group)
                try { for (const c of voxelColliders(b.group)) lateCols.push(c) } catch { /* декор */ }
                console.log('[props] v255 маяк-кит у ветропарка (южная кромка плато):', LX, LZ, 'y', gy2.toFixed(1))
              }
            }
          }
          console.log('[props] v255 модели игрока: фонарей', nlamp, '/', this.world.newSpots.lamps.length,
            '| ЛЭП-опор', npole, '/', this.world.newSpots.powerpoles.length,
            '| рулонов сена', nhay, '/', this.world.newSpots.hays.length,
            '| парков резервуаров', ntankLog, '/', this.world.newSpots.tanks.length)
          console.log('[props] v254 новое вместо старого: скамеек', nb, 'из', this.world.newSpots.benches.length,
            '| качалок', nj, 'из', this.world.newSpots.jacks.length)
          // v254 КАРУСЕЛЬ-МОДЕЛЬ на месте процедурной: клип «Take 001»
          // (вращение + прыжки фигур) + якоря посадки — дети суставов
          // оленей/саней (едут и прыгают вместе с фигурой). Сиденье:
          // олень — по центру фигуры, 0.9 м ниже верха (между рогами и
          // спиной); сани — 0.45 м ниже верха борта
          {
            const pa = this.world.parkAnim
            if (pa.clipSpin) {
              const gy = meshY(PARK.carouselX, PARK.carouselZ)
              const b = buildWorldProp('carousel_sf', 0)
              if (b && isFinite(gy)) {
                b.group.position.set(PARK.carouselX, gy, PARK.carouselZ)
                this.scene.add(b.group)
                const clip = getWorldPropClip('carousel_sf')
                if (clip) { const mx = new THREE.AnimationMixer(b.group); mx.clipAction(clip).play(); this.sfMixers.push(mx) }
                b.group.updateMatrixWorld(true)
                const JOINTS = ['joint2_01', 'joint3_03', 'joint4_05', 'joint5_010', 'joint6_012', 'joint7_014']
                let na = 0
                for (const nm of JOINTS) {
                  const j = b.group.getObjectByName(nm)
                  if (!j) continue
                  const bb = new THREE.Box3().setFromObject(j)
                  const sleigh = nm === 'joint4_05'
                  const seat = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y - (sleigh ? 0.45 : 0.9), (bb.min.z + bb.max.z) / 2)
                  const anchor = new THREE.Group()
                  anchor.position.copy(j.worldToLocal(seat))
                  j.add(anchor)
                  pa.horses.push(anchor)
                  pa.horseBaseY.push(0)
                  na++
                }
                console.log('[props] v254 карусель-модель: клип', clip ? clip.name + ' ' + clip.duration.toFixed(1) + ' с' : 'НЕТ', '| якорей посадки', na)
              }
            }
          }
        }
        let n = 0
        // 15.2 МАЯК «РУМБ» — v252: процедурная башня СНЯТА (LH_PROC
        // в world.ts) и детальный скан lighthouse_sf СНЯТ; вместо них
        // TUAS LIGHTHOUSE (выбор юзера, Brout CC-BY): башня 16.8 м
        // на самом месте старой; лучи/лампа world.ts крутятся над ней
        if (putW('tuas_lighthouse_sf', -768, -135, 17.5, 0.4)) n++
        // v252 «ДОМИК НА ФЕРМУ» (выбор юзера, Vitalii.Sandula CC-BY,
        // НЕ замена, а НОВЫЙ объект): кирпичный дом с сараем и
        // курятником — на ФЕРМЕ «ЗАРЕЧЬЕ» (40, 180), двор у главного
        // дома; длинная сторона по Z (южный фасад к дороге)
        // v266 «УДАЛИ ОБЪЕКТЫ НА СКРИНЕ» (репорт юзера, скрин 2 =
        // ФЕРМА «ЗАРЕЧЬЕ», HUD «МЕСТО · ФЕРМА ЗАРЕЧЬЕ»): кирпичный
        // rural_house (66, 200) был СНЯТ — на скрине врос в камни
        // справа (неровный каменный фундамент, правый край
        // «зарывался»).
        // v271 «ВЕРНИ ДОМ» (репорт юзера: «я говорил удалить объекты
        // на скриншоте — теперь надо вернуть», отчёт v266): дом
        // ВОЗВРАЩЁН на то же место (66, 200), причина «врос в камни»
        // ИСПРАВЛЕНА посадкой:
        //   (1) высота подошвы — по МАКСИМУМУ рельефа под опорным
        //       прямоугольником (5 точек по краям+центр), а не по
        //       центру: на склоне правый край земли выше — старая
        //       схема занижала дом и край «зарывался» в склон;
        //   (2) каменный ЦОКОЛЬ (блок от подошвы до земли) под
        //       низкими краями — дом больше не «висит» над склоном
        //       с щелью, цоколь закрывает перепад рельефа;
        //   (3) коллайдер — по реальному bbox (rural_house_sf в
        //       VOXEL: «войти в модель», двери/лестницы из GLB).
        // Модель: Vitalii.Sandula CC-BY (4К трис), высота 4.2 м,
        // длинная сторона по Z (южный фасад к дороге).
        // v282: дом УВЕЛИЧЕН 4.2→5.4 м по репорту юзера («немного
        // стать большим и чтобы я мог зайти в него»)
        if (putW('rural_house_sf', 66, 200, 5.4, 0.25, {
          // v271: подошва по максимуму рельефа — не «врастать» краем
          y: Math.max(
            meshY(66, 200),
            meshY(66 - 5, 200 - 4), meshY(66 + 5, 200 - 4),
            meshY(66 - 5, 200 + 4), meshY(66 + 5, 200 + 4),
          ),
          sink: 0,
          baseSlab: true,
        })) n++
        // 16.1 ВОДОНАПОРНАЯ БАШНЯ — у АРТЕЗИАНА (процедурная стоит
        // на -30,-360; SF-скан на восточной окраине Лугового)
        if (putW('watertower_sf', -38, -348, 16, 0.2)) n++
        // 18.1 РАДИОВЫШКА — «ГОРИЗОНТ» (225, 50)
        if (putW('radiotower_sf', 213, 78, 30, 0.9)) n++
        // 19.1 ВЫШКИ ТЮРЬМЫ — v273 «НОВЫЕ ВМЕСТО СТАРЫХ» (репорт:
        // «ты не интегрировал новую вышку у тюрьмы, там он есть,
        // но не интегрирован вместе со старых»): 4 угла ИТК-9 получают
        // GLB-модели watchtower_sf (процедурные ноги/парапет сняты
        // в world.ts гейтом NEW_PROPS; платформа-пол/лестницы живут
        // там же — на них сидят ТУРЕТЫ и лестничная физика).
        // Старая ОДИНОЧНАЯ караулка (-36,588) УДАЛЕНА — она была 5-й
        // «вышкой» рядом с углами (дубль).
        if (PRISON_TOWER_SPOTS.length && worldPropReady('watchtower_sf')) {
          let ntw = 0
          for (const sp of PRISON_TOWER_SPOTS) {
            const b = buildWorldProp('watchtower_sf', 11)
            if (!b) continue
            b.group.position.set(sp.x, sp.y, sp.z)
            b.group.rotation.y = sp.yaw + Math.PI / 4
            this.scene.add(b.group)
            b.group.updateMatrixWorld(true)
            try { for (const c of voxelColliders(b.group)) lateCols.push(c) } catch { /* декор */ }
            ntw++
          }
          if (ntw) { n += ntw; console.log('[props] v273 вышки ИТК:', ntw, 'GLB-моделей (старые сняты)') }
        }
        // 24.1 КАЧАЛКА-АНИМАЦИЯ — нефтепромысел (60, 360): качает!
        {
          const b = buildWorldProp('pumpjack_sf', 7)
          const y = meshY(60 + 14, 360 - 10)
          if (b && isFinite(y)) {
            b.group.position.set(60 + 14, y - 0.15, 360 - 10)
            this.scene.add(b.group)
            // v249.1: коробка-коллайдер (низ качалки — тумба)
            b.group.updateMatrixWorld(true)
            const bb = new THREE.Box3().setFromObject(b.group)
            const cy = bb.getCenter(new THREE.Vector3())
            const sz = bb.getSize(new THREE.Vector3())
            lateCols.push({ kind: 'box', cx: cy.x, cz: cy.z, y0: bb.min.y, y1: bb.min.y + 1.2, hx: Math.min(sz.x / 2, 6), hz: Math.min(sz.z / 2, 6) })
            // анимация качания: клип из GLB (запускается сразу)
            const mixer = new THREE.AnimationMixer(b.group)
            // у клонов три.js анимации не переносятся — берём из прототипа
            const proto = getWorldPropClip('pumpjack_sf')
            if (proto) { mixer.clipAction(proto).play(); this.pumpjackMixer = mixer }
            n++
          }
        }
        // 25.2 ПОРТОВЫЙ КРАН — порт «ЗАТОН» (540, 100): у причала
        if (putW('crane_sf', 502, 120, 26, -0.6)) n++
        // 26.2 ЭКСКАВАТОР — карьер «ГЛУБИННЫЙ» (-455, -75): на уступе
        if (putW('excavator_sf', -437, -17, 6.5, 2.1)) n++
        // 28.1 АНГАР — аэродром «БЕРЁЗА» (560, -80): у ВПП
        if (putW('hangar_sf', 470, -52, 12, 1.57)) n++
        // 39.1 СРУБ — пионерлагерь «ВЁСНА»: корпуса (брёвнышки)
        // 14.2 ДАЧА — «Деревенские дома»: 3 дачи по деревням
        for (const [i, tn] of ['ЛУГОВОЕ', 'КАМЕНКА', 'ДУБКИ'].entries()) {
          const t = this.world.towns.find(tw => tw.name === tn)
          if (!t) continue
          const a = i * 2.1 + 0.7
          const dx = Math.cos(a) * (t.radius * 0.7), dz = Math.sin(a) * (t.radius * 0.7)
          if (i === 0 ? putW('logcabin_sf', t.x + dx + 6, t.z + dz - 10, 6.5, a) : putW('dacha_sf', t.x + dx, t.z + dz, 7, a)) n++
        }
        // v273 «МЕБЕЛЬ ПО ЗДАНИЯМ» (репорт: «расставь во всех зданиях
        // мебели кресло столы и стулья шкафы и.т.е. которые ты скачал»):
        // предметы распакованы из furniture_soviet.glb (props.ts
        // unpackFurniture: шкаф/кровать/стулья/стол/комод/стеллаж).
        // Ставим ВНУТРЬ зданий с интерьером: даши ЛУГОВОЕ/КАМЕНКА/ДУБКИ,
        // сруб, rural_house ЗАРЕЧЬЕ, жилой дом, магазин, АЗС-будка.
        // Каждому зданию — набор по площади: шкаф у стены, стол+стулья
        // в центре, кровать в углу; пол — meshHeight в точке предмета.
        let furnCols: Parameters<typeof addCollidersToGrid>[0] | null = []
        {
          // v278: коллайдеры мебели — ОТДЕЛЬНЫЙ массив. lateCols к
          // моменту отложенного furnPut (GLB мебели догрузился после
          // склейки/слива) уже отправлен в addCollidersToGrid — пуш в
          // него терялся бы. Флаг furnColsFlushed переключаем при
          // сливе; поздние коллайдеры мебели идут в сетку напрямую.
          const putFurn = (fkey: string, x: number, z: number, yaw = 0): boolean => {
            const it = getFurniture(fkey)
            if (!it) return false
            // v280 «МЕБЕЛЬ ПОД ДОМОМ / НА УЛИЦЕ»: было fy = meshY —
            // рельеф. У сруба пол на цоколе +1 м → мебель «на земле
            // под домом», торчала сквозь цоколь на улицу. Теперь:
            // (1) если предмет внутри SF-дома с известным полом
            // (SF_FLOORS, raycast при установке) — ставим НА ПОЛ;
            // (2) иначе floorHeight (учитывает пол-коллайдеры и
            // рельеф) вместо голого рельефа
            const spot = SF_FLOORS.find(s => Math.abs(x - s.cx) < s.hx && Math.abs(z - s.cz) < s.hz)
            let fy = spot ? spot.y : floorHeight(x, z, meshY(x, z) + 3)
            if (!isFinite(fy)) return false
            // v285 «МЕБЕЛЬ В НЕБЕ» страховка: даже если SF_FLOORS по
            // какой-то причине записал скат крыши (замер GLB: сруб до
            // 4.9 м, дача до 6.2 м над рельефом) — мебель выше 3 м
            // над землёй быть не может: пересаживаем на обычный пол
            // (floorHeight: пол-коллайдеры/рельеф)
            {
              const ter = meshY(x, z)
              if (isFinite(ter) && fy - ter > 3) fy = floorHeight(x, z, ter + 3)
            }
            // если SF-пол заметно выше рельефа — точка принадлежит
            // дому: сравниваем с рельефом, берём максимум (пол
            // дома/коллайдеры) — мебель никогда не «под полом»
            const ter = meshY(x, z)
            if (isFinite(ter) && fy < ter - 0.05) fy = ter
            const o = it.obj.clone(true)
            o.position.set(x, fy, z)
            o.rotation.y = yaw
            this.scene.add(o)
            if (SF_MERGE) mergeQueue.push(o)
            // коллайдер: ножки/корпус — маленький бокс
            // v280 «КАПСУЛА БОЛЬШАЯ»: габарит ×0.8 — шкаф-стенка была
            // 2.9×2.7 м и перегораживала комнаты (репорт «слишком
            // большой коллайдер»); 80% габарита достаточно, чтобы
            // не проходить сквозь мебель, но проходить мимо
            const sz = it.size
            const cos = Math.abs(Math.cos(yaw)), sin = Math.abs(Math.sin(yaw))
            const col: Parameters<typeof addCollidersToGrid>[0][number] = {
              kind: 'box', cx: x, cz: z, y0: fy, y1: fy + Math.min(sz.y, 2.2),
              hx: ((sz.x * cos + sz.z * sin) / 2) * 0.8, hz: ((sz.x * sin + sz.z * cos) / 2) * 0.8,
            }
            if (furnCols) furnCols.push(col)
            else addCollidersToGrid([col]) // поздняя мебель — сразу в сетку
            return true
          }
          const furnPut = (): boolean => {
            if (!furnitureKeys().length) return false
            let nf = 0
            // 1) даши ЛУГОВОЕ/КАМЕНКА/ДУБКИ (кольцо вокруг центра)
            for (const tn of ['ЛУГОВОЕ', 'КАМЕНКА', 'ДУБКИ']) {
              const t = this.world.towns.find(tw => tw.name === tn)
              if (!t) continue
              // дача i=0 — сруб ЛУГОВОЕ, i=1,2 — дачи КАМЕНКА/ДУБКИ:
              // та же формула, что рассадка моделей выше
              const a0 = 0 * 2.1 + 0.7, a1 = 1 * 2.1 + 0.7, a2 = 2 * 2.1 + 0.7
              const ring = (a: number) => ({ dx: Math.cos(a) * (t.radius * 0.7), dz: Math.sin(a) * (t.radius * 0.7) })
              const r0 = ring(a0), r1 = ring(a1), r2 = ring(a2)
              // сруб (ЛУГОВОЕ): 66%... но сруб на +6,-10 от кольца
              const lx = t.x + r0.dx + 6, lz = t.z + r0.dz - 10
              // v280 «МЕБЕЛЬ КРИВО»: смещения предметов задавались в
              // МИРОВЫХ осях, а сруб повёрнут на yaw=a0 — мебель
              // «выезжала» сквозь стену на улицу. Теперь локальные
              // смещения вращаются на yaw дома (как обод коллайдеров)
              // мебель внутри сруба 6.5 м: кровать у задней стены,
              // стол в центре + 2 стула, шкаф у боковой (локальные оси)
              {
                const lf = (ldx: number, ldz: number, lyaw: number): [number, number, number] => [
                  lx + ldx * Math.cos(a0) - ldz * Math.sin(a0),
                  lz + ldx * Math.sin(a0) + ldz * Math.cos(a0),
                  lyaw + a0,
                ]
                const [bx, bz, byaw] = lf(1.8, 1.6, -1.2)
                if (putFurn('bed', bx, bz, byaw)) nf++
                const [tx, tz, tyaw] = lf(-0.6, -0.4, 0.4)
                if (putFurn('table', tx, tz, tyaw)) nf++
                const [c1x, c1z, c1y] = lf(-0.6 + 0.9, -0.4 + 0.75, 2.5)
                if (putFurn('chair', c1x, c1z, c1y)) nf++
                const [c2x, c2z, c2y] = lf(-0.6 - 0.9, -0.4 - 0.75, -0.6)
                if (putFurn('chair', c2x, c2z, c2y)) nf++
                const [wx, wz, wyaw] = lf(-2.6, -2.2, 1.57)
                if (putFurn('wardrobe', wx, wz, wyaw)) nf++
              }
              // дачи (i=1,2): по 3 предмета (v280: вращение на yaw
              // дома a1/a2 — локальные смещения, как у сруба)
              {
                const d1x = t.x + r1.dx, d1z = t.z + r1.dz
                const lf1 = (ldx: number, ldz: number, lyaw: number): [number, number, number] => [
                  d1x + ldx * Math.cos(a1) - ldz * Math.sin(a1),
                  d1z + ldx * Math.sin(a1) + ldz * Math.cos(a1),
                  lyaw + a1,
                ]
                const [b1x, b1z, b1y] = lf1(-2.2, 1.9, 1.57)
                if (putFurn('bed', b1x, b1z, b1y)) nf++
                const [t1x, t1z, t1y] = lf1(0.7, -0.6, -0.4)
                if (putFurn('table', t1x, t1z, t1y)) nf++
                const [c1x, c1z, c1y] = lf1(0.7, 0.9, 3.0)
                if (putFurn('chair', c1x, c1z, c1y)) nf++
                const [w1x, w1z, w1y] = lf1(2.3, -2.1, -1.57)
                if (putFurn('wardrobe', w1x, w1z, w1y)) nf++
              }
              {
                const d2x = t.x + r2.dx, d2z = t.z + r2.dz
                const lf2 = (ldx: number, ldz: number, lyaw: number): [number, number, number] => [
                  d2x + ldx * Math.cos(a2) - ldz * Math.sin(a2),
                  d2z + ldx * Math.sin(a2) + ldz * Math.cos(a2),
                  lyaw + a2,
                ]
                const [b2x, b2z, b2y] = lf2(2.1, -2.0, 0.7)
                if (putFurn('bed', b2x, b2z, b2y)) nf++
                const [t2x, t2z, t2y] = lf2(-0.5, 0.7, 1.2)
                if (putFurn('table', t2x, t2z, t2y)) nf++
                const [c2x, c2z, c2y] = lf2(-0.5, -0.6, 0.2)
                if (putFurn('chair', c2x, c2z, c2y)) nf++
                const [dr2x, dr2z, dr2y] = lf2(-2.5, 2.2, 0)
                if (putFurn('dresser', dr2x, dr2z, dr2y)) nf++
              }
            }
            // 2) rural_house ЗАРЕЧЬЕ (66,200): интерьер — стол, 2 стула,
            // шкаф, кровать (низ дом 4.2 м — полномерная комната)
            if (putFurn('table', 66.5, 199.5, 0.25)) nf++
            if (putFurn('chair', 66.5 + 0.95, 199.5 + 0.4, 2.7)) nf++
            if (putFurn('chair', 66.5 - 0.95, 199.5 - 0.4, -0.5)) nf++
            if (putFurn('wardrobe', 64.2, 197.6, 1.82)) nf++
            if (putFurn('bed', 64.3, 201.9, 1.57)) nf++
            // 3) жилой дом старого фонда (272,396 / -556,520): комод, стол
            if (putFurn('table', 272.8, 396.8, Math.atan2(100, -44))) nf++
            if (putFurn('dresser', 270.5, 394.5, Math.atan2(100, -44))) nf++
            if (putFurn('table', -555.2, 520.8, Math.atan2(72, -42))) nf++
            if (putFurn('dresser', -553.0, 518.5, Math.atan2(72, -42))) nf++
            // 4) магазин (−64,76): прилавок-стол + комод у стены
            if (putFurn('table', -64.6, 76.4, 0)) nf++
            if (putFurn('dresser', -66.5, 74.5, 1.57)) nf++
            // 5) АЗС-будка (465,172): стеллаж у стены + стол
            if (putFurn('shelf', 463.4, 170.8, 1.57)) nf++
            if (putFurn('table', 465.6, 172.6, 0.5)) nf++
            // 5b) v287 «ВЫБОР ЮЗЕРА»: стенка/ТВ/ЗИЛ-холодильник —
            // В ИНТЕРЬЕРАХ (репорт «мебели все ещё на улице»):
            // дача (66,200) — стенка «горка» с телевизором и
            // холодильник на кухне; сруб ЛУГОВОГО — телевизор
            // на тумбу + холодильник в угол
            if (putFurn('wallunit', 66.4, 196.9, 0.1)) nf++
            if (putFurn('sovtv', 66.4, 197.8, 0.1)) nf++
            if (putFurn('fridgezil', 68.4, 201.6, 1.57)) nf++
            // 6) v278 «МЕБЕЛЬ В КАЖДОМ ДОМЕ»: авто-рассадка по ВСЕМ
            // городским зданиям (generateTowns). В v273 мебель стояла
            // только в 7 SF-моделях — юзер обошёл города и «в зданиях
            // только на улицах» мебели не увидел. Теперь: каждое
            // здание с интерьером (пол+стены с дверным проёмом)
            // получает ШАБЛОННЫЙ набор (как ручные интерьеры п.1-5):
            // жилой дом — шкаф у стены напротив двери, кровать в
            // дальнем углу, стол в центре + 2 стула по бокам, комод
            // у стены; амбар — стол+стул+стеллаж; сарай — стеллаж.
            // Позиции — в ЛОКАЛЬНЫХ осях здания (X — вдоль фасада с
            // дверью), затем детерминированное зеркалирование по X/Z
            // (seed от координат): интерьеры различаются, но каждый
            // вход в матч даёт одну и ту же расстановку. Симуляция
            // scripts/v278_furn_sim.ts: 0 пересечений, 0 выходов за
            // габариты. Склады/руины — без мебели (лут-точки как было).
            {
              let autoFurn = 0, autoHomes = 0
              for (const t of this.world.towns) {
                for (const b of t.buildings) {
                  // типы с интерьером (пол+дверной проём в buildHouse)
                  if (b.type === 'warehouse' || b.type === 'ruin') continue
                  if (b.w < 3.4 || b.d < 3.4) continue // тесные бытовки/кладовки
                  // v280 «МЕБЕЛЬ ДУБЛЯМИ» (репорт: «некоторая мебель
                  // всё ещё на улице, а то что интегрировал в дома —
                  // некорректно поставлены»): в жилых домах (house/
                  // twostory/townhouse) УЖЕ стоит процедурная мебель
                  // v159 (кровать+шкаф+стол+табурет, world.ts) — v278
                  // добавляла ВТОРОЙ комплект поверх: два шкафа, стол
                  // на столе, кровати внахлёст, часть вылезала в
                  // дверной проём. GLB-набор теперь — ТОЛЬКО амбары и
                  // сараи (там v159 мебели нет); в жилых домах остаётся
                  // v159 как была (стол/стул GLB у неё не дублируются)
                  if (b.type === 'house' || b.type === 'twostory' || b.type === 'townhouse') continue
                  // сид: детерминирован координатами здания
                  let a = (Math.floor(b.cx * 100 + b.cz) + 0x6D2B79F5) | 0
                  const seedR = () => {
                    a = (a + 0x6D2B79F5) | 0
                    let t2 = Math.imul(a ^ (a >>> 15), 1 | a)
                    t2 = (t2 + Math.imul(t2 ^ (t2 >>> 7), 61 | t2)) ^ t2
                    return ((t2 ^ (t2 >>> 14)) >>> 0) / 4294967296
                  }
                  const flipX = seedR() < 0.5 ? 1 : -1   // зеркало вдоль фасада
                  // сарай (buildHouse): 3 стены — север/восток/юг,
                  // открытый фронт ВСЕГДА запад → его «фасад» = 3
                  const side: 0 | 1 | 2 | 3 = b.type === 'shed' ? 3 : b.doorSide
                  // ОСЬ ГЛУБИНЫ НЕ ЗЕРКАЛИМ: lz=0 — стена с дверью,
                  // lz=deep — дальняя стена; «переворот» выкинул бы
                  // кровать за фасад и посадил бы комод в дверной проём
                  // локальные оси: фасад с дверью — сторона side
                  // (0=север -d/2, 1=восток +w/2, 2=юг +d/2, 3=запад -w/2);
                  // Lx — вдоль фасада (0 = центр), Lz — от фасада вглубь
                  // (0 = плоскость двери, +deep = дальняя стена). Шаблон
                  // задаёт позиции в этих осях; мировые — с зеркалированием
                  // по X/Z для разнообразия (детерминированным).
                  const along = (side % 2 === 0) ? b.w : b.d   // длина фасада
                  const deep = (side % 2 === 0) ? b.d : b.w    // глубина от входа
                  const hl = along / 2, hdp = deep / 2
                  const hdw = b.w / 2  // половина w (для нечётных сторон — «вглубь» по X)
                  // из локальных (lx, lz) в мировые (x, z); lx зеркалится
                  // (вдоль фасада симметрично), lz — нет (дверь фиксирована).
                  // side: 0=север(-Z), 1=восток(+X), 2=юг(+Z), 3=запад(-X);
                  // для чётных сторон «вдоль» — X, «вглубь» — Z; для нечётных
                  // наоборот (вдоль — Z, вглубь — X)
                  const toWorld = (lx: number, lz: number): [number, number] => {
                    const fx = lx * flipX, fz = lz
                    switch (side) {
                      case 0: return [b.cx + fx, b.cz - hdp + fz]         // фасад север (z=-d/2): lz вглубь = +Z
                      case 2: return [b.cx - fx, b.cz + hdp - fz]         // фасад юг (z=+d/2): lz вглубь = -Z
                      case 1: return [b.cx + hdw - fz, b.cz + fx]         // фасад восток (x=+w/2): lz вглубь = -X, вдоль = +Z
                      default: return [b.cx - hdw + fz, b.cz - fx]        // фасад запад (x=-w/2): lz вглубь = +X, вдоль = -Z
                    }
                  }
                  // шаблонные позиции (локальные оси, lz: 0=дверь →
                  // deep=дальняя стена). Габариты предметов — из GLB
                  // (scripts/v278_furn_sizes.py): кровать 0.82×1.75,
                  // шкаф-стенка 2.60×2.81, стол 0.47×1.31, комод
                  // 0.32×0.87, стеллаж 1.0×1.77, стул 0.54.
                  // Отступ = полу-габарит предмета + 0.2 м до стены.
                  // v280: жилые дома отсечены выше (мебель v159) —
                  // остались амбар (стол/стул/стеллаж) и сарай (стеллаж)
                  const faceDoor = side === 0 ? Math.PI : side === 1 ? -Math.PI / 2
                    : side === 2 ? 0 : Math.PI / 2
                  let put = 0
                  if (b.type === 'barn') {
                    // амбар: стол у стены + стул + стеллаж в углу
                    const [tx, tz] = toWorld(-(hl - 0.85), 0.85)
                    if (putFurn('table', tx, tz, faceDoor)) put++
                    const [cx3, cz3] = toWorld(-(hl - 0.85), 2.2)
                    if (putFurn('chair', cx3, cz3, faceDoor)) put++
                    const [sx, sz] = toWorld(hl - 1.15, deep - 1.0)
                    if (putFurn('shelf', sx, sz, faceDoor)) put++
                  } else {
                    // сарай: стеллаж к дальней стене, сбоку от центра
                    // (центр открытого фронта не перекрываем); длина
                    // 1.77 ложится вдоль фасада → поворот 90°
                    const [sx, sz] = toWorld(hl - 1.15, deep - 0.72)
                    if (putFurn('shelf', sx, sz, faceDoor + Math.PI / 2)) put++
                  }
                  nf += put; autoFurn += put
                  // v280: autoHomes не растёт — жилые дома отсечены (v159)
                }
              }
              console.log('[props] v278 мебель в зданиях городов: +', autoFurn, 'предметов (жилые:', autoHomes, ')')
            }
            console.log('[props] v273 мебель в зданиях:', nf, 'предметов')
            return nf > 0
          }
          // v287: стенка/ТВ/ЗИЛ — отдельные GLB как furniture-предметы;
          // регистрируем когда прототипы готовы, затем расстановка
          const extraFurn = () => {
            registerExtraFurniture()
            if (!furnPut()) onFurnitureLoaded(() => furnPut())
          }
          if (!furnPut()) extraFurn()
        }
        // 47.1 КОНТЕЙНЕРЫ — порт «ЗАТОН»: стопка 2+1
        if (putW('container_sf', 545.1, 122.6, 5.9, 0.3)) n++
        if (putW('container_sf', 560, 118, 5.9, 0.33)) n++
        if (putW('container_sf', 574.9, 113.4, 5.9, 0.28)) n++
        // ======================================================
        // v258 «10 МОДЕЛЕЙ» — рассадка (модели CC Attribution,
        // Sketchfab). Прототипы грузятся ПОТОКОМ (пул 4): к старту
        // матча часть ещё не декодирована — поэтому НЕ одна попытка,
        // а подписка onWorldPropLoaded: каждый готовый ключ
        // досаживаем своими точками (как фонари v255). Fail-safe:
        // нет GLB → точек нет, игра не падает
        // ======================================================
        {
          const SPOTS_V258: [string, number, number, number, number, number?][] = [
            // [key, x, z, height, yaw, y?]
            // качели: двор школы ЦЕНТРАЛЬНОГО, ЛУГОВОЕ и v261 — ПАРК
            // (точное место снятых процедурных качелей v58, рядом
            // дорожка «к качелям» и лут-точка — смена без переезда)
            // v266 «ПОЧЕМУ РАЗБРОСАНЫ ПО ВСЕЙ КАРТЕ»: 3 доп. точки v263
            // (Железногорск/Каменка/2-я Лугового) выглядели как
            // «качели в чистом поле» — СНЯТЫ, остаются ШКОЛА+ПАРК:
            // узнаваемые детские площадки, не декор повсюду
            ['swing_sf', 14, 26, 2.6, 0.5],
            ['swing_sf', PARK.swingX, PARK.swingZ, 2.6, -0.62],
            ['mailbox_sf', -508, 466, 1.6, 0.3],
            ['towercrane_sf', 522, 88, 30, 0.8],
            ['cattail_sf', 18, 196, 1.4, 0],
            ['cattail_sf', 528, 118, 1.4, 1.2],
            ['buoy_sf', -540, 512, 1.5, 0.4, 0],
            ['buoy_sf', 556, 84, 1.5, 2.2, 0],
            ['lifering_sf', -524, 500, 1.0, 0.9],
            ['lifering_sf', 548, 112, 1.0, 2.5],
            ['tanktrap_sf', 60, -48, 1.4, 0.2],
            ['tanktrap_sf', 42, -50, 1.4, 1.1],
            ['tanktrap_sf', 78, -50, 1.4, 2.0],
            ['barbed_sf', 84, -120, 1.2, 0.7],
            ['barbed_sf', -244, -548, 1.2, 1.9],
            ['rbmstation_sf', 212, 62, 0.25, 0.15],  // v279: 2.0→0.25 (репорт «уменьши радио, оно ВСЁ ЕЩЁ большое»): модель РБМ — настольный радиоблок 44×33×25 см (по bbox GLB 32.8×22.4×18.6 ед. в см), при 0.25 м высоты получится ~0.37×0.25×0.21 м — реальный размер станции
            // v273 «ОТБОЙНИКИ У КОЛОСА» (репорт юзера: «некоторые части
            // отбойника в воде у Колоса вроде»): точки (320,88)..(392,100)
            // шли по диагонали к бухте — юго-восточные секции попадали
            // в воду (суша там кончается у z≈60). Сдвигаем линию на
            // запад к элеватору (370,30) — по суше параллельно ж/д ветке
            ['guardrail_sf', 268, 12, 1.1, 1.57, 0],
            ['guardrail_sf', 292, 18, 1.1, 1.57, 0],
            ['guardrail_sf', 316, 24, 1.1, 1.57, 0],
            ['guardrail_sf', 340, 30, 1.1, 1.57, 0],
          ]
          let n258 = 0
          const keys258 = new Set(SPOTS_V258.map(p => p[0]))
          const place258 = (key: string) => {
            let k = 0
            try {
              for (const [pkey, x, z, h, yaw, y] of SPOTS_V258) {
                if (pkey !== key) continue
                const opt = y !== undefined ? { y } : {}
                if (putW(key, x, z, h, yaw, opt)) { n258++; k++ }
              }
            } catch (e) {
              console.warn('[props] v258 досадка', key, 'упала:', (e as Error).message?.slice(0, 100))
              return
            }
            if (k) console.log('[props] v258 модель готова:', key, '+', k, '(всего', n258, '/ 20)')
          }
          // уже готовые — сразу; остальные — по мере загрузки
          for (const key of keys258) if (worldPropReady(key)) place258(key)
          onWorldPropLoaded(key => { if (keys258.has(key)) place258(key) })
        }
        // v263 «ОТБОЙНИКИ НА МОСТАХ» (репорт: «отбойники расставь на
        // трассе по мосту»): секции guardrail_sf (4.3 м) вдоль ОБЕИХ
        // кромок палубы каждого моста BRIDGES — от начала до конца
        // оси (пандусы + пролёт), y следует профилю bridgeDeckY,
        // отбойник сидит на кромке (±(halfW−0.35)) носом вдоль оси.
        // Guardrail — 1 draw call через mergeStaticGroup (как весь
        // неанимированный SF-реквизит)
        {
          const guardPut = (): boolean => {
            if (!worldPropReady('guardrail_sf')) return false
            let ng = 0
            for (const b of BRIDGES) {
              const step = 4.35
              const n = Math.floor(b.len / step)
              for (let i = 0; i < n; i++) {
                const s = (i + 0.5) * step
                const cx = b.x0 + b.ux * s, cz = b.z0 + b.uz * s
                const dy = bridgeDeckY(b, cx, cz)
                for (const side of [-1, 1]) {
                  const gx = cx + b.px * side * (b.halfW - 0.35)
                  const gz = cz + b.pz * side * (b.halfW - 0.35)
                  // v263.1 ФИКС «отбойники боком»: длинная ось секции — X модели,
                  // поворот +X к направлению оси моста: yaw = atan2(−uz, ux)
                  // (прежний atan2(ux,uz) разворачивал секцию на 90° —
                  // торцом к дороге, крест-накрест на скрине юзера)
                  if (putW('guardrail_sf', gx, gz, 1.1, Math.atan2(-b.uz, b.ux), { y: dy + 0.06 })) ng++   // +0.06: рейка над кромкой настила
                }
              }
            }
            if (ng) console.log('[props] v263 отбойники на мостах:', ng, 'секций')
            return ng > 0
          }
          if (!guardPut()) onWorldPropLoaded(k => { if (k === 'guardrail_sf') guardPut() })
        }
        // 32.2 ЗАБОР ПО-2 — по периметру БАЗЫ «ЩИТ» (углы)
        {
          const sh = this.world.towns.find(tw => tw.name.includes('ЩИТ'))
          if (sh) {
            for (const [fx, fz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
              if (putW('fence_sf', sh.x + fx * 34, sh.z + fz * 34, 2.5, fx > 0 ? 0.785 : -2.356)) n++
            }
          }
        }
        // 41.1 СНЕГОХОД — у ФАКЕЛА (498, -235): стоит во дворе вышки
        // 46.4 ДРЕЗИНА — разъезд «ПОЛДЕНЬ» (-60, 442): на путях
        if (putW('handcar_sf', -60 - 6, 442 + 3, 3.2, 1.15)) n++
        // 3.1 ГИРЛЯНДА Fairy Lights — на ёлках площадей (зима).
        // v249.1 ФИКС «СЛИШКОМ БОЛЬШИЕ ЛАМПЫ» (репорт со скрином):
        // было height = t.h*1.05 → растяжка дуги 0.63 м на 10 м =
        // лампы с голову. Теперь РЕАЛЬНЫЙ масштаб уличной гирлянды:
        // дуга ~4.6 м, лампы ~5-7 см. Ставим ПРОЗРАЧНО над ёлкой
        // (y + 0.55·h), дуга обнимает крону
        if (this.xmasTrees.length > 0) {
          const heroesTrees = this.xmasTrees.filter(t => t.h > 8).slice(0, 6)
          for (const t of heroesTrees) {
            const b = buildWorldProp('fairy_lights_sf', 0)   // 0 = масштаб исходника
            const y = meshY(t.x, t.z)
            if (b && isFinite(y)) {
              b.group.position.set(t.x, y + t.h * 0.55, t.z)
              b.group.rotation.y = Math.random() * Math.PI
              this.scene.add(b.group)
              n++
            }
          }
        }
        // 76.1/76.2 ПЛЯЖ САНАТОРИЯ (145, 178): зонты + шезлонги
        if (putW('beach_kit_sf', 165, 206, 4.2, 0.4)) n++
        if (putW('beach_umbrella_sf', 145 + 20, 178 + 14, 2.6, 1.1)) n++
        // 60.2 ВЗРЫВНЫЕ БОЧКИ — промзона Железногорска + промысел
        {
          const zh = this.world.towns.find(tw => tw.name === 'ЖЕЛЕЗНОГОРСК')
          if (zh) { if (putW('oil_barrel_sf', zh.x + 10, zh.z + 8, 1.15, 0)) n++; if (putW('oil_barrel_sf', zh.x + 11.2, zh.z + 8.4, 1.15, 1.2)) n++ }
          if (putW('oil_barrel_sf', 60 + 20, 360 + 14, 1.15, 2.4)) n++
        }
        // 55.1 ЩУКА — «ожившая» рыба: у пирса санатория, в воде
        // (мелководье, кружит у свай — видна с променада)
        if (putW('pike_sf', 145 + 30, 178 + 6, 0.85, 2.2)) n++
        // 56.1 КРАБ — на каменистом берегу у КАМЕНКИ (смотрит в море)
        if (putW('crab_sf', -640 + 12, 60 + 5, 0.55, 0.4)) n++
        // ============ v249.3 «ДОКАЧАННОЕ С SKETCHFAB» (39 моделей) ============
        // Ориентация моделей проверена по видам сверху в headless-
        // просмотрщике: длинная ось Z у гаражей / автобусной остановки /
        // элеватора / старого пирса, ось X у канатной станции / скамейки /
        // «Днепра»; «перед» +Z у АЗС, жилого дома и двери-анимации; двери
        // гаражей и открытая сторона остановки — +X.
        const rnd = mulberryRandom(2493)
        // высота, при которой ПОЛОВИНА габарита модели по X/Z = half
        const fitH = (key: string, half: number): number => {
          const b = buildWorldProp(key, 1)
          return b ? half / Math.max(b.size.x, b.size.z, 0.01) : 1
        }
        // точка сбоку от дороги A→B (t — доля пути, off — отступ от оси);
        // yaw разворачивает «перед» модели (+z) К дороге
        const roadside = (ax: number, az: number, bx: number, bz: number, t: number, off: number): [number, number, number] => {
          const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1
          const nx = -dz / L, nz = dx / L
          const s = off >= 0 ? -1 : 1
          return [ax + dx * t + nx * off, az + dz * t + nz * off, Math.atan2(s * nx, s * nz)]
        }
        // длинная ось Z — ВДОЛЬ дороги, открытая сторона (+X) — к дороге
        const alongRoad = (ax: number, az: number, bx: number, bz: number, t: number, off: number): [number, number, number] => {
          const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1
          const nx = -dz / L, nz = dx / L
          return [ax + dx * t + nx * off, az + dz * t + nz * off, Math.atan2(dx / L, dz / L) + (off > 0 ? 0 : Math.PI)]
        }
        // --- ЗДАНИЯ ---
        // 17.0 ГАРАЖИ — v261 «НА МЕСТО СТАРЫХ»: раньше два GLB-блока
        // стояли у НАЧАЛА ГСК (−566/−556) ПОВЕРХ старых ракушек
        // (репорт: «про гаражей точно также — удали старые и на их
        // месте новые»). Ракушки v71 — 2 ряда по 7 боксов вокруг
        // проулка (rowA z −118.8 / rowB z −101.2); новые GLB-блоки
        // встают В ЦЕНТР каждого ряда, замещая старые боксы
        // (ворота модели +X → на проулок), масштаб — в высоту ряда
        {
          // v261: с подпиской onWorldPropLoaded — GLB грузится потоком
          // (пул 4), к моменту постановки может не быть готова: без
          // подписки точка просто терялась (в лайв-тесте glbStops=0)
          const placeG = (key: string, x: number, z: number, h: number, yaw: number) => {
            if (putW(key, x, z, h, yaw, { dry: true })) { n++; return true }
            return false
          }
          // v263: СТАРЫЕ РАКУШКИ УДАЛЕНЫ (world.ts) — новые GLB-блоки
          // встают ВЕСЬ РЯД: по 2 блока со сдвигом ±6.7 м от центра,
          // ворота (+X) — В ПРОУЛОК (ряд A z −118.8: ворота на юг
          // (+Z) ⇒ yaw −PI/2; ряд B z −101.2: на север ⇒ +PI/2).
          // Раньше 1 блок в центре ряда стоял боком (yaw 0/PI —
          // ворота на восток, мимо проулка)
          const gPut = () => {
            let ok = false
            for (const dx of [-6.7, 6.7]) {
              ok = placeG('garages_sf', GARAGES.x + dx, GARAGES.rowAz, 2.6, -Math.PI / 2) || ok
              ok = placeG('garages_sf', GARAGES.x + dx, GARAGES.rowBz, 2.6, Math.PI / 2) || ok
            }
            return ok
          }
          let gOk = gPut()
          if (!gOk) onWorldPropLoaded(k => {
            if (k !== 'garages_sf') return
            gPut()
          })
        }
        // 18.0 АЗС (перед +Z) — v273 «НА СВОЁМ МЕСТЕ» (репорт юзера:
        // «АЗС новая не на своем месте, она в Санаторий Сосновый»):
        // v249.3 поставил модель в (176,173) — это территория
        // Санатория «СОСНОВЫЙ» (145,178; R44), а процедурная «Галоген»
        // стоит на Р-10 у Порта (465,172). Переносим модель НАЗАД к
        // родной площадке: рядом колонки, мойка, знакомый рельеф
        // (roadside давал лёд озера в (204,247) — фикс-точка сухая).
        {
          const yaw = roadside(0, 0, 350, 380, 0.62, 17)[2]
          // 22 м от оси Р-10 (Порт→Железногорск), модель вдоль дороги
          if (putW('gasstation_sf', 465, 172, 5, yaw, { dry: true })) n++
          // v273: и киоск-будка связи у РАДИО «ГОРИЗОНТ» компактнее —
          // 2.9 → 2.0 (репорт «радио всё ещё большое»)
        }
        // v273: РАДИО-БУДКА — уменьшена (репорт «радио всё ещё большое»)
        // v263 было 2.9 (само 3.2→2.9), берём 2.0
        // 19.0 ЖИЛОЙ ДОМ СТАРОГО ФОНДА (перед +Z) — окраины Железногорска и Каменки
        if (putW('residential_sf', 272, 396, 15, Math.atan2(100, -44), { dry: true })) n++
        if (putW('residential_sf', -556, 520, 15, Math.atan2(72, -42), { dry: true })) n++
        // v281: ПОДСТАНЦИЯ и ЗЕРНОВОЙ ЭЛЕВАТОР сняты с карты
        // (модели удалены по репорту юзера)
        // v282 «ПАЛАТКИ ПОЛЬЗОВАТЕЛЯ» (репорт «эти я не видел»):
        // tent_military (SF) — 3 у пионерлагеря «ВЁСНА» + 2 у базы «ЩИТ»
        if (worldPropReady('tent_military_sf')) {
          for (const [tx, tz, ty] of [[-344, -168, 0.5], [-338, -174, 2.1], [-350, -176, 1.2], [58, -158, 0.3], [66, -150, 1.8]] as [number, number, number][]) {
            if (putW('tent_military_sf', tx, tz, 1.8, ty, { dry: true })) n++
          }
        }
        // v283 «НОВЫЕ КОЛОДЦЫ» (репорт: «интегрируй новый колодец
        // вместо старого»): GLB на точки деревень/ферм — деревянный
        // в деревнях, каменный с воротом на фермах; чередование
        if (worldPropReady('well_wood_sf') && worldPropReady('well_stone_sf')) {
          let wi = 0
          for (const w of WELL_SPOTS) {
            const kind = wi++ % 2 === 0 ? 'well_wood_sf' : 'well_stone_sf'
            if (putW(kind, w.x, w.z, 2.6, rnd() * 6.28, { dry: true })) n++
          }
        }
        // v287 «ВЫБОР ЮЗЕРА» (8 моделей каталога v284): Нива на
        // поля, ЛАЗ-695 на конечной, вагоны у станции, Ми-8 на
        // площадке порта, водоколонки в деревни; стенка/ТВ/ЗИЛ —
        // В ИНТЕРЬЕРАХ (putFurn ниже, чтобы не «на улице»)
        // СК-5 «НИВА»: два комбайна на полях — у ФЕРМЫ ЗАРЕЧЬЕ и
        // ДУБКОВ (заброшенный колхоз: ржавый, жатвой в поле)
        if (worldPropReady('niva_sf')) {
          if (putW('niva_sf', 96, 226, 4.2, 2.4, { dry: true, sink: 0.25 })) n++
          if (putW('niva_sf', 466, -466, 4.2, -0.8, { dry: true, sink: 0.25 })) n++
        }
        // ЛАЗ-695 «ЛЬВОВ»: ржавый автобус на конечной остановке
        // ЦЕНТРАЛЬНОГО (у дороги, мордой к тротуару)
        if (worldPropReady('laz695_sf')) {
          if (putW('laz695_sf', 34, -92, 3.1, 1.35, { dry: true, sink: 0.3 })) n++
        }
        // ТОВАРНЫЕ ВАГОНЫ: мёртвый состав у станции узкоколейки —
        // 2 вагона за дрезиной (вдоль RAILWAY, ось UX/UZ)
        if (worldPropReady('freightcar_sf')) {
          const rs = Math.min(RAIL_LEN - 14, 46)   // за дрезиной
          for (let wi = 0; wi < 2; wi++) {
            const vs = rs + 10 + wi * 13
            const vx = RAILWAY.sx + RAIL_UX * vs
            const vz = RAILWAY.sz + RAIL_UZ * vs
            if (putW('freightcar_sf', vx, vz, 3.6, Math.atan2(RAIL_UX, RAIL_UZ), { y: railYAt(vs) - 0.55, sink: 0 })) n++
          }
        }
        // Ми-8АМТШ: транспортный вертолёт на бетонной площадке
        // ПОРТА «ЗАТОН» (у складов, носом к воде)
        if (worldPropReady('mi8_sf')) {
          if (putW('mi8_sf', 512, 148, 6.5, 2.2, { dry: true, sink: 0.4 })) n++
        }
        // ВОДОКОЛОНКИ: по улице деревень (ЛУГОВОЕ, КАМЕНКА) — у
        // околицы, по одной на деревню (репорт-каталог 1.14)
        if (worldPropReady('waterpump_sf')) {
          if (putW('waterpump_sf', -158, -196, 2.9, 0.3, { dry: true, sink: 0.3 })) n++
          if (putW('waterpump_sf', -492, 448, 2.9, 3.6, { dry: true, sink: 0.3 })) n++
        }
        // v298 «СКАМЕЙКИ ТОЛЬКО ПО МЕСТУ» (репорт юзера: «почему
        // скамейки разбросаны по всей карте где они не нужны»):
        // блок v287, вешавший до 60 лавок и 20 стульев на фасады
        // домов во всех деревнях, СНЯТ. Лавки остаются только там,
        // где они по смыслу: променад санатория, парк «ЛУЧ»,
        // площадка купола, маяк, остановки (NEW_SPOTS + 4 bench_sf
        // ниже). Диваны — свалка и гаражный двор (классика дворов).
        putW('sofa_sf', -600, 96, 1.0, 0.4, { dry: true })
        putW('sofa_sf', 210, 420, 1.0, 2.2, { dry: true })
        // 23.0 МАГАЗИН «ПРОДУКТЫ» — интерьер GLB + наша оболочка
        // (дверь +z, вход свободен: прилавок у дальней стены) — Центральный
        if (putW('shop_sf', -64, 76, 0, 0, { dry: true, shell: true })) n++
        // 24.0 МЕТЕОСТАНЦИЯ — v267 СНЯТА по скрину юзера 1 (репорт:
        // «первые два удали объекты»): белый GLB-комплекс 48.8К трис
        // «плавал» на белёсой плите (VLM: «не вписана в рельеф и
        // стиль, пересвеченная»). Зона «ВЕЕР» живёт от TOWNS;
        // процедурные башня-«РАДАР»/флюгер world.ts и радаотелескоп
        // остаются — со скрина пропал именно плавающий блок
        if (false && putW('meteo_sf', -264, -280, 1.9, 0.6, { dry: true, sink: 0.4 })) n++
        // 24.1 РАДИОТЕЛЕСКОП «MM WAVE SOLAR» (32.2, v249.4) — научный двор
        // «МЕТЕО»: 40 м от метеостанции, тарелка смотрит на юго-запад
        // v282: только в ЗИМНЕМ режиме (репорт юзера), ноги глубже в снег
        if (isWinter() && putW('radiotelescope_sf', -294, -208, 7, Math.PI * 0.75, { dry: true, sink: 1.0 })) n++
        // 25.0 СТАНЦИЯ КАНАТНОЙ ДОРОГИ — v250 СНЯТА по скринам юзера:
        // главная станция «Зенит» — процедурная эстакада-пилон со шкивом
        // (world.ts, остаётся), старая GLB-модель (бежевое здание с
        // кабинкой) убрана — чистый вид как на скрине юзера
        // if (putW('ski_gondola_sf', -105 - 58, -385 - 4, 10, 0, { dry: true })) n++
        // 26.0 ПОЖАРНАЯ ВЫШКА (нога-цилиндр: под ней проходится) — у «ВЫСОТКИ»
        // v282: только в ЗИМНЕМ режиме + ОПУЩЕНА на 0.5 м глубже (репорт
        // юзера «чуть-чуть опустить под текстуры» — ноги в снегу, не висят)
        if (isWinter() && putW('fire_lookout_sf', 428, 450, 14, 0.4, { dry: true, sink: 1.1 })) n++
        // 27.0 КАРУСЕЛЬ «НОВОГОДНЯЯ» — v254: декоративная копия в (118, 456)
        // СНЯТА: модель с клипом и посадкой теперь стоит на месте старой
        // процедурной карусели парка (блок «карусель-модель» выше)
        // if (putW('carousel_sf', 118, 456, 0, 0.3, { dry: true, anim: true })) n++
        // 28.0 ДВЕРЬ БУНКЕРА — v267 СНЯТА по скрину юзера 2 (репорт:
        // «первые два удали объекты»): бетонная РАМА-ПОРТАЛ с тёмным
        // проёмом стояла ОДНА на траве (VLM: «без стен и присоеди-
        // нённых конструкций — недоделанный плавающий объект»).
        // У базы «ЩИТ» бункер-вход не строился: дверь повисла в поле
        // юго-восточнее плаца. Анимация loop снята вместе с моделью
        // v281: vault_door_sf УДАЛЕНА с карты (модель снята по репорту)
        // --- ПРОМЗОНА / ФЕРМА / МЕБЕЛЬ ---
        // 30.0 ПРОМЗАВОДСКОЙ НАБОР — v251 СНЯТ по скрину юзера 3
        // (цистерна/ангар/фонарь «не в стиле острова», белый пластик)
        // if (putW('industrial_sf', 416, 360, 6, 0.5, { dry: true })) n++
        // 31.0 ФЕРМА — v251 СНЯТА по скринам юзера 5-6 (low-poly
        // «POLY VIEW FARM» с коровами/свиньями и англ. вывеской)
        // if (putW('farm_set_sf', 50, 200, 8, 0, { dry: true })) n++
        // 29.0 СОВЕТСКАЯ МЕБЕЛЬ (плита-подставка снята) — свалка и гаражный двор
        if (putW('furniture_sf', -596, 83, 0, 0.4, { dry: true, slab: true })) n++
        if (putW('furniture_sf', -567, -124, 0, 2.2, { dry: true, slab: true })) n++
        // --- ГОРОДСКИЕ МЕЛОЧИ ---
        // 32.0 АВТОБУСНЫЕ ОСТАНОВКИ — v261: СНЯТЫ «разбросанные» 4
        // точки v249.3 (репорт: «сейчас новые разбросаны по карте»).
        // Новые GLB встают РОВНО на места старых процедурных
        // павильонов (координаты собрал world.ts в BUS_STOPS:
        // Каменка/Дубки/Лесная/Луговое-трасса). Рост 2.6 м —
        // реальный советский павильон; ориентация как у старого.
        // Модель грузится потоком — ставим по готовности (v258-паттерн)
        {
          const placeStops = () => {
            let nb = 0
            for (const b of BUS_STOPS) {
              if (putW('bus_stop_sf', b.x, b.z, 2.6, b.yaw, { dry: true })) { nb++; n++ }
            }
            if (nb) console.log('[props] v261 остановки GLB на местах старых:', nb, '/', BUS_STOPS.length,
              BUS_STOPS.map(b => `${b.name} (${Math.round(b.x)},${Math.round(b.z)})`).join('; '))
            return nb > 0
          }
          if (!placeStops()) onWorldPropLoaded(k => { if (k === 'bus_stop_sf') placeStops() })
        }
        // 33.0 СКАМЕЙКИ — променад санатория, парк, маяк
        if (putW('bench_sf', 127, 208, 0, 0, { dry: true })) n++
        if (putW('bench_sf', 121, 214, 0, 0.3, { dry: true })) n++
        if (putW('bench_sf', 92, 500, 0, 0.2, { dry: true })) n++
        if (putW('bench_sf', -762, -104, 0, 1.2, { dry: true })) n++
        // 34.0 ТРАНСПОРТНЫЕ КОНУСЫ — блокпост на дороге к «ЩИТУ» и карьер
        for (const [cx, cz, yaw] of [[-8, -62, 0.2], [-5, -66, 0.9], [-2, -70, 1.7],
          [-448, -38, 0.5], [-444, -42, 1.3], [-440, -46, 2.2]] as [number, number, number][]) {
          if (putW('cones_sf', cx, cz, 0.8, yaw, { dry: true })) n++
        }
        // --- ТРАНСПОРТ ---
        // 35.0 «ДНЕПР» С ЛЮЛЬКОЙ (нос +X, реальный масштаб) — гаражный двор
        if (putW('dnepr_sf', -567, -103, 1.2, 0.9, { dry: true })) n++
        // 36.0 АН-2 (нос +Z, размах 18 м) — стоянка аэродрома «Берёза»
        if (putW('an2_sf', 596, -150, 0, 2.4, { dry: true })) n++
        // 37.0 СТАРЫЙ ПИРС + ЛОДКА + УДИЛКА — берег у рыбного места: идём
        // от места рыбака в сторону заброса до первой воды, пирс
        // наполовину на берегу (сваи уходят под воду), лодка — у свай
        let piers = 0
        for (const fs of FISHING_SPOTS) {
          if (piers >= 2) break
          if (fs.pier) continue
          const dx = Math.sin(fs.yaw), dz = Math.cos(fs.yaw)
          let wx = NaN, wz = 0, wy = 0
          for (let s = 2; s < 46; s++) {
            const px = fs.x + dx * s, pz = fs.z + dz * s
            const w = waterSurfaceAt(px, pz)
            if (w !== null) { wx = px; wz = pz; wy = w; break }
          }
          if (!isFinite(wx)) continue
          const yaw = Math.atan2(dx, dz)
          if (putW('old_pier_sf', wx + dx * 2.6, wz + dz * 2.6, 2.0, yaw, { y: wy - 0.9, sink: 0 })) {
            piers++
            n++
            putW('fisher_boat_sf', wx + dx * 5.5 - dz * 3.4, wz + dz * 5.5 + dx * 3.4, 2.4, yaw + 0.4, { y: wy - 0.5, sink: 0 })
            putW('fishing_rod_sf', wx - dx * 3.4 + dz * 1.5, wz - dz * 3.4 - dx * 1.5, 1.5, yaw + 0.6, { rx: -0.35 })
          }
        }
        // --- ЛЕТАЮЩИЕ: 2 чайки, параплан, дрон — кружат (update: sfFlyers);
        // face — поправка «носа» модели к касательной круга ---
        // (нос +Z у чайки/дрона: face 0 или π, у параплана крыло вдоль Z,
        // летит по X: face ±π/2)
        const flyer = (key: string, h: number, cx: number, cz: number, r: number, alt: number, w: number, face: number) => {
          const b = buildWorldProp(key, h)
          const g = meshY(cx, cz)
          if (!b || !isFinite(g)) return
          this.scene.add(b.group)
          this.sfFlyers.push({ obj: b.group, cx, cz, y: Math.max(g, waterSurfaceAt(cx, cz) ?? g) + alt, r, w, ph: rnd() * 6.28, face })
        }
        flyer('seagull_sf', 0.7, 540, 100, 30, 20, 0.42, 0)
        flyer('seagull_sf', 0.7, 145, 178, 24, 14, -0.5, Math.PI)
        // v282: парамотор-декорация снята (модель удалена по репорту юзера)
        flyer('drone_sf', 0, 225, 50, 15, 24, 0.9, 0)
        // --- ЖИВОТНЫЕ-ДЕКОР ---
        // 38.0 ВОРОН (сидит на подставке, голова +X) — свалка
        if (putW('raven_sf', -604, 100, 0.6, 2.2, { dry: true })) n++
        // 39.0 ЛИСА (стоячая, голова +X) — лесопилка
        if (putW('fox_standing_sf', -352, 96, 0.6, -0.8, { dry: true })) n++
        // --- СЕЗОННОЕ: зимний режим «ЗИМА» (v239) ---
        if (isWinter()) {
          // 7.1 НАРЯДНАЯ ЁЛКА (ствол-цилиндр, крона не блокирует) — площади
          for (const [tx, tz] of [[-16, 12], [-538, 468], [366, 362]] as [number, number][]) {
            if (putW('xmas_decorated_sf', tx, tz, 9, rnd() * 3, { dry: true })) n++
          }
          // 40.0 СНЕГОВИКИ — дворы
          for (const [sx, sz] of [[22, -18], [-502, 468], [332, 398], [54, 192]] as [number, number][]) {
            if (putW('snowman_sf', sx, sz, 2, rnd() * 6.28, { dry: true })) n++
          }
          // 41.0 НАЛЕДЬ-СОСУЛЬКИ (модель — «сталагмиты» льда от основания,
          // ставим на землю у стен домов с сосульками на карнизах)
          let ic = 0
          for (const e of ICICLE_HOMES) {
            if (ic >= 14) break
            const ex = (e.x1 + e.x2) / 2, ez = (e.z1 + e.z2) / 2
            if (waterSurfaceAt(ex, ez) !== null) continue
            if (putW('icicles_sf', ex, ez, 0.6, Math.atan2(e.x2 - e.x1, e.z2 - e.z1), { sink: 0 })) ic++
          }
          // 42.0 СУГРОБЫ (длинная ось вдоль дороги) — обочины трасс
          for (const r of [
            [0, 0, 350, 380, 0.3, 5.5], [0, 0, 350, 380, 0.5, -5.5], [0, 0, 350, 380, 0.72, 5.5],
            [0, 0, -180, -160, 0.35, -5.5], [0, 0, -180, -160, 0.6, 5.5],
            [-60, 430, 0, 0, 0.4, 5.5], [-60, 430, 0, 0, 0.7, -5.5],
          ] as [number, number, number, number, number, number][]) {
            const [x, z, yaw] = alongRoad(r[0], r[1], r[2], r[3], r[4], r[5])
            // v282: сугроб снят (модель удалена)
            void x; void z; void yaw
          }
          // 43.0 ЗАСНЕЖЕННЫЕ ВАУЛЫ / КУСТЫ — по лесным точкам (каждая N-я)
          // v282: заснеженные валуны/кусты сняты (модели удалены по репорту юзера)
        } else {
          // 44.0 МУХОМОРЫ (не зимой) — под хвойными, каждая 57-я точка
          let am = 0, ai = 0
          for (const sp of NATURE_SPOTS) {
            if (am >= 12) break
            if (!sp.conifer || ai++ % 57 !== 0) continue
            if (putW('amanita_sf', sp.x + 2.4, sp.z + 1.6, 0.32, rnd() * 6.28, { dry: true })) { am++; n++ }
          }
        }
        // v249.1: регистрируем коробки-коллайдеры (сетка уже
        // построена — добавляем в живую сетку, как лифты v179)
        if (lateCols.length) {
          addCollidersToGrid(lateCols)
          console.log('[props] v249.1 коллайдеры SF-зданий:', lateCols.length, 'шт')
        }
        // v278: коллайдеры мебели — в сетку (если furnPut уже успел
        // отработать синхронно); закрываем буфер — поздние предметы
        // (догрузка GLB) пойдут в сетку напрямую из putFurn
        if (furnCols) {
          if (furnCols.length) {
            addCollidersToGrid(furnCols)
            console.log('[props] v278 коллайдеры мебели:', furnCols.length, 'шт')
          }
          furnCols = null
        }
        console.log('[props] v249 мировые здания:', n, 'шт; v249.3 паспорт:', sfList.length, 'моделей, предупреждений:',
          sfList.filter(s => s.warn).length)
        ;(window as unknown as { __sf249_3?: unknown }).__sf249_3 = sfList
        // v280 «ЖИВОЙ ЗОНД» (проверка фиксов после сборки): полы
        // ENTERABLE-домов, положение мебели, дверные проёмы
        ;(window as unknown as { __v280?: unknown }).__v280 = {
          floors: SF_FLOORS,             // footprint + высота пола (raycast)
        }
        // ---- v252 «ПОЛНАЯ ОПТИМИЗАЦИЯ»: склейка статичных SF-пропсов
        // в bake-клетки (тот же алгоритм, что подземка/остров страха
        // v179 — mergeStaticGroup). VC-запекание одноцветных Lambert,
        // текстурные — бакеты материал×клетка320. До: ~60 зданий ×
        // 5-15 мешей = сотни draw calls; после: десятки мешей.
        // Визуально ИДЕНТИЧНО: та же геометрия/материалы/тени.
        try {
          const t0 = performance.now()
          let meshesBefore = 0
          for (const gq of mergeQueue) gq.traverse(o => { if ((o as THREE.Mesh).isMesh) meshesBefore++ })
          const mergedMeshes: THREE.Mesh[] = []
          for (const gq of mergeQueue) {
            const out = mergeStaticGroup(gq)
            for (const mesh of out) {
              this.scene.add(mesh)
              mergedMeshes.push(mesh)
            }
            // пустой корень — снять со сцены
            if (gq.parent) gq.parent.remove(gq)
          }
          // v252: статистика сцены после склейки (вызовы рисования
          // покажет HUD-оверлей на первом кадре)
          let sceneMeshes = 0
          this.scene.traverse(o => {
            const om = o as THREE.Mesh
            if (om.isMesh || (om as unknown as THREE.InstancedMesh).isInstancedMesh) sceneMeshes++
          })
          console.log('[props] v252 СКЛЕЙКА: зданий', mergeQueue.length, '| мешей было ~', meshesBefore,
            '→ стало', mergedMeshes.length, '| мешей в сцене:', sceneMeshes, '| за', Math.round(performance.now() - t0), 'мс')
          // ---- v264 «ОПТИМИЗАЦИЯ: ЗАМОРОЗКА МАТРИЦ СТАТИКИ» ----
          // Замер lite-прогона: 4218 из 5166 мешей сцены пересчитывали
          // ЛОКАЛЬНУЮ матрицу каждый кадр (matrixAutoUpdate=true по
          // умолчанию) — тысячи Matrix4-compose в кадр впустую (заметно
          // на слабых CPU). После полной сборки (props-каскад + склейка)
          // одним проходом выключаем matrixAutoUpdate:
          //  - ВСЕ стационарные группы мира (world.staticGroupCull —
          //    это все прямые дети scene с мешами, кроме камера-
          //    следящих/анимированных/прожекторов; список собран
          //    buildWorld'ом для дистанционного кулла v60)
          //  - НЕсклеённые остатки SF-пропсов (mergeQueue)
          // Живое внутри (двери pivot, люльки cage, зерно лифта) —
          // в live-наборе animatedWorldNodes(). Динамика матча (боты/
          // звери/машины/лут/снаряды) в scene ПОЯВИТСЯ ПОЗЖЕ этого
          // прохода — не тронута.
          {
            const live = animatedWorldNodes()
            let frozen = 0
            const freezeTree = (root: THREE.Object3D) => {
              root.traverse(o => {
                if (o.matrixAutoUpdate && !live.has(o)) {
                  o.updateMatrix()
                  o.matrixAutoUpdate = false
                  frozen++
                }
              })
            }
            for (const sc of this.world.staticGroupCull) freezeTree(sc.obj)
            for (const gq of mergeQueue) freezeTree(gq)
            console.log('[props] v264 ЗАМОРОЗКА СТАТИКИ:', frozen, 'объектов — матрицы не пересчитываются каждый кадр')
          }
        } catch (e) {
          console.warn('[props] v252 склейка не удалась (пропсы остались как есть):', (e as Error).message?.slice(0, 80))
        }
      }).catch(() => { /* здания необязательны */ })
    }).catch(() => { /* HQ-пропы необязательны */ })
  }

  /** v176: снять процедурное «ЛУЧ-22» — обод/ступицу/кабинки
   *  (дети parkAnim.wheel) и опоры/ось/мотор (меши staticRoot в
   *  радиусе колеса), чтобы HQ-модель не пробивалась трубами.
   *  Балкон южной опоры (лестница/лут v44) ОСТАВЛЯЕМ — он сбоку
   *  и HQ-моделью не перекрывается */
  private removeProceduralWheel(): void {
    const pa = this.world.parkAnim
    for (const ch of [...pa.wheel.children]) pa.wheel.remove(ch)
    pa.gondolas.length = 0
    // опоры/ось/мотор искали по позиции: staticMeshes мира —
    // удаляем те, чей центр в цилиндре r=7 вокруг оси колеса
    const R2 = 7 * 7
    let removed = 0
    for (const m of this.world.staticMeshes) {
      if (!m.parent) continue
      const p = m.getWorldPosition(new THREE.Vector3())
      const dx = p.x - PARK.wheelX, dz = p.z - PARK.wheelZ
      const dy = p.y - (PARK.baseH + PARK.hubH)
      if (dx * dx + dz * dz < R2 && Math.abs(dy) < PARK.hubH + 1.5) {
        m.parent.remove(m)
        removed++
      }
    }
    console.log('[props] процедурное колесо снято:', removed, 'мешей опор/оси')
  }
  /** v249: микшер качалки-анимации (нефтепромысел) — тикает в update */
  private pumpjackMixer: THREE.AnimationMixer | null = null
  /** v249.3: микшеры анимированных SF-пропов (карусель, дверь
   *  бункера) и «кружальщики» — чайки/параплан/дрон (update) */
  private sfMixers: THREE.AnimationMixer[] = []
  private sfFlyers: { obj: THREE.Object3D; cx: number; cz: number; y: number; r: number; w: number; ph: number; face: number }[] = []
  private sfT = 0
  private _dayAmbI = 1
  /** v29: состояние дня — считается ОДИН раз в начале кадра
   * (предвыделено — без аллокаций), дальше им пользуются и
   * ambient-строка, и блок неба */
  private _dayState: DayState = mkDayState()

  // ---- v35 «ИСКАТЕЛЬ»: фара-прожектор пикапа «БАРС» ----
  /** прожектор «БАРСА» горит (вычислительно — каждый кадр: игрок
   * за рулём пикапа И по-настоящему темно). Демаскирует ×1.75 */
  spotSearchOn = false
  /** свет создан лениво (как фонарик — без аллокаций до надобности) */
  private spotSpot: THREE.SpotLight | null = null
  // v258: фары/аварийки транспорта СНЯТЫ по репорту юзера
  // («выглядит жутко и не играбельно»): v256-блоки удалены
  private spotTarget: THREE.Object3D | null = null
  private _spotDir = new THREE.Vector3()
  private _spotPos = new THREE.Vector3()

  // ---- v36 «КАРАУЛ»: станковые НСВ-12,7 «УТЁС» ----
  /** все 6 пулемётов острова (4 вышки ИТК-9 + 2 гнезда «ЩИТА») */
  turrets: TurretState[] = []
  /** за каким сейчас игрок (null = пешком). Наводка = взгляд */
  mannedTurret: TurretState | null = null
  /** сколько ещё секунд вспышки очереди демаскируют стрелка */
  private turretGlowT = 0
  /** выстрелов из «УТЁСОВ» за матч (для live-тестов/статистики) */
  turretShots = 0

  // ---- v33 «НОЧНАЯ СМЕНА»: фонарик игрока ----
  /** фонарик включён (тумблер L; свет — конус SpotLight от
   * камеры). Ночью ДЕМАСКИРУЕТ: боты замечают игрока с ×1.55
   * дистанции — свет в глаза виден дальше, чем силуэт */
  flashlight = false
  /** свет создан лениво (первое включение — в кадре не аллоцируем) */
  private flashSpot: THREE.SpotLight | null = null
  private flashTarget: THREE.Object3D | null = null
  private _flashDir = new THREE.Vector3()
  /** счётчик переключений (для live-тестов) */
  flashlightToggled = 0

  // ---- v38 «СОВА»: ПНВ игрока ----
  /** ПНВ включён (тумблер N). ПАССИВНАЯ оптика: свет никуда не
   *  идёт — НЕ демаскирует (в отличие от фонарика ×1.55). Плата:
   *  батарея 90 с, «ЗАРЯ» слепит ×1.6, молния — пелена на миг */
  nvOn = false
  /** счётчик переключений (для live-тестов) */
  nvToggled = 0
  /** базовая экспозиция рендера (ultra 1.3 / high 1.22) — ПНВ
   *  умножает её на (1 + 1.55·darkK), выключение возвращает как было */
  private exposureBase = 1.22
  /** таймер между «пик-пик» низкого заряда (с) */
  private nvBeepT = 0
  /** палитра светильников уличных фонарей: день (как было) → ночь
   * (тёплый «натриевый» свет — emissive материала) */
  private _lampDay = new THREE.Color().setHex(0x6a6450)
  private _lampNight = new THREE.Color().setHex(0xffc878)

  constructor(canvas: HTMLCanvasElement, settings: GameSettings, callbacks: GameCallbacks) {
    this.settings = settings
    this.callbacks = callbacks
    // v75 «СВОБОДНЫЙ МИР»: ветка конструктора ниже (без самолёта)
    // v239 «ЗИМА»: отдельный режим — открытый мир зимой (та же карта
    // под снегом и льдом). Флаг — ДО сборки мира: тогда вода строится
    // льдом. «Бой» и «Свободный мир» зимний модуль не видят
    this.winterMode = settings.mode === 'winter'
    setWinter(this.winterMode)
    this.freeMode = settings.mode === 'free' || this.winterMode
    // v290 «ЭВАКУАЦИЯ»: отдельный режим-просмотр кат-сцены —
    // свободный мир без ботов, через 5 минут прилетает вертолёт
    this.victoryMode = settings.mode === 'victory'
    if (this.victoryMode) this.freeMode = true
    this.rand = mulberryRandom(20261024 + Math.floor(Math.random() * 100000))

    // ---------- рендерер (УЛЬТРА: ACES-тонмаппинг, мягкие тени, bloom) ----------
    let ultra = settings.quality === 'ultra'
    let hiQ = settings.quality !== 'low'
    // v203 GPU-детект: если хром ушёл в SwiftShader — предупредить
    // юзера (игра будет «на CPU»); см. gpudetect.ts
    // v291 «9-10 FPS»: софт-рендер (SwiftShader/llvmpipe — GPU нет
    // или драйвер упал) = принудительный ЛЕГЧАЙШИЙ режим (антиалиас
    // и тени — двойной проход рендера — убивают софт-рендер),
    // как бы ни были выставлены настройки
    if (detectGPU() === 'software') {
      ultra = false
      hiQ = false
      console.warn('[gpu] v291 СОФТ-РЕНДЕР: форсирую лёгкий режим (antialias/тени off, 0.66 разрешения)')
    }
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: hiQ, powerPreference: 'high-performance',
      // v293: preserveDrawingBuffer выключен — код фото-снимка ([P])
      // в игре отсутствует, а флаг заставлял окно хранить копию
      // каждого кадра. Если снимки вернутся — рендерить кадр прямо
      // перед toBlob в той же задаче
      preserveDrawingBuffer: false,
    })
    // v212 «КАРТА РАБОТАЕТ?»: имя GPU из WebGL-расширения
    // UNMASKED_RENDERER_WEBGL (политика Chrome: расширение доступно
    // только СОБСТВЕННОМУ контексту — снимаем СРАЗУ после создания
    // рендерера, до возможной потери контекста). Показывается в HUD
    // рядом с FPS: юзер ВИДИТ, чем рендерится игра (его вопрос
    // «работает ли моя видеокарта» — теперь ответ на экране).
    // Резерв: RENDERER WebGL1 (маскируется в «WebKit WebGL»), WebGL2
    // UNMASKED_VENDOR_WEBGL; пустая строка = браузер скрыл.
    try {
      const gl = this.renderer.getContext()
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      this.gpuInfo = ext
        ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '')
    } catch { this.gpuInfo = '' }
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    // v84 «РЕНДЕР ПАДАЕТ»: retina (dpr 2) = ×4 пикселей к замыву —
    // адаптивный масштаб на high проваливался к полу 0.55. Потолок
    // 1.5 на high (ultra оставлен 2 — выбор «качество>плавность»);
    // на обычных экранах (dpr 1) ничего не меняется
    // v260 «ФПС 14-17»: потолок high 1.5→1.25 — на 4K-ноутбуках
    // (dpr 2) 1.5 = 2.25× пикселей от Full-HD; с тенями 2048 это и
    // был главный пожиратель кадра. 1.25 почти неотличимо на глаз
    // (текст HUD не замыливается — он DOM, не WebGL), а GPU-нагрузка
    // падает на ~30%
    // v290 «РАЗРЕШЕНИЕ ТЕКСТУР»: пользовательский множитель на
    // pixelRatio рендера (1 = v289); 0.5 — «половинное разрешение»
    // (GPU-пикселей ×0.25, самый дешёвый способ поднять FPS),
    // 2 — супер-сэмплинг для мощных карт
    const texMul = settings.textureRes ?? 1
    // v291 «НИЗКИЕ = ДЕЙСТВИТЕЛЬНО НИЗКИЕ» (репорт: «ставил низкие
    // настройки — FPS не поднимался выше 9-10»): раньше low давал
    // pixelRatio 1.0 — на обычных мониторах (dpr 1) РАЗРЕШЕНИЕ НЕ
    // МЕНЯЛОСЬ ВООБЩЕ, сэкономить успевал только адаптивный полз
    // (0.55 в худшем случае, и тот медленно). Теперь low стартует
    // СРАЗУ на 0.66 (GPU-пикселей ×0.44 от полного) — плюс тени уже
    // выключены и антиалиас off: в 2.3× легче старта
    this.basePixelRatio = Math.min(window.devicePixelRatio || 1, ultra ? 2 : hiQ ? 1.25 : 0.66) * texMul
    this.renderer.setPixelRatio(this.basePixelRatio)
    // раньше shadowMap вообще не включался — тени не рисовались вовсе
    // v290 «НАСТРОЙКИ ТЕНЕЙ»: явное выключение даже на high/ultra
    // (пользователям со слабыми видеокартами; по умолчанию — как
    // было: hiQ)
    this.renderer.shadowMap.enabled = settings.shadows === 'off' ? false : hiQ
    // БАГФИКС v9: PCFSoftShadowMap удалён в three r186 (было молчаливое
    // предупреждение и откат к PCF) — ставим поддерживаемый тип явно
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // v195 ОПТИМИЗАЦИЯ «стабильный первый кадр»: шейдеры компилируются
    // при первом рендере объекта → микро-фризы по ходу матча (новое
    // оружие в руки, первый выстрел, первая машина). compile() заранее
    // проходит сцену и компилирует материалы в фоне ГПУ-драйвера.
    // Вызов тяжёлый (~0.5-2 с) — отложен на idle после первого кадра,
    // чтобы не задержать стартовую загрузку.
    setTimeout(() => {
      try { this.renderer.compile(this.scene, this.camera) } catch { /* сцена ещё пуста — не страшно */ }
    }, 4000)
    // v83: статистика (calls/tris) копится ЗА КАДР (сброс — руками в
    // update перед мировым проходом): двухпроходный рендер вьюмодели
    // не должен стирать числа мирового прохода — так live-замеры
    // честно показывают МИР+ВЬЮМОДЕЛЬ, как раньше показывали МИР
    this.renderer.info.autoReset = false
    if (hiQ) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping
      this.renderer.toneMappingExposure = ultra ? 1.3 : 1.22
    }
    this.exposureBase = ultra ? 1.3 : 1.22

    // ---------- сцена ----------
    this.scene = new THREE.Scene()
    const skyColor = new THREE.Color(0x9db8c9)
    this.scene.background = skyColor
    this.scene.fog = new THREE.Fog(skyColor, 140, ultra ? 1150 : hiQ ? 950 : 620)
    // v76 «ЦИКЛОН»: база тумана по качеству — фронтальная погода
    // теперь водит near/far КАЖДЫЙ КАДР (дождь придвигает, туман
    // сжимает до 250 м, ясность возвращает)
    this._fogBaseNear = 140
    this._fogBaseFar = ultra ? 1150 : hiQ ? 950 : 620

    this.camera = new THREE.PerspectiveCamera(settings.fov, window.innerWidth / window.innerHeight, 0.1, 3000)

    this.ambientLight = new THREE.HemisphereLight(0xdfeaf2, 0x6b7a5a, hiQ ? 1.05 : 0.85)
    this.scene.add(this.ambientLight)
    this.sunLight = new THREE.DirectionalLight(0xfff2dd, ultra ? 1.8 : hiQ ? 1.6 : 1.35)
    this.sunLight.position.set(300, 500, 200)
    if (hiQ) {
      this.sunLight.castShadow = true
      this.sunLight.shadow.mapSize.set(ultra ? 4096 : 2048, ultra ? 4096 : 2048)
      // компактнее фрустум — выше плотность текселей и меньше
      // «просвечивания» света сквозь стены и аки
      const ext = ultra ? 150 : 105
      this.sunLight.shadow.camera.left = -ext
      this.sunLight.shadow.camera.right = ext
      this.sunLight.shadow.camera.top = ext
      this.sunLight.shadow.camera.bottom = -ext
      this.sunLight.shadow.camera.far = 700
      this.sunLight.shadow.bias = -0.00035
      this.sunLight.shadow.normalBias = 0.11
      // v85 «МЕРЦАЮТ»: размер текселя карты теней в мире — для снапа
      // фрустума (см. sun follow ниже)
      this._shadowTexel = (2 * ext) / (ultra ? 4096 : 2048)
      // v84 «ФПС ПАДАЕТ»: карта теней солнца — самая дорогая часть
      // кадра (живой замер: ~90% времени рендера). Обновляем её ЧЕРЕЗ
      // КАДР (30 Гц): тень — медленно движущийся атрибут, глазу
      // незаметно, а цена теневого прохода падает вдвое. Контроль —
      // per-light autoUpdate/needsUpdate (WebGLShadowMap уважает оба)
      this.sunLight.shadow.autoUpdate = false
    }
    this.scene.add(this.sunLight)
    this.scene.add(this.sunLight.target)

    // IBL-окружение: металл оружия и оптика бликуют (PBR)
    // v180 «РЕАЛИСТИЧНОЕ НЕБО»: вместо синтетической RoomEnvironment —
    // HDRI-панорама Poly Haven (CC0): сцена получает физически
    // корректный свет неба одним файлом; пока он едет по сети и ПРИ
    // ЛЮБОМ СБОЕ — прежняя RoomEnvironment (игра не ломается).
    if (hiQ) {
      const pmrem = new THREE.PMREMGenerator(this.renderer)
      // v51 БАГФИКС «утечка IBL»: PMREMGenerator.dispose() освобождает
      // только ВНУТРЕННИЕ материалы/пинг-понг-таргет; render target,
      // ВОЗВРАЩЁННЫЙ fromScene (его .texture висит в scene.environment),
      // остаётся валидным и принадлежит вызывающему. На том же canvas
      // (тот же WebGL-контекст) каждая смена матча на high/ultra
      // оставляла в GPU ещё один HalfFloat-кубмап. Храним и диспозим
      const setEnv = (rt: THREE.WebGLRenderTarget) => {
        this.envRT?.dispose()
        this.envRT = rt
        this.scene.environment = rt.texture
      }
      let envReady = false
      const fallback = () => {
        if (envReady || this.disposed) return
        setEnv(pmrem.fromScene(new RoomEnvironment(), 0.04))
        this.scene.environmentIntensity = 0.5
      }
      // мгновенный старт — ни одного кадра без IBL
      fallback()
      // v180: RGBELoader + 2k .hdr (~6 МБ, не блокирует игру)
      // v185 «ЖИВОЕ НЕБО»: HDRI остаётся ТОЛЬКО IBL-окружением для
      // PBR (металл оружия/оптика бликуют физически корректно);
      // ВИДИМЫМ небом снова стал процедурный купол world.ts — он
      // меняет цвета и двигается вместе с солнцем, панорама-фото
      // зымораживала кадр. Сразу после PMREM исходную панораму
      // диспозим (кубмап хранит свою копию — минус ~24 МБ VRAM)
      new RGBELoader().load(
        '/assets/v180/hdri/sky_day_2k.hdr',
        (hdrTex) => {
          if (this.disposed) { hdrTex.dispose(); return }
          try {
            hdrTex.mapping = THREE.EquirectangularReflectionMapping
            setEnv(pmrem.fromEquirectangular(hdrTex))
            // HDRI-панорама ярче комнаты: 0.44 против 0.5 сохраняет
            // привычную общую освещённость (ACES уже включён выше)
            this.scene.environmentIntensity = 0.44
            envReady = true
            hdrTex.dispose()
            console.log('[sky] v185 ЖИВОЕ НЕБО: HDRI — только IBL для PBR; купол динамический (цвета+солнце+циррус)')
          } catch (e) {
            console.warn('[sky] HDRI-PMREM упал — остаётся комната', e)
            hdrTex.dispose()
          }
        },
        undefined,
        () => { /* сети нет — живём с фолбэком */ },
      )
      pmrem.dispose()
    }

    // ---------- мир ----------
    this.world = buildWorld(this.scene, settings.quality)
    // диагностический хук для живых аудитов (scripts/v*_live.js)
    if (typeof window !== 'undefined') {
      ;(window as unknown as { __terr?: (x: number, z: number) => number; __roads?: { ax: number; az: number; bx: number; bz: number; hw: number }[] }).__terr = terrainHeight
      ;(window as unknown as { __roads?: { ax: number; az: number; bx: number; bz: number; hw: number }[] }).__roads = ROAD_AXES
      ;(window as unknown as { __rc?: (o: THREE.Vector3, d: THREE.Vector3, max: number) => unknown }).__rc = raycastColliders
      // v55: водная поверхность (море/«ТИХОЕ») и OBB-рейкcast техники
      // для живых проб ГЭС и фикса «остров прозрачен для ИИ»
      ;(window as unknown as { __waterAt?: (x: number, z: number) => number | null }).__waterAt = waterSurfaceAt
      ;(window as unknown as { __rcVeh?: typeof raycastVehicle }).__rcVeh = raycastVehicle
      // v56 «КЛЁВ»: споты рыбалки — живой тест пресноводного улова
      ;(window as unknown as { __fishing?: { name: string; x: number; z: number; y: number; yaw: number }[] }).__fishing = FISHING_SPOTS
      // v163 «ПОЛИЦЕЙСКИЙ»: якоря гребней — живой тест проезда
      ;(window as unknown as { __bumps?: { x: number; z: number; y: number; ux: number; uz: number, h: number }[] }).__bumps = BUMP_SPOTS
      // v155 «МАРАФОН»: координаты систем для тест-агентов Playwright
      // (слалом/зипы/турели/города/день/погода — телепорты и проверки,
      // см. scripts/v155_marathon.js); v189: подземка убрана
      ;(window as unknown as { __probe155?: unknown }).__probe155 = {
        slalom: { x: SLALOM.x, z: SLALOM.z, dir: SLALOM.dir, len: SLALOM.len },
        ziplines: ZIPLINES.map((z: { ax: number; ay: number; az: number; bx: number; by: number; bz: number }) => ({ ax: z.ax, ay: z.ay, az: z.az, bx: z.bx, by: z.by, bz: z.bz })),
        turrets: TURRET_SPOTS.map((t: { x: number; y: number; z: number }) => ({ x: t.x, y: t.y, z: t.z })),
        towns: TOWNS_LAYOUT.map((t: { name: string; x: number; z: number; kind: string; radius: number }) => ({ name: t.name, x: t.x, z: t.z, kind: t.kind, radius: t.radius })),
        fishSpots: FISHING_SPOTS.map((s: { x: number; z: number; y: number }) => ({ x: s.x, z: s.z, y: s.y })),
        railway: { sx: RAILWAY.sx, sz: RAILWAY.sz, ux: RAIL_UX, uz: RAIL_UZ },
        cable: { ax: CABLECAR.ax, az: CABLECAR.az, bx: CABLECAR.bx, bz: CABLECAR.bz },
        drezinaSeat: { x: RAILWAY.sx + RAIL_UX * DREZ.startS, z: RAILWAY.sz + RAIL_UZ * DREZ.startS },
        park: { x: 120, z: 490 },
        terrainH: (x: number, z: number) => terrainHeight(x, z),
        fearIsland: { x: FEAR_ISLAND.x, z: FEAR_ISLAND.z, r: FEAR_ISLAND.r },
      }
      // v64 «ФАСАД»/v68 «КОЛОС»: сейфы/нории — для живых тестов
      // взлома и пуска грохота
      ;(window as unknown as { __safes?: { x: number; y: number; z: number; dial: number; opened: boolean }[] }).__safes = SAFES
      ;(window as unknown as { __noria?: { runT: number; grains: number; lever: { x: number; y: number; z: number }; lureR: number; belt: boolean } }).__noria = {
        get runT() { return ELEVATOR_ANIM.runT },
        get grains() { return ELEVATOR_ANIM.grains.length },
        lever: { x: ELEVATOR.x + ELEVATOR.leverDx, y: ELEVATOR.baseH + 1.2, z: ELEVATOR.z + ELEVATOR.leverDz },
        lureR: ELEVATOR.lureR,
        get belt() { return !!ELEVATOR_ANIM.beltTex },
      }
      // v65: подъёмник — для живых тестов (остановки/ездит/коллайдеры)
      ;(window as unknown as { __hoists?: unknown[] }).__hoists = HOISTS
      // v53: коллайдеры вокруг точки — живая дефектовка лестниц
      ;(window as unknown as { __cn?: (x: number, z: number) => unknown[] }).__cn = collidersNear
      ;(window as unknown as { __rc2?: (p: THREE.Vector3, r: number, h: number, fy: number) => unknown }).__rc2 = (p, r, h, fy) => resolveCollisions(p, r, h, fy)
      // v54-DEBUG (временный): кто толкнул — для живых проб лестницы
      ;(window as unknown as { __rcDbg?: unknown[] }).__rcDbg = __rcDbg
      ;(window as unknown as { __gh?: (x: number, z: number, fy: number) => number }).__gh = groundHeight
      ;(window as unknown as { __fh?: (x: number, z: number, fy: number) => number }).__fh = floorHeight
      ;(window as unknown as { __dc?: unknown[] }).__dc = dynamicColliders
    }

    // ---------- погода. v76 «ЦИКЛОН»: ФРОНТАЛЬНАЯ живая погода —
    // облачность/дождь/гроза/туман разворачиваются по графику
    // ключевых кадров (2-3 фронта за матч БР; в свободном мире
    // валы крутятся вечно). Все эффекты на СВЕТ/ТУМАН/НЕБО теперь
    // применяются КАЖДЫЙ КАДР (раньше — одна брошенная кость
    // на старте и статика на весь матч) ----------
    this.weather = new WeatherSystem(this.scene, settings.quality, this.rand,
      this.freeMode ? 'free' : 'br')
    // v166 «ПОГОДНЫЙ РЕАЛИЗМ»: лужи вдоль дорожной сети + споты
    // потёков на краях крыш зданий (по 2 на здание — у карниза);
    // семплер высоты — terrainHeight (лужа лежит на дороге)
    {
      const dripPts: { x: number; y: number; z: number }[] = []
      for (const t of this.world.towns) {
        for (const b of t.buildings) {
          if (dripPts.length >= 420) break
          const by = groundHeight(b.cx, b.cz, 999) + b.h
          dripPts.push({ x: b.cx + b.w / 2, y: by, z: b.cz })
          dripPts.push({ x: b.cx - b.w / 2, y: by, z: b.cz })
        }
      }
      this.weather.initPuddles(this.scene, settings.quality, ROAD_AXES,
        (x, z) => terrainHeight(x, z), dripPts)
      this.weather._gAt = (x, z) => terrainHeight(x, z)
      // v167: семплер ВЕРХА полотна — лужи/всплески лежат НА
      // асфальте (roadSurfaceY мостов → полотно дорог), не под ним
      this.weather._roadTopAt = (x, z) =>
        roadSurfaceY(x, z) ?? Math.max(
          terrainHeight(x, z),
          groundHeight(x, z, 999)) + 0.065
      // v169 «РАДУГА НА БЕНЗИНЕ»: пятна топлива у колонок АЗС
      // «Галоген» и резервуаров промысла «ВЫМПЕЛ» — на мокром
      // бетоне переливаются радужные плёнки (после initPuddles:
      // _roadTopAt уже переопределён на асфальт+0.065)
      this.weather.initFilms(this.scene, settings.quality, [
        { x: GAS_STATION.x - 2.6, z: GAS_STATION.z + 1.6, r: 2.0 },   // колонка запад
        { x: GAS_STATION.x + 2.6, z: GAS_STATION.z + 1.6, r: 2.3 },   // колонка восток
        { x: 30, z: 345, r: 3.0 },   // резервуар промысла 1
        { x: 42, z: 334, r: 2.6 },   // резервуар промысла 2
      ])
    }
    this.weather.onThunder = dist => {
      // гром приходит с задержкой — как в жизни
      // v13 БАГФИКС: если матч уже закрыт (вышли в меню) — звук не играем
      // v14 БАГФИКС: задержка теперь СВЯЗАНА с дистанцией молнии
      // (dist/343 с) — раньше была случайная (близкая молния могла
      // греметь через 2.6 с, дальняя — через 0.7 с)
      setTimeout(() => { if (!this.disposed) audio.thunder(dist) }, dist / 343 * 1000)
    }
    // v76: стартовое состояние фронтов применяем сразу (первый
    // кадр чуть позже всё равно повторит) — чтобы первые секунды
    // матча (в самолёте) не были «ясными по ошибке»
    {
      const s0 = this.weather.stateAt(0)
      this.weather.cloudK = s0.cloud; this.weather.rainK = s0.rain
      this.weather.stormK = s0.storm; this.weather.fogK = s0.fog
    }
    this.ambientBase = this.ambientLight.intensity
    // v29 «ЗАКАТ»: база солнца + стартовое направление (погодные
    // множители теперь живут в кадре, а не спечены на старте)
    this._sunBase = this.sunLight.intensity
    this._sunDir.copy(SUN_DIR)
    this._sunOff.copy(SUN_DIR).multiplyScalar(173)

    // ---------- система эффектов (трассеры, декали, взрывы, свет) ----------
    this.effects = new EffectsSystem(this.scene, settings.quality)

    // ---------- v198 «МУЛЬТИПЛЕЕР»: приём сетевых событий ----------
    // чужой выстрел → трассер у всех; чужой килл → лента событий
    net.onShot = (x, y, z, dx, dy, dz) => {
      try {
        const from = new THREE.Vector3(x, y, z)
        const to = from.clone().add(new THREE.Vector3(dx, dy, dz).multiplyScalar(60))
        this.effects.spawnTracer(from, to)
      } catch { /* эффекты не готовы */ }
    }
    net.onKill = (by, victim) => {
      this.callbacks.onKillFeed?.({ killer: by, victim, weapon: 'СЕТЬ', t: performance.now() })
    }

    // ---------- пост-обработка (только УЛЬТРА): bloom ----------
    if (ultra) {
      this.composer = new EffectComposer(this.renderer)
      this.composer.addPass(new RenderPass(this.scene, this.camera))
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.38, 0.55, 0.86,
      )
      this.composer.addPass(this.bloomPass)
      this.composer.addPass(new OutputPass())
    }

    // ---------- системы ----------
    this.loot = new LootManager(this.scene, this.rand)
    if (!probeLite(3)) this.loot.spawnAll(this.world.lootSpots)   // v249.3: лайт-зонд lite=3 — без лута
    this.zone = new ZoneManager(this.scene, this.rand)
    // v75 «СВОБОДНЫЙ МИР»: стены зоны не рисуем (синий цилиндр
    // вокруг острова торчал бы из воды у берега); сам менеджер
    // живёт — его состояние просто никогда не тикает (update ниже
    // загейтен), а боты со ссылкой на зону отсутствуют
    if (this.freeMode) {
      this.zone.wallMesh.visible = false
      this.zone.nextWallMesh.visible = false
    }
    // v42 «ФАУНА»: олени (3 стада) + кабаны (5 одиночек); таран
    // кабана бьёт игрока и отбрасывает (как выстрел в спину)
    this.fauna = new FaunaSystem(this.scene, this.rand)
    // v200 «HQ-ФАУНА»: олень-elk (53 анимации), кабан, заяц — GLB
    // CC-BY вместо процедурных боксов; до загрузки — процедурные
    if (!probeLite(2)) this.fauna.requestHQ()   // v249.3: лайт-зонд lite=2 — процедурная фауна
    // v47 «СТАЯ»: 16 птиц (2 стаи чаек над бухтами + 2 стаи ворон
    // над лесами) + 10 бабочек на лугах; птицы отстреливаются
    this.birds = new BirdSystem(this.scene, this.rand)
    this.butterflies = new ButterflySystem(this.scene, this.rand)
    this.fauna.onPlayerDamaged = (dmg, dirX, dirZ, attacker) => {
      const actual = this.player.takeDamage(dmg, false)
      if (actual > 0) {
        // отброс от удара (горизонтальный импульс)
        this.player.vel.x += dirX * 6.5
        this.player.vel.z += dirZ * 6.5
        this.shakeT = 0.4; this.shakeAmp = 0.35
        // v49 БАГФИКС «индикатор тарана в мировых осях»: угол писался
        // из ВЕКТОРА ТОЛЧКА (от зверя СКВОЗЬ игрока — «от атакующего»)
        // и без поворота в экранные оси — удар с севера при взгляде на
        // восток рисовался дугой «в спину». Теперь — на АТАКУЮЩЕГО и в
        // экранной системе (та же формула, что у звука выстрелов ботов)
        this.damageDirs.push({ dir: this.player.viewYaw() + Math.PI - Math.atan2(-dirX, -dirZ), t: 1 })
        this.callbacks.onHUD?.(this.hudState())
        if (this.player.state === 'dead') {
          this.playerKiller = attacker
          this.callbacks.onKillFeed?.({ killer: attacker, victim: this.pn(), weapon: 'КЛЫКИ', t: performance.now() })
          this.endMatch(false)
        }
      }
    }
    // v75 «СВОБОДНЫЙ МИР»: ботов нет вовсе (BotManager с count=0 —
    // все его циклы/жеребьёнки вырождаются в пустоту, апдейт — noop)
    this.bots = new BotManager(this.scene, this.zone, this.world.colliders, audio, settings.difficulty, this.rand, this.freeMode ? 0 : settings.botCount)
    // v189: подземки нет — СТОРОЖА подземки и spawnUnderground убраны
    this.bots.assignDrops(
      // v59 БАГФИКС «робинзоны на острове»: ОСТРОВ «КАРАСЬ» участвовал
      // в жеребьёвке десанта — севший туда бот не мог сойти с суши
      // (добровольного заплыва не было) и наматывал пляж под ядом.
      // Остров — «территория игрока» (как шхеры), ботов туда не сажаем
      this.world.towns.filter(t => t.kind !== 'island'), this.rand)
    this.bots.effects = this.effects
    // v14: отсечение мешей ботов — по дальности тумана (было жёстко
    // 480 м: на high/ultra боты исчезали задолго до тумана, а стрелять
    // по ним было можно — снайперская игра >480 м была невозможна).
    // v76: туман теперь живой (фронт) — cullDist обновляется каждый
    // кадр вместе с погодой, НЕ одноразово на старте
    // v292 ОПТ-5: на low урезаем cullDist (590 → 350 м): туман low
    // (620 м) полностью прячет объекты уже на ~400 м, а draw calls
    // ботов (скелет+оружие ~15) и машин (~15-20) — главная нагрузка
    // слабого GPU. high/ultra — как было (дальний бой нужен)
    const cullCap = this.settings.quality === 'low' ? 350 : Infinity
    if (this.scene.fog instanceof THREE.Fog) this.bots.cullDist = Math.min(this.scene.fog.far * 0.95, cullCap)
    // v15: в тумане боты замечают игрока/друг друга заметно хуже
    // (v76: тоже каждый кадр — плавно с плотностью тумана)
    this.bots.detectMul = this.weather.visibilityK
    this.vehicles = new VehicleManager(this.scene, this.rand, this.world.towns, audio, settings.quality)
    // v152R: GLB-модели транспорта (текстуры автора, v147/v150) грузим
    // до спавна — прототипы должны быть готовы к buildVehicleModel;
    // непрогрузка не фатальна: spawn падает на процедурный фолбэк
    try { loadVehicles() } catch (e) { console.warn('[vehicles3d] load skip', e) }
    // v222 «БИТЫЕ МАШИНЫ»: фоновые развалины — СКАЧАННЫЕ raw-scan
    // (Destroyed Car 01/03/06/07 + Destroyed Cars; Sketchfab CC-BY →
    // Objaverse-HF), а НЕ клоны jeep/pickup из автопарка (репорт:
    // «фоновые не должны быть как клоны наших — скачать битые
    // непригодные, по графике как наши, но не в прямом смысле»).
    // Сканы грузим ПАРАЛЛЕЛЬНО транспорту; по готовности отложенная
    // пересборка меняет геометрические развалины v218 на сканы.
    if (!probeLite(4)) try { loadWrecks() } catch (e) { console.warn('[wrecks3d] load skip', e) }   // v253: лайт-зонд lite=4 — без сканов-развалин
    if (!probeLite(4)) loadWrecks().then(ok => {
      const n = ok ? upgradeWrecksToGLB(this.scene) : 0
      console.log(`[v222] развалины raw-scan: ${n} шт. (ok=${ok}; сканы вместо клонов jeep/pickup)`)
    }).catch(e => { console.warn('[v222] upgradeWrecks fail', e) })
    // v60 «ПЛАВНОСТЬ»: техника отсекается по той же дальности тумана
    // (900+ м — неразличимые точки; каждая машина ~15-20 draw calls)
    if (this.scene.fog instanceof THREE.Fog) {
      const vd = Math.max(300, this.scene.fog.far * 0.95)
      this.vehicles.cullDistSq = vd * vd
    }
    // v24 «ГЛУБИНА»: карьерные самосвалы «БЕГЕМОТ» — на берме у
    // серпантина и на съезде с Р-7 (медленные, но живучие)
    for (const ts of TRUCK_SPOTS) this.vehicles.spawnAt('truck', ts.x, ts.z, ts.yaw, this.rand)
    // v35 «ИСКАТЕЛЬ»: армейские пикапы «БАРС» — тюрьма/база/аэродром.
    // Прожектор (ночь) создаётся лениво при первой поездке ниже
    for (const ps of PICKUP_SPOTS) this.vehicles.spawnAt('pickup', ps.x, ps.z, ps.yaw, this.rand)
    // v59 «СТРЕЛА-2»: велосипеды «СТРЕЛА» — 8 точек (прокат парка,
    // веломастерская свалки, «бросили у дороги» по острову):
    // ТИХИЙ транспорт без мотора (стелс-разведка), 12.5 м/с, хрупкий
    for (const bs of BICYCLE_SPOTS) this.vehicles.spawnAt('bike', bs.x, bs.z, this.rand() * Math.PI * 2, this.rand)
    // v71 «КОНТУР»: ГСК — ГАРАНТИРОВАННЫЙ транспорт в проулке
    // гаражей (мотоцикл «ВЕПРЬ» у открытого бокса A1 + багги
    // «ШИЛО» восточнее): у запада не было ни колёса — карьер/
    // свалка/маяк до сих пор пешком
    for (const gs of GARAGE_SPOTS) this.vehicles.spawnAt(gs.kind, gs.x, gs.z, gs.yaw, this.rand)

    // v36 «КАРАУЛ»: станковые «УТЁСЫ» — связываем логику с моделями
    // (TURRET_SPOTS и world.turrets идут в одном порядке: 4 вышки
    // ИТК-9, затем 2 гнезда базы «ЩИТ» — построение в world.ts)
    this.turrets = TURRET_SPOTS.map((spot, i) => {
      const vis: TurretVisual | undefined = this.world.turrets[i]
      return {
        x: spot.x, z: spot.z, floorY: spot.y, baseYaw: spot.baseYaw, onTower: spot.onTower,
        head: vis?.head ?? new THREE.Group(),
        inner: vis?.inner ?? new THREE.Group(),
        muzzle: vis?.muzzle ?? new THREE.Vector3(),
        belt: TURRET.belt, heat: 0, locked: false, cooldown: 0, reloadT: 0, hotHold: 0,
      }
    })

    // v28 «ВЫСОТА»: кабины канатной дороги — циркулируют
    // Санаторий ↔ Обсерватория непрерывно весь матч
    this.cable = new CableCarSystem(this.scene, settings.quality !== 'low')
    // v269 «ЖИВОЙ КОСТЁР»: огонь у костра дозорного на мысу SIGNAL
    // (камни/брёвна стоят с world.ts — огня не было, ночью пост
    // тонул в темноте). Координаты — те же, что у каменного кольца
    // world.ts (fx = SIGNAL.x-2.5, fz = SIGNAL.z+6.5); высота — по
    // земле (groundHeight), чтобы огонь не висел и не тонул
    {
      const cfx = SIGNAL.x - 2.5, cfz = SIGNAL.z + 6.5
      const cfy = groundHeight(cfx, cfz, 999)
      this.campfire = createCampfire(this.scene, cfx, cfy + 0.05, cfz, settings.quality)
    }

    // v45 «ПРОКАТ»: посадка на аттракционы парка + ТИР «МИШЕНЬ»
    this.rides = new RideSystem(this.world.parkAnim)
    this.tir = new TirSystem(this.scene, settings.quality !== 'low')

    // v46 «МУРАВЕЙ»: катаемая дрезина на узкоколейке разъезда
    this.drezina = new DrezinaSystem(this.scene, settings.quality !== 'low')
    // v51 «ИКАР»: летающий мотодельтаплан на ВПП аэродрома «БЕРЁЗА»
    // (ВПП/ангары/вышка/конус построены v17 — локация 34 версии ждала
    // авиацию). Разбег на север от Ан-2, отрыв [S] на 17 м/с
    this.trike = new TrikeSystem(this.scene, settings.quality !== 'low', audio, {
      onCrash: (pos, hadPilot) => {
        // катастрофа: полноценный взрыв (игрок/боты/техника вокруг,
        // с v51 — и осколки по машинам); фраги — пилоту, если он был
        audio.carExplosion(pos.distanceTo(this.player.eyePos()), this.sndDirAt(pos))
        this.explosion(pos, 9, 95, hadPilot, 'ИКАР', hadPilot ? undefined : 'ВЗРЫВ «ИКАРА»')
      },
      onPilotHurt: (dmg, reason) => {
        // жёсткая посадка без взрыва — урон и честная подпись
        this.player.takeDamage(dmg, false)
        if (this.player.hp <= 0 && this.phase !== 'over') {
          this.playerKiller = reason
          this.callbacks.onKillFeed?.({ killer: reason, victim: this.pn(), weapon: 'ИКАР', t: performance.now() })
          this.endMatch(false)
        }
      },
      onSplash: pos => {
        // v56: всплеск — на МЕСТНОМ уровне воды (море 0 / «ТИХОЕ» 6.5;
        // раньше — захардкоженные 0.3: над озером брызги висели бы
        // на 6 м ПОД корпусом)
        const splY = (waterSurfaceAt(pos.x, pos.z) ?? 0) + 0.3
        this.spawnParticles(new THREE.Vector3(pos.x, splY, pos.z), 0xd6e8f2, 14, 6)
        audio.explosion(pos.distanceTo(this.player.eyePos()), this.sndDirAt(pos))
        this.callbacks.onKillFeed?.({ killer: 'ВОДА', victim: 'МОТОДЕЛЬТАПЛАН «ИКАР»', weapon: 'ВОДА', t: performance.now() })
      },
    })
    // v252 «Ми-8»: ТРАНСПОРТНЫЙ ВЕРТОЛЁТ (выбор юзера, mamont nikita
    // CC-BY) на площадке БАЗЫ «ЩИТ» — вертикальный взлёт/висение/
    // разгон наклоном носа, до 210 км/ч, анимация несущего+хвостового
    this.heli = new HelicopterSystem(this.scene, settings.quality !== 'low', audio, {
      onCrash: (pos, hadPilot) => {
        audio.carExplosion(pos.distanceTo(this.player.eyePos()), this.sndDirAt(pos))
        this.explosion(pos, 11, 105, hadPilot, 'Ми-8', hadPilot ? undefined : 'ВЗРЫВ «Ми-8»')
      },
      onPilotHurt: (dmg, reason) => {
        this.player.takeDamage(dmg, false)
        if (this.player.hp <= 0 && this.phase !== 'over') {
          this.playerKiller = reason
          this.callbacks.onKillFeed?.({ killer: reason, victim: this.pn(), weapon: 'Ми-8', t: performance.now() })
          this.endMatch(false)
        }
      },
      onSplash: pos => {
        const splY = (waterSurfaceAt(pos.x, pos.z) ?? 0) + 0.3
        this.spawnParticles(new THREE.Vector3(pos.x, splY, pos.z), 0xd6e8f2, 18, 7)
        audio.explosion(pos.distanceTo(this.player.eyePos()), this.sndDirAt(pos))
        this.callbacks.onKillFeed?.({ killer: 'ВОДА', victim: 'ВЕРТОЛЁТ «Ми-8»', weapon: 'ВОДА', t: performance.now() })
      },
    })
    // v46 «РЫБАЛКА»: удочки на пирсе Каменки/понтонах карьера/пирсе санатория
    this.fishing = new FishingSystem(this.scene, settings.quality !== 'low', audio, this.loot, this.rand)
    // v52 «СТРЕЛА»: тросовый спуск со смотровой башни МЕТЕО — тележка/
    // физика (башня/трос/финиш — статика world.ts, миникарта тоже)
    this.zipline = new ZiplineSystem(this.scene, settings.quality !== 'low', audio)
    // v63 «ФИЛИН»: разведдрон в рюкзаке — запуск [V], FPV-камера,
    // батарея/радиус/метки врагов (физика — drone.ts)
    this.drone = new DroneSystem(this.scene, settings.quality !== 'low', audio)

    // ---------- v16 «ЗАПРАВКА»: взрывные бочки ----------
    this.barrels = new BarrelManager(this.scene, this.world.barrelSpots, this.rand)
    // v152R «ВОССТАНОВЛЕНИЕ»: конусы v141 — самперы высот (рельеф-
    // функция + пол подземки), пара конусов-«лежачих полицейских»
    // у АЗС и СТАРТ слаломной трассы; заезд стартует аркой СТАРТ
    setConeGroundSampler((x, z) => groundHeight(x, z, 999))
    setConeFloorSampler((x, z, fy) => floorHeight(x, z, fy))
    setConeTerrainSampler((x, z) => terrainHeight(x, z))
    this.cones = new ConeManager(this.scene, settings.quality !== 'low')
    this.cones.hooks = {
      onParticles: (at, color, count, speed) => this.spawnParticles(at, color, count, speed),
      onSound: kind => { if (kind === 'hit') audio.click() },
      onSlalomCone: (_cone, byPlayer) => {
        const msg = this.slalom.addPenalty(byPlayer)
        if (msg) this.callbacks.onEventToast?.('СЛАЛОМ', msg)
      },
    }
    this.slalom = new SlalomSystem(this.cones, this.scene)
    this.slalom.build()
    // v243 «СНЕГОВИКИ И СУГРОБЫ»: снеговики у городов (сносятся
    // машиной/пулей/взрывом) + сугробы у дорог (машины продираются
    // с замедлением, пешеход вязнет). Только зимой
    this.snowmen = new SnowmanManager(this.scene, (x, z) => groundHeight(x, z, 999), this.rand, settings.quality !== 'low')
    this.snowmen.hooks = {
      onParticles: (at, color, count, speed) => this.spawnParticles(at, color, count, speed),
      onSound: (kind, power) => { void kind; audio.crash(power * 0.6) },
      onSnowmanDown: () => { /* место для будущей статистики */ },
    }
    this.drifts = new DriftManager(this.scene, (x, z) => groundHeight(x, z, 999), this.rand)
    this.drifts.hooks = {
      onParticles: (at, color, count, speed) => this.spawnParticles(at, color, count, speed),
    }
    this.barrels.hooks = {
      onExplode: (pos, byPlayer) => this.explosion(pos, 8.5, 100, byPlayer, 'БОЧКА'),
      onParticles: (pos, color, count, speed) => this.spawnParticles(pos, color, count, speed),
    }

    // ---------- ОПТИМИЗАЦИЯ: пул частиц ----------
    // 140 мешей создаётся один раз и переиспользуется:
    // взрывы больше не аллоцируют геометрию/материалы на лету
    // (раньше это давало фризы и «дёрганья» GC при бомбардировке)
    {
      const POOL = 140
      for (let i = 0; i < 3; i++) {
        this.poolGeos.push(new THREE.SphereGeometry(0.06 + i * 0.025, 4, 3))
      }
      for (let i = 0; i < POOL; i++) {
        const geo = this.poolGeos[i % 3]
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })
        const mesh = new THREE.Mesh(geo, mat)
        mesh.visible = false
        mesh.frustumCulled = false
        this.scene.add(mesh)
        this.particlePool.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.8, grav: 6 })
      }
    }
    this.vehicles.hooks = {
      // v219 «АРЕНА»: у машины — ХЛОПОК газобака + звон металла,
      // не «арт-бомба» с сабом на 3 секунды (репорт: «звучит как бомба»)
      onExplosion: (pos, byPlayer) => {
        audio.carExplosion(pos.distanceTo(this.player.eyePos()), this.sndDirAt(pos))
        this.explosion(pos, 9, 120, byPlayer, 'ВЗРЫВ МАШИНЫ')
      },
      // v19 «ПЕРЕКАТ»: водитель-бот гибнет в салоне (броня не спасает
      // от детонации бензобака); килл-фид — честный «ВЗРЫВ МАШИНЫ»
      onDriverDeath: bot => {
        const res = this.bots.damageBot(bot, 250, false, 'ВЗРЫВ МАШИНЫ', 'ВЗРЫВ МАШИНЫ')
        if (res.killed) this.checkMatchEnd()
      },
      onParticles: (pos, color, count, speed) => this.spawnParticles(pos, color, count, speed),
      onRunOver: (bot, dmg, byPlayer, driverName) => {
        // v20 «РАЗБЕГ»: за рулём бот (или пустая машина катится) —
        // жертва калечится так же; килл-фид — имя водителя
        if (!byPlayer) {
          if (driverName) {
            this.bots.damageBot(bot, dmg, false, driverName, 'АВТОМОБИЛЬ')
          } else {
            this.bots.damageBot(bot, dmg, false, 'МАШИНА', 'АВТОМОБИЛЬ')
          }
          return
        }
        // v14: оружие передаётся в damageBot — килл-фид пишется ОДИН раз
        const res = this.bots.damageBot(bot, dmg, false, this.pn(), 'АВТОМОБИЛЬ')
        this.player.stats.damage += res.actual
        if (res.killed) this.notePlayerKill(bot.name, false)
      },
      // v20 «РАЗБЕГ»: наезд на игрока — урон, отброс по курсу машины,
      // тряска камеры; гибель — килл-фид с виновником
      onPlayerRunOver: (dmg, killer, dirX, dirZ) => {
        this.player.takeDamage(dmg, false)
        // отброс по вектору удара (посчитан в vehicles: «от машины»+
        // «по ходу»), стены не пускают (resolveCollisions)
        this.player.pos.x += dirX * 2.6
        this.player.pos.z += dirZ * 2.6
        resolveCollisions(this.player.pos, 0.33, 1.8, this.player.pos.y)
        // тряска как от близкого взрыва
        this.shakeT = Math.max(this.shakeT, 0.5)
        this.shakeAmp = Math.max(this.shakeAmp, 0.42)
        this.shakeCount++
        if (this.player.state === 'dead' && this.phase !== 'over') {
          this.playerKiller = killer
          this.callbacks.onKillFeed?.({ killer, victim: this.pn(), weapon: 'АВТОМОБИЛЬ', t: performance.now() })
          this.endMatch(false)
        }
      },
      onPlayerCrash: dmg => {
        this.player.takeDamage(dmg, false)
        if (this.player.state === 'dead' && this.phase !== 'over') {
          this.playerKiller = 'АВАРИЯ'
          this.endMatch(false)
        }
      },
      // v49 «ФОРМА»: машина задевает зверя на скорости — олень/кабан/
      // заяц получают урон от тарана (как боты), тушу сносит с курса;
      // с туши, как при охоте, падает «Дичь жареная».
      // v56 БАГФИКС «мимо кабана»: hit-тест был кругом r 1.79 от
      // ЦЕНТРА машины (v55 перевёл ботов/игрока на OBB — фауну
      // забыли): грузовик (габарит до 3.55 м от центра) чиркал зверя
      // передним углом БЕЗ удара, мото — наоборот «била» за габаритом.
      // Теперь — честный OBB с запасом 0.7 м, как у ботов
      onFaunaHit: (x, z, y, speed, fwdX, fwdZ, byPlayer, yaw, kind) => {
        const he = vehHalfExtents(kind ?? 'jeep')
        const cyy = Math.cos(yaw ?? 0), syy = Math.sin(yaw ?? 0)
        for (const a of this.fauna.animals) {
          if (!a.alive) continue
          if (Math.abs(a.pos.y - y) > 2.2) continue
          const dx = a.pos.x - x, dz = a.pos.z - z
          const lx = dx * cyy - dz * syy
          const lz = dx * syy + dz * cyy
          if (Math.abs(lx) > he.hx + 0.7 || Math.abs(lz) > he.hz + 0.7) continue
          // v51 БАГФИКС «мясорубка для фауны»: ботам v49 завёл кулдаун
          // 0.9 с + резолвер после толчка, зверям — нет: медленная
          // машина долбила выжившего кабана КАЖДЫЙ КАДР (задвоение
          // stats.damage), а толчок 2 м без резолвера заносил тушу
          // (и «Дичь» с неё) сквозь стену
          if (a.hitCd > 0) continue
          a.hitCd = 0.9
          const dmg = 55 + Math.abs(speed) * 8
          const res = this.fauna.damage(a, dmg)
          if (res.actual > 0) {
            // тушу сносит с траектории машины + из стен
            a.pos.x += fwdX * 2.0
            a.pos.z += fwdZ * 2.0
            resolveCollisions(a.pos, 0.4, 1.0, a.pos.y)
            if (byPlayer) this.player.stats.damage += res.actual
            if (res.killed) {
              const label = a.kind === 'elk' ? 'ЛОСЬ' : a.kind === 'deer' ? 'ОЛЕНЬ' : a.kind === 'fox' ? 'ЛИСА' : 'ЗАЯЦ'
              const n = a.kind === 'elk' ? 5 : a.kind === 'deer' ? 3 : 1
              for (let i = 0; i < n; i++) {
                const ang = this.rand() * Math.PI * 2
                this.loot.spawn({ kind: 'heal', id: 'meat', amount: 1 },
                  a.pos.x + Math.cos(ang) * 1.15, Math.max(a.pos.y + 0.12, 0.35),
                  a.pos.z + Math.sin(ang) * 1.15, 'common')
              }
              this.callbacks.onKillFeed?.({ killer: byPlayer ? this.pn() : 'МАШИНА', victim: label, weapon: 'АВТОМОБИЛЬ', t: performance.now() })
            }
          }
        }
      },
    }
    this.player = new PlayerController(audio)
    // v80 «СТВОЛЫ КАК В РЕАЛЕ»: настоящий арсенал (Quaternius, CC0)
    // грузится локально из /models/weapons; боты ждут его вместе с
    // солдатским китом, вьюмодель и лут подписаны сами (singleton)
    if (!probeLite(2)) loadRealGuns()   // v249.3: лайт-зонд lite=2 — без арсенала
    // v171 «KENNEY-ПРИРОДА»: тест-зона — деревья/кусты/трава/цветы
    // из Nature Kit (CC0, стиль = парк машин); поляна за ЛУГОВЫМ,
    // решение «оставить по всей карте» — за игроком
    // v217 «УДАЛИ ВСЕ ДЕРЕВЬЯ БУКВАЛЬНО»: процедурная страховка-лес
    // (конусы v191) — НЕ вызывается: деревьев нет с первого кадра.
    // procforest.ts остаётся в дереве (не импортируется здесь).
    if (!probeLite(7)) this.initNatureIsland()   // v258-тест: lite=7 — без деревьев
    // v239 «ЗИМА»: следы на снегу (игрок, звери, машины), снегопад,
    // список домов («под крышей» следов нет). Снег на материалах —
    // обходом сцены в update() каждые 2 с (природа, машины и кит
    // солдата подгружаются позже конструктора)
    if (this.winterMode) {
      this.snowTracks = new SnowTracks(this.scene, settings.quality, groundHeight)
      this.snowfall = new Snowfall(this.scene, settings.quality)
      // v240 «СВЕЖИЙ СНЕГ»: дым над трубами «топящихся» домов,
      // блёстки на снегу, туман над льдом, позёмка у земли,
      // сосульки на карнизах, пул пара дыхания игрока
      this.chimneySmoke = new ChimneySmoke(this.scene, CHIMNEY_SPOTS)
      this.chimneyMelt = new ChimneyMelt(this.scene, this.chimneySmoke.warm(), groundHeight)
      this.snowGlints = new SnowGlints(this.scene, settings.quality, groundHeight)
      this.iceFog = new IceFog(this.scene, settings.quality, iceTopAt)
      this.snowDrift = new SnowDrift(this.scene, settings.quality)
      this.breathSteam = new BreathSteam(this.scene)
      // v244: сосульки — по краю кровли, рядами; на «low» реже вдвое
      this.icicles = buildIcicles(this.scene, ICICLE_HOMES, settings.quality === 'low' ? 0.5 : 1)
      // v244 «НОВОГОДНИЕ ЁЛКИ»: украшения (гирлянды/шары/звёзды/отсветы)
      this.xmasDecor = new FirDecor(this.scene)
      // v241 «СНЕГ ИДЁТ»: гало вокруг солнца/луны, снег с веток,
      // выхлоп машин, проталины у топящихся труб
      this.sunHalo = new SunHalo(this.scene)
      // v244: список деревьев — реальные пихты (setTrees в placeXmasTrees);
      // NATURE_SPOTS — старый лес, удалённый в v217 (снег сыпался «из воздуха»)
      this.snowShed = new SnowShed(this.scene, settings.quality, [])
      this.vehicleExhaust = new VehicleExhaust(this.scene, 40)
      this.chimneyMelt = null   // после chimneySmoke.warm() ниже
      for (const t of this.world.towns) {
        for (const b of t.buildings) {
          this._roofSpots.push({
            x: b.cx, z: b.cz, w: b.w / 2 + 0.3, d: b.d / 2 + 0.3,
            c: Math.cos(-b.rot), s: Math.sin(-b.rot),
            y1: groundHeight(b.cx, b.cz, 999) + b.h,
          })
        }
      }
      this.player.onFootprint = (x, y, z, yaw) => {
        if (this.underRoof(x, y, z) || inTunnelVoid(x, y, z)) return
        this.snowTracks?.addFootprint('boot', x, y, z, yaw)
      }
      // v243 «СУГРОБЫ»: пешеход вязнет в сугробах (−55% в глубоком)
      this.player.onDriftSink = (x, z) => this.drifts.sinkAt(x, z)
      // v240: пар дыхания игрока — в общий пул (снос ветром внутри)
      this.player.onBreath = (x, y, z, vx, vy, vz, power) => {
        this.breathSteam?.emit(x, y, z, vx, vy, vz, power)
      }
      this.fauna.onTrack = (a, side) => {
        // v241: пар из ноздрей зверя (виден в мороз у близких зверей)
        if (a.pos.distanceToSquared(this.camera.position) < 3600) {
          const nose = a.kind === 'deer' ? 0.85 : 0.3
          const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw)
          this.breathSteam?.emit(a.pos.x + fx * nose, a.pos.y + nose * 0.8, a.pos.z + fz * nose,
            fx * 0.5, 0.3, fz * 0.5, 0.5)
        }
        if (this.underRoof(a.pos.x, a.pos.y, a.pos.z)) return
        const kind: FootKind = a.kind === 'deer' || a.kind === 'elk' ? 'hoof' : a.kind === 'hare' ? 'hare' : 'paw'
        const lat = a.kind === 'hare' ? 0.05 : a.kind === 'elk' ? 0.22 : a.kind === 'deer' ? 0.17 : 0.09
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw)
        this.snowTracks?.addFootprint(kind, a.pos.x + fx * 0.2 + fz * side * lat, a.pos.y,
          a.pos.z + fz * 0.2 - fx * side * lat, a.yaw, 0.72)
      }
      this.vehicles.hooks.onSnowTrack = (v, k) => {
        if (this.underRoof(v.pos.x, v.pos.y, v.pos.z)) return
        const ex = vehHalfExtents(v.kind)
        const tyreW = v.kind === 'truck' ? 0.32 : v.kind === 'moto' ? 0.12 : v.kind === 'bike' ? 0.07 : 0.25
        this.snowTracks?.addVehicleTrack(v.pos.x, v.pos.y, v.pos.z, v.yaw + (v.slideYaw ?? 0), ex.hx, ex.hz, tyreW, k)
      }
    }
    // v219 «АРЕНА» ДИАГНОСТИКА (одноразовый лог для live-зондов):
    // стекло в проёмах / обгорелые GLB / счётчики мира
    try {
      let glass = 0, burntGLB = 0
      this.scene.traverse(m => {
        const mm = m as unknown as { isMesh?: boolean; material?: THREE.Material | THREE.Material[] }
        if (!mm.isMesh || !mm.material) return
        const mats = Array.isArray(mm.material) ? mm.material : [mm.material]
        for (const mt of mats) if (mt.transparent && (mt.opacity ?? 1) <= 0.35) glass++
      })
      this.scene.traverse(o => {
        if (o.type !== 'Group') return
        let dark = 0, meshes = 0
        o.traverse(m => {
          const mm = m as unknown as { isMesh?: boolean; material?: THREE.Material | THREE.Material[] }
          if (!mm.isMesh) return
          meshes++
          const mats = Array.isArray(mm.material) ? mm.material : [mm.material]
          for (const mt of mats) if ((mt as unknown as { color?: { getHex(): number } }).color?.getHex() === 0x1a1b1e) dark++
        })
        if (dark > 0 && meshes >= 8) burntGLB++
      })
      console.log(`[v219] стекло(прозрачное)=${glass}, обгорелых-GLB=${burntGLB}`)
    } catch { /* диагностика не критична */ }
    // v201 «HQ-ВЕТРОГЕНЕРАТОР»: HQ-турбины на все 5 башен; процедурные
    // роторы (this.world.turbines) глохнут — их вращает модель (микшер
    // BladesAction). До загрузки/при ошибке — прежние роторы крутятся
    this.windfarmHQ = new WindfarmHQ()
    // v221: скрываемый список = роторы (крутятся в scene) + процедурные
    // турбины целиком (башни/гондолы в staticRoot) — при успехе HQ
    // ВСЁ старое удаляется, двойной системы больше нет
    this.windfarmHQ.apply(this.scene, [...this.world.turbines, ...this.world.windProc])
    // v175 «ИСХОДНОЕ КАЧЕСТВО»: HQ-колесо обозрения «Припять» +
    // деревянные окна на домах + Node_Art-деревья в рощу
    this.initHQProps()
    this.player.sensitivity = settings.sensitivity
    this.player.fovBase = settings.fov
    this.playerNick = (settings.nick ?? '').trim() || 'ВЫ'
    // v54: урон от игрока отличаем от чужого по нику (атрибуция агрессии
    // в damageBot — после чужого взрыва бот больше не получает позицию игрока)
    this.bots.playerNick = this.playerNick
    this.player.attachViewModel(this.camera)
    this.scene.add(this.camera)
    // v168 «КАПЛИ НА СТЕКЛЕ»: план перед камерой (1-е лицо) — капли
    // дождя и потёки на «лобовом стекле»; слой 0 (не вьюмодельный
    // проход), depthTest false → поверх кабины, под стволом
    {
      const cv = document.createElement('canvas')
      cv.width = 256; cv.height = 144
      const tex = new THREE.CanvasTexture(cv)
      tex.colorSpace = THREE.SRGBColorSpace
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false,
      })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
      mesh.position.set(0, 0, -0.32)
      mesh.scale.setScalar(2.6)   // ×запас на FOV-спринт/freefall
      mesh.frustumCulled = false
      mesh.renderOrder = 8
      mesh.visible = false
      mesh.layers.set(0)
      this.camera.add(mesh)
      this.dropsOverlay = { mesh, tex, cv, drops: [], t: 0, k: 0, muds: [] }
    }
    // v83 «ПЕРСОНАЖ КАК У БОТОВ»: тело игрока — SWAT из того же кита
    // (loadSoldierKit — синглтон, боты делят его же); виден в виде от
    // третьего лица [X], в FP скрыт. Ствол в руках — настоящий,
    // сменяется по активному слоту (как у ботов — по линии кистей)
    loadSoldierKit().then(kit => {
      if (!kit || this.disposed) return
      const ch = createSoldierVisual(kit, 'fists', () => 0.5)
      ch.visible = false
      this.scene.add(ch)
      this.playerChar = ch
      this.playerCharAnim = (ch.userData.soldier ?? null) as SoldierAnim | null
      // v285 «ПЕРЕКАТ ЛЁЖА»: Space в prone — ролл (клип + рывок
      // корпуса в сторону движения / назад на месте). Рывок —
      // короткий импульс горизонтальной скорости (1.6 м за окно
      // клипа), коллизии не обходим — рывок мал и только по земле
      this.player.onProneRoll = () => {
        if (this.player.state !== 'ground' || !this.player.grounded) return
        if (this.playerRollCd > 0) return
        this.playerRollCd = 1.4
        // v286 «РОЛЛ ВЛЕВО/ВПРАВО»: A зажата — перекат ВЛЕВО
        // (Rifle_Prone_Roll_Left, netX +1.13), D — вправо (прежнему
        // Rifle_Prone_Roll, netX −1.10); без модификатора — вправо
        const k = this.player.keys
        const rollLeft = !!k['KeyA'] && this.playerCharAnim?.actions.proneRollL
        this.playOneShot(rollLeft ? 'proneRollL' : 'proneRoll', 1.1)
        const dir = this.player.lookDir()
        dir.y = 0
        if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1)
        dir.normalize()
        // направление рывка — куда смотрим (обычно перекат «от себя»
        // вбок/назад; смещение подогнано под длину клипа ~1.6 м);
        // влево — рывок в ЛЕВУЮ сторону корпуса (right = f×up)
        if (rollLeft) {
          const left = new THREE.Vector3(-dir.z, 0, dir.x) // поворот на +90°
          this.player.pos.addScaledVector(left, 1.2)
        } else {
          this.player.pos.addScaledVector(dir, 1.2)
        }
      }
      // v84: меши головы — в FP камера сидит внутри черепа: скрыть,
      // иначе меш головы изнутри (или его обрезка) загораживает вид
      const heads: THREE.Mesh[] = []
      ch.traverse(o => {
        const m = o as THREE.Mesh
        if (m.isMesh && /head/i.test(m.name)) heads.push(m)
      })
      this.playerCharHeads = heads
      this.setPlayerCharWeapon(this.player.activeWeapon().id)
      // v274 «НАДЕВАЕТСЯ НА ПЕРСОНАЖА» (репорт юзера «когда надеваешь
      // шлем и бронежилет»): скачанные GLB крепятся к КОСТЯМ рига
      // (mixamorig): шлем — Head, жилет — Spine1. Уровни брони 1-3
      // (constants VESTS/HELMETS) получают РАЗНЫЕ модели:
      //   шлем: 1 MICH 2001 · 2 K6-3 · 3 CVC (лётный, выбор юзера)
      //   жилет: 1 Military Vest · 2 6Б5 «Улей» · 3 Combat Vest
      // Подгон по скелету: высота головы рига ~0.24 м, груди ~0.5 м;
      // модель нормируется к цели, репивот — низ на 0, центр XZ в 0.
      // updatePlayerGear() показывает/прячет по inv.*Level (вызов
      // из applyPickup ниже и при смене вида [X]).
      const head = ch.getObjectByName('mixamorigHead')
      const chest = ch.getObjectByName('mixamorigSpine1') ?? ch.getObjectByName('mixamorigSpine')
      if (head && chest) {
        const defs: { slot: 'helm' | 'vest'; lvl: 1 | 2 | 3; file: string; bone: THREE.Object3D; targetM: number }[] = [
          { slot: 'helm', lvl: 1, file: 'helmet_mich2001.glb', bone: head, targetM: 0.26 },
          { slot: 'helm', lvl: 2, file: 'helmet_k6_3.glb', bone: head, targetM: 0.26 },
          { slot: 'helm', lvl: 3, file: 'helmet_cvc.glb', bone: head, targetM: 0.26 },
          { slot: 'vest', lvl: 1, file: 'vest_military.glb', bone: chest, targetM: 0.46 },
          { slot: 'vest', lvl: 2, file: 'vest_6b5.glb', bone: chest, targetM: 0.46 },
          { slot: 'vest', lvl: 3, file: 'vest_combat.glb', bone: chest, targetM: 0.46 },
        ]
        for (const d of defs) {
          void (async () => {
            try {
              const { getGLTFLoader } = await import('./gltfLoaders')
              getGLTFLoader().load(`/models/equipment/${d.file}`, g => {
                if (this.disposed) return
                const first = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
                const wrap = new THREE.Group()
                wrap.add(first)
                wrap.updateMatrixWorld(true)
                const bb = new THREE.Box3().setFromObject(wrap)
                const size = bb.getSize(new THREE.Vector3())
                const k = d.targetM / Math.max(size.y, 0.01)
                wrap.scale.setScalar(k)
                wrap.updateMatrixWorld(true)
                const b2 = new THREE.Box3().setFromObject(wrap)
                const c = b2.getCenter(new THREE.Vector3())
                first.position.set(-c.x, -b2.min.y, -c.z)
                wrap.updateMatrixWorld(true)
                wrap.traverse(o => {
                  const m = o as THREE.Mesh
                  if (m.isMesh) { m.castShadow = true; m.receiveShadow = false }
                })
                wrap.visible = false
                d.bone.add(wrap)
                this.playerGear.set(`${d.slot}${d.lvl}`, wrap)
                this.updatePlayerGear()
              }, undefined, () => { /* нет модели — просто нет */ })
            } catch { /* загрузчик не поднялся */ }
          })()
        }
      } else {
        console.warn('[gear] v274: кости Head/Spine не найдены — экипировка не крепится')
      }
    })
    // v80→v83: настоящие стволы подгрузились — у тела игрока в руках
    // тоже настоящий (прототип в кэше подменён)
    onRealGunsLoaded(() => { if (this.playerCharAnim) this.setPlayerCharWeapon(this.playerCharW) })
    // v83: вьюмодель — на СЛОЕ 1 (рендерится отдельным проходом поверх
    // мира с чистой глубиной — см. update()); полусфера освещает оба
    // слоя, чтобы ствол не был силуэтом во втором проходе
    this.ambientLight.layers.enable(1)
    // v89 «ИСХОДНОЕ КАЧЕСТВО»: текстурным (Phong) вьюмодлям нужен
    // НАПРАВЛЕННЫЙ свет — полусфера одна давала плоскую серую
    // картинку (VLM: «однотонная заготовка» при живых текстурах
    // 12/12 map). vmSun — слой 1 только, теней не бросает
    this.vmSun = new THREE.DirectionalLight(0xfff4e2, 1.15)
    this.vmSun.position.set(0.6, 1.2, 0.8)
    this.vmSun.layers.set(1)
    this.vmSun.castShadow = false
    this.scene.add(this.vmSun)

    // v274 «РОДНОЙ КУПОЛ» (репорт юзера «нужно скачать новый парашют»):
    // GLB Parachute Simple (CC-BY, 398v, Sketchfab) — вместо процедурной
    // «лапши» v58. Модель (~9×5.4 м в оригинале) нормируется к размаху
    // 6.4 м (как было), подвес на высоте 4.35 м; ГЛАВНОЕ: до загрузки
    // GLB купол — прежний процедурный (игра не ждёт модель), после —
    // подмена содержимого canopyG. Фазы snivel/inflate/flying работают
    // как раньше: стример на «сосиске», купол виден с раскрытия.
    this.playerChute = new THREE.Group()
    this.playerChute.rotation.order = 'YXZ'
    const canopyG = new THREE.Group()
    canopyG.name = 'canopy'
    canopyG.position.y = 4.35
    this.playerChute.add(canopyG)
    // стропы: от кромок купола к подвесной (плечи на +1.5)
    // v60 «ПЛАВНОСТЬ»: 8 строп одним LineSegments — 1 draw call
    const lineMat = new THREE.LineBasicMaterial({ color: 0x333333 })
    const linePts: number[] = []
    for (const [lx, lz] of [[-3.1, -1.25], [3.1, -1.25], [-3.1, 1.25], [3.1, 1.25], [-1.6, -1.25], [1.6, -1.25], [-1.6, 1.25], [1.6, 1.25]] as [number, number][]) {
      linePts.push(lx * 0.28, 1.5, lz * 0.28, lx, 4.2, lz)
    }
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3))
    this.playerChute.add(new THREE.LineSegments(lg, lineMat))
    // стример на фазе «сосиска» — как v58
    const streamer = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.1, 4.2),
      new THREE.MeshLambertMaterial({ color: 0xf0f0e8, side: THREE.DoubleSide }),
    )
    streamer.name = 'streamer'
    streamer.position.set(0, 3.1, -2.4)
    streamer.visible = false
    this.playerChute.add(streamer)
    this.playerChute.visible = false
    this.scene.add(this.playerChute)
    // v274: фолбэк-«лапша» (на случай если GLB не пришёл) + подмена
    // GLB-куполом по готовности
    const buildFallbackCanopy = () => {
      const g = new THREE.Group()
      const cellW = 6.4 / 7
      const cols = [0xd8c8a0, 0xc26034, 0xd8c8a0, 0x8a3a2a, 0xd8c8a0, 0xc26034, 0xd8c8a0]
      for (let i = 0; i < 7; i++) {
        const cell = new THREE.Mesh(
          new THREE.BoxGeometry(cellW * 0.93, 0.3, 2.6),
          new THREE.MeshLambertMaterial({ color: cols[i], side: THREE.DoubleSide }),
        )
        cell.position.set(-3.2 + cellW * (i + 0.5), -Math.abs(i - 3) * 0.1, 0)
        cell.rotation.x = -0.06
        g.add(cell)
      }
      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.5, 0.9),
        new THREE.MeshLambertMaterial({ color: 0xe8b83a, side: THREE.DoubleSide }),
      )
      tail.position.set(0, 0.1, -1.7)
      g.add(tail)
      return g
    }
    canopyG.add(buildFallbackCanopy())
    void (async () => {
      try {
        const { getGLTFLoader } = await import('./gltfLoaders')
        getGLTFLoader().load('/models/props/parachute.glb', g => {
          if (this.disposed) return
          const first = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
          const wrap = new THREE.Group()
          wrap.add(first)
          wrap.updateMatrixWorld(true)
          const bb = new THREE.Box3().setFromObject(wrap)
          const size = bb.getSize(new THREE.Vector3())
          // нормировка к размаху 6.4 м (масштаб по макс. горизонтали),
          // репивот: центр XZ в 0, НИЗ купола на y=0 (стропы идут к низу)
          const k = 6.4 / Math.max(size.x, size.z)
          wrap.scale.setScalar(k)
          wrap.updateMatrixWorld(true)
          const b2 = new THREE.Box3().setFromObject(wrap)
          const c = b2.getCenter(new THREE.Vector3())
          first.position.set(-c.x, -b2.min.y, -c.z)
          wrap.updateMatrixWorld(true)
          wrap.traverse(o => {
            const m = o as THREE.Mesh
            if (m.isMesh) {
              m.castShadow = true; m.receiveShadow = false
              for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
                const sm = mat as THREE.MeshStandardMaterial
                if (sm && 'side' in sm) sm.side = THREE.DoubleSide
              }
            }
          })
          // подмена: фолбэк-«лапша» OUT, GLB-купол IN (на той же высоте)
          for (const ch of [...canopyG.children]) canopyG.remove(ch)
          canopyG.add(wrap)
          canopyG.position.y = 4.35
          console.log('[chute] v274 GLB-купол: ', (g.scene.name || 'parachute'), `${size.x.toFixed(1)}×${size.y.toFixed(1)}×${size.z.toFixed(1)}м → 6.4м размах`)
        })
      } catch { /* остаёмся на фолбэке */ }
    })()

    // v58 «ДЕСАНТ»: посадка — тост + звук + тряска (жёсткая) и
    // смерть от удара о землю (раньше урона от посадки не было вовсе)
    this.player.onLanding = (l) => {
      audio.windSet(0)
      audio.stopAmbient()
      // v59: узел ветра снесён stopAmbient — разрешаем стартовать
      // заново при следующем выходе в падение (вышка/ИКАР/трос)
      this.windOn = false
      // v285 «ТРИ ФАЗЫ ПРЫЖКА» (PRP): посадка — фаза jumpDown (короткий
      // подсед once; для воды/парашюта не играет — там свои позы).
      // v286: пистолетные прыжки (Pistol_Jump/_Run) и длинный прыжок
      // содержат посадку ВНУТРИ клипа — jumpDown не дублируем
      if (!l.water && this.player.state === 'ground'
        && this.playerOneShot !== 'pistolJump' && this.playerOneShot !== 'pistolJumpRun'
        && this.playerOneShot !== 'jumpLong') {
        this.playOneShot('jumpDown', 0.45)
      }
      // v59: узел ветра снесён stopAmbient — разрешаем стартовать
      // заново при следующем выходе в падение (вышка/ИКАР/трос)
      this.windOn = false
      if (l.water) {
        this.callbacks.onEventToast?.('ПРИВОДНЕНИЕ', 'урона нет — но вы мокрый')
        return
      }
      if (l.soft) {
        this.callbacks.onEventToast?.('МЯГКАЯ ПОСАДКА', `${l.vy.toFixed(1)} м/с — как в учебнике`)
      } else {
        this.callbacks.onEventToast?.('ЖЁСТКАЯ ПОСАДКА', `−${Math.round(l.dmg)} HP · ${l.vy.toFixed(1)} м/с`)
        this.shakeT = Math.max(this.shakeT, 0.4)
        this.shakeAmp = Math.max(this.shakeAmp, 0.3)
        audio.hardLanding()
      }
      // разбился насмерть — честная запись в килл-фид + конец матча
      if (this.player.hp <= 0 && this.phase !== 'over') {
        this.playerKiller = 'ЖЁСТКАЯ ПОСАДКА'
        this.callbacks.onKillFeed?.({ killer: 'ЗЕМЛЯ', victim: this.pn(), weapon: 'ПАРАШЮТ', t: performance.now() })
        this.endMatch(false)
      }
    }

    // колбэки ботов
    this.bots.onKillFeed = (killer, victim, weapon) => {
      this.callbacks.onKillFeed?.({ killer, victim, weapon, t: performance.now() })
      // проверяем конец матча
      this.checkMatchEnd()
    }
    // v13: бот бросил гранату — снаряд летит к последней позиции цели
    this.bots.onBotGrenade = (bot, targetPos) => {
      const origin = new THREE.Vector3(bot.pos.x, bot.pos.y + 1.5, bot.pos.z)
      // баллистика: время полёта ~1.5 с, компенсация гравитации гранаты (12 м/с²)
      const T = 1.5
      const vel = targetPos.clone().sub(origin).divideScalar(T)
      vel.y += 0.5 * 12 * T
      const geo = new THREE.SphereGeometry(0.12, 8, 6)
      const mat = new THREE.MeshLambertMaterial({ color: 0x4a5d3a })
      const m = new THREE.Mesh(geo, mat)
      m.position.copy(origin)
      this.scene.add(m)
      this.grenades.push({ mesh: m, vel, fuse: 3.1, fromPlayer: false, thrower: bot.name })
      if (targetPos.distanceTo(this.player.pos) < 40) audio.molotovThrow()
    }
    // v13: пуля бота попала в машину — урон технике
    this.bots.damageVehicle = (v, dmg) => this.vehicles.damage(v, dmg, false)
    // v16: пуля бота попала во взрывную бочку — детонация
    this.bots.damageBarrel = (b, dmg, byPlayer) => this.barrels.damage(b, dmg, byPlayer)
    // v13: машины — укрытия в линии огня ботов
    this.bots.vehicles = this.vehicles.vehicles
    // v19 «ПЕРЕКАТ»: менеджер — боты могут уехать к зоне на машине
    this.bots.vehicleMgr = this.vehicles
    this.bots.onBotDeath = (bot, killer) => {
      // ящик смерти
      // v12 БАГФИКС: ящик ставится ТАМ, где погиб бот (палуба моста,
      // 2 этаж), а не по рельефу под ним; в воде — всплывает к поверхности,
      // чтобы лут не тонул на дне залива
      const contents = this.loot.deathCrateContents([bot.weaponId], Math.floor(this.rand() * 3))
      const crateY = Math.max(bot.pos.y - 0.05, -0.6)
      this.loot.spawnDeathCrate(bot.pos.x, crateY, bot.pos.z, contents)
    }
    this.bots.onPlayerDamaged = (dmg, dir, attacker, weaponId, headshot) => {
      const actual = this.player.takeDamage(dmg, headshot)
      audio.bodyHit()
      this.damageDirs.push({ dir, t: 1 })
      this.callbacks.onHUD?.(this.hudState())
      if (this.player.state === 'dead') {
        this.playerKiller = attacker
        // v285: смерть игрока — направление стрелявшего (клип PRP);
        // dir — направление урона (откуда прилетело), yaw убийцы ≈
        // viewYaw + π − dir (как в damageDirs выше)
        this.playerDeathFromYaw = this.player.viewYaw() + Math.PI - dir
        this.playerDeathHeadshot = headshot
        this.callbacks.onKillFeed?.({ killer: attacker, victim: this.pn(), weapon: WEAPONS[weaponId]?.name ?? '', t: performance.now() })
        this.endMatch(false)
      }
    }

    // игрок стреляет: с учётом модулей (глушитель уменьшает радиус слуха ботов)
    this.player.onShot = (w, dir, origin, eff) => {
      // v83: тело игрока (в TP) — окно «стреляет» для клипа Firing
      this.playerCharFireT = SOLDIER_FIRE_T
      // v42 «ФАУНА»: выстрел распугивает окрестных оленей/кабанов
      this.fauna.alert(origin.x, origin.z)
      // v47 «СТАЯ»: птицы снимаются с воды/земли и уходят в круг
      this.birds.alert(origin.x, origin.z)
      // v23 «ГОРН»: РПГ-7 — не хитскан: запускаем реактивную гранату
      // (дымный след, взрыв при встрече; взрывная волна — честная
      // physics-функция explosion())
      if (w.cls === 'launcher') {
        this.fireRocket(origin, dir, eff.hearRadius)
        // радиус слуха уже учтён: запуск РПГ слышно за 320 м
        this.bots.alertFromShot(origin, eff.hearRadius)
        return
      }
      // v31 «ЗАСОВ»: арбалет — не хитскан: летящий болт с гравитацией,
      // залипает в стенах и ПОДБИРАЕТСЯ обратно. Слышно за 24 м —
      // тетива тише пороха (эффективный «стелс» до подхода вплотную)
      if (w.cls === 'crossbow') {
        this.fireBolt(origin, dir)
        this.bots.alertFromShot(origin, eff.hearRadius)
        return
      }
      // v61 «ЗАРНИЦА»: сигнальный пистолет — тоже не хитскан: звезда
      // с баллистикой/шлейфом/светом. Выстрел «в небо» виден/слышен
      // на ПОЛКАРТЫ (радиус слуха 140 м + свет) — демаскирует, как
      // в жизни: вспышку видят все, кто под ней
      if (w.cls === 'flare') {
        this.fireFlare(origin, dir)
        this.bots.alertFromShot(origin, eff.hearRadius)
        return
      }
      this.fireHitscan(w, dir, origin, true, eff)
      // радиус уже учтён в effectiveStats: глушитель сжимает его до ~24 м
      this.bots.alertFromShot(origin, eff.hearRadius)
    }
    // v36 «КАРАУЛ»: ЛКМ за станковым «УТЁСом» — очередь 12.7 мм
    this.player.onTurretFire = () => this.turretFire()
    this.player.onMelee = () => this.meleeAttack()
    // v12 «ПАДЕНИЕ»: звук удара + смерть от падения
    this.player.onFallDamage = (dmg, killed) => {
      audio.bodyHit()
      this.hitMarkerT = 0
      this.hitDmgVal = Math.round(dmg)
      this.hitKillFlag = killed
      if (killed) this.hitMarkerT = 0.6
      if (killed && this.phase !== 'over') {
        this.playerKiller = 'ПАДЕНИЕ'
        this.endMatch(false)
      }
    }

    // ---------- самолёт ----------
    if (this.freeMode) {
      // v75 «СВОБОДНЫЙ МИР»: без самолёта — сразу на земле, в ЛУГОВОМ
      // (подбор точки без пересечений со зданиями — см. pickFreeSpawn)
      this.plane = null
      this.phase = 'playing'
      this.planeJumped = true
      this.pickFreeSpawn()
      this.applyFreeSpawn(false)
      audio.init()
      audio.setVolume(settings.volume)
      // никакого planeHum; лёгкий амбиент — тишина + птицы/дождь погоды
      // (ветер живёт на высоте, на земле он не запускается)
      this.player.setState('ground')
    } else {
      this.plane = new Plane(this.scene, this.rand)
      this.phase = 'plane'
      // v199 «ИНТРО»: каждый BR-матч открывается кинематографичным
      // облётом АН-2 (6с) — любой ввод (WASD/огонь/прыжок) пропускает
      this.introT = 0
      this.introTitle = false
      // боты сидят/стоят в салоне, пока самолёт летит
      this.bots.inPlanePose = (bot) => this.plane!.seatPose(bot.id)
      // игрок стоит в грузовом отсеке и смотрит в сторону открытой рампы
      const pd = this.plane.dir()
      this.player.yaw = Math.atan2(pd.x, pd.y)
      this.player.pitch = -0.15
      audio.init()
      audio.setVolume(settings.volume)
      audio.planeHum()
      this.player.setState('plane')
    }

    // события зоны
    this.zone.onWarn = () => audio.zoneWarning()
    this.zone.onPhaseChange = () => { /* ничего */ }
    // v18 «БАРРАЖ»: красная зона — сирена + боевой тост (боты в
    // круге убегают сами: проверка состояния в bots.ts каждый кадр)
    this.zone.onRedStart = (inside, _px, _pz) => {
      audio.siren()
      this.callbacks.onEventToast?.('КРАСНАЯ ЗОНА',
        inside ? 'ВЫ В КРУГЕ ОБСТРЕЛА — БЕГИТЕ КРАЙ' : 'поблизости артобстрел')
    }

    window.addEventListener('resize', this.onResize)
    // v61 «ПУСК»: потеря WebGL-контекста (свёрнутое окно/долгая
    // блокировка GPU/сброс драйвера/стриминговый кодек превью в чате,
    // который делит GPU) раньше вешала КАДРОВЫЙ ЦИКЛ НАВСЕГДА:
    // три-джи молча переставал рисовать, «игра не запускается»/
    // «чёрный экран». Теперь — флаг: кадры пропускаем (RAF живёт),
    // и при восстановлении контекста пересоздаём размеры/аспект
    this.canvasEl = canvas
    canvas.addEventListener('webglcontextlost', this.onCtxLost)
    canvas.addEventListener('webglcontextrestored', this.onCtxRestored)
  }

  // v61 «ПУСК»: канвас, потерявший контекст (см. конструктор)
  private canvasEl: HTMLCanvasElement | null = null
  /** true — WebGL-контекст потерян: кадры не рисуем, мир ждёт */
  contextLost = false

  private onCtxLost = (e: Event) => {
    e.preventDefault() // по спецификации — мы САМИ восстановимся
    this.contextLost = true
    // v295 «БЕЛЫЙ ЭКРАН С ОБЪЯСНЕНИЕМ»: потеря контекста (сброс
    // драйвера/перегрев GPU/обеднение памяти видеокарты) раньше
    // выглядела как тихий белый фон без подсказки. Говорим прямо,
    // что произошло и что игра ждёт восстановления (RAF жив).
    // Одна попытка в минуту: повторные событие и тост не спамят.
    const now = performance.now()
    if (!this.__ctxLostToastAt || now - this.__ctxLostToastAt > 60_000) {
      this.__ctxLostToastAt = now
      this.callbacks.onEventToast?.('СБРОС ВИДЕОКАРТЫ',
        'контекст WebGL потерян — ждём восстановления. Если не оживает: сверни и разверни окно')
    }
  }

  private __ctxLostToastAt = 0

  private onCtxRestored = () => {
    this.contextLost = false
    // v295: после сброса драйвера просим WebGL вернуть контекст
    // сами (обычно Chromium восстанавливает сам, но Neutralino-окно
    // без фокуса может ждать вечно — подталкиваем; если контекст
    // уже жив, вызов безвреден)
    try { this.renderer.forceContextRestore?.() } catch { /* контекст уже жив */ }
    // размеры/аспект могли «протухнуть» за время потери — пересчёт
    this.onResize()
    this.callbacks.onEventToast?.('ВИДЕОКАРТА ВОССТАНОВЛЕНА', 'контекст вернулся — продолжай')
  }

  private onResize = () => {
    // v61 «ПУСК»: окно 0×0 (сворачивание/стрим-превью/деление экрана
    // в некоторых режимах) давало aspect NaN — камера ломалась до
    // конца матча. Нулевые размеры просто игнорируем; v61-фикс по
    // итогам живого теста: НЕ-ЧИСЛА (undefined/NaN — встраивание в
    // чужие фреймы, экзотические браузеры) тоже отсекаем, иначе
    // aspect = NaN/NaN ломал камеру так же необратимо
    const w = window.innerWidth, h = window.innerHeight
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.composer?.setSize(w, h)
    this.applyRenderScale()
  }

  // применить текущий масштаб рендера (адаптивное разрешение)
  private applyRenderScale() {
    const pr = this.basePixelRatio * this.renderScale
    this.renderer.setPixelRatio(pr)
    this.composer?.setPixelRatio(pr)
  }

  // ------------------------------------------------------------
  // Матч
  // ------------------------------------------------------------
  start() { this.clock.start() }

  // v21: отладочный луч физики (тесты «усиков» ИИ-водителя, невидимые
  // препятствия) — доступен из консоли/Playwright
  probeRay(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number) {
    const hit = raycastColliders(
      new THREE.Vector3(ox, oy, oz),
      new THREE.Vector3(dx, dy, dz).normalize(),
      maxDist,
    )
    if (!hit) return null
    return {
      dist: +hit.dist.toFixed(2),
      point: [+hit.point.x.toFixed(1), +hit.point.y.toFixed(1), +hit.point.z.toFixed(1)],
      collider: { kind: hit.collider.kind, cx: +hit.collider.cx.toFixed(1), cz: +hit.collider.cz.toFixed(1), y0: +hit.collider.y0.toFixed(1), y1: +hit.collider.y1.toFixed(1), hx: hit.collider.hx, hz: hit.collider.hz, r: hit.collider.r, vehicle: !!hit.collider.vehicle, barrel: !!hit.collider.barrel },
    }
  }

  jumpFromPlane() {
    if (this.phase !== 'plane' || this.planeJumped) return
    // выходим через заднюю рампу — за кормой самолёта
    const p = this.plane!.rampExit()
    this.player.pos.set(p.x, p.y, p.z)
    this.planeJumped = true
    this.player.setState('freefall')
    // v58 «ДЕСАНТ»: на выходе НАСЛЕДУЕМ скорость самолёта (~52 м/с
    // по курсу) — десантник реально «отстаёт» от борта постепенно,
    // а раньше мгновенно повисал неподвижной точкой в потоке
    const pd = this.plane!.dir()
    this.player.ffVel.set(pd.x * 52, 0, pd.y * 52)
    this.player.flareT = -1
    this.player.chutePhase = 'flying'
    this.windOn = true
    audio.stopAmbient()
    audio.wind()
  }

  // ------------------------------------------------------------
  // v75 «СВОБОДНЫЙ МИР»: старт/возрождение без самолёта
  // ------------------------------------------------------------
  /** точка на улице ЛУГОВОЕ: на суше, вне радиусов зданий
   *  (перебор углов/дистанций до первой свободной — дёшево,
   *  один раз при старте режима) */
  private pickFreeSpawn() {
    const t = this.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') ?? this.world.towns[0]
    if (!t) return
    const clearR = (x: number, z: number): boolean => {
      if (waterSurfaceAt(x, z) !== null || terrainHeight(x, z) < 0.8) return false
      for (const b of t.buildings) {
        const rr = Math.hypot(b.w, b.d) / 2 + 1.2
        if (Math.hypot(x - b.cx, z - b.cz) < rr) return false
      }
      return true
    }
    // сначала улица — центральная площадка, потом по кольцам наружу
    const cands: { x: number; z: number; yaw: number }[] = []
    for (let ring = 0; ring <= 3; ring++) {
      const dist = t.radius * (0.25 + ring * 0.22)
      for (let a = 0; a < 16; a++) {
        const ang = a / 16 * Math.PI * 2
        const x = t.x + Math.cos(ang) * dist
        const z = t.z + Math.sin(ang) * dist
        if (!clearR(x, z)) continue
        cands.push({ x, z, yaw: Math.atan2(t.x - x, t.z - z) })
        if (cands.length >= 6) break
      }
      if (cands.length >= 6) break
    }
    const c = cands[0] ?? { x: t.x, z: t.z, yaw: 0 }
    this.freeSpawn = { x: c.x, y: terrainHeight(c.x, c.z) + 0.25, z: c.z, yaw: c.yaw }
  }

  /** поставить игрока в точку свободного мира (respawn=true —
   *  восстановление после гибели: HP/стамина/таймеры, снаряжение
   *  сохраняется, тост «ВОЗРОЖДЕНИЕ») */
  private applyFreeSpawn(respawn: boolean) {
    const p = this.player
    p.pos.set(this.freeSpawn.x, this.freeSpawn.y, this.freeSpawn.z)
    p.vel.set(0, 0, 0)
    p.ffVel.set(0, 0, 0)
    p.yaw = this.freeSpawn.yaw
    p.pitch = 0
    p.grounded = true
    p.setState('ground')
    if (respawn) {
      p.hp = 100
      p.boost = 0
      p.stamina = 100
      p.reloadTimer = 0
      p.healTimer = 0
      p.healItemId = null
      this.playerKiller = ''
      this.damageDirs.length = 0
      this.callbacks.onEventToast?.('ВОЗРОЖДЕНИЕ', 'ЛУГОВОЕ · снаряжение сохранено')
      this.callbacks.onHUD?.(this.hudState())
    }
  }

  /** v75: снятие игрока со ВСЕХ «посадочных мест» (машина/канатка/
   *  аттракцион/дрезина/удочка/дельтаплан/трос/дрон/пулемёт) —
   *  общий хвост endMatch и возрождения свободного мира */
  private detachPlayerFromAll() {
    // если игрок за рулём — высаживаем
    if (this.player.driving) {
      const v = this.vehicles.current()
      if (v) this.vehicles.exitPlayer(v, this.player)
      else this.cable.detachPlayer(this.player)   // v28: были в кабинке канатки
    }
    // v45 «ПРОКАТ»: были на колесе/карусели — освобождаем аттракцион
    // (панель HUD гаснет, дальше камера наблюдателя свободна)
    if (this.player.riding) this.rides.detachPlayer(this.player)
    // v46: дрезина/удочка — тоже освобождаем
    this.drezina.detachPlayer(this.player)
    this.fishing.detachPlayer(this.player)
    // v51 «ИКАР»: без пилота машина планирует и разбивается сама
    this.trike.detachPlayer(this.player)
    // v52 «СТРЕЛА»: с троса тоже сходим (если успели зацепиться)
    this.zipline.detachPlayer(this.player)
    // v63 «ФИЛИН»: борт приземляем (остаток батареи — в рюкзак)
    if (this.drone.active) {
      this.player.inv.droneCharge = this.drone.recall()
    }
    // v36 «КАРАУЛ»: за пулемётом — сходим (дальше камера наблюдателя
    // свободна, HUD не показывает панель «УТЁСА» после смерти)
    if (this.player.manning) this.exitTurret()
  }

  private endMatch(win: boolean) {
    // v75 «СВОБОДНЫЙ МИР»: матча нет — гибель (падение/кабан/
    //  утопление/огонь/взрыв) возрождает в ЛУГОВОМ. Все пути смерти
    //  игрока сходятся сюда, поэтому перехват один — здесь
    if (this.freeMode && !win) {
      this.detachPlayerFromAll()
      this.applyFreeSpawn(true)
      return
    }
    if (this.phase === 'over') return
    this.phase = 'over'
    this.detachPlayerFromAll()
    // v290 «ЭВАКУАЦИЯ ПОБЕДИТЕЛЯ» (репорт юзера): при победе в матче
    // НА ТОМ ЖЕ МЕСТЕ прилетает вертолёт: SWAT-парень выходит, салют
    // (Salute.fbx), победитель бежит → шагами в вертолёт → взлёт в
    // даль. Экран итогов НЕ спешим: сцена сама позовёт onMatchEnd в
    // начале взлёта (см. VictoryScene.start onDone)
    if (win && !this.victoryScene) {
      const eye = this.player.eyePos()
      const yaw = this.player.yaw
      // v291: РЕЖИССЁРСКАЯ 68-секундная кат-сцена (камера по планам
      // юзера). result уже собран ниже и позовёт onMatchEnd сразу —
      // поэтому в v291 показ отложен: game.update ждёт
      // victoryScene.showResult (63-я секунда, середина взлёта)
      this.victoryScene = new VictoryScene(this.scene, this.settings.quality !== 'low')
      this.victoryScene.start(eye.x, eye.z, yaw)
      this.victoryResultPending = true   // v291: не звать onMatchEnd сразу
    }
    const place = win ? 1 : this.bots.aliveCount() + 1
    const total = this.bots.bots.length + 1
    const st = this.player.stats
    const accuracy = st.shotsFired > 0 ? Math.round(st.shotsHit / st.shotsFired * 100) : 0
    const medals: string[] = []
    if (win) medals.push('🏆 ПОБЕДИТЕЛЬ')
    if (st.kills >= 8) medals.push('💀 МАССАКР')
    if (st.headshots >= 5) medals.push('🎯 ХЕДШОТЕР')
    if (!win && place <= 3) medals.push('🥉 ТОП-3')
    if (st.survivedTime >= 600) medals.push('⏱ ДОЛГОЖИТЕЛЬ')
    if (accuracy >= 40 && st.shotsFired >= 30) medals.push('⌖ СНАЙПЕР')
    this.result = {
      win,
      place,
      total,
      kills: st.kills,
      damage: Math.round(st.damage),
      time: Math.round(st.survivedTime),
      killer: this.playerKiller,
      accuracy,
      headshots: st.headshots,
      medals,
    }
    audio.stopAmbient()
    audio.stopRain()
    if (win) audio.win(); else audio.death()
    // v291 «РЕЖИССЁРСКАЯ КАТ-СЦЕНА»: экран итогов при победе НЕ
    // выскакивает сразу — ждём 63-ю секунду (взлёт вертолёта в
    // кадре), update() сам позовёт onMatchEnd. Проигрыш — как было
    if (win && this.victoryResultPending) return
    this.callbacks.onMatchEnd?.(this.result)
  }

  /** v15 «ПОЗЫВНОЙ»: имя игрока в килл-фиде/статистике */
  pn(): string { return this.playerNick }

  /** v15 «ШТУРМ»: игрок убил бота — серии, тосты, мёдали на лету.
   *  Вызывается из всех точек убийства (пуля, кулаки, взрыв,
   *  огонь, наезд) — одна логика вместо пяти копий */
  private notePlayerKill(victimName: string, headshot: boolean) {
    this.player.stats.kills++
    audio.killBeep()
    // v198 «МУЛЬТИПЛЕЕР»: своё убийство — в сеть (киллфид у всех)
    net.sendKill(net.nick, victimName, headshot ? 'В ГОЛОВУ' : 'ОРУЖИЕ')
    this.checkMatchEnd()
    const t = this.matchTime
    if (this.player.stats.kills === 1) {
      this.killChain = 1
      this.callbacks.onEventToast?.('ПЕРВАЯ КРОВЬ', 'жертва — ' + victimName)
    } else {
      this.killChain = (t - this.lastKillT < 16) ? this.killChain + 1 : 1
      if (this.killChain === 2) this.callbacks.onEventToast?.('ДУБЛЬ', '2 фрага за 16 секунд')
      else if (this.killChain === 3) this.callbacks.onEventToast?.('ТРОЙНАЯ', '3 фрага за 16 секунд')
      else if (this.killChain >= 4) this.callbacks.onEventToast?.('КРОВАВАЯ БАНЯ', `${this.killChain} фрага за 16 секунд`)
    }
    this.headChain = headshot ? this.headChain + 1 : 0
    if (this.headChain === 3) this.callbacks.onEventToast?.('МЕЖ ГЛАЗ', '3 хедшота подряд')
    if (this.player.stats.kills === 5) this.callbacks.onEventToast?.('ОХОТНИК', '5 фрагов за матч')
    if (this.player.stats.kills === 10) this.callbacks.onEventToast?.('ЭКСТЕРМИНАТОР', '10 фрагов за матч')
    this.lastKillT = t
  }

  // ------------------------------------------------------------
  // Режим наблюдателя: после смерти смотрим за ботами
  // ------------------------------------------------------------
  startSpectate() {
    if (this.phase !== 'over' || this.player.state !== 'dead') return
    this.spectating = true
    this.spectateBot = null
    this.cycleSpectate()
    // дождь продолжает шуметь и в наблюдении
    if (this.weather.rainK > 0.12) audio.startRain()
  }

  cycleSpectate() {
    if (!this.spectating) return
    const alive = this.bots.bots.filter(b => b.alive && !b.underground
      && b.state !== 'inplane' && b.state !== 'freefall' && b.state !== 'parachute')
    if (alive.length === 0) { this.stopSpectate(null); return }
    const idx = this.spectateBot ? alive.indexOf(this.spectateBot) : -1
    this.spectateBot = alive[(idx + 1) % alive.length]
  }

  private stopSpectate(winnerName: string | null) {
    if (!this.spectating) return
    this.spectating = false
    this.spectateBot = null
    if (winnerName && this.result) {
      this.result = { ...this.result, winner: winnerName }
    }
    audio.stopRain()
    this.callbacks.onSpectateEnd?.(winnerName)
  }

  private checkMatchEnd() {
    if (this.phase === 'over') {
      // v54 БАГФИКС «матч без наблюдателя не кончается»: если игрок
      // умер и НЕ нажал «НАБЛЮДАТЬ», боты доигрывали бой, а дальше
      // RAF-цикл вечно гонял мир (зона/боты/рендер) вхолостую —
      // result.winner не проставлялся НИКОГДА. Фиксируем победителя
      // и отдаём итоговый экран (onSpectateEnd показывает его и без
      // режима наблюдения)
      if (!this.spectating && !this.concluded && this.player.state === 'dead' && this.bots.aliveCount() <= 1) {
        this.concluded = true
        // v113 «СТОРОЖА» (v158): победитель — участник матча, не сторож
        const last = this.bots.bots.find(b => b.alive && !b.underground)
        if (this.result) this.result = { ...this.result, winner: last?.name ?? undefined }
        audio.stopRain()
        this.callbacks.onSpectateEnd?.(last?.name ?? null)
      }
      return
    }
    const alive = this.bots.aliveCount() + (this.player.state === 'dead' ? 0 : 1)
    // v75 «СВОБОДНЫЙ МИР»: победителя нет — 0 ботов не значит «последний
    //  выживший» (иначе матч «выигрывался» мгновенно)
    if (!this.freeMode && alive <= 1 && this.player.state !== 'dead') {
      this.endMatch(true)
    }
  }

  /** v54: ESC в режиме наблюдателя — выход с показом итога
   *  (HUD обещал «ESC — ВЫЙТИ», раньше клавиша открывала ПАУЗУ
   *  и выйти из наблюдения было нельзя вообще) */
  exitSpectate() {
    if (!this.spectating) return
    const alive = this.bots.bots.filter(b => b.alive && !b.underground
      && b.state !== 'inplane' && b.state !== 'freefall' && b.state !== 'parachute')
    const last = alive.length ? alive[alive.length - 1] : null
    this.stopSpectate(last?.name ?? null)
  }

  // ------------------------------------------------------------
  // Стрельба (hitscan + трассер)
  // ------------------------------------------------------------
  private fireHitscan(w: WeaponDef, dir: THREE.Vector3, origin: THREE.Vector3, fromPlayer: boolean, eff?: EffStats) {
    const pellets = w.pellets ?? 1
    // v49 БАГФИКС «точность 500%»: попадания/хедшоты считались ВНУТРИ
    // цикла дробин — один выстрел дробовика давал до 9 shotsHit при
    // ОДНОМ shotsFired (итоговый экран: «точность 300–800%», медали
    // «СНАЙПЕР»/«ХЕДШОТЕР» — одной очередью). Считаем не чаще одного
    // попадания/хедшота на нажатие спуска
    let pullHit = false
    let pullHead = false
    // v54 БАГФИКС «дробовик без ADS-механики»: конус дроби джиттерился
    // только базовым w.spread — прицеливание (×0.35), присед (×0.75),
    // коллиматор (×0.8), бег/спринт для дробовиков НЕ СУЩЕСТВОВАЛИ,
    // хотя прицел HUD честно сжимался. Теперь дробь считает по той же
    // полной формуле, что одиночные стволы (eff передаётся из tryFire;
    // турель без eff — базовый разброс как раньше)
    const pelletSpread = eff ? w.spread * eff.spreadMul * eff.stanceMul * eff.spreadDyn : w.spread
    // v260 «БАЛЛИСТИКА»: пуля — не луч, а снаряд. Хитскан остаётся
    // (мгновенная проверка коллизий надёжна), но ТОЧКА ПОПАДАНИЯ
    // смещается честной физикой за время полёта t = dist/bulletSpeed:
    //  • падение по гравитации: g/2·t² (у АКМ на 300 м — 0.8 м вниз);
    //  • снос ветром: ветер·t (боковой 9 м/с на 300 м — 3 м вбок!).
    // Мишени дальше w.range·2.2 не проверялись и раньше — физика
    // только договаривает, куда летит уже найденная точка. Дробь и
    // ближний бой (< 80 м, t < 0.25 с) — смещения ≤ 5 см, не трогаем
    const bulletV = Math.max(1, w.bulletSpeed || 400)
    const windNow = this.weather?.windMs ?? 0
    const [windDx, windDz] = this.weather?.windDir ?? [1, 0]
    const BALLISTIC_MIN = 80   // м — ниже этой дистанции физика невидима
    for (let i = 0; i < pellets; i++) {
      const d = dir.clone()
      if (pellets > 1) {
        d.x += (Math.random() - 0.5) * pelletSpread * 2.5
        d.y += (Math.random() - 0.5) * pelletSpread * 2.5
        d.z += (Math.random() - 0.5) * pelletSpread * 2.5
        d.normalize()
      }
      const maxDist = w.range * 2.2
      let hitDist = maxDist
      let hitPoint = origin.clone().addScaledVector(d, maxDist)
      let hitBot: Bot | null = null
      let head = false
      let hitVehicle: Vehicle | null = null
      // с землёй
      const groundHit = raycastTerrain(origin, d, maxDist)
      if (groundHit) { hitDist = groundHit.dist; hitPoint = groundHit.point }
      // с ботами (сферы)
      // v48: мёртвая ветка fromPlayer=false удалена — все вызовы
      // идут от игрока (турель/ствол), урон бот→игрок живёт СВОЕЙ
      // логикой в bots.ts; а «bot: null как Bot» при попадании
      // уводил обработку в ломаную ветку
      const targets: { pos: THREE.Vector3; bot: Bot }[] = []
      if (fromPlayer) {
        for (const b of this.bots.bots) {
          if (!b.alive || b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute') continue
          targets.push({ pos: b.pos, bot: b })
        }
      }
      for (const t of targets) {
        const bodyCenter = new THREE.Vector3(t.pos.x, t.pos.y + 1.1, t.pos.z)
        const headCenter = new THREE.Vector3(t.pos.x, t.pos.y + 1.78, t.pos.z)
        const bodyHit = raySphere(origin, d, bodyCenter, 0.55)
        const headHit = raySphere(origin, d, headCenter, 0.22)
        let dist = -1
        let isHead = false
        if (headHit >= 0 && (bodyHit < 0 || headHit < bodyHit)) { dist = headHit; isHead = true }
        else if (bodyHit >= 0) { dist = bodyHit }
        if (dist >= 0 && dist < hitDist) {
          hitDist = dist
          hitPoint = origin.clone().addScaledVector(d, dist)
          hitBot = t.bot
          head = isHead
        }
      }
      // v42 «ФАУНА»: животные — те же сферы, что у ботов (олень
      // крупнее, кабан ниже); ближе бота — перекрывает его
      let hitAnimal: Animal | null = null
      let animalHead = false
      if (fromPlayer) {
        const fa = this.fauna.raycastHit(origin, d, hitDist)
        if (fa) {
          hitDist = fa.dist
          hitPoint = origin.clone().addScaledVector(d, fa.dist)
          hitAnimal = fa.animal
          animalHead = fa.head
          hitBot = null
          head = false
        }
      }
      // v47 «СТАЯ»: птица — сфера 0.42 м (цель мелкая и в движении;
      // у земли её перекрывают стены/машины — проверки ниже)
      let hitBird: Bird | null = null
      if (fromPlayer) {
        const bb = this.birds.raycastHit(origin, d, hitDist)
        if (bb) {
          hitDist = bb.dist
          hitPoint = origin.clone().addScaledVector(d, bb.dist)
          hitBird = bb.bird
          hitBot = null
          head = false
          hitAnimal = null
          animalHead = false
        }
      }
      // стены, закрытые двери, стволы, скалы — пули сквозь них не летят
      const wallHit = raycastColliders(origin, d, hitDist)
      let hitWall: ReturnType<typeof raycastColliders> = null
      if (wallHit && wallHit.dist < hitDist) {
        hitDist = wallHit.dist
        hitPoint = wallHit.point
        hitBot = null
        head = false
        hitAnimal = null
        animalHead = false
        hitBird = null
        hitWall = wallHit
      }
      // транспорт (OBB)
      if (fromPlayer) {
        for (const v of this.vehicles.vehicles) {
          const t = raycastVehicle(v, origin, d)
          if (t !== null && t < hitDist) {
            hitDist = t
            hitPoint = origin.clone().addScaledVector(d, t)
            hitBot = null
            head = false
            hitAnimal = null
            animalHead = false
            hitBird = null
            hitVehicle = v
            hitWall = null
          }
        }
      }
      // v37 «ЗАПАДНЯ»: МИНА — расстреливаемая цель (сфера Ø0.64 у
      // земли): пуля по диску — мгновенная детонация. Умение сапёра:
      // заметил «усики» на дороге — снимай мину огнём издалека
      let hitMineIdx = -1
      if (fromPlayer && this.mines.length > 0) {
        for (let mi = 0; mi < this.mines.length; mi++) {
          const m = this.mines[mi]
          const c = new THREE.Vector3(m.pos.x, m.pos.y + 0.06, m.pos.z)
          const t = raySphere(origin, d, c, 0.32)
          if (t >= 0 && t < hitDist) {
            hitDist = t
            hitPoint = origin.clone().addScaledVector(d, t)
            hitBot = null
            head = false
            hitAnimal = null
            animalHead = false
            hitBird = null
            hitVehicle = null
            hitWall = null
            hitMineIdx = mi
          }
        }
      }
      // v45 «ПРОКАТ»: ТИР «МИШЕНЬ» — утка-поп-ап (сфера r 0.34,
      // только ПОДНЯТАЯ): пуля роняет мишень; каждое 3-е
      // попадание — приз на прилавок павильона
      let hitTirIdx = -1
      if (fromPlayer) {
        const tt = this.tir.raycastHit(origin, d, hitDist)
        if (tt) {
          hitDist = tt.dist
          hitPoint = origin.clone().addScaledVector(d, tt.dist)
          hitBot = null
          head = false
          hitAnimal = null
          animalHead = false
          hitBird = null
          hitVehicle = null
          hitWall = null
          hitMineIdx = -1
          hitTirIdx = tt.idx
        }
      }
      // v59 БАГФИКС «пули сквозь зеркало»: промах по воде рисовал
      // декаль на ДНЕ «ТИХОГО» и пыль в 4 м под поверхностью, трассер
      // прошивал зеркало (у РПГ с v56 — всплеск, а хитскан забыли).
      // Пустой выстрел (земля/мимо) над водой: пересечение луча с
      // МЕСТНЫМ зеркалом — трассер гаснет у поверхности, брызги
      let waterHitPoint: THREE.Vector3 | null = null
      if (!hitBot && !hitVehicle && !hitAnimal && !hitBird && hitMineIdx < 0 && hitTirIdx < 0 && !hitWall) {
        const wsEnd = waterSurfaceAt(hitPoint.x, hitPoint.z)
        if (wsEnd !== null && hitPoint.y < wsEnd && origin.y > wsEnd) {
          const t = Math.min(1, Math.max(0, (origin.y - wsEnd) / (origin.y - hitPoint.y)))
          waterHitPoint = origin.clone().lerp(hitPoint, t)
        }
      }
      // трассер-«штрих» летит от дула + импульсный свет
      // v260 «БАЛЛИСТИКА»: точка попадания съезжает вниз/вбок за
      // время полёта. Смещаем КОНЕЧНУЮ точку (трассер/декаль/урон
      // согласованы): hitDist у нас уже финальный (ближайшее
      // препятствие), время полёта от него и считаем
      if (hitDist > BALLISTIC_MIN && hitDist < 1200) {
        const t = hitDist / bulletV                     // сек полёта
        const drop = 0.5 * 9.81 * t * t                 // падение, м
        const drift = windNow * t * 0.55                // снос ветром (пуля быстрая — часть напора)
        hitPoint.y -= drop
        hitPoint.x += windDx * drift
        hitPoint.z += windDz * drift
        // урон тоже честный: цель дальше эффективной дальности —
        // пуля уже потеряла скорость/энергию (dmgFalloff ниже
        // делает то же для животных; тут общий случай)
      }
      const muzzle = origin.clone().addScaledVector(d, 0.9)
      this.effects.spawnTracer(muzzle, waterHitPoint ?? hitPoint, bulletV)
      // v198 «МУЛЬТИПЛЕЕР»: свой выстрел — эхо в сеть (без эха
      // своего пакета: хост-ретрансляция шлёт только ДРУГИМ)
      if (fromPlayer) net.sendShot(muzzle.x, muzzle.y, muzzle.z, d.x, d.y, d.z, w?.name ?? '?')
      if (fromPlayer) this.effects.muzzleFlash(origin, d)
      if (hitMineIdx >= 0) {
        // пуля прошила диск — детонация на месте (как расстрел мины
        // в жизни: снаряд бьёт по корпусу, срабатывает взрыватель)
        this.effects.impact(hitPoint, d.clone().negate(), 'metal')
        this.detonateMine(hitMineIdx)
      } else if (hitTirIdx >= 0) {
        // v45: утка сбита — щепки, счёт, приз на прилавок
        pullHit = true
        this.effects.impact(hitPoint, d.clone().negate(), 'ground')
        this.spawnParticles(hitPoint, 0xd8b830, 5, 1.2)
        audio.hitmarker()
        this.hitMarkerT = 0.3
        this.hitDmgVal = 0
        this.hitKillFlag = false
        this.hitSeqVal++
        const res = this.tir.hit(hitTirIdx)
        this.callbacks.onEventToast?.('ТИР «МИШЕНЬ»', `ПОПАДАНИЕ — ${res.hits}`)
        if (res.prize) {
          const spot = this.tir.prizeSpot
          for (const item of res.prize) {
            this.loot.spawn(item, spot.x + (this.rand() - 0.5) * 1.2, spot.y, spot.z + (this.rand() - 0.5) * 0.5, 'common')
          }
          this.callbacks.onEventToast?.('ТИР: ПРИЗ', 'на прилавке павильона')
        }
      } else if (hitVehicle) {
        this.vehicles.damage(hitVehicle, w.damage * 1.6, true)
        this.effects.impact(hitPoint, d.clone().negate(), 'metal')
        this.spawnParticles(hitPoint, 0xd8b840, 4, 2)
        audio.metalHit()
      } else if (hitAnimal && fromPlayer) {
        // v42 «ФАУНА»: охота — хитмаркер, урон, с туши падает «Дичь»
        pullHit = true
        const dmgFalloff = Math.max(0.45, 1 - hitDist / (w.range * 1.6))
        const dmg = w.damage * (animalHead ? 1.7 : 1) * dmgFalloff
        const res = this.fauna.damage(hitAnimal, dmg)
        this.player.stats.damage += res.actual
        audio.hitmarker()
        this.hitMarkerT = 0.3
        this.hitDmgVal = Math.round(res.actual)
        this.hitKillFlag = res.killed
        this.hitSeqVal++
        this.spawnParticles(hitPoint, 0x8a2020, 5, 0.7)
        if (res.killed) {
          // v43: лейбл и дичь по виду зверя (заяц — 1 кусок)
          const label = hitAnimal.kind === 'elk' ? 'ЛОСЬ' : hitAnimal.kind === 'deer' ? 'ОЛЕНЬ' : hitAnimal.kind === 'fox' ? 'ЛИСА' : 'ЗАЯЦ'
          const n = hitAnimal.kind === 'elk' ? 5 : hitAnimal.kind === 'deer' ? 3 : 1
          for (let i = 0; i < n; i++) {
            const ang = this.rand() * Math.PI * 2
            this.loot.spawn({ kind: 'heal', id: 'meat', amount: 1 },
              hitAnimal.pos.x + Math.cos(ang) * (hitAnimal.kind === 'hare' ? 0.7 : 1.15),
              Math.max(hitAnimal.pos.y + 0.12, 0.35),
              hitAnimal.pos.z + Math.sin(ang) * (hitAnimal.kind === 'hare' ? 0.7 : 1.15), 'common')
          }
          this.callbacks.onKillFeed?.({ killer: this.pn(), victim: label, weapon: w.name, t: performance.now() })
        }
      } else if (hitBird && fromPlayer) {
        // v47 «СТАЯ»: птица — перья, падение кувырком, килл-фид
        pullHit = true
        const res = this.birds.damage(hitBird, w.damage)
        this.player.stats.damage += res.actual
        audio.hitmarker()
        this.hitMarkerT = 0.3
        this.hitDmgVal = Math.round(res.actual)
        this.hitKillFlag = res.killed
        this.hitSeqVal++
        this.spawnParticles(hitPoint, 0xe8e4dc, 9, 1.1)
        if (res.killed) {
          const label = hitBird.kind === 'gull' ? 'ЧАЙКА' : 'ВОРОНА'
          this.callbacks.onKillFeed?.({ killer: this.pn(), victim: label, weapon: w.name, t: performance.now() })
        }
      } else if (hitBot) {
        if (fromPlayer) {
          // точность: попадание засчитано (по любому фрагу очереди)
          pullHit = true
          if (head) pullHead = true
          const dmgFalloff = Math.max(0.45, 1 - hitDist / (w.range * 1.6))
          const dmg = w.damage * (head ? w.headMul : 1) * dmgFalloff
          const res = this.bots.damageBot(hitBot, dmg, head, this.pn(), w.name)
          this.player.stats.damage += res.actual
          if (res.killed) this.notePlayerKill(hitBot.name, head)
          // v63 «ОБРАТНАЯ СВЯЗЬ»: цифра урона у точки попадания
          this.effects.spawnDmgNum(hitPoint, res.actual, res.killed, head)
          audio.hitmarker()
          this.hitMarkerT = 0.3
          this.hitDmgVal = Math.round(res.actual)
          this.hitKillFlag = res.killed
          this.hitSeqVal++
          this.spawnParticles(hitPoint, 0xa02020, 5, 0.7)
        } else {
          // бот стреляет в игрока — обрабатывается снаружи
        }
      } else if (hitWall) {
        // v16: пуля попала во взрывную бочку — урон (и детонация при пробитии)
        if (hitWall.collider.barrel) {
          const barrel = hitWall.collider.barrel as ExplosiveBarrel
          this.barrels.damage(barrel, w.damage * 1.5, fromPlayer)
          this.effects.impact(hitWall.point, hitWall.normal, 'metal')
          this.spawnParticles(hitPoint, 0xffb040, 4, 2)
          audio.metalHit()
        } else if (hitWall.collider.snowman) {
          // v243 «СНЕГОВИКИ»: пуля выбивает ком снега (снеговик
          // рассыпается при 0 HP — 2-3 магазина)
          const sm = hitWall.collider.snowman as Snowman
          this.snowmen.damage(sm, w.damage, fromPlayer)
          this.effects.impact(hitWall.point, hitWall.normal, 'wall')
        } else {
          // след от пули на стене + пыль
          this.effects.impact(hitWall.point, hitWall.normal, 'wall')
        }
      } else if (waterHitPoint) {
        // v59: пуля погасла у зеркала воды — брызги (без декали)
        this.spawnParticles(waterHitPoint, 0xcfe4f0, 4, 2.2)
      } else {
        // пыль от попадания в землю
        this.effects.impact(hitPoint, UP_NORMAL, 'ground')
      }
    }
    // v49: статы — строго один раз за нажатие (см. шапку метода)
    if (fromPlayer && pullHit) {
      this.player.stats.shotsHit++
      if (pullHead) this.player.stats.headshots++
    }
  }

  private meleeAttack() {
    // v26 «СОСНА»: ближний бой берёт урон/дальность/имя из АКТИВНОГО
    // оружия — мачете «ЛЕСНИК» (42 урона / 3 м) бьёт больнее и дальше
    // кулаков (18 / 2.2 м); замах озвучен свистом клинка
    const w = this.player.activeWeapon()
    const origin = this.player.eyePos()
    const dir = this.player.lookDir()
    audio.meleeSwing(w.id === 'machete')
    // v54 БАГФИКС «замах доставался дичи, а не бойцу»: три цикла
    // (фауна → птицы → боты) с ранними return били ПЕРВОГО прошедшего
    // проверку — заяц в 2.5 м «съедал» замах мачете, даже когда
    // вражеский бот стоял в 1 м прямо по центру прицела. Теперь
    // собираем ВСЕХ кандидатов и бьём БЛИЖАЙШЕГО (как у пуль)
    type MeleeCand = { kind: 'fauna' | 'bird' | 'bot'; dist: number; animal?: Animal; bird?: Bird; bot?: Bot }
    let best: MeleeCand | null = null
    // v42 «ФАУНА»: мачете добывает дичь не хуже пули (охота без
    // выстрела — шум распугивает стада на 130 м)
    for (const a of this.fauna.animals) {
      if (!a.alive) continue
      // v43: центр корпуса по виду (заяц приземистый)
      const bodyY = a.kind === 'deer' ? 0.9 * a.scale : a.kind === 'fox' ? 0.5 * a.scale : 0.3 * a.scale
      const d = a.pos.clone().add(new THREE.Vector3(0, bodyY, 0)).sub(origin)
      const dist = d.length()
      if (dist < w.range + 0.4) {
        const ang = d.normalize().angleTo(dir)
        if (ang < 1.0) {
          const wall = raycastColliders(origin, d, dist)
          if (wall && wall.dist < dist - 0.6) continue
          if (!best || dist < best.dist) best = { kind: 'fauna', dist, animal: a }
        }
      }
    }
    // v47 «СТАЯ»: мачете достаёт и присевшую птицу (ворона на земле)
    for (const bd of this.birds.birds) {
      if (!bd.alive) continue
      const d = bd.pos.clone().sub(origin)
      const dist = d.length()
      if (dist < w.range + 0.4) {
        const ang = d.normalize().angleTo(dir)
        if (ang < 1.0) {
          const wall = raycastColliders(origin, d, dist)
          if (wall && wall.dist < dist - 0.6) continue
          if (!best || dist < best.dist) best = { kind: 'bird', dist, bird: bd }
        }
      }
    }
    for (const b of this.bots.bots) {
      if (!b.alive || b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute') continue
      // v49 БАГФИКС «мачете сквозь броню машины»: ближний бой не
      // проверял вождение — водитель джипа получал 42 урона ЧЕРЕЗ
      // дверь/капот, хотя пули честно стопорятся об OBB кузова
      if (b.drivingVehicle) continue
      const d = b.pos.clone().add(new THREE.Vector3(0, 1.1, 0)).sub(origin)
      const dist = d.length()
      if (dist < w.range + 0.2) {
        const ang = d.normalize().angleTo(dir)
        if (ang < 0.9) {
          // БАГФИКС v9: кулаки больше не бьют сквозь стены и закрытые двери
          const wall = raycastColliders(origin, d, dist)
          if (wall && wall.dist < dist - 0.6) continue
          if (!best || dist < best.dist) best = { kind: 'bot', dist, bot: b }
        }
      }
    }
    if (!best) return
    // ---- удар по БЛИЖАЙШЕМУ кандидату ----
    if (best.kind === 'fauna' && best.animal) {
      const a = best.animal
      const res = this.fauna.damage(a, w.damage * 1.5)
      this.player.stats.damage += res.actual
      audio.hitmarker()
      audio.bodyHit()
      this.hitMarkerT = 0.3
      this.hitDmgVal = Math.round(res.actual)
      this.hitKillFlag = res.killed
      this.hitSeqVal++
      if (res.killed) {
        const label = a.kind === 'elk' ? 'ЛОСЬ' : a.kind === 'deer' ? 'ОЛЕНЬ' : a.kind === 'fox' ? 'ЛИСА' : 'ЗАЯЦ'
        const n = a.kind === 'elk' ? 5 : a.kind === 'deer' ? 3 : 1
        for (let i = 0; i < n; i++) {
          const ang2 = this.rand() * Math.PI * 2
          this.loot.spawn({ kind: 'heal', id: 'meat', amount: 1 },
            a.pos.x + Math.cos(ang2) * (a.kind === 'hare' ? 0.7 : 1.15),
            Math.max(a.pos.y + 0.12, 0.35),
            a.pos.z + Math.sin(ang2) * (a.kind === 'hare' ? 0.7 : 1.15), 'common')
        }
        this.callbacks.onKillFeed?.({ killer: this.pn(), victim: label, weapon: w.name, t: performance.now() })
      }
      return
    }
    if (best.kind === 'bird' && best.bird) {
      const bd = best.bird
      const res = this.birds.damage(bd, w.damage * 1.5)
      this.player.stats.damage += res.actual
      audio.hitmarker()
      audio.bodyHit()
      this.hitMarkerT = 0.3
      this.hitDmgVal = Math.round(res.actual)
      this.hitKillFlag = res.killed
      this.hitSeqVal++
      this.spawnParticles(bd.pos, 0xe8e4dc, 9, 1.1)
      if (res.killed) {
        const label = bd.kind === 'gull' ? 'ЧАЙКА' : 'ВОРОНА'
        this.callbacks.onKillFeed?.({ killer: this.pn(), victim: label, weapon: w.name, t: performance.now() })
      }
      return
    }
    if (best.bot) {
      const b = best.bot
      const res = this.bots.damageBot(b, w.damage, false, this.pn(), w.name)
      this.player.stats.damage += res.actual
      if (res.killed) this.notePlayerKill(b.name, false)
      // v63: цифра урона — взрыв/снаряд тоже отвечает
      this.effects.spawnDmgNum(new THREE.Vector3(b.pos.x, b.pos.y + 1.4, b.pos.z), res.actual, res.killed, false)
      audio.hitmarker()
      audio.bodyHit()
      this.hitMarkerT = 0.3
      this.hitDmgVal = Math.round(res.actual)
      this.hitKillFlag = res.killed
      this.hitSeqVal++
    }
  }

  // ------------------------------------------------------------
  // v49: безопасная дистанция спавна снаряда. Ракета/болт/граната
  // рождались на 0.6–0.9 м ПЕРЕД глазом — вплотную к тонкой
  // перегородке они материализовались уже ЗА ней (взрыв «сквозь
  // стену», болт в соседней комнате). Клампим вылет лучом от глаза
  // ------------------------------------------------------------
  private safeSpawnDist(origin: THREE.Vector3, dir: THREE.Vector3, want: number): number {
    let d = want
    const wall = raycastColliders(origin, dir, want + 0.05)
    if (wall && wall.dist < d) d = Math.max(0.12, wall.dist - 0.05)
    const terr = raycastTerrain(origin, dir, want + 0.05)
    if (terr && terr.dist < d) d = Math.max(0.12, terr.dist - 0.05)
    return d
  }

  /** v49: экранный угол на мировую точку (0 = впереди, +π/2 = справа)
   * — для стерео-панорамы взрывов/мин/молотова; та же формула, что у
   * звуковой подсветки ботов (soundDir) */
  private sndDirAt(p: THREE.Vector3): number {
    return this.player.viewYaw() + Math.PI - Math.atan2(p.x - this.player.pos.x, p.z - this.player.pos.z)
  }

  // ------------------------------------------------------------
  // v23 «ГОРН»: РПГ-7 — реактивная граната ПГ-7В
  // ------------------------------------------------------------
  private fireRocket(origin: THREE.Vector3, dir: THREE.Vector3, hearRadius: number) {
    void hearRadius
    const g = new THREE.Group()
    // кумулятивная голова (конус) + корпус двигателя + 4 перья
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.26, 10), new THREE.MeshLambertMaterial({ color: 0x4a5240 }))
    head.rotation.x = -Math.PI / 2
    head.position.z = -0.2
    g.add(head)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 8), new THREE.MeshLambertMaterial({ color: 0x39402f }))
    body.rotation.x = Math.PI / 2
    body.position.z = -0.06
    g.add(body)
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.07, 0.12), new THREE.MeshLambertMaterial({ color: 0x39402f }))
      const a = i / 4 * Math.PI * 2
      fin.position.set(Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0.06)
      fin.rotation.z = a
      g.add(fin)
    }
    // факел двигателя (аддитивный, мерцает)
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.5, 8),
      new THREE.MeshBasicMaterial({ color: 0xffb050, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    flame.rotation.x = Math.PI / 2
    flame.position.z = 0.28
    flame.name = 'flame'
    g.add(flame)
    // ориентация по курсу (нос модели в -Z, как у оружия)
    g.position.copy(origin).addScaledVector(dir, this.safeSpawnDist(origin, dir, 0.9))
    g.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0, 'YXZ')
    g.rotation.x = Math.asin(Math.max(-1, Math.min(1, dir.y)))
    this.scene.add(g)
    this.rockets.push({ mesh: g, vel: dir.clone().multiplyScalar(42), life: 7, fromPlayer: true, smokeT: 0 })
    audio.rocketLaunch()
    // дульная вспышка-облако у раструба
    this.spawnParticles(origin.clone().addScaledVector(dir, 0.7), 0xb0a080, 8, 5)
  }

  /** Полёт ракеты: интеграция + встреча со стеной/рельефом/ботом/
   * машиной/водой → взрыв. Дымный след — частицами из пула */
  private updateRockets(dt: number) {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i]
      r.life -= dt
      if (r.life <= 0) {
        // выработала топливо далеко в поле — подрыв в воздухе
        this.explosion(r.mesh.position.clone(), 10, 135, r.fromPlayer, 'РПГ-7')
        this.removeRocket(i)
        continue
      }
      const prev = r.mesh.position.clone()
      // лёгкое падение (реактивная граната почти без гравитации)
      r.vel.y -= 2.6 * dt
      const next = prev.clone().addScaledVector(r.vel, dt)
      const seg = next.clone().sub(prev)
      const segLen = seg.length()
      const dirN = segLen > 1e-6 ? seg.divideScalar(segLen) : seg.set(0, 0, -1)

      // дымный след (каждые ~0.025 с — «борода» ПГ-7В)
      r.smokeT -= dt
      if (r.smokeT <= 0) {
        r.smokeT = 0.025
        this.spawnParticles(prev.clone(), 0x9a9a92, 1, 0.4)
      }
      // факел мерцает
      const flame = r.mesh.getObjectByName('flame')
      if (flame) {
        const fm = (flame as THREE.Mesh).material as THREE.MeshBasicMaterial
        fm.opacity = 0.65 + Math.random() * 0.35
        flame.scale.setScalar(0.85 + Math.random() * 0.4)
      }

      // ---- столкновения по сегменту полёта ----
      // стены/двери/стволы/бочки
      const wallHit = raycastColliders(prev, dirN, segLen)
      const wallT = wallHit ? wallHit.dist : Infinity
      // v55 БАГФИКС «ракета перепрыгивала бота»: попадание в бота
      // проверялось ТОЧКОЙ конца кадра (сфера Ø1.6 м), а стена —
      // с безусловным continue ПЕРВОЙ: при dt≥40 мс (шторм/25 fps)
      // сегмент 2.1 м длиннее окна — ракета пролетала сквозь бота
      // и рвалась у стены за его спиной (класс ошибки болта v54).
      // Теперь — луч-сфера по СЕГМЕНТУ, побеждает ближайший кандидат
      let hitBotR: Bot | null = null
      let hitAtR = Infinity
      for (const b of this.bots.bots) {
        if (!b.alive || b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute') continue
        const c = new THREE.Vector3(b.pos.x, b.pos.y + 1.0, b.pos.z)
        const t = raySphere(prev, dirN, c, 0.8)
        if (t >= 0 && t <= segLen && t < hitAtR) { hitAtR = t; hitBotR = b }
      }
      if (hitBotR && hitAtR < wallT) {
        // v51 БАГФИКС «точность 0%»: прямое попадание — зачёт не позже взрыва
        if (r.fromPlayer) this.player.stats.shotsHit++
        this.explosion(prev.clone().addScaledVector(dirN, hitAtR), 10, 135, r.fromPlayer, 'РПГ-7')
        this.removeRocket(i)
        continue
      }
      if (wallHit) {
        // бочка на пути — детонирует от взрыва рядом (цепь как от гранаты)
        if (wallHit.collider.barrel) {
          const barrel = wallHit.collider.barrel as ExplosiveBarrel
          this.barrels.damage(barrel, 200, r.fromPlayer)
        }
        // v55 БАГФИКС: зачёт точности был только у земли/воды — разрыв
        // об стену в метре от цели (типичный выстрел по укрытию)
        // в shotsHit не попадал («точность 0%» при трёх попаданиях)
        if (r.fromPlayer) {
          for (const b of this.bots.bots) {
            if (!b.alive) continue
            if (new THREE.Vector3(b.pos.x, b.pos.y + 1, b.pos.z).distanceTo(wallHit.point) < 10) { this.player.stats.shotsHit++; break }
          }
        }
        this.explosion(wallHit.point.clone(), 10, 135, r.fromPlayer, 'РПГ-7')
        this.removeRocket(i)
        continue
      }
      // рельеф/вода: ПРЯМАЯ проверка точки назначения (рейкаст-хелпер
      // шагает по 2.5 м — сегмент кадра ракеты (~0.7 м) короче шага,
      // луч бы «не заметил» холм; для физического снаряда точка и есть
      // истина). Точка удара — интерполяцией по сегменту.
      // v34 «ПОДКОП»: в пустоте подземного хода рельеф над головой
      // НЕ считается попаданием — ракета летит до стенок-коллайдеров
      const nextGroundY = terrainHeight(next.x, next.z)
      if (next.y <= nextGroundY + 0.1 && !inTunnelVoid(next.x, next.y, next.z)) {
        const prevAbove = prev.y - terrainHeight(prev.x, prev.z)
        const nextAbove = next.y - nextGroundY
        const t = prevAbove / Math.max(1e-6, prevAbove - nextAbove)
        const hitP = prev.clone().lerp(next, Math.max(0, Math.min(1, t)))
        // v51: зачёт точности при разрыве о землю рядом с целью (≤1 за пуск)
        if (r.fromPlayer) {
          for (const b of this.bots.bots) {
            if (!b.alive) continue
            if (new THREE.Vector3(b.pos.x, b.pos.y + 1, b.pos.z).distanceTo(hitP) < 10) { this.player.stats.shotsHit++; break }
          }
        }
        this.explosion(hitP, 10, 135, r.fromPlayer, 'РПГ-7')
        this.removeRocket(i)
        continue
      }
      // боты: обрабатаны ДО стены (сегментный тест v55) — сюда живой
      // путь больше не доходит
      // транспорт (OBB) — машина взрывается от детонации рядом
      let hitVeh = false
      for (const v of this.vehicles.vehicles) {
        const t = raycastVehicle(v, prev, dirN)
        if (t !== null && t < segLen) {
          this.vehicles.damage(v, 160, r.fromPlayer)
          // v51: splash новой формулы не должен дублировать прямые 160
          // (skipVeh — только ЭТА машина, соседние получают осколки)
          this.explosion(prev.clone().addScaledVector(dirN, t), 10, 135, r.fromPlayer, 'РПГ-7', undefined, { skipVeh: v })
          this.removeRocket(i)
          hitVeh = true
          break
        }
      }
      if (hitVeh) continue
      // вода — всплеск и подрыв у поверхности.
      // v56 БАГФИКС «РПГ ныряет под «ТИХОЕ»»: порог был морским
      // (y<0.05 + дно<0.2), ложе озера +2.5 не проходит — граната
      // без всплеска ПРОЛЕТАЛА зеркало 6.5 и рвалась на дне.
      // Теперь — от АКТУАЛЬНОГО зеркала waterSurfaceAt
      {
        const wsR = waterSurfaceAt(next.x, next.z)
        if (wsR !== null && next.y < wsR + 0.05) {
          this.spawnParticles(new THREE.Vector3(next.x, wsR + 0.25, next.z), 0xd6e8f2, 8, 4)
          // v51: разрыв у воды «накрывает» цель в радиусе — тот же зачёт
          // точности, что и у прямого попадания (≤1 за пуск)
          if (r.fromPlayer) {
            for (const b of this.bots.bots) {
              if (!b.alive) continue
              if (new THREE.Vector3(b.pos.x, b.pos.y + 1, b.pos.z).distanceTo(next) < 10) { this.player.stats.shotsHit++; break }
            }
          }
          this.explosion(new THREE.Vector3(next.x, wsR + 0.3, next.z), 10, 135, r.fromPlayer, 'РПГ-7')
          this.removeRocket(i)
          continue
        }
      }
      r.mesh.position.copy(next)
      // нос по вектору скорости
      r.mesh.rotation.set(0, Math.atan2(-r.vel.x, -r.vel.z), 0, 'YXZ')
      r.mesh.rotation.x = Math.asin(Math.max(-1, Math.min(1, r.vel.y / Math.max(1, r.vel.length()))))
    }
  }

  private removeRocket(idx: number) {
    const r = this.rockets[idx]
    this.scene.remove(r.mesh)
    r.mesh.traverse(o => {
      const m = o as THREE.Mesh
      if (!(m as unknown as { isMesh?: boolean }).isMesh) return
      m.geometry?.dispose()
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      for (const mm of mats) mm?.dispose()
    })
    this.rockets.splice(idx, 1)
  }

  // ------------------------------------------------------------
  // v31 «ЗАСОВ»: АРБАЛЕТ «ЕГЕРЬ» — болт-снаряд (не хитскан!).
  // Дуга 62 м/с + честная гравитация 9.8 — на 60 м болт опускается
  // ~4.5 м (стрелять с превышением). УНИКАЛЬНАЯ механика: болт
  // ЗАЛИПАЕТ в стене/рельефе и становится ПОДБИРАЕМЫМ лутом
  // (+1 болт) — боезапас не тратится впустую. В воду — тонет.
  // Попадание: 72 тела / 158 в голову (×2.2) со спадом по дальности
  // ------------------------------------------------------------
  private fireBolt(origin: THREE.Vector3, dir: THREE.Vector3) {
    const g = new THREE.Group()
    // древко (берёза) + стальной наконечник + оперение
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6), new THREE.MeshLambertMaterial({ color: 0xc8a860 }))
    shaft.rotation.x = Math.PI / 2
    shaft.position.z = 0.06
    g.add(shaft)
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.09, 6), new THREE.MeshLambertMaterial({ color: 0x43464a }))
    tip.rotation.x = -Math.PI / 2
    tip.position.z = -0.24
    g.add(tip)
    for (const fy of [-0.011, 0.011]) {
      const fle = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.018, 0.07), new THREE.MeshLambertMaterial({ color: 0xd8d0b8 }))
      fle.position.set(0, fy, 0.27)
      g.add(fle)
    }
    // ориентация по курсу (наконечник в -Z)
    g.position.copy(origin).addScaledVector(dir, this.safeSpawnDist(origin, dir, 0.75))
    g.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0, 'YXZ')
    g.rotation.x = Math.asin(Math.max(-1, Math.min(1, dir.y)))
    this.scene.add(g)
    this.bolts.push({ mesh: g, vel: dir.clone().multiplyScalar(62), life: 8 })
  }

  /** Полёт болта: интеграция с гравитацией + стены/рельеф/боты/
   * машины/вода. Залип → подборный лут «болт»; в воду — утоплен */
  private updateBolts(dt: number) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bo = this.bolts[i]
      bo.life -= dt
      const prev = bo.mesh.position.clone()
      bo.vel.y -= 9.8 * dt
      const next = prev.clone().addScaledVector(bo.vel, dt)
      const seg = next.clone().sub(prev)
      const segLen = seg.length()
      const dirN = segLen > 1e-6 ? seg.divideScalar(segLen) : seg.set(0, 0, -1)

      // ---- стены/двери/стволы: болт ЗАЛИПАЕТ → лут ----
      // v54 БАГФИКС «болт втыкался в стену СКВОЗЬ бота»: стена
      // проверялась ПЕРВОЙ с безусловным continue — бот, стоящий
      // ближе дерева/угла/двери, не получал урона от арбалета ВООБЩЕ
      // (хитскан наоборот: побеждает ближайший кандидат). Теперь
      // дистанция стены сравнивается с ботами/дичью/птицами
      const wallHit = raycastColliders(prev, dirN, segLen)
      const wallT = wallHit ? wallHit.dist : Infinity
      // ---- боты: сферы тела/головы по сегменту (как хитскан) ----
      let hitBot: Bot | null = null
      let head = false
      let hitAt = Infinity
      for (const b of this.bots.bots) {
        if (!b.alive || b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute') continue
        const bodyC = new THREE.Vector3(b.pos.x, b.pos.y + 1.1, b.pos.z)
        const headC = new THREE.Vector3(b.pos.x, b.pos.y + 1.78, b.pos.z)
        const bodyT = raySphere(prev, dirN, bodyC, 0.55)
        const headT = raySphere(prev, dirN, headC, 0.22)
        let t = -1, isHead = false
        if (headT >= 0 && (bodyT < 0 || headT < bodyT)) { t = headT; isHead = true }
        else if (bodyT >= 0) { t = bodyT }
        if (t >= 0 && t < hitAt) { hitAt = t; hitBot = b; head = isHead }
      }
      if (hitBot && hitAt < wallT) {
        const hitP = prev.clone().addScaledVector(dirN, hitAt)
        this.player.stats.shotsHit++
        if (head) this.player.stats.headshots++
        const dmgFalloff = Math.max(0.45, 1 - hitAt / (120 * 1.6))
        const w = WEAPONS.crossbow
        const dmg = w.damage * (head ? w.headMul : 1) * dmgFalloff
        const res = this.bots.damageBot(hitBot, dmg, head, this.pn(), w.name)
        this.player.stats.damage += res.actual
        if (res.killed) this.notePlayerKill(hitBot.name, head)
        // v63: цифра урона — арбалетный болт
        this.effects.spawnDmgNum(hitP, res.actual, res.killed, head)
        audio.hitmarker()
        this.hitMarkerT = 0.3
        this.hitDmgVal = Math.round(res.actual)
        this.hitKillFlag = res.killed
        this.hitSeqVal++
        this.spawnParticles(hitP, 0xa02020, 5, 0.7)
        this.removeBolt(i)
        continue
      }
      // ---- v42 «ФАУНА»: болт бьёт и дичь (тихая охота арбалетом) ----
      {
        const fa = this.fauna.raycastHit(prev, dirN, Math.min(segLen, wallT))
        if (fa) {
          const hitP = prev.clone().addScaledVector(dirN, fa.dist)
          this.player.stats.shotsHit++
          const w = WEAPONS.crossbow
          const dmgFalloff = Math.max(0.45, 1 - fa.dist / (120 * 1.6))
          const res = this.fauna.damage(fa.animal, w.damage * (fa.head ? 1.7 : 1) * dmgFalloff)
          this.player.stats.damage += res.actual
          audio.hitmarker()
          this.hitMarkerT = 0.3
          this.hitDmgVal = Math.round(res.actual)
          this.hitKillFlag = res.killed
          this.hitSeqVal++
          this.spawnParticles(hitP, 0x8a2020, 5, 0.7)
          if (res.killed) {
            const label = fa.animal.kind === 'elk' ? 'ЛОСЬ' : fa.animal.kind === 'deer' ? 'ОЛЕНЬ' : fa.animal.kind === 'fox' ? 'ЛИСА' : 'ЗАЯЦ'
            const n = fa.animal.kind === 'deer' ? 3 : 1
            for (let k = 0; k < n; k++) {
              const ang = this.rand() * Math.PI * 2
              this.loot.spawn({ kind: 'heal', id: 'meat', amount: 1 },
                fa.animal.pos.x + Math.cos(ang) * (fa.animal.kind === 'hare' ? 0.7 : 1.15),
                Math.max(fa.animal.pos.y + 0.12, 0.35),
                fa.animal.pos.z + Math.sin(ang) * (fa.animal.kind === 'hare' ? 0.7 : 1.15), 'common')
            }
            this.callbacks.onKillFeed?.({ killer: this.pn(), victim: label, weapon: w.name, t: performance.now() })
          }
          this.removeBolt(i)
          continue
        }
      }
      // ---- v47 «СТАЯ»: болт бьёт и птицу (снайпер по чайке) ----
      {
        const bb = this.birds.raycastHit(prev, dirN, Math.min(segLen, wallT))
        if (bb) {
          const hitP = prev.clone().addScaledVector(dirN, bb.dist)
          this.player.stats.shotsHit++
          const w = WEAPONS.crossbow
          const res = this.birds.damage(bb.bird, w.damage)
          this.player.stats.damage += res.actual
          audio.hitmarker()
          this.hitMarkerT = 0.3
          this.hitDmgVal = Math.round(res.actual)
          this.hitKillFlag = res.killed
          this.hitSeqVal++
          this.spawnParticles(hitP, 0xe8e4dc, 9, 1.1)
          if (res.killed) {
            const label = bb.bird.kind === 'gull' ? 'ЧАЙКА' : 'ВОРОНА'
            this.callbacks.onKillFeed?.({ killer: this.pn(), victim: label, weapon: w.name, t: performance.now() })
          }
          this.removeBolt(i)
          continue
        }
      }
      // ---- стена ближе всех живых целей: залипаем ----
      if (wallHit) {
        this.stickBolt(wallHit.point.clone().addScaledVector(wallHit.normal, 0.12))
        this.effects.impact(wallHit.point, wallHit.normal, 'wall')
        this.removeBolt(i)
        continue
      }
      // ---- транспорт: щепки и вмятина, болт отскакивает в траву ----
      let hitVeh = false
      for (const v of this.vehicles.vehicles) {
        const t = raycastVehicle(v, prev, dirN)
        if (t !== null && t < Math.min(segLen, wallT)) {
          const hitP = prev.clone().addScaledVector(dirN, t)
          this.vehicles.damage(v, 22, true)
          this.effects.impact(hitP, dirN.clone().negate(), 'metal')
          audio.metalHit()
          this.removeBolt(i)
          hitVeh = true
          break
        }
      }
      if (hitVeh) continue
      // ---- рельеф: залипает в землю → лут ----
      // v34 «ПОДКОП»: в пустоте хода «земля» над головой не ловит
      // болт — он летит до обшивки/крепи (raycastColliders выше)
      const nextGroundY = terrainHeight(next.x, next.z)
      if (next.y <= nextGroundY + 0.08 && !inTunnelVoid(next.x, next.y, next.z)) {
        const prevAbove = prev.y - terrainHeight(prev.x, prev.z)
        const nextAbove = next.y - nextGroundY
        const t = prevAbove / Math.max(1e-6, prevAbove - nextAbove)
        const hitP = prev.clone().lerp(next, Math.max(0, Math.min(1, t)))
        this.stickBolt(hitP.add(new THREE.Vector3(0, 0.06, 0)))
        this.effects.impact(hitP, UP_NORMAL, 'ground')
        this.removeBolt(i)
        continue
      }
      // ---- вода: болт тонет (утерян).
      // v56 БАГФИКС «болт-лут на дне «ТИХОГО»»: морской порог не
      // видел озеро — болт втыкался в ложе 2.5 как НЕДОСТУПНЫЙ лут
      // (пловцу на 5.25 до него не дотянуться, порог подбора 1.2).
      // Теперь — от АКТУАЛЬНОГО зеркала: и в море, и в «ТИХОМ» —
      // всплеск и утрата
      {
        const wsB = waterSurfaceAt(next.x, next.z)
        if (wsB !== null && next.y < wsB + 0.05) {
          this.spawnParticles(new THREE.Vector3(next.x, wsB + 0.25, next.z), 0xd6e8f2, 6, 3)
          this.removeBolt(i)
          continue
        }
      }
      // время вышло далеко в поле — болт падает там же (подборен как лут)
      if (bo.life <= 0) {
        // v55 БАГФИКС «лут в небе»: болт конвертировался в лут в ТОЧКЕ
        // траектории — навесной выстрел под 45° на 8-й секунде ещё в
        // ~37 м над землёй: висящий в воздухе болт, подобрать нельзя.
        // Теперь роняем на пол под точкой исчезновения
        const drop = next.clone()
        drop.y = Math.max(0.35, floorHeight(drop.x, drop.z, drop.y))
        this.stickBolt(drop)
        this.removeBolt(i)
        continue
      }
      bo.mesh.position.copy(next)
      // наконечник по вектору скорости (дуга видна в полёте)
      const vl = bo.vel.length()
      bo.mesh.rotation.set(0, Math.atan2(-bo.vel.x, -bo.vel.z), 0, 'YXZ')
      bo.mesh.rotation.x = Math.asin(Math.max(-1, Math.min(1, bo.vel.y / Math.max(1e-6, vl))))
    }
  }

  /** Залипший болт → ПОДБИРАЕМЫЙ лут (+1 болт при взятии) */
  private stickBolt(at: THREE.Vector3) {
    this.loot.spawn({ kind: 'ammo', id: 'bolt', amount: 1 }, at.x, Math.max(at.y, 0.35), at.z, 'common')
  }

  private removeBolt(idx: number) {
    const bo = this.bolts[idx]
    this.scene.remove(bo.mesh)
    bo.mesh.traverse(o => {
      const m = o as THREE.Mesh
      if (!(m as unknown as { isMesh?: boolean }).isMesh) return
      m.geometry?.dispose()
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      for (const mm of mats) mm?.dispose()
    })
    this.bolts.splice(idx, 1)
  }

  // ------------------------------------------------------------
  // v61 «ЗАРНИЦА»: сигнальная ракета. Выстрел «в небо» (обычно
  // ~60-70° вверх) — звезда с шлейфом и светом летит по честной
  // баллистике (стартовая скорость пониже боевой, гравитация
  // та же), приземляется где-то в поле и горит дымно-алым
  // маяком. В точку падения ЗА СВОЙ счёт вызывается транспортник
  // со снабжением — как ответ базы на сигнал бедствия.
  // ------------------------------------------------------------
  private fireFlare(origin: THREE.Vector3, dir: THREE.Vector3) {
    const g = new THREE.Group()
    // корпус звезды (алая гильза 26,5 мм)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8), new THREE.MeshLambertMaterial({ color: 0xc84020 }))
    body.rotation.x = Math.PI / 2
    g.add(body)
    // сноп искр вокруг (3 «лепестка» аддитивного пламени)
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(
        new THREE.ConeGeometry(0.05, 0.4, 6),
        new THREE.MeshBasicMaterial({ color: i === 0 ? 0xff6a30 : 0xffc860, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
      )
      s.rotation.x = Math.PI / 2
      s.rotation.z = i * Math.PI / 3
      s.position.z = 0.2
      s.name = 'spark'
      g.add(s)
    }
    // ориентация по курсу (нос в -Z, как у всех снарядов игры)
    g.position.copy(origin).addScaledVector(dir, this.safeSpawnDist(origin, dir, 0.6))
    g.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0, 'YXZ')
    g.rotation.x = Math.asin(Math.max(-1, Math.min(1, dir.y)))
    this.scene.add(g)
    // яркий точечный свет едет со звездой (светит и ночью, и днём)
    const light = new THREE.PointLight(0xff7a40, 90, 150, 1.8)
    light.position.copy(g.position)
    this.scene.add(light)
    this.flares.push({
      mesh: g, light, vel: dir.clone().multiplyScalar(68),
      smokeT: 0, life: 9, fromPlayer: true, burnT: -1, burnMax: 10,
    })
    audio.flareShot()
    // дымный пыж у дула
    this.spawnParticles(origin.clone().addScaledVector(dir, 0.6), 0xd0d0c8, 6, 3)
  }

  /** Полёт/горение сигнальной ракеты: баллистика → шлейф →
   * падение (рельеф/вода/крыша) → маяк 10 с → вызов снабжения.
   * Горящая звезда жжёт при касании (45) — огонь по сущностям */
  private updateFlares(dt: number) {
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const fl = this.flares[i]
      // ---- фаза МАЯКА на земле ----
      if (fl.burnT >= 0) {
        fl.burnT -= dt
        // мерцание света/искры маяка (пиротехника дрожит)
        const k = Math.max(0, fl.burnT / fl.burnMax)
        fl.light.intensity = 60 + 40 * Math.sin(this.matchTime * 23) * k
        fl.light.distance = 120 + 40 * k
        fl.smokeT -= dt
        if (fl.smokeT <= 0) {
          fl.smokeT = 0.14
          // столб дыма над маяком
          this.spawnParticles(fl.mesh.position.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xb8b4ac, 1, 0.9)
        }
        // звезда подгорает — искры конусом затухают
        fl.mesh.traverse(o => {
          const s = o as THREE.Mesh
          if (s.name === 'spark') {
            const sm = s.material as THREE.MeshBasicMaterial
            sm.opacity = 0.25 + 0.65 * k
          }
        })
        // догорел — убираем и свет
        if (fl.burnT <= 0) { this.removeFlare(i); continue }
        continue
      }
      // ---- фаза ПОЛЁТА ----
      fl.life -= dt
      if (fl.life <= 0) {
        // сгорела в воздухе высоко (почти вертикальный выстрел):
        // снабжение всё равно приходит — в точку ПОД сгоранием,
        // ведь сигнал база увидела. Маяк не жжём — сразу вызов
        this.triggerSupplyDrop(fl.mesh.position.clone(), fl.fromPlayer)
        this.removeFlare(i)
        continue
      }
      const prev = fl.mesh.position.clone()
      fl.vel.y -= 9.8 * dt
      const next = prev.clone().addScaledVector(fl.vel, dt)
      const seg = next.clone().sub(prev)
      const segLen = seg.length()
      const dirN = segLen > 1e-6 ? seg.divideScalar(segLen) : seg.set(0, 0, -1)

      // шлейф: порции оранжево-белого дыма вдоль траектории
      fl.smokeT -= dt
      if (fl.smokeT <= 0) {
        fl.smokeT = 0.035
        this.spawnParticles(prev.clone(), 0xffd8a0, 1, 0.35)
        this.spawnParticles(prev.clone(), 0xf0f0ea, 1, 0.25)
      }
      // свет едет со звездой; искры подрагивают
      fl.light.position.copy(prev)
      fl.light.intensity = 90 + 25 * Math.sin(this.matchTime * 31)
      fl.mesh.traverse(o => {
        const s = o as THREE.Mesh
        if (s.name === 'spark') {
          s.scale.setScalar(0.85 + Math.random() * 0.35)
        }
      })

      // ---- стена/крыша: звезда отскакивает и падает рядом ----
      const wallHit = raycastColliders(prev, dirN, segLen)
      if (wallHit) {
        // сбить вертикальную скорость, столкнуть в сторону от стены
        fl.vel.multiplyScalar(0.3)
        fl.vel.addScaledVector(wallHit.normal, 8)
        fl.mesh.position.copy(prev)
        this.spawnParticles(wallHit.point, 0xffc860, 5, 3)
        continue
      }
      // ---- касание бота: ожог 45 + поджог — звезда продолжает путь ----
      for (const b of this.bots.bots) {
        if (!b.alive || b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute') continue
        const c = new THREE.Vector3(b.pos.x, b.pos.y + 1.0, b.pos.z)
        const t = raySphere(prev, dirN, c, 0.8)
        if (t >= 0 && t <= segLen) {
          if (fl.fromPlayer) {
            this.player.stats.shotsHit++
            const res = this.bots.damageBot(b, WEAPONS.flare.damage, false, this.pn(), WEAPONS.flare.name)
            this.player.stats.damage += res.actual
            if (res.killed) this.notePlayerKill(b.name, false)
            this.hitMarkerT = 0.3
            this.hitDmgVal = Math.round(res.actual)
            this.hitKillFlag = res.killed
            this.hitSeqVal++
          }
          this.spawnParticles(prev.clone().addScaledVector(dirN, t), 0xff6a30, 6, 2.5)
          // лёгкий рикошет звезды
          fl.vel.multiplyScalar(0.6)
          break
        }
      }
      // ---- рельеф: падение → МАЯК + ВЫЗОВ СНАБЖЕНИЯ ----
      const nextGroundY = terrainHeight(next.x, next.z)
      if (next.y <= nextGroundY + 0.1 && !inTunnelVoid(next.x, next.y, next.z)) {
        const hitP = new THREE.Vector3(next.x, Math.max(nextGroundY + 0.12, 0.35), next.z)
        fl.mesh.position.copy(hitP)
        // v61-фикс (поймал живой пробой камеры): звезда наследовала
        // наклон траектории и втыкалась НОСОМ В ЗЕМЛЮ — сноп искр
        // уходил под рельеф, и маяк не было видно днём. Ставим звезду
        // СТОЙМЯ (нос вверх, сноп искр над землёй) и укрупняем ×2.2:
        // маяк обязан быть различим с дистанции, как обещает дизайн
        fl.mesh.rotation.set(-Math.PI / 2, 0, 0)
        fl.mesh.scale.setScalar(2.2)
        fl.light.position.copy(hitP).add(new THREE.Vector3(0, 1.5, 0))
        fl.burnT = fl.burnMax
        fl.smokeT = 0
        this.spawnParticles(hitP, 0xffd8a0, 10, 4)
        this.triggerSupplyDrop(hitP, fl.fromPlayer)
        continue
      }
      // ---- вода: сигнальная гаснет — снабжение ПРИХОДИТ НА БЕРЕГ ----
      // (v61: точка не теряется — транспортник ищет сушу рядом,
      // «до 90 м к центру острова», как у обычного аирдропа)
      {
        const wsF = waterSurfaceAt(next.x, next.z)
        if (wsF !== null && next.y < wsF + 0.05) {
          this.spawnParticles(new THREE.Vector3(next.x, wsF + 0.25, next.z), 0xd6e8f2, 8, 3)
          this.triggerSupplyDrop(new THREE.Vector3(next.x, wsF, next.z), fl.fromPlayer)
          this.removeFlare(i)
          continue
        }
      }
      fl.mesh.position.copy(next)
      const vl = fl.vel.length()
      fl.mesh.rotation.set(0, Math.atan2(-fl.vel.x, -fl.vel.z), 0, 'YXZ')
      fl.mesh.rotation.x = Math.asin(Math.max(-1, Math.min(1, fl.vel.y / Math.max(1e-6, vl))))
    }
  }

  /** v61 «ЗАРНИЦА»: сигнал получен — транспортник со снабжением
   *  выходит к точке ракеты. Вызывной ящик — не «халява»: содержимое
   *  обычного аирдропа, но 1 вызов за матч, и ПОЛКАРТЫ слышит/видит
   *  вашу вспышку — за маяком придут и враги */
  private triggerSupplyDrop(at: THREE.Vector3, fromPlayer: boolean) {
    // сигналы ботов (если когда-нибудь появятся) снабжения не зовут —
    // только игрок со «ЗАРНИЦЕЙ» задаёт темп матчу
    if (!fromPlayer) return
    if (this.flareAirdropUsed || this.phase === 'over') return
    this.flareAirdropUsed = true
    // суша рядом с точкой падения (как v59-фолбэк: шаги к центру)
    let ax = at.x, az = at.z
    if (waterSurfaceAt(ax, az) !== null || terrainHeight(ax, az) <= 1.5
      || floorHeight(ax, az, 9999) - terrainHeight(ax, az) > 1.2) {
      const cx = this.zone.center.x, cz = this.zone.center.y
      for (let s = 0; s < 90; s++) {
        const dc = Math.max(1, Math.hypot(cx - ax, cz - az))
        ax += (cx - ax) / dc * 15
        az += (cz - az) / dc * 15
        if (waterSurfaceAt(ax, az) === null && terrainHeight(ax, az) > 1.5
          && floorHeight(ax, az, 9999) - terrainHeight(ax, az) <= 1.2) break
      }
    }
    this.airdrop2 = { fly: new CargoFlyover(this.scene, ax, az, this.rand), spawned: false }
    this.callbacks.onEventToast?.('СНАБЖЕНИЕ', 'транспортник вышел на сигнал «ЗАРНИЦА»')
    audio.airdropCue()
  }

  private removeFlare(idx: number) {
    const fl = this.flares[idx]
    this.scene.remove(fl.mesh)
    this.scene.remove(fl.light)
    fl.mesh.traverse(o => {
      const m = o as THREE.Mesh
      if (!(m as unknown as { isMesh?: boolean }).isMesh) return
      m.geometry?.dispose()
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      for (const mm of mats) mm?.dispose()
    })
    fl.light.dispose()
    this.flares.splice(idx, 1)
  }

  private spawnParticles(at: THREE.Vector3, color: number, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      // из пула — без аллокаций геометрий/материалов на лету
      const p = this.particlePool.pop()
      if (!p) break // пул исчерпан — лишние частицы просто не рисуем
      const mat = p.mesh.material as THREE.MeshBasicMaterial
      mat.color.setHex(color)
      mat.opacity = 1
      p.mesh.position.copy(at)
      p.mesh.visible = true
      p.vel.set(
        (Math.random() - 0.5) * speed,
        Math.random() * speed * 0.8,
        (Math.random() - 0.5) * speed,
      )
      p.life = 0.5 + Math.random() * 0.3
      p.maxLife = 0.8
      p.grav = 6
      this.particles.push(p)
    }
  }

  private explosion(at: THREE.Vector3, radius: number, maxDmg: number, fromPlayer: boolean, weaponLabel = 'ГРАНАТА', killerName?: string, opts?: { vehDmg?: number; skipVeh?: Vehicle }) {
    // v49: стерео-панорама — взрыв СЗАДИ/СПРАВА больше не гремит
    // «в центре головы»: самый смертоносный сигнал наконец
    // указывает направление (как выстрелы ботов уже давно)
    audio.explosion(at.distanceTo(this.player.eyePos()), this.sndDirAt(at))
    // v18 «БАРРАЖ»: тряска камеры от близких взрывов (гранаты/бочки/
    // бомбардировка) — амплитуда до 0.4 м, затухает за 0.45 с
    const shakeD = at.distanceTo(this.player.eyePos())
    if (shakeD < 70) {
      const amp = 0.06 + (1 - shakeD / 70) * 0.36
      this.shakeT = Math.max(this.shakeT, 0.45)
      this.shakeAmp = Math.max(this.shakeAmp, amp)
      this.shakeCount++
    }
    // УЛЬТРА-взрыв: ударная волна, огненные клубы, вспышка света
    this.effects.explosion(at, radius)
    this.spawnParticles(at, 0xffaa33, 10, 6)
    this.spawnParticles(at, 0x333333, 6, 3)
    // v14 БАГФИКС «взрывы сквозь стены»: урон считался чистой
    // дистанцией — граната за стеной/в соседней комнате била
    // сквозь неё (пули ботов при этом честно рейкастятся).
    // Теперь осколки гасятся стеной: урон × 0.25 при перекрытии
    // (фуганный «удар» через окно/дверной проём остаётся)
    const fragBlocked = (target: THREE.Vector3): number => {
      const dir = target.clone().sub(at)
      const len = dir.length()
      if (len < 0.5) return 1
      dir.divideScalar(len)
      const wall = raycastColliders(at, dir, len)
      if (wall && wall.dist < len - 0.4) return 0.25
      // v59 БАГФИКС «осколки сквозь дамбу»: LOS осколков проверял
      // только коллайдеры — РЕЛЬЕФ не сэмплровался: граната за
      // гребнем/телом плотины/стенкой карьера била СКВОЗЬ них на
      // полном уроне (боты при этом рельеф в зрении учитывали с v48).
      // Тот же шаг ≤5 м (кап 24 — радиусы взрывов ≤12 м, редко
      // дальше), гашение ×0.25 — фуганный «удар» через окно жив
      let mul = 1
      const steps = Math.min(24, Math.max(2, Math.ceil(len / 5)))
      for (let i = 1; i < steps; i++) {
        const t = (i / steps) * len
        const px = at.x + dir.x * t, py = at.y + dir.y * t, pz = at.z + dir.z * t
        if (py < terrainHeight(px, pz) + 0.12 && !inTunnelVoid(px, py, pz)) { mul = 0.25; break }
      }
      return mul
    }
    // урон игроку
    // v59 БАГФИКС «НЕУЯЗВИМЫЙ ДЕСАНТ»: гейт state==='ground' делал
    // падающего/под куполом БЕССМЕРТНЫМ для взрывов (граната/бочка/
    // бомбардировка/РПГ в упор — 0 HP), тогда как боты в воздухе
    // честно страдали. Теперь урон идёт в любом состоянии (мертвецу
    // — фильтр hp>0); асимметрия «боты бьют меня, а мир — нет» ушла
    const pd = at.distanceTo(this.player.eyePos())
    if (pd < radius && this.player.hp > 0) {
      const dmg = maxDmg * (1 - pd / radius) * fragBlocked(this.player.eyePos())
      this.player.takeDamage(dmg, false)
      if (this.player.hp <= 0 && this.phase !== 'over') {
        // v13: честная подпись (граната бота → имя бота) + запись в килл-фид
        // v16: + бочка — свой суффикс у самоубийцы-«поджигателя»
        this.playerKiller = fromPlayer
          ? (weaponLabel === 'ГРАНАТА' ? `${this.pn()} (граната)` : weaponLabel === 'БОЧКА' ? `${this.pn()} (бочка)` : weaponLabel === 'МИНА' ? `${this.pn()} (мина)` : weaponLabel === 'РПГ-7' ? `${this.pn()} (РПГ)` : weaponLabel === 'ИКАР' ? `${this.pn()} (ИКАР)` : `${this.pn()} (машина)`)
          : (killerName ?? (weaponLabel === 'ГРАНАТА' ? 'БОМБАРДИРОВКА' : weaponLabel === 'БОЧКА' ? 'ВЗРЫВ БОЧКИ' : weaponLabel === 'МИНА' ? 'ЗАПАДНЯ' : weaponLabel === 'ИКАР' ? 'КАТАСТРОФА «ИКАРА»' : weaponLabel === 'БОМБАРДИРОВКА' ? 'БОМБАРДИРОВКА' : 'ВЗРЫВ МАШИНЫ'))
        this.callbacks.onKillFeed?.({ killer: this.playerKiller, victim: this.pn(), weapon: weaponLabel, t: performance.now() })
        this.endMatch(false)
      }
    }
    // урон ботам
    for (const b of this.bots.bots) {
      if (!b.alive) continue
      const bCenter = new THREE.Vector3(b.pos.x, b.pos.y + 1, b.pos.z)
      const bd = at.distanceTo(bCenter)
      if (bd < radius) {
        const dmg = maxDmg * (1 - bd / radius) * fragBlocked(bCenter)
        // v14: киллер/оружие передаются в damageBot — запись в фид ОДНА
        const res = this.bots.damageBot(b, dmg, false, fromPlayer ? this.pn() : (killerName ?? weaponLabel), weaponLabel)
        if (fromPlayer) this.player.stats.damage += res.actual
        if (res.killed) {
          if (fromPlayer) this.notePlayerKill(b.name, false)
          else this.checkMatchEnd()
        }
      }
    }
    // v16 «ЗАПРАВКА»: цепная реакция — бочки в радиусе детонируют
    // с короткой задержкой (красивая волна взрывов, как в кино)
    // v49 БАГФИКС «безымянная цепочка»: подожжённая ИГРОКОМ бочка
    // детонировала соседей уже БЕЗ авторства — килл-фид писал
    // «ВЗРЫВ БОЧКИ», статы/фраги не росли. Инициатор теперь
    // наследуется по всей цепочке
    this.barrels.chainFrom(at, radius + 3.5, fromPlayer)
    // v243 «СНЕГОВИКИ И СУГРОБЫ»: взрыв разметает снеговиков
    // (комьями) и сугробы (в снежную пыль)
    this.snowmen.blast(at, radius + 1.5, fromPlayer)
    this.drifts.blast(at, radius + 2)
    // v51 БАГФИКС «взрывы не бьют технику»: единый explosion() (граната
    // 105 / бочка 100 / машина 120 / бомбардировка) полностью обходил
    // транспорт — граната под джипом давала 0, машина таранила бочки
    // АЗС без риска для себя, цепная детонация не трогала припаркованные.
    // При том что РПГ/мина/даже болт технику били. Теперь — как у мины:
    // фаллоф от эпицентра, сила задаются вызывающим (мина — 190)
    for (const v of this.vehicles.vehicles) {
      if (v.destroyed || v === opts?.skipVeh) continue
      const vd = Math.hypot(v.pos.x - at.x, v.pos.z - at.z, v.pos.y + 0.8 - at.y)
      if (vd < radius) {
        this.vehicles.damage(v, (opts?.vehDmg ?? maxDmg) * (1 - vd / radius), fromPlayer)
      }
    }
  }

  // ------------------------------------------------------------
  // Гранаты (осколочная G / дымовая H)
  // ------------------------------------------------------------
  throwGrenade() {
    // v22: свободный обзор — бросаем по корпусу, не по взгляду: нельзя
    if (this.player.freeLook || this.throwCd > 0 || this.player.inv.grenades <= 0 || this.player.state !== 'ground' || this.player.driving || this.player.manning) return
    this.throwCd = 0.8
    this.player.inv.grenades--
    // v285: анимация броска тела (Rifle_Throw_Grenade, разовая):
    // замах рукой, винтовка уходит вниз; окно 0.9 с — замах успевает
    // v286 «ГРАНАТА НА БЕГУ»: бросок в движении (скорость > 3.5) —
    // клип Rifle_Run_Grenade (бег + замах, корень заморожен —
    // движение ведёт игра, разбег не телепортирует)
    if (this.playerCharSpeed > 3.5 && this.playerCharAnim?.actions.runGrenade
      && !this.player.prone && !this.player.crouched && !this.player.kneel) {
      this.playOneShot('runGrenade', 1.0)
    } else {
      this.playOneShot('grenadeThrow', 0.9)
    }
    const dir = this.player.lookDir()
    const origin = this.player.eyePos().addScaledVector(dir, this.safeSpawnDist(this.player.eyePos(), dir, 0.6))
    const geo = new THREE.SphereGeometry(0.12, 8, 6)
    const mat = new THREE.MeshLambertMaterial({ color: 0x4a5d3a })
    const m = new THREE.Mesh(geo, mat)
    m.position.copy(origin)
    this.scene.add(m)
    this.grenades.push({
      mesh: m,
      vel: dir.clone().multiplyScalar(19).add(new THREE.Vector3(0, 3.5, 0)),
      fuse: 3.6,
      fromPlayer: true,
    })
  }

  // Дымовая граната: жестяная банка, после замедлителя — завеса
  throwSmoke() {
    if (this.player.freeLook || this.throwCd > 0 || this.player.inv.smokes <= 0 || this.player.state !== 'ground' || this.player.driving || this.player.manning) return
    this.throwCd = 0.8
    this.player.inv.smokes--
    const dir = this.player.lookDir()
    const origin = this.player.eyePos().addScaledVector(dir, this.safeSpawnDist(this.player.eyePos(), dir, 0.6))
    const geo = new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8)
    const mat = new THREE.MeshLambertMaterial({ color: 0x8a97a5 })
    const m = new THREE.Mesh(geo, mat)
    m.position.copy(origin)
    this.scene.add(m)
    this.grenades.push({
      mesh: m,
      vel: dir.clone().multiplyScalar(17).add(new THREE.Vector3(0, 3.2, 0)),
      fuse: 1.7,
      fromPlayer: true,
      smoke: true,
    })
  }

  // Коктейль Молотова: бутылка с тряпкой, разбивается при ударе о землю/стену
  throwMolotov() {
    if (this.player.freeLook || this.throwCd > 0 || this.player.inv.molotovs <= 0 || this.player.state !== 'ground' || this.player.driving || this.player.manning) return
    this.throwCd = 0.8
    this.player.inv.molotovs--
    const dir = this.player.lookDir()
    const origin = this.player.eyePos().addScaledVector(dir, this.safeSpawnDist(this.player.eyePos(), dir, 0.6))
    // бутылка: стеклянный корпус + горящая тряпка
    const g = new THREE.Group()
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 0.22, 8),
      new THREE.MeshLambertMaterial({ color: 0x7a6a3a, transparent: true, opacity: 0.85 }),
    )
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.035, 0.08, 8),
      new THREE.MeshLambertMaterial({ color: 0x8a7a4a }),
    )
    neck.position.y = 0.15
    const rag = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xff8020 }),
    )
    rag.position.y = 0.21
    g.add(bottle, neck, rag)
    g.position.copy(origin)
    this.scene.add(g)
    this.grenades.push({
      mesh: g as unknown as THREE.Mesh,
      vel: dir.clone().multiplyScalar(16).add(new THREE.Vector3(0, 3.0, 0)),
      fuse: 4.5,
      fromPlayer: true,
      molotov: true,
    })
    audio.molotovThrow()
  }

  // ------------------------------------------------------------
  // v13 «ЗАРЯ»: светошумовая граната
  // ------------------------------------------------------------
  throwFlash() {
    if (this.player.freeLook || this.throwCd > 0 || this.player.inv.flashes <= 0 || this.player.state !== 'ground' || this.player.driving || this.player.manning) return
    this.throwCd = 0.8
    this.player.inv.flashes--
    const dir = this.player.lookDir()
    const origin = this.player.eyePos().addScaledVector(dir, this.safeSpawnDist(this.player.eyePos(), dir, 0.6))
    // жестяная банка с жёлтой маркировкой
    const g = new THREE.Group()
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.2, 10),
      new THREE.MeshLambertMaterial({ color: 0x9aa2ac }),
    )
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.057, 0.057, 0.045, 10),
      new THREE.MeshLambertMaterial({ color: 0xd8b02a }),
    )
    band.position.y = 0.02
    g.add(can, band)
    g.position.copy(origin)
    this.scene.add(g)
    this.grenades.push({
      mesh: g as unknown as THREE.Mesh,
      vel: dir.clone().multiplyScalar(18).add(new THREE.Vector3(0, 3.4, 0)),
      fuse: 2.1,
      fromPlayer: true,
      flash: true,
    })
    audio.molotovThrow()
  }

  /** Детонация «ЗАРЯ»: белая вспышка + хлопок; ослепление игрока и ботов */
  private detonateFlash(at: THREE.Vector3) {
    this.effects.flashBang(at)
    audio.flashBang(at.distanceTo(this.player.eyePos()))
    this.spawnParticles(at, 0xffffff, 6, 5)
    // --- игрок: ослепление зависит от дистанции и угла взгляда ---
    const eye = this.player.eyePos()
    const d = eye.distanceTo(at)
    // v59: ослепление — тоже без ground-гейта (вспышка в лицо при
    // прыжке с куполом ослепляет честно; мертвеца не трогаем)
    if (d < 22 && this.player.hp > 0) {
      const dirTo = at.clone().sub(eye)
      if (dirTo.lengthSq() > 0.01) {
        dirTo.normalize()
        const facing = Math.max(0, dirTo.dot(this.player.lookDir())) // спиной не слепит
        // v54 БАГФИКС «ЗАРЯ слепила сквозь стены»: у осколочных
        // гранат LOS-гашение есть с v14 (fragBlocked), у вспышки
        // проверки НЕ БЫЛО — детонация за бетонной стеной/перекрытием
        // слепила в полную силу. Проверяем луч «точка вспышки → глаза»
        const losDir = eye.clone().sub(at)
        const losLen = losDir.length()
        let blocked = false
        if (losLen > 0.4) {
          const w = raycastColliders(at, losDir.normalize(), losLen)
          blocked = !!w && w.dist < losLen - 0.3
          // v59: рельеф и для вспышки (граната «ЗАРИ» за гребнем
          // больше не слепит сквозь холм — симметрия fragBlocked)
          if (!blocked) {
            const steps = Math.min(24, Math.max(2, Math.ceil(losLen / 5)))
            for (let i = 1; i < steps; i++) {
              const t = (i / steps) * losLen
              const px = at.x + losDir.x * t, py = at.y + losDir.y * t, pz = at.z + losDir.z * t
              if (py < terrainHeight(px, pz) + 0.12 && !inTunnelVoid(px, py, pz)) { blocked = true; break }
            }
          }
        }
        // v54: спиной (facing=0) — вообще не слепит (раньше 30% силы)
        const faceMul = facing > 0 ? 0.3 + 0.7 * facing : 0
        // v38 «СОВА»: через ЭОП вспышка бьёт сильнее — усилитель
        // честно усиливает и то, что жжёт сетчатку (×1.6)
        const power = blocked ? 0 : Math.min(1, (1 - d / 22) * faceMul * (this.nvOn ? NV.flashMul : 1))
        if (power > 0.1) {
          // вспышка рядом и в лицо → «белым бело» до ~3.8 с
          // v14 БАГФИКС: вторая (слабее) «ЗАРЯ» ЗАТИРАЛА остаток
          // действия первой — теперь только продлевает
          this.playerFlashT = Math.max(this.playerFlashT, 1.0 + 2.8 * power)
          this.playerFlashPower = Math.max(this.playerFlashPower, power)
        }
      }
    }
    // --- боты: теряют цель и «жмурятся» ---
    this.bots.blindNear(at, 16)
  }

  // разжать огненную зону
  // v12 БАГФИКС: молотов горит там, где разбился — на ПАЛУБЕ моста
  // и на перекрытии 2 этажа (floorHeight), а не «проваливается» к
  // рельефу под ними. В воде бутылка гаснет (всплеск, без огня)
  private igniteFire(at: THREE.Vector3): boolean {
    const fl = floorHeight(at.x, at.z, at.y + 0.4)
    // v56 БАГФИКС «молотов горит ПОД водой «ТИХОГО»»: ветка
    // «бутылка гаснет» была морской (fl<0.2 + дно<0.2) — в озере
    // молотов тонул до ложа 2.5 и РАЗЖИГАЛ огонь на дне (пламя/
    // треск/выжженное пятно в 4 м под зеркалом), а пловец от зоны
    // на 2.75 м ниже фильтра dy<2.2 — оружие холостое против
    // пловца. Теперь: любая вода под точкой (уровень — местный)
    // гасит бутылку со всплеском у зеркала; пирс/гребень/палуба
    // (floor ВЫШЕ зеркала) — честно горят
    const wsF = waterSurfaceAt(at.x, at.z)
    if (wsF !== null && fl < wsF + 0.2) {
      // шипит в воде — брызги у поверхности, огня нет
      this.spawnParticles(new THREE.Vector3(at.x, wsF + 0.25, at.z), 0xd6e8f2, 7, 3.2)
      audio.smokeHiss()
      return false
    }
    const pos = new THREE.Vector3(at.x, Math.max(fl, at.y - 0.4), at.z)
    const r = 4.4
    const dur = 9.5
    this.effects.fireZone(pos, dur, r)
    this.spawnParticles(pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xff9030, 8, 3.5)
    audio.molotovBreak(pos.distanceTo(this.player.eyePos()), this.sndDirAt(pos))
    this.fireZones.push({ pos, r, t: 0, dur, crackleT: 0 })
    return true
  }

  // огонь: урон в секунду по игроку и ботам внутри зон
  private updateFireZones(dt: number) {
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const f = this.fireZones[i]
      f.t += dt
      // разгорается первые 0.5 с, гаснет в конце
      let k = Math.min(1, f.t / 0.5)
      if (f.t > f.dur - 1.5) k *= Math.max(0, (f.dur - f.t) / 1.5)
      // треск — не каждый кадр
      f.crackleT -= dt
      if (f.crackleT <= 0) {
        f.crackleT = 0.45 + Math.random() * 0.5
        audio.fireCrackle(f.pos.distanceTo(this.player.eyePos()))
      }
      // игрок
      // v16: за рулём корпус машины защищает от огня (урон ×0.35) —
      // раньше Молотов одинаково жёг и пешехода, и водителя в джипе
      // v51 БАГФИКС «огонь сквозь перекрытие»: зона огня проверялась
      // только по XZ — игрок на 2-м этаже / на палубе моста / райдер
      // колеса (29 м) горели от молотова, лежащего этажом/ярусом НИЖЕ
      // (у взрыва — честная 3D-дистанция, у мины — dy<2.2). Теперь
      // вертикальный фильтр и здесь: колонна огня не достаёт выше 2.2 м
      // v59: гейт 'ground' снят (см. explosion) — огонь достаёт и
      // десантника, задевшего кромку зоны огня при снижении
      if (this.player.hp > 0) {
        const dx = this.player.pos.x - f.pos.x
        const dz = this.player.pos.z - f.pos.z
        const dy = Math.abs(this.player.pos.y - f.pos.y)
        const d = Math.hypot(dx, dz)
        if (d < f.r + 0.4 && dy < 2.2) {
          const edge = Math.max(0.35, 1 - d / (f.r + 0.4))
          // v48: ×0.35 «защита машины» — только РЕАЛЬНО за рулём
          // (флаг driving переиспользуется удочкой/дрезиной — рыбак
          // в молотове получал урон как «в машине»)
          const vShield = this.player.driving && this.vehicles.current() ? 0.35 : 1
          this.player.takeDamage(15 * edge * k * dt * vShield, false)
          if (this.player.hp <= 0 && this.phase !== 'over') {
            this.playerKiller = 'ОГОНЬ (МОЛОТОВ)'
            // v14: смерть от огня — честная запись в килл-фид
            this.callbacks.onKillFeed?.({ killer: 'ОГОНЬ (МОЛОТОВ)', victim: this.pn(), weapon: 'МОЛОТОВ', t: performance.now() })
            this.endMatch(false)
          }
        }
      }
      // боты
      for (const b of this.bots.bots) {
        if (!b.alive) continue
        const dx = b.pos.x - f.pos.x
        const dz = b.pos.z - f.pos.z
        const dy = Math.abs(b.pos.y - f.pos.y)
        const d = Math.hypot(dx, dz)
        if (d < f.r + 0.4 && dy < 2.2) {
          const edge = Math.max(0.35, 1 - d / (f.r + 0.4))
          // v51 БАГФИКС «асимметрия огня»: за рулём ИГРОК получал ×0.35
          // («корпус машины защищает», v16), а бот-водитель — полные
          // 17 dps — молотов был дешёвой противотехнической миной,
          // работавшей только против ИИ. Симметрия с игроком:
          const bv = b.drivingVehicle ? 0.35 : 1
          const res = this.bots.damageBot(b, 17 * edge * k * dt * bv, false, this.pn(), 'ОГОНЬ')
          this.player.stats.damage += res.actual
          if (res.killed) this.notePlayerKill(b.name, false)
        }
      }
      if (f.t > f.dur) this.fireZones.splice(i, 1)
    }
  }

  // разжать дымовую завесу
  private detonateSmoke(at: THREE.Vector3) {
    // v12: дым стелется по поверхности, на которой легла банка —
    // палуба моста / перекрытие этажа; в воде — по зеркалу воды.
    // v56: зеркало — МЕСТНОЕ (море/«ТИХОЕ»): раньше в озере облако
    // разворачивалось на ЛОЖЕ (y≈2.9), на 3.6 м под пловцами
    const fl = floorHeight(at.x, at.z, at.y + 0.4)
    const wsS = waterSurfaceAt(at.x, at.z)
    const inWater = wsS !== null && fl < wsS + 0.2
    const y = inWater ? (wsS ?? 0) + 0.15 : Math.max(fl + 0.4, at.y - 0.6)
    const p = new THREE.Vector3(at.x, y, at.z)
    this.effects.smokeCloud(p)
    audio.smokeHiss()
    this.smokeClouds.push({ pos: p.clone(), t: 0, dur: 18 })
  }

  private updateGrenades(dt: number) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i]
      g.fuse -= dt
      g.vel.y -= 12 * dt
      const next = g.mesh.position.clone().addScaledVector(g.vel, dt)
      // отскок от стен, закрытых дверей и машин
      const preX = next.x, preZ = next.z
      const res = resolveCollisions(next, 0.13, 0.26, next.y)
      if (res.hit) {
        if (g.molotov) {
          // бутылка разбилась о стену — огонь у стены
          this.igniteFire(next.clone())
          this.removeGrenade(g.mesh)
          this.grenades.splice(i, 1)
          continue
        }
        // v48 БАГФИКС «ОТСКОК НАЗАД ВДОЛЬ СТЕНЫ»: инвертировались ОБЕ
        // оси — граната, летевшая ВДОЛЬ стены под острым углом, после
        // касания летела ОБРАТНО вдоль неё же (броски «за угол»
        // обрывались). resolveCollisions выталкивает точку по нормали —
        // ось выталкивания отражаем, вторую лишь гасим (трение)
        const pushX = next.x - preX, pushZ = next.z - preZ
        if (Math.abs(pushX) > Math.abs(pushZ) * 1.5) {
          g.vel.x = -g.vel.x * 0.38; g.vel.z *= 0.72
        } else if (Math.abs(pushZ) > Math.abs(pushX) * 1.5) {
          g.vel.z = -g.vel.z * 0.38; g.vel.x *= 0.72
        } else {
          g.vel.x = -g.vel.x * 0.38
          g.vel.z = -g.vel.z * 0.38
        }
      }
      // v12 БАГФИКС «граната тонет сквозь палубу»: пол — с учётом
      // перекрытий 2 этажа и палуб мостов (floorHeight), а не голый
      // рельеф. Банка под мостом в воде по-прежнему идёт ко дну —
      // палуба выше неё «полом» не считается (правило feetY+0.7)
      // v59 БАГФИКС «граната тонет на ложе»: floorHeight над водой —
      // ДНО: банка ложилась на ложе «ТИХОГО»/моря и взрывалась в
      // 4 м под зеркалом беззвучно-безследно (у РПГ с v56 — всплеск
      // у зеркала). Теперь ЗЕРКАЛО — «пол» для гранаты/«ЗАРИ»/дыма:
      // банка держится у поверхности до срабатывания замедлителя
      const groundY0 = floorHeight(next.x, next.z, next.y)
      const wsG = waterSurfaceAt(next.x, next.z)
      const groundY = wsG !== null && groundY0 < wsG ? wsG : groundY0
      if (next.y < groundY + 0.12) {
        if (g.molotov) {
          // разбилась о землю / палубу / перекрытие
          this.igniteFire(next.clone())
          this.removeGrenade(g.mesh)
          this.grenades.splice(i, 1)
          continue
        }
        next.y = groundY + 0.12
        g.vel.y = Math.abs(g.vel.y) * 0.35
        g.vel.x *= 0.6; g.vel.z *= 0.6
        // v13 БАГФИКС «укатилась на 10 метров»: трение о землю —
        // граната/«ЗАРЯ» ложатся там, где упали, а не скользят до взрыва
        const damp = Math.exp(-6 * dt)
        g.vel.x *= damp; g.vel.z *= damp
      }
      g.mesh.position.copy(next)
      if (g.fuse <= 0) {
        if (g.molotov) {
          this.igniteFire(g.mesh.position.clone())
        } else if (g.smoke) {
          this.detonateSmoke(g.mesh.position.clone())
        } else if (g.flash) {
          this.detonateFlash(g.mesh.position.clone())
        } else {
          this.explosion(g.mesh.position.clone(), 9, 105, g.fromPlayer, 'ГРАНАТА', g.thrower)
        }
        this.removeGrenade(g.mesh)
        this.grenades.splice(i, 1)
      }
    }
  }

  /** v14 БАГФИКС «утечка GPU»: каждый бросок создавал НОВУЮ геометрию
   * и материал, а при удалении делался только scene.remove — за матч
   * (до ~40 снарядов) память текла. Теперь диспозим всё */
  private removeGrenade(mesh: THREE.Mesh | THREE.Group) {
    this.scene.remove(mesh)
    mesh.traverse(o => {
      const m = o as THREE.Mesh
      if (!(m as unknown as { isMesh?: boolean }).isMesh) return
      m.geometry?.dispose()
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      for (const mm of mats) mm?.dispose()
    })
  }

  // ------------------------------------------------------------
  // v63 «ФИЛИН»: РАЗВЕДДРОН — запуск [V] с земли и отзыв тем же [V].
  // Оператор замирает у пульта (без оружия), камера — FPV борта.
  // WASD/SPACE/SHIFT + мышь. Сканер каждые 0.5 с засекает врагов
  // в 48 м — метки 10 с на миникарте. Батарея 75 с, радиус 300 м.
  // ------------------------------------------------------------
  toggleDrone(): string {
    if (this.phase !== 'playing') return ''
    // в воздухе? — отзыв (остаток батареи сохраняется)
    if (this.drone.active) {
      const rest = this.drone.recall()
      this.player.inv.droneCharge = rest
      return `«ФИЛИН» ПРИЗЕМЛИЛСЯ · БАТАРЕЯ ${Math.round(rest)} с`
    }
    // запуск: пешком на земле, не за рулём/пулемётом/удочкой
    if (this.player.state !== 'ground' || this.player.driving || this.player.manning || this.player.freeLook || this.player.riding) return ''
    if (this.drezina.riding || this.zipline.riding || this.trike.riding || this.heli.riding || this.fishing.active) return ''
    if (this.player.inv.drones <= 0) return 'ДРОНА НЕТ — ИЩИТЕ «ФИЛИН» В ВОЕННОМ ТИРЕ'
    if (this.player.inv.droneCharge <= 0.5) return 'БАТАРЕЯ ДРОНА СЕЛА'
    const ok = this.drone.launch(this.player.pos.x, this.player.pos.z, this.player.yaw, this.player.inv.droneCharge)
    if (!ok) return 'ЗАПУСК НЕ УДАЛСЯ'
    this.callbacks.onHUD?.(this.hudState())
    return `«ФИЛИН» В ВОЗДУХЕ · WASD — ПОЛЁТ · SPACE/SHIFT — ВЫСОТА · [V] — ОТЗЫВ`
  }

  /** v63: мышь оператора — курс/наклон FPV-камеры борта */
  droneMouse(dx: number, dy: number) {
    if (this.drone.active) this.drone.onMouse(dx, dy)
  }

  // ------------------------------------------------------------
  // v83 «ПЕРСОНАЖ»: вид от первого/третьего лица ([X]). Тело — SWAT
  // из ботовского кита (стойка/шаг/бег/огонь/смерть), ствол в руках
  // — по активному слоту, как у ботов. В FP тело скрыто (не клипается
  // в камеру), вьюмодель — наоборот, только в FP.
  // ------------------------------------------------------------
  toggleCamera(): string {
    if (this.phase !== 'playing' && this.phase !== 'over') return ''
    // v149 «ЗА РУЛЁМ [X]» (восстановлено в v157): за рулём ТОЖЕ можно
    // третье лицо — камера-погоня в update(); riding без машины
    // (дрезина/фуникуёр) остаётся от первого лица
    const driving = this.player.driving || this.player.riding
    if (this.player.state !== 'ground' || this.player.manning
      || this.spectating || this.drone.active || this.fishing.active) {
      return 'ВИД — ТОЛЬКО ПЕШКОМ НА ЗЕМЛЕ'
    }
    if (driving && !this.vehicles?.current()) return 'ВИД — ТОЛЬКО ПЕШКОМ НА ЗЕМЛЕ'
    if (!driving && !this.playerChar) return 'ПЕРСОНАЖ ЕЩЁ ГРУЗИТСЯ...'
    // v179: цикл fp → tp (погоня) → orbit (орбита) → free (свободная) → fp
    const order: ('fp' | 'tp' | 'orbit' | 'free')[] = ['fp', 'tp', 'orbit', 'free']
    const idx = order.indexOf(this.camMode)
    this.camMode = order[(idx + 1) % order.length]
    const names: Record<string, string> = {
      fp: 'ВИД ОТ ПЕРВОГО ЛИЦА',
      tp: 'ТРЕТЬЕ ЛИЦО · ПОГОНЯ (как прежде)',
      orbit: 'ТРЕТЬЕ ЛИЦО · ОРБИТА (мышь крутит)',
      free: 'СВОБОДНАЯ КАМЕРА (полный обзор)',
    }
    return `${names[this.camMode]} · [X] — ДАЛЬШЕ`
  }

  /** v83: сменить ствол в руках тела игрока (по активному слоту) */
  private setPlayerCharWeapon(wid: string) {
    const anim = this.playerCharAnim
    const ch = this.playerChar
    if (!anim || !ch || !wid || wid === this.playerCharW) return
    const old = ch.getObjectByName('gun')
    if (old) ch.remove(old)
    // v93 «КУЛАКИ ИЗ 3-ГО ЛИЦА» (репорт: «убери эти чертовы
    // кулаки»): без оружия — тело БЕЗ ствола/кулаков в руках
    // (прежние мини-боксы читались как мусор). Рук у рига и так
    // нет — «пустые руки» честнее кулаков-боксов
    if (wid === 'fists') {
      anim.gun = null
      anim.gunLen = 0
      anim.gunMixer = null
      anim.gunFireAction = null
      this.playerCharW = wid
      return
    }
    // v160 «АКМ КАК ВИНТОВКА» (репорт: «как выглядит акм как винтовка
    // или снайперка — исправь со всеми оружиями»): в 3-м лице было
    // ПРОЦЕДУРНОЕ бокс-ружьё buildWeaponModel даже при загруженных
    // FPS-китах. v237: клон ТЕКСТУРНЫХ мешей кита — buildShooterGun
    // (та же система «дуло −L/2, центр 0» — хват не меняется), у
    // каждого ствола своя вспышка-материал; без кита — слитый меш
    const gun = buildShooterGun(wid)
    gun.name = 'gun'
    gun.visible = false
    ch.add(gun)
    anim.gun = gun
    anim.gunLen = weaponLength(wid)
    anim.gunPistol = WEAPONS[wid]?.cls === 'pistol'
    // v85 «АНИМИРОВАННЫЕ СТВОЛЫ»: микшер нового ствола (в TP тело
    // стреляет рывком затвора, как боты)
    anim.gunMixer = null
    anim.gunFireAction = null
    anim.gunLastFireT = 0
    const gActs = animGunActions(wid)
    if (gActs?.fire) {
      anim.gunMixer = new THREE.AnimationMixer(gun)
      anim.gunFireAction = anim.gunMixer.clipAction(gActs.fire)
      anim.gunFireAction.loop = THREE.LoopOnce
      anim.gunFireAction.clampWhenFinished = false
    }
    this.playerCharW = wid
  }

  /** v83+v84+v85: синхронизация тела игрока с контроллером — позы, ствол,
   *  окно «стреляет», ЛОКАЛЬНОЕ направление движения (вбок/назад).
   *  Тело видно ТОЛЬКО В ТРЕТЬЕМ ЛИЦЕ (v85 БАГФИКС «видны прежние руки
   *  и сам перс»: в FP показывались ОДНОВРЕМЕННО СТАРЫЕ руки вьюмодели
   *  и своё тело СКЕЛЕТНОЕ — кисти протыкали торс, двойные руки; A/B
   *  (VLM): «руки проходят сквозь торс»). В FP — как в классическом
   *  шутере: только ствол с руками вьюмодели (слой 1), тело скрыто —
   *  и микшер тела не тикает (дешевле кадр). Ствол в руках тела —
   *  по активному слоту (как у ботов) */
  private updatePlayerCharacter(dt: number) {
    const ch = this.playerChar
    const anim = this.playerCharAnim
    if (!ch || !anim) return
    const bodyOk = !this.spectating && !this.drone.active
      && (this.player.state === 'ground' || this.player.state === 'dead')
      && !this.player.driving && !this.player.riding && !this.player.manning
    const alive = this.player.hp > 0 && this.player.state !== 'dead'
    // v275 «ПЛАВАНИЕ» (репорт «я говорил про анимацию персонажа»):
    // тело гребёт, когда игрок по пояс в воде (та же формула, что
    // замедление ×0.52 в player.ts: ws ниже коленей по floorHeight).
    // v276: расчёт поднят СЮДА (выше fpShowBody) и сохраняется в
    // playerSwimming — FP-ветка ниже решает, показывать ли тело
    const ws = waterSurfaceAt(this.player.pos.x, this.player.pos.z)
    const waterTh = floorHeight(this.player.pos.x, this.player.pos.z, this.player.pos.y + 0.3)
    this.playerSwimming = alive
      && ws !== null && waterTh < ws + 0.2
      && (ws - Math.max(waterTh, this.player.pos.y)) > 0.7   // глубже пояса
      && this.player.state === 'ground' && !this.player.driving
    const swimming = this.playerSwimming
    // v285 «ВЫХОД ИЗ ВОДЫ»: плавание у самого берега (дно поднимается
    // к поверхности, глубина < 1.1 м — уже можно встать) и без
    // движения — клип Swimming To Edge: руки на кромку, отдых.
    // Фронт «вошёл в мелководье» запоминается, выход — обычный ход
    const shallow = this.playerSwimming
      && ws !== null && waterTh !== null
      && (ws - Math.max(waterTh, this.player.pos.y)) < 1.1
    if (this.playerSwimming) this.playerInWater = true
    else if (this.playerInWater) this.playerInWater = false
    const atEdge = shallow && this.playerCharSpeed < 0.4
      && !this.playerOneShot
    // v276 «ГДЕ ПЕРСОНАЖ»: в FP при ПЛАВАНИИ и разовых действиях
    // (дверь/подбор) тело ПОКАЗЫВАЕМ — репорт «персонажа не видно
    // при анимациях»: играли в FP, тело было скрыто целиком и новые
    // клипы жил и в прятки. Голову всё равно прячем (камера в ней),
    // винтовку в руках — тоже (вьюмодель гасим отдельно)
    const fpShowBody = this.camMode === 'fp' && bodyOk
      && ((this.playerOneShot !== null) || this.playerSwimming)
      && !!anim.actions[this.playerOneShot ?? 'swim']   // клип реально есть
    const inTp = (this.camMode !== 'fp' && bodyOk) || fpShowBody
    ch.visible = inTp
    // v85: в FP тела НЕТ — винтовку в руках прячет (ствол рисует
    // вьюмодель камеры на слое 1), голова — только в TP
    // v276: fpBody=true когда тело видно из глаз БЕЗ вьюмодели
    anim.fpBody = fpShowBody
    if (this.playerCharHeads.length) {
      for (const h of this.playerCharHeads) h.visible = inTp && !fpShowBody
    }
    if (!inTp) return
    // ноги на pos игрока; обёртка «лицом в +Z» → по курсу игрока
    ch.position.copy(this.player.pos)
    ch.rotation.y = this.player.yaw + Math.PI
    // ствол в руках — по активному слоту
    this.setPlayerCharWeapon(this.player.activeWeapon().id)
    // скорость — по ФАКТИЧЕСКОМУ перемещению ног (pos двигает
    // наземное движение напрямую; player.vel на земле — 0, и
    // персонаж «стоял» в беге); v84: заодно ЛОКАЛЬНЫЕ компоненты
    // (вперёд+/вправо+) — по ним машина позн выбирает «вбок/назад»
    let v = 0, fwdRaw = 0, sideRaw = 0
    if (this._tpPrev.x < 1e8) {
      const dts = Math.max(dt, 1e-4)
      const vx = (this.player.pos.x - this._tpPrev.x) / dts
      const vz = (this.player.pos.z - this._tpPrev.z) / dts
      v = Math.min(12, Math.hypot(vx, vz))
      // оси игрока: вперёд f=(−sin,−cos); ВПРАВО r=f×up=(cos,−sin)
      // (проверено проекцией: при yaw=0, лицо в −Z, объект +X
      // рендерится в ПРАВОЙ половине экрана — +X и есть «право»)
      const yaw = this.player.yaw
      fwdRaw = vx * -Math.sin(yaw) + vz * -Math.cos(yaw)
      sideRaw = vx * Math.cos(yaw) - vz * Math.sin(yaw)
    }
    this._tpPrev.copy(this.player.pos)
    this.playerCharSpeed += (v - this.playerCharSpeed) * Math.min(1, dt * 6)
    this._tpFwdSm += (fwdRaw - this._tpFwdSm) * Math.min(1, dt * 6)
    this._tpSideSm += (sideRaw - this._tpSideSm) * Math.min(1, dt * 6)
    if (this.playerCharFireT > 0) this.playerCharFireT -= dt
    // v275: таймер разовой анимации (дверь/подбор): клип играется
    // до конца — потом обычная поз-машина
    if (this.playerOneShotT > 0) {
      this.playerOneShotT -= dt
      if (this.playerOneShotT <= 0) this.playerOneShot = null
    }
    // v286 «РЫСКАНЬЕ»: производная yaw (рад/с, +влево по конвенции
    // yaw) со сглаживанием — на лёже без движения играет поворот
    // корпуса proneTurn (влево) / proneTurnR (вправо)
    {
      const yaw = this.player.yaw
      let dyaw = yaw - this._playerYawWas
      while (dyaw > Math.PI) dyaw -= 2 * Math.PI
      while (dyaw < -Math.PI) dyaw += 2 * Math.PI
      const rate = dt > 1e-4 ? dyaw / dt : 0
      this._playerTurnRate += (rate - this._playerTurnRate) * Math.min(1, dt * 8)
      // v288: таймер «лёжа» (переход proneBackStart первые 1.2 с)
      this.playerProneT = this.player.prone ? this.playerProneT + dt : 0
      this._playerYawWas = yaw
    }
    // v286 «СТОЙКА КОЛЕНО» (X): фронт входа — клип перехода (винтовка
    // kneelIn / пистолет pistolKneelIn), фронт выхода — kneelOut /
    // pistolKneelOut; после клипа поз-машина держит статикой
    if (this.player.kneel && !this._playerKneelWas && this.playerOneShot === null
      && this.player.grounded) {
      const pistol = anim.gunPistol && anim.actions.pistolKneelIn
      this.playOneShot(pistol ? 'pistolKneelIn' : 'kneelIn', 1.0)
    }
    if (!this.player.kneel && this._playerKneelWas && this.playerOneShot === null
      && this.player.grounded && this.player.state === 'ground') {
      // выход из колена: вверх — kneelOut; сразу в лёжа (Z из колена)
      // — kneelToProne; в присед (C из колена) — kneelOut покороче
      const pistol = anim.gunPistol && anim.actions.pistolKneelOut
      if (!this.player.prone) this.playOneShot(pistol ? 'pistolKneelOut' : 'kneelOut', 0.9)
    }
    this._playerKneelWas = this.player.kneel
    // v286 «ЛЕЖА→ВВЕРХ»: фронт снятия prone — если встаём в ПРИСЕД,
    // клип Rifle_Prone_To_Crouch; если через КОЛЕНО (X лёжа) —
    // Rifle_Prone_To_Kneel; просто Z (встать) — без клипа (быстрый
    // подъём, как раньше)
    if (!this.player.prone && this._playerProneWas && this.playerOneShot === null
      && this.player.grounded && this.player.state === 'ground') {
      if (this.player.kneel && anim.actions.proneToKneel) {
        this.playOneShot('proneToKneel', 1.2)
      } else if (this.player.crouched && anim.actions.proneToCrouch) {
        this.playOneShot('proneToCrouch', 1.2)
      }
    }
    this._playerProneWas = this.player.prone
    // v285 «ТРИ ФАЗЫ ПРЫЖКА»: фронт отрыва (земля → воздух) —
    // короткий jumpUp (подсед-толчок, once); полёт — jumpLoop
    // (в поз-машине по airborne), посадка — jumpDown (onLanding).
    // v286: с ПИСТОЛЕТОМ — свои клипы (толчок+полёт+посадка в одном
    // Pistol_Jump; с разбега — Pistol_Jump_Run); с разбега винтовкой —
    // длинный прыжок Rifle_Jump_Long (2.3 с, доворот −44°)
    const airNow = !this.player.grounded && this.player.state === 'ground'
    if (airNow && !this.playerAirWas && this.playerOneShot === null
      && !this.player.crouched && !this.player.prone && !this.player.kneel
      && !this.playerSwimming) {
      if (anim.gunPistol && anim.actions.pistolJump) {
        // пистолет: с разбега (скорость > 4) — Pistol_Jump_Run,
        // с места — Pistol_Jump
        this.playOneShot(this.playerCharSpeed > 4 ? 'pistolJumpRun' : 'pistolJump', 0.8)
      } else if (anim.actions.jumpUp && this.playerCharSpeed > 6.2) {
        // винтовка СПРИНТОМ: длинный прыжок с разбега (Jumping.fbx)
        this.playOneShot('jumpLong', 0.8)
      } else if (anim.actions.jumpUp) {
        this.playOneShot('jumpUp', 0.35)
      }
    }
    this.playerAirWas = airNow
    updateSoldierAnim({
      state: 'ground',
      speedNow: alive ? this.playerCharSpeed : 0,
      alive,
      fireT: this.playerCharFireT,
      id: 14,   // ≥14 — «стоит в проходе» (не лавка салона)
      // v84: прыжок/присед/лёжа/направление — из контроллера
      airborne: alive && !this.player.grounded,
      fwd: this._tpFwdSm,
      side: this._tpSideSm,
      crouched: this.player.crouched,
      prone: this.player.prone,
      // v288: секунд с момента «лёжа» — переход proneBackStart
      proneT: this.player.prone ? this.playerProneT : undefined,
      // v275: плавание и разовые действия; v285: у кромки воды без
      // движения — swimToEdge вместо swimIdle (поза «ухватился за край»)
      swim: swimming,
      oneShot: this.playerOneShot ?? undefined,
      // v285: у кромки воды — клип Swimming To Edge
      swimEdge: atEdge,
      // v285: смерть игрока — направление убийцы (клипы PRP)
      deathFromYaw: alive ? undefined : this.playerDeathFromYaw,
      // v288: хедшот в спину — свой клип смерти (death_back_headshot)
      deathHeadshot: alive ? undefined : this.playerDeathHeadshot,
      // v286: стойка КОЛЕНО (X) — статика kneelIdle/pistolKneelIdle
      kneel: this.player.kneel,
      // v286: скорость рысканья (рад/с, +влево) — поворот лёжа
      // (proneTurn влево / proneTurnR вправо), сглаженная
      turnRate: this._playerTurnRate,
      // v287: выдохся (стамина < 30%) — стоя трёт глаза
      tired: this.player.stamina < 30,
    }, anim, dt)
  }

  // ------------------------------------------------------------
  // v37 «ЗАПАДНЯ»: ОСКОЛОЧНАЯ МИНА «ЛЕПЕСТОК»
  // ПЕРВОЕ стационарное средство игрока: не бросок, а постановка
  // (B) у ног. Диск с усиками-датчиками + красный LED (мигает
  // при взводе часто, после — редкая «точка» для внимательных).
  // Взвод 1.2 с: писк — можно успеть отойти. Срабатывает от ЛЮБОГО:
  // бот, машина, сам поставивший. Мины расстреливаются (пуля →
  // детонация). Взрыв: 118 урона / r 7, техника — 190, слух 520 м.
  // ------------------------------------------------------------
  placeMine(): string {
    // вождению/пулемёту/свободному обзору — нет; только пешком на земле
    // v48: + riding — с колеса обозрения мина «с неба» ложилась
    // на рельеф под аттракционом
    if (this.player.state !== 'ground' || this.player.driving || this.player.manning || this.player.freeLook || this.player.riding) return ''
    if (this.player.inv.mines <= 0) return ''
    if (this.mineCd > 0) return ''
    if (this.mines.length >= MINE.maxActive) return 'МИНЫ: ЛИМИТ 4 АКТИВНЫХ'
    const dir = this.player.lookDir()
    const eye = this.player.eyePos()
    const flat = new THREE.Vector3(dir.x, 0, dir.z)
    if (flat.lengthSq() < 1e-4) flat.set(0, 0, -1)
    flat.normalize()
    const fx = eye.x + flat.x * MINE.placeDist
    const fz = eye.z + flat.z * MINE.placeDist
    // в воду не ставим — «ЛЕПЕСТОК» не тонет, он мокнет (потом не взводится).
    // v56 БАГФИКС «мина на дне «ТИХОГО»»: порог был морским — в озере
    // плывущий игрок мог поставить мину на ЛОЖЕ (LED мигал под водой,
    // триггер по пловцу dy 2.75 > 2.2 — никогда). Теперь: точка
    // непригодна, если её пол НИЖЕ местного зеркала; пирс/палуба/мост
    // (пол выше зеркала) — мина ставится честно
    const fy = floorHeight(fx, fz, eye.y)
    {
      const wsM = waterSurfaceAt(fx, fz)
      if (wsM !== null && fy < wsM - 0.12) return 'ВОДА: МИНА НЕ СТАВИТСЯ'
      if (wsM === null && terrainHeight(fx, fz) < MINE.minDepth) return 'ВОДА: МИНА НЕ СТАВИТСЯ'
    }
    // за стену тоже: если на пути коллайдер ближе точки — отказ
    const wall = raycastColliders(eye, flat, MINE.placeDist)
    if (wall && wall.dist < MINE.placeDist - 0.15) return 'СТЕНА: НЕТ МЕСТА'

    this.player.inv.mines--
    this.mineCd = MINE.placeCd

    // ---- 3D: плоский диск + усики-датчики + LED ----
    const g = new THREE.Group()
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x4a5538 })
    const steelMat = new THREE.MeshLambertMaterial({ color: 0x8a8a7a })
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.075, 12), bodyMat)
    disc.position.y = 0.038
    g.add(disc)
    // верхняя тарелка чуть меньше — «ступка» корпуса читается
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.155, 0.035, 12), bodyMat)
    top.position.y = 0.09
    g.add(top)
    // усики-датчики (3 пружинные антенны)
    for (let w = 0; w < 3; w++) {
      const ang = (w / 3) * Math.PI * 2 + 0.5
      const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.005, 0.22, 4), steelMat)
      whisker.position.set(Math.cos(ang) * 0.11, 0.19, Math.sin(ang) * 0.11)
      whisker.rotation.set(Math.sin(ang) * 0.55, 0, Math.cos(ang) * 0.55)
      g.add(whisker)
    }
    // LED — крупная точка + гало (мигаем ОДНИМ материалом: ярко/тускло)
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2418 })
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), ledMat)
    led.position.set(0, 0.115, 0)
    g.add(led)
    // v37: гало — additive-сфера поверх LED: свечение видно издалека,
    // мигает синхронно (тот же материал ссылается из MineEntity)
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    halo.position.set(0, 0.115, 0)
    g.add(halo)
    g.position.set(fx, fy + 0.01, fz)
    this.scene.add(g)

    this.mines.push({ mesh: g, pos: g.position.clone(), armT: MINE.armTime, beepT: 0, ledMat, haloMat: halo.material as THREE.MeshBasicMaterial, ledOn: true })
    audio.minePlant()
    return 'МИНА ПОСТАВЛЕНА · ВЗВОД'
  }

  private updateMines(dt: number) {
    if (this.mineCd > 0) this.mineCd -= dt
    if (this.throwCd > 0) this.throwCd -= dt
    // v285: кулдаун переката лёжа (Space в prone)
    if (this.playerRollCd > 0) this.playerRollCd -= dt
    const r2 = MINE.triggerR * MINE.triggerR
    const rv2 = MINE.triggerVehR * MINE.triggerVehR
    const now = performance.now() / 1000
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i]
      // ---- взвод: писк + быстрый LED ----
      if (m.armT > 0) {
        m.armT -= dt
        m.beepT -= dt
        if (m.beepT <= 0) {
          m.beepT = 0.15
          audio.mineBeep(m.pos.distanceTo(this.player.eyePos()), this.sndDirAt(m.pos))
        }
        if (m.armT <= 0) {
          // взведена — контрольный «двойной» писк
          audio.mineBeep(m.pos.distanceTo(this.player.eyePos()), this.sndDirAt(m.pos))
        }
      }
      // LED: взвод — частая пульсация (10 Гц), взведена — «точка» 1.2 Гц;
      // duty 62% — большую часть времени ГОРИТ (заметность для глаз/VLM)
      const hz = m.armT > 0 ? 10 : 1.2
      const on = (now * hz) % 1 < 0.62
      if (on !== m.ledOn) {
        m.ledOn = on
        m.ledMat.color.setHex(on ? 0xff2418 : 0x341008)
        m.haloMat.opacity = on ? 0.55 : 0.04
      }
      if (m.armT > 0) continue

      // ---- срабатывание: пехота (боты + сам игрок) ----
      let boom = false
      for (const b of this.bots.bots) {
        if (!b.alive || b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute') continue
        const dx = b.pos.x - m.pos.x
        const dz = b.pos.z - m.pos.z
        const dy = Math.abs(b.pos.y - m.pos.y)
        if (dy < 2.2 && dx * dx + dz * dz < r2) { boom = true; break }
      }
      if (!boom && this.player.state === 'ground' && !this.vehicles.current() && !this.player.manning) {
        // v51 БАГФИКС «мина не видит рыбака»: гейт !driving отсекал не
        // только машины (честно — техника триггерит широкой веткой ниже),
        // но и удочку/дрезину — флаг driving переиспользуется (v48, тот
        // же корень что у «рыбак в молотове»). Рыбак В УПОР на взведённой
        // мине не детонировал её никогда; дрезина вообще не входит в
        // vehicles — мина на рельсах не взрывалась. Гейт — по факту
        // нахождения в МАШИНЕ, пешие состояния (удочка/дрезина) триггерят
        const dx = this.player.pos.x - m.pos.x
        const dz = this.player.pos.z - m.pos.z
        const dy = Math.abs(this.player.pos.y - m.pos.y)
        if (dy < 2.2 && dx * dx + dz * dz < r2) boom = true
      }
      // ---- срабатывание: техника (радиус шире — колесо у диска) ----
      if (!boom) {
        for (const v of this.vehicles.vehicles) {
          if (v.destroyed) continue
          const dx = v.pos.x - m.pos.x
          const dz = v.pos.z - m.pos.z
          const dy = Math.abs(v.pos.y - m.pos.y)
          if (dy < 3 && dx * dx + dz * dz < rv2) { boom = true; break }
        }
      }
      if (boom) this.detonateMine(i)
    }
  }

  /** Подрыв мины (по индексу в this.mines). Урон: explosion()
   *  (игрок/боты/стены-фаллоф/бочки) + техника + слух ботов 520 м */
  private detonateMine(idx: number) {
    const m = this.mines[idx]
    if (!m) return
    this.mines.splice(idx, 1)
    this.removeGrenade(m.mesh) // трюк: диспоузит геометрию/материалы (v14)
    this.mineBoomCount++
    // v51: урон технике теперь — ВНУТРИ explosion() (v51 «взрывы бьют
    // технику»): vehDmg 190 в эпицентре — как раньше отдельным циклом
    // (двойного начисления нет — цикл ниже убран), фаллоф общий
    this.explosion(m.pos.clone(), MINE.radius, MINE.damage, true, 'МИНА', undefined, { vehDmg: MINE.vehDamage })
    // выжившие в 520 м идут смотреть (как на колокол — без точной цели)
    this.bots.alertFromShot(m.pos, MINE.hearRadius)
  }

  // ------------------------------------------------------------
  // Взрыв из красной зоны (v18 «БАРРАЖ»: снаряды со СВИСТОМ —
  // сначала звук падения ~0.9 с, потом разрыв; до v18 бомбы
  // взрывались мгновенно и «нечестно»)
  // ------------------------------------------------------------
  private redShells: { x: number; y: number; z: number; t: number }[] = []

  private updateRedZoneBombs(dt: number) {
    // уже запущенные снаряды летят даже если обстрел кончился
    for (let i = this.redShells.length - 1; i >= 0; i--) {
      const s = this.redShells[i]
      s.t -= dt
      if (s.t <= 0) {
        this.redShells.splice(i, 1)
        this.explosion(new THREE.Vector3(s.x, s.y + 0.5, s.z), 11, 80, false, 'БОМБАРДИРОВКА')
      }
    }
    if (!this.zone.bombing) return
    this.redBombTimer -= dt
    if (this.redBombTimer <= 0) {
      this.redBombTimer = 0.5 + Math.random() * 0.8
      // бомба рядом с игроком если он в красной зоне, иначе в случайной точке
      let bx: number, bz: number
      if (this.zone.inRed(this.player.pos.x, this.player.pos.z) && this.player.state === 'ground' && Math.random() < 0.55) {
        const a = Math.random() * Math.PI * 2
        const r = Math.random() * 22
        bx = this.player.pos.x + Math.cos(a) * r
        bz = this.player.pos.z + Math.sin(a) * r
      } else {
        const a = Math.random() * Math.PI * 2
        const r = Math.random() * this.zone.redRadius
        bx = this.zone.redCenter.x + Math.cos(a) * r
        bz = this.zone.redCenter.y + Math.sin(a) * r
      }
      // v12: бомба ложится на ПАЛУБУ моста (если точка над ним) или
      // взрывается у ПОВЕРХНОСТИ воды — раньше «тоняла» ко дну залива
      // v14: честная подпись «БОМБАРДИРОВКА» вместо дефолтной «ГРАНАТА»
      // v55 «ПРИЛИВ»: и у зеркала «ТИХОГО» (уровень 6.5, иначе взрыв
      // «под водой» на ложе 2.5)
      const wsRz = waterSurfaceAt(bx, bz)
      const y = Math.max(groundHeight(bx, bz, 999), wsRz !== null ? wsRz - 0.3 : -0.3)
      // v18: свист слышен по дистанции до игрока
      audio.shellWhistle(Math.hypot(bx - this.player.pos.x, bz - this.player.pos.z))
      this.redShells.push({ x: bx, y, z: bz, t: 0.9 })
    }
  }

  // ------------------------------------------------------------
  // Взаимодействие с лутом, дверями, транспортом
  // ------------------------------------------------------------

  /** v33 «НОЧНАЯ СМЕНА»: ФОНАРИК — тумблер L. Конус света от
   * камеры (60 м — дальше темнота). Ночью включённый фонарь
   * ДЕМАСКИРУЕТ: боты замечают игрока с ×1.55 дистанции —
   * виден свет, а не силуэт */
  toggleFlashlight(): string {
    if (this.player.state === 'dead' || this.player.state === 'freefall' || this.player.state === 'parachute') return ''
    this.flashlight = !this.flashlight
    this.flashlightToggled++
    if (this.flashlight && !this.flashSpot) {
      // тёплый конус; v33 ФИКС (VLM-дефектовка ×2): в физическом
      // режиме света intensity — в канделах; 3.4 не освещало
      // НИЧЕГО дальше 3 м, 480 — работало, но на 25 м читалось
      // слабо (+8%). 1000 кд: 6 м — яркое пятно (тонмаппинг
      // заберёт пересвет), 25 м — заметная подсветка (~3×)
      this.flashSpot = new THREE.SpotLight(0xfff1cf, 0, 62, 0.46, 0.52, 2)
      this.flashTarget = new THREE.Object3D()
      this.scene.add(this.flashSpot, this.flashTarget)
      this.flashSpot.target = this.flashTarget
      this.flashSpot.castShadow = false
    }
    audio.clickFlashlight(this.flashlight)
    return this.flashlight ? 'ФОНАРИК: ВКЛ' : 'ФОНАРИК: ВЫКЛ'
  }

  /** v38 «СОВА»: ПНВ — тумблер N. Пассивный усилитель приходящего
   * света: экспозиция рендера растёт с темнотой (×2.55 в глухую
   * ночь, в подземном ходе — почти как ночью), НЕ демаскирует.
   * Плата — батарея и уязвимость к вспышкам. Днём включать можно,
   * но усиливать нечего — картинка просто зеленеет */
  toggleNV(): string {
    if (this.player.state === 'dead' || this.player.state === 'freefall' || this.player.state === 'parachute') return ''
    if (!this.player.inv.pnv) return 'ПНВ «СОВА» НЕ НАЙДЕН — ИЩИТЕ В ВОЕННОМ ТИРЕ / АИРДРОПЕ'
    if (!this.nvOn && this.player.inv.pnvCharge <= 0) return 'ПНВ: БАТАРЕЯ СЕЛА'
    this.nvOn = !this.nvOn
    this.nvToggled++
    audio.clickNV(this.nvOn)
    if (this.nvOn) audio.startNVHum()
    else audio.stopNVHum()
    return this.nvOn ? 'ПНВ «СОВА»: ВКЛ' : 'ПНВ: ВЫКЛ'
  }

  interact(): string | null {
    if (this.player.state !== 'ground') return null

    // v152R: конусы v141 — [F] пинает стоящий рядом конус
    const kickCone = this.cones?.kickable(this.player.pos)
    if (kickCone) {
      const yaw = this.player.yaw
      this.cones.kick(kickCone, Math.sin(yaw), Math.cos(yaw))
      return 'КОНУС СБИТ'
    }

    // v287 «УДУШЕНИЕ» (клипы юзера Strangling/Taken_Hostage): незаметный
    // подход К СПИНЕ бота < 1.6 м и [F] = тихое убийство без шума
    // (alertFromShot не зовём — округу не поднимаем). Условия: бот
    // жив, НЕ в бою, игрок за его спиной (угол взглядов < 60°)
    {
      const eye = this.player.eyePos()
      const dir = this.player.lookDir()
      let victim: (typeof this.bots.bots)[number] | null = null
      const flat = new THREE.Vector3(dir.x, 0, dir.z)
      if (flat.lengthSq() > 1e-4) {
        flat.normalize()
        for (const b of this.bots.bots) {
          if (!b.alive || b.state === 'combat') continue
          if (b.pos.distanceTo(eye) > 1.6) continue
          // спина бота: душим, если игрок подходит СЗАДИ (взгляд
          // бота ≈ направление взгляду игрока, угол < 60°)
          const bDir = new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw))
          if (bDir.angleTo(flat) < Math.PI / 3) { victim = b; break }
        }
      }
      if (victim) {
        // анимации: игрок душит (strangle), жертва — hostage (руки
        // схвачены, обмякла в руках); смерть мгновенная и тихая
        this.playOneShot('strangle', 1.8)
        // у бота тело живёт в bot.mesh.userData.soldier (bots.ts)
        const va = (victim as unknown as { mesh?: { userData?: { soldier?: {
          actions?: Record<string, { reset(): void; fadeIn(t: number): void; play(): void }>
        } } } }).mesh
        const hostAct = va?.userData?.soldier?.actions?.hostage
        if (hostAct) { hostAct.reset(); hostAct.fadeIn(0.12); hostAct.play() }
        this.bots.damageBot(victim, 9999, false, this.playerNick, 'УДУШЕНИЕ')
        return 'УДУШЕНИЕ — тихо снял'
      }
    }

    // v45 «ПРОКАТ»: на аттракционе — F значит «выйти» (ветка
    // ПЕРВОЙ: пулемёт/машина подождут — игрок в кабинке на высоте)
    if (this.player.riding) {
      return this.rides.exit(this.player)
    }

    // v46 «МУРАВЕЙ»: на дрезине — F = слезть (на ходу — совет
    // затормозить; система сама не отпустит на скорости)
    if (this.drezina.riding) {
      return this.drezina.exit(this.player)
    }
    // v51 «ИКАР»: за ручкой дельтаплана — F = высадка на земле /
    // ПРЫЖОК С ПАРАШЮТОМ в полёте (ветка рано: игрок в воздухе)
    if (this.trike.riding) {
      return this.trike.exit(this.player)
    }
    // v252 «Ми-8»: за штурвалом вертолёта — F = высадка/прыжок
    if (this.heli.riding) {
      return this.heli.exit(this.player)
    }
    // v52 «СТРЕЛА»: на тросе — F = спрыгнуть (купол сам < 85 м) /
    // штатный сход у финиша (ветка рано: игрок в воздухе)
    if (this.zipline.riding) {
      return this.zipline.exit(this.player)
    }
    // v46 «РЫБАЛКА»: за удочкой — F = подсечка на поклёвке /
    // «достаточно» в ожидании
    if (this.fishing.active) {
      const msg = this.fishing.action(this.player)
      if (msg) return msg
      return null
    }

    // v36 «КАРАУЛ»: станковый «УТЁС» — сесть за пулемёт / сойти.
    // Ветка ПЕРВОЙ: за пулемётом F значит «покинуть», рядом с ним —
    // «заступить» (машина/дверь/лут подождут — они не уезжают)
    if (this.player.manning) {
      this.exitTurret()
      return 'СОШЛИ С ПУЛЕМЁТА'
    }

    // v48 БАГФИКС «ДВА СИДЕНЬЯ ОДНОВРЕМЕННО»: посадочные ветки
    // (турель/аттракционы/дрезина/канатка) стояли ДО проверки
    // driving, а board()/enterTurret() не сбрасывают player.driving —
    // подъехав машиной к наземному «УТЁСУ» или нижней кабинке колеса,
    // игрок входил СРАЗУ в два состояния: машина оставалась занята
    // (её апдейтер каждый кадр возвращал «тело» в салон), а турель
    // наводилась и стреляла «из едущей машины». Теперь за рулём F =
    // ТОЛЬКО выход (канатка/машина), все посадки — строго пешком
    if (this.player.driving) {
      if (this.cable.riding) return this.cable.exit(this.player)
      const v = this.vehicles.current()
      if (v) {
        this.vehicles.exitPlayer(v, this.player)
        return 'ВЫШЛИ ИЗ МАШИНЫ'
      }
      return null
    }

    {
      // v69 «ПОБЕГ»: в кабине ЮВ вышки ТЮРЬМЫ зоны «УТЁСА» (r 1.75
      // от центра) и анкера троса L6 (boardR 2.4, ЮЗ угол) ПЕРЕКРЫВАЮТСЯ
      // — [F] идёт БЛИЖАЙШЕМУ: у угла — трос, у центра/севера — пулемёт.
      // ДО фикса турель глотала F по всей кабине: доехал до люльки,
      // хотел на трос — садился за пулемёт (репорт «не могу войти»-цикл:
      // подсказка HUD показывала ТРОС, а interact сажал за УТЁС)
      const tr = this.turretNear()
      if (tr) {
        const zl = this.zipline.boardable(this.player.pos)
        if (zl >= 0) {
          const zs = ZIPLINES[zl]
          const dZ = Math.hypot(this.player.pos.x - zs.ax, this.player.pos.z - zs.az)
          const dT = Math.hypot(this.player.pos.x - tr.x, this.player.pos.z - tr.z)
          if (dZ < dT) return this.zipline.board(this.player, zl)
        }
        this.enterTurret(tr)
        return '«УТЁС» 12,7 ММ: ЛКМ — ОЧЕРЕДЬ · СЛЕДИ ЗА ПЕРЕГРЕВОМ'
      }
    }

    // v45 «ПРОКАТ»: аттракционы — кабинка колеса в нижней зоне
    // или лошадка карусели рядом (посадка — как в транспорт)
    {
      const t = this.rides.boardable(this.player.pos)
      if (t) return this.rides.board(t, this.player)
    }

    // v46 «МУРАВЕЙ»: дрезина на станции — сесть и качать
    if (this.drezina.boardable(this.player.pos)) {
      return this.drezina.board(this.player)
    }

    // v51 «ИКАР»: мотодельтаплан на стоянке у ВПП — сесть и лететь
    if (!this.player.driving && this.trike.boardable(this.player.pos)) {
      return this.trike.board(this.player)
    }

    // v252 «Ми-8»: вертолёт на площадке базы «ЩИТ» — сесть и взлетать
    if (!this.player.driving && this.heli.boardable(this.player.pos)) {
      return this.heli.board(this.player)
    }

    // v52 «СТРЕЛА»/v67 «СЕТЬ»: у ЛЮБОГО анкера сети зиплайнов —
    // зацепиться и ехать (boardable возвращает индекс БЛИЖАЙШЕЙ
    // линии: МЕТЕО-хаб — 2 анкера, ВЫСОТКА/ФАКЕЛ/СЕВЕР — по одному)
    if (!this.player.driving) {
      const zl = this.zipline.boardable(this.player.pos)
      if (zl >= 0) {
        return this.zipline.board(this.player, zl)
      }
    }

    // v28 «ВЫСОТА»: канатная дорога — посадка у кабинки
    {
      const cab = this.cable.cabinNear(this.player.pos)
      if (cab) {
        this.cable.board(cab, this.player)
        return 'КАНАТКА «ЗАРЯ»: [F] — ВЫЙТИ У ПЛАТФОРМЫ'
      }
    }

    // v65 «ВЫСОТКА»: ГРУЗОВОЙ ПОДЪЁМНИК — [F] в люльке: едет к
    // СЛЕДУЮЩЕЙ остановке в текущем направлении (на земле и крыше
    // направление разворачивается). Люлька довозит игрока стоя
    // (floorHeight подхватывает динамическую палубу)
    // v66 «ЭТАЖИ»: кран-люлька на крюке — та же физика, свои
    // подписи (остановки ЗЕМЛЯ ↔ СТРЕЛА 89 м)
    const hst = nearestHoist(this.player.pos.x, this.player.pos.z, this.player.pos.y)
    if (hst) {
      if (hst.moving) return hst.crane ? 'КРАН-ЛЮЛЬКА ЕДЕТ — ДЕРЖИСЬ' : 'ПОДЪЁМНИК ЕДЕТ — ПРИДЕРЖИВАЙСЯ ЗА ПЕРИЛА'
      const dest = hoistCallNext(hst)
      if (dest < 0) return hst.crane ? 'КРАН-ЛЮЛЬКА УЖЕ ЕДЕТ' : 'ПОДЪЁМНИК УЖЕ ЕДЕТ'
      if (hst.crane) return dest === 89
        ? 'КРАН-ЛЮЛЬКА: К СТРЕЛЕ (89 М) — С ВЕРХА БЭЙС-ДЖАМП НА КРЫШУ'
        : 'КРАН-ЛЮЛЬКА: ВНИЗ — НА ЗЕМЛЮ'
      return dest === 30
        ? 'ПОДЪЁМНИК: НА КРЫШУ (90 М) — ПРИДЕРЖИВАЙСЯ ЗА ПЕРИЛА'
        : `ПОДЪЁМНИК: ЭТАЖ ${hst.floors[hst.stopIdx]} → ${dest}`
    }

    // v64 «ФАСАД»: СЕЙФ «ШИФР» — взлом кодового диска: 4 щелчка
    // по [F] (между щелчками ≥0.45 с — диск «крутят», а не долбят),
    // каждый щелчок ГРОМКО слышат боты в 95 м. 4-й — створка
    // распахивается, содержимое (2×mid + 1×military) у ног
    const safe = nearestSafe(this.player.pos.x, this.player.pos.z, this.player.pos.y, 2.1)
    if (safe && !safe.opened) {
      const now = performance.now()
      if (now - this.safeLastClick < 450) {
        return `СЕЙФ «ШИФР»: ДИСК ${safe.dial}/4 — НЕ СПЕШИ`
      }
      this.safeLastClick = now
      safe.dial++
      safe.dialPiv.rotation.z += Math.PI / 2
      audio.click()
      this.bots.alertFromShot(new THREE.Vector3(safe.x, safe.y + 1, safe.z), 95)
      if (safe.dial >= 4) {
        safe.opened = true
        safe.doorPiv.rotation.y = -1.9
        audio.door()
        for (let i = 0; i < 3; i++) {
          const item = makeLootItem(i === 2 ? 'military' : 'mid', this.rand)
          this.loot.spawn(item, safe.x + (this.rand() - 0.5) * 1.1, safe.y + 0.3, safe.z + 0.85 + (this.rand() - 0.5) * 0.5, 'mid')
        }
        return 'СЕЙФ «ШИФР» ВСКРЫТ — СОДЕРЖИМОЕ У НОГ'
      }
      return `СЕЙФ «ШИФР»: ДИСК ${safe.dial}/4`
    }

    // v68 «КОЛОС»: РЫЧАГ НОРИИ в весовой элеватора — [F] → ПУСК:
    // грохот привода + лента бежит + зерно сыплется из жёлоба —
    // ГРОХОТ разносится, боты в 120 м бегут на звук (ловушка-
    // приманка — преемник колокола-«БЛАГОВЕСТ» v64)
    if (nearestElevatorLever(this.player.pos.x, this.player.pos.z, this.player.pos.y, 2.4)) {
      ELEVATOR_ANIM.runT = 4
      audio.elevatorRun()
      this.bots.alertAirdrop(new THREE.Vector3(
        ELEVATOR.x + ELEVATOR.leverDx,
        ELEVATOR.baseH + 1.2,
        ELEVATOR.z + ELEVATOR.leverDz,
      ), ELEVATOR.lureR)
      return `ГРОХОТ НОРИИ! — приманивает ботов в ${ELEVATOR.lureR} м`
    }

    // дверь
    const door = nearestDoor(this.player.pos.x, this.player.pos.z, this.player.pos.y, 2.3)
    if (door) {
      toggleDoor(door)
      // v275: анимация тела «открывает дверь» (клип Sketchfab CC-BY,
      // 4.1 с; замирает в конце — game.ts сбросит по таймеру).
      // После toggleDoor open=true — «только что ОТКРЫЛИ» (была закрыта)
      if (door.open) this.playOneShot('openDoor', 4.0)
      audio.door()
      return door.open ? 'ДВЕРЬ ОТКРЫТА' : 'ДВЕРЬ ЗАКРЫТА'
    }

    // машина
    const v = this.vehicles.nearest(this.player.pos, 3.4)
    if (v) {
      this.vehicles.enter(v, this.player)
      return 'WASD — ГАЗ И ПОВОРОТЫ · SPACE — ТОРМОЗ'
    }

    // аирдроп
    if (this.airdrop && this.airdrop.landed && !this.airdrop.opened) {
      const d = Math.hypot(this.player.pos.x - this.airdrop.pos.x, this.player.pos.z - this.airdrop.pos.z)
      if (d < 2.6) {
        this.airdrop.opened = true
        for (const item of this.airdrop.contents) {
          this.loot.spawn(item, this.airdrop.pos.x + (Math.random() - 0.5) * 2.5, this.airdrop.pos.y - 0.45, this.airdrop.pos.z + (Math.random() - 0.5) * 2.5, 'military')
        }
        this.airdrop.dispose(this.scene)
        return 'АИРДРОП ОТКРЫТ'
      }
    }
    // v61 «ЗАРНИЦА»: вызывной ящик №2 — тот же ритуал вскрытия
    if (this.airdrop2box && this.airdrop2box.landed && !this.airdrop2box.opened) {
      const d2 = Math.hypot(this.player.pos.x - this.airdrop2box.pos.x, this.player.pos.z - this.airdrop2box.pos.z)
      if (d2 < 2.6) {
        this.airdrop2box.opened = true
        for (const item of this.airdrop2box.contents) {
          this.loot.spawn(item, this.airdrop2box.pos.x + (Math.random() - 0.5) * 2.5, this.airdrop2box.pos.y - 0.45, this.airdrop2box.pos.z + (Math.random() - 0.5) * 2.5, 'military')
        }
        this.airdrop2box.dispose(this.scene)
        this.airdrop2box = null
        return 'ВЫЗЫВНОЙ ЯЩИК ОТКРЫТ'
      }
    }
    const e = this.loot.nearest(this.player.pos.x, this.player.pos.z, 2.6, this.player.pos.y + 1)
    if (e) {
      const beforeH = this.player.inv.helmetLevel, beforeV = this.player.inv.vestLevel
      const label = this.player.pickup(e, this.loot)
      if (label) {
        this.loot.remove(e)
        audio.pickup()
        // v274: подбор шлема/жилета — обновить видимую экипировку
        if (this.player.inv.helmetLevel !== beforeH || this.player.inv.vestLevel !== beforeV) this.updatePlayerGear()
        // v275: анимация тела «нагибается за лутом» (Sketchfab CC-BY)
        this.playOneShot('pickUp', 2.2)
        return label
      }
    }
    // v46 «РЫБАЛКА»: снасти рядом — берём удочку. ПОСЛЕ лута:
    // улов у ног подбирается ПЕРВЫМ — F не «перезапускает» ужение
    {
      const fs = this.fishing.nearSpot(this.player.pos)
      if (fs) return this.fishing.start(fs, this.player)
    }
    return null
  }

  // ------------------------------------------------------------
  // v178 «ТОПЛИВО»: [G] — заправка. Два источника:
  //  1) канистра из рюкзака (fuelcans) — у ЛЮБОЙ моторной машины
  //     в 3.5 м (в т.ч. своей): +20 л, канистра расходуется;
  //  2) колонка АЗС «Галоген» (r 6 м от GAS_STATION) — БЕЗ
  //     канистры, но медленно: 8 л/с, пока держишь G (насос качает).
  // Вёсельная лодка/велосипед — «не нужно» (бака нет).
  // Возвращает подпись для тоста.
  // v272 «КОНТЕКСТНЫЙ [G]» (аудит «ПРОКАЧАЙ ИГРУ»): раньше на одной
  // клавише висели ДВА обработчика — refuel() (v178) и throwGrenade().
  // У машины с гранатой в запасе одно нажатие одновременно заправляло
  // И бросало гранату (взрыв себе под ногами/по своей машине). Теперь
  // GameShell решает по контексту: моторная машина в 3.5 м или колонка
  // АЗС в 6 м → заправка; в любом другом месте → граната (ваниль).
  // Пороги обязаны совпадать с refuel() — там bd=3.5, atPump=6.
  canRefuelHere(): boolean {
    if (this.player.state !== 'ground') return false
    const p = this.player.pos
    if (Math.hypot(p.x - GAS_STATION.x, p.z - GAS_STATION.z) < 6) return true
    for (const v of this.vehicles.vehicles) {
      if (v.destroyed || v.fuelMax <= 0) continue
      if (Math.hypot(p.x - v.pos.x, p.z - v.pos.z) < 3.5) return true
    }
    return false
  }

  refuel(): string | null {
    if (this.player.state !== 'ground') return null
    const p = this.player.pos
    // ближайшая моторная машина
    let veh: import('./vehicles').Vehicle | null = null
    let bd = 3.5
    for (const v of this.vehicles.vehicles) {
      if (v.destroyed || v.fuelMax <= 0) continue
      const d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z)
      if (d < bd) { bd = d; veh = v }
    }
    const atPump = Math.hypot(p.x - GAS_STATION.x, p.z - GAS_STATION.z) < 6
    if (!veh && !atPump) return 'ЗАПРАВКА: НУЖНА МАШИНА РЯДОМ (ИЛИ АЗС «ГАЛОГЕН»)'
    // канистра — быстрый способ
    if (veh && this.player.inv.fuelcans > 0) {
      const before = veh.fuel
      veh.fuel = Math.min(veh.fuelMax, veh.fuel + 20)
      const added = Math.round(veh.fuel - before)
      this.player.inv.fuelcans--
      audio.pickup()
      return `ЗАПРАВЛЕНО +${added} л · ОСТАЛОСЬ ${Math.round(veh.fuel)}/${veh.fuelMax} л (канистр: ${this.player.inv.fuelcans})`
    }
    // колонка: без канистры — качаем помалу, машина в 6 м от пистолета
    if (atPump) {
      // ищем машину у колонки пошире
      let pv: import('./vehicles').Vehicle | null = null
      let pbd = 8
      for (const v of this.vehicles.vehicles) {
        if (v.destroyed || v.fuelMax <= 0) continue
        const d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z)
        if (d < pbd) { pbd = d; pv = v }
      }
      if (!pv) return 'КОЛОНКА «ГАЛОГЕН»: ПОДВЕДИ МАШИНУ (8 М) И ДЕРЖИ [G]'
      if (pv.fuel >= pv.fuelMax - 0.01) return 'БАК ПОЛОН'
      pv.fuel = Math.min(pv.fuelMax, pv.fuel + 8 * 0.25)   // один «нажим» = 2 л
      audio.pickup()
      return `НАСОС: ${Math.round(pv.fuel)}/${pv.fuelMax} л (ДЕРЖИ [G])`
    }
    if (veh) return 'НЕТ КАНИСТРЫ — ЗАПРАВЬСЯ НА АЗС «ГАЛОГЕН» ([G] У КОЛОНКИ)'
    return null
  }

  // ------------------------------------------------------------

  // ------------------------------------------------------------
  // v36 «КАРАУЛ»: СТАНЦИОНАРНЫЙ НСВ-12,7 «УТЁС»
  // ------------------------------------------------------------
  /** ближайший «УТЁС» в радиусе посадки (и по высоте — турели
   *  на вышках не «ловят» игрока, идущего по двору под ними) */
  private turretNear(): TurretState | null {
    const p = this.player.pos
    let best: TurretState | null = null
    let bd = TURRET.mountR * TURRET.mountR
    for (const t of this.turrets) {
      if (Math.abs(p.y - t.floorY) > 1.6) continue
      const d = (p.x - t.x) ** 2 + (p.z - t.z) ** 2
      if (d < bd) { bd = d; best = t }
    }
    return best
  }

  /** заступить за пулемёт: позиция стрелка за сцепкой, наводка = взгляд */
  private enterTurret(t: TurretState) {
    this.mannedTurret = t
    const p = this.player
    p.manning = true
    p.crouched = false
    p.prone = false
    // v52 БАГФИКС «ЗАСТРЯВШИЙ СПРИНТ»: sprinting не сбрасывался —
    // updateGround рано возвращается за пулемётом, флаг висел TRUE
    // весь сеанс: FOV +5° и замороженная полоска выносливости
    p.sprinting = false
    p.cancelActions()
    // встали ЗА стволом (по текущему наведению), взгляд вдоль ствола
    const yaw = t.head.rotation.y
    p.pos.set(t.x + Math.sin(yaw) * 0.62, t.floorY + 0.02, t.z + Math.cos(yaw) * 0.62)
    p.yaw = yaw
    p.pitch = -0.12
    audio.turretMount()
  }

  /** сойти: остаёмся там же (платформа/гнездо ровные), оружие
   *  остаётся наведённым, как оставили (визуально честно) */
  private exitTurret() {
    this.mannedTurret = null
    this.player.manning = false
    this.player.firing = false
  }

  /** очередь 12.7 мм: лента → перегрев → hitscan + слух 900 м */
  private turretFire() {
    const t = this.mannedTurret
    if (!t) return
    // v48: + driving — двойное состояние (руль+турель) стреляло
    // 12,7 мм из салона едущей машины
    if (this.player.state !== 'ground' || this.player.freeLook || this.player.driving) return
    if (t.cooldown > 0 || t.locked) return
    if (t.reloadT > 0) return
    if (t.belt <= 0) {
      // лента пуста — смена (6 с): очередь замолкает, HUD считает
      t.reloadT = TURRET.beltReload
      audio.turretBelt()
      return
    }
    t.belt--
    t.cooldown = TURRET.rof
    t.heat = Math.min(1, t.heat + TURRET.heatPerShot)
    t.hotHold = 0.45
    if (t.heat >= TURRET.lockAt) {
      t.locked = true
      audio.turretOverheat()
      // пар из-под ствола: мировая позиция дула
      this.spawnParticles(t.inner.localToWorld(t.muzzle.clone()), 0xd8d8d8, 14, 1.4)
    }
    // направление = взгляд стрелка; разброс растёт с нагревом ствола
    const dir = this.player.lookDir()
    const spread = TURRET.spreadBase + t.heat * TURRET.spreadHeat
    dir.x += (Math.random() - 0.5) * spread * 2
    dir.y += (Math.random() - 0.5) * spread * 2
    dir.z += (Math.random() - 0.5) * spread * 2
    dir.normalize()
    const origin = this.player.eyePos()
    this.fireHitscan(TURRET_WPN, dir, origin, true)
    this.bots.alertFromShot(origin, TURRET.hearRadius)
    this.player.stats.shotsFired++
    this.turretShots++
    this.turretGlowT = TURRET.visT
    // подброс камеры (компенсируется мышью — очередь «лесенкой»)
    this.player.pitch = Math.min(1.45, this.player.pitch + TURRET.recoilPitch * (0.7 + Math.random() * 0.6))
    this.shakeT = Math.max(this.shakeT, 0.16)
    this.shakeAmp = Math.max(this.shakeAmp, TURRET.shakeAmp)
    audio.turretShot(t.heat)
  }

  /** каждый кадр: наводка, охлаждение, лента, огонь зажатой ЛКМ */
  private updateTurrets(dt: number) {
    if (this.turretGlowT > 0) this.turretGlowT -= dt
    const t = this.mannedTurret
    if (t && this.player.manning) {
      // ствол повторяет взгляд: азимут + угол места
      t.head.rotation.y = this.player.yaw
      t.inner.rotation.x = this.player.pitch
      // вертикаль станка: ниже парапета не вертится (−1.15..+0.35)
      this.player.pitch = Math.max(-1.15, Math.min(0.35, this.player.pitch))
      // огонь зажатой ЛКМ (клик мгновенный — через onTurretFire)
      // v48: + driving — гейт синхронно с turretFire()
      if (this.player.firing && this.player.state === 'ground' && !this.player.freeLook && !this.player.driving) {
        this.turretFire()
      }
    }
    for (const tt of this.turrets) {
      tt.cooldown = Math.max(0, tt.cooldown - dt)
      // ствол: очередь греет быстрее, чем он остывает — остывание
      // только на паузах > 0.45 с (hotHold); в вентиляции после
      // перегрева — усиленный продув (0.30/с, очередь молчит)
      if (tt.hotHold > 0) {
        tt.hotHold -= dt
      } else if (tt.locked) {
        tt.heat = Math.max(0, tt.heat - TURRET.coolLocked * dt)
        if (tt.heat <= TURRET.unlockAt) tt.locked = false
      } else {
        tt.heat = Math.max(0, tt.heat - TURRET.coolIdle * dt)
      }
      // смена ленты
      if (tt.reloadT > 0) {
        tt.reloadT -= dt
        if (tt.reloadT <= 0) tt.belt = TURRET.belt
      }
    }
  }

  // подпись ближайшего интерактивного объекта (дверь/машина/лут)
  private interactLabel(): string | null {
    if (this.player.state !== 'ground') return null
    // v36 «КАРАУЛ»: за станковым «УТЁСом» / рядом с ним
    if (this.player.manning) {
      const t = this.mannedTurret
      if (t && t.locked) return 'ПЕРЕГРЕВ — ВЕНТИЛЯЦИЯ… [F] — СОЙТИ'
      return 'СОЙТИ С ПУЛЕМЁТА [F]'
    }
    // v45 «ПРОКАТ»: на аттракционе — предлагаем выход
    if (this.player.riding) {
      return this.rides.ride?.kind === 'wheel'
        ? 'ВЫЙТИ У НИЖНЕЙ ТОЧКИ [F] · В ПУТИ — ПРЫЖОК'
        : 'СПЕШИТЬ [F]'
    }
    // v46 «МУРАВЕЙ»: на дрезине — подсказка про ход
    if (this.drezina.riding) {
      return Math.abs(this.drezina.speed) > 0.5
        ? `ДРЕЗИНА «МУРАВЕЙ» · ${(this.drezina.speed > 0 ? 'К ЛЕСОПОГРУЗКЕ' : 'К СТАНЦИИ')} ${Math.abs(this.drezina.speed).toFixed(1)} м/с · [S] ТОРМОЗ`
        : 'ДРЕЗИНА: [W] КАЧАТЬ ВПЕРЁД · [S] НАЗАД · [F] СЛЕЗТЬ'
    }
    // v51 «ИКАР»: панель пилота (скорость/высота/газ)
    if (this.trike.riding) {
      return this.trike.isAirborne
        ? `«ИКАР» · ${Math.round(this.trike.vSpeed * 3.6)} КМ/Ч · ВЫС ${Math.max(0, Math.round(this.trike.alt - terrainHeight(this.trike.pos.x, this.trike.pos.z)))} М · ГАЗ ${this.trike.gasPct}%`
        : this.trike.vSpeed > 2
          ? `РАЗБЕГ ${Math.round(this.trike.vSpeed * 3.6)} КМ/Ч · [S] — ОТРЫВ НА ${Math.round(TRIKE.vRotate * 3.6)} КМ/Ч`
          : '«ИКАР»: [SHIFT] — ГАЗ · [S] — ОТРЫВ · [F] — ВЫХОД'
    }
    // v252 «Ми-8»: панель пилота вертолёта (скорость/высота/шаг)
    if (this.heli.riding) {
      return this.heli.isAirborne
        ? `«Ми-8» · ${Math.round(this.heli.vSpeed * 3.6)} КМ/Ч · ВЫС ${Math.max(0, Math.round(this.heli.alt - terrainHeight(this.heli.pos.x, this.heli.pos.z)))} М · ШАГ ${this.heli.gasPct}%`
        : '«Ми-8»: [SHIFT] — ШАГ-ГАЗ ДО ОТРЫВА · [W]/[S] — НАКЛОН · [F] — ВЫХОД'
    }
    // v46 «РЫБАЛКА»: панель ужения
    if (this.fishing.active) {
      const st = this.fishing.state()
      return st.hint ? `${st.message} · ${st.hint}` : st.message || 'РЫБАЛКА'
    }
    if (!this.player.driving && !this.player.riding) {
      const t = this.rides.boardable(this.player.pos)
      if (t) return t.kind === 'wheel'
        ? 'ПОКАТАТЬСЯ НА КОЛЕСЕ [F]'
        : 'ПОКАТАТЬСЯ НА КАРУСЕЛИ [F]'
    }
    if (!this.player.driving && this.drezina.boardable(this.player.pos)) return 'ПОКАТАТЬСЯ НА ДРЕЗИНЕ [F]'
    // v51 «ИКАР»: стоянка у южного торца ВПП
    if (!this.player.driving && !this.trike.destroyed && !this.trike.isAirborne
      && Math.hypot(this.player.pos.x - this.trike.pos.x, this.player.pos.z - this.trike.pos.z) < TRIKE.boardR) {
      return 'МОТОДЕЛЬТАПЛАН «ИКАР» [F]'
    }
    // v252 «Ми-8»: площадка базы «ЩИТ»
    if (!this.player.driving && this.heli.boardable(this.player.pos)) {
      return 'ВЕРТОЛЁТ «Ми-8» [F]'
    }
    // v52 «СТРЕЛА»/v67 «СЕТЬ»: подсказка у анкера любой линии;
    // v69: в кабине вышки с «УТЁСОМ» — БЛИЖАЙШИЙ анкер/пулемёт
    if (!this.player.driving) {
      const zl = this.zipline.boardable(this.player.pos)
      if (zl >= 0) {
        const zs = ZIPLINES[zl]
        const tr = this.turretNear()
        if (!tr) return `ТРОС «${zs.name}»: [F] — ПОЕХАЛИ → ${zs.to}`
        const dZ = Math.hypot(this.player.pos.x - zs.ax, this.player.pos.z - zs.az)
        const dT = Math.hypot(this.player.pos.x - tr.x, this.player.pos.z - tr.z)
        if (dZ < dT) return `ТРОС «${zs.name}»: [F] — ПОЕХАЛИ → ${zs.to}`
      }
    }
    if (!this.player.driving && this.turretNear()) return 'ЗАСТУПИТЬ ЗА «УТЁС» [F]'
    // v28 «ВЫСОТА»: в кабинке канатки — предлагаем выход
    if (this.player.driving && this.cable.riding) return 'ВЫЙТИ ИЗ КАБИНКИ [F]'
    // v67 БАГФИКС «ВЫЙТИ ИЗ МАШИНЫ на тросе»: в езде по зиплайну
    // подсказка проваливалась в автомобильную ветку (наследие v52) —
    // теперь своя: спрыгнуть/финиш сам
    if (this.player.driving && this.zipline.riding) {
      return `ПО «${this.zipline.lineName}»: F — СПРЫГНУТЬ (ПАРАШЮТ) · ФИНИШ — САМ`
    }
    if (this.player.driving) return 'ВЫЙТИ ИЗ МАШИНЫ'
    const cab = this.cable.cabinNear(this.player.pos)
    if (cab) return 'СЕСТЬ В КАБИНКУ КАНАТКИ'
    const door = nearestDoor(this.player.pos.x, this.player.pos.z, this.player.pos.y, 2.3)
    if (door) return door.open ? 'ЗАКРЫТЬ ДВЕРЬ' : 'ОТКРЫТЬ ДВЕРЬ'
    // v65: подсказка подъёмника (до лута — люлька важнее)
    // v66: у кран-люльки свои подписи (ЗЕМЛЯ/СТРЕЛА)
    const hstLbl = nearestHoist(this.player.pos.x, this.player.pos.z, this.player.pos.y)
    if (hstLbl) {
      if (hstLbl.moving) return hstLbl.crane ? 'КРАН-ЛЮЛЬКА ЕДЕТ' : 'ПОДЪЁМНИК ЕДЕТ — ДЕРЖИСЬ'
      const ni = hstLbl.stopIdx + hstLbl.dir
      const nf = ni >= 0 && ni < hstLbl.floors.length ? hstLbl.floors[ni] : hstLbl.floors[0]
      if (hstLbl.crane) return nf === 89 ? 'КРАН-ЛЮЛЬКА: [F] — К СТРЕЛЕ' : 'КРАН-ЛЮЛЬКА: [F] — ВНИЗ'
      return nf === 30 ? 'ПОДЪЁМНИК: [F] — КРЫША' : `ПОДЪЁМНИК: [F] — ЭТАЖ ${nf}`
    }
    // v64 «ФАСАД»: подсказка сейфа (после двери: у стены внутри)
    const safeLbl = nearestSafe(this.player.pos.x, this.player.pos.z, this.player.pos.y, 2.1)
    if (safeLbl && !safeLbl.opened) return `СЕЙФ «ШИФР»: [F] — ДИСК ${safeLbl.dial}/4`
    // v68: рычаг нории — у северной стены весовой элеватора
    if (nearestElevatorLever(this.player.pos.x, this.player.pos.z, this.player.pos.y, 2.4)) {
      return 'РЫЧАГ НОРИИ: [F] — ПУСК (приманит ботов)'
    }
    const v = this.vehicles.nearest(this.player.pos, 3.4)
    if (v) return `СЕСТЬ: ${v.kind === 'boat' ? 'КАТЕР «СТРИЖ»' : v.kind === 'rowboat' ? 'ВЁСЕЛЬНАЯ ЛОДКА' : v.kind === 'jeep' ? 'ДЖИП «ТАЙГА»' : v.kind === 'moto' ? 'МОТОЦИКЛ «ВЕПРЬ»' : v.kind === 'truck' ? 'САМОСВАЛ «БЕГЕМОТ»' : v.kind === 'sled' ? 'САНКИ «ЛД-1»' : v.kind === 'snowmobile' ? 'СНЕГОХОД «ПОЛЯРНИК»' : v.kind === 'apc' ? 'БТР-80 «КОРЫТО»' : 'БАГГИ «ШИЛО»'}`
    if (this.airdrop && this.airdrop.landed && !this.airdrop.opened
      && Math.hypot(this.player.pos.x - this.airdrop.pos.x, this.player.pos.z - this.airdrop.pos.z) < 2.6) {
      return 'ОТКРЫТЬ АИРДРОП'
    }
    // v61 «ЗАРНИЦА»: вызывной ящик №2
    if (this.airdrop2box && this.airdrop2box.landed && !this.airdrop2box.opened
      && Math.hypot(this.player.pos.x - this.airdrop2box.pos.x, this.player.pos.z - this.airdrop2box.pos.z) < 2.6) {
      return 'ОТКРЫТЬ ВЫЗЫВНОЙ ЯЩИК'
    }
    const e = this.loot.nearest(this.player.pos.x, this.player.pos.z, 2.6, this.player.pos.y + 1)
    if (!e) {
      // v46 «РЫБАЛКА»: нет лута — может, рядом снасти? (улов у ног
      // важнее удочки — потому проверка ПОСЛЕ лута)
      const fs = this.fishing.nearSpot(this.player.pos)
      if (fs && !this.player.driving) return 'РЫБАЛКА [F]'
      return null
    }
    const item = e.item
    let label = ''
    switch (item.kind) {
      case 'weapon': label = WEAPONS[item.id]?.name ?? item.id; break
      case 'ammo': label = `Патроны ×${item.amount}`; break
      case 'vest': label = 'Бронежилет'; break
      case 'helmet': label = 'Шлем'; break
      case 'heal': label = HEALS[item.id]?.name ?? item.id; break
      case 'grenade': label = 'Граната'; break
      case 'smoke': label = 'Дымовая граната'; break
      case 'molotov': label = 'Коктейль Молотова'; break
      case 'flash': label = 'Светошумовая «ЗАРЯ»'; break
      case 'attach': label = ATTACHMENTS[item.id as keyof typeof ATTACHMENTS]?.name ?? 'Модуль'; break
      // v51 БАГФИКС «пустой промпт»: у мины (v37) и ПНВ (v38) не было
      // case — label оставался '' → плашка «[F] …» не рисовалась, хотя
      // interact() стоя на предмете успешно подбирал его (тост — уже
      // ПОСЛЕ нажатия). Игрок стоял на мине без подсказки
      case 'mine': label = 'Мина «ЛЕПЕСТОК»'; break
      case 'pnv': label = 'ПНВ «СОВА»'; break
      case 'drone': label = 'Дрон «ФИЛИН» [V — запуск]'; break
    }
    return label
  }

  /** v78 «СИЯНИЕ»: запустить метеор из пула — белую «падающую
   *  звезду» по чистому ночному небу: штрих длиной ~230 м за
   *  ~0.7-1.2 с; длинная ось вдоль полёта, плоскость — лицом к
   *  камере (базис X=направление, Z=к_камере, Y=ортогональ) */
  private spawnMeteor() {
    const w = this.world
    for (const mv of w.meteorPool) {
      if (mv.mesh.visible) continue
      const az = this.rand() * Math.PI * 2
      const elev = 0.35 + this.rand() * 0.5
      const ce = Math.cos(elev)
      mv.start.set(Math.sin(az) * ce, Math.sin(elev), Math.cos(az) * ce)
        .multiplyScalar(860).add(this.camera.position)
      const vy = -(0.05 + this.rand() * 0.4)
      const vaz = this.rand() * Math.PI * 2
      const h = Math.sqrt(Math.max(0, 1 - vy * vy))
      mv.end.set(Math.cos(vaz) * h, vy, Math.sin(vaz) * h)
        .multiplyScalar(230).add(mv.start)
      mv.life = 0.7 + this.rand() * 0.5
      mv.t = 0
      // ориентация: локальный X (длинная ось штриха) — вдоль полёта
      const X = _mtA.copy(mv.end).sub(mv.start).normalize()
      const mid = _mtB.copy(mv.start).add(mv.end).multiplyScalar(0.5)
      const Z = _mtC.copy(this.camera.position).sub(mid)
      Z.addScaledVector(X, -Z.dot(X)).normalize()
      const Y = _mtD.crossVectors(Z, X).normalize()
      mv.mesh.quaternion.setFromRotationMatrix(_mtM.makeBasis(X, Y, Z))
      mv.mesh.position.copy(mv.start)
      mv.mat.opacity = 0
      mv.mesh.visible = true
      this.meteorSeen++
      return
    }
  }

  // ------------------------------------------------------------
  // Главный цикл
  // ------------------------------------------------------------
  /** v265: кэш замера liveMeshes (traverse раз в 2 с, не каждый кадр) */
  private __liveMeshes = 0
  private __liveMeshesAt = 0
  /** v293: раскладка «кто рисует» (пересчёт раз в 2 с) */
  private __drawBy: { name: string; n: number }[] = []

  update(): boolean {
    // v208 «ТЕЛЕМЕТРИЯ»: честные цифры кадра для живой консоли и
    // смоук-прогонов — где CPU (логика/физика/боты), где GPU (рендер).
    // Без этого «низкий фпс» лечится вслепую.
    const __t0 = performance.now()
    let __renderSpan = 0
    if (this.disposed) return false
    const rawDt = this.clock.getDelta()
    const dt = Math.min(0.05, rawDt)
    if (dt <= 0) return true
    this.matchTime += dt
    // v173: анимации растительности (травы со скринов юзера)
    tickNature(dt)
    // v249: качалка нефтепромысла (SF-анимация «качает»)
    if (this.pumpjackMixer) this.pumpjackMixer.update(dt)
    // v249.3: карусель/дверь-анимации + кружащие чайки, параплан, дрон
    // (нос модели — к касательной круга; w<0 — против часовой, face=π)
    if (this.sfMixers.length) {
      for (const mx of this.sfMixers) mx.update(dt)
      this.sfT += dt
      for (const f of this.sfFlyers) {
        const a = f.ph + this.sfT * f.w
        f.obj.position.set(f.cx + Math.cos(a) * f.r, f.y + Math.sin(this.sfT * 0.6 + f.ph) * 0.6, f.cz + Math.sin(a) * f.r)
        f.obj.rotation.y = -a + f.face
      }
    }
    // v186 «ТЕНИ ПО ДИСТАНЦИИ»: castShadow только у ячеек леса
    // в 260 м от игрока (теневая камера 300×300 м дальше не видит,
    // а вершинный теневой проход по всему лесу — двойная цена кадра)
    updateNatureShadowCulling(this.player.pos.x, this.player.pos.z)
    updateNatureCellVisibility(this.player.pos.x, this.player.pos.z)
    // v219 «АРЕНА» ИМПОСТОРЫ: заглушки-«картинки» деревьев на дальнем
    // кольце 250-1200 м (реальные скрыты в 250 м) — горизонт не пустеет
    updateNatureImpostors(dt, this.scene, this.player.pos.x, this.player.pos.z, this.camera.position.x, this.camera.position.z)
    // v219 «АРЕНА» амбиент-зоны: лес/город/промзона/вода — свои фоновые
    // звуки (птицы, гул, комары, прибой); проверка раз в 2с — не каждый кадр
    if (this.matchTime - (this as unknown as { _ambT?: number })._ambT! > 2 || (this as unknown as { _ambT?: number })._ambT === undefined) {
      ;(this as unknown as { _ambT?: number })._ambT = this.matchTime
      const { x, z } = this.player.pos
      let zone: '' | 'forest' | 'town' | 'industry' | 'water' = ''
      const ws = waterSurfaceAt(x, z)
      const wsDist = ws !== null ? 0 : Infinity
      if (wsDist === 0) zone = 'water'
      else {
        // ближайший город
        let tD = Infinity, tI = -1
        this.world.towns.forEach((t, i) => { const d = Math.hypot(x - t.x, z - t.z) - t.radius; if (d < tD) { tD = d; tI = i } })
        // расстояние до воды (грубая сетка по периметру острова не нужна: reservoir+GES выше)
        const nearWater = !!(waterSurfaceAt(x + 30, z) ?? waterSurfaceAt(x - 30, z) ?? waterSurfaceAt(x, z + 30) ?? waterSurfaceAt(x, z - 30))
        // промзона: ГЭС/завод (карьер), карьер — наш индустриальный полигон
        const QUARRY = { x: 468, z: 283 }  // карьер «ГЛУБИНА» (v24 серпантин)
        const qD = Math.hypot(x - QUARRY.x, z - QUARRY.z)
        if (qD < 190) zone = 'industry'
        else if (tD < 45) zone = 'town'
        else if (nearWater) zone = 'water'
        else zone = 'forest'
        void tI
      }
      if (zone !== this._ambZone) {
        this._ambZone = zone
        // v224 «СИНХРОНИЗАЦИЯ С ПРОИСХОДЯЩИМ» (репорт: «звуки птиц
        // звучит постоянно»): амбиент теперь зависит и от ВРЕМЕНИ
        // СУТОК — ночью (nightK>0.45) птицы замолкают, вместо них
        // стрекот насекомых (лес/город/вода); днём — как раньше.
        audio.setAmbientZone(zone, this._dayState.nightK > 0.45 ? 0.45 : 0.9, this._dayState.nightK > 0.45, this.winterMode)
      }
    }
    // v29 «ЗАКАТ»/v76 «ЦИКЛОН»: состояние дня — в начале кадра (до
    // всех consumers). БР: расписание 630 с ОДНОСТОРОННЕЕ (утро→
    // ночь, эндшпиль в темноте — контракт v33 не тронут). СВОБОДНЫЙ
    // МИР: сутки ЗАМКНУТЫ в круг DAY_LOOP=480 с — за 8 минут
    // проживается полный день, включая РАССВЕТ после ночи
    const dayP = this.freeMode
      ? (DAY_FREE_START + this.matchTime / DAY_LOOP) % 1
      : Math.min(1, this.matchTime / 630)
    this._dayP = dayP
    dayStateAt(dayP, this._dayState)
    if (this.winterMode) winterizeDay(this._dayState)   // v239 «ЗИМА»: низкое солнце, свет от снега

    // ---- ФПС + адаптивное разрешение (стабильный фреймрейт) ----
    // скользящее окно ~60 кадров; единичные фризы (>0.5 c — загрузки,
    // сборка мусора) в замер не попадают, чтобы счётчик и автокачество
    // не «дёргались» от разовых рывков
    if (rawDt > 0.0001 && rawDt < 0.5) {
      this.frameTimes.push(rawDt)
      if (this.frameTimes.length > 60) this.frameTimes.shift()
      let sum = 0
      for (const t of this.frameTimes) sum += t
      this.fpsAvg = this.frameTimes.length / sum
    }
    // v198 «МУЛЬТИПЛЕЕР»: сетевой тик (10 Гц отправка, каждый кадр —
    // интерполяция аватаров к последним полученным позициям)
    this.updateNet(dt)
    // v199: вороны — круговой полёт + процедурный взмах крыльев
    if (this.crows.length) {
      this.crowPhase += dt
      for (const c of this.crows) {
        const a = this.crowPhase * c.speed + c.phase
        const x = c.cx + Math.cos(a) * c.r
        const z = c.cz + Math.sin(a) * c.r
        // вороний полёт: лёгкие качки по высоте + наклон в поворот
        c.g.position.set(x, c.alt + Math.sin(a * 3) * 1.2, z)
        c.g.rotation.y = -a + Math.PI / 2
        c.g.rotation.z = Math.sin(a * 2) * 0.08
        // взмах: качание корпуса (у GLB нет анимации — «дышащий»
        // наклон читается как полёт издалека, вблизи не прицениваться)
        c.g.rotation.x = Math.sin(this.crowPhase * 9 + c.phase) * 0.12
      }
    }
    // v204: блок godrays («лучи сквозь крону») удалён по репорту —
    // пользователю не нужны (см. godrays.ts для истории)
    this.scaleTimer -= dt
    if (this.scaleTimer <= 0 && !this.debugSkipRender) {
      // v195 ОПТИМИЗАЦИЯ «двухступенчатый автокачество»: прежде чем
      // снижать РАЗРЕШЕНИЕ (замыливает текст/HUD), снижаем РАЗМЕР
      // ТЕНЕВОЙ КАРТЫ (для глаза это мягче: тень чуть менее резкая,
      // картинка остаётся чёткой). Уровни: 2048 → 1536 → 1024 →
      // только потом renderScale. Возврат — в обратном порядке.
      // v212 «ЗАВИСАЕТ КАЖДЫЕ 2 СЕКУНДЫ» (репорт юзера, 9-й день):
      // контроллер дёргал тень/масштаб
      // КАЖДЫЕ 2-2.5с: dispose+null теневой карты = РЕАЛЛОКАЦИЯ
      // 2048²×4Б и перекомпиляция шейдеров = МИКРОФРИЗ. Плюс сам
      // пинг-понг 55%→70%→55% выглядел «расслабленным» рендером.
      // ЛЕЧЕНИЕ: гистерезис с двойным порогом — вниз только при
      // ДЕЙСТВИТЕЛЬНО низком (<45) и мгновенно, вверх — только после
      // 4с УСТОЙЧИВОГО запаса (>62), и НЕ ЧАЩЕ раза в 12с на смену;
      // тень реаллоцируется максимум 1 раз в 30с. Никаких дёрганий.
      const now = performance.now()
      const sinceLast = (now - this.lastScaleChange) / 1000
      if (this.fpsAvg < 45) {
        const sun = this.sunLight
        if (sun && sun.shadow.mapSize.x > 1024 && sinceLast > 30) {
          // тень: одна ступень вниз, не чаще 30с (реаллокация дорога)
          sun.shadow.mapSize.set(sun.shadow.mapSize.x === 2048 ? 1536 : 1024, sun.shadow.mapSize.x === 2048 ? 1536 : 1024)
          sun.shadow.map?.dispose(); sun.shadow.map = null
          this.scaleTimer = 12; this.lastScaleChange = now
          this.shadowDrops++
        } else if (this.renderScale > 0.55 && sinceLast > 12) {
          // проседает — снижаем разрешение рендера (плавность важнее)
          this.renderScale = Math.max(0.55, this.renderScale - 0.1)
          this.applyRenderScale()
          this.scaleTimer = 12; this.lastScaleChange = now
        } else { this.scaleTimer = 3 }
      } else if (this.fpsAvg > 62) {
        // запас: копим доказательства 4с, потом ОДНА ступень вверх
        this.upsReadyMs += this.scaleTimer * 1000 + dt * 1000
        if (this.upsReadyMs < 4000) { this.scaleTimer = 1.5; }
        else if (this.renderScale < 1 && sinceLast > 12) {
          this.renderScale = Math.min(1, this.renderScale + 0.1)
          this.applyRenderScale()
          this.upsReadyMs = 0; this.scaleTimer = 12; this.lastScaleChange = now
        } else if (this.sunLight && this.sunLight.shadow.mapSize.x < 2048 && sinceLast > 30) {
          const nx = this.sunLight.shadow.mapSize.x === 1024 ? 1536 : 2048
          this.sunLight.shadow.mapSize.set(nx, nx)
          this.sunLight.shadow.map?.dispose(); this.sunLight.shadow.map = null
          this.upsReadyMs = 0; this.scaleTimer = 30; this.lastScaleChange = now
          this.shadowDrops--
        } else { this.upsReadyMs = 0; this.scaleTimer = 3 }
      } else {
        // 45-62: зона покоя — ничего не трогаем (раньше здесь был
        // пинг-понг 47↔58). Плавность без дёрганий.
        this.upsReadyMs = 0
        this.scaleTimer = 3
      }
    }

    // ---- самолёт (летит независимо от фазы, пока активен) ----
    if (this.plane && this.plane.active) {
      this.plane.update(dt)
      const p = this.plane.pos()
      this.callbacks.onPlaneUpdate?.(this.plane.t, p.x, p.z)
      // боты прыгают с рампы, когда самолёт ближе к их точке
      const exit = this.plane.rampExit()
      // v62 «РАССЫПКА»: передаём КУРС борта — прыжок считается по
      // вдоль-трассовой проекции точки (евклидова дистанция копила
      // непристроенных ботов в кучу у выхода)
      const pd62 = this.plane.dir()
      for (const b of this.bots.bots) this.bots.jumpIfClose(b, p.x, p.z, pd62.x, pd62.y, exit, this.plane.t)
      // камера ВНУТРИ грузового отсека, пока игрок не прыгнул
      // v22: обзор по голове (ALT крутит камеру по салону)
      if (this.phase === 'plane' && !this.planeJumped) {
        const anchor = this.plane.camAnchor()
        // v199 «ИНТРО»: первые 6 секунд — кинематографичный облёт
        // АН-2 снаружи (камера по дуге от крыла к рампе), затем
        // плавный влёт в грузовой отсек (easing). Пропуск: ЛЮБОЙ
        // ввод (движение/огонь/прыжок) или повторный матч
        if (this.introT < 6) {
          // пропуск: WASD/огонь/прыжок — нетерпеливые сразу в салон
          const k = this.player.keys as Record<string, boolean>
          if (k['KeyW'] || k['KeyA'] || k['KeyS'] || k['KeyD'] || k['Space'] || k['Mouse0']) this.introT = 6
          this.introT += dt
          const t = Math.min(1, this.introT / 6)
          // дуга облёта: начало — за левым крылом выше, конец — у рампы
          const ang = Math.PI * 0.75 - t * Math.PI * 0.95
          const dist = 26 - t * 17      // 26 м → 9 м
          const off = new THREE.Vector3(Math.cos(ang) * dist, 4 + t * 3, Math.sin(ang) * dist)
          // курсовая позиция самолёта (camAnchor = салон)
          const pd2 = this.plane.dir()
          const planePos = anchor.clone().add(new THREE.Vector3(pd2.x * 2, 0, pd2.y * 2))
          const introPos = planePos.clone().add(off)
          // взгляд на хвост (где рампа), в конце — в салон
          const lookAt = anchor.clone().lerp(planePos, t * 0.5)
          // финал: бленд к якорю салона (последние 15% времени)
          const blend = t > 0.85 ? (t - 0.85) / 0.15 : 0
          this.camera.position.copy(introPos.lerp(anchor, blend * blend))
          _mtC.copy(lookAt).sub(this.camera.position)
          const iy = Math.atan2(-_mtC.x, -_mtC.z)
          this.camera.rotation.set(Math.asin(THREE.MathUtils.clamp(_mtC.y / _mtC.length() || 0, -1, 1)), iy, 0, 'YXZ')
          this.introTitle = t < 0.8 // титул гаснет после начала
        } else {
          this.camera.position.copy(anchor)
          this.camera.rotation.set(this.player.viewPitch(), this.player.viewYaw(), 0, 'YXZ')
          this.introTitle = false
        }
      }
      // если самолёт улетел без игрока — форс-джамп
      if (!this.plane.active && !this.planeJumped) this.jumpFromPlane()
    }
    if (this.phase === 'plane' && this.planeJumped) {
      this.phase = 'playing'
    }

    // ---- v44 «ЛУЧ» + v45 «ПРОКАТ»: аттракционы парка ----
    // Вращаем колесо/карусель ДО player.update и синхронизируем
    // пассажира СРАЗУ (кабинка увозят игрока вверх — камера в
    // этом же кадре читает свежую позицию, без «дрожания» кадр
    // в кадр); утки ТИР ходят своим циклом; фонтан пульсирует,
    // шары над порталом качаются
    {
      const pa = this.world.parkAnim
      if (pa.gondolas.length) {
        pa.wheel.rotation.z += pa.wheelSpin * dt
        const wa = pa.wheel.rotation.z
        for (let i = 0; i < pa.gondolas.length; i++) {
          pa.gondolas[i].rotation.z = -wa + Math.sin(this.matchTime * 1.1 + i * 1.7) * 0.06
        }
      }
      // v254: карусель-модель крутит родной клип GLB (clipSpin) —
      // процедурное вращение/покачивание пропускаем
      if (pa.horses.length && !pa.clipSpin) {
        pa.carousel.rotation.y += pa.carouselSpin * dt
        const ca = pa.carousel.rotation.y
        for (let i = 0; i < pa.horses.length; i++) {
          pa.horses[i].position.y = pa.horseBaseY[i] + Math.sin(ca * 2 + i * Math.PI * 2 / pa.horses.length) * 0.22
        }
      }
      // v45: струя фонтана (масштаб-пульс, основание закреплено)
      if (pa.jet) {
        pa.jet.scale.y = 1 + Math.sin(this.matchTime * 3.1) * 0.14
        pa.jet.scale.x = pa.jet.scale.z = 1 + Math.sin(this.matchTime * 2.3 + 1.1) * 0.1
      }
      // v45: связка шаров над порталом (каждый качается со своей фазой)
      if (pa.balloons) {
        for (let i = 0; i < pa.balloons.children.length; i++) {
          const c = pa.balloons.children[i]
          const baseY = (c.userData as { baseY: number }).baseY
          c.position.y = baseY + Math.sin(this.matchTime * 0.85 + i * 1.3) * 0.22
        }
      }
      // v49 «ВЕЕР»: погода на острове ЖИВАЯ — приборы метеостанции
      // дышат: анемометр крутится тем быстрее, чем злее расклад
      // (дождь/гроза — втрое), с порывами-дыханием; флюгер держит
      // «направление ветра» (медленно блуждающий угол, как реальный
      // бриз) и поворачивается с инерцией, как настоящий подшипник
      {
        const ma = this.world.meteoAnim
        this.meteoWindDir += (Math.sin(this.matchTime * 0.061) * 0.6
          + Math.sin(this.matchTime * 0.017 + 2.4) * 0.4) * dt * 0.5
        const gust = 1 + Math.sin(this.matchTime * 0.9) * 0.25 + Math.sin(this.matchTime * 2.3 + 1.7) * 0.15
        // v76: ветер — НЕ бинарь: сила фронта (дождь+гроза 0..1)
        // крутит анемометр/натягивает конусы плавно (морось — уже
        // заметный ветер, ливень с грозой — полный шквал)
        const windy = Math.min(1, this.weather.rainK * 0.8 + this.weather.stormK)
        const spin = (2.6 + 4.9 * windy) * gust
        ma.anemometer.rotation.y += spin * dt
        let diff = this.meteoWindDir - ma.vane.rotation.y
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2
        ma.vane.rotation.y += diff * Math.min(1, dt * 2.2)
        // v51 «ИКАР»: ветровой конус ВПП «БЕРЁЗА» — тот же островной
        // ветер (флюгер и конус согласованы — единая погода карты):
        // шарнир доворачивается «по ветру», штиль — конус повисает,
        // шквал (дождь/гроза) — натягивается горизонтально + флаттер
        if (ma.windsock) {
          let wd = this.meteoWindDir + Math.PI - ma.windsock.rotation.y
          while (wd > Math.PI) wd -= Math.PI * 2
          while (wd < -Math.PI) wd += Math.PI * 2
          ma.windsock.rotation.y += wd * Math.min(1, dt * 1.5)
          const strength = (0.45 + 0.4 * Math.min(1, this.weather.rainK * 0.8 + this.weather.stormK))
            + Math.sin(this.matchTime * 1.1) * 0.1 + Math.sin(this.matchTime * 2.7 + 0.6) * 0.06
          // v52: штиль повисает ЗАМЕТНО (до ~28°), шквал — горизонт
          const sag = Math.max(0.1, 1 - strength) * 0.85
          // v52: провис — на hinge-группе у топа столба (широкий
          // конец конуса сидит на шарнире): только −sag, без −π/2
          ma.windsockCone.rotation.z = -sag
        }
        // v58 «ДЕСАНТ»: ветровой конус вышки «ПРЫЖОК» (парк) — тот же
        // островной ветер: прыгун видит направление сноса ДО прыжка
        if (pa.towerSock) {
          let wd2 = this.meteoWindDir + Math.PI - pa.towerSock.rotation.y
          while (wd2 > Math.PI) wd2 -= Math.PI * 2
          while (wd2 < -Math.PI) wd2 += Math.PI * 2
          pa.towerSock.rotation.y += wd2 * Math.min(1, dt * 1.5)
          const strength2 = (0.45 + 0.4 * Math.min(1, this.weather.rainK * 0.8 + this.weather.stormK))
            + Math.sin(this.matchTime * 1.1) * 0.1 + Math.sin(this.matchTime * 2.7 + 0.6) * 0.06
          const sag2 = Math.max(0.1, 1 - strength2) * 0.85
          if (pa.towerSockCone) pa.towerSockCone.rotation.z = -sag2
        }
      }
      // v54 «ВЫМПЕЛ»: промысел ЖИВОЙ — качалки-насосы качают
      // (балансир ±12° с кривошипом, такт ~3.7 с, у второй сдвиг
      // фазы — не в унисон), газовый факел горит рвано (двойной
      // синус пламени + мерцание света; отсвет на воду бухты)
      {
        const oa = this.world.oilAnim
        for (let i = 0; i < oa.jacks.length; i++) {
          const ph = this.matchTime * 1.7 + i * 2.1
          oa.jacks[i].beam.rotation.z = Math.sin(ph) * 0.21
          oa.jacks[i].crank.rotation.z = ph % (Math.PI * 2)
        }
        if (oa.flame) {
          const f = 0.85 + Math.sin(this.matchTime * 11.0) * 0.1 + Math.sin(this.matchTime * 23.0 + 1.7) * 0.05
          oa.flame.scale.set(f, f * (1.08 + Math.sin(this.matchTime * 7.3) * 0.12), f)
          oa.flame.rotation.y = Math.sin(this.matchTime * 0.9) * 0.12
        }
        if (oa.light) {
          oa.light.intensity = 2.1 + Math.sin(this.matchTime * 9.0) * 0.5 + Math.sin(this.matchTime * 21.0) * 0.25
        }
      }
      // v45 «ПРОКАТ»: пассажир колеса/карусели едет с кабинкой
      this.rides.update(this.player)
      // v45: утки ТИР — цикл поднят/спрятан + падение сбитых
      this.tir.update(dt)
      // v63 «ФИЛИН»: разведдрон в воздухе — полёт/батарея/метки.
      // Сканер каждые 0.5 с: враги в 48 м от борта → метки 10 с.
      // Оператор стоит у пульта (движение/огонь — ниже отключены)
      if (this.drone.active) {
        const res = this.drone.update(dt, this.player.keys, this.player.pos.x, this.player.pos.z)
        if (res === 'dead') {
          this.player.inv.droneCharge = 0
          if (this.player.inv.drones > 0) this.player.inv.drones--
          this.callbacks.onEventToast?.('ФИЛИН', 'БАТАРЕЯ СЕЛА — БОРТ НЕ ВЕРНУЛСЯ')
          this.callbacks.onHUD?.(this.hudState())
        } else if (this.drone.scanDue()) {
          for (const b of this.bots.bots) {
            if (!b.alive) continue
            if (Math.hypot(b.pos.x - this.drone.pos.x, b.pos.z - this.drone.pos.z) < DRONE.markRadius) {
              this.drone.addMark(b.pos.x, b.pos.z)
            }
          }
        }
      }
      // v55 «ПРИЛИВ»: водослив ГЭС ЖИВОЙ — полотнища водопада
      // бегут вниз (offset текстуры), «кипение» у подошвы пульсирует,
      // брызги — частицами из точек emit (только вблизи плотины;
      // вода льётся и в паузе меню — как волны/флюгеры)
      {
        const ga = this.world.gesAnim
        for (const sh of ga.sheets) {
          const mat = sh.material as THREE.MeshBasicMaterial
          // «+=»: струи бегут ВНИЗ по грани (при «-=» текстура
          // ползла ВВЕРХ — VLM: «поток висит, не падает»)
          if (mat.map) mat.map.offset.y += dt * 0.85
        }
        for (let i = 0; i < ga.foam.length; i++) {
          const f = ga.foam[i]
          const s = 1 + Math.sin(this.matchTime * 2.2 + i * 1.9) * 0.13
          f.scale.set(s, s, 1)
          ;(f.material as THREE.MeshBasicMaterial).opacity = 0.42 + Math.sin(this.matchTime * 3.1 + i) * 0.13
        }
        const dDam = Math.hypot(this.player.pos.x + 110, this.player.pos.z - 203)
        if (dDam < 240) {
          this.gesSprayT -= dt
          if (this.gesSprayT <= 0) {
            this.gesSprayT = 0.10
            for (const e of ga.emit) {
              if (this.player.pos.distanceTo(e) < 170) this.spawnParticles(e, 0xdceef6, 3, 3.6)
            }
          }
        }
        // гул потока — слышен за ~230 м (масштаб как у дождя);
        // v244: зимой водопад замёрз — тишина (репорт: «звуки воды
        // нам не нужны зимой»)
        audio.waterfallLevel(!this.winterMode && this.phase === 'playing' && dDam < 230 ? 0.3 * (1 - dDam / 230) : 0)
      }
    }

    // ---- игрок ----
    // v54 БАГФИКС «темп автоогня квантован 50 мс»: автоогонь жил в
    // setInterval(50) в React-слое — оружие с rof, не кратным 50 мс,
    // теряло до 34% темпа (БИЗОН 15.2 → 10 в/с). Теперь спусковой
    // крючок обрабатывается в КАДРЕ: кулдаун dt-based честно отсчитывает
    // межпульный интервал (anyUi в GameShell гасит player.firing —
    // за экранами интерфейса очереди не идут)
    if (this.player.firing && this.phase === 'playing' && !this.drone.active) {
      const w = this.player.activeWeapon()
      const auto = w.cls === 'smg' || w.cls === 'ar' || w.cls === 'lmg' || w.cls === 'melee'
      if (auto) this.player.tryFire()
    }
    const playerGrounded = this.player.state === 'ground'
    // v291 «КАТ-СЦЕНА ВЛАДЕЕТ ПЕРСОНАЖЕМ»: пока играет сцена победы,
    // ввод отключён (репорт: «персонаж после победы не должен
    // управляться юзером»); модель победителя двигает сцена
    const victLock = this.victoryScene?.active === true
    if (victLock) { this.player.keys = {}; this.player.firing = false }
    this.player.update(dt, !victLock && (this.phase === 'playing' || this.phase === 'plane') && !this.drone.active)

    // ---- двери + транспорт (синхронизирует игрока за рулём) ----
    updateDoors(dt)
    // v68 «КОЛОС»: нория элеватора — лента бежит, зерно сыплется,
    // грохот затухает (преемник качания колоколов v64)
    updateElevatorAnim(dt)
    // v65 «ВЫСОТКА»: ход люльки подъёмника (двигает динамические
    // коллайдеры палубы/поручней) + стук ярусов и гул лебёдки
    updateHoists(dt)
    for (const h of HOISTS) {
      if (h.moving) {
        if (!this.hoistWasMoving) audio.hoistRun()
        const fl = Math.floor((h.cageY - h.baseY) / 3)
        if (fl !== this.hoistLastFloor) { this.hoistLastFloor = fl; audio.hoistClack() }
      } else if (this.hoistWasMoving) {
        audio.hoistStop()
        this.hoistLastFloor = -99
      }
      this.hoistWasMoving = h.moving
    }

    // v17 «БЕРЁЗА»: наезд на взрывную бочку — детонация (водитель
    // машины отвечает за взрыв). Скорость ≥ 14 км/ч — «протаранить».
    // Важно: ДО vehicles.update — при контакте с бочкой машина
    // останавливается коллизией (v16), и после update скорость уже 0
    for (const v of this.vehicles.vehicles) {
      const sp = Math.abs(v.speed)
      if (v.destroyed || sp < 4) continue
      for (const b of this.barrels.barrels) {
        if (b.destroyed) continue
        const d = Math.hypot(v.pos.x - b.x, v.pos.z - b.z)
        if (d < 2.0 && Math.abs(v.pos.y - b.y) < 2.4) {
          this.barrels.damage(b, 55 + sp * 8, v === this.vehicles.current())
        }
      }
    }

    this.vehicles.update(dt, this.player, this.bots.bots)
    // v243 «СНЕГОВИКИ И СУГРОБЫ»: движущийся транспорт сносит
    // снеговиков (комья снега) и пробивает сугробы (замедление
    // учтено в vehicles через drifts.resistanceAt, тут — визуал
    // фонтана снега и звук). Санки сугроб НЕ пробивает, а объезжает
    // вокруг — полозья скользят поверх
    if (this.winterMode) {
      for (const v of this.vehicles.vehicles) {
        if (v.destroyed || Math.abs(v.speed) < 1.5) continue
        const ext = vehHalfExtents(v.kind)
        this.snowmen.vehicleHit(v.pos.x, v.pos.z, v.pos.y, v.yaw, ext.hx, ext.hz, Math.abs(v.speed), v.occupied)
        if (v.kind !== 'sled' && Math.abs(v.speed) > 2) {
          this.drifts.vehiclePlow(v.pos.x, v.pos.z, Math.abs(v.speed))
        }
      }
    }
    // v152R: конусы v141 — физика сбитых (полёт/кувырок/лежание) +
    // слалом: детект старта/финиша по аркам, тосты и штрафы
    this.cones.update(dt)
    {
      const smsg = this.slalom.update(dt, this.player.pos, !!this.vehicles.current())
      if (smsg) this.callbacks.onEventToast?.('СЛАЛОМ', smsg)
    }
    // v28 «ВЫСОТА»: кабины канатки — циркуляция + пассажир
    this.cable.update(dt, this.player)
    // v269 «ЖИВОЙ КОСТЁР»: мерцание/языки/дым
    this.campfire.update(dt)
    // v270 «ОТДЫХ У КОСТРА»: игрок в зоне костра и НЕ в активной
    // угрозе → тёплый реген 3 HP/с (сам реген — в player.ts). Гейт
    // «не в бою»: нет ближайших живых ботов <60 м и не в воде (у
    // костра на мысу купание = не отдых); driving — тоже нет (за
    // рулём не греешься). campfireWarm — секундный грейс, чтобы
    // плашка не мигала на границе зоны
    {
      const d = Math.hypot(this.player.pos.x - this.campfire.pos.x, this.player.pos.z - this.campfire.pos.z)
      const inZone = d < this.campfire.restRadius
        && this.player.state === 'ground'
        && !this.player.driving
        && this.player.hp > 0
        && !isWater(this.player.pos.x, this.player.pos.z)
      if (inZone) {
        this.player.campfireWarm = 1.2
        this.campfireResting = true
      } else {
        this.player.campfireWarm = Math.max(0, this.player.campfireWarm - dt)
        this.campfireResting = false
      }
    }
    // v46 «МУРАВЕЙ»: дрезина — ручной привод + синхронизация ездока
    this.drezina.update(dt, this.player)
    // v51 «ИКАР»: физика разбега/полёта + синхронизация пилота
    this.trike.update(dt, this.player)
    // v252 «Ми-8»: физика вертолёта (взлёт/полёт/винты); пилот нужен
    // только для чтения клавиш — передаём, когда за штурвалом
    this.heli.update(dt, this.heli.riding ? this.player : null)
    // v290 «ЭВАКУАЦИЯ»: живём кат-сцена победы (винты, салют, бег,
    // взлёт) + режим-просмотр: через 5 минут после входа вертолёт
    // прилетает К ИГРОКУ (смотреть можно с любой точки)
    if (this.victoryScene) {
      this.victoryScene.update(dt)
      // v291: 63-я секунда — показываем итоги (однократно)
      if (this.victoryResultPending && this.victoryScene.showResult && this.result) {
        this.victoryResultPending = false
        this.callbacks.onMatchEnd?.(this.result)
      }
    }
    // v291: таймер режима-просмотра 1:30 (репорт: «не 5 минут, а
    // после 1 минуты и 30 секунд»)
    if (this.victoryMode && !this.victoryScene && this.phase === 'playing') {
      this.victoryTimer += dt
      if (this.victoryTimer >= 90) {
        const eye = this.player.eyePos()
        this.victoryScene = new VictoryScene(this.scene, this.settings.quality !== 'low')
        // в режиме-просмотре экран итогов не нужен — onDone нет
        this.victoryScene.start(eye.x, eye.z, this.player.yaw)
      }
    }
    // v52 «СТРЕЛА»: физика троса + синхронизация ездока
    this.zipline.update(dt, this.player)
    // v46 «РЫБАЛКА»: мини-игра ужения
    this.fishing.update(dt, this.player)

    // v13 «ЗАРЯ»: зрение восстанавливается постепенно
    if (this.playerFlashT > 0) {
      this.playerFlashT = Math.max(0, this.playerFlashT - dt)
      if (this.playerFlashT <= 0) this.playerFlashPower = 0
    }
    // v13 БАГФИКС «джип-подлодка»: утонувшая машина заливается водой.
    // v56: уровень воды — МЕСТНЫЙ (море 0 / «ТИХОЕ» 6.5): раньше
    // порог -0.75 не видел ложа озера +2.5 — водитель тонул БЕЗ
    // урона, катаясь по дну (см.vehFixed в vehicles.ts)
    const drvNow = this.vehicles.current()
    if (drvNow && !isWatercraft(drvNow.kind) && this.player.state === 'ground') {
      const wsD = waterSurfaceAt(drvNow.pos.x, drvNow.pos.z)
      if (drvNow.pos.y < -0.75 || (wsD !== null && drvNow.pos.y < wsD - 0.75)) {
        this.player.takeDamage(14 * dt, false)
        if (this.player.hp <= 0 && this.phase !== 'over') {
          this.playerKiller = 'ВОДА (МАШИНА УТОНУЛА)'
          // v14: смерть в утонувшей машине — честная запись в килл-фид
          this.callbacks.onKillFeed?.({ killer: 'ВОДА (МАШИНА УТОНУЛА)', victim: this.pn(), weapon: 'ВОДА', t: performance.now() })
          this.endMatch(false)
        }
      }
    }

    // парашют игрока — v58 «ДЕСАНТ»: курс по yaw, крен в развороте,
    // фазы раскрытия (сосиска→наполнение) масштабом купола;
    // константное вращение += dt*0.25 («вертолёт» из старого кода) — убрано
    const underChute = this.player.state === 'parachute'
    this.playerChute.visible = underChute
    if (underChute) {
      this.playerChute.position.copy(this.player.pos)
      // нос купола — ПО КУРСУ игрока: forward игрока = (−sin, −cos) →
      // локальный +Z меша разворачиваем на yaw+π (v58-фикс «задом наперёд»)
      this.playerChute.rotation.y = this.player.yaw + Math.PI
      this.playerChute.rotation.z = -this.player.bank * 0.5
      const ph = this.player.chutePhase
      const canopy = this.playerChute.getObjectByName('canopy')
      const streamer = this.playerChute.getObjectByName('streamer')
      if (canopy) {
        let s = 1
        if (ph === 'snivel') s = 0.14
        else if (ph === 'inflate') {
          const t = Math.min(1, this.player.chuteT / 0.75)
          s = 0.14 + 0.86 * (1 - (1 - t) * (1 - t))
        }
        canopy.scale.set(s, Math.max(0.1, s), s)
        // «клевок» носом при торможении стропами / задранные руки при фларе
        canopy.rotation.x = this.player.flareT >= 0 ? -0.22
          : this.player.keys['KeyS'] ? 0.1 : 0
      }
      if (streamer) {
        streamer.visible = ph !== 'flying'
        if (streamer.visible) {
          // полоса трепещет позади до наполнения
          const t = this.player.chuteT
          streamer.rotation.x = Math.sin(t * 18) * 0.12
        }
      }
    }
    // v58: громкость ветра — по вертикальной скорости (падение гудит,
    // под куполом — шелест; тикаем 4 р/с, чтобы не щёлкал автоматом)
    // v59 БАГФИКС «тихий прыжок с ИКАРА/вышки»: узел ветра создавался
    // ТОЛЬКО в jumpFromPlane — прыжки с дельтаплана/колеса/троса/вышки
    // падали в тишине (windSet писал в пустоту). Стартуем при ЛЮБОМ
    // входе в падение (однократно — wind() наслаивает петли)
    if (this.player.state === 'freefall' || this.player.state === 'parachute') {
      if (!this.windOn) { this.windOn = true; audio.wind() }
      this.windTickT -= dt
      if (this.windTickT <= 0) {
        this.windTickT = 0.25
        const vs = Math.abs(this.player.vspeed())
        audio.windSet(Math.max(0.08, Math.min(1, vs / 60)))
      }
    }

    // v206 «ЗВУК ЛЕСА» → v217 СНЯТ: шелест листвы считался по
    // NATURE_SPOTS (плотность леса вокруг игрока) — деревьев на
    // острове больше нет (репорт «удали все деревья буквально»),
    // шелест над не-существующим лесом убран целиком вместе с тиком.

    // камера игрока
    // v63 «ФИЛИН»: FPV-камера борта — чуть перед корпусом (винты
    // остаются в кадре по краям, как в настоящих дрон-записях)
    if (this.drone.active) {
      const d = this.drone
      d.cameraPos(this.camera.position)
      this.camera.rotation.set(d.pitch, d.yaw, 0, 'YXZ')
    } else if (this.spectating) {
      // ---- камера наблюдателя: за спиной выбранного бота ----
      if (this.spectateBot && this.spectateBot.alive) {
        const b = this.spectateBot
        const back = 6.5
        const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw)
        let camX = b.pos.x - fx * back
        let camZ = b.pos.z - fz * back
        let camY = b.pos.y + 3.1
        // не втыкаемся в стены: сокращаем дистанцию до первого препятствия
        const head = new THREE.Vector3(b.pos.x, b.pos.y + 1.6, b.pos.z)
        const camDir = new THREE.Vector3(camX - head.x, camY - head.y, camZ - head.z)
        const camLen = camDir.length()
        if (camLen > 0.01) {
          camDir.divideScalar(camLen)
          const wall = raycastColliders(head, camDir, camLen)
          const maxLen = wall ? Math.max(1.2, wall.dist - 0.4) : camLen
          camX = head.x + camDir.x * maxLen
          camY = head.y + camDir.y * maxLen
          camZ = head.z + camDir.z * maxLen
        }
        const groundY = groundHeight(camX, camZ, camY)
        this.camera.position.set(camX, Math.max(camY, groundY + 1.0), camZ)
        this.camera.lookAt(b.pos.x, b.pos.y + 1.5, b.pos.z)
      } else {
        this.cycleSpectate()
      }
      // матч в наблюдении закончился — объявляем победителя
      if (this.bots.aliveCount() <= 1) {
        const last = this.bots.bots.find(b => b.alive)
        this.stopSpectate(last?.name ?? null)
      }
    } else if (this.player.state === 'plane' && this.plane && !this.planeJumped) {
      // уже установлена выше (интерьер самолёта)
    } else if ((this.camMode === 'tp' || this.camMode === 'orbit' || this.camMode === 'free')
      && this.player.state === 'ground'
      && (this.player.driving || this.player.riding) && this.vehicles?.current()) {
      const v = this.vehicles.current()!
      const eye0 = this.player.eyePos()
      // v165 «КАЧКА»: якорь камеры синхронен с мешем лодки
      const eye = eye0.clone()
      if (v.kind === 'boat' || v.kind === 'rowboat') eye.y += v.mesh.position.y - v.pos.y
      // v164 «КАМЕРА ПО ГАБАРИТАМ»: дистанции под реальные GLB
      const back = v.kind === 'truck' ? 8.6 : v.kind === 'boat' ? 6.0 : v.kind === 'rowboat' ? 5.5 : v.kind === 'moto' || v.kind === 'bike' ? 5.2 : v.kind === 'buggy' ? 6.2 : v.kind === 'sled' ? 3.4 : 7.2
      const up = v.kind === 'truck' ? 3.4 : v.kind === 'boat' ? 2.6 : v.kind === 'rowboat' ? 2.0 : v.kind === 'moto' || v.kind === 'bike' ? 2.2 : v.kind === 'buggy' ? 1.9 : v.kind === 'sled' ? 1.4 : 2.8
      const camYaw = this.player.viewYaw()
      const camPitch = Math.max(-0.9, Math.min(0.55, this.player.viewPitch()))
      if (this.camMode === 'tp') {
        // ---- v179 «КАК ПРЕЖДЕ» (v149/v164): ПОГОНЯ за кормой по
        // КУРСУ машины (сглаженный yaw, без рывков на кочках),
        // взгляд вперёд вдоль курса, машина в нижней трети кадра
        let yawS = v.yaw
        const dy = yawS - this._chaseYaw
        if (dy > Math.PI) yawS -= Math.PI * 2
        else if (dy < -Math.PI) yawS += Math.PI * 2
        this._chaseYaw += (yawS - this._chaseYaw) * Math.min(1, dt * 5)
        if (this._chaseYaw > Math.PI) this._chaseYaw -= Math.PI * 2
        else if (this._chaseYaw < -Math.PI) this._chaseYaw += Math.PI * 2
        const fx = Math.sin(this._chaseYaw), fz = Math.cos(this._chaseYaw)
        this.camera.position.set(eye.x - fx * back, eye.y + up, eye.z - fz * back)
        this.camera.lookAt(eye.x + fx * 4, eye.y - 0.5, eye.z + fz * 4)
      } else if (this.camMode === 'orbit') {
        // ---- v177 «ОРБИТА»: мышь вращает камеру вокруг сиденья
        // (360° горизонт, вверх/вниз), машина всегда в центре
        const ox = -Math.sin(camYaw) * Math.cos(camPitch)
        const oz = -Math.cos(camYaw) * Math.cos(camPitch)
        const oy = -Math.sin(camPitch)
        this.camera.position.set(
          eye.x - ox * back,
          eye.y + up - oy * back * 0.35,
          eye.z - oz * back
        )
        this.camera.lookAt(
          eye.x + Math.sin(camYaw) * 4 * Math.cos(camPitch),
          eye.y + Math.sin(camPitch) * 4 - 0.5,
          eye.z + Math.cos(camYaw) * 4 * Math.cos(camPitch)
        )
      } else {
        // ---- v179 «СВОБОДНАЯ КАМЕРА»: как у персонажа от первого
        // лица, только корпус камеры вынесен за машину: pitch/yaw
        // полностью у мыши (можно смотреть в салон/на колёса/в
        // небо), НИКАКОЙ автоповорот и привязки к курсу
        this.camera.position.copy(eye)
        this.camera.rotation.set(camPitch, camYaw, 0, 'YXZ')
        // вынос назад ПО НАПРАВЛЕНИЮ ВЗГЛЯДА (не по курсу): камера
        // «висит» за плечом водителя в любой точке обзора
        this.camera.getWorldDirection(this._tpFwd)
        this.camera.position.addScaledVector(this._tpFwd, -back * 0.55)
        this.camera.position.y += up * 0.45
      }
      // v165 «СТЕНЫ»: не входим в здания (луч глаза→камера)
      if (this.camMode !== 'free') {
        this._tpDir.subVectors(this.camera.position, eye)
        const camLenV = this._tpDir.length()
        if (camLenV > 0.01) {
          this._tpDir.divideScalar(camLenV)
          const wallV = raycastColliders(this._tpHead.copy(eye), this._tpDir, camLenV)
          if (wallV) {
            const dV = Math.max(1.2, wallV.dist - 0.5)
            this.camera.position.copy(eye).addScaledVector(this._tpDir, dV)
          }
        }
      }
      const gy = groundHeight(this.camera.position.x, this.camera.position.z, this.camera.position.y)
      if (this.camera.position.y < gy + 0.5) this.camera.position.y = gy + 0.5
    } else if ((this.camMode === 'tp' || this.camMode === 'orbit' || this.camMode === 'free')
      && this.player.state === 'ground' && !this.player.driving && !this.player.riding) {
      // v83 [X] «ПЕРСОНАЖ»: от третьего лица — за правым плечом
      // (курс/наклон те же, что в FP — прицел по сетке честен),
      // камера не втыкается в стены (луч от головы) и в грунт
      const eye = this.player.eyePos()
      this.camera.position.copy(eye)
      this.camera.rotation.set(this.player.viewPitch(), this.player.viewYaw(), 0, 'YXZ')
      this.camera.getWorldDirection(this._tpFwd)
      this._tpRight.crossVectors(this._tpFwd, this._upV)
      if (this._tpRight.lengthSq() < 1e-6) this._tpRight.set(1, 0, 0)
      this._tpRight.normalize()
      this.camera.position.addScaledVector(this._tpFwd, -1.9).addScaledVector(this._tpRight, 0.42)
      this.camera.position.y += 0.14
      // не втыкаемся в стены: сокращаем дистанцию до первого препятствия
      this._tpDir.subVectors(this.camera.position, eye)
      const camLen = this._tpDir.length()
      if (camLen > 0.01) {
        this._tpDir.divideScalar(camLen)
        const wall = raycastColliders(this._tpHead.copy(eye), this._tpDir, camLen)
        if (wall) {
          const d = Math.max(0.55, wall.dist - 0.35)
          this.camera.position.copy(eye).addScaledVector(this._tpDir, d)
        }
      }
      const gy = groundHeight(this.camera.position.x, this.camera.position.z, this.camera.position.y)
      if (this.camera.position.y < gy + 0.3) this.camera.position.y = gy + 0.3
    } else {
      const eye = this.player.eyePos()
      this.camera.position.copy(eye)
      // v17 «ШТОРМА»: крен камеры при заглядывании Q/E — лёгкий
      // наклон горизонта (±4°) + смещённые глаза из eyePos()
      // v22: углы — по голове (свободный обзор ALT)
      this.camera.rotation.set(this.player.viewPitch(), this.player.viewYaw(), 0, 'YXZ')
    }
    // v18 «БАРРАЖ»: тряска камеры — смещение после установки позиции
    // (действует во всех режимах: пешком, за рулём, наблюдатель)
    if (this.shakeT > 0) {
      this.shakeT -= dt
      const damp = Math.max(0, Math.min(1, this.shakeT / 0.45))
      const a = this.shakeAmp * damp * damp
      this.camera.position.x += (Math.random() - 0.5) * a
      this.camera.position.y += (Math.random() - 0.5) * a * 0.7
      this.camera.position.z += (Math.random() - 0.5) * a
      if (this.shakeT <= 0) this.shakeAmp = 0
    }
    // в самолёте оружие убрано (и после смерти его тоже не видно);
    // v36: за станковым «УТЁСом» — руки на пулемёте, viewmodel убран
    // v46: за удочкой — в руках удочка (мир-модель fishing.ts)
    // v58 «ДЕСАНТ»: в СВОБОДНОМ ПАДЕНИИ руки расставлены для
    // стабилизации тела — viewmodel скрыт (под куполом — как было)
    // v59: под куполом ствол СКРЫТ — стрельба там заблокирована
    // (tryFire: state!=='ground'), а модель в руках вводила в
    // заблуждение «мёртвый спуск» (ЛКМ без выстрела и отклика)
    // v63 «ФИЛИН»: за пультом оператора оружия в руках нет — FPV борта
    // v83 «ПЕРСОНАЖ»: в виде от третьего лица вьюмодели нет — ствол
    // в руках ТЕЛА игрока (как у ботов); тело обновляется ниже
    // v276 «ГДЕ ПЕРСОНАЖ»: при ПЛАВАНИИ и разовых действиях (дверь/
    // подбор) тело видно из глаз (гребёт/нагибается) — вьюмодель
    // гасим, иначе винтовка висела бы перед грудью отдельным слоем
    this.player.viewModel.visible = this.player.state === 'ground'
      && !this.playerSwimming && this.playerOneShot === null
      && !this.player.manning && !this.fishing.active && !this.drone.active
      && this.camMode === 'fp'
    this.updatePlayerCharacter(dt)

    // FOV (ADS с учётом оптики + лёгкий разгон на спринте);
    // v36: за «УТЁСом» ПКМ — лёгкое «прицеливание» по механическому
    // ring-прицелу (×1.15): не сетка снайпера, просто чуть ближе
    // v58 «ДЕСАНТ»: в падении FOV расширяется со скоростью (до +16 —
    // «скорость чувствуется»), под куполом — лёгкий +3
    const w = this.player.activeWeapon()
    const eff = this.player.effectiveStats()
    const sprintFov = this.player.sprinting && this.player.state === 'ground' && !this.player.driving ? 5 : 0
    const fallFov = this.player.state === 'freefall'
      ? Math.min(16, Math.max(0, -this.player.vspeed() - 20) * 0.3)
      : this.player.state === 'parachute' ? 3 : 0
    const targetFov = this.drone.active
      // v63 «ФИЛИН»: широкоугольная линза бортовой камеры
      ? Math.min(this.settings.fov + 6, 86)
      : this.player.manning && this.player.ads
      ? this.settings.fov / TURRET_WPN.adsZoom
      : this.player.ads && this.player.state === 'ground' && !this.player.driving
        ? this.settings.fov / eff.adsZoom
        : this.settings.fov + sprintFov + fallFov
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12)
    this.camera.updateProjectionMatrix()

    // v85 «МЕРЦАЮТ» БАГФИКС: раньше свет и target следовали за КАМЕРОЙ
    // каждый кадр, а карта теней обновлялась ЧЕРЕЗ КАДР (v84) — при
    // движении мыши/беге фрустум теней дрейфовал на суб-тексель, и
    // на «свежих» кадрах тени рисовались из СТАРОГО положения →
    // края теней (и тени ботов!) прыгали каждые 2 кадра = «мерцание».
    // Теперь центр фрустума ПРИЖИМАЕТСЯ к сетке текселей КАРТЫ ТЕНЕЙ
    // в базисе света: между скачками на целый тексель фрустум стоит
    // как влитой — скачки на 1 тексель глазу невидимы. Приём из
    // «Каскадных теней» (Cascaded Shadow Maps — стабильный фрустум).
    {
      const d = this._snapDir.copy(this._sunOff)
      if (d.lengthSq() < 1e-6) d.set(0, 1, 0)
      d.normalize()
      const up0 = Math.abs(d.y) > 0.98 ? this._snapX : this._snapY
      const right = this._snapR.crossVectors(up0, d).normalize()
      const upL = this._snapU.crossVectors(d, right).normalize()
      const tx = Math.round(this.camera.position.dot(right) / this._shadowTexel) * this._shadowTexel
      const ty = Math.round(this.camera.position.dot(upL) / this._shadowTexel) * this._shadowTexel
      const tz = this.camera.position.dot(d)
      const target = this._snapT.set(0, 0, 0)
        .addScaledVector(right, tx).addScaledVector(upL, ty).addScaledVector(d, tz)
      this.sunLight.target.position.copy(target)
      this.sunLight.position.copy(target).add(this._sunOff)
    }

    // ---- зона ----
    // v75 «СВОБОДНЫЙ МИР»: зона не тикает вовсе — сжатия/красной
    //  зоны/урона нет, аирдроп-триггер (phaseIndex>=2) не сработает
    if (this.phase !== 'plane' && !this.freeMode) {
      this.zone.update(dt, this.player.pos)
      // урон от зоны игроку
      // v59 БАГФИКС «зона не тикает в воздухе»: гейт state==='ground'
      // давал халяву — весь спуск (25–35 с с 400 м, дольше с крыш/
      // ИКАРА) синяя зона НЕ ТИКАЛА, красный барраж не целился, взрыв
      // у ног не бил: в фазах 5–7 это сотни HP бесплатного прохода
      // закрытого круга. Как в PUBG — яд достаёт и в воздухе
      if (this.player.hp > 0 && this.zone.outside(this.player.pos.x, this.player.pos.z)) {
        this.player.zoneDamage(this.zone.dps, dt)
        this.zoneTickTimer -= dt
        if (this.zoneTickTimer <= 0) { this.zoneTickTimer = 1.2; audio.zoneTick() }
        if (this.player.hp <= 0 && this.phase !== 'over') {
          this.playerKiller = 'СИНЯЯ ЗОНА'
          // v14: смерть от зоны — честная запись в килл-фид
          this.callbacks.onKillFeed?.({ killer: 'СИНЯЯ ЗОНА', victim: this.pn(), weapon: 'ЗОНА', t: performance.now() })
          this.endMatch(false)
        }
      }
    }

    // ---- боты (в режиме наблюдателя «фокус» = камера — дальние боты не отсекаются) ----
    // v22: панорама звуков — по направлению ВЗГЛЯДА (свободный обзор)
    this.bots.listenerYaw = this.player.viewYaw()
    this.bots.playerStance = this.player.stance()
    const dmgFn = (dmg: number, dir: number, attacker: string, weaponId: string, headshot: boolean) => {
      this.bots.onPlayerDamaged?.(dmg, dir, attacker, weaponId, headshot)
    }
    const focus = this.spectating ? this.camera.position : this.player.pos
    this.bots.update(dt, focus, this.player.state !== 'dead', dmgFn)

    // ---- v42 «ФАУНА»: стада пасутся/бегут, кабаны таранят ----
    // v54 БАГФИКС «кабан сквозь этажи»: дистанция тарана считалась
    // ТОЛЬКО по XZ, без высоты — зверь под вышкой/палубой бил игрока
    // на 6-метровой площадке (22 урона каждые 3 с сквозь пол).
    // Проверку Y делаем в fauna.ts по переданной позиции; заодно
    // аттракционы/канатка (riding) тоже делают игрока недосягаемым
    this.fauna.update(dt, this.player.pos, this.player.state !== 'dead',
      this.player.state === 'ground' && !this.player.driving && !this.player.riding)

    // ---- v47 «СТАЯ»: птицы кружат/садятся, бабочки порхают ----
    this.birds.update(dt, this.player.pos)
    this.butterflies.update(dt, this.player.pos)

    // ---- v36 «КАРАУЛ»: станковые «УТЁСЫ» (наводка/лента/перегрев) ----
    this.updateTurrets(dt)

    // ---- дымовые завесы: живёт ~18 с, радиус растёт, потом тает ----
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const c = this.smokeClouds[i]
      c.t += dt
      if (c.t > c.dur) this.smokeClouds.splice(i, 1)
    }
    this.bots.smokeZones.length = 0
    for (const c of this.smokeClouds) {
      // разгорается за ~1.5 с, гаснет в конце
      let r = Math.min(6.5, c.t * 4.5)
      if (c.t > c.dur - 2.5) r *= Math.max(0, (c.dur - c.t) / 2.5)
      if (r > 0.5) {
        this.bots.smokeZones.push({ x: c.pos.x, y: c.pos.y + 1.2, z: c.pos.z, r })
      }
    }

    // ---- гранаты / бомбы / огненные зоны / бочки ----
    this.updateGrenades(dt)
    this.updateRockets(dt)
    this.updateBolts(dt)
    // v61 «ЗАРНИЦА»: сигнальные ракеты (баллистика/шлейф/маяк/вызов)
    this.updateFlares(dt)
    this.updateRedZoneBombs(dt)
    this.updateFireZones(dt)
    // ---- v37 «ЗАПАДНЯ»: мины (взвод/LED/срабатывание) ----
    this.updateMines(dt)
    this.barrels.update(dt)

    // ---- отсечение дальнего лута (раз в 0.25 с — дёшево) ----
    this.lootCullTimer -= dt
    if (this.lootCullTimer <= 0) {
      this.lootCullTimer = 0.25
      this.loot.update(this.player.pos)
    }

    // ---- аирдроп ----
    if (!this.airdropDone && this.zone.phaseIndex >= 2) {
      this.airdropDone = true
      // БАГФИКС v10: крэй больше не падает в залив — ищем сушу
      // (раньше тонул с лутом, если зона накрывала воду)
      // v14 БАГФИКС «крэй протыкает крыши»: точка также избегает
      // площадок зданий — ящик не приземляется на недоступную крышу
      let ax = this.zone.center.x, az = this.zone.center.y
      for (let tries = 0; tries < 20; tries++) {
        const a = Math.random() * Math.PI * 2
        const r = Math.random() * this.zone.radius * 0.7
        ax = this.zone.center.x + Math.cos(a) * r
        az = this.zone.center.y + Math.sin(a) * r
        if (terrainHeight(ax, az) <= 1.5) continue
        // v55 «ПРИЛИВ»: и не в водохранилище (дно 2.5 — выше порога
        // 1.5!): ящик с АВМ не должен тонуть в «ТИХОМ»
        if (waterSurfaceAt(ax, az) !== null) continue
        let onBuilding = false
        outerAirdrop: for (const t of this.world.towns) {
          for (const bb of t.buildings) {
            if (Math.abs(ax - bb.cx) < bb.w / 2 + 3 && Math.abs(az - bb.cz) < bb.d / 2 + 3) { onBuilding = true; break outerAirdrop }
          }
        }
        // v55 БАГФИКС «ящик на кроне»: точка исключала только здания —
        // под кроной ели/на валуне floorHeight поднимал «пол» до
        // верха ствола (h+5) и ящик с АВМ замирал в 3-5 м над землёй:
        // прыжок ~1 м, вскрыть можно, а ПОДОБРАТЬ предметы (dy>1.2) —
        // нет. Теперь и «воздушный» пол отсекается
        if (floorHeight(ax, az, 9999) - terrainHeight(ax, az) > 1.2) continue
        if (!onBuilding) break
      }
      // v59 БАГФИКС «мокрый фолбэк аирдропа»: после 20 неудачных проб
      // оставалась ПОСЛЕДНЯЯ точка — при зоне над водой ящик ТОНУЛ
      // (вскрыть вплавь можно, подобрать дно-лут — нет: dy≤1.2 у
      // LootManager) и стягивал туда ботов (alertAirdrop). Финальный
      // фолбэк — идти к центру зоны шагами по 15 м до первой сухой
      // ровной точки (центр с v59 — гарантированно на суше)
      if (waterSurfaceAt(ax, az) !== null || terrainHeight(ax, az) <= 1.5
        || floorHeight(ax, az, 9999) - terrainHeight(ax, az) > 1.2) {
        const cx = this.zone.center.x, cz = this.zone.center.y
        for (let g = 0; g < 90; g++) {
          const dc = Math.max(1, Math.hypot(cx - ax, cz - az))
          ax += (cx - ax) / dc * 15
          az += (cz - az) / dc * 15
          if (waterSurfaceAt(ax, az) === null && terrainHeight(ax, az) > 1.5
            && floorHeight(ax, az, 9999) - terrainHeight(ax, az) <= 1.2) break
        }
      }
      // v18: ящик сбрасывает ПРОЛЕТАЮЩИЙ транспортник — катапульта
      // в момент, когда он над точкой (сам момент — в update ниже)
      this.cargoPlane = new CargoFlyover(this.scene, ax, az, this.rand)
      this.pendingDrop = { x: ax, z: az }
      // v54 БАГФИКС «тихий аирдроп»: сброс никак не анонсировался —
      // игрок узнавал о пропущенном ящике постфактум (боты при этом
      // получали alert). Теперь — тост + глухой бас транспортника;
      // на миникарте/большой карте ящик рисуется жёлтым ромбом
      this.callbacks.onEventToast?.('АИРДРОП', 'транспортник заходит на остров')
      audio.airdropCue()
    }
    if (this.cargoPlane) {
      const res = this.cargoPlane.update(dt)
      // v18: ящик катапультируется, когда транспортник над точкой
      if (res.dropped && this.pendingDrop) {
        const { x, z } = this.pendingDrop
        this.pendingDrop = null
        this.airdrop = new Airdrop(this.scene, x, z, terrainHeight(x, z), this.rand, 240)
      }
      if (res.done) {
        this.cargoPlane.dispose(this.scene)
        this.cargoPlane = null
      }
    }
    if (this.airdrop) {
      // v14: посадка по floorHeight — ящик ложится на крышу/плиту,
      // а не протыкает их насквозь до первого этажа
      const wasLanded = this.airdrop.landed
      this.airdrop.update(dt, floorHeight(this.airdrop.pos.x, this.airdrop.pos.z, this.airdrop.pos.y + 1))
      // v14 «ПРИМАНКА»: крэй коснулся земли — боты в радиусе 380 м
      // бросают лут/кемп и идут к ящику (стычки за топовый лут)
      if (!wasLanded && this.airdrop.landed) {
        this.bots.alertAirdrop(this.airdrop.pos, 380)
        // v54: и игроку — тот же информационный уровень, что ботам
        this.callbacks.onEventToast?.('АИРДРОП', 'ящик на земле — жёлтый ромб на карте')
        audio.airdropCue()
      }
    }

    // ---- v61 «ЗАРНИЦА»: вызывной транспортник №2 + его ящик ----
    if (this.airdrop2) {
      const res = this.airdrop2.fly.update(dt)
      // ящик выпадает, когда борт над точкой сигнала; страховка на
      // dt-скачок: если борт дошёл до конца, а дропа не было — дропаем
      if ((res.dropped || res.done) && !this.airdrop2.spawned) {
        this.airdrop2.spawned = true
        const p = this.airdrop2.fly.dropTarget()
        this.airdrop2box = new Airdrop(this.scene, p.x, p.z, terrainHeight(p.x, p.z), this.rand, 240)
      }
      if (res.done) {
        this.airdrop2.fly.dispose(this.scene)
        this.airdrop2 = null
      }
    }
    // ящик №2 спускается/лежит — тот же цикл посадки, что у №1
    if (this.airdrop2box) {
      const wasLanded = this.airdrop2box.landed
      this.airdrop2box.update(dt, floorHeight(this.airdrop2box.pos.x, this.airdrop2box.pos.z, this.airdrop2box.pos.y + 1))
      // «ПРИМАНКА» для №2: боты в радиусе 380 м идут к вызывному
      if (!wasLanded && this.airdrop2box.landed) {
        this.bots.alertAirdrop(this.airdrop2box.pos, 380)
        this.callbacks.onEventToast?.('СНАБЖЕНИЕ', 'вызывной ящик на земле — ромб на карте')
        audio.airdropCue()
      }
    }

    // ---- эффекты (трассеры, декали, дым, вспышки, кольца) ----
    this.effects.update(dt)

    // ---- погода: фронталы живой погоды (облачность/дождь/гроза/
    // туман), дождь следует за камерой, молнии бьют вспышкой ----
    // v170 «КОСЫЙ ДОЖДЬ»: мировая скорость игрока (в машине — по
    // курсу/скорости) наклоняет штрихи дождя навстречу движению
    {
      const cv = this.vehicles.current()
      this.weather.camVel.x = cv ? Math.sin(cv.yaw) * cv.speed : 0
      this.weather.camVel.z = cv ? Math.cos(cv.yaw) * cv.speed : 0
    }
    const wres = this.weather.update(dt, this.camera.position, this.matchTime)
    // v162 «ПОГОДА-ФИЗИКА»: сцепление транспорта с дорогой — от дождя
    // (ливень: тормозной путь ×1.6, занос срывается легче)
    this.vehicles.roadGrip = this.weather.gripK
    // v239 «ЗИМА»: снегопад (интенсивность — снежный фронт погоды),
    // заметание старых следов, снег на материалах, подгрузившихся
    // после конструктора (природа/машины/кит — каждые 2 с)
    if (this.winterMode) {
      if (this.snowfall) {
        this.snowfall.intensity = this.weather.snowK
        // v262 «БУРЯ»: снег летит по ветру баллистики (курс гуляет
        // по фронту — буран меняет направление, как настоящий)
        const wd = this.weather.windDir
        this.snowfall.windDirX = wd[0]
        this.snowfall.windDirZ = wd[1]
        this.snowfall.update(dt, this.camera.position, this.matchTime)
      }
      this.snowTracks?.update(dt)
      // v240 «СВЕЖИЙ СНЕГ» — ветер метели несёт дым/позёмку/пар;
      // блёстки живут только на солнце (метель/ночь гасят), туман —
      // над льдом, дыхание — всегда на морозе
      {
        // v262 «БУРЯ»: азимут ветра — из баллистики (курс гуляет по
        // фронту), дым/позёмка/туман несутся туда же, куда летит снег
        const wd262 = this.weather.windDir
        const wx = wd262[0], wz = wd262[1]
        this.chimneySmoke?.update(dt, this.camera.position, this.camera.quaternion, wx, wz, this.weather.snowK, this._dayState.nightK)
        // v244: переливание огоньков на ёлках, яркость ореолов/отсветов
        this.xmasDecor?.update(dt, this._dayState.nightK)
        const glintK = (1 - this.weather.snowK) * (1 - this._dayState.nightK) * Math.max(0, Math.min(1, this._dayState.sunElev * 3))
        this.snowGlints?.update(dt, this.camera.position, glintK, this.matchTime)
        this.iceFog?.update(dt, this.camera.position, 0.35 + 0.65 * this.weather.snowK, wx, wz)
        this.snowDrift?.update(dt, this.camera.position, wx, wz, Math.max(0.16, this.weather.snowK), this.matchTime)
        // v262 «БУРЯ»: вой метели — отдельная петля поверх ambient
        // (от снега 0.5 до полной бури 1.0), позёмка — сплошная стена
        audio.stormHowl(Math.max(0, (this.weather.snowK - 0.45) * 1.8))
        this.breathSteam?.update(dt, this.camera.position, this.camera.quaternion)
        // v241 «СНЕГ ИДЁТ»: гало (мороз+чистое небо), снег с веток
        // (порывы усиливает метель), выхлоп моторных машин
        const haloK = (1 - this.weather.snowK) * (1 - this.weather.cloudK * 0.5)
          * (this._dayState.sunElev > -0.06 ? Math.max(0, Math.min(1, 1 - Math.abs(this._dayState.sunElev - 0.25) * 1.6)) : (1 - this.weather.cloudK))
        this.sunHalo?.update(this.camera.position, this.camera.quaternion, this._dayState.sunDir,
          haloK, this.matchTime, this._dayState.sunElev, this._dayState.nightK)
        this.snowShed?.update(dt, this.camera.position, this.weather.snowK, this.matchTime)
        this.vehicleExhaust?.update(dt, this.camera.quaternion)
        // выхлоп: каждые ~0.3 с опрашиваем моторные машины возле
        // камеры (заведённые = есть топливо и газ/холостые)
        this._exhaustT -= dt
        if (this._exhaustT <= 0) {
          this._exhaustT = 0.3
          for (const v of this.vehicles.vehicles) {
            if (v.fuelMax <= 0 || v.fuel <= 0) continue
            // v242: вмёрзший в лёд катер НЕ дымит — мотор не заводят
            // (винт во льду); также не тратим топливо на холостые
            if (v.kind === 'boat' && iceTopAt(v.pos.x, v.pos.z) !== null) continue
            if (v.pos.distanceToSquared(this.camera.position) > 10000) continue
            const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw)
            const thr = v.occupied && Math.abs(v.speed) > 0.5 ? Math.min(1, Math.abs(v.speed) / v.maxSpeed) : 0.12
            this.vehicleExhaust?.emit(v.pos.x - fx * 1.3, v.pos.y + 0.55, v.pos.z - fz * 1.3,
              v.yaw, thr, Math.abs(v.speed) > 0.5)
            // машина под деревом — снег с веток (только при движении)
            if (Math.abs(v.speed) > 2) this.snowShed?.shake(v.pos.x, v.pos.z, 0.8)
          }
        }
      }
      this._snowSweepT -= dt
      if (this._snowSweepT <= 0) {
        this._snowSweepT = 2
        applySnowShaders(this.scene, this.world.terrainMesh.material as THREE.Material)
      }
    }
    // v166 «МОКРАЯ МАШИНА»: в дождь кузов намокает — краска темнеет
    // и блестит (roughness ↓, metalness ↑ у PBR-материалов GLB);
    // высыхает медленно (weather.wetness — та же инерция, что лужи)
    {
      const wet = this.weather.wetness
      if (Math.abs(wet - this._vehWetApplied) > 0.02) {
        this._vehWetApplied = wet
        for (const v of this.vehicles.vehicles) {
          if (v.destroyed) continue
          v.mesh.traverse(o => {
            const m = o as THREE.Mesh
            if (!m.material) return
            const mats = Array.isArray(m.material) ? m.material : [m.material]
            for (const mm of mats) {
              if (!(mm instanceof THREE.MeshStandardMaterial)) continue
              // сухие значения храним один раз, дальше только множитель
              const ud = mm.userData as { roughDry?: number; metalDry?: number }
              if (ud.roughDry === undefined) { ud.roughDry = mm.roughness; ud.metalDry = mm.metalness }
              // блеск мокрой краски: roughness ↓, metalness ↑
              mm.roughness = ud.roughDry! * (1 - 0.57 * wet)
              mm.metalness = Math.min(0.92, ud.metalDry! * (1 + 0.6 * wet) + 0.06 * wet)
            }
          })
        }
      }
    }
    // v170 «ГРЯЗНЫЙ КУЗОВ»: накопленная грязь (vehicles.ts растит
    // dirtK на грунтовке в мокрость) буреет краску кузовов —
    // части 'bodyTex' (не колёса/стёкла); свой кэш сухого цвета
    // (colorDry) и гистерезис 0.03, мойка у АЗС сбрасывает в 0
    {
      let anyDirt = false
      for (const v of this.vehicles.vehicles) {
        const dk = v.dirtK ?? 0
        const ap = (v as unknown as { _dirtApplied?: number })._dirtApplied ?? 0
        if (Math.abs(dk - ap) > 0.03) anyDirt = true
      }
      if (anyDirt) {
        for (const v of this.vehicles.vehicles) {
          if (v.destroyed) continue
          const dk = v.dirtK ?? 0
          const ap = (v as unknown as { _dirtApplied?: number })._dirtApplied ?? 0
          if (Math.abs(dk - ap) <= 0.03) continue
          ;(v as unknown as { _dirtApplied?: number })._dirtApplied = dk
          v.mesh.traverse(o => {
            const m = o as THREE.Mesh
            // только кузов: у GLB-сборки части кузова все 'bodyTex'
            if (!m.material || m.name !== 'bodyTex') return
            const mats = Array.isArray(m.material) ? m.material : [m.material]
            for (const mm of mats) {
              // кузовная краска живёт в MeshStandardMaterial (GLB)
              // или MeshLambertMaterial (процедурный фолбэк)
              if (!(mm instanceof THREE.MeshStandardMaterial) && !(mm instanceof THREE.MeshLambertMaterial)) continue
              const ud = mm.userData as { colorDry?: THREE.Color }
              if (!ud.colorDry) ud.colorDry = mm.color.clone()
              // грязь: краска → бурая (грязевой микс ×0.55·dirtK)
              mm.color.copy(ud.colorDry!)
              mm.color.lerp(new THREE.Color(0x4a3b28), dk * 0.55)
            }
          })
        }
      }
    }
    // v166: АКВАПЛАНИРОВАНИЕ — лужи в полный рост бьют по управляемости
    // (руль/тормоз ×(1 − 0.5·depth), брызги-«фонтан» из-под колёс)
    this.vehicles.puddleDepth = (x, z) => this.weather.puddleDepthAt(x, z)
    // v243 «СУГРОБЫ»: сопротивление сугробов для машин (зимой)
    this.vehicles.driftDepth = (x, z) => this.winterMode ? this.drifts.resistanceAt(x, z) : 0
    // v168 «ГРЯЗЕВЫЕ БРЫЗГИ»: мокрость мира и предикат «грунтовка» —
    // карьер/нефтепровод/ГЭС/тропа (полилинии мира, ±7 м; тропа 5 м);
    // асфальт и мосты грязью не считаются (на них — белёсые брызги)
    this.vehicles.wetness = this.weather.wetness
    this.vehicles.dirtAt = (x, z) => {
      if (roadSurfaceY(x, z) !== null) return false          // мост/палуба
      for (let i = 0; i < ROAD_AXES.length; i++) {
        const r = ROAD_AXES[i]
        // асфальт — ровно hw=3.5 (hw<4 ловил и тропу 1.6 — v168-багфикс)
        if (r.hw === 3.5 && distToSeg2D(x, z, r.ax, r.az, r.bx, r.bz) < r.hw + 1) return false   // асфальт
      }
      const near = (pts: [number, number][], lim: number) => {
        for (let i = 0; i + 1 < pts.length; i++)
          if (distToSeg2D(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) < lim) return true
        return false
      }
      return near(DIRT_ROAD_PTS, 7) || near(OILFIELD_PATH, 7)
        || near(GES_PATH, 7) || near(ARTESIAN_PATH, 5)
    }
    // v170 «МОЙКА»: зона самообслуживания у АЗС «Галоген» —
    // стоящая в зоне машина СМЫВАЕТ накопленную грязь (~6 с до
    // чистого кузова), брызги-пена вокруг; после смыва тост один раз
    {
      const cv = this.vehicles.current()
      if (cv && !cv.destroyed && Math.abs(cv.speed) < 0.5) {
        const dx = cv.pos.x - WASH_ZONE.x, dz = cv.pos.z - WASH_ZONE.z
        if (dx * dx + dz * dz < WASH_ZONE.r * WASH_ZONE.r) {
          const hadDirt = (cv.dirtK ?? 0) > 0.08
          // пена-брызги вокруг машины (реже, чем колёсные, — экономно)
          if (this.rand() < 0.35) {
            this.spawnParticles(new THREE.Vector3(
              cv.pos.x + (this.rand() - 0.5) * 3, cv.pos.y + 0.3, cv.pos.z + (this.rand() - 0.5) * 2.5),
              0xbfe0f0, 3, 2.2)
          }
          if (hadDirt) {
            cv.dirtK = Math.max(0, (cv.dirtK ?? 0) - dt / 6)
            if (cv.dirtK <= 0.08) {
              cv.dirtK = 0
              this.callbacks.onEventToast?.('МОЙКА', 'кузов чист — вода в радугу')
            }
          }
        }
      }
    }
    // v167 «МОКРЫЙ АСФАЛЬТ» + «БЛЕСК КУЗОВА»: асфальт темнеет в
    // дождь (×(1−0.38·wet) — мокрая дорога заметно темнее сухой и
    // остаётся тёмной, пока сохнет); env-отражения усиливаются с
    // мокростью (0.5 → 1.0: мокрой краске ЕСТЬ что отражать —
    // серая комната RoomEnvironment при 0.5 блеска почти не давала)
    {
      const wet = this.weather.wetness
      const roadK = 1 - 0.38 * wet
      for (const rm of this.world.roadMats) rm.color.setHex(rm === this.world.roadMats[0] ? 0x55503f : 0x5d584a).multiplyScalar(roadK)
      if (this.scene.environmentIntensity !== undefined) {
        this.scene.environmentIntensity = 0.5 + 0.5 * wet
      }
      // v167: тон неба в френель-отражении луж — как у моря
      if (this.weather.pudSkyTint) this.weather.pudSkyTint.value.copy(this._dayState.waterTint)
    }
    // v76: погодные множители света — плавно с фронтами (раньше
    // спекались один раз на старте матча). Дождь 1.0: солнце ×~0.45,
    // ambient ×~0.63 — численно совпадает со старым раскладом;
    // теперь то же самое приходит/уходит вместе с фронтом
    const wCloud = Math.max(0, wres.cloud - 0.35)
    const sunW = (1 - 0.42 * wres.rain) * (1 - 0.45 * wCloud) * (1 - 0.5 * wres.fog)
    const ambW = (1 - 0.34 * wres.rain) * (1 - 0.27 * wCloud) * (1 - 0.12 * wres.fog)
    this._sunW = sunW
    this._ambW = ambW
    // v29: множитель ambient от времени суток (вычислен в начале кадра)
    // умножается на вспышку молнии (v76: + погоду фронта)
    this.ambientLight.intensity = this.ambientBase * this._dayState.ambI * ambW * (1 + wres.flash * 2.4)
    // v38 «СОВА»: молния через ЭОП — пелена на миг (усилитель
    // усиливает и её). Без ПНВ молния глаз не слепит — как в жизни
    if (this.nvOn && wres.flash > 0.55) {
      this.playerFlashT = Math.max(this.playerFlashT, NV.boltFlashT)
      this.playerFlashPower = Math.max(this.playerFlashPower, 0.75)
    }
    // v76: звук дождя — ЖИВЁТ с фронтом: включается при
    // приземлении (как раньше), но теперь и громкость вслед
    // интенсивности (морось шелестит, ливень гремит), и
    // выключается когда фронт ушёл
    if (!this.winterMode && !this.rainStarted && wres.rain > 0.12 && this.player.state === 'ground') {
      this.rainStarted = true
      audio.startRain()
    }
    if (this.rainStarted) {
      if (wres.rain > 0.05 || this.weather.wetness > 0.25) {
        // v168 «ХВОСТ ДОЖДЯ»: пока земля мокрая (wetness сохнет
        // ~170 с), лёгкий шум дождя остаётся — капли с листвы и
        // шорох по лужам, затихая вместе с высыханием
        audio.rainSet(Math.max(wres.rain, this.weather.wetness * 0.35))
      } else {
        this.rainStarted = false
        audio.stopRain()
      }
    }

    // v168 «КАПЛИ НА СТЕКЛЕ»: в 1-м лице под дождём на «стекле»
    // оседают капли и потёки; интенсивность оседания ~rainK,
    // стекло остаётся мокрым, пока не высохнет мир (wetness);
    // перерисовка канваса ~20 Гц (только когда есть капли).
    // v169: + ЗАПОТЕВАНИЕ (матируется медленнее дождя — налёт
    // тумана поверх капель). v171: ДВОРНИКИ УБРАНЫ по решению
    // игрока; запотевание теперь спадает всегда (не только летом)
    if (this.dropsOverlay) {
      const ov = this.dropsOverlay
      const fp = !this.spectating && !this.drone.active
        && this.player.state === 'ground' && this.camMode === 'fp'
      const drv = fp ? this.vehicles.current() : null
      // кабина с лобовым стеклом (GLB-парк: truck/pickup/jeep/boat)
      const cab = drv !== null && (drv.kind === 'truck' || drv.kind === 'pickup'
        || drv.kind === 'jeep' || drv.kind === 'boat')
      const rainNow = Math.max(wres.rain, this.weather.wetness > 0.08 ? 0.1 : 0)
      const want = fp && rainNow > 0.02 && wres.rain > 0.02
      ov.mesh.visible = want
      // запотевание: только в КАБИНЕ, нарастает от мокрости (без
      // дождя — медленный налёт по wetness; в дождь — быстрее);
      // хранится в ov.k (0..1)
      const fogTgt = cab && this.weather.wetness > 0.3
        ? Math.min(1, (this.weather.wetness - 0.3) / 0.5) * (0.35 + wres.rain * 0.4) : 0
      ov.k += Math.sign(fogTgt - ov.k) * (fogTgt > ov.k ? 1 / 26 : 1 / 9) * dt
      ov.k = Math.max(0, Math.min(1, ov.k))
      const fogOn = cab && ov.k > 0.02
      if (want || ov.drops.length || fogOn || ov.muds.length) {
        ov.t += dt
        if (ov.t >= 0.05) {
          const step = ov.t
          ov.t = 0
          // физика капель: спавн ~rainK·30/с, медленное сползание
          const spawn = wres.rain * 30 * step
          for (let k = 0; k < spawn && ov.drops.length < 90; k++) {
            if (Math.random() < spawn - k) ov.drops.push({
              x: Math.random() * 256, y: Math.random() * 144,
              r: 1.2 + Math.random() * 2.4, vy: 6 + Math.random() * 22,
              life: 2 + Math.random() * 4,
            })
          }
          // v170 «ГРЯЗЬ НА СТЕКЛЕ»: на грунтовке в мокрость брызги
          // из-под колёс летят на лобовое — крупные коричневые
          // кляксы в нижней трети (от колёс), живут дольше капель
          if (drv && Math.abs(drv.speed) > 5 && this.weather.wetness > 0.3
            && this.vehicles.dirtAt(drv.pos.x, drv.pos.z)
            && ov.muds.length < 26) {
            const mSpawn = Math.min(4, Math.floor(Math.abs(drv.speed) / 9))
            for (let k = 0; k < mSpawn; k++) {
              if (Math.random() < 0.55) ov.muds.push({
                x: 24 + Math.random() * 208, y: 84 + Math.random() * 52,
                r: 2.5 + Math.random() * 4.5, life: 10 + Math.random() * 10,
              })
            }
          }
          // v171: дворники убраны — капли и грязь уходят сами:
          // грязь тает быстрее под прямым дождём (дождь размывает)
          for (let i = ov.muds.length - 1; i >= 0; i--) {
            const m = ov.muds[i]
            m.life -= step * (wres.rain > 0.3 ? 2.2 : 1)
            if (m.life <= 0) ov.muds.splice(i, 1)
          }
          const ctx = ov.cv.getContext('2d')!
          ctx.clearRect(0, 0, 256, 144)
          // запотевание — матовый налёт ПОВЕРХ всего стекла
          if (fogOn) {
            ctx.fillStyle = `rgba(226,232,238,${ov.k * 0.38})`
            ctx.fillRect(0, 0, 256, 144)
          }
          // грязевые кляксы (под запотеванием — они на стекле)
          for (const m of ov.muds) {
            const a = Math.min(1, m.life / 4) * 0.5
            // тело кляксы — рваный край: 3 наложенных круга
            ctx.fillStyle = `rgba(74,59,40,${a})`
            ctx.beginPath()
            ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2)
            ctx.arc(m.x + m.r * 0.5, m.y - m.r * 0.3, m.r * 0.6, 0, Math.PI * 2)
            ctx.arc(m.x - m.r * 0.4, m.y + m.r * 0.4, m.r * 0.5, 0, Math.PI * 2)
            ctx.fill()
          }
          for (const d of ov.drops) {
            const a = Math.min(1, d.life) * (0.22 + d.r * 0.09)
            // тело капли — радиальный градиент, блик сверху-слева
            const g = ctx.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.3, 0, d.x, d.y, d.r * 1.6)
            g.addColorStop(0, `rgba(210,228,240,${a})`)
            g.addColorStop(1, 'rgba(160,190,210,0)')
            ctx.fillStyle = g
            ctx.beginPath()
            ctx.arc(d.x, d.y, d.r * 1.6, 0, Math.PI * 2)
            ctx.fill()
            // потёк — след над ползущей каплей
            if (d.vy > 14) {
              ctx.strokeStyle = `rgba(200,220,235,${a * 0.5})`
              ctx.lineWidth = d.r * 0.7
              ctx.beginPath()
              ctx.moveTo(d.x, d.y - d.vy * 0.35)
              ctx.lineTo(d.x, d.y - d.r)
              ctx.stroke()
            }
          }
          ov.tex.needsUpdate = true
        }
      }
    }

    // ---- частицы (пул: умершие возвращаются в пул) ----
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life -= dt
      p.vel.y -= p.grav * dt
      p.mesh.position.addScaledVector(p.vel, dt)
      const mat = p.mesh.material as THREE.MeshBasicMaterial
      mat.opacity = Math.max(0, p.life / p.maxLife)
      if (p.life <= 0) {
        p.mesh.visible = false
        this.particles.splice(i, 1)
        this.particlePool.push(p)
      }
    }

    // ---- облака дрейфуют, вода волнуется; вата перекрашивается
    // фронтом (в дождь/грозу темнеет и густеет, в ясность белеет;
    // Lambert — свет/оттенок времени суток они получают как все) ----
    for (const c of this.world.clouds.children) {
      c.position.x += (c.userData.speed ?? 2) * dt * (1 + wres.rain * 0.6)
      if (c.position.x > 1300) c.position.x = -1300
    }
    {
      const cg = Math.max(0.45, 1 - 0.42 * wres.rain - 0.22 * wCloud)
      this.world.cloudMat.color.setHex(0xf6f8fa).multiplyScalar(cg)
      this.world.cloudMat.opacity = Math.min(0.97, 0.8 + 0.14 * wres.cloud + 0.08 * wres.storm)
    }
    // v17 «ЧАЙКИ»: стаи кружат над побережьями + лёгкое покачивание
    for (const fl of this.world.birds) {
      const u = fl.userData as { speed: number; alt: number; bobPhase: number; bobAmp: number }
      fl.rotation.y += u.speed * dt
      fl.position.y = u.alt + Math.sin(this.matchTime * 0.45 + u.bobPhase) * u.bobAmp
    }
    // v21 «РУМБ»: лучи маяка медленно вращаются (полный оборот ~11 с)
    for (const bc of this.world.beacons) bc.rotation.y += dt * 0.55
    // v30 «ВЕТЕР»: роторы ВЭУ крутятся (у каждой свой темп/фаза;
    // тени от лопастей поворачиваются вместе с солнцем v29)
    for (const tb of this.world.turbines) tb.rotation.z += (tb.userData as { spin: number }).spin * dt
    // v201: HQ-турбины — микшеры лопастей (BladesAction), скорость
    // по ветру; при непрогрузке — процедурные роторы выше
    if (this.windfarmHQ) {
      // ветер как у анемометра v76 (дождь/гроза 0..1)
      const windy = Math.min(1, this.weather.rainK * 0.8 + this.weather.stormK)
      this.windfarmHQ.update(dt, windy)
    }
    // v44 «ЛУЧ»: аттракционы парка вращаются РАНЬШЕ в кадре
    // (блок перенесён к player.update — v45 «ПРОКАТ»: пассажир
    // синхронизируется до камеры, без отставания на кадр)
    // v32 «БЛАГОВЕСТ»: ПРОЖЕКТОРЫ ТЮРЬМЫ — в сумерках (sunI < 0.72)
    // включаются с плавным розжигом (0.08-полоса) и КАЧАЮТ лучи по
    // двору (каждый со своим темпом/фазой — как роторы v30).
    // v33 «НОЧНАЯ СМЕНА»: в полную ночь лучи ЯРЧЕ (0.15 → 0.25) —
    // эндшпиль при фактическом мраке читается по пятнам на плацу
    {
      const dusk = Math.max(0, Math.min(1, (0.72 - this._dayState.sunI) / 0.08))
      const nk = this._dayState.nightK
      for (const sl of this.world.searchlights) {
        sl.group.visible = dusk > 0.02
        if (!sl.group.visible) continue
        sl.group.rotation.y = sl.baseAng + Math.sin(this.matchTime * sl.speed + sl.phase) * 0.85
        sl.beamMat.opacity = (0.15 + 0.10 * nk) * dusk
        sl.spotMat.opacity = (0.22 + 0.10 * nk) * dusk
      }
    }
    this.world.waterUniforms.uTime.value = this.matchTime

    // ---- небо-купол и солнце следуют за камерой ----
    // v29 «ЗАКАТ»: солнце едет по небу весь матч (утро → день →
    // золотой час → закат): направление света/теней, цвета, тон
    // диска — состояние дня уже посчитано в начале кадра;
    // погода (дождь/туман) множит как раньше
    const day = this._dayState
    this._sunDir.copy(day.sunDir)
    this._sunOff.copy(day.sunDir).multiplyScalar(173)
    this.sunLight.color.copy(day.sun)
    // v76: × _sunW — фронтальная погода (пасмурно/ливень/туман
    // душат солнце плавно, как и рассеивают при прояснении)
    this.sunLight.intensity = this._sunBase * day.sunI * this._sunW
    this.ambientLight.color.copy(day.ambSky)
    this.ambientLight.groundColor.copy(day.ambGround)
    this._dayAmbI = day.ambI
    this.world.skyMesh.position.copy(this.camera.position)

    // ---- v60 «ПЛАВНОСТЬ»: дистанционное отсечение чанков статики ----
    // Карта 1.8 км, туман «съедает» мир уже к ~950 м — но far-плоскость
    // камеры 3000 м, и.renderer рисовал ВЕСЬ мир каждый кадр (замер:
    // 730k треугольников, 2/3 из них — полностью в «молоке» тумана).
    // Чанк 320×320 м скрываем целиком, когда его центр дальше
    // (туман + полудиагональ + запас): за туманом объекты неразличимы,
    // коллайдеры/баллистика живут отдельно от мешей — геймплей не меняется.
    {
      const camX = this.camera.position.x
      const camZ = this.camera.position.z
      const fogFar = this.scene.fog instanceof THREE.Fog ? this.scene.fog.far : 950
      for (const ch of this.world.staticMeshes) {
        const u = ch.userData as { cx?: number; cz?: number; cr2?: number }
        if (u.cx === undefined) {
          // центр и радиус чанка — один раз (геометрия запечена в мире)
          if (!ch.geometry.boundingSphere) ch.geometry.computeBoundingSphere()
          const bs = ch.geometry.boundingSphere
          if (bs) {
            u.cx = bs.center.x
            u.cz = bs.center.z
            const reach = bs.radius + 40 // запас на высокие объекты у кромки
            u.cr2 = (fogFar + reach) * (fogFar + reach)
          } else { u.cx = 0; u.cz = 0; u.cr2 = 1e18 } // сферы нет — не скрываем
        }
        const dx = u.cx! - camX
        const dz = u.cz! - camZ
        ch.visible = dx * dx + dz * dz < u.cr2!
      }
      // v60: те же пороги — для стационарных НЕзапечённых групп
      // (вышки/турели/дворы: замер чистой комнаты — 683 вызова на них)
      for (const gc of this.world.staticGroupCull) {
        const dx = gc.cx - camX
        const dz = gc.cz - camZ
        const rr = fogFar + gc.rr + 40
        gc.obj.visible = dx * dx + dz * dz < rr * rr
      }
    }

    // v33: диск — по «сырому» солнцу (без лунной передачи света)
    this.world.sunGroup.position.copy(this.camera.position).addScaledVector(day.sunRawDir, 1250)
    this.world.sunGroup.lookAt(this.camera.position)
    // тон солнечного диска (ядро + гало); v33: ночью солнце под
    // горизонтом (свет — уже луна) — диск скрывается за морем
    this.world.sunGroup.visible = day.sunElev > -0.05
    for (const ch of this.world.sunGroup.children) {
      const m = (ch as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined
      if (m && m.color) m.color.copy(day.disc)
    }

    // ---- v33 «НОЧНАЯ СМЕНА»: звёзды, луна, фонари, зрение ботов ----
    {
      const nk = day.nightK
      const w = this.world
      // звёзды: купол следует за камерой (как небо), яркость = ночь
      w.stars.visible = nk > 0.02
      if (w.stars.visible) {
        w.stars.position.copy(this.camera.position)
        w.starsMat.opacity = 0.92 * nk
      }
      // Млечный Путь — плотная полоса точек v33: теперь только
      // фолбэк до загрузки настоящего купола-панорамы (иначе на небе
      // две полосы в разных местах)
      // v245 «ЗВЁЗДЫ И ЛУНА» + v247: купол-панорама Млечного Пути
      // (сфера + обработанная панорама галактики) лежит ПОД точечными
      // звёздами (−97): туман галактики + отдельные яркие звёзды сверху
      const milkyHiQ = updateMilkyDome(this.scene, this.camera.position, nk, this.weather.cloudK)
      w.milky.visible = nk > 0.02 && !milkyHiQ
      if (w.milky.visible) {
        w.milky.position.copy(this.camera.position)
        w.milkyMat.opacity = 0.8 * nk
      }
      // ---- v78 «СИЯНИЕ»: северное сияние, метеоры, светлячки ----
      // занавеси-дуги над СЕВЕРНЫМ горизонтом: глухая ночь + ЧИСТОЕ
      // небо (облака 0.55 уже режут наполовину, гроза — закрывает);
      // «дышат» дрейфом offset'ов двух дуг и лёгким покачиванием
      const aK = auroraKAt(this._dayP) * Math.max(0, 1 - 1.6 * this.weather.cloudK)
      w.aurora.visible = aK > 0.03
      if (w.aurora.visible) {
        w.aurora.position.copy(this.camera.position)
        for (const m of w.auroraMats) m.opacity = (m.userData.base as number) * aK
        w.auroraTexs[0].offset.x = this.matchTime * 0.0016
        w.auroraTexs[1].offset.x = 0.4 - this.matchTime * 0.0011
        // лёгкое покачивание ±3° (занавеси висят над СЕВЕРОМ —
        // вращать их по всему небу было ошибкой v78-драфта: дуги
        // уезжали из кадра, а края читались как «шов купола»)
        w.aurora.rotation.y = 0.05 * Math.sin(this.matchTime * 0.013)
      }
      // метеоры: раз в 5-14 с по чистому ночному небу
      this.meteorTimer -= dt
      if (nk > 0.55 && this.weather.cloudK < 0.45 && this.meteorTimer <= 0) {
        this.spawnMeteor()
        this.meteorTimer = 5 + this.rand() * 9
      }
      for (const mv of w.meteorPool) {
        if (!mv.mesh.visible) continue
        mv.t += dt / mv.life
        if (mv.t >= 1) { mv.mesh.visible = false; mv.mat.opacity = 0; continue }
        const tt = Math.min(1, Math.max(0, mv.t))
        mv.mesh.position.lerpVectors(mv.start, mv.end, tt)
        mv.mat.opacity = 0.9 * Math.sin(Math.PI * tt)
      }
      // светлячки: тёплые огоньки в лугах — мерцают кластерами
      // (у каждого своя фаза/частота — толпа не мигает синхронно)
      const ffK = Math.min(1, Math.max(0, (nk - 0.55) / 0.35)) * Math.max(0, 1 - 1.3 * this.weather.cloudK)
      for (const f of w.fireflies) {
        f.pts.visible = ffK > 0.04
        if (f.pts.visible) {
          const tw = 0.5 + 0.5 * Math.sin(this.matchTime * f.speed + f.phase)
          f.mat.opacity = ffK * (0.38 + 0.62 * tw)
        }
      }
      // луна: вечерняя — поднимается на ЗАПАДЕ, следует за камерой.
      // v245 «ЗВЁЗДЫ И ЛУНА» + v247: если сфера NASA с запечённой картой
      // (ближняя сторона к камере) готова — рисуем ЕЁ, прежний диск
      // v33 остаётся фолбэком до загрузки/при ошибке. cloudK: в
      // снегопад луна «в молоке» (×0.45), но не пропадает
      const moonNASA = updateMoonHiQ(this.scene, this.camera.position, day.moonDir, nk, this.weather.cloudK)
      w.moonGroup.visible = nk > 0.02 && !moonNASA
      if (w.moonGroup.visible) {
        w.moonGroup.position.copy(this.camera.position).addScaledVector(day.moonDir, 1250)
        w.moonGroup.lookAt(this.camera.position)
        for (const mm of w.moonMats) {
          mm.opacity = (mm.userData.baseOpacity as number) * nk
        }
      }
      // уличные фонари: стекло разгорается тёплым «натриевым»
      // (днём — как было, палитра от базового emissive) + пятно
      // света на земле под каждой головкой (аддитив, 1 draw call)
      for (const lm of w.lampGlowMats) {
        lm.emissive.copy(this._lampDay).lerp(this._lampNight, nk)
      }
      // v256 «ЯРЧЕ ФОНАРИ» (репорт юзера): пятно «натрия» 0.24→0.42
      // (аддитив на земле — читается улица, а не точки света),
      // ночная эмиссия ярче и белее-теплее (0xffb45c → 0xffc878)
      w.lampPoolMat.opacity = 0.42 * nk
      // маяк «РУМБ»: лучи ярче в темноте
      for (const bm of w.beaconMats) bm.opacity = 0.16 + 0.18 * nk
      // v33: боты в темноте видят хуже (×0.45 в полной ночи,
      // как в тумане); СМЕНЫ погоды теперь учитываются каждый
      // кадр (раньше detectMul ставился один раз на старте)
      // v76: и туман ПЛАВНЫЙ — видимость × (1 − 0.55·fogK)
      this.bots.detectMul = this.weather.visibilityK * nightVisionMul(nk)
      // включённый фонарик демаскирует игрока (×1.55);
      // v256 «ФАРЫ»: включённые фары — ×1.5 (широкий пучок выдаёт
      // слабее узкого искателя, но заметно); берём максимум с остальным
      // v35: фара-искатель «БАРСА» — ещё хуже (×1.75, берём максимум);
      // v36 «КАРАУЛ»: очередь «УТЁСА» — вспышки 12.7 мм на позиции
      // (×1.6 на 3 с после последнего выстрела, день/ночь без разницы)
      const nk0 = this._dayState.nightK
      // v52 БАГФИКС «ФАНТОМНЫЙ ФОНАРЬ»: в видимость ботов шёл ФЛАГ
      // (this.flashlight), а луч гасился за рулём/в канатке (и в
      // «руках» удочки/дрезины — driving переиспользуется) — рыбак
      // НОЧЬЮ на пирсе получал ×1.55 демаскировку за невидимый свет.
      // Теперь видимость считает ВЕЩЕСТВЕННЫЙ луч (тот же гейт)
      const flashOn = this.flashlight
        && this.player.state !== 'dead'
        && !this.player.driving
        && !(this.cable?.riding ?? false)
      this.bots.playerVisMul = Math.max(
        flashVisMul(nk0, flashOn),
        spotVisMul(nk0, this.spotSearchOn),
        this.turretGlowT > 0 ? TURRET.visMul : 1,
      )
    }

    // v33 «НОЧНАЯ СМЕНА»: ФОНАРИК — конус света от камеры
    // (свет и цель предсозданы; за рулём/в канатке — гасим).
    // 1000 кд — физический спад (decay 2): горячее пятно вблизи
    if (this.flashSpot && this.flashTarget) {
      const on = this.flashlight
        && this.player.state !== 'dead'
        && !this.player.driving
        && !(this.cable?.riding ?? false)
      this.flashSpot.intensity = on ? 1000 : 0
      if (on) {
        this.camera.getWorldDirection(this._flashDir)
        this.flashSpot.position.copy(this.camera.position).addScaledVector(this._flashDir, 0.35)
        this.flashTarget.position.copy(this.camera.position).addScaledVector(this._flashDir, 40)
      }
    }

    // ---- v38 «СОВА»: ПНВ — батарея и экспозиция рендера ----
    {
      const inv = this.player.inv
      // смерть/конец — прибор гаснет сам (гул тоже)
      if (this.nvOn && this.player.state === 'dead') {
        this.nvOn = false
        audio.stopNVHum()
      }
      // батарея: ест только включённый прибор; села — сам выключился
      if (this.nvOn) {
        inv.pnvCharge = Math.max(0, inv.pnvCharge - dt)
        if (inv.pnvCharge <= 0) {
          this.nvOn = false
          audio.stopNVHum()
          audio.nvDead()
        } else if (inv.pnvCharge <= NV.lowBeep) {
          this.nvBeepT -= dt
          if (this.nvBeepT <= 0) {
            this.nvBeepT = 4
            audio.nvLowBeep()
          }
        }
      }
      // экспозиция: растёт с темнотой — днём усиливать нечего
      // (картинка просто зеленеет от плёнки HUD), в подземном ходе
      // темно и днём — там ПНВ работает (беглецам на заметку)
      const darkK = nvDarkK(
        this._dayState.nightK,
        inTunnelVoid(this.player.pos.x, this.player.pos.y, this.player.pos.z),
      )
      const mul = this.nvOn ? nvExposureMul(darkK) : 1
      if (this.settings.quality !== 'low') {
        // ACES-пайплайн: поднимаем экспозицию целиком (как «прокачанное зрение»)
        this.renderer.toneMappingExposure = this.exposureBase * mul
      } else if (mul > 1) {
        // low: тонмаппинга нет — усиливаем ambient (переназначается
        // каждый кадр выше, так что умножение не накапливается)
        this.ambientLight.intensity *= mul
      }
    }

    // v35 «ИСКАТЕЛЬ»: ФАРА-ПРОЖЕКТОР «БАРСА» — конус с крыши кабины
    // ============================================================
    // v258: фары/аварийки v256 СНЯТЫ по репорту юзера («жутко»);
    // фара-искатель «БАРСА» (ниже) не тронута

    // (1600 кд, 190 м, шире фонарика), смотрит куда водитель вертит
    // головой (yaw/pitch игрока — камера). Днём — декоративная
    // головка на стойке. Демаскирует ×1.75 — свет виден ботам.
    {
      const drv = this.player.driving ? this.vehicles.current() : null
      const isPickup = !!drv && drv.kind === 'pickup' && !drv.destroyed
      const nk = this._dayState.nightK
      const on = isPickup && this.player.state !== 'dead' && nk > 0.22
      this.spotSearchOn = on
      if (on && !this.spotSpot) {
        // ленивое создание (как фонарик v33): в физическом режиме
        // intensity в канделах — 1600 кд: пятно на 40 м и размытый
        // конус до 190 м (фонарик — 1000 кд / 62 м)
        this.spotSpot = new THREE.SpotLight(0xffedc0, 0, 190, 0.42, 0.55, 2)
        this.spotTarget = new THREE.Object3D()
        this.scene.add(this.spotSpot, this.spotTarget)
        this.spotSpot.target = this.spotTarget
        this.spotSpot.castShadow = false
      }
      if (this.spotSpot && this.spotTarget) {
        this.spotSpot.intensity = on ? 1600 : 0
        if (on && drv) {
          // источник — головка искателя на крыше (мировые координаты)
          const head = drv.spotMesh ?? drv.mesh
          head.getWorldPosition(this._spotPos)
          this.spotSpot.position.copy(this._spotPos)
          this.camera.getWorldDirection(this._spotDir)
          this.spotTarget.position.copy(this._spotPos).addScaledVector(this._spotDir, 55)
        }
      }
    }

    // ---- атмосферное: палитра неба по времени суток; фронты
    // затемняют небо ПЛАВНО (ливень ×0.55 — как было в «дожде» v15,
    // морось — чуть-чуть; туман — молочный низ) ----
    const rainTop = 1 - 0.45 * wres.rain
    this.world.skyUniforms.topColor.value.copy(day.top).multiplyScalar(rainTop)
    this.world.skyUniforms.bottomColor.value.copy(day.bot).multiplyScalar(rainTop)
    // v262 «БУРЯ»: ЗИМОЙ сильный снег застилает ВЕСЬ купол — не только
    // горизонт (bottomColor красится ниже в whiteout-блоке): в бурю
    // верх неба тоже уходит в молоко, солнце/лазурь не проглядывают
    // (VLM-пруф v262: «небо ясное при мгле» — небо и снег должны
    // стать единым белым хаосом)
    if (this.winterMode) {
      const overcast = this.weather.snowK * (0.4 + 0.6 * this.weather.snowK)
      this.world.skyUniforms.topColor.value.lerp(this._milkColor, Math.min(1, 0.75 * overcast))
    }
    // v185 «ЖИВОЕ НЕБО»: юниформы динамики купола — солнце/гало
    // ездят по небу, цвета ходят палитрой daycycle, циррус дрейфует
    // ветром и редеет с облачностью фронта (вата перекрывает его)
    {
      const su = this.world.skyUniforms
      su.uSunDir.value.copy(day.sunRawDir)
      su.uSunCol.value.copy(day.sun).multiplyScalar(0.35 + 0.65 * day.sunI)
      su.uNightK.value = day.nightK
      su.uCloudK.value = this.weather.cloudK
      su.uRain.value = wres.rain
      su.uTime.value = this.matchTime
      su.uCamPos.value.copy(this.camera.position)
    }
    // v15/v76: туман высветляет низ неба в молочно-серое — теперь
    // по ПЛОТНОСТИ фронта (0.55 уже «туман», 1.0 — полное молоко)
    if (wres.fog > 0.01) {
      this.world.skyUniforms.bottomColor.value.lerp(this._milkColor, 0.75 * Math.min(1, wres.fog * 1.6))
    }
    if (this.scene.fog) (this.scene.fog as THREE.Fog).color.copy(this.world.skyUniforms.bottomColor.value)
    if (this.scene.background instanceof THREE.Color) this.scene.background.copy(this.world.skyUniforms.bottomColor.value)
    // v76: ТУМАН живёт — near/far водит фронт каждый кадр (ливень
    // придвигает к 640 м как v14, туман сжимает до 250 м как v15,
    // ясность возвращает базу по качеству). Отсечение ботов (cullDist)
    // следует за туманом — погода теперь режет и видимость ИИ
    if (this.scene.fog instanceof THREE.Fog) {
      const nearM = (1 - 0.43 * wres.rain) * (1 - 0.84 * wres.fog)
      const farM = (1 - 0.33 * wres.rain) * (1 - 0.737 * wres.fog)
      // v241 «СНЕГ ИДЁТ»: WHITEOUT — в метель дальний план
      // растворяется в белую мглу: сильный снегопад сжимает
      // видимость сильнее ливня (до 45%), небо светлеет к молоку.
      // v262 «БУРЯ» (репорт: «буря очень очень сильная»): при
      // snowK > 0.88 и мгле фронта (fogK) — ШТОРМОВОЙ whiteout:
      // дальний план до ~35%, ближний вплотную (настоящий буран,
      // где не видно вытянутой руки); иначе как v241
      const blizzard = this.winterMode && this.weather.snowK > 0.88
      const whiteK = this.winterMode
        ? this.weather.snowK * (0.35 + 0.65 * this.weather.snowK)
          + (blizzard ? 0.28 + 0.25 * this.weather.fogK : 0)
        : 0
      const nearMul = blizzard ? 0.85 : 0.62
      const farMul = blizzard ? 0.75 : 0.55
      // clamp whiteK ≤ 1.06: в полную бурю остаётся ПОЛОСКА видимости
      // (far ~50-80 м — силуэты домов видны, стрелять можно); без
      // clamp'а множитель уходил в минус (fog.far −12 — мир слеп)
      const wk = Math.min(1.06, whiteK)
      this.scene.fog.near = this._fogBaseNear * nearM * Math.max(0.04, 1 - nearMul * wk)
      this.scene.fog.far = this._fogBaseFar * farM * Math.max(0.09, 1 - farMul * wk)
      if (whiteK > 0.01) {
        // v262: в бурю — почти чистое «молоко» (clamp 1: lerp не любит >1)
        this.world.skyUniforms.bottomColor.value.lerp(this._milkColor, Math.min(1, 0.55 * whiteK))
        this.scene.fog.color.copy(this.world.skyUniforms.bottomColor.value)
        if (this.scene.background instanceof THREE.Color) this.scene.background.copy(this.world.skyUniforms.bottomColor.value)
      }
      // v292 ОПТ-5: cap на low и в живом тумане (см. старт матча)
      this.bots.cullDist = Math.min(this.scene.fog.far * 0.95,
        this.settings.quality === 'low' ? 350 : Infinity)
    }
    // v29: вода у горизонта отражает текущее небо (днём синева,
    // на закате — медь)
    this.world.waterUniforms.uSkyTint.value.copy(day.waterTint)

    // ---- HUD ----
    this.hitMarkerT = Math.max(0, this.hitMarkerT - dt)
    for (let i = this.damageDirs.length - 1; i >= 0; i--) {
      this.damageDirs[i].t -= dt * 0.5
      if (this.damageDirs[i].t <= 0) this.damageDirs.splice(i, 1)
    }
    this.hudTimer -= dt
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.1
      // v208: телеметрия — берем прошлый кадр (рендер уже был):
      // updateMs = чистая логика/физика, renderMs = GPU-проходы
      const w = (window as unknown as { __perf?: Record<string, number> })
      const r = this.renderer.info.render
      w.__perf = {
        updateMs: Math.round(this.__lastUpdateMs),
        renderMs: Math.round(this.__lastRenderMs),
        drawCalls: r.calls,
        tris: r.triangles,
      }
      this.callbacks.onHUD?.(this.hudState())
      this.callbacks.onLootPrompt?.(this.interactLabel())
    }

    if (!this.debugSkipRender && !this.contextLost) {
      // v84: тени солнца — ЧЕРЕЗ КАДР (дешевле вдвое, глазу незаметно):
      // карта остаётся в текстуре, перерисовывается каждые 2-й кадр
      // v96 «ГЛЮК БОТОВ В САМОЛЁТЕ НА „ВЫСОКИХ“» (репорт игрока:
      // в салоне боты «глючат» только на высоких; быстрая и ультра
      // чисто): в фазе plane КАМЕРА летит с бортом ~52 м/с, фрустум
      // теней снапается по её позиции каждый кадр, а карта теней
      // обновлялась ЧЕРЕЗ КАДР (экономия v84) — боты салона
      // освещались по УСТАРЕВШЕЙ карте: тень/затенение дрожит.
      // На ultra тексель карты 4к — дрожь незаметна; на fast теней
      // нет вовсе; на high (2к) — видно. ФИКС: пока камера в
      // самолёте (до прыжка) — карта теней каждый кадр
      if (this.phase === 'plane' && !this.planeJumped) {
        this.sunLight.shadow.needsUpdate = true
      } else {
        this._shadowTick ^= 1
        this.sunLight.shadow.needsUpdate = this._shadowTick === 0
      }
      // v61 «ПУСК»: без контекста НЕ рендерим (молчаливые ошибки
      // three-джи и «вечная пауза»); RAF живёт — при восстановлении
      // картинка вернётся сама
      // v83 «ПРОСВЕЧИВАЮТСЯ СКВОЗЬ СТЕНЫ»: вьюмодель — ОТДЕЛЬНЫМ
      // проходом поверх мира (глубина очищена) — приём настоящих
      // шутеров (CS/PUBG): ствол/руки никогда не клипаются в стены,
      // к которым игрок подошёл вплотную, и не режутся near-plane.
      // Мир рисуется без вьюмодели; затем вьюмодель на СЛОЕ 1.
      // Солнце в этом проходе не собирается (слой 0) — значит, без
      // двойного рендера теней; свет вьюмодели — полусфера + vmFill
      const vm = this.player.viewModel
      const vmWas = vm.visible
      if (vmWas) vm.visible = false
      // v291 «РЕЖИССЁРСКАЯ КАМЕРА»: кат-сцена победы перекрывает все
      // обычные планы — её camera-план применяется ПОСЛЕДНИМ, перед
      // самым рендером (жёстко приклеённая к вертолёту камера, обгон
      // бегуна, правый бок, провожание взлёта). Вьюмодель скрыта
      if (this.victoryScene?.active) {
        const c = this.victoryScene.cam
        this.camera.position.set(c.x, c.y, c.z)
        this.camera.lookAt(c.tx, c.ty, c.tz)
        if (vm.visible) vm.visible = false
      }
      this.renderer.info.reset()   // один сброс на кадр — дальше копится
      // v156 «ТИМЛАПС»: отладочный прогон без GPU-проходов — логика
      // живёт (боты/зона/физика/погода), рендер скипается. Нужно
      // автотестам на слабых машинах: без рендера тики ускоряются
      // в разы. Снимки делаются до включения / после выключения.
      if (!this.renderOff) {
        const __r0 = performance.now()
        if (this.composer) this.composer.render(dt)
        else this.renderer.render(this.scene, this.camera)
        __renderSpan = performance.now() - __r0
      }
      if (vmWas) {
        vm.visible = true
        vm.traverse(o => { o.layers.set(1) })
        const ac = this.renderer.autoClear
        const acc = this.renderer.autoClearColor
        const acd = this.renderer.autoClearDepth
        const nearWas = this.camera.near
        // v84 КРИТ. БАГФИКС «ВИД ОТ ПЕРВОГО ЛИЦА НЕ ВИДНО»: scene.background
        // (ЦВЕТ) в three.js ставит WebGLBackground.forceClear=true — и каждый
        // renderer.render() ЗАКАЗЫВАЕТ очистку буфера ДАЖЕ при autoClear=false
        // (проверено по исходнику: `if (autoClear || forceClear) clear(autoClearColor,
        // …)`). Второй проход вьюмодели, выходит, СТИРАЛ весь мировой проход —
        // в FP оставались только ствол с руками на плоском фоне неба (жалоба
        // игрока дословно: «вид от первого лица не видно»; пиксельный A/B и VLM
        // доказали: центр кадра = чистый scene.background, мир отрисовывался
        // и стирался). Лечение: на проход слоя выключаем autoClearColor —
        // forceClear тогда чистит только глубину/стенсил, ЦВЕТ МИРА ОСТАЁТСЯ,
        // вьюмодель рисуется ПОВЕРХ (как и задумано в v83)
        this.renderer.autoClear = false
        this.renderer.autoClearColor = false
        this.renderer.autoClearDepth = false
        this.renderer.setRenderTarget(null)
        this.renderer.clearDepth()
        // v84 «ФПС ПАДАЕТ»: тени НЕ пересобираются во втором проходе —
        // вьюмодель не принимает тени (receiveShadow=false у всех её
        // мешей), а карта теней ПОЛНОСТЬЮ пересчитывалась заново в
        // каждом renderer.render() — живой замер: 780 из 862 мс кадра
        // уходило именно на теневые проходы (2× по одному на вызов).
        // Выключаем autoUpdate на время прохода — экономия ≈ половины
        // всей цены рендера; мировой проход тени собирает как раньше
        const shadowAutoWas = this.renderer.shadowMap.autoUpdate
        this.renderer.shadowMap.autoUpdate = false
        // v83: near-плоскость вплотную (приклад РПК в ADS доходит до
        // 6 см от глаз — не режется проекцией); после прохода вернуть
        this.camera.near = 0.01
        this.camera.updateProjectionMatrix()
        this.camera.layers.set(1)
        this.renderer.render(this.scene, this.camera)
        this.camera.layers.set(0)
        this.camera.near = nearWas
        this.camera.updateProjectionMatrix()
        this.renderer.autoClear = ac
        this.renderer.autoClearColor = acc
        this.renderer.autoClearDepth = acd
        this.renderer.shadowMap.autoUpdate = shadowAutoWas
      }
      // v208: конец кадра — фиксируем длительности логики и рендера
      // прошлого кадра: updateMs тратится в CPU (JS-нить), renderMs —
      // в GPU-проходах (включая теневые и вьюмодель)
      this.__lastUpdateMs = Math.max(0, performance.now() - __t0 - __renderSpan)
      this.__lastRenderMs = __renderSpan
    }
    return true
  }

  hudState(): HUDState {
    const w = this.player.activeWeapon()
    const eff = this.player.effectiveStats()
    const drv = this.vehicles.current()
    // v12 «ЗОНА НА КОМПАСЕ»: азимут на центр зоны относительно взгляда
    // v75 «СВОБОДНЫЙ МИР»: зоны нет — ромб компаса скрыт (null)
    const lookX = -Math.sin(this.player.yaw), lookZ = -Math.cos(this.player.yaw)
    const zvx = this.zone.center.x - this.player.pos.x
    const zvz = this.zone.center.y - this.player.pos.z
    const zvl = Math.hypot(zvx, zvz) || 1
    const zoneRel: number | null = this.freeMode ? null : Math.atan2(
      (lookX * zvz - lookZ * zvx) / zvl,
      (lookX * zvx + lookZ * zvz) / zvl,
    )
    // v18 «БАРРАЖ»: азимут на красную зону для компаса
    let redRel: number | null = null
    if (this.zone.redActive) {
      const rvx = this.zone.redCenter.x - this.player.pos.x
      const rvz = this.zone.redCenter.y - this.player.pos.z
      const rvl = Math.hypot(rvx, rvz) || 1
      redRel = Math.atan2(
        (lookX * rvz - lookZ * rvx) / rvl,
        (lookX * rvx + lookZ * rvz) / rvl,
      )
    }
    // v12: динамический прицел — текущий разброс с учётом стойки/движения
    const stanceMul = this.player.prone ? 0.5 : this.player.crouched ? 0.75 : 1
    let spreadNow = w.spread * eff.spreadMul * stanceMul
      * (this.player.ads ? 0.35 : 1)
      * (1 + this.player.moveBlend * 0.9)
      * (this.player.sprinting ? 1.8 : 1)
    // v55 БАГФИКС «прицел турели врал»: за «УТЁСОМ» перекрестие считало
    // разброс активного оружия (КАР-98 — узкое) вместо ствола турели
    // (spreadBase + нагрев) — HUD обещал точность, которой нет
    if (this.player.manning && this.mannedTurret) {
      spreadNow = TURRET.spreadBase + this.mannedTurret.heat * TURRET.spreadHeat
    }
    // v9 «НАВИГАТОР»: где сейчас игрок — мост, шхера, ближайшая локация и дистанция
    let place = ''
    if (this.player.state !== 'plane') {
      // v10: на мосту — имя моста («КАМЕНСКИЙ МОСТ»)
      // v59 БАГФИКС «пловец „на мосту“»: чисто 2D-проверка bridgeAt
      // вешала имя моста каждому, кто ПЛЫЛ/ГРЕБ ПОД пролётом — теперь
      // мост «наш», только если мы у самой палубы (±2.5 м — класс
      // высотно-слепых проверок v57)
      const brRaw = bridgeAt(this.player.pos.x, this.player.pos.z)
      const br = brRaw && Math.abs(this.player.pos.y - bridgeDeckY(brRaw, this.player.pos.x, this.player.pos.z)) < 2.5 ? brRaw : null
      // v48 «ВОЛНА»: на шхере — её имя (островки малы для TOWNS_LAYOUT,
      // но игрок обязан видеть «ШХЕРА «БЕЛЯК»», а не «КАМЕНКА · 190 м»)
      let isl = ''
      for (const i of ISLETS) {
        if (Math.hypot(this.player.pos.x - i.x, this.player.pos.z - i.z) < i.r + 10) { isl = i.name; break }
      }
      if (br) {
        place = br.name
      } else if (isl) {
        place = isl
      } else {
        let bestD = Infinity
        let bestName = ''
        let bestR = 0
        for (const t of TOWNS_LAYOUT) {
          // v54: навигатор — по «своему» центру локации, если он
          // разошся с layout-центром флаттена (санаторий: пирс и
          // южный променад показывали «· ~104 м» ВНУТРИ локации)
          const nx = t.navX ?? t.x
          const nz = t.navZ ?? t.z
          const d = Math.hypot(this.player.pos.x - nx, this.player.pos.z - nz)
          if (d < bestD) { bestD = d; bestName = t.name; bestR = t.navR ?? t.radius }
        }
        place = bestD < bestR ? bestName : `${bestName} · ${Math.round(bestD)} м`
      }
    }
    return {
      hp: Math.max(0, Math.round(this.player.hp)),
      boost: Math.round(this.player.boost),
      // v270 «ОТДЫХ У КОСТРА»: активен, когда игрок стоит в зоне живого
      // костра и не в бою (см. update): HUD показывает тёплую плашку,
      // игрок понимает, что HP капает
      campfireRest: this.campfireResting && this.player.hp < 100,
      ammoMag: this.player.ammoInMag,
      ammoReserve: this.player.ammoReserve,
      weaponName: w.name,
      weaponCls: w.cls,
      alive: this.bots.aliveCount() + (this.player.state === 'dead' ? 0 : 1),
      kills: this.player.stats.kills,
      zoneLabel: this.winterMode ? 'ЗИМА' : this.freeMode ? 'СВОБОДНЫЙ МИР' : this.zone.label(),
      // v75 «СВОБОДНЫЙ МИР»: плачка режима вместо «N В ЖИВЫХ»
      freeMode: this.freeMode,
      winterMode: this.winterMode,
      // v239 «ЗИМА»: плашка «ЗИМА · −N °C» (мороз усиляется ночью,
      // ослабевает в оттепель-метель)
      winter: this.winterMode,
      tempC: this.winterMode ? winterTempC(this._dayState.nightK, this.weather.cloudK, this.weather.snowK) : 0,
      state: this.player.state,
      reloading: this.player.reloadTimer > 0,
      healing: this.player.healTimer > 0,
      healProgress: this.player.healItemId ? 1 - this.player.healTimer / (HEALS[this.player.healItemId]?.useTime ?? 1) : 0,
      vestLevel: this.player.inv.vestLevel,
      helmetLevel: this.player.inv.helmetLevel,
      grenades: this.player.inv.grenades,
      // v37 «ЗАПАДНЯ»: мины в рюкзаке + поставленные (HUD/карта)
      mines: this.player.inv.mines,
      minesActive: this.mines.length,
      planePrompt: this.phase === 'plane' && !this.planeJumped,
      introTitle: this.introTitle,
      // v58 «ДЕСАНТ»: панель парашютиста — высота над ОПОРОЙ
      // (крыша/палуба/рельеф/вода — floorHeight честнее рельефа),
      // вертикальная и горизонтальная скорость, фаза купола
      altitude: Math.round(this.player.agl()),
      vspeed: +this.player.vspeed().toFixed(1),
      hspeed: +this.player.hspeed().toFixed(1),
      chutePhase: this.player.chutePhase,
      flareReady: this.player.state === 'parachute'
        && this.player.chutePhase === 'flying'
        // v59: порог подсказки 8 → 10 м — синхронно с окном ввода
        // [ПРОБЕЛ] в GameShell (<=10): раньше в полосе 8–10 м фларе
        // СРАБАТЫВАЛ молча, без подсказки — приученные ждать игроки
        // пропускали окно (купол 5 м/с съедает 2 м за 0.4 с)
        && this.player.agl() <= 10,
      hitMarker: this.hitMarkerT,
      hitDmg: this.hitMarkerT > 0 ? this.hitDmgVal : 0,
      hitKill: this.hitKillFlag && this.hitMarkerT > 0,
      damageDirs: [...this.damageDirs],
      scoped: !!(eff.scope && w.cls !== 'binocular' && this.player.ads && this.player.state === 'ground' && !this.player.driving && !this.player.manning),
      // v25 «ЗЕНИТ»: сетка бинокля (два круга + дальномер) вместо снайперской
      // v55 БАГФИКС «оптика за турелью»: scoped/binoc не гейтились на
      // manning — за «УТЁСОМ» ПКМ рисовала снайперскую «трубу» активного
      // оружия (мил-доты на 4-6×) при реальном зуме турели ×1.15
      binoc: !!(w.cls === 'binocular' && this.player.ads && this.player.state === 'ground' && !this.player.driving && !this.player.freeLook && !this.player.manning),
      yaw: this.player.yaw,
      driving: this.player.driving,
      speedKmh: drv ? Math.abs(Math.round(drv.speed * 3.6)) : 0,
      vehicleHp: drv ? Math.max(0, Math.round(drv.hp / drv.maxHp * 100)) : 0,
      vehicleName: drv ? (drv.kind === 'jeep' ? 'ДЖИП «ТАЙГА»' : drv.kind === 'boat' ? 'КАТЕР «СТРИЖ»' : drv.kind === 'rowboat' ? 'ВЁСЕЛЬНАЯ ЛОДКА' : drv.kind === 'moto' ? 'МОТОЦИКЛ «ВЕПРЬ»' : drv.kind === 'truck' ? 'САМОСВАЛ «БЕГЕМОТ»' : drv.kind === 'pickup' ? 'ПИКАП «БАРС»' : drv.kind === 'bike' ? 'ВЕЛОСИПЕД «СТРЕЛА»' : drv.kind === 'sled' ? 'САНКИ «ЛД-1»' : drv.kind === 'snowmobile' ? 'СНЕГОХОД «ПОЛЯРНИК»' : drv.kind === 'apc' ? 'БТР-80 «КОРЫТО»' : 'БАГГИ «ШИЛО»') : '',
      // v242 «ПРИВОД»: схема привода для панели машины (бейдж 4×4/ЗП/—)
      vehicleDrive: drv ? (drv.kind === 'jeep' || drv.kind === 'pickup' ? '4×4' : drv.kind === 'buggy' || drv.kind === 'truck' || drv.kind === 'moto' || drv.kind === 'bike' ? 'ЗП' : '') : '',
      // v178 «ТОПЛИВО»/«КПП»: бак и передача для панели машины
      vehicleFuel: drv ? Math.round(drv.fuel) : 0,
      vehicleFuelMax: drv ? drv.fuelMax : 0,
      vehicleGear: drv ? drv.gear : 0,
      vehicleSpot: this.spotSearchOn,
      vehicleHeadlights: false,   // v258: фары сняты
      vehicleHazard: false,       // v258: аварийки сняты
      fps: Math.round(this.fpsAvg),
      renderPct: Math.round(this.renderScale * 100),
      gpuInfo: this.gpuInfo,
      // v260 «ЖЕЛЕЗО»: вердикт из gpudetect (стартовый детект адаптера)
      hwVerdict: ((globalThis as unknown as { __SR_GPU_INFO?: { hwVerdict?: string } }).__SR_GPU_INFO?.hwVerdict) || 'неизвестно',
      // v260 «ЖЕЛЕЗО»: узкое место кадра — куда уходят миллисекунды.
      // renderMs — GPU-проход (видеокарта), updateMs — логика (процессор).
      // Порог ×1.25: если GPU-часть вполовину длиннее — видеокарта
      // не вытягивает (снизить качество); наоборот — процессор (боты/
      // физика; помочь может только упрощение логики)
      bottleneck: (() => {
        const u = this.__lastUpdateMs, r = this.__lastRenderMs
        if (r > u * 1.25) return 'gpu'
        if (u > r * 1.25) return 'cpu'
        return 'balanced'
      })(),
      /** v212 «ОТЧЁТ-ПРУФ»: ms-раскладка кадра для HUD (title):
       *  updateMs=CPU-логика + renderMs=GPU-проход. Юзер шлёт скрин —
       *  видно, КУДА уходят 90мс при 10 FPS */
      frameMs: `${Math.round(this.__lastUpdateMs)}+${Math.round(this.__lastRenderMs)}мс`,
      drawCalls: this.renderer.info.render.calls,
      tris: this.renderer.info.render.triangles,
      // v265: дорогой traverse нельзя каждый кадр — считаем раз в 2 с
      liveMeshes: (() => {
        const now = performance.now()
        if (this.__liveMeshesAt && now - this.__liveMeshesAt < 2000) return this.__liveMeshes ?? 0
        this.__liveMeshesAt = now
        let n = 0
        this.scene.traverse(o => { if ((o as THREE.Mesh).isMesh && o.matrixAutoUpdate) n++ })
        this.__liveMeshes = n
        // v293 «КТО РИСУЕТ»: для каждой верхнеуровневой группы сцены —
        // сколько её мешей видно И попадает в кадр камеры (frustum).
        // InstancedMesh = 1 вызов. Даёт оценку вызовов по системам
        // (машины/боты/мир/природа/лут...) без ручного поиска
        try {
          const fr = new THREE.Frustum()
          fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(
            this.camera.projectionMatrix, this.camera.matrixWorldInverse))
          const rows: { name: string; n: number }[] = []
          const walk = (o: THREE.Object3D): number => {
            if (!o.visible) return 0
            let k = 0
            const m = o as THREE.Mesh
            if (m.isMesh && fr.intersectsObject(m)) k++
            for (const c of o.children) k += walk(c)
            return k
          }
          this.scene.children.forEach((top, i) => {
            const cnt = walk(top)
            if (!cnt) return
            let sample = ''
            top.traverse(o => { if (!sample && (o as THREE.Mesh).isMesh && o.name) sample = o.name })
            rows.push({ name: top.name || `#${i}${sample ? ' ' + sample : ''}`, n: cnt })
          })
          rows.sort((a, b) => b.n - a.n)
          this.__drawBy = rows.slice(0, 8)
        } catch { /* камера без матрицы — пропускаем */ }
        return n
      })(),
      drawBy: this.__drawBy,
      // v250 «ПРЯМОЙ ЭФИР»: полная телеметрия для большого оверлея
      updateMs: Math.round(this.__lastUpdateMs),
      renderMs: Math.round(this.__lastRenderMs),
      memGeo: this.renderer.info.memory.geometries,
      memTex: this.renderer.info.memory.textures,
      programs: this.renderer.info.programs?.length ?? 0,
      heapMb: (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
        ? Math.round((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1048576)
        : -1,
      smokes: this.player.inv.smokes,
      molotovs: this.player.inv.molotovs,
      flashes: this.player.inv.flashes,
      flashT: this.playerFlashT,
      flashPower: this.playerFlashPower,
      atts: [...(this.player.activeSlotData().att ?? [])],
      silenced: eff.silenced,
      stance: this.player.stance(),
      lean: this.player.lean,
      rain: this.weather.active,
      weatherLabel: this.weather.label(),
      dayLabel: dayPhaseLabel(this._dayP),
      fog: this.weather.foggy,
      stamina: Math.round(this.player.stamina),
      // v260 «ДЫХАНИЕ»: для индикатора у прицела
      breath: this.player.breathState(),
      hitSeq: this.hitSeqVal,
      nick: this.playerNick,
      spectating: this.spectating,
      spectateName: this.spectateBot?.name ?? '',
      place,
      spreadNow,
      zoneRel,
      inRed: this.zone.redActive && this.zone.inRed(this.player.pos.x, this.player.pos.z),
      redBombing: this.zone.bombing,
      redRel,
      freelook: this.player.freeLook,
      // v33 «НОЧНАЯ СМЕНА»: фонарик и глубина ночи (для HUD)
      flashOn: this.flashlight,
      // v38 «СОВА»: ночная оптика (плёнка ЭОП + панель батареи)
      nvOn: this.nvOn,
      nvCharge: this.player.inv.pnvCharge,
      nvHas: this.player.inv.pnv,
      nightK: this._dayState.nightK,
      // v34 «ПОДКОП»: игрок в подземном ходе (HUD-индикатор +
      // подсказка включить фонарик — в тоннеле темно и днём)
      tunnelIn: inTunnelVoid(this.player.pos.x, this.player.pos.y, this.player.pos.z),
      // v28 «ВЫСОТА»: панель кабины канатки (вместо спидометра)
      riding: !!this.cable?.riding,
      // v45 «ПРОКАТ»: панель аттракциона (высота — общая altitude)
      parkRide: this.player.riding
        ? (this.rides.ride?.kind === 'wheel' ? 'КОЛЕСО «ЛУЧ-22»' : 'КАРУСЕЛЬ «ЛУЧ»')
        : '',
      // v46 «МУРАВЕЙ»: панель дрезины (скорость/оставшийся путь)
      drezina: this.drezina.riding
        ? {
            speed: +Math.abs(this.drezina.speed).toFixed(1),
            toEnd: +Math.max(0, DREZ.maxS - this.drezina.sDist).toFixed(0),
          }
        : null,
      // v46 «РЫБАЛКА»: панель ужения
      fishing: (() => {
        const st = this.fishing.state()
        return { active: st.active, phase: st.phase, message: st.message, hint: st.hint }
      })(),
      // v63 «ФИЛИН»: панель оператора (null = борт в рюкзаке)
      drone: this.drone.active
        ? {
          battery: Math.max(0, this.drone.battery),
          alt: Math.max(0, Math.round(this.drone.pos.y - terrainHeight(this.drone.pos.x, this.drone.pos.z))),
          dist: Math.round(Math.hypot(this.drone.pos.x - this.player.pos.x, this.drone.pos.z - this.player.pos.z)),
          marks: this.drone.marks.length,
          out: this.drone.outOfRange,
        }
        : null,
      droneHas: this.player.inv.drones,
      droneCharge: this.player.inv.droneCharge,
      tirHits: this.tir.hitsTotal,
      // v51 «ИКАР»: панель пилота дельтаплана
      trike: this.trike.riding
        ? {
          speed: Math.round(this.trike.vSpeed * 3.6),
          alt: Math.max(0, Math.round(this.trike.alt - terrainHeight(this.trike.pos.x, this.trike.pos.z))),
          gas: this.trike.gasPct,
          airborne: this.trike.isAirborne,
        }
        : null,
      // v252 «Ми-8»: панель пилота вертолёта
      heli: this.heli.riding
        ? {
          speed: Math.round(this.heli.vSpeed * 3.6),
          alt: Math.max(0, Math.round(this.heli.alt - terrainHeight(this.heli.pos.x, this.heli.pos.z))),
          gas: this.heli.gasPct,
          airborne: this.heli.isAirborne,
        }
        : null,
      // v52 «СТРЕЛА»/v67 «СЕТЬ»: панель зиплайна — имя линии,
      // скорость/до финиша + длина для полосы прогресса
      zipline: this.zipline.riding
        ? {
          speed: Math.round(this.zipline.speed * 3.6),
          toEnd: Math.round(this.zipline.toEnd),
          name: this.zipline.lineName,
          len: Math.round(this.zipline.lineLen),
        }
        : null,
      cableAlt: (() => {
        const cab = this.cable?.riding as unknown as { d: number } | null | undefined
        if (!cab) return 0
        const ux = (CABLECAR.bx - CABLECAR.ax) / CABLE_LEN
        const uz = (CABLECAR.bz - CABLECAR.az) / CABLE_LEN
        return Math.max(0, Math.round(cableRopeY(cab.d) - CABLECAR.cabDrop
          - terrainHeight(CABLECAR.ax + ux * cab.d, CABLECAR.az + uz * cab.d)))
      })(),
      cableLeft: (() => {
        const cab = this.cable?.riding as unknown as { d: number } | null | undefined
        return cab ? Math.round(CABLE_LEN - cab.d) : 0
      })(),
      // ---- v36 «КАРАУЛ»: панель станкового «УТЁСА» ----
      turret: this.player.manning,
      turretBelt: this.mannedTurret ? this.mannedTurret.belt : 0,
      turretHeat: this.mannedTurret ? this.mannedTurret.heat : 0,
      turretLocked: this.mannedTurret ? this.mannedTurret.locked : false,
      turretReload: this.mannedTurret ? Math.max(0, this.mannedTurret.reloadT) : 0,
    }
  }

  isDisposed(): boolean { return this.disposed }

  dispose() {
    this.disposed = true
    window.removeEventListener('resize', this.onResize)
    // v61 «ПУСК»: слушатели потери контекста снимаем (иначе — утечка
    // на каждый матч + события могли прийти к «мертворождённому» экз.)
    if (this.canvasEl) {
      this.canvasEl.removeEventListener('webglcontextlost', this.onCtxLost)
      this.canvasEl.removeEventListener('webglcontextrestored', this.onCtxRestored)
      this.canvasEl = null
    }
    // v51: IBL-кубмап — см. комментарий у PMREMGenerator (не плыл
    // через pmrem.dispose())
    if (this.envRT) { this.envRT.dispose(); this.envRT = null; this.scene.environment = null }
    // v185: HDRI больше не на куполе (живое небо), панораму держит
    // только PMREM — освобождена выше
    audio.stopAmbient()
    audio.stopRain()
    // v14: отложенные звуки (победа/смерть/перезарядка) не играют в меню
    audio.stopMatchSounds()
    audio.stopNVHum() // v38 «СОВА»: гул ЭОП не должен пережить матч
    this.vehicles.dispose()
    this.cable.dispose()
    // v269: костёр — свет/спрайты/дым снять и dispose
    this.campfire.dispose()
    // v54: фауна/птицы/бабочки — полный диспоуз (материалы систем
    // никто не освобождал: +~42 материала в GPU на каждый матч)
    this.fauna.dispose()
    this.birds.dispose()
    this.butterflies.dispose()
    // v54 «ВЫМПЕЛ»: факел/качки живут в scene (не staticRoot) —
    // геометрию снимет traverse ниже, а вот уникальные материалы
    // пламени и PointLight надо освободить явно
    {
      const oa = this.world.oilAnim
      if (oa) {
        this.scene.remove(oa.flame)
        oa.flame.traverse(o => {
          const mesh = o as THREE.Mesh
          const mm = mesh.material as THREE.Material | undefined
          mm?.dispose?.()
        })
        oa.light.dispose?.()
        for (const j of oa.jacks) { this.scene.remove(j.beam, j.crank) }
        oa.jacks.length = 0
      }
    }
    // v46: дрезина + удочки
    this.drezina.dispose()
    this.trike.dispose()
    this.heli.dispose()
    this.fishing.dispose()
    // v52 «СТРЕЛА»: тележка троса
    this.zipline.dispose()
    // v63 «ФИЛИН»: борт и метки
    this.drone.dispose()
    // v45: павильон ТИРа (утки/прилавок/коллайдер прилавка)
    this.tir.dispose()
    this.barrels.dispose(this.scene)
    this.bots.dispose()
    this.effects.dispose()
    this.weather.dispose(this.scene)
    // v239 «ЗИМА»: следы/снегопад — в утиль, снег с материалов снят
    // (кит солдата, прототипы машин и природы — синглтоны и живут
    // дольше партии), флаг режима погашен
    this.snowTracks?.dispose()
    this.snowTracks = null
    this.snowfall?.dispose()
    this.snowfall = null
    // v240 «СВЕЖИЙ СНЕГ»: снять дым/блёстки/туман/позёмку/пар
    // и сосульки (InstancedMesh — геометрия+материал+сцена)
    this.chimneySmoke?.dispose()
    this.chimneySmoke = null
    this.snowGlints?.dispose()
    this.snowGlints = null
    this.iceFog?.dispose()
    this.iceFog = null
    this.snowDrift?.dispose()
    this.snowDrift = null
    this.breathSteam?.dispose()
    this.breathSteam = null
    if (this.icicles) {
      // v244: группа ячеек-InstancedMesh (геометрия и материал общие)
      this.scene.remove(this.icicles)
      this.icicles.traverse(o => {
        const im = o as THREE.InstancedMesh
        if (im.isInstancedMesh) im.dispose()
      })
      const first = this.icicles.children[0] as THREE.InstancedMesh | undefined
      first?.geometry.dispose()
      ;(first?.material as THREE.Material | undefined)?.dispose()
      this.icicles = null
    }
    // v244 «НОВОГОДНИЕ ЁЛКИ»
    this.xmasDecor?.dispose()
    this.xmasDecor = null
    // v241 «СНЕГ ИДЁТ»
    this.sunHalo?.dispose()
    this.sunHalo = null
    this.snowShed?.dispose()
    this.snowShed = null
    this.vehicleExhaust?.dispose()
    this.vehicleExhaust = null
    this.chimneyMelt?.dispose()
    this.chimneyMelt = null
    if (this.winterMode) {
      clearSnowShaders()
      setWinter(false)
    }
    this.plane?.dispose(this.scene)
    this.zone.dispose(this.scene)
    this.airdrop?.dispose(this.scene)
    this.airdrop = null
    // v37 «ЗАПАДНЯ»: мины — полный диспоуз (геометрия/материалы),
    // removeGrenade уже умеет (траверс + dispose)
    for (const m of this.mines) this.removeGrenade(m.mesh)
    this.mines.length = 0
    this.mineCd = 0
    this.throwCd = 0
    this.mineBoomCount = 0
    // v18: транспортник аирдропа + снаряды красной зоны
    this.cargoPlane?.dispose(this.scene)
    this.cargoPlane = null
    this.pendingDrop = null
    this.redShells.length = 0
    // v55: гул водопада ГЭС — стоп (петля живёт в audio-мастере)
    audio.waterfallLevel(0)
    // v23: летящие ракеты РПГ
    for (const r of this.rockets) {
      this.scene.remove(r.mesh)
      r.mesh.traverse(o => {
        const m = o as THREE.Mesh
        if (m.geometry) m.geometry.dispose()
        const mm = m.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mm)) mm.forEach(x => x.dispose())
        else if (mm) mm.dispose()
      })
    }
    this.rockets.length = 0
    // v61 «ЗАРНИЦА»: сигнальные ракеты/маяки + вызывное снабжение
    while (this.flares.length > 0) this.removeFlare(0)
    this.airdrop2?.fly.dispose(this.scene)
    this.airdrop2 = null
    this.airdrop2box?.dispose(this.scene)
    this.airdrop2box = null
    this.flareAirdropUsed = false
    // v48: материалы лута (геометрию снимает traverse ниже, а вот
    // mats/ringMats LootManager'а никто не освобождал — GPU-утечка
    // при каждой смене матча)
    this.loot.dispose()
    // v48: оставшиеся гранаты/болты — полный диспоуз (как мины),
    // traverse ниже видел геометрию, но материалы оставались
    for (const g of this.grenades) this.removeGrenade(g.mesh)
    this.grenades.length = 0
    while (this.bolts.length > 0) this.removeBolt(0)
    this.composer?.dispose()
    this.renderer.dispose()
    // v292 «УТЕЧКА ВИДЕОПАМЯТИ»: dispose() чистит программы/материалы,
    // но сам WebGL-контекст держит буферы до сборки мусора — за
    // несколько матчей набегали сотни МБ GPU-памяти (драйвер уводил
    // контекст в сброс = белый экран). Явный сброс гарантирует
    // мгновенное освобождение; новый матч получает НОВЫЙ контекст
    // (canvas пересоздаётся ключом в GameShell)
    try { this.renderer.forceContextLoss() } catch { /* контекст уже мёртв */ }
    // v272 УТЕЧКА (аудит): анимационные микшеры природы (ветер
    // деревьев/травы) не имели очистки — переживали матч и
    // продолжали обновляться по снятым со сцены клонам.
    disposeNatureMixers()
    // очистка геометрий сцены
    this.scene.traverse(obj => {
      const mesh = obj as THREE.Mesh
      if (mesh.geometry) mesh.geometry.dispose()
    })
  }
}

// ------------------------------------------------------------
// Утилиты
// ------------------------------------------------------------
const UP_NORMAL = new THREE.Vector3(0, 1, 0)

// v78 «СИЯНИЕ»: временные векторы/матрица для ориентации метеора
// (модульный уровень — без аллокаций в кадре)
const _mtA = new THREE.Vector3()
const _mtB = new THREE.Vector3()
const _mtC = new THREE.Vector3()
const _mtD = new THREE.Vector3()
const _mtM = new THREE.Matrix4()

function mulberryRandom(seed: number): () => number {
  let t = seed
  return function () {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function raySphere(origin: THREE.Vector3, dir: THREE.Vector3, center: THREE.Vector3, radius: number): number {
  const oc = center.clone().sub(origin)
  const t = oc.dot(dir)
  if (t < 0) return -1
  const d2 = oc.lengthSq() - t * t
  if (d2 > radius * radius) return -1
  const s = Math.sqrt(radius * radius - d2)
  // v54 БАГФИКС «выстрел в упор летит сквозь бота»: если начало луча
  // (глаз) ВНУТРИ хитбокса, t − s < 0 → «промах» → очередь в упор
  // (особенно присев: глаз 1.05 против центра тела 1.1) уходила в
  // стену за спиной бота. Возвращаем ДАЛЬНЮЮ точку выхода — как в
  // raySphereT тира (там исключение было с v31)
  return t - s < 0 ? t + s : t - s
}

function raycastTerrain(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { point: THREE.Vector3; dist: number } | null {
  // шаг по лучу
  const step = 2.5
  let prevY = origin.y - terrainHeight(origin.x, origin.z)
  for (let d = step; d <= maxDist; d += step) {
    const p = origin.clone().addScaledVector(dir, d)
    const dy = p.y - terrainHeight(p.x, p.z)
    // v34 «ПОДКОП»: луч в пустоте подземного хода НЕ «втыкается»
    // в рельеф над головой — прицел/LOS вдоль тоннеля работают,
    // стены останавливает raycastColliders
    if (dy <= 0 && !inTunnelVoid(p.x, p.y, p.z)) {
      // интерполяция (v14: защита от деления на ноль — глаз ниже
      // рельефа больше не даёт NaN-точку попадания)
      const k = prevY - dy > 1e-6 ? prevY / (prevY - dy) : 0.5
      const hit = origin.clone().addScaledVector(dir, d - step + step * k)
      return { point: hit, dist: d - step + step * k }
    }
    prevY = dy
  }
  return null
}
