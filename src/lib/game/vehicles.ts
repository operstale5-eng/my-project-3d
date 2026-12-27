// ============================================================
// Транспорт: полноприводные джипы и багги. Езда по рельефу,
// столкновения, урон, взрыв, пыль из-под колёс, звук двигателя.
// v10 «МОСТЫ»: езда по палубам мостов (groundHeight) и КАТЕР
// «СТРИЖ» — плавсредство у порта и под мостами.
// Ориентация: нос модели смотрит в локальный +Z (как у ботов)
// ============================================================

import * as THREE from 'three'
import { terrainHeight, groundHeight, resolveCollisions, dynamicColliders, collidersNear, raycastColliders, TOWNS_LAYOUT, ROAD_LINKS, BOAT_SPOTS, waterSurfaceAt, ROWBOAT_SPOT, BUMP_SPOTS, iceTopAt, SLED_SPOTS } from './world'
// v239 «ЗИМА»: зимний режим — лёд/снег под колёсами
import { isWinter } from './winter'
import type { Collider, Town } from './world'
import type { PlayerController } from './player'
import type { Bot } from './bots'
import type { GameAudio } from './audio'
import { buildVehicleModel, vehicleWheelR, onVehiclesLoaded, upgradeVehiclesToGLB } from './vehicles3d'

export type VehicleKind = 'jeep' | 'buggy' | 'boat' | 'moto' | 'truck' | 'pickup' | 'rowboat' | 'bike' | 'sled' | 'snowmobile' | 'apc'

/** v242 «ПРИВОД»: схема привода по виду — как у РЕАЛЬНЫХ прототипов
 *  наших GLB-моделей: HUMMER H2 (джип «ТАЙГА») и армейский Chevy
 *  Silverado (пикап «БАРС» 4×4) — ПОЛНЫЙ привод; BMW M3 (багги
 *  «ШИЛО»), Kenworth T800 6×4 (самосвал «БЕГЕМОТ»), Harley Breakout
 *  (мото «ВЕПРЬ») и велосипед (цепь на заднее колесо) — ЗАДНИЙ.
 *  Переднеприводных в парке нет: все прототипы задне-/полно-
 *  приводные, выдумывать FWD не стали — «как в реале».
 *  v250: снегоход Polaris 850 Rush Pro-S — гусеница ведёт (задний) */
export type DriveKind = 'awd' | 'rwd' | 'none'
export function vehicleDrive(kind: VehicleKind): DriveKind {
  if (kind === 'jeep' || kind === 'pickup') return 'awd'
  if (kind === 'buggy' || kind === 'truck' || kind === 'moto' || kind === 'bike' || kind === 'snowmobile' || kind === 'apc') return 'rwd'
  return 'none'   // катер/вёсельная/санки — колёс нет
}

/** v56 «КЛЁВ»: плавсредство (катер «СТРИЖ» или вёсельная лодка) —
 *  общая ветка физики воды (updateBoat, выход пловцом и т.д.) */
export function isWatercraft(kind: VehicleKind): boolean {
  return kind === 'boat' || kind === 'rowboat'
}

export interface Vehicle {
  id: number
  kind: VehicleKind
  mesh: THREE.Group
  pos: THREE.Vector3
  yaw: number
  speed: number          // м/с, + вперёд
  steerVis: number
  hp: number
  maxHp: number
  destroyed: boolean
  occupied: boolean      // игрок за рулём
  hitByPlayer: boolean
  wheels: THREE.Object3D[]
  frontSteer: THREE.Group[]
  collider: Collider
  maxSpeed: number
  accel: number
  steerRate: number
  /** v149 «ПОДВЕСКА» (восстановлено в v157): обороты мотора, об/мин —
   *  псевдо-КПП: холостые 900 + доля от максималки, звук от них */
  rpm: number
  smokeT: number
  dustT: number
  wheelR: number       // v16: радиус колеса (крутятся честно — у мото он другой)
  // v35 «ИСКАТЕЛЬ»: головка фары-искателя на крыше кабины (жирная
  // точка для SpotLight прожектора, работающего ночью)
  spotMesh?: THREE.Object3D
  // v268 «ЖИВЫЕ ВЁСЛА»: ссылки на вёсла rowboat (oarL/oarR) —
  // анимация гребли в update; не задано = не rowboat
  oars?: { L: THREE.Object3D; R: THREE.Object3D; phase: number }
  // v19 «ПЕРЕКАТ»: бот-водитель (ИИ-руление к botTarget)
  botDriver: Bot | null
  botTarget: THREE.Vector3
  stuckT: number       // сек почти нулевой скорости (раскачка назад)
  unstuckT: number     // сколько ещё сдавать назад
  unstuckDir: number   // v19.1: руль при задном ходе (+1/-1), чередуем стороны
  runHitCd: number     // v20: кулдаун наезда на игрока (один удар за проезд)
  // v162 «ПОДВЕСКА»: реальный руль с инерцией + занос кормы
  steerReal?: number   // фактический угол руля (0..1, с инерцией баранки)
  driftYaw?: number    // угол заноса (курс ≠ направление движения)
  // v162 «ПОДВЕСКА»: пружинная подвеска каждого колеса
  susp?: { y: number; vy: number }[]  // сжатие/скорость пружины по колёсам
  accSmooth?: number   // сглаженное ускорение (клевок корпуса)
  /** v170 «ГРЯЗНЫЙ КУЗОВ»: накопленная грязь 0..1 — растёт на
   *  грунтовке в мокрость (краска буреет), смывается мойкой у АЗС;
   *  хранится ЗДЕСЬ, чтобы пережить GLB-апгрейд (материалы тогда
   *  пересоздаются — тинт пере aplicar в game.ts по гистерезису) */
  dirtK?: number
  // v239 «ЗИМА»: slideYaw — СНОС (рад): вектор движения отстаёт от
  //  носа на льду/снегу; prevYaw — курс в прошлом кадре; rutAcc —
  //  путь с последней печати колеи; snowT — таймер снега из-под колёс
  slideYaw?: number
  prevYaw?: number
  rutAcc?: number
  snowT?: number
  // v258: поля фар/авариеk/дрифта v256 сняты (репорт юзера)
  // v178 «ТОПЛИВО»: бак конечен — расход по газу/скорости, заправка
  // канистрой (поиск в луте) или на колонке АЗС «Галоген» (GAS_STATION).
  // Вёсельная лодка/велосипед — без топлива (мускульная сила)
  fuelMax: number      // объём бака, «литры» (условные)
  fuel: number         // остаток 0..fuelMax
  fuelRate: number     // расход л/с на полном газу
  /** v178 «КПП»: механическая коробка — 5 передач + R. Переключение
   *  автоматическое по оборотам (аркадно, но с ЧЕСТНЫМИ провалами
   *  тяги в момент переключения и «мычанием» на несвоевременном газе) */
  gear: number         // 0 N, 1..5 вперёд, -1 R
  gearT: number        // сек до конца переключения (>0 — сцепление выжато)
  // v242 «ПРИВОД»: сцепление опоры (1 сухо / 0.6 снег / 0.2 лёд) и
  // скорость поворота (рад/с, сглаженная) — для честного вращения
  // колёс: дифференциал в повороте + пробуксовка ведущих.
  // v243: throttleK — газ ЕСТЬ (1) или нет (0): пустой бак глушит
  // газ (двигатель заглох — пробуксовки нет), стоящая машина с
  // водителем без газа не крутит колёса
  gripK?: number
  yawRateS?: number
  throttleK?: number
}

export interface VehicleHooks {
  onExplosion: (pos: THREE.Vector3, byPlayer: boolean) => void
  /** v19 «ПЕРЕКАТ»: водитель погиб вместе с машиной (взрыв в салоне) */
  onDriverDeath?: (bot: Bot) => void
  onParticles: (pos: THREE.Vector3, color: number, count: number, speed: number) => void
  /** v20 «РАЗБЕГ»: водитель-бот — для честного килл-фида при наезде */
  onRunOver: (bot: Bot, dmg: number, byPlayer: boolean, driverName: string | null) => void
  /** v20 «РАЗБЕГ»: машина сбила игрока (в т.ч. за рулём бот) —
   * урон, отброс, тряска; dirX/dirZ — курс машины в момент удара */
  onPlayerRunOver?: (dmg: number, killer: string, dirX: number, dirZ: number) => void
  /** v49 «ФОРМА»: машина на скорости задевает зверя — game.ts ищет
   *  животное, наносит урон (скоростной) и отбрасывает тушу.
   *  byPlayer — за рулём игрок (килл-фид/фраг).
   *  v56 БАГФИКС «мимо кабана»: остался ТОЧЕЧНЫЙ круг r 1.79 от
   *  центра — грузовик чиркал зверя передним углом БЕЗ удара
   *  (класс v55-фикса «лобовой наезд» для ботов/игрока). Теперь
   *  передаём курс/тип — game.ts делает честный OBB-тест */
  onFaunaHit?: (x: number, z: number, y: number, speed: number, fwdX: number, fwdZ: number, byPlayer: boolean, yaw: number, kind: VehicleKind) => void
  onPlayerCrash: (dmg: number) => void
  /** v239 «ЗИМА»: колея на снегу/льду — печать под колёсами машины;
   *  k — глубина отпечатка (снег 0.8, лёд 0.93 — едва заметный след) */
  onSnowTrack?: (v: Vehicle, k: number) => void
}

const PAINTS = [0x5c6b4a, 0x8a7a56, 0x565a5e, 0x7a5a46, 0x4a5a62]

// v19.1: переиспользуемые векторы для «усиков» ИИ-водителя
const _v1 = new THREE.Vector3()
const _v2 = new THREE.Vector3()

// ------------------------------------------------------------
// Колесо (пневматик + ступица), ось вдоль локального X
// ------------------------------------------------------------
function makeWheel(radius: number, width: number, hi: boolean): THREE.Group {
  const g = new THREE.Group()
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 12),
    new THREE.MeshLambertMaterial({ color: 0x1f2022 }),
  )
  tire.rotation.z = Math.PI / 2
  tire.castShadow = hi
  g.add(tire)
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width + 0.03, 8),
    new THREE.MeshLambertMaterial({ color: 0x8f9296 }),
  )
  hub.rotation.z = Math.PI / 2
  g.add(hub)
  // болты-спицы на ступице
  const boltMat = new THREE.MeshLambertMaterial({ color: 0x3a3d40 })
  for (let i = 0; i < 4; i++) {
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, radius * 0.7, 0.05), boltMat)
    bolt.rotation.x = (i / 4) * Math.PI
    g.add(bolt)
  }
  return g
}

// ------------------------------------------------------------
// Джип (открытый, в духе армейского «козлика»)
// ------------------------------------------------------------
function buildJeep(paint: number, hi: boolean): { group: THREE.Group; wheels: THREE.Object3D[]; frontSteer: THREE.Group[] } {
  const g = new THREE.Group()
  const paintMat = new THREE.MeshLambertMaterial({ color: paint })
  const paintDark = new THREE.MeshLambertMaterial({ color: new THREE.Color(paint).multiplyScalar(0.72) })
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x2e3134 })
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x565b60 })
  const glassMat = new THREE.MeshLambertMaterial({ color: 0xa8c4d4, transparent: true, opacity: 0.45 })
  const seatMat = new THREE.MeshLambertMaterial({ color: 0x3a3d33 })
  const lightMat = new THREE.MeshLambertMaterial({ color: 0xf7ecc0, emissive: 0x6a6448 })
  const tailMat = new THREE.MeshLambertMaterial({ color: 0x8a2820, emissive: 0x40100a })

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = hi
    m.receiveShadow = hi
    g.add(m)
    return m
  }

  // рама
  box(0.14, 0.16, 3.7, darkMat, -0.42, 0.36, 0)
  box(0.14, 0.16, 3.7, darkMat, 0.42, 0.36, 0)
  // кузов-корыто
  box(1.74, 0.5, 2.95, paintMat, 0, 0.72, -0.3)
  // капот с боковинами
  box(1.62, 0.1, 1.2, paintMat, 0, 1.02, 1.5)
  box(0.12, 0.36, 1.2, paintDark, -0.78, 0.84, 1.5)
  box(0.12, 0.36, 1.2, paintDark, 0.78, 0.84, 1.5)
  // решётка + бамперы
  box(1.5, 0.42, 0.1, darkMat, 0, 0.88, 2.13)
  box(1.86, 0.16, 0.24, metalMat, 0, 0.5, 2.24)
  box(1.86, 0.16, 0.24, metalMat, 0, 0.5, -2.24)
  // крылья
  box(0.36, 0.42, 1.05, paintDark, -0.88, 0.78, 1.5)
  box(0.36, 0.42, 1.05, paintDark, 0.88, 0.78, 1.5)
  box(0.36, 0.36, 0.95, paintDark, -0.88, 0.74, -1.4)
  box(0.36, 0.36, 0.95, paintDark, 0.88, 0.74, -1.4)
  // фары
  for (const sx of [-0.55, 0.55]) {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 10), lightMat)
    hl.rotation.x = Math.PI / 2
    hl.position.set(sx, 0.98, 2.2)
    g.add(hl)
  }
  box(0.28, 0.14, 0.06, tailMat, -0.6, 0.86, -2.26)
  box(0.28, 0.14, 0.06, tailMat, 0.6, 0.86, -2.26)
  // салон: пол, сиденья, панель
  box(1.6, 0.08, 1.95, darkMat, 0, 0.9, -0.25)
  for (const sx of [-0.42, 0.42]) {
    box(0.64, 0.16, 0.58, seatMat, sx, 1.06, 0.18)
    const back = box(0.64, 0.6, 0.14, seatMat, sx, 1.42, -0.2)
    back.rotation.x = -0.14
  }
  box(1.58, 0.34, 0.28, paintDark, 0, 1.24, 1.05)
  // руль
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 16), darkMat)
  sw.position.set(-0.42, 1.34, 0.72)
  sw.rotation.x = -0.55
  g.add(sw)
  // лобовое стекло
  box(1.56, 0.06, 0.06, metalMat, 0, 1.74, 1.02)
  for (const sx of [-0.78, 0.78]) {
    const post = box(0.07, 0.62, 0.07, metalMat, sx, 1.44, 1.06)
    post.rotation.x = -0.1
  }
  const ws = box(1.5, 0.56, 0.04, glassMat, 0, 1.46, 1.1)
  ws.rotation.x = -0.16
  // каркас безопасности (открытый верх)
  const post = (x: number, z: number, h: number, tilt = 0) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, h, 6), metalMat)
    c.position.set(x, 0.9 + h / 2, z)
    c.rotation.x = tilt
    c.castShadow = hi
    g.add(c)
  }
  post(-0.72, -0.75, 1.05, -0.08)
  post(0.72, -0.75, 1.05, -0.08)
  post(-0.72, -1.75, 0.82)
  post(0.72, -1.75, 0.82)
  for (const x of [-0.72, 0.72]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 6), metalMat)
    rail.rotation.x = Math.PI / 2
    rail.position.set(x, 1.94, -1.25)
    g.add(rail)
  }
  const cross = (z: number, y: number) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.44, 6), metalMat)
    c.rotation.z = Math.PI / 2
    c.position.set(0, y, z)
    g.add(c)
  }
  cross(-0.75, 1.94)
  cross(-1.75, 1.7)
  // запаска сзади
  const spare = makeWheel(0.44, 0.3, hi)
  spare.rotation.y = Math.PI / 2
  spare.position.set(0, 0.98, -2.28)
  g.add(spare)
  // пороги
  box(0.16, 0.12, 2.2, metalMat, -0.95, 0.55, 0)
  box(0.16, 0.12, 2.2, metalMat, 0.95, 0.55, 0)
  // канистра на корме
  box(0.36, 0.42, 0.18, new THREE.MeshLambertMaterial({ color: 0x5a3a2a }), 0.55, 1.2, -1.95)

  // колёса
  const wheels: THREE.Object3D[] = []
  const frontSteer: THREE.Group[] = []
  const layout: [number, number, boolean][] = [
    [-0.92, 1.32, true], [0.92, 1.32, true], [-0.92, -1.32, false], [0.92, -1.32, false],
  ]
  for (const [x, z, front] of layout) {
    const w = makeWheel(0.46, 0.36, hi)
    if (front) {
      const sg = new THREE.Group()
      sg.position.set(x, 0.46, z)
      w.position.set(0, 0, 0)
      sg.add(w)
      g.add(sg)
      frontSteer.push(sg)
    } else {
      w.position.set(x, 0.46, z)
      g.add(w)
    }
    wheels.push(w)
  }
  return { group: g, wheels, frontSteer }
}

// ------------------------------------------------------------
// Багги (открытый карт cross-country)
// ------------------------------------------------------------
function buildBuggy(paint: number, hi: boolean): { group: THREE.Group; wheels: THREE.Object3D[]; frontSteer: THREE.Group[] } {
  const g = new THREE.Group()
  const paintMat = new THREE.MeshLambertMaterial({ color: paint })
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x2b2e30 })
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x4a4f54 })
  const seatMat = new THREE.MeshLambertMaterial({ color: 0x35382e })
  const engMat = new THREE.MeshLambertMaterial({ color: 0x3a3f44 })

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = hi
    m.receiveShadow = hi
    g.add(m)
    return m
  }

  // днище и корпус
  box(1.42, 0.14, 2.5, darkMat, 0, 0.5, -0.1)
  box(1.5, 0.42, 2.2, paintMat, 0, 0.74, -0.15)
  // острый нос
  box(1.0, 0.3, 0.85, paintMat, 0, 0.66, 1.2)
  box(0.5, 0.22, 0.5, paintMat, 0, 0.6, 1.7)
  // боковые пороги-дуги
  box(0.18, 0.16, 1.9, metalMat, -0.78, 0.62, -0.2)
  box(0.18, 0.16, 1.9, metalMat, 0.78, 0.62, -0.2)
  // сиденье пилота (центральное)
  box(0.6, 0.18, 0.55, seatMat, 0, 1.0, 0.15)
  const back = box(0.6, 0.78, 0.16, seatMat, 0, 1.42, -0.22)
  back.rotation.x = -0.18
  box(0.66, 0.1, 0.62, seatMat, 0, 1.82, -0.16)
  // двигатель сзади
  box(0.95, 0.5, 0.75, engMat, 0, 1.0, -1.15)
  box(0.7, 0.2, 0.5, darkMat, 0, 1.32, -1.15)
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 8), metalMat)
  pipe.position.set(0.4, 1.6, -1.25)
  pipe.rotation.z = 0.12
  g.add(pipe)
  // руль
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 16), darkMat)
  sw.position.set(0, 1.28, 0.68)
  sw.rotation.x = -0.6
  g.add(sw)
  // каркас безопасности
  const post = (x: number, z: number, h: number, tilt = 0) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h, 6), metalMat)
    c.position.set(x, 0.95 + h / 2, z)
    c.rotation.x = tilt
    c.castShadow = hi
    g.add(c)
  }
  post(-0.62, 0.72, 1.0, -0.22)
  post(0.62, 0.72, 1.0, -0.22)
  post(-0.62, -0.62, 1.0, 0.18)
  post(0.62, -0.62, 1.0, 0.18)
  for (const x of [-0.62, 0.62]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.4, 6), metalMat)
    rail.rotation.x = Math.PI / 2
    rail.position.set(x, 1.9, 0.05)
    g.add(rail)
  }
  const cross = (z: number, y: number) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.24, 6), metalMat)
    c.rotation.z = Math.PI / 2
    c.position.set(0, y, z)
    g.add(c)
  }
  cross(0.7, 1.88)
  cross(-0.62, 1.88)
  // крылья-фендеры
  box(0.3, 0.3, 0.9, paintMat, -0.85, 0.86, 1.05)
  box(0.3, 0.3, 0.9, paintMat, 0.85, 0.86, 1.05)
  box(0.34, 0.34, 1.0, paintMat, -0.88, 0.95, -1.0)
  box(0.34, 0.34, 1.0, paintMat, 0.88, 0.95, -1.0)
  // фара-искатель на дуге
  const spot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 10), new THREE.MeshLambertMaterial({ color: 0xf7ecc0, emissive: 0x6a6448 }))
  spot.rotation.x = Math.PI / 2
  spot.position.set(0, 1.98, 0.75)
  g.add(spot)

  // колёса: передние меньше, задние большие
  const wheels: THREE.Object3D[] = []
  const frontSteer: THREE.Group[] = []
  const layout: [number, number, number, boolean][] = [
    [-0.85, 1.05, 0.44, true], [0.85, 1.05, 0.44, true],
    [-0.85, -1.0, 0.56, false], [0.85, -1.0, 0.56, false],
  ]
  for (const [x, z, r, front] of layout) {
    const w = makeWheel(r, front ? 0.34 : 0.42, hi)
    if (front) {
      const sg = new THREE.Group()
      sg.position.set(x, r, z)
      sg.add(w)
      g.add(sg)
      frontSteer.push(sg)
    } else {
      w.position.set(x, r, z)
      g.add(w)
    }
    wheels.push(w)
  }
  return { group: g, wheels, frontSteer }
}

