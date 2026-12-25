// ============================================================
// Игрок: контроллер FPP, инвентарь, стрельба, лечение, гранаты
// ============================================================

import * as THREE from 'three'
import { WEAPONS, HEALS, VESTS, HELMETS, ATTACHMENTS, NV } from './constants'
import type { AmmoType, WeaponDef, AttachId } from './constants'
import { DRONE } from './drone'
import { terrainHeight, floorHeight, resolveCollisions, groundHeight, raycastColliders, waterSurfaceAt, bridgeAt, roadSurfaceY, inTunnelVoid, iceTopAt, TOWNS_LAYOUT } from './world'
// v239 «ЗИМА»: снег/лёд под ногами
import { isWinter, winterSurfaceAt } from './winter'
import type { GameAudio } from './audio'
import type { LootEntity, LootItem, LootManager } from './loot'
import { buildWeaponModel, applyAttachments, onRealGunsLoaded, weaponLength, realGunIds, animGunActions, fpsGunProto, isFpsGunId, hasLiveFpsKit, liveFpsClone } from './weapons3d'

export interface WeaponSlot {
  weaponId: string | null
  mag: number
  att: string[]     // надетые модули
}

// Эффективные параметры оружия с учётом модулей и стойки
export interface EffStats {
  mag: number          // ёмкость магазина
  adsZoom: number
  spreadMul: number    // множитель разброса (модули)
  recoilMul: number    // множитель отдачи
  reload: number       // время перезарядки
  silenced: boolean    // глушитель (встроенный или модуль)
  scope: boolean       // сетка оптики при ADS
  stanceMul: number    // множитель разброса от стойки
  hearRadius: number   // радиус слуха ботов на выстрел (м)
  // v54: динамическая часть разброса (ADS/спринт/движение) — раньше
  // учитывалась только у НЕ-дробовиков: конус дроби игнорировал
  // прицеливание/присед/бег, а прицел HUD рисовал сжатие ×0.35 — врал
  spreadDyn: number
}

export interface PlayerInventory {
  slots: [WeaponSlot, WeaponSlot, WeaponSlot, WeaponSlot] // 1,2 основные | 3 пистолет | 4 кулаки
  activeSlot: number
  ammo: Record<AmmoType, number>
  heals: Record<string, number>
  grenades: number
  smokes: number
  molotovs: number
  flashes: number        // v13 «ЗАРЯ»: светошумовые
  mines: number         // v37 «ЗАПАДНЯ»: осколочные мины «ЛЕПЕСТОК»
  drones: number        // v63 «ФИЛИН»: разведдроны в рюкзаке
  droneCharge: number   // v63: остаток батареи текущего борта, с
  fuelcans: number      // v178 «ТОПЛИВО»: канистры бензина 20 л
  pnv: boolean          // v38 «СОВА»: прибор ночного видения надет (в рюкзаке)
  pnvCharge: number     // v38: остаток батареи, с
  vestLevel: number   // 0..3
  helmetLevel: number
}

export interface PlayerStats {
  kills: number
  damage: number
  survivedTime: number
  shotsFired: number
  shotsHit: number
  headshots: number
}

export type PlayerState = 'plane' | 'freefall' | 'parachute' | 'ground' | 'dead' | 'won'

// v58 «ДЕСАНТ»: результат посадки — для HUD-тоста («мягкая/жёсткая»)
export interface LandingInfo {
  soft: boolean
  dmg: number
  vy: number     // вертикальная скорость касания, м/с
  vh: number     // горизонтальная скорость касания, м/с
  water: boolean
}

// ОПТИМИЗАЦИЯ v9: позиции viewmodel — предсозданные векторы
// (раньше здесь аллоцировалось 2 Vector3 каждый кадр — мусор для GC)
const VM_POS_ADS = new THREE.Vector3(0.001, -0.148, -0.30)
const VM_POS_HIP = new THREE.Vector3(0.16, -0.20, -0.38)

/** v82: масштаб вьюмодели по классу (общая таблица — её же видит
 *  расстановка рукояти на фикс. глубине, см. rebuildWeaponModel) */
function vmScaleFor(cls: string): number {
  return cls === 'binocular' ? 1.7 : cls === 'pistol' ? 0.85 : cls === 'smg' ? 0.9
    : cls === 'sniper' || cls === 'dmr' || cls === 'lmg' ? 0.78
    : cls === 'launcher' ? 0.72 : cls === 'crossbow' ? 0.95
    : cls === 'flare' ? 1.0 : 0.88
}
/** v83 «РАЗМЕР В КАДРЕ»: на каком удалении от РУКОЯТИ держится ДУЛО
 *  в вьюмодели (м, HIP). Класс задаёт "сколько оружия в кадре",
 *  конкретный ствол нормируется под ЭТУ величину — у М-416 (1.45 м)
 *  и АКС-74У (0.68 м) автомат в кадре ОДИНАКОВОЙ длины, как в
 *  настоящих шутерах (жалоба: "некоторые оружие все еще большие и
 *  приближены к лицу" — M-416/РПК/АВМ вылезали вперёд до метра) */
function vmMuzzleFwd(cls: string): number {
  // v96 «КАК У КОЛЬТА» (репорт: «должны быть как в скриншоте
  // v93_colt_fp.png»): референс — крупный силуэт, дуло у центра
  // кадра. Дистанции дула от рукояти увеличены — оружие читается
  // крупнее у всех классов
  return cls === 'pistol' ? 0.26
    : cls === 'smg' ? 0.44
    : cls === 'ar' ? 0.55
    : cls === 'dmr' || cls === 'sniper' ? 0.58
    : cls === 'lmg' ? 0.62
    : cls === 'shotgun' ? 0.52
    : cls === 'crossbow' ? 0.50
    : cls === 'launcher' ? 0.58
    : cls === 'flare' ? 0.26
    : cls === 'binocular' ? 0.14
    : 0.40 // melee и прочее
}

/** v83: масштаб КОНКРЕТНОГО ствола в вьюмодели. Настоящие GLB
 *  нормируются по оружию (пол 0.62 — руки не кукольные, потолок
 *  1.08); процедурные (РПГ/арбалет/мачете/бинокль/ракетница) —
 *  прежний классовый масштаб, их пропорции уже согласованы.
 *  Дуло от рукояти в модели = 0.72·L (рукоять — 28% от приклада) */
export function vmScaleForId(id: string, cls: string): number {
  // v89: FPS-облики — нормировка по длине, как у настоящих
  if (!isRealGunId(id) && !isFpsGunId(id)) return vmScaleFor(cls)
  const L = weaponLength(id)
  const s = vmMuzzleFwd(cls) / (0.72 * L)
  // v93 «М-416 ГИГАНТ В КАДРЕ» (репорт: «лежит боком/обрезана»):
  // клэмп-минимум 0.62 (v91) НАСИЛЬНО раздувал длинные стволы
  // (hk416 естественно 0.44 → 0.62: вертикаль bbox 0.79·0.62 =
  // 0.49 м у лица — пол-экрана, рукоять за краем). Минимум 0.48:
  // длинные стволы компактнее, дуло остаётся в кадре
  return Math.min(1.08, Math.max(0.48, s))
}

let realGunIdSet: Set<string> | null = null
function isRealGunId(id: string): boolean {
  realGunIdSet ??= new Set(realGunIds())
  return realGunIdSet.has(id)
}

/** v82: глубина РУКОЯТИ от камеры (м) — как в шутерах: руки в кадре
 *  на постоянном удалении, приклад уходит за нижний угол */
const VM_GRIP_DEPTH = 0.42
// v80: материалы кистей/рукавов вьюмодели настоящих стволов (общие)
let vmHandMat: THREE.MeshLambertMaterial | null = null
let vmSleeveMat: THREE.MeshLambertMaterial | null = null

export class PlayerController {
  pos = new THREE.Vector3(0, 400, 0)      // ноги
  vel = new THREE.Vector3()
  yaw = 0
  pitch = 0
  hp = 100
  boost = 0
  // v260 «ДЫХАНИЕ»: Shift в ADS = задержать дыхание (стабильный
  // прицел ~4 с за стамину); _breathDebt — «кислородный долг»:
  // тряска усиленная, пока не выдохнешь (2.2 с после истощения)
  private _breathHold = false
  private _breathDebt = 0
  /** v260 «ЭХО»: игрок в жилой застройке? (город/деревня/санаторий —
   *  стены отражают звук). Кэш на 0.5 с — TOWNS_LAYOUT перебирать
   *  на каждый выстрел не хотим */
  private _townCheck = 0
  private _townCache = false
  _inTown(): boolean {
    const now = performance.now()
    if (now - this._townCheck < 500) return this._townCache
    this._townCheck = now
    this._townCache = false
    for (const t of TOWNS_LAYOUT) {
      if (t.kind !== 'town' && t.kind !== 'village' && t.kind !== 'sanatorium' && t.kind !== 'highrise') continue
      if (Math.hypot(t.x - this.pos.x, t.z - this.pos.z) < t.radius + 25) { this._townCache = true; break }
    }
    return this._townCache
  }
  /** v260: множитель разброса от дыхания (см. spreadDyn) */
  _breathMul(): number {
    if (this._breathDebt > 0) return 0.35 * 1.5   // долг: тряска сильнее обычного
    if (this._breathHold) return 0.35 * 0.45      // задержал — почти идеально
    return 0.35                                    // свободное дыхание — базовый ADS
  }
  /** v260: состояние дыхания для HUD ('hold'/'debt'/'free') */
  breathState(): 'hold' | 'debt' | 'free' {
    if (this._breathDebt > 0) return 'debt'
    if (this._breathHold) return 'hold'
    return 'free'
  }
  state: PlayerState = 'plane'
  crouched = false
  prone = false            // позиция «лёжа» (Z)
  /** v286 «КОЛЕНО»: стойка на одном колене (X) — ниже приседа,
   *  точнее стрельба (стабилизация), медленнее ходьба */
  kneel = false
  sprinting = false
  grounded = true
  eyeH = 1.62
  private eyeCur = 1.62   // текущая высота глаз (плавная смена стойки)
  driving = false   // за рулём транспорта
  /** v45 «ПРОКАТ»: на аттракционе парка (кабинка колеса/лошадка
   *  карусели) — движение заблокировано, позицию синхронизирует
   *  RideSystem; СТРЕЛЬБА РАЗРЕШЕНА (верх колеса — снайперское
   *  гнездо 29 м), лечение/перезарядка — как обычно */
  riding = false
  /** v36 «КАРАУЛ»: за станковым пулемётом «УТЁС» (движение
   *  заблокировано, взгляд = наводка ствола; огонь — через
   *  onTurretFire, всё хозяйство — в game.ts) */
  manning = false

  // v15 «ШТУРМ» — ВЫНОСЛИВОСТЬ: спринт расходует запас (9/с),
  // восстановление — 7/с на ходу, 11/с стоя, 14/с сидя/лёжа;
  // при 0 — «сдох»: спринт блокируется до 25% (чтобы нельзя было
  // «пульсировать» на нулевой выносливости)
  stamina = 100
  private sprintLock = false

  // v239 «ЗИМА»: скольжение по льду — горизонтальная скорость ТЕЛА
  // (м/с). На льду она меняется медленно (опора не держит: разгон
  // 2.4 м/с², торможение 0.6 м/с²), на снегу гаснет сразу
  slideX = 0
  slideZ = 0
  /** «проваливание» в снег (м): камера ниже, бег по снегу дороже */
  snowSink = 0
  private printDist = 0
  private printSide = 1
  /** v240 «СВЕЖИЙ СНЕГ»: пар дыхания — метр темпа (клубы печатает
   *  хук onBreath в game.ts: пул BreathSteam живёт там) */
  private breathT = 0
  onBreath?: (x: number, y: number, z: number, vx: number, vy: number, vz: number, power: number) => void
  /** v239: отпечаток ботинка на снегу (x, y, z, yaw) */
  onFootprint?: (x: number, y: number, z: number, yaw: number) => void
  /** v243 «СУГРОБЫ»: глубина сугроба под ногами 0..1 (game.ts
   *  подключает из DriftManager.sinkAt) — пешеход вязнет */
  onDriftSink?: (x: number, z: number) => number

  // v17 «ШТОРМА» — ЗАГЛЯДЫВАНИЕ (Q/E): корпус остаётся за укрытием,
  // голова выносится вбок. Стена ограничивает вынос (рейкаст).
  leanTarget = 0        // -1 влево · +1 вправо (желаемое)
  leanCur = 0           // сглаженное 0..±1 (для камеры и глаз)

  // v22 «ПОЛДЕНЬ» — СВОБОДНЫЙ ОБЗОР (удерж. ALT): голова вертится,
  // корпус НЕТ — движение и стрельба остаются по основному курсу
  // (как в PUBG). Пока голова свёрнута — стрелять/бросать нельзя,
  // прицел скрыт. Отпустил ALT — голова плавно возвращается
  freeLook = false
  freeYaw = 0           // смещение взгляда по горизонтали (±2.4 рад)
  freePitch = 0         // по вертикали (±1.05 рад)