// ------------------------------------------------------------
// v10: Катер «Стриж» (алюминиевый прогулочный корпус)
// нос — локальный +Z; плавает на уровне воды, кильватерный след
// ------------------------------------------------------------
function buildBoat(paint: number, hi: boolean): { group: THREE.Group; wheels: THREE.Object3D[]; frontSteer: THREE.Group[] } {
  const g = new THREE.Group()
  const paintMat = new THREE.MeshLambertMaterial({ color: paint })
  const paintDark = new THREE.MeshLambertMaterial({ color: new THREE.Color(paint).multiplyScalar(0.7) })
  const hullMat = new THREE.MeshLambertMaterial({ color: 0x8f9499 })
  const deckMat = new THREE.MeshLambertMaterial({ color: 0xb8ab8f })
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x2b2e30 })
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x4a4f54 })
  const glassMat = new THREE.MeshLambertMaterial({ color: 0xa8c4d4, transparent: true, opacity: 0.45 })
  const seatMat = new THREE.MeshLambertMaterial({ color: 0x3a4038 })
  const redMat = new THREE.MeshBasicMaterial({ color: 0xd23c2e })
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x2ea44f })
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xfff4d8 })

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = hi
    m.receiveShadow = hi
    g.add(m)
    return m
  }

  // корпус: корма-ванна + зауженная носовая половина
  box(1.9, 0.52, 2.6, paintMat, 0, 0.34, -0.9)      // кормовая часть
  box(1.54, 0.5, 1.5, paintMat, 0, 0.35, 0.55)      // середина (уже)
  box(1.0, 0.44, 1.05, paintMat, 0, 0.38, 1.55)     // нос (ещё уже)
  // острая форштевень-призма (треугольное сечение в плане, остриё вперёд)
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.44, 3), paintDark)
  bow.scale.set(1, 1, 1.2)
  bow.position.set(0, 0.4, 2.16)
  bow.castShadow = hi
  g.add(bow)
  // привальный брус по борту
  box(0.1, 0.16, 2.6, paintDark, -0.95, 0.62, -0.9)
  box(0.1, 0.16, 2.6, paintDark, 0.95, 0.62, -0.9)
  box(0.08, 0.14, 1.5, paintDark, -0.77, 0.62, 0.55)
  box(0.08, 0.14, 1.5, paintDark, 0.77, 0.62, 0.55)
  // палуба-настил (видна сверху) + рундук на носу
  box(1.7, 0.07, 2.5, deckMat, 0, 0.6, -0.85)
  box(1.34, 0.07, 1.4, deckMat, 0, 0.61, 0.6)
  box(0.9, 0.3, 0.55, hullMat, 0, 0.78, 1.7)
  // cockpit: пол и банки-сиденья
  box(1.6, 0.06, 1.9, hullMat, 0, 0.63, -0.85)
  box(1.5, 0.16, 0.5, seatMat, 0, 0.7, -1.5)
  box(1.5, 0.16, 0.5, seatMat, 0, 0.7, 0.25)
  // консоль управления + ветровое стекло
  box(1.3, 0.5, 0.42, paintDark, 0, 0.92, 0.85)
  box(1.2, 0.06, 0.5, metalMat, 0, 1.18, 0.9)
  const ws = box(1.24, 0.5, 0.05, glassMat, 0, 1.4, 1.02)
  ws.rotation.x = -0.22
  // штурвал на консоли
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.026, 8, 16), darkMat)
  sw.position.set(0, 1.06, 0.62)
  sw.rotation.x = -0.7
  g.add(sw)
  // кормовой рым + флагшток
  box(0.5, 0.1, 0.14, metalMat, 0, 0.66, -2.2)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6), metalMat)
  mast.position.set(0, 1.2, -2.12)
  g.add(mast)
  // навигационные огни: красный (левый борт), зелёный (правый), белый кормовой
  box(0.12, 0.1, 0.1, redMat, -0.72, 0.72, 1.35)
  box(0.12, 0.1, 0.1, greenMat, 0.72, 0.72, 1.35)
  box(0.1, 0.1, 0.1, whiteMat, 0, 1.72, -2.12)
  // подвесной мотор на транце
  box(0.42, 0.62, 0.34, metalMat, 0, 0.78, -2.3)
  box(0.16, 0.5, 0.12, darkMat, 0, 0.46, -2.44)
  box(0.3, 0.16, 0.2, darkMat, 0, 1.14, -2.3)

  // колес нет — но интерфейс единый
  return { group: g, wheels: [], frontSteer: [] }
}

// ------------------------------------------------------------
// v56 «КЛЁВ»: ВЁСЕЛЬНАЯ ЛОДКА — плоскодонка с банками и вёслами
// (медленная, тихая; плавает и на «ТИХОМ» — buoyancy от
// waterSurfaceAt). Нос — локальный +Z, габариты ~1.3×3.4
// ------------------------------------------------------------
function buildRowboat(hi: boolean): { group: THREE.Group; wheels: THREE.Object3D[]; frontSteer: THREE.Group[] } {
  const g = new THREE.Group()
  const wood = new THREE.MeshLambertMaterial({ color: 0x8a6a44 })
  const woodDark = new THREE.MeshLambertMaterial({ color: 0x5a4229 })
  const ropeMat = new THREE.MeshLambertMaterial({ color: 0xa89a78 })

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = hi
    m.receiveShadow = hi
    g.add(m)
    return m
  }

  // корпус: ванна с зауженным носом (нос — +Z)
  box(1.3, 0.42, 1.9, wood, 0, 0.28, -0.45)     // кормовая половина
  box(1.1, 0.38, 1.0, wood, 0, 0.29, 0.55)      // носовая (уже)
  // форштевень-призма
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.36, 3), woodDark)
  bow.rotation.z = Math.PI / 2
  bow.rotation.y = Math.PI / 6
  bow.position.set(0, 0.32, 1.12)
  bow.castShadow = hi
  g.add(bow)
  // фальшборты поверх бортов + привальный брус
  for (const s of [-1, 1]) {
    box(0.09, 0.3, 1.9, woodDark, s * 0.62, 0.5, -0.45)
    box(0.09, 0.24, 1.0, woodDark, s * 0.52, 0.5, 0.55)
    box(0.07, 0.09, 3.2, wood, s * 0.68, 0.62, 0.1)
  }
  // слань-дно + две банки
  box(1.0, 0.07, 3.0, woodDark, 0, 0.36, 0.0)
  box(1.05, 0.08, 0.34, wood, 0, 0.62, -0.75)
  box(1.05, 0.08, 0.34, wood, 0, 0.62, 0.45)
  // вёсла: v268 «ЖИВЫЕ ВЁСЛА» — при гребле поднимаются из «лёжа
  // у борта» в уключины и гребут (анимация в update, см. Vehicle.oars)
  for (const s of [-1, 1]) {
    const oar = box(0.06, 0.06, 2.5, wood, s * 0.75, 0.66, -0.2)
    oar.rotation.y = s * 0.12
    oar.name = s < 0 ? 'oarL' : 'oarR'
    box(0.14, 0.04, 0.42, woodDark, s * 0.82, 0.66, -1.35)
  }
  // черпак + канистра на корме (быт)
  box(0.18, 0.22, 0.24, ropeMat, 0.3, 0.5, -1.05)
  box(0.26, 0.34, 0.2, woodDark, -0.3, 0.58, -1.0)
  // уключины-колышки
  for (const s of [-1, 1]) box(0.07, 0.16, 0.07, woodDark, s * 0.66, 0.66, -0.35)

  return { group: g, wheels: [], frontSteer: [] }
}

// ------------------------------------------------------------
// v16 «ЗАПРАВКА»: Мотоцикл «ВЕПРЬ» (лёгкий и быстрый)
// нос — локальный +Z; низкий силуэт, глушитель, фара
// ------------------------------------------------------------
function buildMoto(paint: number, hi: boolean): { group: THREE.Group; wheels: THREE.Object3D[]; frontSteer: THREE.Group[] } {
  const g = new THREE.Group()
  const paintMat = new THREE.MeshLambertMaterial({ color: paint })
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x26282c })
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x4a4f54 })
  const chromeMat = new THREE.MeshLambertMaterial({ color: 0x8f949a })
  const rubberMat = new THREE.MeshLambertMaterial({ color: 0x1a1b1d })
  const lightMat = new THREE.MeshLambertMaterial({ color: 0xf7ecc0, emissive: 0x6a6448 })

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = hi
    g.add(m)
    return m
  }

  // рама: две продольные балки
  box(0.07, 0.09, 1.15, darkMat, -0.13, 0.52, 0.05)
  box(0.07, 0.09, 1.15, darkMat, 0.13, 0.52, 0.05)
  // двигатель-блок между рамой
  box(0.34, 0.30, 0.38, metalMat, 0, 0.55, 0.1)
  box(0.38, 0.08, 0.30, darkMat, 0, 0.72, 0.1)
  // бензобак (каплевидный)
  box(0.30, 0.20, 0.42, paintMat, 0, 0.82, 0.18)
  box(0.20, 0.10, 0.22, paintMat, 0, 0.91, 0.1)
  const cap2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), chromeMat)
  cap2.position.set(0, 0.99, 0.06)
  g.add(cap2)
  // сиденье двухместное
  box(0.26, 0.09, 0.52, darkMat, 0, 0.80, -0.36)
  box(0.24, 0.16, 0.14, darkMat, 0, 0.86, -0.62) // задний "бублик"
  // заднее крыло
  box(0.24, 0.06, 0.34, paintMat, 0, 0.72, -0.72)
  box(0.16, 0.16, 0.05, darkMat, 0, 0.86, -0.86) // стоп-сигнал
  // переднее крыло над колесом
  box(0.18, 0.06, 0.40, paintMat, 0, 0.62, 0.78)

  // вилка передняя (две трубы под углом) + фара
  for (const sx of [-0.09, 0.09]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.62, 8), chromeMat)
    tube.position.set(sx, 0.60, 0.68)
    tube.rotation.x = 0.42
    tube.castShadow = hi
    g.add(tube)
  }
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.14, 10), lightMat)
  head.rotation.x = Math.PI / 2 - 0.42
  head.position.set(0, 0.86, 0.62)
  g.add(head)
  // руль: поперечная труба + грипсы + зеркала
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 8), chromeMat)
  bar.rotation.z = Math.PI / 2
  bar.position.set(0, 0.98, 0.44)
  bar.castShadow = hi
  g.add(bar)
  for (const sx of [-0.27, 0.27]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), rubberMat)
    grip.rotation.z = Math.PI / 2
    grip.position.set(sx, 0.98, 0.44)
    g.add(grip)
  }

  // глушитель — толстая труба вдоль правого борта вверх
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.85, 8), chromeMat)
  exhaust.rotation.x = Math.PI / 2 - 0.28
  exhaust.position.set(0.18, 0.5, -0.28)
  exhaust.castShadow = hi
  g.add(exhaust)
  // багажник-часть сзади
  box(0.22, 0.05, 0.2, metalMat, 0, 0.95, -0.55)

  // колёса: переднее в поворотной группе, заднее на оси
  const mkMotoWheel = (): THREE.Group => {
    const wg = new THREE.Group()
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.12, 14), rubberMat)
    tire.rotation.z = Math.PI / 2
    tire.castShadow = hi
    wg.add(tire)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 8), chromeMat)
    hub.rotation.z = Math.PI / 2
    wg.add(hub)
    // спицы
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.6, 0.02), metalMat)
      spoke.rotation.x = (i / 3) * Math.PI
      wg.add(spoke)
    }
    return wg
  }
  const wheels: THREE.Object3D[] = []
  const frontSteer: THREE.Group[] = []
  {
    const sg = new THREE.Group()
    sg.position.set(0, 0.33, 0.80)
    const w = mkMotoWheel()
    sg.add(w)
    g.add(sg)
    frontSteer.push(sg)
    wheels.push(w)
  }
  {
    const w = mkMotoWheel()
    w.position.set(0, 0.33, -0.72)
    g.add(w)
    wheels.push(w)
  }
  return { group: g, wheels, frontSteer }
}

// ------------------------------------------------------------
// v59 «СТРЕЛА-2»: ВЕЛОСИПЕД «СТРЕЛА» — 7-й вид транспорта.
// Горный велосипед с алмазной рамой: человек-мотор (разгон 3 м/с²,
// 12.5 м/с максимум — 45 км/ч), ТИХИЙ (как вёсельная лодка —
// движка нет), хрупкий (40 HP, «ломается» без взрыва), узкий
// коллайдер (проезжает там, где джип не пролезет). Боты за руль
// не садятся (ИИ-руление настраивалось по машинам)
// ------------------------------------------------------------
function buildBicycle(paint: number, hi: boolean): { group: THREE.Group; wheels: THREE.Object3D[]; frontSteer: THREE.Group[] } {
  const g = new THREE.Group()
  const paintMat = new THREE.MeshLambertMaterial({ color: paint })
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x2a2c30 })
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x5a5f64 })
  const chromeMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 })
  const rubberMat = new THREE.MeshLambertMaterial({ color: 0x1a1b1d })
  const leatherMat = new THREE.MeshLambertMaterial({ color: 0x5c4028 })

  // труба между двумя точками (осевая Y → направление)
  const tube = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, mat: THREE.Material) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az
    const len = Math.hypot(dx, dy, dz)
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat)
    m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len))
    m.castShadow = hi
    g.add(m)
    return m
  }

  // АЛМАЗНАЯ РАМА: рулевой стакан (0.95, 0.48) → каретка (0.36, −0.08),
  // подседельная труба вверх к седлу
  tube(0, 0.96, 0.50, 0, 0.36, -0.08, 0.038, paintMat)          // нижняя
  tube(0, 1.00, 0.44, 0, 0.93, -0.30, 0.034, paintMat)          // верхняя
  tube(0, 0.36, -0.08, 0, 0.95, -0.30, 0.036, paintMat)         // подседельная
  tube(0, 0.93, -0.30, 0, 0.36, -0.66, 0.024, paintMat)         // перья сиденья
  tube(0, 0.36, -0.08, 0, 0.36, -0.66, 0.024, paintMat)         // перья цепи
  tube(0, 0.96, 0.50, 0, 1.06, 0.42, 0.042, paintMat)           // рулевой стакан
  // вилка
  tube(0, 1.00, 0.46, 0, 0.34, 0.66, 0.028, chromeMat)
  // каретка + шатуны с педалями
  const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 8), chromeMat)
  bb.rotation.z = Math.PI / 2
  bb.position.set(0, 0.36, -0.08)
  g.add(bb)
  for (const s of [-1, 1]) {
    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.05), metalMat)
    crank.position.set(s * 0.07, 0.36 + (s > 0 ? 0.06 : -0.06), -0.08)
    crank.rotation.z = s * 0.35
    g.add(crank)
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.13), rubberMat)
    pedal.position.set(s * 0.12, 0.36 + (s > 0 ? 0.12 : -0.12), -0.08)
    pedal.castShadow = hi
    g.add(pedal)
  }
  // звезда/цепь
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.014, 12), metalMat)
  ring.rotation.z = Math.PI / 2
  ring.position.set(0.075, 0.36, -0.08)
  g.add(ring)
  const ring2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 10), metalMat)
  ring2.rotation.z = Math.PI / 2
  ring2.position.set(-0.065, 0.34, -0.66)
  g.add(ring2)
  tube(0.075, 0.36, -0.08, -0.065, 0.34, -0.66, 0.008, darkMat) // цепь (верх)
  tube(0.075, 0.31, -0.08, -0.065, 0.31, -0.66, 0.008, darkMat) // цепь (низ)

  // седло
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.045, 0.28), leatherMat)
  saddle.position.set(0, 1.04, -0.34)
  saddle.castShadow = hi
  g.add(saddle)
  tube(0, 1.00, -0.34, 0, 0.93, -0.30, 0.022, chromeMat)        // подседельный штырь

  // руль: вынос + поперечина + грипсы
  tube(0, 1.06, 0.42, 0, 1.09, 0.52, 0.026, chromeMat)
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.52, 8), chromeMat)
  bar.rotation.z = Math.PI / 2
  bar.position.set(0, 1.09, 0.52)
  bar.castShadow = hi
  g.add(bar)
  for (const sx of [-0.24, 0.24]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.11, 8), rubberMat)
    grip.rotation.z = Math.PI / 2
    grip.position.set(sx, 1.09, 0.52)
    g.add(grip)
  }
  // звонок
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.02, 8), chromeMat)
  bell.position.set(0.12, 1.11, 0.5)
  g.add(bell)

  // крылья
  const fFender = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.3), paintMat)
  fFender.position.set(0, 0.55, 0.62)
  g.add(fFender)
  const rFender = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.34), paintMat)
  rFender.position.set(0, 0.52, -0.6)
  g.add(rFender)

  // багажник с корзиной (лут-вьюbox)
  tube(0, 0.93, -0.34, 0, 0.62, -0.62, 0.018, metalMat)
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.36), metalMat)
  rack.position.set(0, 0.62, -0.60)
  g.add(rack)
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.32), darkMat)
  basket.position.set(0, 0.70, -0.60)
  basket.castShadow = hi
  g.add(basket)

  // колёса: спицованные, 26" (r 0.34)
  const wheels: THREE.Object3D[] = []
  const frontSteer: THREE.Group[] = []
  const mkBikeWheel = (): THREE.Group => {
    const wg = new THREE.Group()
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.045, 18), rubberMat)
    tire.rotation.z = Math.PI / 2
    tire.castShadow = hi
    wg.add(tire)
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.315, 0.315, 0.03, 16), chromeMat)
    rim.rotation.z = Math.PI / 2
    wg.add(rim)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 8), chromeMat)
    hub.rotation.z = Math.PI / 2
    wg.add(hub)
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.62, 0.012), chromeMat)
      spoke.rotation.x = (i / 6) * Math.PI
      wg.add(spoke)
    }
    return wg
  }
  {
    const sg = new THREE.Group()
    sg.position.set(0, 0.34, 0.66)
    const w = mkBikeWheel()
    sg.add(w)
    g.add(sg)
    frontSteer.push(sg)
    wheels.push(w)
  }
  {
    const w = mkBikeWheel()
    w.position.set(0, 0.34, -0.66)
    g.add(w)
    wheels.push(w)
  }
  // подставка
  const kick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 6), metalMat)
  kick.position.set(0.12, 0.28, -0.28)
  kick.rotation.z = 0.5
  g.add(kick)
  return { group: g, wheels, frontSteer }
}

// ------------------------------------------------------------
// v242 «САНКИ»: детские санки «ЛД-1» — простые деревянные санки
// с металлическими полозьями (процедурные; когда найдём модель —
// заменим, контракт билдера тот же). Полозья НЕ крутятся (skids),
// поэтому wheels/frontSteer пусты — скольжение физикой updateSled
// ------------------------------------------------------------

function buildSled(hi: boolean): { group: THREE.Group; wheels: THREE.Object3D[]; frontSteer: THREE.Group[] } {
  const g = new THREE.Group()
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x9c6b3f })
  const woodDark = new THREE.MeshLambertMaterial({ color: new THREE.Color(0x9c6b3f).multiplyScalar(0.72) })
  const steelMat = new THREE.MeshLambertMaterial({ color: 0xb8bcc2 })
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = hi
    g.add(m)
    return m
  }
  // сиденье-настил из 5 реек
  for (let i = 0; i < 5; i++) box(0.5, 0.025, 0.11, i % 2 ? woodDark : woodMat, 0, 0.26, -0.34 + i * 0.17)
  // каркас: продольные брусья + поперечины
  box(0.05, 0.05, 1.1, woodDark, -0.22, 0.24, 0)
  box(0.05, 0.05, 1.1, woodDark, 0.22, 0.24, 0)
  box(0.5, 0.05, 0.05, woodDark, 0, 0.2, -0.42)
  box(0.5, 0.05, 0.05, woodDark, 0, 0.2, 0.42)
  // спинка (лёгкий наклон назад)
  const back = box(0.5, 0.3, 0.03, woodMat, 0, 0.42, -0.44)
  back.rotation.x = -0.16
  // ПОЛОНЬЯ: два стальных runners с загнутыми носками
  const runner = (x: number): void => {
    const path = new THREE.CurvePath<THREE.Vector3>()
    // нос: от (0.14) плавный завиток вверх-назад к началу полоза
    path.add(new THREE.LineCurve3(new THREE.Vector3(0, 0.14, 0.62), new THREE.Vector3(0, 0.24, 0.72)))
    path.add(new THREE.LineCurve3(new THREE.Vector3(0, 0.24, 0.72), new THREE.Vector3(0, 0.3, 0.78)))
    path.add(new THREE.LineCurve3(new THREE.Vector3(0, 0.3, 0.78), new THREE.Vector3(0, 0.3, 0.68)))
    // прямой участок полоза
    path.add(new THREE.LineCurve3(new THREE.Vector3(0, 0.3, 0.68), new THREE.Vector3(0, 0.14, -0.58)))
    path.add(new THREE.LineCurve3(new THREE.Vector3(0, 0.14, -0.58), new THREE.Vector3(0, 0.14, -0.62)))
    const geo = new THREE.TubeGeometry(path, 24, 0.018, 6, false)
    const m = new THREE.Mesh(geo, steelMat)
    m.position.x = x
    m.castShadow = hi
    g.add(m)
    // стойки полоза к настилу (2 пары)
    for (const z of [-0.4, 0.34]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, Math.abs(0.26 - 0.14) + 0.12, 6), steelMat)
      st.position.set(x, 0.2, z)
      g.add(st)
    }
  }
  runner(-0.24)
  runner(0.24)
  // передняя перекладина-руль (держится руками, слегка поворачивается)
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8), steelMat)
  bar.rotation.z = Math.PI / 2
  bar.position.set(0, 0.36, 0.62)
  g.add(bar)
  return { group: g, wheels: [], frontSteer: [] }
}

// ------------------------------------------------------------
// v24 «ГЛУБИНА»: самосвал «БЕГЕМОТ» — карьерный грузовик.
// Высокая кабина с решёткой, самосвальный кузов с бортами
// и горкой щебня, 6 колёс (2 передних поворотные, две задние
// тележки), противопылевой козырёк над кабиной. Тяжёлый и
// медленный, зато сносит заборы и ботов
// ------------------------------------------------------------
function buildTruck(paint: number, hi: boolean): { group: THREE.Group; wheels: THREE.Object3D[]; frontSteer: THREE.Group[] } {
  const g = new THREE.Group()
  const paintMat = new THREE.MeshLambertMaterial({ color: paint })
  const paintDark = new THREE.MeshLambertMaterial({ color: new THREE.Color(paint).multiplyScalar(0.72) })
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x2e3134 })
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x565b60 })
  const glassMat = new THREE.MeshLambertMaterial({ color: 0xa8c4d4, transparent: true, opacity: 0.45 })
  const rubberMat = new THREE.MeshLambertMaterial({ color: 0x1f2022 })
  const gravelMat = new THREE.MeshLambertMaterial({ color: 0x7d786e })
  const lightMat = new THREE.MeshLambertMaterial({ color: 0xf7ecc0, emissive: 0x6a6448 })

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = hi
    m.receiveShadow = hi
    g.add(m)
    return m
  }

  // рама (лонжероны)
  box(0.14, 0.22, 6.0, darkMat, -0.55, 0.62, 0)
  box(0.14, 0.22, 6.0, darkMat, 0.55, 0.62, 0)
  box(1.3, 0.12, 5.6, darkMat, 0, 0.58, 0)
  // передний бампер + ступеньки доступа в кабину
  box(2.5, 0.5, 0.3, metalMat, 0, 0.62, 3.05)
  box(0.9, 0.1, 0.5, metalMat, 0, 0.5, 2.5)
  box(0.9, 0.1, 0.5, metalMat, 0, 0.95, 2.2)

  // ---- кабина (высокая, над двигателем) ----
  const cab = new THREE.Group()
  cab.position.set(0, 0, 2.1)
  // нижняя «юбка» кабины (пороги/крылья)
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.55, 2.1), paintMat)
  skirt.position.set(0, 1.0, 0)
  skirt.castShadow = hi
  cab.add(skirt)
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.05, 2.0), paintMat)
  cabBody.position.set(0, 1.55, 0)
  cabBody.castShadow = hi; cabBody.receiveShadow = hi
  cab.add(cabBody)
  // лобовое стекло + боковые
  const ws = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 0.06), glassMat)
  ws.position.set(0, 1.75, 1.02)
  cab.add(ws)
  for (const sx of [-1.18, 1.18]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 1.2), glassMat)
    sw.position.set(sx, 1.75, 0.2)
    cab.add(sw)
  }
  // крыша с козырьком-противопыльным
  const roofP = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 2.2), paintMat)
  roofP.position.set(0, 2.12, 0)
  roofP.castShadow = hi
  cab.add(roofP)
  const brow = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.06, 0.5), paintDark)
  brow.position.set(0, 2.2, 1.0)
  brow.rotation.x = 0.3
  cab.add(brow)
  // двери (швы) + ручки
  for (const sx of [-1.16, 1.16]) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.85, 0.03), paintDark)
    seam.position.set(sx, 1.55, 0.85)
    cab.add(seam)
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.18), darkMat)
    handle.position.set(sx, 1.35, 0.55)
    cab.add(handle)
  }
  // зеркала на кронштейнах
  for (const sx of [-1.35, 1.35]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.05), darkMat)
    arm.position.set(sx * 0.82, 1.95, 0.9)
    cab.add(arm)
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.2), metalMat)
    mir.position.set(sx, 1.85, 0.9)
    cab.add(mir)
  }
  // фары + габариты
  for (const sx of [-0.85, 0.85]) {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.1, 10), lightMat)
    hl.rotation.x = Math.PI / 2
    hl.position.set(sx, 1.15, 1.05)
    cab.add(hl)
  }
  // выхлопная труба-стояк за кабиной
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 2.0, 8), metalMat)
  stack.position.set(-1.05, 1.6, -1.05)
  stack.castShadow = hi
  g.add(stack)
  const stackCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.1, 8), darkMat)
  stackCap.position.set(-1.05, 2.62, -1.05)
  g.add(stackCap)
  // «кенгурятник»-решётка перед кабиной
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.06), metalMat)
    bar.position.set(0, 0.85 + i * 0.24, 3.16)
    g.add(bar)
  }
  g.add(cab)

  // ---- самосвальный кузов ----
  const bed = new THREE.Group()
  bed.position.set(0, 0, -1.55)
  // дно (уже сверху рамы)
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.14, 3.7), paintDark)
  bedFloor.position.set(0, 1.1, 0)
  bedFloor.castShadow = hi; bedFloor.receiveShadow = hi
  bed.add(bedFloor)
  // борта: передний щит выше (карман), продольные и задний откидной
  const mkBoard = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paintMat)
    b.position.set(x, y, z)
    b.castShadow = hi
    bed.add(b)
  }
  mkBoard(2.45, 0.75, 0.1, 0, 1.55, 1.8)   // передний щит
  mkBoard(0.1, 0.6, 3.7, -1.18, 1.45, 0)   // левый борт
  mkBoard(0.1, 0.6, 3.7, 1.18, 1.45, 0)    // правый борт
  mkBoard(2.45, 0.6, 0.1, 0, 1.45, -1.8)   // задний борт
  // рёбра-подкрышки кузова
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 0.12), paintDark)
    rib.position.set(0, 0.98, -1.4 + i * 0.95)
    bed.add(rib)
  }
  // горка щебня в кузове (конус)
  const gravel = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.55, 8), gravelMat)
  gravel.position.set(0, 1.45, -0.2)
  gravel.castShadow = hi
  bed.add(gravel)
  // надставные борта над кабиной (карман самосвала)
  mkBoard(2.45, 0.35, 0.08, 0, 1.95, 1.84)
  g.add(bed)
  // козырёк над кабиной — отсыпной щиток
  const shield = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.06, 0.6), paintDark)
  shield.position.set(0, 2.28, 1.35)
  shield.rotation.x = -0.5
  g.add(shield)

  // ---- колёса: 2 передних (поворот) + 4 задних (тележка) ----
  const wheels: THREE.Object3D[] = []
  const frontSteer: THREE.Group[] = []
  const mkTruckWheel = (r: number): THREE.Group => {
    const wg = new THREE.Group()
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.42, 14), rubberMat)
    tire.rotation.z = Math.PI / 2
    tire.castShadow = hi
    wg.add(tire)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.46, 8), metalMat)
    hub.rotation.z = Math.PI / 2
    wg.add(hub)
    // протектор-грунтозацепы
    for (let i = 0; i < 6; i++) {
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.06), rubberMat)
      lug.rotation.x = (i / 6) * Math.PI
      wg.add(lug)
    }
    return wg
  }
  for (const sx of [-1.12, 1.12]) {
    const sg = new THREE.Group()
    sg.position.set(sx, 0.62, 2.25)
    const w = mkTruckWheel(0.62)
    sg.add(w)
    g.add(sg)
    frontSteer.push(sg)
    wheels.push(w)
  }
  for (const az of [-0.95, -2.25]) {
    for (const sx of [-1.12, 1.12]) {
      const w = mkTruckWheel(0.62)
      w.position.set(sx, 0.62, az)
      g.add(w)
      wheels.push(w)
    }
  }
  // грязевые щитки над задней тележкой
  for (const sx of [-1.25, 1.25]) {
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 2.6), paintDark)
    fender.position.set(sx, 1.32, -1.6)
    g.add(fender)
  }
  return { group: g, wheels, frontSteer }
}

// ------------------------------------------------------------
// v35 «ИСКАТЕЛЬ»: армейский пикап «БАРС» 4×4 — глухая кабина,
// кунг-тент над кузовом, бугель-бар и ФАРА-ИСКАТЕЛЬ на крыше
// (единственная машина с ночным прожектором — светит куда
// смотрит водитель, но выдаёт позицию)
// ------------------------------------------------------------
function buildPickup(hi: boolean): { group: THREE.Group; wheels: THREE.Object3D[]; frontSteer: THREE.Group[]; spotMesh: THREE.Object3D } {
  const g = new THREE.Group()
  const paintMat = new THREE.MeshLambertMaterial({ color: 0x5c6b4a })   // армейский зелёный
  const paintDark = new THREE.MeshLambertMaterial({ color: 0x46533a })
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x2e3134 })
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x565b60 })
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x9ab8c8, transparent: true, opacity: 0.42 })
  const tarpMat = new THREE.MeshLambertMaterial({ color: 0x4a5340 })    // тент кунга
  const lightMat = new THREE.MeshLambertMaterial({ color: 0xf7ecc0, emissive: 0x6a6448 })
  const tailMat = new THREE.MeshLambertMaterial({ color: 0x8a2820, emissive: 0x40100a })

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = hi
    m.receiveShadow = hi
    g.add(m)
    return m
  }

  // рама + широкие пороги
  box(0.14, 0.18, 4.5, darkMat, -0.5, 0.4, 0)
  box(0.14, 0.18, 4.5, darkMat, 0.5, 0.4, 0)
  box(0.22, 0.1, 2.6, metalMat, -1.0, 0.62, -0.4)
  box(0.22, 0.1, 2.6, metalMat, 1.0, 0.62, -0.4)
  // ---- кабина с ГЛУХОЙ крышей (в отличие от открытого джипа) ----
  box(1.86, 0.66, 1.9, paintMat, 0, 0.98, 1.25)          // низ кабины
  box(1.86, 0.62, 1.86, paintMat, 0, 1.62, 1.22)         // верх кабины
  const ws = box(1.72, 0.5, 0.05, glassMat, 0, 1.62, 2.18)
  ws.rotation.x = -0.12                                   // лобовое
  box(0.05, 0.42, 1.5, glassMat, -0.93, 1.6, 1.2)         // боковые стёкла
  box(0.05, 0.42, 1.5, glassMat, 0.93, 1.6, 1.2)
  box(1.9, 0.09, 2.0, paintDark, 0, 1.96, 1.22)            // крыша
  // бугель-«кенгурятник»: решётка + боковые стойки к бамперу + крюк-лебёдка
  // (v35.1 по VLM: горизонтальные прутья висели без крепления по краям)
  box(1.9, 0.14, 0.2, metalMat, 0, 0.82, 2.42)
  for (let i = 0; i < 3; i++) box(1.9, 0.05, 0.05, metalMat, 0, 0.5 + i * 0.32, 2.5)
  for (const sx of [-0.9, 0.9]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.75, 0.06), metalMat)
    post.position.set(sx, 0.68, 2.46)
    g.add(post)
  }
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 10), metalMat)
  hook.position.set(0, 0.6, 2.62)
  hook.rotation.y = Math.PI / 2
  g.add(hook)
  // фары (спереди) + габариты (v35.1 БАГФИКС по VLM: стояли в СЕРЕДИНЕ
  // кузова z=0.26 — не видны с кормы; v35.2 по VLM: у нижних углов их
  // закрывала запаска/канистра и они терялись — теперь КРУПНЕЕ, СВЕТЛЕЕ,
  // на ВЕРХНИХ углах заднего клапана, с усиленным emissive)
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 10), lightMat)
    hl.rotation.x = Math.PI / 2
    hl.position.set(sx, 1.06, 2.24)
    g.add(hl)
  }
  const tailBright = new THREE.MeshLambertMaterial({ color: 0xb03024, emissive: 0x70160c })
  box(0.3, 0.16, 0.06, tailBright, -0.72, 1.78, -2.53)
  box(0.3, 0.16, 0.06, tailBright, 0.72, 1.78, -2.53)
  // ---- ФАРА-ИСКАТЕЛЬ: стойка над ПЕРЕДНЕЙ кромкой крыши, корпус крупный
  // (v35.1 по VLM: головка была мелкой и «тонула» за крышей; стойка
  // стояла в середине крыши и читалась как труба СКВОЗЬ кузов)
  const spotPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.38, 8), metalMat)
  spotPole.position.set(0, 2.17, 1.55)
  spotPole.castShadow = hi
  g.add(spotPole)
  // подкос от крыши к верху стойки (треугольник жёсткости)
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.42), metalMat)
  brace.position.set(0, 2.34, 1.77)
  brace.rotation.x = -0.75
  g.add(brace)
  const spotHead = new THREE.Group()                       // головка: корпус + «стекло»
  spotHead.position.set(0, 2.42, 1.5)
  spotHead.rotation.x = 0.5                                  // смотрит вперёд-вниз (днём декор)
  const shBody = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.34, 12), darkMat)
  shBody.rotation.x = Math.PI / 2
  shBody.castShadow = hi
  spotHead.add(shBody)
  const shGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 12), lightMat)
  shGlass.rotation.x = Math.PI / 2
  shGlass.position.z = 0.19
  spotHead.add(shGlass)
  g.add(spotHead)
  const spotMesh = spotHead                                 // для прожектора game.ts
  // ---- кунг: каркас дуг + тент над грузовой платформой ----
  box(1.9, 0.3, 2.6, paintDark, 0, 0.94, -1.25)            // платформа
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 6, 12, Math.PI), metalMat)
    arc.rotation.y = Math.PI / 2
    arc.position.set(0, 1.06, -0.35 - i * 0.9)
    arc.castShadow = hi
    g.add(arc)
  }
  box(1.92, 0.07, 0.9, tarpMat, 0, 2.0, -1.25)            // тент: плоские полотна
  box(0.06, 0.9, 2.55, tarpMat, -0.95, 1.5, -1.25)
  box(0.06, 0.9, 2.55, tarpMat, 0.95, 1.5, -1.25)
  box(1.92, 0.62, 0.05, tarpMat, 0, 1.62, -2.5)            // задний клапан
  box(1.92, 0.07, 0.05, metalMat, 0, 2.02, -0.3)          // горловина кузова у кабины
  // запаска на корме: на кронштейне-площадке (v35.1 по VLM: «парила»
  // над бампером без опоры) + канистра
  const spareMount = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.07), metalMat)
  spareMount.position.set(-0.5, 1.0, -2.6)
  g.add(spareMount)
  const spare = makeWheel(0.5, 0.34, hi)
  spare.rotation.y = Math.PI / 2
  spare.position.set(-0.5, 1.0, -2.68)
  g.add(spare)
  box(0.34, 0.4, 0.16, new THREE.MeshLambertMaterial({ color: 0x5a3a2a }), 0.62, 1.12, -2.6)

  // колёса: 4×4, крупнее джиповых
  const wheels: THREE.Object3D[] = []
  const frontSteer: THREE.Group[] = []
  const layout: [number, number, boolean][] = [
    [-0.98, 1.45, true], [0.98, 1.45, true], [-0.98, -1.45, false], [0.98, -1.45, false],
  ]
  for (const [x, z, front] of layout) {
    const w = makeWheel(0.5, 0.4, hi)
    if (front) {
      const sg = new THREE.Group()
      sg.position.set(x, 0.5, z)
      sg.add(w)
      w.position.set(0, 0, 0)
      g.add(sg)
      frontSteer.push(sg)
    } else {
      w.position.set(x, 0.5, z)
      g.add(w)
    }
    wheels.push(w)
  }
  return { group: g, wheels, frontSteer, spotMesh }
}

// ------------------------------------------------------------
// v55: габариты класса — единый источник для OBB-тестов (луч,
// точка-внутри, детектор наезда). Было три копии тернарников
// ------------------------------------------------------------
export function vehHalfExtents(kind: string): { hx: number; hz: number } {
  // v59: велосипед — узкий габарит (0.45 × 1.0): пролезает в ворота/
  // между столбов, где джип не пройдёт
  if (kind === 'bike') return { hx: 0.45, hz: 1.0 }
  // v272 БАГФИКС (аудит «ПРОКАЧАЙ ИГРУ»): sled/snowmobile/apc получали
  // дефолт «багги» (0.88 × 1.7) — пули шли навылет сквозь 2/3 БТР,
  // сани били фантомным размахом втрое шире полозьев. Значения —
  // точно из спавн-коллайдера (единственный источник истины).
  const hx = kind === 'jeep' ? 1.0 : kind === 'moto' ? 0.45 : kind === 'pickup' ? 1.1 : kind === 'truck' ? 1.3 : kind === 'rowboat' ? 0.75 : kind === 'boat' ? 1.05 : kind === 'sled' ? 0.3 : kind === 'snowmobile' ? 0.6 : kind === 'apc' ? 1.55 : 0.88
  const hz = kind === 'jeep' ? 2.25 : kind === 'moto' ? 1.15 : kind === 'pickup' ? 2.6 : kind === 'truck' ? 3.15 : kind === 'rowboat' ? 1.75 : kind === 'boat' ? 2.45 : kind === 'sled' ? 0.75 : kind === 'snowmobile' ? 1.55 : kind === 'apc' ? 3.9 : 1.7
  return { hx, hz }
}

// ------------------------------------------------------------
// Луч против ориентированного бокса машины (OBB)
// ------------------------------------------------------------
export function raycastVehicle(v: Vehicle, origin: THREE.Vector3, dir: THREE.Vector3): number | null {
  const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw)
  // v49 БАГФИКС «пули навылет через грузовик»: OBB сводился к габаритам
  // джипа (hx 0.88 / hz 1.7) — 6,6-метровый «БЕГЕМОТ» пробивался
  // сквозь кабину и борт; лодка была выше своего коллайдера. Теперь
  // каждый класс — по своим размерам (центр/полувысота согласованы
  // с коллайдером спавна)
  const cy = v.kind === 'moto' ? 0.7 : isWatercraft(v.kind) ? 0.55 : v.kind === 'truck' ? 1.35 : v.kind === 'pickup' ? 1.05 : v.kind === 'bike' ? 0.62 : v.kind === 'apc' ? 1.9 : 0.95
  const ox = origin.x - v.pos.x
  const oy = origin.y - (v.pos.y + cy)
  const oz = origin.z - v.pos.z
  const lx = ox * cosY - oz * sinY
  const lz = ox * sinY + oz * cosY
  const ly = oy
  const dx = dir.x * cosY - dir.z * sinY
  const dz = dir.x * sinY + dir.z * cosY
  const dy = dir.y
  const { hx, hz } = vehHalfExtents(v.kind)
  const hy = v.kind === 'moto' ? 0.65 : v.kind === 'truck' ? 1.3 : v.kind === 'pickup' ? 1.0 : isWatercraft(v.kind) ? 0.55 : v.kind === 'bike' ? 0.6 : v.kind === 'apc' ? 1.75 : 0.85
  let tmin = 0, tmax = Infinity
  const axes: [number, number, number][] = [[lx, dx, hx], [ly, dy, hy], [lz, dz, hz]]
  for (const [o, d, h] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < -h || o > h) return null
      continue
    }
    let t1 = (-h - o) / d, t2 = (h - o) / d
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s }
    if (t1 > tmin) tmin = t1
    if (t2 < tmax) tmax = t2
    if (tmin > tmax) return null
  }
  return tmin > 0.2 ? tmin : null
}

/** v54: точка ВНУТРИ коллайдера техники (габариты — как у
 *  raycastVehicle). Нужно ботовскому LOS: техника закрывает взгляд,
 *  но НЕ должна «слепить» цель-водителя внутри себя (иначе боты
 *  перестали бы замечать едущего игрока и не стреляли по машине) */
export function pointInVehicle(v: Vehicle, p: THREE.Vector3): boolean {
  const cy = v.kind === 'moto' ? 0.7 : isWatercraft(v.kind) ? 0.55 : v.kind === 'truck' ? 1.35 : v.kind === 'pickup' ? 1.05 : v.kind === 'bike' ? 0.62 : v.kind === 'apc' ? 1.9 : 0.95
  const { hx, hz } = vehHalfExtents(v.kind)
  const hy = v.kind === 'moto' ? 0.65 : v.kind === 'truck' ? 1.3 : v.kind === 'pickup' ? 1.0 : isWatercraft(v.kind) ? 0.55 : v.kind === 'bike' ? 0.6 : v.kind === 'apc' ? 1.75 : 0.85
  const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw)
  const ox = p.x - v.pos.x
  const oy = p.y - (v.pos.y + cy)
  const oz = p.z - v.pos.z
  const lx = ox * cosY - oz * sinY
  const lz = ox * sinY + oz * cosY
  return Math.abs(lx) <= hx + 0.25 && Math.abs(lz) <= hz + 0.25 && Math.abs(oy) <= hy + 0.3
}