  // ============================================================
  // v58 «ДЕСАНТ» — ПАРАШЮТ «КАК В РЕАЛЕ»
  // Свободное падение: истинная скорость — на выходе наследуем
  // скорость самолёта, разгоняемся к терминальной (на «пузе» 52,
  // пике носом — до 82), телом трекаем вбок до 17 м/с.
  // Раскрытие — ДВЕ фазы: «сосиска» (купол в чехле, 0.35 с) →
  // НАПОЛНЕНИЕ (резкий рывок-торможение ~3 g, 0.75 с).
  // Купол — планирующее крыло: [W] тяга (быстро, но сыпемся),
  // [S] тормоз стропами, [A]/[D] разворот с креном, [ПРОБЕЛ] у
  // земли — ВЫРАВНИВАНИЕ (фларе): купол подхватывает → мягкая
  // посадка; без него — жёсткая (урон от скорости касания)
  // ============================================================
  ffVel = new THREE.Vector3()     // скорость свободного падения, м/с
  chutePhase: 'snivel' | 'inflate' | 'flying' = 'flying'
  chuteT = 0                      // время в текущей фазе, с
  chVy = 0                        // вертикальная скорость под куполом
  chVel = new THREE.Vector2()     // горизонтальная скорость под куполом
  flareT = -1                     // −1 = нет; иначе время с начала фларе
  bank = 0                        // визуальный крен купола (±1)
  lastLanding: LandingInfo | null = null
  onLanding?: (l: LandingInfo) => void
  /** v285 «ПЕРЕКАТ ЛЁЖА»: Space лёжа — фронт нажатия (не удержание),
   *  подписчик game.ts играет клип Rifle_Prone_Roll + рывок корпуса */
  onProneRoll?: () => void
  /** v285: Space был зажат в прошлом кадре (детектор фронта) */
  private spaceWasDown = false

  inv: PlayerInventory = {
    slots: [
      { weaponId: null, mag: 0, att: [] },
      { weaponId: null, mag: 0, att: [] },
      { weaponId: null, mag: 0, att: [] },
      { weaponId: 'fists', mag: 0, att: [] },
    ],
    activeSlot: 3,
    // v25: + '545' — патроны АКС-74У «КСЮХА»
    ammo: { '9mm': 0, '45acp': 0, '556': 0, '545': 0, '762': 0, '12g': 0, '300mag': 0, '939': 0, 'rocket': 0, 'bolt': 0, 'flare': 0 }, // v61 «ЗАРНИЦА»: + сигнальные
    heals: { bandage: 0, firstaid: 0, medkit: 0, energy: 0, painkiller: 0 },
    grenades: 0,
    smokes: 0,
    molotovs: 0,
    flashes: 0,
    mines: 0, // v37 «ЗАПАДНЯ»
    drones: 0,      // v63 «ФИЛИН»
    droneCharge: 0, // v63: батарея текущего борта
    fuelcans: 0,    // v178 «ТОПЛИВО»: канистры 20 л
    pnv: false,       // v38 «СОВА»
    pnvCharge: 0,     // v38: заряд батареи, с
    vestLevel: 0,
    helmetLevel: 0,
  }

  stats: PlayerStats = { kills: 0, damage: 0, survivedTime: 0, shotsFired: 0, shotsHit: 0, headshots: 0 }

  // таймеры
  reloadTimer = 0
  healTimer = 0
  healItemId: string | null = null
  fireCooldown = 0
  switchTimer = 0
  /** v270 «ОТДЫХ У КОСТРА»: >0 = игрок в зоне живого костра (сек
   *  грейса, ставится game.ts каждый кадр по дистанции) */
  campfireWarm = 0

  // ввод
  keys: Record<string, boolean> = {}
  mouseDown = false
  ads = false
  firing = false

  audio: GameAudio
  sensitivity = 1.0
  fovBase = 75

  // viewmodel: детализированное оружие + руки
  viewModel = new THREE.Group()
  private vmGun = new THREE.Group()
  // v82: мягкая подсветка вьюмодели у камеры (fill) — оружие и руки
  // читаются в тени/сумерках, а не силуэтно-чёрные (приём настоящих
  // шутеров; замер пикселей: правая кисть в тени RGB(50,50,48))
  private vmFill = new THREE.PointLight(0xfff2dd, 1.1, 2.0, 1.2)
  private weaponModels = new Map<string, THREE.Group>()
  private vmArms = new THREE.Group()
  private vmFlash: THREE.Mesh | null = null
  private vmRecoil = 0
  private stepDist = 0
  private vmCurrentId = ''
  private vmAttsKey = ''   // ключ набора модулей (пере-применение только при смене)
  // v85 «АНИМИРОВАННЫЕ СТВОЛЫ»: микшер вьюмодели — клипы Fire/Reload
  // скелетного ствола (затвор дёргается, магазин падает)
  private vmMixer: THREE.AnimationMixer | null = null
  private vmFireAction: THREE.AnimationAction | null = null
  private vmReloadAction: THREE.AnimationAction | null = null
  /** флаг «сыграть выстрел» (ставится в tryFire при подбросе отдачи) */
  private vmAnimFireT = 0
  /** прошлое значение reloadTimer — фронт старта перезарядки */
  private vmReloadWas = 0

  onShot?: (w: WeaponDef, dir: THREE.Vector3, origin: THREE.Vector3, eff: EffStats) => void
  onMelee?: () => void
  /** v36 «КАРАУЛ»: ЛКМ за станковым «УТЁСом» — очередь (логика
   *  ленты/перегрева в game.ts; здесь только делегирование) */
  onTurretFire?: () => void
  onStateChange?: (s: PlayerState) => void
  /** v12 «ПАДЕНИЕ»: сильный удар о землю (вызывается при приземлении
   *  со скоростью выше безопасной; killed — упал насмерть) */
  onFallDamage?: (dmg: number, killed: boolean) => void

  /** v12: 0..1 — плавный признак «игрок движется» (для динамического прицела) */
  moveBlend = 0