// ------------------------------------------------------------
// v44 «ЛУЧ»: посадка техники — рельеф по окружности колёс
// (8 точек на R 1.66 м — инвариантно к повороту машины). Разброс
// > 0.85 м = машина стоит сквозь склон: кузов по высоте ЦЕНТРА,
// вверх по склону — колёса в воздухе (VLM на санатории: «багги
// поперёк склона, передние колёса не касаются»). Экспорт — для
// юнит-теста.
// ------------------------------------------------------------
export function vehicleSlopeOk(x: number, z: number, _yaw = 0, spread = 0.55): boolean {
  let mn = Infinity, mx = -Infinity
  for (let i = 0; i < 8; i++) {
    const h = terrainHeight(x + Math.cos(i / 8 * Math.PI * 2) * 1.66,
                            z + Math.sin(i / 8 * Math.PI * 2) * 1.66)
    mn = Math.min(mn, h); mx = Math.max(mx, h)
  }
  return mx - mn <= spread
}

// ------------------------------------------------------------
// Менеджер транспорта
// ------------------------------------------------------------
// v292 ОПТ-2: scratch-вектор курса — без new на каждую машину
// каждый кадр (~50 машин × 60 к/с = 3000 аллокаций/с для GC)
const _vFwd = new THREE.Vector3()

export class VehicleManager {
  vehicles: Vehicle[] = []
  hooks: VehicleHooks | null = null
  private scene: THREE.Scene
  private audio: GameAudio
  private hi: boolean
  private nextId = 1
  private time = 0 // для качки катера на волнах
  // v60 «ПЛАВНОСТЬ»: радиус отсечения техники по дистанции
  // (как у ботов — привязка к туману из game.ts)
  cullDistSq = 700 * 700
  /** v162 «ПОГОДА-ФИЗИКА»: сцепление с дорогой 0..1 (1 = сухо).
   *  game.ts обновляет каждый кадр из weather.gripK: дождь
   *  удлиняет тормозной путь и срывает занос */
  roadGrip = 1
  /** v166: глубина лужи в точке (мокрость 0..1); game.ts подключает
   *  из weather.puddleDepthAt — аквапланирование на лужах */
  puddleDepth: (x: number, z: number) => number = () => 0
  /** v243 «СУГРОБЫ»: сопротивление сугроба в точке 0..0.85 (game.ts
   *  подключает из drifts.resistanceAt) — машина вязнет и
   *  пробивается с замедлением */
  driftDepth: (x: number, z: number) => number = () => 0
  /** v168 «ГРЯЗЕВЫЕ БРЫЗГИ»: мокрость мира 0..1 (инерция луж) —
   *  на грунтовках грязь летит из-под колёс, пока земля мокрая,
   *  и держится ещё ~3 мин после дождя (wetness сохнет медленно) */
  wetness = 0
  /** v168: точка на грунтовой дороге? (карьер/нефтепровод/ГЭС/
   *  тропа); game.ts подключает по полилиниям мира */
  dirtAt: (x: number, z: number) => boolean = () => false

  constructor(scene: THREE.Scene, rand: () => number, towns: Town[], audio: GameAudio, quality: 'low' | 'high' | 'ultra') {
    this.scene = scene
    this.audio = audio
    this.hi = quality !== 'low'

    // v152R: GLB могли уже догрузиться (или догрузятся позже конструктора).
    // По готовности — пересобрать вид ВСЕХ живых машин (процедурный фолбэк
    // → текстурные модели автора); физика/коллайдеры/курс не трогаем
    onVehiclesLoaded(() => this.upgradeAllToGLB())

    // точки спавна вдоль дорог между локациями
    const spots: THREE.Vector3[] = []
    let guard = 0
    while (spots.length < 8 && guard < 800) {
      guard++
      const [ai, bi] = ROAD_LINKS[Math.floor(rand() * ROAD_LINKS.length)]
      const a = TOWNS_LAYOUT[ai], b = TOWNS_LAYOUT[bi]
      const t = 0.16 + rand() * 0.68
      const px = a.x + (b.x - a.x) * t + (rand() - 0.5) * 36
      const pz = a.z + (b.z - a.z) * t + (rand() - 0.5) * 36
      // v10: groundHeight — машина может заспавниться прямо на палубе моста
      // (v12: «сверху» — палуба засчитывается, как при падении с неба)
      const y = groundHeight(px, pz, 999)
      if (y < 2.3 || y > 32) continue
      // v44 «ЛУЧ»: не на склоне — колёса по рельефу (было: джип у
      // (−345,57) — разброс 1.58 м — колёса в воздухе/сквозь землю;
      // багги у санатория (79,163) — 0.81 м, «передние колёса парят»)
      if (!vehicleSlopeOk(px, pz, 0)) continue
      // не внутри здания
      let bad = false
      outer: for (const tn of towns) {
        for (const bb of tn.buildings) {
          if (Math.abs(px - bb.cx) < bb.w / 2 + 6 && Math.abs(pz - bb.cz) < bb.d / 2 + 6) { bad = true; break outer }
        }
      }
      if (bad) continue
      // v16 БАГФИКС «машина в дереве»: спавн проверяет статические
      // коллайдеры рядом (деревья/скалы/знаки) — раньше машина могла
      // оказаться впритык к стволу, «залипнуть» и разбиться об него.
      // Сетка 40×40 — проверяем 4 точки вокруг, чтобы поймать соседние ячейки
      for (const [ox, oz] of [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40]] as [number, number][]) {
        for (const c of collidersNear(px + ox, pz + oz)) {
          const ex = (c.hx ?? c.r ?? 0.5)
          const ez = (c.hz ?? c.r ?? 0.5)
          if (Math.abs(px - c.cx) < ex + 3.2 && Math.abs(pz - c.cz) < ez + 3.2 && c.y1 > y + 0.5) { bad = true; break }
        }
        if (bad) break
      }
      if (bad) continue
      if (spots.some(s => Math.hypot(s.x - px, s.z - pz) < 110)) continue
      spots.push(new THREE.Vector3(px, y, pz))
    }
    spots.forEach((s, i) => {
      // v16: каждый 4-й — мотоцикл «ВЕПРЬ» (быстрый, но хрупкий)
      this.spawn(i % 4 === 3 ? 'moto' : i % 3 === 1 ? 'buggy' : 'jeep', s, rand)
    })