  constructor(audio: GameAudio) {
    this.audio = audio

    // руки viewmodel (в тактических перчатках, держат оружие);
    // v85 «НОВЫЙ ОБЛИК»: палитра рук — под SWAT-персонажа (тёмно-синий
    // комбез вместо оливкового — руки не спорят с обликом в TP)
    const gloveMat = new THREE.MeshLambertMaterial({ color: 0x454a52 })
    const sleeveMat = new THREE.MeshLambertMaterial({ color: 0x3d4f6e })
    const cuffMat = new THREE.MeshLambertMaterial({ color: 0x1c2531 })
    // левая рука (согнута, поддерживает цевьё)
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.26), sleeveMat)
    armL.position.set(-0.055, -0.075, -0.16)
    armL.rotation.set(0.6, 0, 0.25)
    const handL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.075, 0.1), gloveMat)
    handL.position.set(-0.035, -0.03, -0.24)
    const cuffL = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.082, 0.035), cuffMat)
    cuffL.position.set(-0.045, -0.045, -0.185)
    cuffL.rotation.set(0.6, 0, 0.25)
    this.vmArms.add(armL, handL, cuffL)
    // часы на левом запястье
    const watch = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.028, 0.035), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }))
    watch.position.set(-0.052, -0.06, -0.17)
    watch.rotation.set(0.6, 0, 0.25)
    this.vmArms.add(watch)
    // правая рука (на рукояти)
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.22), sleeveMat)
    armR.position.set(0.06, -0.10, 0.02)
    armR.rotation.set(0.5, 0, -0.2)
    const handR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.09), gloveMat)
    handR.position.set(0.03, -0.055, -0.08)
    const cuffR = new THREE.Mesh(new THREE.BoxGeometry(0.083, 0.086, 0.035), cuffMat)
    cuffR.position.set(0.05, -0.075, -0.02)
    cuffR.rotation.set(0.5, 0, -0.2)
    this.vmArms.add(armR, handR, cuffR)
    this.vmGun.add(this.vmArms)
    this.viewModel.add(this.vmGun)
    // v82: fill-подсветка у камеры — оружие/руки читаются в тени
    this.vmFill.position.set(0.3, -0.02, -0.12)
    this.viewModel.add(this.vmFill)
    this.rebuildWeaponModel('fists')
    // v80 «СТВОЛЫ КАК В РЕАЛЕ»: когда настоящий арсенал подгружен —
    // выкинуть кэш моделей: updateViewModel каждый кадр зовёт
    // rebuildWeaponModel, и следующий кадр соберёт уже настоящие
    // стволы (в том числе если игрок уже держит оружие)
    onRealGunsLoaded(() => this.refreshWeaponModels())
  }

  /** v80: сброс кэша процедурных моделей вьюмодели — следующий кадр
   *  rebuildWeaponModel возьмёт из кэша настоящие прототипы */
  private refreshWeaponModels() {
    if (this.weaponModels.size === 0) return
    for (const m of this.weaponModels.values()) this.vmGun.remove(m)
    this.weaponModels.clear()
    this.vmCurrentId = ''
    this.vmAttsKey = ''
    this.vmFlash = null
  }

  /** Построить модель активного оружия и показать её */
  private rebuildWeaponModel(id: string) {
    if (this.vmCurrentId === id) return
    // скрыть прошлые
    for (const m of this.weaponModels.values()) m.visible = false
    // v92+v93 «КУЛАКИ УБРАТЬ» (репорт игрока: «убери эти чертовы
    // кулаки»): БЕЗ ОРУЖИЯ — чистый экран, вьюмодели кулаков НЕТ
    if (id === 'fists') {
      this.vmGun.visible = false
      this.vmMixer = null
      this.vmFireAction = null
      this.vmReloadAction = null
      this.vmFlash = null
      this.vmCurrentId = id
      return
    }
    this.vmGun.visible = true
    let model = this.weaponModels.get(id)
    if (!model) {
      // v282 «ЖИВЫЕ АНИМАЦИИ ОРУЖИЯ»: вьюмодель — ЖИВОЙ FPS-кит
      // (скины+клипы+РУКИ АВТОРА, SkeletonUtils-клон); если живого
      // нет — запечённый v88; иначе процедурный облик
      model = hasLiveFpsKit(id) ? liveFpsClone(id)!
        : fpsGunProto(id) ? fpsGunProto(id)!.clone()
        : buildWeaponModel(id)
      // v80: у настоящего ствола — СВОИ руки на его точках хвата +
      // лёгкий кант (как в настоящих шутерах): кисть выходит в кадр,
      // не прячется под стволом
      // v90 «БЕЗ РУК»: игрок просил только оружие и его анимации —
      // бокс-руки НЕ добавляются НИ ГДЕ (жалобы: «старые руки»,
      // «руки не нужны», руки-обёртки «близко к лицу»); кант ствола
      // остаётся (как в шутерах, без наклона при крупных стволах)
      // v96-5 «РОМЕО СТВОЛ К ЗЕМЛЕ» (VLM-арбитраж: «ствол влево-вниз,
      // дуло у земли»): кант −0.12 ставился ВСЕМ — у длинных стволов
      // (Ромео/АВМ/L1A1, L≈1 м) z-наклон в ~7° опускал ДУЛО ниже
      // приклада (ромео: дуло −0.15/−0.17, приклад +0.98/+0.21 —
      // ружьё лежало НАКЛОННО). Кант масштабируется по длине:
      // короткие (пистолеты, ~0.3 м) — полный −0.12; длинные —
      // пропорционально меньше, дуло остаётся у линии взгляда
      const L = weaponLength(id)
      // v282: ЖИВОЙ кит стоит в позе автора (руки+ствол уже в кадре) —
      // кант v96 не нужен, ломает FPS-позу; запечённым остаётся
      if (!model!.userData.liveFps) {
        model!.rotation.z = -0.12 * Math.min(1, 0.45 / Math.max(0.25, L))
      }
        // v82 «оружие в носу камеры»: центр модели сидел в VM_POS — у
        // длинных стволов рукоять оказывалась в ~10 см от камеры и
        // клипалась near-plane'ом (замер проекции: NDC z=−1.45!).
        // Ставим РУКОЯТЬ на фикс. глубину VM_GRIP_DEPTH: центр уводится
        // назад — приклад уходит за нижний угол кадра (как в шутерах),
        // дуло и руки — в кадре
        // v83 «некоторые все еще большие и у лица»: масштаб теперь
        // ПО ОРУЖИЮ (vmScaleForId — нормировка дула, а не только класс)
        // v85 «АНИМИРОВАННЫЕ СТВОЛЫ»: у скелетных стволов геометрия меша
        // лежит в ЛОКАЛЬНЫХ координатах FBX (обёртки-узлы несут поворот/
        // масштаб) — bbox берём МИРОВОЙ (модель в нуле), не геометрии
        const wd = WEAPONS[id]
        if (wd && wd.cls !== 'binocular') {
          let sc = vmScaleForId(id, wd.cls)
          // v86 «ОРУЖИЕ ОЧЕНЬ БОЛЬШОЕ» (репорт игрока + VLM: «ствол
          // чрезмерно крупный, торчит далеко в кадр»): надбавка v85
          // 1.35 (подбиралась вслепую) — снижена до 1.1: анимированный
          // ствол чуть крупнее статических (читается силуэт ресивера
          // с магазином), но не заполняет пол-экрана
          if (model.userData.animatedGun) sc = Math.min(1.08, sc * 1.0)
          model.userData.vmS = sc
          // v90 «БЛИЗКО К ЛИЦУ» (репорт игрока: взял М-416 — ствол
          // у самых глаз): у v89-обликов НЕТ меша 'merged' — код
          // глубины молча пропускал их, модель оставалась в VM_POS
          // (центр у камеры = пол-ствола в лицо). ЕДИНЫЙ путь: bbox
          // МОДЕЛИ (у fpsGun inner центрирован по оружию, у
          // статических — геометрия 'merged'), рукоять на
          // VM_GRIP_DEPTH, дуло на фикс. удалении
          let bb: THREE.Box3 | null = null
          const meshMerged = model!.getObjectByName('merged') as THREE.Mesh | null
          const geoMerged = meshMerged?.geometry as THREE.BufferGeometry | null
          if (geoMerged) {
            if (!geoMerged.boundingBox) geoMerged.computeBoundingBox()
            bb = geoMerged.boundingBox!.clone()
          } else {
            bb = new THREE.Box3().setFromObject(model!)
          }
          if (bb && !bb.isEmpty()) {
            model.updateMatrixWorld(true)
            // bbox в ЛОКАЛИ модели (setFromObject давал мировой — у
            // identity-обёртки fpsGun совпадают; merged — локаль уже)
            const span = Math.max(0.01, bb.max.z - bb.min.z)
            const gripLocal = bb.max.z - span * 0.28
            // v85 «тонкая палка»: у анимированных «мясо» в задней
            // половине — приклад в кадре (+0.04), иначе чистая рукоять
            const meatShift = model.userData.animatedGun ? 0.04 : 0
            model.position.z = -VM_GRIP_DEPTH - VM_POS_HIP.z - gripLocal * sc - meatShift
            // v93 «М-416 ОБРЕЗАНА НИЗОМ» (репорт игрока: «лежит
            // боком/уходит вниз»; центроид кадра y=−1.06 — половина
            // модели за нижним краем): у FPS-китов в bind-позе
            // РУКОЯТЬ/МАГАЗИН висят НИЖЕ центра на 0.2-0.4 м
            // (hk416: bbox Y 0.79 при длине 1.47). Прошлый код ставил
            // ЦЕНТР модели у VM_POS_HIP.y — низ уходил за экран
            // (масштаб vmS применён к vmGun, позиция — до него).
            // Ставим по bbox: НИЗ модели — на фикс. отступ от нижней
            // линии взгляда, рукоять в нижнем углу, дуло в кадре
            if (model.userData.fpsGun) {
              // v93 «HK416 СТВОЛ В НЕБО» (репорт: «лежит боком»):
              // FPS-киты в bind-позе ЦЕЛЯТСЯ — ствол идёт
              // вверх-вперёд от рукояти. Печь центрирует bbox, но
              // ДУЛО выше центра: в кадре винтовка «торчит вверх»
              // (замер: дуло на +0.22 при взгляда). Компенсация:
              // вычислить ось оружия ПО ВЕРШИНАМ (средний Y у 10%
              // вершин дула/приклада) → наклонить rotation.x так,
              // чтобы ось шла ГОРИЗОНТАЛЬНО; позицию — чтобы
              // рукоять была в нижнем углу кадра
              let mSum = 0, mN = 0, sSum = 0, sN = 0
              const zSpan = bb.max.z - bb.min.z
              model!.traverse(o => {
                const mm = o as THREE.Mesh
                if (!mm.isMesh || mm.name === 'flash') return
                const arr = (mm.geometry.attributes.position?.array) as ArrayLike<number> | undefined
                if (!arr) return
                // геометрия fps-кита уже печена в СИСТЕМЕ модели
                // (identity-обёртка) — локальные = модельные
                for (let k = 0; k < arr.length; k += 3) {
                  const z = arr[k + 2]
                  if (z < bb.min.z + zSpan * 0.1) { mSum += arr[k + 1]; mN++ }
                  else if (z > bb.max.z - zSpan * 0.1) { sSum += arr[k + 1]; sN++ }
                }
              })
              const muzzleY = mN ? mSum / mN : 0
              const stockY = sN ? sSum / sN : 0
              // ось приклад→дуло: подъём на (stockY−muzzleY) по Y
              // при ходе −zSpan по Z: хотим ГОРИЗОНТАЛЬ → pitch
              const axisRise = (muzzleY - stockY) / Math.max(0.1, zSpan)
              // Rx(θ): у точки с z<0 (дуло) y' = y·cosθ + |z|·sinθ:
              // θ>0 ПОДНИМАЕТ дуло — для горизонтали нужен МИНУС
              // v96 «КАК У КОЛЬТА»: не горизонталь, а ЛЁГКИЙ ПОДЪЁМ
              // дула (~10°) — у референса дуло выше рукояти, читается
              // «целься в центр»
              const pitch = THREE.MathUtils.clamp(-Math.atan(axisRise) + 0.17, -0.6, 0.6)
              model!.rotation.x = pitch
              // v96 «ГЛУБОКИЕ СТВОЛЫ» (NDC-зонд: center y −0.45…−1.5
              // у 15/15 — вьюмодель проваливалась за нижний край):
              // position.y считался по bbox ДО поворота rotation.x —
              // у китов с наклонной осью поворот уводил центр ещё на
              // 0.1-0.2 м вниз. ФИКС: применяем поворот → мировой bbox
              // ПОВЁРНУТОЙ модели → ЦЕНТР bbox в фикс. точку КАМЕРНОЙ
              // системы (как у кольта-референса: дуло у линии взгляда,
              // приклад у нижнего угла). Матрицы: центр bbR =
              // vmViewPos + sc·(R·localCenter) при position=0 →
              // position += (цель − vmViewPos − cR)/sc
              // v96-4 «ПРИКЛАД ЗА СПИНОЙ»: центрирование по ЦЕНТРУ bbox
              // у длинных стволов (АВМ/L1А1/«Ромео») заводило ПРИКЛАД
              // (max.z) ЗА камеру (w<0 в NDC, точка улетала за верх
              // кадра — «ствол вплотную»). Якорь теперь ПРИКЛАД:
              // задняя точка bbox на фикс. глубине перед камерой,
              // как у настоящих шутеров (приклад у плеча, дуло вперёд)
              model!.updateMatrixWorld(true)
              const bbR = new THREE.Box3().setFromObject(model!)
              const cR = bbR.getCenter(new THREE.Vector3())
              const targY = VM_POS_HIP.y + 0.045
              const targX = 0.06
              // приклад (maxZ) на −0.18 м от камеры: центр тогда
              // на −0.18 − (zSpan·sc)/2 (приклад БЛИЖЕ, дуло ДАЛЬШЕ);
              // для коротких стволов (пистолеты, zSpan·sc ≈ 0.2)
              // центр ≈ −0.28 — то же место
              const stockDepth = -0.18
              const zHalf = (bbR.max.z - bbR.min.z) / 2
              const targZ = stockDepth - zHalf
              model!.position.y += (targY - VM_POS_HIP.y - cR.y) / sc
              model!.position.z += (targZ - VM_POS_HIP.z - cR.z) / sc
              model!.position.x += (targX - VM_POS_HIP.x - cR.x) / sc
            }
          }
        }
      this.weaponModels.set(id, model)
      this.vmGun.add(model)
    }
    // v85: у анимированного ствола — МИКШЕР на АКТИВНУЮ модель (клоны
    // костей индивидуальны): Fire при выстреле, Reload всю перезарядку.
    // Модели кэшируются, микшер перевязывается при КАЖДОМ выборе id
    const acts = animGunActions(id)
    if (acts && (acts.fire || acts.reload) && model.userData.animatedGun) {
      this.vmMixer = new THREE.AnimationMixer(model)
      if (acts.fire) {
        this.vmFireAction = this.vmMixer.clipAction(acts.fire)
        this.vmFireAction.loop = THREE.LoopOnce
        this.vmFireAction.clampWhenFinished = false
      } else this.vmFireAction = null
      if (acts.reload) {
        this.vmReloadAction = this.vmMixer.clipAction(acts.reload)
        this.vmReloadAction.loop = THREE.LoopOnce
        this.vmReloadAction.clampWhenFinished = true
      } else this.vmReloadAction = null
    } else {
      this.vmMixer = null
      this.vmFireAction = null
      this.vmReloadAction = null
    }
    model.visible = true
    // v80: у настоящих стволов руки свои (старые бокс-руки тонули
    // в сплошном корпусе — ствол «висел в воздухе»)
    // v90 «БЕЗ РУК»: вьюмодель игрока — ТОЛЬКО оружие (жалоба
    // «старые руки видео когда нет оружия»; vmArms навсегда скрыты)
    this.vmArms.visible = false
    // v97 «РУКИ ВЕРНУЛИ» (прямой запрос игрока: «сделай руки, чтобы он
    // мог взять оружие; думаю, вращение из-за этого»): бокс-руки v82
    // снова в кадре — составной кулак+палец+предплечье на рукояти,
    // ладонь+сегментные фаланги на цевье, рукава из нижнего угла.
    // Руки добавляются ПОСЛЕ постановки позы v96 (дети модели —
    // следуют её rotation/position), ДО вычисления vmS — bbox позы
    // в rebuild считается ДО рук (attachRealGunHands сам берёт bbox
    // модели и кладёт кисти на ЕЁ точки хвата, позу не сдвигает:
    // боксы рук за пределами оружия). vmArms (старые руки в
    // нулевой системе) остаются скрыты — референс v82 «руки-обёртки
    // близко к лицу»; новый шанс даём ТОЛЬКО рукам на точках хвата.
    // FPS-киты несут свои bind-руки автора, выкинутые запечкой v90 —
    // рисуем НАШИ поверх (тем же матчером кулака/ладони по bbox)
    if (this.weaponModels.has(id) === false || !model.getObjectByName('vmHands')) {
      this.attachRealGunHands(model)
    }
    const fl = model.getObjectByName('flash')
    this.vmFlash = fl instanceof THREE.Mesh ? fl : null
    this.vmCurrentId = id
    // v85: смена ствола — анимации предыдущего не тянуть
    if (this.vmReloadAction?.isRunning()) this.vmReloadAction.stop()
    if (this.vmFireAction?.isRunning()) this.vmFireAction.stop()
  }

  /** v80: кисти-перчатки + рукава на РЕАЛЬНЫЕ точки хвата ЭТОЙ модели:
   *  правая — рукоять (~30% от приклада), левая — цевьё (~30% от дула),
   *  рукава уходят вниз-назад за кадр — как в настоящих шутерах.
   *  v82 «оружие парит, рук не видно» (VLM после ужатия сечений):
   *  кисти вынесены ЗА силуэт ствола (правая — правее ресивера,
   *  левая — левее цевья), рукава длиннее и уходят к нижнему углу;
   *  пистолет — хват одной рукой с поддержкой второй */
  private attachRealGunHands(model: THREE.Group) {
    // v85 «АНИМИРОВАННЫЕ СТВОЛЫ»: у скелетных стволов геометрия в
    // ЛОКАЛЬНЫХ координатах FBX — берём МИРОВОЙ bbox (модель в нуле)
    // v97 «РУКИ ВЕРНУЛИ»: FPS-киты (v88+) не несут меша 'merged' —
    // запечка v90 оставляет fpsInner с текстурными мешами, старый
    // путь выходил молча и руки не рисовались вовсе (живой зонд:
    // hands:false 5/5 китов). ЕДИНЫЙ путь: bbox МОДЕЛИ, а у 'merged'
    // — bbox геометрии (как раньше); у fpsGun система прототипа =
    // «дуло −L/2, приклад +L/2, центр 0» — точки хвата те же доли
    let bb: THREE.Box3
    if (model.userData.animatedGun) {
      bb = new THREE.Box3().setFromObject(model)
    } else {
      const mesh = model.getObjectByName('merged') as THREE.Mesh | null
      const geo = mesh?.geometry as THREE.BufferGeometry | null
      if (geo) {
        if (!geo.boundingBox) geo.computeBoundingBox()
        bb = geo.boundingBox!
      } else {
        // v97: нет 'merged' (fpsGun) — bbox по мировой геометрии,
        // исключая сам vmHands (его ещё нет) и flash-маркер
        model.updateMatrixWorld(true)
        const bbF = new THREE.Box3()
        model.traverse(o => {
          const m = o as THREE.Mesh
          if (!m.isMesh || m.name === 'flash' || m.name === 'vmHands') return
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
          if (m.geometry.boundingBox) bbF.union(m.geometry.boundingBox)
        })
        if (bbF.isEmpty()) return
        bb = bbF
      }
    }
    const span = Math.max(0.01, bb.max.z - bb.min.z)
    const halfW = Math.max(0.024, (bb.max.x - bb.min.x) / 2)
    const pistol = span < 0.5
    // v85 «НОВЫЙ ОБЛИК»: руки — под SWAT-палитру (тёмно-синий комбез)
    vmHandMat ??= new THREE.MeshLambertMaterial({ color: 0x454a52 })
    vmSleeveMat ??= new THREE.MeshLambertMaterial({ color: 0x3d4f6e })
    const hands = new THREE.Group()
    hands.name = 'vmHands'
    const gripZ = bb.max.z - span * 0.28
    // v82 «рук не видно»: у ДЛИННЫХ стволов точка рукояти упирается
    // в near-plane и КЛИПАЕТСЯ камерой (замер проекции: z=−1.45 — за
    // камерой!) — смещаем правый хват вперёд по стволу (перед
    // спуском); предплечье — следом, но не за камерой
    const hRZ = gripZ - (pistol ? 0.04 : 0.085)
    // v82 «руки-боксы читались как ящик» (VLM): Составные руки —
    // кулак с большим пальцем + предплечье из нижнего угла, ладонь
    // под цевьём + ПАЛЬЦИ поверх цевья — силуэт читается как руки
    // ПРАВАЯ: кулак на рукояти
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.092, 0.115), vmHandMat)
    fist.position.set(halfW + 0.02, bb.min.y + 0.1, hRZ)
    fist.rotation.set(0.2, 0, -0.12)
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.036, 0.062), vmHandMat)
    thumb.position.set(halfW - 0.014, bb.min.y + 0.152, hRZ - 0.02)
    thumb.rotation.set(0.1, 0.2, 0.25)
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.26), vmSleeveMat)
    forearm.position.set(halfW + 0.06, bb.min.y + 0.125, hRZ + 0.1)
    forearm.rotation.set(-0.45, 0, -0.35)
    // ЛЕВАЯ: ладонь под цевьём, пальцы поверх — СЕГМЕНТНЫЕ
    // (3 бруса разной длины читаются как фаланги, не «доска»)
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.115), vmHandMat)
    const fingers = new THREE.Group()
    fingers.name = 'fingers'
    const lSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.3), vmSleeveMat)
    let fz = 0
    if (pistol) {
      // пистолет: левая поддерживает правую у рукояти (двуручный хват)
      palm.position.set(-halfW - 0.016, bb.min.y + 0.075, hRZ - 0.035)
      palm.rotation.set(0.2, 0, 0.18)
      fz = hRZ - 0.04
      lSleeve.position.set(-halfW - 0.05, bb.min.y - 0.005, hRZ + 0.1)
    } else {
      // длинный ствол: левая — на цевье
      const lz = bb.min.z + span * 0.30 + 0.02
      palm.position.set(-halfW - 0.02, bb.min.y + 0.045, lz)
      palm.rotation.set(0.28, 0, 0.14)
      fz = lz - 0.01
      lSleeve.position.set(-halfW - 0.045, bb.min.y - 0.01, lz + 0.16)
    }
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(
        new THREE.BoxGeometry(0.017, 0.032, 0.104 - i * 0.012), vmHandMat)
      f.position.set(-halfW + 0.004 + (i - 1) * 0.019,
        bb.min.y + 0.094 + i * 0.005, fz - i * 0.012)
      f.rotation.set(pistol ? 0.2 : 0.28, 0, 0.14 + i * 0.02)
      fingers.add(f)
    }
    lSleeve.rotation.set(-0.5, 0, 0.3)
    hands.add(fist, thumb, forearm, palm, fingers, lSleeve)
    model.add(hands)
  }

  setState(s: PlayerState) {
    if (this.state === s) return
    this.state = s
    this.onStateChange?.(s)
  }

  activeWeapon(): WeaponDef {
    const slot = this.inv.slots[this.inv.activeSlot]
    return WEAPONS[slot.weaponId ?? 'fists'] ?? WEAPONS.fists
  }

  activeSlotData(): WeaponSlot {
    return this.inv.slots[this.inv.activeSlot]
  }

  /** Стойка: для HUD и заметности ботами */
  stance(): 'stand' | 'crouch' | 'kneel' | 'prone' {
    if (this.prone) return 'prone'
    if (this.kneel) return 'kneel'
    if (this.crouched) return 'crouch'
    return 'stand'
  }

  // -----------------------------------------------------------
  // Эффективные параметры активного оружия (модули + стойка)
  // -----------------------------------------------------------
  effectiveStats(): EffStats {
    const w = this.activeWeapon()
    const atts = this.activeSlotData().att ?? []
    const eff: EffStats = {
      mag: w.magSize,
      adsZoom: w.adsZoom,
      spreadMul: 1,
      recoilMul: 1,
      reload: w.reloadTime,
      silenced: !!w.silenced,
      scope: !!w.scoped,
      stanceMul: this.prone ? 0.5 : this.kneel ? 0.65 : this.crouched ? 0.75 : 1,
      // v260 «ДЫХАНИЕ»: в прицеливании стрелок дышит — лёгкое
      // покачивание прицела. Зажатый Shift в ADS = ЗАДЕРЖАТЬ ДЫХАНИЕ
      // (снайперская практика): 4 с идеальной стабилизации (×0.45)
      // за счёт стамины, потом кислород кончается — тряска сильнее
      // обычного (×1.5), пока не отпустишь и не выдохнешь
      spreadDyn: (this.ads ? this._breathMul() : 1) * (this.sprinting ? 1.8 : 1) * (1 + this.moveBlend * 0.9),
      hearRadius: w.cls === 'launcher' ? 320 : w.cls === 'sniper' ? 150 : w.cls === 'dmr' ? 110 : w.cls === 'crossbow' ? 24 : w.cls === 'flare' ? 140 : 90,
    }
    for (const id of atts) {
      if (id === 'extmag') eff.mag = Math.round(w.magSize * 1.5)
      else if (id === 'scope4x') { eff.adsZoom = Math.max(4, w.adsZoom); eff.scope = true }
      else if (id === 'reddot') eff.spreadMul *= 0.8
      else if (id === 'compensator') eff.recoilMul *= 0.65
      else if (id === 'suppressor') eff.silenced = true
    }
    if (eff.silenced) eff.hearRadius = 24
    return eff
  }

  /** Надеть модуль на совместимое оружие (приоритет — активный слот) */
  attachModule(attId: string): string | null {
    const def = ATTACHMENTS[attId as AttachId]
    if (!def) return null
    const order = [this.inv.activeSlot, 0, 1, 2, 3].filter((v, i, arr) => arr.indexOf(v) === i)
    for (const i of order) {
      const s = this.inv.slots[i]
      const w = WEAPONS[s.weaponId ?? '']
      if (!w || w.cls === 'melee') continue
      if (!def.classes.includes(w.cls)) continue
      if (attId === 'suppressor' && w.silenced) continue // глушитель уже встроен
      if (s.att.includes(attId)) continue
      s.att.push(attId)
      return `${def.name} → ${w.name}`
    }
    return null
  }

  toggleProne() {
    // v48: + riding — на колесе обозрения «лечь» нельзя (глаз
    // проваливался в кабинку, HUD врал prone)
    // v49: + manning — за «УТЁСОМ» тоже нельзя: камера тонула в
    // настиле вышки (0.45 м), а стелс-множитель 0.55 работал даже
    // с очередями 12,7 мм — турель + «невидимка» одновременно
    if (this.state !== 'ground' || this.driving || this.riding || this.manning) return
    this.prone = !this.prone
    if (this.prone) { this.crouched = false; this.kneel = false }
    this.audio.click()
  }

  /** v286 «КОЛЕНО»: стойка на одном колене (X) — переход ниже
   *  приседа (стабильнее стрельба stanceMul 0.65), ходьба медленная.
   *  Из КОЛЕНА: X — встать, Z — лёжа (через proneToKneel-клип),
   *  C — присед */
  toggleKneel() {
    if (this.state !== 'ground' || this.driving || this.riding || this.manning) return
    this.kneel = !this.kneel
    if (this.kneel) { this.crouched = false; this.prone = false }
    this.audio.click()
  }

  // ------------------------------------------------------------
  // Ввод мыши
  // ------------------------------------------------------------
  onMouseMove(dx: number, dy: number) {
    const sens = this.sensitivity * 0.0022 * (this.ads ? 0.55 : 1)
    // v22: свободный обзор — мышь крутит ГОЛОВУ (камеру),
    // корпус/прицеливание не трогаем
    if (this.freeLook) {
      this.freeYaw = Math.max(-2.4, Math.min(2.4, this.freeYaw - dx * sens))
      this.freePitch = Math.max(-1.05, Math.min(1.05, this.freePitch - dy * sens))
      return
    }
    this.yaw -= dx * sens
    this.pitch -= dy * sens
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch))
  }

  /** v22: угол камеры с учётом свободного обзора (голова + корпус) */
  viewYaw(): number { return this.yaw + this.freeYaw }

  /** v22: наклон камеры с учётом свободного обзора */
  viewPitch(): number {
    return Math.max(-1.45, Math.min(1.45, this.pitch + this.freePitch))
  }

  lookDir(): THREE.Vector3 {
    // v12 БАГФИКС «ПЕРЕВЁРНУТАЯ ВЕРТИКАЛЬ ПРИЦЕЛА»: раньше весь вектор
    // негировался (.negate()), из-за чего вертикаль была ИНВЕРТИРОВАНА
    // относительно камеры — камера смотрит вверх, а пуля летит вниз
    // (и наоборот). Проверено живым тестом: при pitch=+0.5 камера +0.479,
    // lookDir −0.479. Теперь направление СОВПАДАЕТ с камерой:
    // forward = (−sin(yaw)·cos(pitch), sin(pitch), −cos(yaw)·cos(pitch))
    return new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    ).normalize()
  }

  /** v17: вектор «право» от взгляда (для выноса глаз при заглядывании) */
  private rightVec(): THREE.Vector3 {
    return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
  }

  /** v17: текущий вынос −1..1 (для крена камеры и индикатора HUD) */
  get lean(): number { return this.leanCur }

  eyePos(): THREE.Vector3 {
    // v17 «ШТОРМА»: при заглядывании глаза выносятся вбок (до 0.42 м)
    // и чуть опускаются — стрельба идёт ИЗ-ЗА угла, а не сквозь стену
    const eyeH2 = (this.crouched || this.prone || this.kneel) ? this.eyeCur : this.eyeH
    const p = new THREE.Vector3(this.pos.x, this.pos.y + eyeH2 - Math.abs(this.leanCur) * 0.08, this.pos.z)
    if (this.leanCur !== 0) p.addScaledVector(this.rightVec(), this.leanCur * 0.42)
    return p
  }

  // ------------------------------------------------------------
  // Обновление (земля)
  // ------------------------------------------------------------
  /** v219 «АРЕНА»: материал под ногами для звука шага */
  private stepSurface(): 'grass' | 'metal' | 'wood' | 'dirt' | 'gravel' | 'concrete' | 'water' | 'snow' | 'ice' | undefined {
    try {
      const { x, y, z } = this.pos
      // мосты: палуба — металл (у всех наших мостов стальная);
      // v239 «ЗИМА»: зимой палуба под снегом
      const b = bridgeAt(x, z)
      if (b) {
        const deckY = roadSurfaceY(x, z)
        if (deckY !== null && Math.abs(y - deckY) < 2.5) return isWinter() ? 'snow' : 'metal'
      }
      // вода (мелководье: брод/кромка)
      const ws = waterSurfaceAt(x, z)
      if (ws !== null && y < ws + 0.25) return 'water'
      // пол interiors (floorHeight учитывает этажи/лифты) — доски
      const fy = floorHeight(x, z, y)
      if (fy !== y && y - fy < 3.2 && y - fy > -0.1) {
        // в здании: дерево (жилые) — упрощённо; бетон складов различаем по рельефу ниже
        return 'wood'
      }
      // подземка — бетонный пол
      if (inTunnelVoid(x, y, z)) return 'concrete'
      // v239 «ЗИМА»: под открытым небом — лёд (звон) или снег (хруст)
      if (isWinter()) {
        const it = iceTopAt(x, z)
        if (it !== null && y <= it + 0.35) return 'ice'
        return 'snow'
      }
      // дорога/асфальт около городов: грубая проверка — высота рельефа
      // совпадает с terrainHeight в пределах 0.3 (пологая площадка) —
      // у нас асфальт не размечен в data, поэтому городу = бетон
      return 'grass'
    } catch { return undefined }
  }

  update(dt: number, canMove: boolean) {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt)
    this.switchTimer = Math.max(0, this.switchTimer - dt)
    this.stats.survivedTime += dt

    // перезарядка
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt
      if (this.reloadTimer <= 0) this.finishReload()
    }

    // лечение
    if (this.healTimer > 0 && this.healItemId) {
      this.healTimer -= dt
      if (this.healTimer <= 0) this.finishHeal()
    }

    // буст-реген
    if (this.boost > 0) {
      const drain = Math.min(this.boost, dt * 0.9)
      this.boost -= drain
      if (this.hp < 100) this.hp = Math.min(100, this.hp + drain * (this.boost > 60 ? 1.4 : this.boost > 30 ? 0.9 : 0.5))
    }

    // v270 «ОТДЫХ У КОСТРА»: у живого костра (флаг ставит game.ts по
    // дистанции до campfire.pos, только стоя на земле и не в бою)
    // HP капает 3/с — вдвое медленнее аптечки (6 HP/с), но БЕЗ
    // расхода предметов: правильная петля «выжил в перестрелке →
    // отошёл к сигнальному костру поста → передышка». Буст-реген
    // НЕ складывается с костром (берется max, не сумма) — иначе
    // у костра с энергетиком лечилось бы 4.4+ HP/с
    if (this.campfireWarm > 0 && this.hp < 100 && this.hp > 0) {
      this.hp = Math.min(100, this.hp + dt * 3)
    }

    if (this.state === 'ground' && canMove) this.updateGround(dt)
    if (this.state === 'freefall') this.updateFreefall(dt)
    if (this.state === 'parachute') this.updateParachute(dt)

    // плавная смена высоты глаз (стоя → сидя → лёжа)
    // v239 «ЗИМА»: в снегу ноги утопают — глаза на 6 см ниже
    const targetEye = (this.prone ? 0.45 : this.kneel ? 1.15 : this.crouched ? 1.05 : this.eyeH) - this.snowSink
    this.eyeCur += (targetEye - this.eyeCur) * Math.min(1, dt * 7)

    // v17: сглаживание выноса заглядывания (возврат к 0 — тоже плавно);
    // за рулём/в падении вынос мгновенно гасится
    const wantLean = this.state === 'ground' && !this.driving ? this.leanTarget : 0
    this.leanCur += (wantLean - this.leanCur) * Math.min(1, dt * 9)
    if (Math.abs(this.leanCur) < 0.003) this.leanCur = 0

    // v22: возврат головы после свободного обзора — плавный (~0.15 с),
    // не дёргает камеру рывком
    if (!this.freeLook) {
      if (this.freeYaw !== 0) {
        this.freeYaw *= Math.exp(-dt * 15)
        if (Math.abs(this.freeYaw) < 0.002) this.freeYaw = 0
      }
      if (this.freePitch !== 0) {
        this.freePitch *= Math.exp(-dt * 15)
        if (Math.abs(this.freePitch) < 0.002) this.freePitch = 0
      }
    }

    // viewmodel анимация
    this.updateViewModel(dt)
  }

  private updateGround(dt: number) {
    // за рулём позицию синхронизирует транспорт; v36: за станковым
    // «УТЁСом» игрок стоит на месте — наводка только взглядом;
    // v45: на аттракционе — позицию держит RideSystem (катание)
    if (this.driving || this.manning || this.riding) return
    const k = this.keys
    let mx = 0, mz = 0
    if (k['KeyW']) mz += 1
    if (k['KeyS']) mz -= 1
    if (k['KeyA']) mx -= 1
    if (k['KeyD']) mx += 1

    this.crouched = !!k['KeyC'] && !this.prone && !this.kneel
    // v15: спринт требует выносливости; блок до 25% после полного
    // исчерпания — бег становится ресурсом, а не «зажал Shift и forgot».
    // Порог > 0 (а не > 1): иначе у нуля возникало бы «дрожание»
    // спринт↔реген и блокировка никогда не включалась
    if (this.sprintLock && this.stamina >= 25) this.sprintLock = false
    const wantSprint = !!k['ShiftLeft'] && mz > 0 && !this.crouched && !this.prone && !this.kneel && !this.ads
    this.sprinting = wantSprint && !this.sprintLock && this.stamina > 0
    if (this.sprinting) {
      // v239 «ЗИМА»: бег по снегу — выносливость тратится на 30% быстрее
      this.stamina = Math.max(0, this.stamina - dt * 9 * (this.snowSink > 0.02 ? 1.3 : 1))
      if (this.stamina <= 0) { this.stamina = 0; this.sprintLock = true; this.sprinting = false }
    } else if (this._breathHold && this.ads) {
      // v260 «ДЫХАНИЕ»: задержка дыхания в прицеле — тратит стамину
      // (дышать тяжело — ресурс тот же, что у бега); в долг — тряска
      this.stamina = Math.max(0, this.stamina - dt * 10)
      if (this.stamina <= 0) { this.stamina = 0; this._breathDebt = 2.2 }
    } else {
      // буст > 30 — как энергетик: дыхание восстанавливается быстрее
      const moving = mz !== 0 || mx !== 0
      const regen = (this.crouched || this.prone || this.kneel) ? 14 : moving ? 7 : 11
      this.stamina = Math.min(100, this.stamina + dt * regen * (this.boost > 30 ? 1.4 : 1))
    }
    // v260 «ДЫХАНИЕ»: фазы — свободное дыхание (Shift в ADS — держим),
    // кислородный долг после истощения (усиленная тряска, выдохни)
    this._breathHold = this.ads && !!k['ShiftLeft'] && this._breathDebt <= 0 && this.stamina > 0
    if (this._breathDebt > 0) this._breathDebt = Math.max(0, this._breathDebt - dt)

    const boostSpeed = this.boost > 50 ? 1.08 : 1
    let speed = this.prone ? 1.6 : this.kneel ? 2.4 : this.crouched ? 3.1 : this.sprinting ? 8.6 : 5.5
    if (this.ads) speed *= 0.6
    if (this.healTimer > 0 || this.reloadTimer > 0) speed *= 0.65
    // в воде плывём медленнее (на мосту — как на суше: v10 groundHeight;
    // v12 — с учётом высоты ног: ПОД мостом тоже вода, а не «суша-палуба»;
    // v55 «ПРИЛИВ» — и в водохранилище «ТИХОЕ»: уровень из waterSurfaceAt)
    // v56 БАГФИКС «×0.52 по СУХОМУ пирсу»: waterTh считался через
    // groundHeight — он знает мосты, но НЕ коллайдеры пирсов/гребня:
    // на настиле «ТИХОГО» (7.25) под ногами террен 3.7..6.2 < 6.7 —
    // «вода», и игрок ходил по доскам со скоростью пловца. То же жило
    // и у морских пирсов (Каменка/санаторий: террен под настилом < 0.2).
    // Теперь — floorHeight: настил/гребень/палуба СУХИЕ, брод и плавание — честно медленные
    const wsSpd = waterSurfaceAt(this.pos.x, this.pos.z)
    const waterTh = floorHeight(this.pos.x, this.pos.z, this.pos.y + 0.3)
    if (wsSpd !== null && waterTh < wsSpd + 0.2) speed *= 0.52
    speed *= boostSpeed
    // v239 «ЗИМА»: снег вязнет — шаг −22%, бег −28% (ноги тонут);
    // лёд замедления не даёт (зато скользит — ниже). На палубе моста
    // и на полу дома снега нет — там летняя скорость
    const wIceTop = isWinter() ? iceTopAt(this.pos.x, this.pos.z) : null
    const wSurf = winterSurfaceAt(this.pos.y, wIceTop)
    if (wSurf === 'snow') speed *= this.sprinting ? 0.72 : 0.78
    this.snowSink += ((wSurf === 'snow' ? 0.06 : 0) - this.snowSink) * Math.min(1, dt * 6)
    // v243 «СУГРОБЫ»: пешеход ВЯЗНЕТ в сугробе — до −55% скорости и
    // погружение по пояс (sink до 0.5 м; game.ts подключает колбэк
    // из DriftManager.sinkAt). Сани не вязнут — их нет в этой ветке
    const driftSink = this.onDriftSink?.(this.pos.x, this.pos.z) ?? 0
    if (driftSink > 0.03) {
      speed *= 1 - 0.55 * driftSink
      this.snowSink += (driftSink * 0.5 - this.snowSink) * Math.min(1, dt * 4) * Math.min(1, driftSink * 3)
    }

    const len = Math.hypot(mx, mz)
    let moveX = 0, moveZ = 0
    let vx = 0, vz = 0
    if (len > 0) {
      mx /= len; mz /= len
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
      // вперёд = -Z в локальных координатах
      moveX = (mx * cos - mz * sin)
      moveZ = (-mx * sin - mz * cos)
      vx = moveX * speed
      vz = moveZ * speed
    }
    // v239 «ЗИМА»: на льду тело несёт ИНЕРЦИЯ — скорость догоняет
    // ввод медленно (разгон/поворот с запаздыванием), после
    // отпускания клавиш игрок скользит ещё 2-4 с. Снег/лето: скорость
    // следует за вводом мгновенно (как до v239)
    const sliding = isWinter() && (wSurf === 'ice' || Math.hypot(this.slideX, this.slideZ) > 0.04)
    if (sliding) {
      const onIce = wSurf === 'ice'
      const rate = len > 0 ? (onIce ? 2.4 : 12) : (onIce ? 0.6 : 10)
      const f = 1 - Math.exp(-rate * dt)
      this.slideX += (vx - this.slideX) * f
      this.slideZ += (vz - this.slideZ) * f
      vx = this.slideX
      vz = this.slideZ
    } else {
      this.slideX = 0
      this.slideZ = 0
    }
    const vSpd = Math.hypot(vx, vz)
    if (len > 0 || vSpd > 0.04) {
      const ux = vSpd > 0 ? vx / vSpd : 0
      const uz = vSpd > 0 ? vz / vSpd : 0
      // движение подтактами (≤0.22 м за такт): стены нельзя «проскочить»
      // ни на каком FPS, коллизия решается на каждом подтакте
      const dist = vSpd * dt
      const steps = Math.max(1, Math.min(24, Math.ceil(dist / 0.22)))
      for (let s = 0; s < steps; s++) {
        this.pos.x += ux * dist / steps
        this.pos.z += uz * dist / steps
        resolveCollisions(this.pos, 0.33, 1.8, this.pos.y)
      }
      // v239 «ЗИМА»: СЛЕДЫ — каждый полушаг печатает одну ногу
      // (лево/право чередуются), носок по ходу движения
      if (wSurf === 'snow' && len > 0) {
        this.printDist += vSpd * dt
        const half = (this.sprinting ? 2.6 : this.crouched ? 3.4 : 2.0) / 2
        if (this.printDist >= half) {
          this.printDist = 0
          this.printSide = -this.printSide
          const lx = uz * this.printSide * 0.13
          const lz = -ux * this.printSide * 0.13
          this.onFootprint?.(this.pos.x + ux * 0.22 + lx, this.pos.y, this.pos.z + uz * 0.22 + lz, Math.atan2(ux, uz))
        }
      }
    }
    if (len > 0) {
      // шаги
      this.stepDist += vSpd * dt
      const stepLen = this.sprinting ? 2.6 : this.crouched ? 3.4 : 2.0
      if (this.stepDist > stepLen) {
        this.stepDist = 0
        // v219 «АРЕНА»: шаги по МАТЕРИАЛУ — металл/дерево/земля/бетон/вода.
        // Порядок: мост-палуба (металл) > пол этажа (дерево) > вода >
        // подземка (бетон) > асфальт-мост (бетон) > трава по умолчанию
        this.audio.footstep(this.sprinting, this.stepSurface())
      }
    }

    // v240 «СВЕЖИЙ СНЕГ»: пар дыхания на морозе. Темп: стоя — редкие
    // клубы каждые ~3.4 с, шаг ~2.4 с, бег ~1.5 с (дышится чаще),
    // после спринта (stamina < 55%) — «пар изо рта» ещё чаще. Клуб
    // летит вперёд-вверх от лица по вектору взгляда со скоростью
    // выдоха, в ветер его сносит. Печать только в зимнем режиме и
    // не под водой (state 'ground' — сухопутная жизнь)
    if (isWinter() && this.state === 'ground') {
      const effort = this.sprinting ? 1 : len > 0 ? 0.45 : 0
      const tired = this.stamina < 55 ? 0.5 : 0
      this.breathT += dt * (0.30 + effort * 0.42 + tired * 0.28)
      if (this.breathT >= 1) {
        this.breathT = 0
        const d = this.lookDir()
        const eye = this.pos.y + (this.crouched || this.prone ? this.eyeCur : this.eyeH) - 0.12
        const power = 0.55 + effort * 0.45 + tired * 0.25
        this.onBreath?.(this.pos.x + d.x * 0.25, eye, this.pos.z + d.z * 0.25,
          d.x * 0.85, 0.34 + d.y * 0.5, d.z * 0.85, Math.min(1.25, power))
      }
    }

    // v12: динамический прицел — плавный признак движения
    this.moveBlend += ((len > 0 ? 1 : 0) - this.moveBlend) * Math.min(1, dt * 7)

    // v17 «ШТОРМА» — ЗАГЛЯДЫВАНИЕ Q/E (hold): цель выноса, стена
    // ограничивает (рейкаст от глаз вправо/влево на 0.6 м)
    {
      let want = 0
      if (k['KeyQ']) want -= 1
      if (k['KeyE']) want += 1
      if (want !== 0) {
        const base = new THREE.Vector3(this.pos.x, this.pos.y + (this.crouched ? this.eyeCur : this.eyeH) - 0.1, this.pos.z)
        const dir = this.rightVec().multiplyScalar(want)
        const hit = raycastColliders(base, dir, 0.62)
        if (hit && hit.dist < 0.55) {
          // до стены — максимум 85% дистанции, но не меньше нуля
          want = Math.sign(want) * Math.max(0, (hit.dist - 0.1) / 0.45)
        }
      }
      this.leanTarget = want
    }

    // гравитация и прыжок (лёжа не встаём в прыжок)
    const floorY = floorHeight(this.pos.x, this.pos.z, this.pos.y)
    if (this.grounded && k['Space'] && this.prone) {
      // v285 «ПЕРЕКАТ ЛЁЖА»: Space в prone — не прыжок, а ролл:
      // ФРОНТ нажатия (не удержание — иначе ролл каждый кадр),
      // сигнал в game.ts (там разовый клип Rifle_Prone_Roll +
      // рывок корпуса в сторону движения / назад на месте)
      if (!this.spaceWasDown && this.onProneRoll) this.onProneRoll()
    }
    this.spaceWasDown = !!k['Space']
    if (this.grounded && k['Space'] && !this.crouched && !this.prone && !this.kneel) {
      this.vel.y = 5.8
      this.grounded = false
    }
    if (!this.grounded) {
      // v12 «НОСОМ В ВОДУ»: вход в воду гасит вертикальную скорость —
      // иначе падение в залив «разгонялось» до дна и при выходе
      // на берег игрок получал удар несуществующей скорости
      // v55: и озеро «ТИХОЕ» — поверхность из waterSurfaceAt
      const wsFall = waterSurfaceAt(this.pos.x, this.pos.z)
      const inWater = wsFall !== null && this.pos.y < wsFall + 0.8
      if (inWater && this.vel.y < -3) this.vel.y = -3
      this.vel.y -= 16 * dt
      this.pos.y += this.vel.y * dt
      // v58 «ДЕСАНТ»: обрыв/крыша/вышка ВЫШЕ 6 м — уже СВОБОДНОЕ
      // ПАДЕНИЕ (настоящая физика, автораскрытие на 110 м, посадка с
      // фларе), а не «планавт» с уроном при касании. С вышки десанта,
      // гребня плотины, крыши или из ИКАРА можно спасаться парашютом;
      // до 6 м — обычный короткий прыжок без купола (как было)
      if (this.pos.y - floorY > 6 && this.vel.y < -3.5) {
        this.ffVel.set(0, this.vel.y, 0)
        this.chutePhase = 'flying'
        this.flareT = -1
        this.setState('freefall')
        return
      }
      // v11: приземление только при ПАДЕНИИ (vel.y ≤ 0) — прыжок под
      // низким потолком не «прилипает» к полу сверху. Пол выше ног
      // не более чем на 0.7 (правило floorHeight), так что приземление
      // рядом со ступенью/кромкой — честный шаг на неё, а не телепорт
      if (this.vel.y <= 0 && this.pos.y <= floorY) {
        // v12 «ПАДЕНИЕ»: урон от удара о землю. Безопасно до ~4.5 м
        // (12 м/с); вода (пол < 0.2) гасит скорость — с моста можно нырять
        // v55: пол ниже зеркала воды — тоже «вода» (нырок с гребня
        // в «ТИХОЕ» безопасен, как и в море)
        const wsDmg = waterSurfaceAt(this.pos.x, this.pos.z)
        const safeFloor = wsDmg === null ? 0.2 : wsDmg + 0.2
        const impactV = -this.vel.y
        if (impactV > 12 && floorY > safeFloor) {
          const dmg = (impactV - 12) * 4
          this.hp -= dmg
          const killed = this.hp <= 0
          if (killed) { this.hp = 0; this.setState('dead') }
          this.onFallDamage?.(dmg, killed)
        }
        this.pos.y = floorY
        this.vel.y = 0
        this.grounded = true
      }
    } else {
      // v11 «ВЫСОТА»: прилипание к полу.
      // Вверх (ступень ≤ 0.55) — МГНОВЕННО: раньше плавное подтягивание
      // (dt·18) отставало от шага — ступень впереди «прорастала» в стену,
      // подъём дёргался, а между верхней ступенью и перекрытием
      // можно было провалиться насквозь.
      // Вниз до 0.65 м — тоже мгновенно (плавный спуск по лестнице
      // и пандусу), глубже — отрываемся от пола (крыша, обрыв).
      const dy = floorY - this.pos.y
      if (dy >= -0.65) {
        this.pos.y = floorY
      } else {
        this.grounded = false
        this.vel.y = 0
      }
    }

    // коллизии
    resolveCollisions(this.pos, 0.33, 1.8, this.pos.y)

    // вода — плаваем: тело погружено, глаза над поверхностью
    // v55: уровень — из waterSurfaceAt (море 0 / «ТИХОЕ» 6.5)
    const wsSwim = waterSurfaceAt(this.pos.x, this.pos.z)
    if (wsSwim !== null && this.pos.y < wsSwim + 0.5) {
      this.pos.y = Math.max(this.pos.y, wsSwim - 1.25)
    }
  }

  private updateFreefall(dt: number) {
    const k = this.keys
    // ---- v58 «ДЕСАНТ»: физика свободного падения «как в реале» ----
    // Тело: сила тяжести 25 м/с² против квадратичного сопротивления
    // воздуха → терминальная скорость. Поза — из наклона взгляда:
    // стабильно «на пузе» 52 м/с, пике носом вниз — до 82 м/с
    const dir = this.lookDir()
    const dive = Math.max(0, Math.min(1, (-this.pitch - 0.35) / 0.75))
    const vTerm = 52 + dive * 30
    const vy0 = this.ffVel.y
    // сила тяжести ТЯНЕТ ВНИЗ (−25), квадратичное сопротивление
    // растёт как (v/vTerm)² — на терминале они равны → скорость
    // стабилизируется (пузо 52 / пике 82 м/с)
    const ay = -25 * (1 - (vy0 / vTerm) * (vy0 / vTerm))
    // v272 БАГФИКС (аудит): был жёсткий кламп Math.max(-vTerm, ...) —
    // при смене позы взглядом (пике 82 → «пузо» 52) vTerm падал
    // мгновенно, и кламп обрезал 30 м/с за ОДИН кадр — видимый рывок.
    // Но ay уже честно тормозит квадратично (при vy быстрее терминала
    // ay положителен: 82/52 даёт +37 м/с² — перестроение ~0.8 с,
    // как реальный переход в «пузо»). Верхний кламп +4 (не улетать
    // вверх) остаётся; ускорение из медленного к терминалу вниз —
    // тоже плавное (разгон пике ~1.2 с), как в реале.
    this.ffVel.y = Math.min(4, vy0 + ay * dt)
    // трек телом: [WASD] отклоняет тело — разгон 12 м/с² до 17 м/с
    // (в пике — до 24, тело «пронизывает» поток); без управления —
    // поток плавно тормозит дрейф (раньше: телепорт 34 м/с по взгляду)
    // v59 БАГФИКС «трек [W] разгоняется СВЕРХ капа»: ускорение трека
    // 12 м/с² обгоняло сгорание излишка 8 м/с² — с зажатым [W] в
    // падении горизонтальная скорость ползла НАД капом (+2 м/с
    // каждую секунду: 10 с трека ≈ 51 м/с — быстрее самолёта).
    // Теперь лимит кадра известен ДО ускорения: allowed = кап, если
    // были ниже него; иначе прошлая скорость минус сгорание 8 м/с²
    // (наследованные 52 борта честно гаснут и с управлением)
    const capH = 17 + dive * 7
    const hSpd0 = Math.hypot(this.ffVel.x, this.ffVel.z)
    const allowed = Math.max(capH, hSpd0 - 8 * dt)
    let mx = 0, mz = 0
    if (k['KeyW']) { mx += dir.x; mz += dir.z }
    if (k['KeyS']) { mx -= dir.x; mz -= dir.z }
    if (k['KeyA']) { mx += dir.z; mz -= dir.x }
    if (k['KeyD']) { mx -= dir.z; mz += dir.x }
    const mlen = Math.hypot(mx, mz)
    if (mlen > 0) {
      this.ffVel.x += mx / mlen * 12 * dt
      this.ffVel.z += mz / mlen * 12 * dt
    } else {
      const drag = Math.min(1, 0.35 * dt)
      this.ffVel.x -= this.ffVel.x * drag
      this.ffVel.z -= this.ffVel.z * drag
    }
    const hSpd = Math.hypot(this.ffVel.x, this.ffVel.z)
    if (hSpd > allowed) {
      const sc = allowed / hSpd
      this.ffVel.x *= sc
      this.ffVel.z *= sc
    }
    this.pos.x += this.ffVel.x * dt
    this.pos.z += this.ffVel.z * dt
    this.pos.y += this.ffVel.y * dt
    // v59 БАГФИКС «паранашют летит сквозь стены»: падение/купол
    // НИКОГДА не резолвили горизонтальные коллизии — планирование
    // на 10–13 м/с в стену дома ниже крыши заносило ВНУТРЬ
    // (посадка на перекрытие без дверей — чит-вход в крепости).
    // Выталкиваемся тем же резолвером, что и на земле; при ударе
    // слегка гасим горизонтальную скорость (ощущение удара)
    const rcFf = resolveCollisions(this.pos, 0.33, 1.8, this.pos.y)
    if (rcFf.hit) {
      this.ffVel.x *= 0.88
      this.ffVel.z *= 0.88
    }
    // v49 БАГФИКС «приводнение на дно»: свободное падение над глубокой
    // водой «приземлялось» по ДНУ (terrainHeight −5..−8): под куполом
    // камера погружалась на 1–2 с. Теперь встреча с зеркалом воды —
    // уже посадка в режим плавания (глаза у поверхности).
    // v55: и озеро — зеркало из waterSurfaceAt (6.5)
    const wsF = waterSurfaceAt(this.pos.x, this.pos.z)
    if (wsF !== null && this.pos.y <= wsF + 0.02) {
      // v59 БАГФИКС «мелководье даром»: пике 82 м/с в 20 см воды у
      // кромки считалось безвредным приводнением — мель мельче
      // 0.55 м гасит скорость как ТВЁРДОЕ (в реале мелководье не
      // щадит); глубже — честное приводнение без урона
      const depthF = wsF - terrainHeight(this.pos.x, this.pos.z)
      if (depthF < 0.55) {
        this.pos.y = terrainHeight(this.pos.x, this.pos.z)
        this.landOn(false)
        return
      }
      this.pos.y = Math.max(terrainHeight(this.pos.x, this.pos.z), wsF - 1.25)
      this.vel.set(0, 0, 0)
      this.landOn(true)
      return
    }
    // v58 БАГФИКС «автораскрытие над крышей»: AGL считался по РЕЛЬЕФУ
    // (groundHeight) — над высоткой/вышкой парашют получал команду
    // «рано» по рельефу, но поздно по КРЫШЕ: свободное падение
    // заканчивалось бетонным касанием на 40+ м/с без купола.
    // Теперь AGL — минимум по рельефу И перекрытиям (floorHeight)
    const floorY = floorHeight(this.pos.x, this.pos.z, this.pos.y)
    const agl = this.pos.y - floorY
    if (agl < 110) {
      // автораскрытие (110 м: с 60 м/с падения раскрытие съедает
      // ~40 м высоты — «соскочил низко» остаётся риском игрока)
      this.openParachute()
    }
    if (this.pos.y <= floorY) {
      this.pos.y = floorY
      this.landOn(false)
    }
  }

  private updateParachute(dt: number) {
    const k = this.keys
    this.chuteT += dt

    // ---- ФАЗА 1 «СОСИСКА»: купол вышел из ранца, стропы
    // натягиваются — сопротивление мизерное, скорость почти та же ----
    if (this.chutePhase === 'snivel') {
      this.ffVel.y += Math.abs(this.ffVel.y) * 0.05 * dt
      this.pos.x += this.ffVel.x * dt
      this.pos.z += this.ffVel.z * dt
      this.pos.y += this.ffVel.y * dt
      if (this.chuteT > 0.35) { this.chutePhase = 'inflate'; this.chuteT = 0 }
    } else if (this.chutePhase === 'inflate') {
      // ---- ФАЗА 2 «НАПОЛНЕНИЕ»: купол «ХЛОПАЕТ» — резкое
      // торможение (рывок ~3 g), горизонтальную скорость
      // купол гасит наполовину (реальный «кайтерский» снос) ----
      const kk = Math.min(1, dt / 0.28)
      this.ffVel.y += (-6.5 - this.ffVel.y) * kk
      this.ffVel.x *= 1 - Math.min(1, dt / 0.6)
      this.ffVel.z *= 1 - Math.min(1, dt / 0.6)
      this.pos.x += this.ffVel.x * dt
      this.pos.z += this.ffVel.z * dt
      this.pos.y += this.ffVel.y * dt
      if (this.chuteT > 0.75) {
        this.chutePhase = 'flying'
        this.chuteT = 0
        this.chVy = this.ffVel.y
        this.chVel.set(this.ffVel.x, this.ffVel.z)
        this.flareT = -1
        this.bank = 0
      }
    } else {
      // ---- ФАЗА 3 «ПОЛЁТ»: планирующее крыло-купол ----
      // Разворот стропами: [A]/[D] крутят СИСТЕМУ (курс меняется
      // с креном — как у настоящего парашюта), а не «боковая тяга»
      const turn = (k['KeyD'] === true ? 1 : 0) - (k['KeyA'] === true ? 1 : 0)
      this.yaw += -turn * 1.15 * dt
      this.bank += (-turn * 0.55 - this.bank) * Math.min(1, dt * 3)
      // v58 БАГФИКС «КУПОЛ ЛЕТИТ ЗАДОМ НАПЕРЁД»: конвенция игрока —
      // forward = (−sin yaw, −cos yaw) (как lookDir/ходьба!), а купол
      // сначала считался по (sin, cos) — летел ПРОТИВ взгляда
      // (поймано живым тестом: [W] на марше уводил игрока на запад)
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw)
      // тяга стропами: [W] — глубокая тяга (быстро, но сыпемся),
      // [S] — тормоз (медленно и плавно), нейтраль ~10 м/с
      // вертикальная скорость — ОТРИЦАТЕЛЬНАЯ (снижение)
      const drive = k['KeyW'] === true
      const brake = k['KeyS'] === true
      let fTgt = 10, vTgt = -5.0
      if (drive) { fTgt = 13; vTgt = -6.3 }
      else if (brake) { fTgt = 5.5; vTgt = -3.9 }
      if (turn !== 0) { fTgt += 1.5; vTgt -= 1.6 }   // разворот сыплется — честно
      // ВЫРАВНИВАНИЕ (фларе): купол резко тормозится и «подхватывает» —
      // полсекунды почти нулевой вертикальной скорости (даже лёгкий
      // набор); передержал дольше 1.1 с — срыв, купол проседает
      // заметно жёстче
      if (this.flareT >= 0) {
        this.flareT += dt
        const t = this.flareT
        if (t < 1.1) {
          fTgt = Math.max(0.8, 10 - t * 12)
          vTgt = t < 0.55 ? 0.4 : -1.2
        } else {
          fTgt = 1.5
          vTgt = -6.0   // срыв: просадка (жёстче обычного снижения)
        }
      }
      // инерция системы (маятник): скорость ПОДТЯГИВАЕТСЯ к цели,
      // а не телепортируется — купол не меняет режим мгновенно
      const kL = Math.min(1, dt * 2.2)
      this.chVel.x += (fx * fTgt - this.chVel.x) * kL
      this.chVel.y += (fz * fTgt - this.chVel.y) * kL
      this.chVy += (vTgt - this.chVy) * Math.min(1, dt * 1.6)
      this.pos.x += this.chVel.x * dt
      this.pos.z += this.chVel.y * dt
      this.pos.y += this.chVy * dt
    }
    // v59 БАГФИКС «купол летит сквозь стены» (см. updateFreefall):
    // резолвим горизонталь во ВСЕХ фазах купола (сосиска/наполнение/
    // полёт) — врезался в стену — чуть гасим снос
    {
      const rcCh = resolveCollisions(this.pos, 0.33, 1.8, this.pos.y)
      if (rcCh.hit) {
        this.chVel.x *= 0.85
        this.chVel.y *= 0.85
        this.ffVel.x *= 0.85
        this.ffVel.z *= 0.85
      }
    }

    // v49 БАГФИКС: купол над глубокой водой опускался ПОД поверхность
    // до самого дна — теперь приводнение = посадка в плавание
    // v55: и озеро — зеркало из waterSurfaceAt
    const wsP = waterSurfaceAt(this.pos.x, this.pos.z)
    if (wsP !== null && this.pos.y <= wsP + 0.02) {
      // v59: мель < 0.55 м под куполом — как твёрдая поверхность
      // (без фларе — жёсткая посадка с уроном; глубже — приводнение)
      const depthP = wsP - terrainHeight(this.pos.x, this.pos.z)
      if (depthP < 0.55) {
        this.pos.y = terrainHeight(this.pos.x, this.pos.z)
        this.landOn(false)
        return
      }
      this.pos.y = Math.max(terrainHeight(this.pos.x, this.pos.z), wsP - 1.25)
      this.landOn(true)
      return
    }
    // v10: приземляемся и на палубу моста; v11 — и на крыши/перекрытия
    const floorY = floorHeight(this.pos.x, this.pos.z, this.pos.y)
    if (this.pos.y <= floorY) {
      this.pos.y = floorY
      this.landOn(false)
    }
  }

  openParachute() {
    if (this.state === 'freefall') {
      this.setState('parachute')
      this.chutePhase = 'snivel'
      this.chuteT = 0
      this.flareT = -1
      this.audio.parachute()
    }
  }

  /** v58: ВЫРАВНИВАНИЕ (фларе) — [ПРОБЕЛ] под куполом у земли */
  flare() {
    if (this.state === 'parachute' && this.chutePhase === 'flying' && this.flareT < 0) {
      this.flareT = 0
    }
  }

  /** v58: высота над «опорой» (крыша/палуба/рельеф — по floorHeight) */
  agl(): number {
    const f = floorHeight(this.pos.x, this.pos.z, this.pos.y)
    const ws = waterSurfaceAt(this.pos.x, this.pos.z)
    const base = ws !== null && this.pos.y > ws ? Math.max(f, ws) : f
    return Math.max(0, this.pos.y - base)
  }

  /** v58: вертикальная скорость (для HUD и звука ветра) */
  vspeed(): number {
    if (this.state === 'freefall') return this.ffVel.y
    if (this.state === 'parachute') {
      return this.chutePhase === 'flying' ? this.chVy : this.ffVel.y
    }
    return 0
  }

  /** v58: горизонтальная скорость (для HUD) */
  hspeed(): number {
    if (this.state === 'freefall') return Math.hypot(this.ffVel.x, this.ffVel.z)
    if (this.state === 'parachute') {
      return this.chutePhase === 'flying'
        ? this.chVel.length()
        : Math.hypot(this.ffVel.x, this.ffVel.z)
    }
    return 0
  }

  /**
   * v58 «ДЕСАНТ»: посадка с оценкой касания — мягкая (фларе в окне,
   * скорость погашена) / жёсткая (урон от вертикальной и
   * горизонтальной скорости) / в воду (без урона — плавание)
   */
  private landOn(water: boolean) {
    const underCanopy = this.state === 'parachute'
    // v59 БАГФИКС «скорость посадки из прошлогоднего снега»: chVy
    // присваивается только при переходе inflate→flying — касание
    // ЗЕМЛИ в фазе наполнения читало chVy=0: тост «МЯГКАЯ ПОСАДКА
    // 0.0 м/с» при фактическом ударе 6 м/с (без урона!). Теперь в
    // незакрытых фазах — честная текущая ffVel.y (как в vspeed())
    const vy = underCanopy && this.chutePhase === 'flying' ? this.chVy : this.ffVel.y
    const vh = underCanopy && this.chutePhase === 'flying'
      ? this.chVel.length()
      : Math.hypot(this.ffVel.x, this.ffVel.z)
    const vs = Math.abs(vy)
    let dmg = 0
    let soft = false
    if (water) {
      // в воду — ногами вперёд, урона нет
      soft = true
    } else if (underCanopy) {
      // фларе в окне (≤1.5 с) и скорости погашены — «сел как в учебнике»
      soft = this.flareT >= 0 && this.flareT < 1.5 && vs < 3.2 && vh < 4.5
      if (!soft) {
        dmg = Math.min(40, Math.max(0, vs - 5.2) * 4.2 + Math.max(0, vh - 8) * 1.5)
      }
    } else {
      // приземление в свободном падении (не успел раскрыть) — жёстко
      dmg = Math.min(85, Math.max(0, (vs - 12) * 3))
    }
    if (dmg > 0) this.takeDamage(dmg, false)
    this.lastLanding = { soft: soft || dmg <= 0.01, dmg, vy: +vs.toFixed(1), vh: +vh.toFixed(1), water }
    this.onLanding?.(this.lastLanding)
    this.flareT = -1
    this.chutePhase = 'flying'
    if (this.hp <= 0) return // разбился — state уже 'dead'
    this.land()
  }

  private land() {
    this.setState('ground')
    this.grounded = true
    this.vel.set(0, 0, 0)
    this.ffVel.set(0, 0, 0)
    this.chVel.set(0, 0)
    this.chVy = 0
    this.bank = 0
  }

  // ------------------------------------------------------------
  // Стрельба (вызывается из game.ts при ЛКМ)
  // ------------------------------------------------------------
  tryFire(): boolean {
    // v22: голова свёрнута свободным обзором — стрелять нельзя
    // (ствол смотрит по корпусу, прицел скрыт)
    if (this.freeLook) return false
    if (this.state !== 'ground' || this.driving) return false
    // v36 «КАРАУЛ»: за станковым «УТЁСом» — очередь через делегат
    // (лента/перегрев/наведение — в game.ts). freeLook выше уже
    // отсёк случай «голова свёрнута» — пули не летят против взгляда
    if (this.manning) {
      // v52 БАГФИКС «ПЕРЕВЯЗКА + ОЧЕРЕДЬ»: ветка турели стояла ДО
      // гейта healTimer — за «УТЁСОМ» можно было перевязываться и
      // одновременно поливать огнём (любое оружие при лечении
      // блокируется). Лечение глушит и турель
      if (this.healTimer > 0) return false
      this.onTurretFire?.()
      return true
    }
    if (this.fireCooldown > 0 || this.reloadTimer > 0 || this.switchTimer > 0 || this.healTimer > 0) return false
    const w = this.activeWeapon()
    const slot = this.activeSlotData()
    // v25 «ЗЕНИТ»: бинокль — предмет наблюдателя: не стреляет и не
    // «клацает» пустым (весь смысл — ПКМ: 9х оптика). Смена оружия — клавишей
    if (w.cls === 'binocular') return false
    if (w.cls === 'melee') {
      this.fireCooldown = w.rof
      this.vmRecoil = 1
      this.onMelee?.()
      return true
    }
    if (slot.mag <= 0) {
      this.audio.click()
      this.fireCooldown = 0.3
      this.tryReload()
      return false
    }
    slot.mag--
    this.fireCooldown = w.rof
    this.vmRecoil = Math.min(2, this.vmRecoil + 1)
    // v85: анимированному стволу — рывок затвора (клип Fire)
    this.vmAnimFireT = 0.25
    this.stats.shotsFired++
    const eff = this.effectiveStats()
    // v23 БАГФИКС «выстрел выше прицела»: направление выстрела считалось
    // ПОСЛЕ подброса отдачи — каждый одиночный выстрел уходил выше
    // перекрестия на 1.3×отдачи (РПГ на 25 м — на 1.8 м, снайперка —
    // на 0.7 м). Теперь пуля/ракета летит по прицелу НА МОМЕНТ клика,
    // а подброс камеры влияет на СЛЕДУЮЩИЙ выстрел (как в жанре:
    // очередь «лестницей», одиночный — точный)
    const dir = this.lookDir()
    // v49 БАГФИКС «прицел врал игроку»: полоса движения (moveBlend)
    // раздувала ДИНАМИЧЕСКОЕ ПЕРЕКРЕСТИЕ до +90% (game.ts spreadNow),
    // но в реальный разброс не входила — бег-и-стрельба была лазерной,
    // а честно остановившийся игрок зря «страдал» визуально. Теперь
    // HUD и пуля считают по ОДНОЙ формуле (движение + спринт + стойка)
    // v54: динамические множители (ADS/спринт/движение) вынесены в
    // eff.spreadDyn — теперь ОДНА формула и для дробовиков (раньше
    // конус дроби их полностью игнорировал)
    const spread = w.spread * eff.spreadMul * eff.stanceMul * eff.spreadDyn
    // v49 БАГФИКС «двойной конус дробовика»: базовый джиттер применялся
    // и к дробовикам, а fireHitscan ДОБАВЛЯЛ per-pellet ×2.5 — конус
    // размазывался вдвое, и все 9 дробин несли ОДИН общий сдвиг от
    // точки прицеливания. Для pellets>1 джиттер живёт ТОЛЬКО в
    // fireHitscan — девять НЕЗАВИСИМЫХ дробин
    if ((w.pellets ?? 1) <= 1) {
      dir.x += (Math.random() - 0.5) * spread * 2
      dir.y += (Math.random() - 0.5) * spread * 2
      dir.z += (Math.random() - 0.5) * spread * 2
      dir.normalize()
    }
    // подброс камеры (компенсатор гасит отдачу) — уже ПОСЛЕ выстрела
    this.pitch += w.recoil * eff.recoilMul * (0.7 + Math.random() * 0.6)
    this.yaw += (Math.random() - 0.5) * w.recoil * eff.recoilMul * 0.4
    // v51 БАГФИКС «пуля выше прицела в длинной очереди»: кламп ±1.45
    // жил только в onMouseMove/viewPitch — мышь ре-клампит при ДВИЖЕНИИ,
    // а в очереди без движения камеры pitch от отдачи уходил выше —
    // камера замирала у «потолка», а lookDir() (пули!) продолжал
    // задираться выше перекрестия. Клампим сразу после сложения
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch))
    this.onShot?.(w, dir, this.eyePos(), eff)
    // v23 «ГОРН»: у РПГ свой звук запуска (в game.fireRocket) —
    // обычный выстрел не играем; v61 «ЗАРНИЦА»: у сигнальной — свой
    // (audio.flareShot в game.fireFlare)
    // v260 «ЭХО»: в застройке выстрел отдаётся от стен — игрок
    // рядом с домами? (ближайшая локация с kind жилой/городской)
    if (w.cls !== 'launcher' && w.cls !== 'flare') {
      const env = this._inTown() ? 'town' : 'field'
      this.audio.gunshot(w.cls, 0, 0, eff.silenced, env)
    }
    // вспышка на дуле активной модели (глушитель — слабая и короткая)
    if (this.vmFlash) {
      const fm = this.vmFlash.material as THREE.MeshBasicMaterial
      fm.opacity = eff.silenced ? 0.28 : 0.95
      this.vmFlash.scale.setScalar(eff.silenced ? 0.4 : 0.8 + Math.random() * 0.8)
    }
    return true
  }

  tryReload() {
    const w = this.activeWeapon()
    if (w.cls === 'melee' || !w.ammo) return false
    const slot = this.activeSlotData()
    const eff = this.effectiveStats()
    if (slot.mag >= eff.mag) return false
    if (this.inv.ammo[w.ammo] <= 0) return false
    if (this.reloadTimer > 0) return false
    this.reloadTimer = eff.reload
    this.audio.reload()
    return true
  }

  private finishReload() {
    const w = this.activeWeapon()
    const slot = this.activeSlotData()
    if (!w.ammo) return
    const eff = this.effectiveStats()
    const need = eff.mag - slot.mag
    const take = Math.min(need, this.inv.ammo[w.ammo])
    slot.mag += take
    this.inv.ammo[w.ammo] -= take
  }

  switchSlot(n: number) {
    if (n < 0 || n > 3) return
    if (this.inv.slots[n].weaponId === null) return
    if (this.inv.activeSlot === n) return
    this.inv.activeSlot = n
    this.reloadTimer = 0
    this.switchTimer = 0.45
    this.audio.click()
  }

  // ------------------------------------------------------------
  // Лечение
  // ------------------------------------------------------------
  useHeal(id: string): boolean {
    if (this.healTimer > 0) return false
    if (this.state !== 'ground') return false
    // v13 БАГФИКС: за рулём не лечимся (как и не стреляем) — сначала выйди
    if (this.driving) return false
    const h = HEALS[id]
    if (!h || (this.inv.heals[id] ?? 0) <= 0) return false
    if (h.kind === 'hp') {
      const cap = h.hpCap ?? 100
      if (this.hp >= cap) return false
      // v48: убрана недостижимая строка `hp>=100 && medkit` — cap
      // медпакета и так 100, первая проверка уже отсекает
    } else {
      if (this.boost >= 100) return false
    }
    this.healTimer = h.useTime
    this.healItemId = id
    this.audio.eat()
    return true
  }

  private finishHeal() {
    const id = this.healItemId
    this.healItemId = null
    if (!id) return
    const h = HEALS[id]
    if (!h || (this.inv.heals[id] ?? 0) <= 0) return
    this.inv.heals[id]--
    if (h.kind === 'hp') {
      const cap = h.hpCap ?? 100
      this.hp = Math.min(cap, this.hp + h.value)
      if (id === 'medkit') this.hp = 100
    } else {
      this.boost = Math.min(100, this.boost + h.value)
    }
  }

  cancelActions() {
    this.healTimer = 0
    this.healItemId = null
    this.reloadTimer = 0
  }

  // ------------------------------------------------------------
  // Урон
  // ------------------------------------------------------------
  takeDamage(dmg: number, headshot: boolean): number {
    const red = headshot ? [0, 0.3, 0.4, 0.55][this.inv.helmetLevel] : [0, 0.3, 0.4, 0.55][this.inv.vestLevel]
    const actual = dmg * (1 - red)
    this.hp -= actual
    if (this.hp <= 0) {
      this.hp = 0
      this.setState('dead')
    }
    return actual
  }

  zoneDamage(dps: number, dt: number) {
    this.hp -= dps * dt
    if (this.hp <= 0) { this.hp = 0; this.setState('dead') }
  }

  // ------------------------------------------------------------
  // Лут: подбор
  // ------------------------------------------------------------
  pickup(e: LootEntity, loot: LootManager): string | null {
    const item = e.item
    switch (item.kind) {
      case 'weapon': {
        const w = WEAPONS[item.id]
        if (!w) return null
        // куда кладём
        let slotIdx: number
        if (w.cls === 'pistol') slotIdx = 2
        else if (w.cls === 'melee') slotIdx = 3
        else {
          // основная: в пустой слот или активный
          if (this.inv.slots[0].weaponId === null) slotIdx = 0
          else if (this.inv.slots[1].weaponId === null) slotIdx = 1
          else slotIdx = this.inv.activeSlot <= 1 ? this.inv.activeSlot : 0
        }
        const oldWeapon = this.inv.slots[slotIdx]
        // если там было оружие — выбрасываем его вместе с модулями
        if (oldWeapon.weaponId && oldWeapon.weaponId !== 'fists') {
          const oldW = WEAPONS[oldWeapon.weaponId]
          // v15 БАГФИКС «бесконечные магазины»: раньше выброшенное
          // оружие теряло патроны в стволе, а подбираемое — всегда
          // давало ПОЛНЫЙ магазин: меняй-подбирай → бесконечные
          // патроны без тренчкота. Теперь магазин сохраняется в луте
          // v48 БАГФИКС «ИСПАРИВШИЕСЯ ПАТРОНЫ»: с «Удлинённым магазином»
          // ствол заряжался до 1.5×magSize, при выбросе лут нёс mag=45,
          // а при обратном подборе клампился к 30 — 15 РЕАЛЬНО взятых
          // из запаса патронов исчезали. Теперь излишек при выбросе
          // возвращается в запас, лут несёт только базовую ёмкость.
          let dropMag = oldWeapon.mag ?? 0
          if (dropMag > oldW.magSize) {
            if (oldW.ammo) this.inv.ammo[oldW.ammo] += dropMag - oldW.magSize
            dropMag = oldW.magSize
          }
          loot.spawn({ kind: 'weapon', id: oldWeapon.weaponId, amount: 0, weaponDef: oldW, mag: dropMag }, this.pos.x + 0.8, this.pos.y + 0.2, this.pos.z + 0.8)
          for (const att of oldWeapon.att) {
            loot.spawn({ kind: 'attach', id: att, amount: 0 }, this.pos.x + 1.4, this.pos.y + 0.2, this.pos.z + (Math.random() - 0.5))
          }
        }
        // v15: подбираем СВОЙ магазин (сколько было в стволе),
        // свежий с земли — полный (mag не задан)
        this.inv.slots[slotIdx] = { weaponId: item.id, mag: Math.max(0, Math.min(w.magSize, item.mag ?? w.magSize)), att: [] }
        if (this.inv.activeSlot === 3 || (this.inv.activeSlot <= 1 && slotIdx <= 1)) {
          this.inv.activeSlot = slotIdx
          // v49 БАГФИКС «перезарядка из прошлого ствола»: смена слота
          // ПОДХВАТОМ не сбрасывала reloadTimer — недоигранный цикл
          // РПК (остаток ~0.3 с) доигрывал уже на КАРА-98: мгновенный
          // полный магазин без своих 4 с. Плюс задержка экипировки,
          // как у обычной смены оружия (switchSlot)
          this.reloadTimer = 0
          this.switchTimer = 0.45
        }
        return w.name
      }
      case 'ammo': {
        const t = item.id as AmmoType
        this.inv.ammo[t] += item.amount
        return `+${item.amount} патр.`
      }
      case 'vest': {
        const v = VESTS.find(x => x.id === item.id)
        if (!v || v.level <= this.inv.vestLevel) return null
        // v18: старый бронежилет не исчезает — падает под ноги
        // (можно вернуться за ним, если новый оказался хуже)
        const oldV = VESTS.find(x => x.level === this.inv.vestLevel)
        if (oldV) loot.spawn({ kind: 'vest', id: oldV.id, amount: 0 }, this.pos.x - 0.8, this.pos.y + 0.2, this.pos.z + 0.8)
        this.inv.vestLevel = v.level
        return v.name
      }
      case 'helmet': {
        const h = HELMETS.find(x => x.id === item.id)
        if (!h || h.level <= this.inv.helmetLevel) return null
        // v18: старый шлем — тоже под ноги, а не «в никуда»
        const oldH = HELMETS.find(x => x.level === this.inv.helmetLevel)
        if (oldH) loot.spawn({ kind: 'helmet', id: oldH.id, amount: 0 }, this.pos.x - 0.8, this.pos.y + 0.2, this.pos.z - 0.8)
        this.inv.helmetLevel = h.level
        return h.name
      }
      case 'heal': {
        this.inv.heals[item.id] = (this.inv.heals[item.id] ?? 0) + item.amount
        return `${HEALS[item.id]?.name} +${item.amount}`
      }
      case 'grenade': {
        this.inv.grenades += item.amount
        return `Граната +${item.amount}`
      }
      case 'smoke': {
        this.inv.smokes += item.amount
        return `Дымовая +${item.amount}`
      }
      case 'molotov': {
        this.inv.molotovs += item.amount
        return `Молотов +${item.amount}`
      }
      case 'flash': {
        this.inv.flashes += item.amount
        return `«ЗАРЯ» +${item.amount}`
      }
      case 'mine': {
        this.inv.mines += item.amount
        return `Мина +${item.amount}`
      }
      // v63 «ФИЛИН»: новый борт — полная батарея (свежая упаковка
      // кружка юных техников; летавший возвращается с остатком)
      case 'drone': {
        this.inv.drones += item.amount
        this.inv.droneCharge = DRONE.batterySec
        return `Дрон «ФИЛИН» · БАТАРЕЯ ${DRONE.batterySec} с · [V]`
      }
      // v178 «ТОПЛИВО»: канистра в рюкзаке — заправка по [G] у машины
      // (в т.ч. своей, стоящей рядом) или на колонке АЗС
      case 'fuelcan': {
        this.inv.fuelcans += 1
        return 'Канистра 20 л · [G] У МАШИНЫ — ЗАПРАВИТЬ'
      }
      // v38 «СОВА»: ПНВ — единственный (как броня: вторая пара
      // не нужна — null, остаётся на земле для другого беглеца)
      case 'pnv': {
        if (this.inv.pnv) return null
        this.inv.pnv = true
        this.inv.pnvCharge = NV.batterySec
        return `ПНВ «СОВА» · БАТАРЕЯ ${NV.batterySec} с`
      }
      case 'attach': {
        const label = this.attachModule(item.id)
        return label // null — не подошло ни к одному стволу
      }
      // v230 «28 ПРЕДМЕТОВ»: предметы каталога v229. Семантика
      // подбора — по типажу: ножи → слот оружия (ближний бой),
      // аптечки/медикаменты → лечение, гранаты → боезапас метаемого,
      // прочее (снаряжение/еда/разное) → инвентарь счётчиком
      case 'prop': {
        return this.pickupProp(item.id, item.amount)
      }
    }
  }

  /** v230: подбор предмета из каталога по типажу */
  pickupProp(id: string, amount: number): string | null {
    // ГРАНАТЫ: Ф-1/РГД-5 — в карман гранат, светошум — во «флешки»
    if (id === 'f1' || id === 'rgd5') { this.inv.grenades += amount; return (id === 'f1' ? 'Ф-1' : 'РГД-5') + ` · граната +${amount}` }
    if (id === 'stun') { this.inv.flashes += amount; return `Светошумовая +${amount}` }
    // МЕДИКАМЕНТЫ: лечение как одноимённые хилки из HEALS
    if (id === 'firstAidBox' || id === 'aidKitAI') { this.inv.heals.firstaid += 1; return 'Аптечка +1' }
    if (id === 'medBottle') { this.inv.heals.bandage += 2; return 'Лекарства +2 бинта' }
    if (id === 'morphine' || id === 'pills1') { this.inv.heals.painkiller += 1; return 'Обезболивающее +1' }
    // НОЖИ: оружие ближнего боя в слот 4 (вместо кулаков, после мачете)
    if (id === 'knife1' || id === 'knife2' || id === 'knife3') { // v249.3: knife3 — тот же слот [4]
      if (this.inv.slots[3].weaponId === 'fists' || this.inv.slots[3].weaponId === null) this.inv.slots[3].weaponId = 'machete'
      return 'Нож — слот [4] ближний бой'
    }
    // ЕДА/НАПИТКИ: лечение-энергия из HEALS
    if (id === 'soda1' || id === 'soda2') { this.inv.heals.energy += 1; return 'Энергетик +1' }
    if (id === 'can1' || id === 'pacans') { this.inv.heals.fish += 1; return 'Еда (консервы) +1' } // консервы = еда как рыба/дичь
    // СНАРЯЖЕНИЕ/РАЗНОЕ: флаги (смыслы — ниже в HUD/механиках)
    if (id === 'flashlight' || id === 'flashlight2') return 'Фонарь (в рюкзаке)'
    if (id === 'compass1' || id === 'compass2') return 'Компас (в кармане)'
    if (id === 'baofeng' || id === 'radio2') return 'Рация (в рюкзаке)'
    if (id === 'backpack') return 'Рюкзак (носится)'
    if (id === 'backpack2') return 'Советский рюкзак (носится)' // v249.3 (51.1): отдельный предмет
    if (id === 'zippo1' || id === 'zippo2') return 'Зажигалка (в кармане)'
    if (id === 'jerrycan1') { this.inv.fuelcans += 1; return 'Канистра 20 л · [G] У МАШИНЫ' }
    // ЦИНКИ/ЯЩИКИ: тара — патроны своего калибра (9мм цинк и т.п.)
    if (id === 'ammo9') { this.inv.ammo['9mm'] += 30; return 'Цинк 9мм: патроны +30' }
    if (id === 'ammo40') { this.inv.ammo['45acp'] += 25; return 'Ящик .40: патроны +25' }
    if (id === 'ammoOld') { this.inv.ammo['762'] += 20; return 'Цинк: патроны 7.62 +20' }
    if (id === 'ammoWood') { this.inv.ammo['556'] += 20; return 'Ящик: патроны 5.56 +20' }
    if (id === 'ammoStack') { this.inv.ammo['12g'] += 12; return 'Стопка: патроны 12к +12' }
    return null
  }

  // ------------------------------------------------------------
  // Viewmodel
  // ------------------------------------------------------------
  attachViewModel(camera: THREE.Camera) {
    camera.add(this.viewModel)
    this.viewModel.position.set(0.22, -0.22, -0.45)
  }

  updateViewModel(dt: number) {
    const ads = this.ads && this.state === 'ground'
    const w = this.activeWeapon()
    // модель под активное оружие (+ его модули, только при смене набора)
    this.rebuildWeaponModel(w.id)
    if (w.cls !== 'melee') {
      const att = this.activeSlotData().att
      const attKey = w.id + '|' + att.join(',')
      if (attKey !== this.vmAttsKey) {
        const model = this.weaponModels.get(w.id)
        if (model) applyAttachments(model, att)
        this.vmAttsKey = attKey
      }
    }
    // масштаб по классу (длинные — компактнее в руках);
    // бинокль наоборот крупнее — он маленький, а в руках должен читаться
    // v82 «большие» (VLM: «пистолет придвину к камере и крупноват»):
    // пистолет 1.0→0.85, остальное — как v79/v80
    // v83 «некоторые стволы все еще большие и у лица»: масштаб
    // КОНКРЕТНОГО ствола — дуло на одинаковом удалении в кадре
    // (нормировка по оружию; процедурные — прежний классовый)
    const curModel = this.weaponModels.get(w.id)
    const scale = (curModel?.userData.vmS as number | undefined) ?? vmScaleFor(w.cls)
    this.vmGun.scale.setScalar(scale)
    // положение: у лица / от бедра (без аллокаций в кадре)
    this.viewModel.position.lerp(ads ? VM_POS_ADS : VM_POS_HIP, Math.min(1, dt * 10))
    // отдача
    this.vmRecoil = Math.max(0, this.vmRecoil - dt * 6)
    this.vmGun.position.z = this.vmRecoil * 0.06
    this.vmGun.position.y = -this.vmRecoil * 0.015
    // v93 «ГДЕ АНИМАЦИЯ ВЫСТРЕЛА»: у FPS-китов кости ВЫБРОШЕНЫ
    // (v88-статика: 62к вершин скиннинга на кадр — просевший FPS),
    // клипы Fire неприменимы. Взамен — Заметный рывок ствола:
    // подъём дула + откат, у fpsGun — втрое сильнее (прочитывается
    // как работа затвора; у animatedGun свой клип Fire)
    const curM = this.weaponModels.get(w.id)
    const fpsK = curM?.userData.fpsGun === true
    const rk = this.vmRecoil * (fpsK ? 3 : 1)
    this.vmGun.rotation.x = rk * 0.045
    this.vmGun.position.z = this.vmRecoil * (fpsK ? 0.14 : 0.06)
    // v85 «АНИМИРОВАННЫЕ СТВОЛЫ»: клипы активного ствола — затвор
    // дёргается при выстреле, магазин падает при перезарядке
    const animReloadPlaying = this.vmReloadAction?.isRunning() ?? false
    if (this.vmMixer) {
      // фронт перезарядки: таймер только что взведён (значение =
      // eff.reload) → растягиваем клип ровно на окно перезарядки
      if (this.reloadTimer > 0 && this.vmReloadWas <= 0 && this.vmReloadAction) {
        const a = this.vmReloadAction
        a.reset()
        a.timeScale = Math.max(0.2, a.getClip().duration / Math.max(0.35, this.reloadTimer))
        a.play()
      }
      // выстрел: клип Fire. v284 «НЕ УСКОРЯТЬ ×17»: мега-клипы уже
      // порезаны в fire-субклипы ~0.5 с (weapons3d.extractFireSubclip)
      // — их играем как есть (timeScale=1, длительность ≤ 0.6 с);
      // если длиннее (редкие живые киты 1-2 с) — мягко ужать до
      // 0.45 с (timeScale = d/0.45). LoopOnce + clampWhenFinished=
      // false вернёт вьюмодель в bind-позу — прыжка позы нет
      if (this.vmAnimFireT > 0 && this.vmFireAction) {
        this.vmAnimFireT = 0
        const a = this.vmFireAction
        a.reset()
        const d = a.getClip().duration
        a.timeScale = d > 0.6 ? d / 0.45 : 1
        a.play()
      }
      this.vmMixer.update(dt)
    }
    this.vmReloadWas = this.reloadTimer
    // перезарядка опускает пушку (у анимированных стволов вместо
    // наклона — сам клип Reload, наклон прячет смену магазина)
    if ((this.reloadTimer > 0 || this.healTimer > 0) && !animReloadPlaying) {
      this.vmGun.rotation.x = Math.min(0.9, this.vmGun.rotation.x + dt * 4)
    } else {
      this.vmGun.rotation.x = Math.max(0, this.vmGun.rotation.x - dt * 4)
    }
    // покачивание при ходьбе
    const bob = Math.sin(performance.now() * 0.008) * (this.sprinting ? 0.012 : 0.005)
    this.viewModel.position.y += bob
    // вспышка гаснет
    if (this.vmFlash) {
      const fm = this.vmFlash.material as THREE.MeshBasicMaterial
      if (fm.opacity > 0) fm.opacity = Math.max(0, fm.opacity - dt * 14)
    }
  }

  get ammoInMag(): number { return this.activeSlotData().mag }
  get ammoReserve(): number {
    const w = this.activeWeapon()
    return w.ammo ? this.inv.ammo[w.ammo] : 0
  }
}