    // v10 «МОСТЫ»: катера «Стриж» — у дока порта и под большими мостами
    for (const bs of BOAT_SPOTS) {
      if (terrainHeight(bs.x, bs.z) > -1.2) continue // insufficient depth
      this.spawn('boat', new THREE.Vector3(bs.x, 0.15, bs.z), rand, bs.yaw)
    }
    // v56 «КЛЁВ»: ВЁСЕЛЬНАЯ ЛОДКА на «ТИХОМ» — у западного края
    // пирса ГЭС (под килём ~2.3 м; плавучесть — от waterSurfaceAt,
    // так что лодка ходит по ОЗЕРУ: пирс → остров «КАРАСЬ» → берега)
    this.spawn('rowboat', new THREE.Vector3(ROWBOAT_SPOT.x, (waterSurfaceAt(ROWBOAT_SPOT.x, ROWBOAT_SPOT.z) ?? 0) + 0.16, ROWBOAT_SPOT.z), rand, ROWBOAT_SPOT.yaw)
    // v242 «САНКИ»: зимой — санки «ЛД-1» на вершинах холмов (метео-
    // станция, обсерватория, элеватор, дамба ГЭС): катание с горы
    // к замёрзшему морю/долине. Летом санок нет (снега нет)
    if (isWinter()) {
      for (const ss of SLED_SPOTS) {
        this.spawnAt('sled', ss.x, ss.z, ss.yaw, rand)
      }
      // v250 «СНЕГОХОД»: Polaris 850 у канатки (санаторий/обсерватория),
      // метеостанции и в Луговом — по паре с малого старта
      this.spawnAt('snowmobile', 105 + 12, 245 + 6, 0.4, rand)
      this.spawnAt('snowmobile', 105 + 18, 245 - 4, 0.9, rand)
      this.spawnAt('snowmobile', -105 - 10, -385 + 8, -1.8, rand)
      this.spawnAt('snowmobile', -272 + 6, -288 + 10, 2.4, rand)
      this.spawnAt('snowmobile', -40, 60, 0.2, rand)
    }
    // v252 «БТР-80» (выбор юзера, GameDev Nick CC-BY): заброшенный
    // у ворот БАЗЫ «ЩИТ» (в 20 м от площадки Ми-8); БЕЗ зимнего гейта
    // — военная техника стоит круглый год. Броня 400 HP, 80 км/ч,
    // бак 300 л дизеля (старт полупустой — заправка = геймплей)
    this.spawnAt('apc', -243 - 16, 130 + 12, 1.9, rand)
  }

  /** v24 «ГЛУБИНА»: точечный спавн техники (сценарные машины).
   * Самосвалы «БЕГЕМОТ» — на берме карьера и на съезде с Р-7 */
  spawnAt(kind: VehicleKind, x: number, z: number, yaw: number, rand: () => number = Math.random): Vehicle {
    const y = groundHeight(x, z, 999)
    return this.spawn(kind, new THREE.Vector3(x, y, z), rand, yaw)
  }

  private spawn(kind: VehicleKind, pos: THREE.Vector3, rand: () => number, yawOverride?: number): Vehicle {
    const paint = PAINTS[Math.floor(rand() * PAINTS.length)]
    const isPickup = kind === 'pickup'
    // v152R «ВОССТАНОВЛЕНИЕ»: GLB-модели с текстурами (модуль v147/v150).
    // Контракт билдеров тот же (group/wheels/frontSteer/wheelR) — подмена
    // бесшовная; фолбэк на процедурные, если GLB ещё не загружен.
    const glb = buildVehicleModel(kind)
    const built = glb ?? (isPickup
      ? buildPickup(this.hi)
      : kind === 'jeep' ? buildJeep(paint, this.hi)
        : kind === 'buggy' ? buildBuggy(paint, this.hi)
          : kind === 'moto' ? buildMoto(paint, this.hi)
            : kind === 'truck' || kind === 'apc' ? buildTruck(paint, this.hi)
              : kind === 'rowboat' ? buildRowboat(this.hi)
                : kind === 'bike' ? buildBicycle(paint, this.hi)
                  : kind === 'sled' ? buildSled(this.hi)
                    : kind === 'snowmobile' ? buildSled(this.hi)
                    : buildBoat(kind === 'boat' ? 0x9fb6c2 : paint, this.hi))
    const yaw = yawOverride ?? rand() * Math.PI * 2
    built.group.position.copy(pos)
    built.group.rotation.y = yaw
    // v258: чехлы фар/поворотников СНЯТЫ по репорту юзера
    // v268 «ЖИВЫЕ ВЁСЛА»: выцепить мешы вёсел (rowboat) для анимации.
    // ГЛБ-лодка вёсел НЕ содержит (сеть/удочка автора — без вёсел):
    // добавляем ДВА процедурных вёсла по бортам. v269 БАГФИКС двух
    // ошибок v268: (1) вёсла ставились по МИРОВОМУ bbox группы уже
    // с поворотом yaw → при развёрнутой лодке уезжали в сторону от
    // борта; теперь габариты считаются по ЛОКАЛЬНЫМ boundingBox
    // геометрий тела (до world-матрицы). (2) древко было повёрнуто
    // вдоль X (поперёк лодки): вёсла торчали вбок; теперь вдоль Z
    // (нос — +Z), лопасть к корме, как у процедурного фолбэка
    let oars: Vehicle['oars']
    if (kind === 'rowboat') {
      const L = built.group.getObjectByName('oarL') ?? null
      const R = built.group.getObjectByName('oarR') ?? null
      if (!L || !R) {
        // v270 БАГФИКС «ВЁСЛА УЛЕТЕЛИ»: v269 вращал МИРОВОЙ bbox
        // группы вокруг МИРОВОГО НУЛЯ (makeRotationY(-yaw)) — при
        // лодке вдалеке от (0,0) (спавн у пирса, pos ~500,-230)
        // обратный поворот отбрасывал габариты в произвольную
        // сторону, вёсла ложились непонятно где. Правильно: временно
        // поставить группу в тождество (0,0,0, без поворота),
        // снять ЛОКАЛЬНЫЕ габариты мешей, вернуть трансформ. Синхронно
        // — между кадрами рендера никто не видит подмены
        const gp = built.group.position.clone()
        const gr = built.group.rotation.y
        built.group.position.set(0, 0, 0)
        built.group.rotation.y = 0
        built.group.updateMatrixWorld(true)
        const bbL = new THREE.Box3()
        built.group.traverse(o => {
          const m = o as THREE.Mesh
          if (!m.isMesh) return
          m.geometry.computeBoundingBox()
          bbL.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld))
        })
        built.group.position.copy(gp)
        built.group.rotation.y = gr
        built.group.updateMatrixWorld(true)
        const mkOar = (sgn: number): THREE.Object3D => {
          const shaft = new THREE.Mesh(
            new THREE.CylinderGeometry(0.028, 0.034, 2.3, 8),
            new THREE.MeshLambertMaterial({ color: 0x8a6a44 }),
          )
          // v269: древко ВДОЛЬ Z — поворот из оси Y цилиндра кормой
          shaft.rotation.x = Math.PI / 2
          const blade = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.05, 0.4),
            new THREE.MeshLambertMaterial({ color: 0x74542f }),
          )
          blade.position.z = -1.1
          const holder = new THREE.Group()
          holder.name = sgn < 0 ? 'oarL' : 'oarR'
          holder.add(shaft, blade)
          built.group.add(holder)
          return holder
        }
        const L2 = mkOar(-1), R2 = mkOar(1)
        for (const [o, sgn] of [[L2, -1], [R2, 1]] as const) {
          // «лёжа у борта»: чуть выше планширя, лопасти к корме
          o.position.set(sgn * (bbL.max.x * 0.72), bbL.max.y * 0.35, -0.2)
          o.rotation.y = sgn * 0.12
        }
        oars = { L: L2, R: R2, phase: 0 }
      } else {
        oars = { L, R, phase: 0 }
      }
    }

    this.scene.add(built.group)
    const isBoat = kind === 'boat'
    const isRow = kind === 'rowboat'
    const isMoto = kind === 'moto'
    const isTruck = kind === 'truck'
    const isBike = kind === 'bike'
    const isSled = kind === 'sled'
    const isSnm = kind === 'snowmobile'
    const isApc = kind === 'apc'
    const collider: Collider = {
      kind: 'box', cx: pos.x, cz: pos.z,
      y0: pos.y, y1: pos.y + (isBoat ? 1.15 : isRow ? 0.95 : isMoto ? 1.3 : isTruck ? 2.75 : isPickup ? 2.45 : isBike ? 1.15 : isSled ? 0.55 : isSnm ? 1.35 : isApc ? 2.9 : 1.9),
      hx: isBoat ? 1.05 : isRow ? 0.75 : isMoto ? 0.55 : isTruck ? 1.3 : isPickup ? 1.1 : isBike ? 0.42 : isSled ? 0.3 : isSnm ? 0.6 : isApc ? 1.55 : 1.0, hz: isBoat ? 2.45 : isRow ? 1.75 : isMoto ? 1.25 : isTruck ? 3.15 : isPickup ? 2.6 : isBike ? 1.05 : isSled ? 0.75 : isSnm ? 1.55 : isApc ? 3.9 : 2.2,
      vehicle: true,
    }
    dynamicColliders.push(collider)
    const v: Vehicle = {
      id: this.nextId++,
      kind,
      mesh: built.group,
      pos: pos.clone(),
      yaw,
      speed: 0,
      steerVis: 0,
      // v35 «ИСКАТЕЛЬ»: пикап «БАРС» — 160 HP, 25 м/с (90 км/ч),
      // разгон медленнее джипа, зато клиренс/проходимость — лезет
      // куда джип не доедет (за счёт массы переваливает уклоны)
      // v56 «КЛЁВ»: вёсельная лодка — 50 HP (сухие доски), 4.2 м/с
      // (грести быстро не выйдет), разгон вялый, зато ТИХАЯ
      // v59 «СТРЕЛА-2»: велосипед — 40 HP (аломиниевые спицы/рама),
      // 12.5 м/с (45 км/ч — спринт на передачах), разгон 3 м/с²
      // (человек-мотор), руль острый (2.4 рад/с)
      // v250 «СНЕГОХОД»: Polaris 850 — 85 HP (пластик+алюминий),
      hp: kind === 'jeep' ? 110 : isBoat ? 70 : isRow ? 50 : isMoto ? 60 : isTruck ? 200 : isPickup ? 160 : isBike ? 40 : isSled ? 25 : isSnm ? 85 : isApc ? 400 : 75,
      maxHp: kind === 'jeep' ? 110 : isBoat ? 70 : isRow ? 50 : isMoto ? 60 : isTruck ? 200 : isPickup ? 160 : isBike ? 40 : isSled ? 25 : isSnm ? 85 : isApc ? 400 : 75,
      destroyed: false,
      occupied: false,
      hitByPlayer: false,
      wheels: built.wheels,
      frontSteer: built.frontSteer,
      spotMesh: isPickup ? (built as unknown as { spotMesh: THREE.Object3D }).spotMesh : undefined,
      oars,
      collider,
      // v242 «САНКИ»: 9 м/с с горы (вес разгоняет), разгон руками
      // только 1.2 м/с² и ТОЛЬКО по снегу/льду (летом санки не едут),
      // руль — лёгкий наклон корпуса (1.6 рад/с)
      // v250: снегоход 31 м/с (~112 км/ч — честный Polaris 850),
      // разгон злой 9.5 (двухтактный 850-й), руль острый 2.6
      maxSpeed: kind === 'jeep' ? 23 : isBoat ? 13.5 : isRow ? 4.2 : isMoto ? 33 : isTruck ? 16.5 : isPickup ? 25 : isBike ? 12.5 : isSled ? 9 : isSnm ? 31 : isApc ? 21 : 29,
      accel: kind === 'jeep' ? 6.8 : isBoat ? 3.4 : isRow ? 1.7 : isMoto ? 10.5 : isTruck ? 4.6 : isPickup ? 6.0 : isBike ? 3.0 : isSled ? 1.2 : isSnm ? 9.5 : isApc ? 5.2 : 8.6,
      steerRate: kind === 'jeep' ? 1.8 : isBoat ? 0.85 : isRow ? 1.1 : isMoto ? 2.5 : isTruck ? 1.4 : isPickup ? 1.9 : isBike ? 2.4 : isSled ? 1.6 : isSnm ? 2.6 : isApc ? 1.2 : 2.15,
      rpm: 900,
      // v178 «ТОПЛИВО»: баки по виду — у самосвала 120 л (жрёт как
      // положено), у мото 14 л, катер 60 л. Старт с ПОЛУПУСТЫМ баком
      // (55-75%) — на острове машины стоят давно, finding fuel =
      // часть геймплея. Вёсельная лодка/велик — топливо не нужно
      // (fuelRate 0, fuelMax 0 — HUD не показывает)
      fuelMax: isRow || isBike || isSled ? 0 : isSnm ? 30 : isTruck ? 120 : isMoto ? 14 : isBoat ? 60 : isPickup ? 80 : kind === 'jeep' ? 75 : isApc ? 300 : 55,
      fuel: 0,   // заполняется ниже (полупустой старт)
      fuelRate: isRow || isBike || isSled ? 0 : isSnm ? 0.10 : isTruck ? 0.32 : isMoto ? 0.05 : isBoat ? 0.24 : isPickup ? 0.16 : kind === 'jeep' ? 0.14 : isApc ? 0.45 : 0.12,
      // v178 «КПП»: старт на нейтрали, движок молотит холостые
      gear: 0,
      gearT: 0,
      smokeT: 0,
      dustT: 0,
      wheelR: glb ? (vehicleWheelR(kind) ?? (isMoto ? 0.33 : isTruck ? 0.62 : isPickup ? 0.5 : isBike ? 0.34 : 0.46)) : (isMoto ? 0.33 : isTruck ? 0.62 : isPickup ? 0.5 : isBike ? 0.34 : 0.46),
      botDriver: null,
      botTarget: new THREE.Vector3(),
      stuckT: 0,
      unstuckT: 0,
      unstuckDir: 0,
      runHitCd: 0,
    }
    // v178 «ТОПЛИВО»: старт с полупустым баком (55-75%) — машина
    // стоит на острове давно; находим бензин = часть геймплея
    v.fuel = v.fuelMax * (0.55 + rand() * 0.2)
    this.vehicles.push(v)
    return v
  }

  current(): Vehicle | null {
    for (const v of this.vehicles) if (v.occupied) return v
    return null
  }

  /** v152R: пересобрать вид всех живых машин до GLB (грузы пришли
   *  после спавна). Меняет mesh-содержимое на месте, обновляет
   *  wheels/frontSteer/wheelR; коллайдер/HP/скорость не трогаем */
  private upgradeAllToGLB(): void {
    // v165 БАГФИКС: this.vehicles[i] индексировал ОТФИЛЬТРОВАННЫЙ
    // список — при уничтоженной машине до апгрейда колёса уходили
    // НЕ ТОЙ машине. Пары фильтруются вместе.
    const pairs = this.vehicles.filter(v => !v.destroyed)
    const entries = pairs.map(v => ({ kind: v.kind, mesh: v.mesh, pos: v.pos, yaw: v.yaw, scene: this.scene }))
    const results = upgradeVehiclesToGLB(entries)
    let n = 0
    for (let i = 0; i < results.length; i++) {
      const r = results[i]
      if (!r.upgraded) continue
      const v = pairs[i]
      v.wheels = r.wheels
      v.frontSteer = r.frontSteer
      if (r.wheelR > 0) v.wheelR = r.wheelR
      v.susp = undefined   // v165: колёс стало ДРУГОЕ число (кластеры/живые вырезки) — пружины пересоздать под новую длину
      n++
    }
    if (n) console.log('[vehicles3d] GLB-апгрейд:', n, 'машин')
  }

  nearest(pos: THREE.Vector3, maxD: number): Vehicle | null {
    let best: Vehicle | null = null
    let bd = maxD * maxD
    for (const v of this.vehicles) {
      if (v.destroyed) continue
      if (v.botDriver) continue // v19: за рулём бот — игрока не сажаем
      // v14 БАГФИКС «посадка сквозь палубу»: дистанция была только
      // по XZ — игрок на палубе моста «садился» в катер ПОД мостом
      // (горизонтально близко). Теперь и по высоте: транспорт на
      // другом уровне (±2.5 м) не считается ближайшим
      if (Math.abs(v.pos.y - pos.y) > 2.5) continue
      const d = (v.pos.x - pos.x) ** 2 + (v.pos.z - pos.z) ** 2
      if (d < bd) { bd = d; best = v }
    }
    return best
  }

  // ------------------------------------------------------------
  // v19 «ПЕРЕКАТ»: боты за рулём — сев в машину при далёкой зоне,
  // бот доезжает до круга и продолжает пешком. Максимум 3 машины
  // одновременно, только джипы/багги/мото (катера — отдельная физика)
  // ------------------------------------------------------------
  freeVehicleNear(x: number, z: number, r: number): Vehicle | null {
    let best: Vehicle | null = null
    let bd = r * r
    for (const v of this.vehicles) {
      // v24: самосвалы боты не берут (медленный — не доедет к зоне;
      // ИИ-руление настраивалось по лёгким машинам); v35: и «БАРС» —
      // тяжёлый пикап с кунгом — армейская техника только для игрока;
      // v59: и велосипед — боты педали не крутят (мотор-ИИ под них
      // не настраивался), «СТРЕЛА» — привилегия игрока
      if (v.destroyed || v.occupied || v.botDriver || isWatercraft(v.kind) || v.kind === 'truck' || v.kind === 'pickup' || v.kind === 'bike') continue
      const d = (v.pos.x - x) ** 2 + (v.pos.z - z) ** 2
      if (d < bd) { bd = d; best = v }
    }
    return best
  }

  botDriverCount(): number {
    let n = 0
    for (const v of this.vehicles) if (v.botDriver) n++
    return n
  }

  enterBot(v: Vehicle, bot: Bot): boolean {
    if (v.destroyed || v.occupied || v.botDriver || isWatercraft(v.kind) || v.kind === 'truck' || v.kind === 'pickup' || v.kind === 'bike') return false
    v.botDriver = bot
    v.stuckT = 0
    v.unstuckT = 0
    v.botTarget.copy(bot.pos)
    return true
  }

  exitBot(v: Vehicle, bot: Bot) {
    if (v.botDriver !== bot) return
    v.botDriver = null
    // v51 КРИТФИКС «собственная машина переезжает водителя»: бот
    // выпрыгивал в 1.7 м от центра, а детектор наезда считает попадание
    // уже в 1.95 м — КАЖДЫЙ выход на ходу (d<140 — например) кончался
    // ударом собственной катящейся машины (55 + 8·скорость — почти
    // всегда смерть). Игрока спасал случайно больший шаг (2.7 м).
    // Теперь: (1) кулдаун наезда 1.2 с — безводная машина проезжает
    // мимо; (2) шаг 2.2 м — за пределами радиуса; (3) из стен —
    // резолвером (машина у стены — не в бетон)
    v.runHitCd = 1.2
    const side = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw))
    bot.pos.set(v.pos.x + side.x * 2.2, v.pos.y, v.pos.z + side.z * 2.2)
    resolveCollisions(bot.pos, 0.33, 1.8, bot.pos.y)
    bot.drivingVehicle = null
  }

  enter(v: Vehicle, player: PlayerController): boolean {
    if (v.destroyed || v.occupied) return false
    if (v.botDriver) return false // v19: за рулём бот
    v.occupied = true
    v.hitByPlayer = true
    player.driving = true
    player.crouched = false
    player.cancelActions()
    // v56: вёсельная лодка — без мотора (тихий ход), катерам
    // движок слышен как раньше; v59: и велосипед — человек-мотор
    // ТИХИЙ (стелс-транспорт: подъезжай без звука, как на лодке)
    // v242: санки — тоже тихие (полозья по снегу)
    if (v.kind !== 'rowboat' && v.kind !== 'bike' && v.kind !== 'sled') this.audio.engineStart()
    return true
  }

  exitPlayer(v: Vehicle, player: PlayerController) {
    v.occupied = false
    player.driving = false
    const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw)
    // v14 БАГФИКС «выход в стену»: точка выхода не проверялась на
    // стены/здания — игрока могло «втиснуть» в геометрию. Пробуем
    // правый борт, левый и корму — где нет столкновений
    // кандидаты: правый борт (2.7 м), левый (-2.7), корма (-3.2)
    const cands: [number, number][] = []
    for (const [ox, oz] of [[-cosY * 2.7, sinY * 2.7], [cosY * 2.7, -sinY * 2.7], [-sinY * 3.2, -cosY * 3.2]] as [number, number][]) {
      cands.push([v.pos.x + ox, v.pos.z + oz])
    }
    let ex = cands[0][0], ez = cands[0][1]
    let ok = false
    for (const [cx2, cz2] of cands) {
      const probe = new THREE.Vector3(cx2, groundHeight(cx2, cz2, v.pos.y + 1) + 0.05, cz2)
      const before = probe.clone()
      const res = resolveCollisions(probe, 0.33, 1.8, probe.y)
      // точка пригодна, если вытолкнуло не сильно (в стене не оказались)
      if (probe.distanceTo(before) < 1.2) { ex = cx2; ez = cz2; ok = true; break }
    }
    if (!ok) { ex = cands[0][0]; ez = cands[0][1] }
    if (isWatercraft(v.kind) && waterSurfaceAt(ex, ez) !== null) {
      // из лодки выпрыгиваем в воду — пловцом у ПОВЕРХНОСТИ
      // (v56 БАГФИКС «выход на дно «ТИХОГО»»: уровень моря был
      // захардкожен — в озере игрока выбрасывало на ложе 2.5,
      // и камера ныряла на 4 м под воду; теперь — от waterSurfaceAt)
      const wsEx = waterSurfaceAt(ex, ez)
      player.pos.set(ex, wsEx !== null ? wsEx - 1.15 : Math.max(terrainHeight(ex, ez), -1.15), ez)
    } else {
      // v10: выход и на палубе моста (groundHeight), и на рельефе;
      // v12 — с учётом высоты машины: под путепроводом не выбросит наверх
      // v242: из вмёрзшей лодки выходим на ЛЁД (groundHeight уже
      // знает про лёд — iceTopAt внутри bridges.groundHeight)
      player.pos.set(ex, groundHeight(ex, ez, v.pos.y + 1) + 0.05, ez)
    }
    this.audio.engineStop()
  }

  damage(v: Vehicle, dmg: number, byPlayer: boolean) {
    if (v.destroyed) return
    v.hp -= dmg
    if (byPlayer) v.hitByPlayer = true
  }

  private explode(v: Vehicle) {
    v.destroyed = true
    v.hp = 0
    v.speed = 0
    this.hooks?.onExplosion(v.pos.clone().add(new THREE.Vector3(0, 1, 0)), v.hitByPlayer)
    // обгоревший остов
    v.mesh.traverse(o => {
      const m = o as THREE.Mesh
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        for (const mm of mats) {
          if (mm instanceof THREE.MeshLambertMaterial) mm.color.multiplyScalar(0.28)
        }
      }
    })
  }

  // позиция водительского места в мире (v19: public — боты тоже садятся)
  seatWorld(v: Vehicle): THREE.Vector3 {
    const lx = v.kind === 'jeep' ? -0.42 : 0
    // v164: у GLB-катера нос до +3.75, корма −1.15 — старое lz=−1.25
    // клало глаза игрока ВНУТРИ кормовой надстройки (клип камеры);
    // сдвигаем в кабину (z≈0..1 у GLB)
    const lz = v.kind === 'jeep' ? 0.2 : isWatercraft(v.kind) ? (v.kind === 'boat' ? 0.2 : -0.6) : v.kind === 'moto' ? -0.3 : v.kind === 'truck' ? 2.05 : v.kind === 'bike' ? -0.18 : v.kind === 'sled' ? -0.1 : 0.15
    const ly = v.kind === 'jeep' ? 1.0 : v.kind === 'boat' ? 1.05 : v.kind === 'rowboat' ? 0.75 : v.kind === 'moto' ? 1.06 : v.kind === 'truck' ? 2.05 : v.kind === 'bike' ? 1.02 : v.kind === 'sled' ? 0.62 : 0.88
    const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw)
    return new THREE.Vector3(
      v.pos.x + lx * cosY + lz * sinY,
      v.pos.y + ly,
      v.pos.z - lx * sinY + lz * cosY,
    )
  }

  // v292 ОПТ-2: таймер редкого тика дальних машин (1 Гц)
  private farTick = 0

  update(dt: number, player: PlayerController, bots: Bot[]) {
    this.time += dt
    this.farTick += dt
    const farSlice = this.farTick >= 1
    if (farSlice) this.farTick = 0
    const px = player.pos.x, pz = player.pos.z
    for (const v of this.vehicles) {
      // если игрок погиб или вышел из состояния — высаживаем
      if (v.occupied && (player.state !== 'ground' || !player.driving)) {
        this.exitPlayer(v, player)
      }

      // v292 ОПТ-2 «ДАЛЬНИЕ МАШИНЫ ЗАМИРАЮТ»: дальше 260 м полный
      // физический тик не виден (туман скрывает) и не нужен. Свободные
      // машины дальше 260 м — редкий тик 1 раз/с (позиция не уплывает:
      // стоящая машина никуда не едет; при сближении — снова полный
      // тик). Занятые (игрок/бот-водитель) — всегда полный
      const far = !v.occupied && !v.botDriver
        && Math.abs(v.pos.x - px) + Math.abs(v.pos.z - pz) > 260
      if (far && !farSlice) continue

      let throttle = 0
      let steerIn = 0
      let braking = false
      if (v.occupied && !v.destroyed) {
        const k = player.keys
        throttle = k['KeyW'] ? 1 : k['KeyS'] ? -1 : 0
        steerIn = k['KeyA'] ? 1 : k['KeyD'] ? -1 : 0
        braking = !!k['Space']
      } else if (v.botDriver && !v.destroyed) {
        // v19 «ПЕРЕКАТ»: бот за рулём — рулит к botTarget,
        // в повороты входит накатом, из «глины» раскачивается назад
        const ai = this.botDriveControls(v, dt)
        throttle = ai.throttle
        steerIn = ai.steer
      }

      const fwd = _vFwd.set(Math.sin(v.yaw), 0, Math.cos(v.yaw))

      if (!v.destroyed && isWatercraft(v.kind)) {
        // v10: катер — своя физика (вода, мель, кильватер);
        // v56 «КЛЁВ»: и вёсельная лодка — тем же путём (вода любого
        // уровня: море 0 / «ТИХОЕ» 6.5 — из waterSurfaceAt)
        // v242 «ЗИМА»: лодки ВМЁРЗЛИ — если под корпусом лёд, вода
        // не работает: корпус стоит на льду как санки (без качки),
        // руление дублируется веткой санок ниже
        this.updateBoat(v, dt, throttle, steerIn, braking)
      } else if (!v.destroyed && v.kind === 'sled') {
        this.updateSled(v, dt, throttle, steerIn, braking)
      } else if (!v.destroyed) {
        // ---- продольная динамика ----
        // v162 «ПОГОДА-ФИЗИКА»: мокрый асфальт — слабее тормоз
        // (grip 0.62 в ливень: тормозной путь ×1.6) и медленнее
        // разгон (колёса буксуют)
        // v239 «ЗИМА»: сцепление по ОПОРЕ. Лёд (море, «ТИХОЕ», канал
        // ГЭС): руль почти не слушается, тормозной путь ×5, разгон
        // внатяг; рыхлый снег — заметно скользит. Летом и на палубе
        // моста (корпус выше льда) — как было.
        // v244 «ЕЩЁ СКОЛЬЗИТ» (репорт: «транспорт ещё немного скользил,
        // а то не очень реалистично»): лёд 0.2→0.17, снег 0.6→0.52 —
        // тормозной путь на снегу ×1.9 (было ×1.67), руль «плывёт»
        const vIceTop = isWinter() ? iceTopAt(v.pos.x, v.pos.z) : null
        const onIce = vIceTop !== null && v.pos.y <= vIceTop + 0.5
        const inSnow = isWinter() && !onIce
        const grip = this.roadGrip * (onIce ? 0.17 : inSnow ? 0.52 : 1)
        // v166 «АКВАПЛАНИРОВАНИЕ»: лужа под центром машины на
        // скорости — вода клинится под колёса: руль и тормоз
        // проседают, корму тянет вбок (лёгкий рандом — как в жизни)
        let pd = 0
        if (this.puddleDepth && Math.abs(v.speed) > 4) {
          pd = this.puddleDepth(v.pos.x, v.pos.z)
        }
        const aquaK = 1 - Math.min(0.55, pd * Math.min(1, Math.abs(v.speed) / 14) * 0.9)
        if (pd > 0.3 && Math.abs(v.speed) > 8) {
          // «всплытие»: небольшая потеря курса (случайный увод)
          v.yaw += (Math.random() - 0.5) * pd * 0.35 * dt * 6
        }
        // v178 «ТОПЛИВО»: бензина нет — не едем. Двигатель глохнет:
        // газ игнорируется, машина только катится по инерции.
        // Боты-водители честно останавливаются (их throttle=0 ниже)
        const outOfFuel = v.fuelMax > 0 && v.fuel <= 0
        // v243 «ПРИВОД»: запоминаем газ для вращения колёс (пустой
        // бак = двигатель заглох — газ игнорируется, пробуксовки нет)
        v.throttleK = !outOfFuel && throttle > 0 ? 1 : 0
        // v178 «КПП»: диапазоны передач — доля от maxSpeed. На своей
        // передаче тяга ПОЛНАЯ, на высшей на малой скорости — «мычит»
        // и не тянет (честная механика без выжима сцепления игроком:
        // коробка автомат по оборотам, но с провалом тяги при сдвиге)
        const GEAR_TOP = [0, 0.22, 0.4, 0.62, 0.82, 1.0]  // доля maxSpeed на каждой передаче (1..5)
        if (v.gearT > 0) v.gearT = Math.max(0, v.gearT - dt)   // сцепление включается
        if (!outOfFuel) {
          // автомат по скорости: включаем передачу под текущую скорость
          let g = 0
          const spdFrac = Math.abs(v.speed) / v.maxSpeed
          for (let i = 1; i <= 5; i++) if (spdFrac <= GEAR_TOP[i] + 0.02) { g = i; break }
          if (v.speed < -0.5) g = -1                          // задний ход
          else if (spdFrac > 1.0) g = 5
          if (g !== v.gear && v.gearT <= 0) {
            v.gear = g
            v.gearT = 0.35          // 0.35 с — «переключение» без тяги
          } else if (g !== v.gear) v.gear = g  // сдвиг сразу, сцепление догонит
        } else if (v.gear !== 0) { v.gear = 0; v.gearT = 0.2 }
        // тяга: на своей передаче 1.0, вне диапазона — падает до 0.25
        let gearPull = 1
        if (v.fuelMax > 0 && v.gear !== 0) {
          const lo = v.gear > 0 ? GEAR_TOP[v.gear - 1] : 0
          const hi = v.gear > 0 ? GEAR_TOP[v.gear] : 0.3
          const frac = Math.abs(v.speed) / v.maxSpeed
          if (frac < lo - 0.03) gearPull = 0.35 + 0.65 * Math.max(0, frac / Math.max(0.05, lo))  // слишком медленно для передачи — тянет вяло
          else if (frac > hi + 0.03) gearPull = 0.55             // перегазовка — отсечка
        }
        if (v.gearT > 0) gearPull = 0.12                          // сцепление выжато — накат
        if (braking) {
          const s = Math.sign(v.speed)
          v.speed -= s * Math.min(Math.abs(v.speed), 16 * grip * aquaK * dt)
        } else if (throttle > 0 && !outOfFuel) {
          v.speed += v.accel * (0.55 + 0.45 * grip * aquaK) * gearPull * dt * Math.max(0.25, 1 - v.speed / v.maxSpeed)
          // расход: газ на месте — холостой, в движении — по газу+скорости
          if (v.fuelMax > 0) v.fuel = Math.max(0, v.fuel - v.fuelRate * dt * (0.3 + 0.7 * Math.min(1, Math.abs(v.speed) / v.maxSpeed)))
        } else if (throttle < 0) {
          if (v.speed > 0.4) v.speed -= (onIce ? 7 : 18) * dt
          else if (!outOfFuel) v.speed -= v.accel * 0.5 * aquaK * gearPull * dt
        } else {
          v.speed *= Math.exp(-0.55 * dt)
          if (Math.abs(v.speed) < 0.15) v.speed = 0
          // холостой расход на нейтрали/стоянке с работающим мотором
          if (v.fuelMax > 0 && v.occupied) v.fuel = Math.max(0, v.fuel - v.fuelRate * 0.06 * dt)
        }
        v.speed = Math.max(v.kind === 'bike' ? -3.2 : -9, Math.min(v.maxSpeed, v.speed))
        if (inSnow) v.speed *= Math.exp(-0.10 * dt)   // v239: рыхлый снег вязнет

        // вода сильно мешает ехать (v10: на палубе моста — сухо!;
        // v12 — с учётом высоты: под путепроводом в воде — всё же вода)
        // v56 БАГФИКС «джип-подлодка в «ТИХОМ»»: все пороги были
        // от уровня МОРЯ (0.35/−0.5/−0.7), а ложе озера +2.5 — выше
        // любого из них: джип съезжал в чашу и ЕЗДИЛ ПО ДНУ ПОД
        // 4 м воды без урона/замедления (мобильный подводный бункер:
        // OBB корпуса ел пули). Теперь глубина считается от
        // АКТУАЛЬНОГО зеркала waterSurfaceAt: море — те же значения,
        // «ТИХОЕ» — честное «захлебнулся» на глубине >0.5 м
        const th = groundHeight(v.pos.x, v.pos.z, v.pos.y + 0.6)
        const wsV = waterSurfaceAt(v.pos.x, v.pos.z)
        const depthV = wsV === null ? -th : wsV - th
        if (depthV > 0.35) v.speed *= Math.exp(-2.4 * dt)
        // v13: застрял в глубокой воде — двигатель захлебнулся
        if (depthV > 0.5) {
          v.speed *= Math.exp(-5 * dt)
          if (Math.abs(v.speed) < 0.3) v.speed = 0
        }

        // ---- руление ----
        // v162 «РЕАЛИЗМ»: руль с инерцией (баранку нельзя повернуть
        // мгновенно; на скорости угол руля меньше) + занос кормы:
        // при резком повороте на скорости машина скользит боком
        // v164 «ОСТРЫЙ РУЛЬ»: жалоба «плохо поворачивается» — три корня:
        // 1) срез угла руля на скорости до 45% (радиус 52 м на максималке
        //    джипа — разворот 180° через 162 м дуги!); 2) рамп полной
        //    резкости только к 9 м/с; 3) инерция баранки τ=0.24с.
        // Теперь: срез максимум −30% (радиус ~35 м), рамп к 6 м/с,
        // баранка τ≈0.11с; колёса рисуют ЧЕСТНЫЙ угол (Ackermann из
        // фактической кривизны — раньше показывали радиус в 2.4-3.7 раза
        // теснее фактического: «колёса повернуты, машина едет прямо»)
        const sf = Math.max(-1, Math.min(1, v.speed / 6))
        const steerMax = 0.55 * (1 - Math.min(0.30, Math.abs(v.speed) / v.maxSpeed * 0.4))
        const steerTarget = steerIn * steerMax
        v.steerReal = (v.steerReal ?? 0) + (steerTarget - (v.steerReal ?? 0)) * Math.min(1, dt * 9)
        // v166: на луже руль проседает (аквапланирование) — при
        // глубине >0.4 курс почти не слушается до 12 м/с
        // v239 «ЗИМА»: на льду руль слабее (колёса скользят боком),
        // при торможении на льду — почти не рулит (колёса блокированы)
        const iceSteer = onIce ? (braking ? 0.3 : 0.72) : 1
        v.yaw += v.steerReal * v.steerRate * sf * aquaK * iceSteer * dt
        // v242 «ПРИВОД»: запоминаем сцепление и скорость поворота —
        // по ним крутятся колёса (дифференциал + пробуксовка ниже)
        v.gripK = grip
        v.yawRateS = v.steerReal * v.steerRate * sf * iceSteer
        const yawRateNow = v.steerReal * v.steerRate * sf * iceSteer
        // v166 БАГФИКС «РУЛЬ В РЕВЕРСЕ»: при заднем ходе колёса
        // рисовались ПЕРЕВЁРНУТО (yawRate при v<0 меняет знак, а
        // знаменатель был беззнаковым — колёса «смотрели» от руля).
        // Честный Ackermann со ЗНАКОВОЙ скоростью: δ = atan(L·ω/v);
        // при |v|<1 кламп знаменателя ±1 (деление не взрывается)
        {
          let sv = v.speed
          if (Math.abs(sv) < 1) sv = sv >= 0 ? 1 : -1
          const steerVisT2 = Math.atan(2.6 * yawRateNow / sv)
          v.steerVis += (steerVisT2 - v.steerVis) * Math.min(1, dt * 10)
        }
        // ЗАНОС: боковое сцепление падает со скоростью И в дождь
        // (roadGrip<1: срыв в скольжение заметно легче); резкая смена
        // курса на 8+ м/с срывает корму в скольжение
        const latGrip = (0.9 - Math.min(0.45, Math.abs(v.speed) / 30)) * grip
        const yawRate = v.steerReal * v.steerRate * sf * iceSteer
        // v244: зимой корму срывает раньше (с 6,5 м/с и меньшего угла) —
        // занос виден на городских скоростях, а не только на трассе
        const driftV = isWinter() ? 6.5 : 8
        const driftW = isWinter() ? 0.28 : 0.35
        if (Math.abs(yawRate) > driftW && Math.abs(v.speed) > driftV) {
          v.driftYaw = (v.driftYaw ?? 0) + yawRate * dt * (1 - latGrip) * 2.2
          v.driftYaw *= Math.exp(-2.6 * dt)
        } else {
          v.driftYaw = (v.driftYaw ?? 0) * Math.exp(-4 * dt)
        }
        // v256 «ДРИФТ ПРИ ГАЗЕ» (репорт юзера: «при нажатии на газ при
        // поворотах немного буксовал и немного дрифтовал, чтобы не
        // было много»): газ на руле ≥6 м/с — ведущие срывает ЛЕГКО:
        // корма доворачивается НАРУЖУ (знак против yawRate), до ~6°;
        // отпустил газ/выпрямил руль — гаснет за полсекунды. На льду
        // уже есть slideYaw, усиливаем чуть-чуть (×0.5)
        // v258: лёгкий дрифт при газе СНЯТ (репорт юзера: «не хотел»);
        // остаточное затухание driftYaw оставлено, чтобы корму не
        // таскало у машин, обновившихся на ходу
        v.driftYaw = (v.driftYaw ?? 0) * Math.exp(-dt * 4)
        v.speed *= Math.exp(-Math.abs(v.driftYaw ?? 0) * 0.5 * dt)
        // v239 «ЗИМА»: СНОС — машина едет не туда, куда смотрит нос.
        // Поворот носа не сразу доворачивает вектор скорости: тот
        // «догоняет» нос с запаздыванием (лёд — 1.2 1/с, снег — 2.7;
        // v244: было 1.5/4 — машина «прилипала» к курсу, юзер: «не
        // очень реалистично»), боковое скольжение трёт скорость
        // (снег 1.05 вместо 1.4 — скользит дальше). Дальше fwd —
        // ВЕКТОР ДВИЖЕНИЯ (позиция, коллизии, уклон); нос — v.yaw
        if (isWinter()) {
          const dy = v.yaw - (v.prevYaw ?? v.yaw)
          v.slideYaw = (v.slideYaw ?? 0) - dy
          v.slideYaw *= Math.exp(-(onIce ? 1.2 : 2.7) * dt)
          if (Math.abs(v.slideYaw) < 0.002) v.slideYaw = 0
          v.speed *= Math.exp(-Math.abs(v.slideYaw) * (onIce ? 0.28 : 1.05) * dt)
          fwd.set(Math.sin(v.yaw + v.slideYaw), 0, Math.cos(v.yaw + v.slideYaw))
        } else {
          fwd.set(Math.sin(v.yaw), 0, Math.cos(v.yaw))
        }
        v.prevYaw = v.yaw

        // ---- движение подтактами + столкновения ----
        const dist = v.speed * dt
        const steps = Math.max(1, Math.min(10, Math.ceil(Math.abs(dist) / 0.5)))
        for (let s = 0; s < steps; s++) {
          v.pos.x += fwd.x * dist / steps
          v.pos.z += fwd.z * dist / steps
          // v13 БАГФИКС «джип-подлодка»: в ГЛУБОКУЮ воду машина не заезжает —
          // нос упирается в берег и глохнет (мелководье форсировать можно).
          // v14 БАГФИКС «замерз на мосту»: раньше проверялся голый
          // terrainHeight (ДНО залива) — джип на ПАЛУБЕ моста над глубокой
          // водой навсегда замирал (не мог ехать ни вперёд, ни назад).
          // Теперь проверяем поверхность ПОД КОЛЁСАМИ (groundHeight
          // с высотой машины): на палубе — сухо, под путепроводом в
          // воде — всё равно топим.
          // v56: глубина — от АКТУАЛЬНОГО зеркала (и «ТИХОЕ» топит
          // джипы так же, как залив). ВАЖНО: считаем от ОПОРЫ gyS,
          // НЕ от высоты корпуса — v.pos.y догоняет опору с лагом
          // (dt*9), и на спуске в чашу корпус «висел» выше воды,
          // откладывая блок: джип успевал занырнуть на 2 м (живая
          // проба v56_live D1: minY 4.69, водитель почти утонул).
          // Палубы/мосты по-прежнему сухи: их gyS ВЫШЕ зеркала
          {
            const gyS = groundHeight(v.pos.x, v.pos.z, v.pos.y + 0.6)
            const wsS = waterSurfaceAt(v.pos.x, v.pos.z)
            if (gyS < -0.7 || (wsS !== null && wsS - gyS > 0.7)) {
              v.pos.x -= fwd.x * dist / steps
              v.pos.z -= fwd.z * dist / steps
              if (Math.abs(v.speed) > 5) {
                this.hooks?.onParticles(v.pos.clone().add(new THREE.Vector3(fwd.x * 1.8, 0.6, fwd.z * 1.8)), 0xd2e3ec, 6, 3)
                this.audio.crash(Math.abs(v.speed) * 0.7)
              }
              v.speed = 0
              break
            }
          }
          // собственный коллайдер исключаем — иначе машина «уезжает» от себя
          // v16 БАГФИКС «замерзание у бордюра»: любое препятствие в радиусе
          // 1.3 м от ЦЕНТРА гасило скорость в ноль — даже сбоку (дерево
          // рядом с дверью = вечная пробуксовка). Теперь боковой контакт
          // (вытолкнуло преимущественно ПЕРПЕНДИКУЛЯРНО курсу) — скольжение:
          // машина обтекает препятствие, скорость сохраняется ×0.85.
          // Лобовой удар — как раньше (отскок/остановка)
          // v21 БАГФИКС «отскок от перил»: боковое касание на СКОРОСТИ
          // тоже скользим (чиркнули столбик перил/бордюр на 23 м/с —
          // раньше это считалось лобовым: отскок −25% скорости и −40 HP,
          // бот на мосту «отскакивал» от перил и застревал в раскачке)
          const preX = v.pos.x, preZ = v.pos.z
          const res = resolveCollisions(v.pos, 1.3, 1.6, v.pos.y, v.collider)
          if (res.hit) {
            const pushX = v.pos.x - preX, pushZ = v.pos.z - preZ
            const along = Math.abs(pushX * fwd.x + pushZ * fwd.z)
            const lateral = Math.abs(pushX * -fwd.z + pushZ * fwd.x)
            if (lateral > along * 1.6) {
              // боковое касание — скользим дальше (лёгкая потеря и скол)
              v.hp -= Math.abs(v.speed) * 0.22
              v.speed *= 0.88
            } else if (Math.abs(v.speed) > 6) {
              const impact = Math.abs(v.speed)
              v.hp -= (impact - 5) * 2.4
              this.hooks?.onParticles(v.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 0xd8c090, 8, 4)
              this.audio.crash(impact)
              if (v.occupied) this.hooks?.onPlayerCrash((impact - 6) * 1.1)
              v.speed *= -0.25
            } else {
              v.speed = 0
            }
            break
          }
        }

        // v239 «ЗИМА»: КОЛЕЯ — печать под колёсами каждые 0.8 м пути
        // (на снегу глубокая, на льду едва заметная); на скорости
        // из-под задних колёс летит снег
        if (isWinter() && Math.abs(v.speed) > 0.6) {
          v.rutAcc = (v.rutAcc ?? 0) + Math.abs(dist)
          if (v.rutAcc >= 0.8) {
            v.rutAcc = 0
            this.hooks?.onSnowTrack?.(v, onIce ? 0.93 : 0.8)
          }
          v.snowT = (v.snowT ?? 0) - dt
          if (v.snowT <= 0 && inSnow && Math.abs(v.speed) > 5) {
            v.snowT = 0.06
            const ex = vehHalfExtents(v.kind)
            const bx = v.pos.x - fwd.x * ex.hz * 0.62
            const bz = v.pos.z - fwd.z * ex.hz * 0.62
            const px = Math.cos(v.yaw), pz = -Math.sin(v.yaw)
            for (const sx of [-1, 1]) {
              this.hooks?.onParticles(new THREE.Vector3(bx + px * sx * ex.hx * 0.8, v.pos.y + 0.3, bz + pz * sx * ex.hx * 0.8), 0xf4f8ff, 2, Math.min(6, Math.abs(v.speed) * 0.3))
            }
          }
        }

        // ---- уклон: в гору медленнее, под гору быстрее (мосты учтены; v12 — с высотой) ----
        // v272 БАГФИКС (аудит): th замерялся ДО подтактов движения,
        // а ahead — ПОСЛЕ: позиция за это время могла откатиться при
        // ударе о стену/воду, и стоящая у склона машина получала
        // фантомный уклон (непрерывно теряла/набирала скорость).
        // Перемеряем опорную высоту в момент расчёта.
        const thNow = groundHeight(v.pos.x, v.pos.z, v.pos.y + 0.6)
        const ahead = groundHeight(v.pos.x + fwd.x * 2.2, v.pos.z + fwd.z * 2.2, v.pos.y + 1.2)
        const slope = ahead - thNow
        if (slope > 0.3 && v.speed > 0) v.speed = Math.max(0, v.speed - slope * 7 * dt)
        else if (slope < -0.3 && v.speed > 0) v.speed = Math.min(v.maxSpeed, v.speed - slope * 3 * dt)

        // v243 «СУГРОБЫ»: машина продирается сквозь сугроб — вязнет
        // (до −3.5 м/с² в центре глубокого; санки скользят ПОВЕРХ —
        // полозья не тонут) и выбивает фонтан снега (визуал в game.ts)
        if (v.kind !== 'sled' && isWinter() && Math.abs(v.speed) > 0.5) {
          const driftK = this.driftDepth(v.pos.x, v.pos.z)
          if (driftK > 0.04) {
            v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), driftK * 3.5 * dt)
          }
        }

        // ---- вертикаль (пандусы мостов — плавные ступени палубы) ----
        v.pos.y += (th - v.pos.y) * Math.min(1, dt * 9)

        // ---- v162 «ПОДВЕСКА»: пружина на каждое колесо ----
        // рельеф ПОД каждым колесом сжимает пружину: на кочке колесо
        // уходит ВВЕРХ, в выбоине распускается ВНИЗ — как в реале.
        // v163 БАГФИКС: знак был ПЕРЕВЁРНУТ ((ось−r)−земля вместо
        // земля−(ось−r)): на кочке колесо проваливалось СКВОЗЬ неё,
        // а в выбоине подскакивало; держатель — надёжный маркер
        // userData.suspHold (steer-группа или само колесо), а не
        // эвристика lengthSq (позиция (0,0.46,0) давала false)
        if (v.wheels.length && !v.susp) v.susp = v.wheels.map(() => ({ y: 0, vy: 0 }))
        if (v.susp && v.wheels.length === v.susp.length) {
          const cy2 = Math.cos(v.yaw), sy2 = Math.sin(v.yaw)
          for (let wi = 0; wi < v.wheels.length; wi++) {
            const wm = v.wheels[wi]
            const sp = v.susp[wi]
            const ud = wm.userData as { suspHold?: THREE.Object3D }
            if (!ud.suspHold) {
              // держатель: steer-группа, если колесо в ней (позиция
              // колеса нулевая), иначе само колесо
              ud.suspHold = wm.position.lengthSq() < 1e-9 && wm.parent && wm.parent !== v.mesh
                ? wm.parent : wm
              ;(ud.suspHold.userData as { baseY?: number }).baseY = ud.suspHold.position.y
            }
            const holder = ud.suspHold
            // мировая позиция оси колеса
            const wx = v.pos.x + (holder.position.x * cy2 + holder.position.z * sy2)
            const wz = v.pos.z + (-holder.position.x * sy2 + holder.position.z * cy2)
            const wy = v.pos.y + holder.position.y
            let ground = groundHeight(wx, wz, wy + 1.2)
            // v163 «ПОЛИЦЕЙСКИЙ»: профиль гребня — колёса КАТЯТСЯ по
            // нему (трапеция: подъём 0.55м до вершины 0.26, спуск),
            // корпус не «видит» его в groundHeight (не террейн)
            for (const bp of BUMP_SPOTS) {
              const rx = wx - bp.x, rz = wz - bp.z
              const along = rx * bp.ux + rz * bp.uz          // вдоль дороги
              const cross = rx * -bp.uz + rz * bp.ux         // поперёк
              if (Math.abs(along) < 0.85 && Math.abs(cross) < 3.5) {
                const prof = Math.min(1, (0.85 - Math.abs(along)) / 0.55)
                const gy = bp.y + bp.h * prof
                if (gy > ground) ground = gy
              }
            }
            // сжатие пружины: ЗЕМЛЯ выше «оси минус радиус» → колесо
            // вверх (+), ниже → колесо вниз (−); клампим ходом ±0.14
            // v254: радиус СВОЙ у каждого колеса (userData.wheelR от
            // vehicles3d — двойные скаты самосвала и шины разного размера);
            // медианный v.wheelR — запасной
            const wr = (wm.userData as { wheelR?: number }).wheelR ?? v.wheelR
            const want = Math.max(-0.14, Math.min(0.14, ground - (wy - wr)))
            // пружина-демпфер: k=34, c=7 (критическое ~15 — чуть
            // недодемпфировано, машина «дышит» после кочки)
            const k = 34, c = 7
            sp.vy += ((want - sp.y) * k - sp.vy * c) * dt
            sp.y += sp.vy * dt
            sp.y = Math.max(-0.14, Math.min(0.14, sp.y))
            holder.position.y = (holder.userData as { baseY: number }).baseY + sp.y
          }
        }

        // ---- v162 «РЕАЛИЗМ»: клевки корпуса (разгон — назад, тормоз — вперёд)
        const prevSp = (v as { prevSpeed?: number }).prevSpeed
        const acc = prevSp === undefined ? 0 : (v.speed - prevSp) / Math.max(dt, 1e-4)
        ;(v as { prevSpeed?: number }).prevSpeed = v.speed
        v.accSmooth = (v.accSmooth ?? 0) + (acc - (v.accSmooth ?? 0)) * Math.min(1, dt * 4)
        const squat = Math.max(-0.05, Math.min(0.05, -(v.accSmooth ?? 0) * 0.006))
        ;(v as { squatVal?: number }).squatVal = squat
      }

      // ---- сбиваем ботов ----
      if (Math.abs(v.speed) > 5) {
        if (v.runHitCd > 0) v.runHitCd -= dt
        // v49 БАГФИКС «мясорубка» : урон боту начислялся КАЖДЫЙ КАДР
        // касания (≥95/кадр — никто не выживал даже касание), а толчок
        // без резолвера коллизий проталкивал бота СКВОЗЬ стену дома.
        // Теперь как у игрока: один удар за 0.9 с + выталкивание
        if (v.runHitCd <= 0) for (const b of bots) {
          if (!b.alive) continue
          // v19: ботов за рулЁм своих/чужих машин не переезжаем
          if (b.drivingVehicle) continue
          // v15 БАГФИКС «сбивание сквозь палубы»: проверка была чисто 2D —
          // катер ПОД мостом «переезжал» ботов на палубЕ (и наоборот),
          // а бот в прыжке с парашютом «попадал под колёса» в воздухе.
          // Теперь: разница высот > 2.2 м — не задеваем + десант не трогаем
          if (b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute') continue
          if (Math.abs(b.pos.y - v.pos.y) > 2.2) continue
          // v55 БАГФИКС «лобовой наезд не бил»: круг от ЦЕНТРА (r 1.95)
          // не доставал до жертвы, которую резолвер коллизий уже
          // вытолкнул на кромку AABB (джип 2.6 м, грузовик 3.55 от
          // центра) — на 60 fps жертву «пасли» перед капотом без
          // урона, удар срабатывал только ниже ~28 fps. Теперь —
          // честный OBB-тест с запасом 0.7 м (бампер/крылья)
          const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw)
          const rdx = b.pos.x - v.pos.x, rdz = b.pos.z - v.pos.z
          const { hx, hz } = vehHalfExtents(v.kind)
          const lx = rdx * cosY - rdz * sinY
          const lz = rdx * sinY + rdz * cosY
          if (Math.abs(lx) < hx + 0.7 && Math.abs(lz) < hz + 0.7) {
            v.runHitCd = 0.9
            const dmg = 55 + Math.abs(v.speed) * 8
            // v20: у машины с ботом — честный водитель в килл-фиде;
            // пустая катящаяся — «МАШИНА» (game.ts решает)
            this.hooks?.onRunOver(b, dmg, v.occupied, v.botDriver ? v.botDriver.name : null)
            b.pos.x += fwd.x * 1.5
            b.pos.z += fwd.z * 1.5
            // v49: после толчка — из стен (см. шапку блока)
            resolveCollisions(b.pos, 0.33, 1.8, b.pos.y)
            v.speed *= 0.82
            this.audio.crash(Math.abs(v.speed))
          }
        }
        // v49 «ФОРМА»: наезд на зверя (олень/кабан/заяц) — урон/толчок/
        // килл-фид решает game.ts по позиции (кадр повреждения не
        // «поедает» кулдаун наезда на ботов/игрока).
        // v56: передаём курс и класс — game.ts делает честный OBB
        this.hooks?.onFaunaHit?.(v.pos.x, v.pos.z, v.pos.y, v.speed, fwd.x, fwd.z, v.occupied, v.yaw, v.kind)
      } else {
        v.runHitCd = Math.max(0, v.runHitCd - dt)
      }

      // ---- v20 «РАЗБЕГ»: сбиваем ИГРОКА ----
      // раньше машины задевали только ботов: джип с ботом проезжал
      // сквозь игрока без последствий. Теперь: наезд на пешего = урон
      // + отброс + тряска; за рулём может быть и бот (килл-фид с именем)
      if (Math.abs(v.speed) > 5 && !v.occupied && v.runHitCd <= 0
          && player.state === 'ground' && !player.driving
          && player.hp > 0) {
        const pdy = Math.abs(player.pos.y - v.pos.y)
        if (pdy < 2.2) {
          // v55: OBB-тест (как у ботов выше) — круг от центра не
          // ловил вытолкнутого из AABB игрока при лобовом подходе
          const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw)
          const rdx = player.pos.x - v.pos.x, rdz = player.pos.z - v.pos.z
          const { hx, hz } = vehHalfExtents(v.kind)
          const lx = rdx * cosY - rdz * sinY
          const lz = rdx * sinY + rdz * cosY
          if (Math.abs(lx) < hx + 0.7 && Math.abs(lz) < hz + 0.7) {
            v.runHitCd = 0.9
            const dmg = Math.min(135, 40 + Math.abs(v.speed) * 6.5)
            const killer = v.botDriver ? v.botDriver.name : 'МАШИНА'
            // отброс: «от машины» + «по ходу» — игрока выносит с траектории
            const pdx = rdx, pdz = rdz
            const plen = Math.max(0.001, Math.hypot(pdx, pdz))
            const dirX = pdx / plen * 0.55 + fwd.x * 0.45
            const dirZ = pdz / plen * 0.55 + fwd.z * 0.45
            this.hooks?.onPlayerRunOver?.(dmg, killer, dirX, dirZ)
            v.speed *= 0.86
            this.audio.crash(Math.abs(v.speed) + 6)
          }
        }
      }

      // ---- визуал: наклон корпуса по рельефу / качка на волнах ----
      // v60 «ПЛАВНОСТЬ» БАГФИКС «ФПС 100 → 40-70»: техника НИКОГДА не
      // отсекалась по дистанции — каждая машина = ~15-20 draw calls,
      // из парка «ЛУЧ» в кадре висело 251 вызов только на джипы/
      // мото/велик. Дальняя техника — неразличимые точки, рисуем
      // только в радиусе кулла (как боты; машина игрока — всегда)
      const pvx = v.pos.x - player.pos.x
      const pvz = v.pos.z - player.pos.z
      const vehVis = v.occupied || pvx * pvx + pvz * pvz < this.cullDistSq
      v.mesh.visible = vehVis
      // v293: колёса дальше 220 м (~2 пикселя) не рисуем — кузов на месте
      if (vehVis) {
        const wheelVis = v.occupied || pvx * pvx + pvz * pvz < 220 * 220
        for (const w of v.wheels) w.visible = wheelVis
      }
      const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw)
      if (isWatercraft(v.kind) && isWinter() && iceTopAt(v.pos.x, v.pos.z) !== null) {
        // v242 «ЗИМА»: лодка ВМЁРЗЛА В ЛЁД — никакого покачивания:
        // корпус стоит строго горизонтально на льду (без «то вверх,
        // то вниз» на месте — репорт юзера). Снеговая шапка сверху
        // не рисуем — у воды лодки и так стоят у пирса/дока
        v.mesh.position.copy(v.pos)
        v.mesh.rotation.x += (0 - v.mesh.rotation.x) * Math.min(1, dt * 4)
        v.mesh.rotation.z += (0 - v.mesh.rotation.z) * Math.min(1, dt * 4)
        v.mesh.rotation.y = v.yaw
      } else if (isWatercraft(v.kind)) {
        // лёгкая качка + дифферент на разгон + крен в повороте
        const t = this.time + v.id * 2.13
        const trim = -Math.min(1, Math.abs(v.speed) / v.maxSpeed) * 0.075
        const lean = v.steerVis * Math.min(1, Math.abs(v.speed) / 9) * 0.06
        const k = Math.min(1, dt * 3)
        v.mesh.rotation.x += (Math.sin(t * 0.85) * 0.022 + trim - v.mesh.rotation.x) * k
        v.mesh.rotation.z += (Math.sin(t * 0.62) * 0.03 + lean - v.mesh.rotation.z) * k
        // v26 «СОСНА»: катер СЕДИТ НА ВОЛНАХ — раньше корпус висел
        // на y≈0.16, а гребни (до +1.4 м) накрывали его: лодка то
        // «тонула», то висела. Синхронизируем визуал с функцией
        // волн воды (та же тригонометрия, амплитуда ×0.75 — корпус
        // режет гребень, а не летает с ним). Физика (v.pos) не тронута.
        // v56: «ТИХОЕ» — ЗЕРКАЛЬНОЕ (волновая функция только у моря):
        // амплитуду качки гасим до ×0.2, лодку не «скачет» по плоскому
        // зеркалу озера
        const wsB = waterSurfaceAt(v.pos.x, v.pos.z)
        const lakeK = wsB !== null && wsB > 1 ? 0.2 : 1
        const wave = (Math.sin(v.pos.x * 0.085 + t * 1.15) * 0.5
          + Math.sin(v.pos.z * 0.12 + t * 0.85) * 0.6
          + Math.sin((v.pos.x + v.pos.z) * 0.05 + t * 0.6) * 0.3) * lakeK
        v.mesh.position.set(v.pos.x, v.pos.y + wave * 0.75, v.pos.z)
        v.mesh.rotation.y = v.yaw
        // v268 «ЖИВЫЕ ВЁСЛА»: гребля — вёсла из «лёжа у борта»
        // поднимаются к уключинам (+0.32 м от базы) и гребут: фаза =
        // темп от скорости (полный гребок ~1.6 с на 4.2 м/с), ЛП в
        // противофазе (как у настоящего гребца), лопасть зачерпывает
        // наклоном к борту. На стоянке — плавно ЛОЖАТСЯ обратно.
        // База y/z вёсла хранится в userData (ГЛБ и процедурный
        // фолбэк имеют разные высоты борта). Разрушенная — не гребёт
        if (v.oars && !v.destroyed) {
          const rowing = Math.abs(v.speed) > 0.15 && v.occupied
          const yK = Math.min(1, dt * (rowing ? 3.5 : 2.0))
          const oarRotBase = 0.12
          for (const [nm, sgn] of [['L', -1], ['R', 1]] as const) {
            const oar = nm === 'L' ? v.oars.L : v.oars.R
            const ud = oar.userData as { baseY?: number; baseZ?: number }
            if (ud.baseY === undefined) { ud.baseY = oar.position.y; ud.baseZ = oar.position.z }
            const targetY = rowing ? ud.baseY + 0.32 : ud.baseY
            oar.position.y += (targetY - oar.position.y) * yK
            if (rowing) {
              v.oars.phase += dt * (2.2 + Math.abs(v.speed) * 0.9)
              const swing = Math.sin(v.oars.phase + (sgn < 0 ? Math.PI : 0))
              // взмах: замах к носу, проводка к корме (вдоль оси Z)
              oar.position.z = (ud.baseZ ?? -0.2) + swing * 0.55
              // лопасть в воду в проводке: наклон к борту (z-rot)
              oar.rotation.z = sgn * (0.28 + 0.22 * swing)
            } else {
              oar.position.z += ((ud.baseZ ?? -0.2) - oar.position.z) * yK
              oar.rotation.z += (sgn * oarRotBase - oar.rotation.z) * yK
            }
          }
        }
      } else if (v.kind === 'moto' || v.kind === 'bike') {
        // v16: мотоцикл — ПОКАЧИВАНИЕ В ПОВОРОТАХ (крен корпуса до ~28°)
        // + лёгкий дифферент при разгоне/торможении. По рельефу не
        // наклоняем (подвеска мото глотает неровности)
        // v59: велосипед — та же ветка, крен ЕЩЁ острее (до ~32°):
        // в реале двухколёсное держит поворот наклоном
        // v59 БАГФИКС «сломанный велик встаёт обратно»: крен-синк
        // гонял rotation.z к leanTarget≈0 КАЖДЫЙ кадр и за ~0.5 с
        // ЗАТИРАЛ позу «упал на бок» (1.35) из ветки поломки —
        // живой тест видел крен 0.01. Сломанный — лежит как упал
        if (v.destroyed) {
          v.mesh.position.copy(v.pos)
          v.mesh.rotation.y = v.yaw
        } else {
        const speedK = Math.min(1, Math.abs(v.speed) / 12)
        const leanTarget = -v.steerVis * speedK * (v.kind === 'bike' ? 0.56 : 0.5)
        const trim = -Math.min(0.06, Math.abs(v.speed) / v.maxSpeed * 0.09)
        const k = Math.min(1, dt * 5)
        v.mesh.rotation.z += (leanTarget - v.mesh.rotation.z) * k
        v.mesh.rotation.x += (trim - v.mesh.rotation.x) * k
        v.mesh.position.copy(v.pos)
        v.mesh.rotation.y = v.yaw
        }
      } else {
        // v12: замеры рельефа для наклона корпуса — с высоты машины
        const hF = groundHeight(v.pos.x + fwd.x * 1.4, v.pos.z + fwd.z * 1.4, v.pos.y + 1.2)
        const hB = groundHeight(v.pos.x - fwd.x * 1.4, v.pos.z - fwd.z * 1.4, v.pos.y + 1.2)
        const hL = groundHeight(v.pos.x + cosY * 0.9, v.pos.z - sinY * 0.9, v.pos.y + 1.2)
        const hR = groundHeight(v.pos.x - cosY * 0.9, v.pos.z + sinY * 0.9, v.pos.y + 1.2)
        const k = Math.min(1, dt * 6)
        // v162 «РЕАЛИЗМ»: + клевок от разгона/торможения (squat) и
        // крен корпуса В ПОВОРОТЕ (центробежная сила: наружу поворота)
        const squat = (v as { squatVal?: number }).squatVal ?? 0
        const speedK = Math.min(1, Math.abs(v.speed) / v.maxSpeed)
        const leanT = -(v.steerVis / 0.42) * speedK * 0.075  // до ~4° в вираже
        const pitchT = Math.atan2(hB - hF, 2.8) + squat
        const rollT = Math.atan2(hL - hR, 1.8) + leanT
        v.mesh.rotation.x += (pitchT - v.mesh.rotation.x) * k
        v.mesh.rotation.z += (rollT - v.mesh.rotation.z) * k
        v.mesh.position.copy(v.pos)
        v.mesh.rotation.y = v.yaw
      }

      // колёса крутятся + передние поворачиваются (у катера их нет)
      // v242 «ПРИВОД»: каждый вид — своя схема, как у реальных
      // прототипов. БОЛЬШЕ НЕ «все четыре синхронно»:
      //  • ДИФФЕРЕНЦИАЛ (честная кинематика): скорость точки колеса
      //    = v − ω·lx (ω — скорость поворота, lx — боковое смещение):
      //    в повороте внешнее колесо идёт по большей дуге — крутится
      //    быстрее внутреннего; на прямой (ω=0) все одинаково
      //  • ПРОБУКСОВКА: ведущие колёса крутятся быстрее корпуса,
      //    когда газ есть, а сцепление плохое (лёд/снег); сильнее
      //    всего с места (на малой скорости); при торможении на льду —
      //    БЛОКИРОВКА (колёса стоят, машина скользит)
      //  • ПОЛНЫЙ (джип «ТАЙГА»/пикап «БАРС»): ведущие все 4, тяга
      //    распределена — пробуксовка слабее; ЗАДНИЙ (багги «ШИЛО»/
      //    самосвал «БЕГЕМОТ»/мото «ВЕПРЬ»/велосипед — цепь на заднее):
      //    газуют только задние, передние катятся свободно
      if (v.wheels.length) {
        const drive = vehicleDrive(v.kind)
        const yawR = v.yawRateS ?? 0
        const grip = v.gripK ?? 1
        // v243 БАГФИКС «колёса крутятся на месте»: пробуксовка — только
        // при РЕАЛЬНОМ газе (throttle > 0), а не «кто-то сидит в машине».
        // Хранится в throttleK из ветки динамики выше (1 газ / 0 нет)
        const gasOn = (v.throttleK ?? 0) > 0.5 && (v.occupied || v.botDriver)
        for (let wi = 0; wi < v.wheels.length; wi++) {
          const w = v.wheels[wi]
          // локальная позиция колеса: у передних контейнер — steer-
          // группа (колесо внутри в 0), у задних — само колесо
          const ud = w.userData as { lpos?: THREE.Vector3 }
          if (!ud.lpos) {
            ud.lpos = (w.parent && w.parent !== v.mesh ? w.parent.position : w.position).clone()
          }
          const isFrontWheel = ud.lpos.z > 0
          // дифференциал: внешняя сторона поворота крутится быстрее
          let wheelSpd = v.speed - yawR * ud.lpos.x
          // пробуксовка ведущих колёс на плохом сцеплении
          const isDriven = drive === 'awd' || (drive === 'rwd' && !isFrontWheel)
          if (isDriven && gasOn && v.speed >= -0.2) {
            const slip = (1 - grip) * (drive === 'awd' ? 0.6 : 1)
            // с места — пробуксовка сильнее, на скорости тает
            const gasK = v.gearT > 0 ? 0.15 : Math.max(0, 1 - Math.abs(v.speed) / Math.max(1, v.maxSpeed * 0.5))
            wheelSpd += slip * gasK * (v.maxSpeed * 0.6)
          }
          // торможение на льду/снегу — колёса заблокированы
          if (isDriven && braking && grip < 0.5 && Math.abs(v.speed) > 2) wheelSpd = 0
          // v254: обороты по радиусу ЭТОГО колеса (was: v.wheelR || 0.46)
          w.rotation.x += wheelSpd * dt / ((w.userData as { wheelR?: number }).wheelR || v.wheelR || 0.46)
        }
        for (const sg of v.frontSteer) sg.rotation.y = v.steerVis
      }

      // ---- пыль из-под колёс (у лодок — след в updateBoat) ----
      // v60: пыль/дым дальней техники не спавним — мёртвые спрайты
      // v162 «ПОГОДА-ФИЗИКА»: в дождь из-под колёс БРЫЗГИ (белёсые,
      // летят выше), на сухом — пыль, как раньше
      // v168 «ГРЯЗЕВЫЕ БРЫЗГИ»: на ГРУНТОВКЕ в дождь — тёмные комья
      // грязи, гуще и выше с ростом скорости; после фронта земля
      // мокрая ещё ~3 мин (wetness) — грязь остаётся
        if (vehVis && !isWatercraft(v.kind) && Math.abs(v.speed) > 5) {
          v.dustT -= dt
          if (v.dustT <= 0) {
            v.dustT = 0.13
            const wet = this.roadGrip < 0.9
            // v170 «ГРЯЗНЫЙ КУЗОВ»: грязь копится на кузове —
            // брызги из-под колёс оседают; скорость роста ~
            // мокрости и скорости (полный «уазик по распутице»
            // за ~45 с езды), НЕ растёт на асфальте (dirtAt=false)
            if (this.wetness > 0.3) {
              const dirtGain = this.wetness * Math.min(1, Math.abs(v.speed) / 15) * 0.0035
              v.dirtK = Math.min(1, (v.dirtK ?? 0) + dirtGain)
            }
            for (const sx of [-0.9, 0.9]) {
            const wx = v.pos.x - fwd.x * 1.3 + cosY * sx
            const wz = v.pos.z - fwd.z * 1.3 - sinY * sx
            if (this.wetness > 0.3 && this.dirtAt(wx, wz)) {
              // грязь: комья темнее и тяжелее дорожных брызг,
              // фонтан из-под задних колёс растёт со скоростью
              const spd = Math.abs(v.speed)
              this.hooks?.onParticles(
                new THREE.Vector3(wx, v.pos.y + 0.2, wz),
                0x4a3b28, 2 + Math.min(3, Math.floor(spd / 8)), 2.6 + Math.min(1.2, spd * 0.05))
            } else {
              this.hooks?.onParticles(
                new THREE.Vector3(wx, v.pos.y + 0.25, wz),
                isWinter() ? 0xf4f8ff : wet ? 0xcfdbe2 : 0x9a8a70, 2, isWinter() ? 2.0 : wet ? 2.1 : 1.4)
            }
          }
        }
      }

      // ---- дым: повреждена / горит ----
      v.smokeT -= dt
      if (vehVis && v.smokeT <= 0) {
        if (v.destroyed && v.kind !== 'bike') {
          v.smokeT = 0.3
          this.hooks?.onParticles(v.pos.clone().add(new THREE.Vector3(0, 1.4, 0.6)), 0x2a2a2a, 3, 1.1)
        } else if (v.hp < 35 && v.kind !== 'bike') {
          v.smokeT = 0.22
          this.hooks?.onParticles(v.pos.clone().add(new THREE.Vector3(fwd.x * 1.6, 1.25, fwd.z * 1.6)), 0x666666, 2, 1.0)
        }
      }

      // ---- взрыв ----
      if (v.hp <= 0 && !v.destroyed) {
        if (v.occupied) this.exitPlayer(v, player)
        // v19: водитель взрывается ВНУТРИ машины (уровень брони не
        // спасает от детонации бензобака под сиденьем)
        if (v.botDriver) {
          const driver = v.botDriver
          this.exitBot(v, driver)
          this.hooks?.onDriverDeath?.(driver)
        }
        // v59: велосипед не ВЗРЫВАЕТСЯ (бензобака нет) — просто
        // ЛОМАЕТСЯ: гнутся спицы, краска тускнеет, садиться нельзя.
        // Осторожнее на камнях — «СТРЕЛА» хрупкая (40 HP)
        if (v.kind !== 'bike') this.explode(v)
        else {
          v.destroyed = true
          v.hp = 0
          v.speed = 0
          v.mesh.traverse(o => {
            const m = o as THREE.Mesh
            if (m.material) {
              const mats = Array.isArray(m.material) ? m.material : [m.material]
              for (const mm of mats) {
                if (mm instanceof THREE.MeshLambertMaterial) mm.color.multiplyScalar(0.55)
              }
            }
          })
          // погнутое переднее колесо — упал на бок
          v.mesh.rotation.z = 1.35
          this.audio.crash(8)
        }
      }

      // ---- коллайдер (примерный AABB по курсу) ----
      const c = v.collider
      c.cx = v.pos.x
      c.cz = v.pos.z
      c.y0 = v.pos.y
      const isBoat = v.kind === 'boat'
      const isRow = v.kind === 'rowboat'
      const isMoto = v.kind === 'moto'
      // v49 БАГФИКС «габариты схлопывались на 1-м кадре»: спавн ставил
      // грузовику y1 2.75 / hx 1.3 / hz 3.15, а ежекадровый апдейт
      // пересчитывал их под ДЖИП (1.9 / 1.0 / 2.2) — пули шли навылет
      // сквозь капот, пешеходы входили в кузов. Синхронизировано
      // со значениями спавна (v56: вёсельная лодка — свои габариты)
      const isTruck = v.kind === 'truck'
      const isPickup = v.kind === 'pickup'
      const isBike = v.kind === 'bike'
      const isSled = v.kind === 'sled'
      c.y1 = v.pos.y + (isBoat ? 1.15 : isRow ? 0.95 : isMoto ? 1.3 : isTruck ? 2.75 : isPickup ? 2.45 : isBike ? 1.15 : isSled ? 0.55 : 1.9)
      const ac = Math.abs(cosY), as = Math.abs(sinY)
      const bx = isBoat ? 1.05 : isRow ? 0.75 : isMoto ? 0.55 : isTruck ? 1.3 : isPickup ? 1.1 : isBike ? 0.42 : isSled ? 0.3 : 1.0
      const bz = isBoat ? 2.45 : isRow ? 1.75 : isMoto ? 1.25 : isTruck ? 3.15 : isPickup ? 2.6 : isBike ? 1.05 : isSled ? 0.75 : 2.2
      c.hx = bx * ac + bz * as
      c.hz = bz * ac + bx * as

      // ---- игрок в машине: сажаем за руль ----
      if (v.occupied && !v.destroyed) {
        const seat = this.seatWorld(v)
        player.pos.copy(seat)
        // v178 «КПП»: обороты — ЧЕСТНАЯ механика. В пределах передачи
        // rpm растут со скоростью (1000..5800); в момент переключения
        // (gearT>0 — сцепление выжато) — падают к холостым; на газу
        // без движения — «рёв» до 2500. Заглохший мотор (нет топлива)
        // — тишина (rpm → 0), audio.engineUpdate сам заглушит
        const outOfFuel = v.fuelMax > 0 && v.fuel <= 0
        let rpmTarget: number
        if (outOfFuel) {
          rpmTarget = 0
        } else if (v.gearT > 0) {
          rpmTarget = 900 + Math.abs(throttle) * 300   // сцепление: обороты падают
        } else if (v.gear === 0) {
          rpmTarget = 900 + Math.abs(throttle) * 1600  // нейтраль: газ — рёв без движения
        } else {
          // доля скорости в диапазоне передачи → 1000..5800
          const GEAR_TOP = [0, 0.22, 0.4, 0.62, 0.82, 1.0]
          const lo = v.gear > 0 ? GEAR_TOP[v.gear - 1] : 0
          const hi = v.gear > 0 ? GEAR_TOP[v.gear] : 0.3
          const frac = Math.max(0, Math.min(1, (Math.abs(v.speed) / v.maxSpeed - lo) / Math.max(0.05, hi - lo)))
          rpmTarget = 1000 + frac * 4300 + Math.abs(throttle) * 500
        }
        v.rpm += (rpmTarget - v.rpm) * Math.min(1, dt * (v.gearT > 0 ? 8 : 3))
        // v56: вёсельная лодка — без мотора (гребём тихо);
        // v59: велосипед — тоже (шины шуршат, не гудят)
        // v242: санки — тоже тихие (полозья скользят по снегу)
        if (v.kind !== 'rowboat' && v.kind !== 'bike' && v.kind !== 'sled') this.audio.engineUpdate(v.speed, outOfFuel ? 0 : Math.abs(throttle), v.rpm)
      }
      // v19 «ПЕРЕКАТ»: бот-водитель — позиция за рулём (в его update
      // бот сам решает, когда выйти; здесь только синхронизация)
      if (v.botDriver && !v.destroyed) {
        v.botDriver.pos.copy(this.seatWorld(v))
        v.botDriver.yaw = v.yaw
      }
    }

    // ---- v20 «РАЗБЕГ»: мотор БЛИЖАЙШЕЙ чужой машины ----
    // (бот за рулём или пустая на ходу) — раньше чужие машины были
    // НЕСЛЫШНЫ. Громкость — по дистанции (до 90 м), панорама — куда
    // едет относительно взгляда игрока: слышишь подлёт слева/справа
    {
      let best: Vehicle | null = null
      let bd = 90 * 90
      for (const v of this.vehicles) {
        if (v.destroyed || v.occupied) continue
        if (Math.abs(v.speed) < 1.5) continue
        const d = (v.pos.x - player.pos.x) ** 2 + (v.pos.z - player.pos.z) ** 2
        if (d < bd) { bd = d; best = v }
      }
      if (best) {
        const dx = best.pos.x - player.pos.x
        const dz = best.pos.z - player.pos.z
        const len = Math.max(0.001, Math.hypot(dx, dz))
        // правый вектор игрока (yaw): forward=(-sin,-cos), right=(cos,-sin)
        const pan = (dx / len) * Math.cos(player.yaw) - (dz / len) * Math.sin(player.yaw)
        this.audio.enemyEngineUpdate(true, best.speed, Math.sqrt(bd), pan)
      } else {
        this.audio.enemyEngineUpdate(false, 0, 0, 0)
      }
    }
  }

  /** v19 «ПЕРЕКАТ»: ИИ-руление — курс на botTarget через ошибку курса
   * (atan2-разница, пропорциональный руль с ограничением — без
   * «рысканья»), накат перед крутыми дугами, раскачка назад при
   * буксовке */
  private botDriveControls(v: Vehicle, dt: number): { throttle: number; steer: number } {
    const dx = v.botTarget.x - v.pos.x
    const dz = v.botTarget.z - v.pos.z
    const dist = Math.max(0.001, Math.hypot(dx, dz))
    // курсовой угол: yawT — курс «носом в цель» (fwd = (sin,cos))
    let err = Math.atan2(dx, dz) - v.yaw
    while (err > Math.PI) err -= Math.PI * 2
    while (err < -Math.PI) err += Math.PI * 2
    // пропорциональный руль: на малых ошибках — мягко
    let steer = Math.max(-1, Math.min(1, err * 1.15))
    let throttle = 1
    // цель за спиной → разворот на месте (газ слабый, руль в упор)
    if (Math.abs(err) > 2.2) {
      throttle = 0.25
      steer = Math.sign(err)
    } else {
      // крутая дуга на скорости — накат (не вылетаем с трассы)
      if (Math.abs(err) > 0.55 && Math.abs(v.speed) > 8) throttle = 0
      if (dist < 14) throttle = 0.4
    }

    // ---- v19.1 «УСИКИ»: 3 рейкаста вперёд — дом/дерево впереди
    // замечаем ДО удара и обходим дугой, а не тараном (таран = урон
    // + раскачка на месте). Плюс-луч = yaw+0.55 (туда ведёт руль +)
    // v21 БАГФИКС «мост»: боковые лучи под ±0.55 ВСЕГДА цепляли
    // столбики перил мостов (те стоят вдоль дороги каждые 1.75 м) —
    // руль зажимался в ±0.2, бот не мог держать ось, сносило вбок
    // к перилам и «отскакивало» от столбика. Теперь для ЗАЖИМА РУЛЯ
    // боковой луч считается только если точка удара ближе 2 м к оси
    // машины (настоящая стена рядом), придорожные столбики/перила
    // (смещение ~3.4 м) — игнорируем: центру они не мешают
    if (!v.unstuckT) {
      const look = 8 + Math.abs(v.speed) * 1.2   // тормозной путь + запас
      const nose = _v1.set(v.pos.x, v.pos.y + 1.1, v.pos.z)
      const hitC = this.feelRay(v.yaw, nose, look)
      const hitP = this.feelRay(v.yaw + 0.55, nose, look * 0.75)
      const hitM = this.feelRay(v.yaw - 0.55, nose, look * 0.75)
      // смещение точки удара от оси машины (перпендикуляр курсу)
      const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw)
      const latOf = (h: { point: THREE.Vector3 } | null): number => {
        if (!h) return Infinity
        const dx = h.point.x - v.pos.x, dz = h.point.z - v.pos.z
        return Math.abs(dx * cosY - dz * sinY)
      }
      const distC = hitC ? hitC.dist : look
      const blockedP = !!hitP && hitP.dist < look * 0.75 && latOf(hitP) < 2.0
      const blockedM = !!hitM && hitM.dist < look * 0.75 && latOf(hitM) < 2.0
      if (distC < look || blockedP || blockedM) {
        // центр перекрыт: рулим к свободному боку (или к цели, если
        // оба бока свободны); газ — по запасу дистанции
        // v49 БАГФИКС «руль в стену»: знаки были ИНВЕРТИРОВАННЫМИ —
        // минус-бок занят → steer = −0.95 ЗАВОДИЛ нос в занятый бок
        // (плюс-руль ведёт к yaw+0.55, см. шапку). Бот-водитель
        // «пропахивал» угол дома, терял ХП от касаний и сдавал назад
        if (distC < look) {
          if (!blockedP && blockedM) steer = 0.95
          else if (!blockedM && blockedP) steer = -0.95
          else steer = Math.sign(steer || 1) * 0.85
          throttle *= Math.max(0.12, Math.min(1, distC / look))
        } else {
          // боковой луч зацепил стену углом — не даём рулю уводить туда
          // v49: клампы тоже стояли «наоборот» — плюс-бок занят давал
          // max(steer, −0.2), РАЗРЕШАВШИЙ руль до +1 в стену
          if (blockedP) steer = Math.min(steer, -0.2)
          if (blockedM) steer = Math.max(steer, 0.2)
        }
      }
    }

    // застряли (дерево/угол дома): 1.2 с буксовки → 1.6 с назад
    // с ПОЛНЫМ рулём в одну сторону (не -steer: при err≈0 тот давал
    // почти прямой задний ход → снова в ту же стену). Стороны
    // чередуем: v19.1 unstuckDir. Совсем безнадёжно — бот выйдет
    // и пойдёт пешком (bots.ts, driveStuckT > 6)
    if (Math.abs(v.speed) < 0.6) v.stuckT += dt
    else v.stuckT = 0
    if (v.stuckT > 1.2) {
      v.unstuckT = 1.6
      v.stuckT = 0
      v.unstuckDir = -v.unstuckDir || 1
    }
    if (v.unstuckT > 0) {
      // v51 КРИТФИКС «усики умирают навсегда»: таймер уходил в МИНУС
      // (декремент под guard >0, последним шагом −0.016), а гейт на
      // строке выше проверял !v.unstuckT — истинно ТОЛЬКО для точного
      // нуля. После первой же раскачки три луча-«усика» (объезд
      // препятствий v19.1/v21/v49) становились мёртвым кодом ДО КОНЦА
      // поездки — бот дальше таранил дома лоб в лоб, терял ХП и
      // выпрыгивал (см. exitBot). Мат.max держит ноль
      v.unstuckT = Math.max(0, v.unstuckT - dt)
      throttle = -1
      steer = v.unstuckDir
    }
    return { throttle, steer }
  }

  /** v19.1: «усик» — рейкаст от носа машины под углом yaw.
   *  v21: возвращает ПОЛНЫЙ хит (дистанция + точка) — вызывающий
   *  код различает «стена рядом с курсом» и придорожные столбики */
  private feelRay(yaw: number, from: THREE.Vector3, full: number) {
    return raycastColliders(from, _v2.set(Math.sin(yaw), 0, Math.cos(yaw)), full)
  }

  // ------------------------------------------------------------
  // v10: физика катера — вода вместо рельефа, мель, кильватер.
  // v56 «КЛЁВ»: вода ДВУХУРОВНЕВАЯ — мель/плавучесть/след от
  // АКТУАЛЬНОГО зеркала waterSurfaceAt (море 0 / «ТИХОЕ» 6.5),
  // так что сюда же встаёт и вёсельная лодка на озере
  // ------------------------------------------------------------
  // ------------------------------------------------------------
  // v242 «САНКИ»: физика санок «ЛД-1». Полозья скользят по СНЕГУ
  // и ЛЬДУ; по асфальту/траве (лето) — не едут (трение ×8). С горки
  // разгоняет гравитация (уклон − slopeK), тормоз — пятки/верёвка
  // (пробуксовки нет — полозья не крутятся). Руль — наклон корпуса:
  // на скорости санки рулят хуже (инерция), на льду сносит (slideYaw,
  // как у машин v239). Разгон руками только по снегу и медленный.
  // ВЕС: когда санки пустые — их можно катить/тащить за верёвку
  // (это просто коллайдер; скольжение включается при посадке).
  // ------------------------------------------------------------
  private updateSled(v: Vehicle, dt: number, throttle: number, steerIn: number, braking: boolean) {
    // опора под полозьями: снег/лёд — скользим, асфальт — стоим
    const iceTop = iceTopAt(v.pos.x, v.pos.z)
    const onIce = iceTop !== null
    const inSnow = !onIce && isWinter()
    const slide = onIce || inSnow
    const fwd = _vFwd.set(Math.sin(v.yaw), 0, Math.cos(v.yaw))
    const th = groundHeight(v.pos.x, v.pos.z, v.pos.y + 0.6)
    // уклон ВПЕРЁД по курсу (для разгона с горки)
    const ahead = groundHeight(v.pos.x + fwd.x * 1.0, v.pos.z + fwd.z * 1.0, v.pos.y + 0.6)
    const slope = ahead - th
    // ---- продольная динамика ----
    if (braking) {
      v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), (onIce ? 3.5 : 6) * dt)
    } else if (throttle > 0 && slide) {
      // разгон руками — только с малой скорости (оттолкнуться)
      if (v.speed < 3) v.speed += v.accel * dt * Math.max(0.25, 1 - v.speed / 3)
    } else if (throttle < 0) {
      // назад санки не едут — только тормоз пятками
      v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 5 * dt)
    } else {
      // свободный выбег: трение полозьев по снегу/льду/траве
      const fr = onIce ? 0.10 : inSnow ? 0.28 : 1.6
      v.speed *= Math.exp(-fr * dt)
      if (Math.abs(v.speed) < 0.12) v.speed = 0
    }
    // уклон: с горки разгоняет (до честных 9 м/с), в горку — тормозит
    if (slope < -0.06 && v.speed > -0.5) {
      v.speed = Math.min(v.maxSpeed, v.speed - slope * (onIce ? 9 : 6) * dt)
    } else if (slope > 0.06 && v.speed > 0) {
      v.speed = Math.max(0, v.speed - slope * (onIce ? 2.2 : 5) * dt)
    }
    // руление: наклон корпуса; на скорости/льду — хуже (инерция/снос)
    const sf = Math.max(-0.55, Math.min(1, v.speed / 5))
    const iceSteer = onIce ? 0.62 : 1
    v.yaw += steerIn * v.steerRate * sf * iceSteer * dt
    v.steerVis += (steerIn * 0.42 - v.steerVis) * Math.min(1, dt * 8)
    // снос на льду (как у машин): поворот носа не сразу поворачивает
    // вектор движения
    const dy = v.yaw - (v.prevYaw ?? v.yaw)
    v.slideYaw = (v.slideYaw ?? 0) - dy
    v.slideYaw *= Math.exp(-(onIce ? 1.2 : 5) * dt)
    if (Math.abs(v.slideYaw) < 0.002) v.slideYaw = 0
    v.speed *= Math.exp(-Math.abs(v.slideYaw) * (onIce ? 0.25 : 1.2) * dt)
    const moveDir = v.yaw + (v.slideYaw ?? 0)
    fwd.set(Math.sin(moveDir), 0, Math.cos(moveDir))
    v.prevYaw = v.yaw
    v.gripK = onIce ? 0.25 : inSnow ? 0.6 : 1
    v.yawRateS = steerIn * v.steerRate * sf * iceSteer
    // ---- движение подтактами + столкновения ----
    const dist = v.speed * dt
    const steps = Math.max(1, Math.min(6, Math.ceil(Math.abs(dist) / 0.5)))
    for (let s = 0; s < steps; s++) {
      v.pos.x += fwd.x * dist / steps
      v.pos.z += fwd.z * dist / steps
      const preX = v.pos.x, preZ = v.pos.z
      const res = resolveCollisions(v.pos, 0.5, 0.6, v.pos.y, v.collider)
      if (res.hit) {
        const pushX = v.pos.x - preX, pushZ = v.pos.z - preZ
        const along = Math.abs(pushX * fwd.x + pushZ * fwd.z)
        const lateral = Math.abs(pushX * -fwd.z + pushZ * fwd.x)
        if (lateral > along * 1.6 && Math.abs(v.speed) < 4) {
          v.speed *= 0.85   // чиркнули куст — скользим дальше
        } else {
          if (Math.abs(v.speed) > 5) {
            v.hp -= Math.abs(v.speed) * 1.2
            this.audio.crash(Math.abs(v.speed) * 0.6)
            if (v.occupied) this.hooks?.onPlayerCrash((Math.abs(v.speed) - 4) * 0.6)
          }
          v.speed = Math.min(0.4, v.speed * 0.2)   // врезались — почти встали
          break
        }
      }
    }
    // вертикаль: санки прижаты к склону
    v.pos.y += (th - v.pos.y) * Math.min(1, dt * 10)
    // колея от санок — пара борозд полозьев (рисуем через хук колеи)
    if (isWinter() && Math.abs(v.speed) > 0.5) {
      v.rutAcc = (v.rutAcc ?? 0) + Math.abs(dist)
      if (v.rutAcc >= 0.8) {
        v.rutAcc = 0
        this.hooks?.onSnowTrack?.(v, onIce ? 0.9 : 0.75)
      }
    }
  }

  private updateBoat(v: Vehicle, dt: number, throttle: number, steerIn: number, braking: boolean) {
    // v242 «ЗИМА»: лодка ВМЁРЗЛА — под корпусом лёд (море/«ТИХОЕ»/
    // канал ГЭС замёрзли, iceTopAt ≠ null). Реалистично: катер
    // стоит на льду как вкопанный — НЕ качается, НЕ плавает, въехать
    // нельзя. Сесть можно (посидеть/полюбоваться), но не поехать —
    // газ только «урчит» мотором (rpm), скорость не растёт
    const iceUnder = iceTopAt(v.pos.x, v.pos.z)
    if (iceUnder !== null) {
      // корпус прижат ко льду (лёд выше летнего зеркала на ICE_T)
      v.pos.y += (iceUnder + 0.08 - v.pos.y) * Math.min(1, dt * 6)
      v.speed = 0
      v.steerVis += (steerIn * 0.2 - v.steerVis) * Math.min(1, dt * 6)
      v.yawRateS = 0
      v.gripK = 1
      // мотор «урчит» на газу, но винт во льду — едем только мысленно
      const outOfFuelIce = v.fuelMax > 0 && v.fuel <= 0
      let rpmT = 900
      if (!outOfFuelIce && throttle !== 0) rpmT = throttle > 0 ? 1400 + Math.abs(throttle) * 800 : 1100
      v.rpm += (rpmT - v.rpm) * Math.min(1, dt * 3)
      if (v.fuelMax > 0 && !outOfFuelIce && throttle !== 0) {
        v.fuel = Math.max(0, v.fuel - v.fuelRate * dt * 0.25)
      }
      return
    }
    const fwd = _vFwd.set(Math.sin(v.yaw), 0, Math.cos(v.yaw))
    // v178 «ТОПЛИВО»: моторный катер без бензина — глиссер не глиссирует:
    // газ игнорируется, катер только дрейфует по инерции. Вёсельная
    // лодка (fuelMax 0) — как была, гребём руками
    const outOfFuel = v.fuelMax > 0 && v.fuel <= 0
    // ---- продольная динамика (вязкость воды) ----
    if (braking) {
      const s = Math.sign(v.speed)
      v.speed -= s * Math.min(Math.abs(v.speed), 5 * dt)
    } else if (throttle > 0 && !outOfFuel) {
      v.speed += v.accel * dt * Math.max(0.3, 1 - v.speed / v.maxSpeed)
      if (v.fuelMax > 0) v.fuel = Math.max(0, v.fuel - v.fuelRate * dt * (0.35 + 0.65 * Math.min(1, Math.abs(v.speed) / v.maxSpeed)))
    } else if (throttle < 0) {
      if (v.speed > 0.4) v.speed -= 8 * dt
      else if (!outOfFuel) v.speed = Math.max(-4, v.speed - v.accel * 0.45 * dt)
    } else {
      v.speed *= Math.exp(-0.75 * dt)
      if (Math.abs(v.speed) < 0.1) v.speed = 0
      if (v.fuelMax > 0 && v.occupied) v.fuel = Math.max(0, v.fuel - v.fuelRate * 0.06 * dt)
    }
    v.speed = Math.max(-4, Math.min(v.maxSpeed, v.speed))

    // ---- руление: лодка поворачивает только на ходу ----
    const sf = Math.max(-0.55, Math.min(1, v.speed / 7))
    v.yaw += steerIn * v.steerRate * sf * dt
    v.steerVis += (steerIn * 0.42 - v.steerVis) * Math.min(1, dt * 8)
    fwd.set(Math.sin(v.yaw), 0, Math.cos(v.yaw))

    // ---- движение подтактами: мель/берег — мягкая остановка ----
    const dist = v.speed * dt
    const steps = Math.max(1, Math.min(10, Math.ceil(Math.abs(dist) / 0.5)))
    for (let s = 0; s < steps; s++) {
      const nx = v.pos.x + fwd.x * dist / steps
      const nz = v.pos.z + fwd.z * dist / steps
      // v56: глубина под килём — от АКТУАЛЬНОГО зеркала: море
      // (ws=0, дно >-0.5 = мель — как раньше), «ТИХОЕ» (ws=6.5:
      // дно чаши 2.5..6.2 — плаваем, «суша» за кромкой = мель),
      // остров «КАРАСЬ» — его склон честно сажает лодку на пляж
      const wsN = waterSurfaceAt(nx, nz)
      if (wsN === null || wsN - terrainHeight(nx, nz) < 0.5) {
        // сели на мель / нос упёрся в берег
        if (Math.abs(v.speed) > 5) {
          const impact = Math.abs(v.speed)
          v.hp -= (impact - 4) * 1.6
          this.hooks?.onParticles(v.pos.clone().add(new THREE.Vector3(fwd.x * 1.8, (waterSurfaceAt(v.pos.x, v.pos.z) ?? 0) + 0.5, fwd.z * 1.8)), 0xd2e3ec, 6, 3)
          this.audio.crash(impact)
          if (v.occupied) this.hooks?.onPlayerCrash((impact - 5) * 0.8)
          v.speed = -2
        } else {
          v.speed = 0
        }
        break
      }
      v.pos.x = nx
      v.pos.z = nz
      // опоры мостов и столбы — отталкиваемся (на уровне воды;
      // v56 — уровень — местный: и море, и «ТИХОЕ»)
      const res = resolveCollisions(v.pos, 1.2, 0.9, (waterSurfaceAt(v.pos.x, v.pos.z) ?? 0) + 0.15, v.collider)
      if (res.hit) {
        v.speed *= 0.4
        break
      }
    }

    // ---- плавучесть: корпус на поверхности (v56: уровень — МЕСТНЫЙ:
    // море 0.16 как раньше, «ТИХОЕ» держит лодку на 6.66) ----
    const floatY = (waterSurfaceAt(v.pos.x, v.pos.z) ?? 0) + 0.16
    v.pos.y += (floatY - v.pos.y) * Math.min(1, dt * 5)

    // ---- кильватерный след + брызги с носа ----
    v.dustT -= dt
    if (v.dustT <= 0 && Math.abs(v.speed) > 2.2) {
      v.dustT = 0.11
      const cosY = Math.cos(v.yaw), sinY = Math.sin(v.yaw)
      const surfY = waterSurfaceAt(v.pos.x, v.pos.z) ?? 0
      for (const sx of [-0.85, 0.85]) {
        const wx = v.pos.x - fwd.x * 2.3 + cosY * sx
        const wz = v.pos.z - fwd.z * 2.3 - sinY * sx
        this.hooks?.onParticles(new THREE.Vector3(wx, surfY + 0.22, wz), 0xe8f0f4, 2, 1.1)
      }
      if (Math.abs(v.speed) > 6.5) {
        for (const sx of [-0.55, 0.55]) {
          const wx = v.pos.x + fwd.x * 2.0 + cosY * sx
          const wz = v.pos.z + fwd.z * 2.0 - sinY * sx
          this.hooks?.onParticles(new THREE.Vector3(wx, surfY + 0.35, wz), 0xd6e8f2, 2, 2.0)
        }
      }
    }
  }

  dispose() {
    this.audio.engineStop()
    this.audio.enemyEngineStop()
    // v14 БАГФИКС «утечка GPU»: геометрии/материалы машин не
    // освобождались (меши снимались со сцены до общего traverse —
    // обход их уже не видел). Диспозим всё с дедупом
    const geoSet = new Set<THREE.BufferGeometry>()
    const matSet = new Set<THREE.Material>()
    for (const v of this.vehicles) {
      v.mesh.traverse(o => {
        const m = o as THREE.Mesh
        if (!(m as unknown as { isMesh?: boolean }).isMesh) return
        if (m.geometry) geoSet.add(m.geometry)
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        for (const mm of mats) if (mm) matSet.add(mm)
      })
      this.scene.remove(v.mesh)
      const i = dynamicColliders.indexOf(v.collider)
      if (i >= 0) dynamicColliders.splice(i, 1)
    }
    for (const g of geoSet) g.dispose()
    for (const m of matSet) m.dispose()
    this.vehicles.length = 0
  }
}
