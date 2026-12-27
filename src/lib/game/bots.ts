// ============================================================
// Боты: 29 ИИ-противников. Лутают, перемещаются, воюют,
// бегут в зону, умирают от яда и друг от друга.
// ============================================================

import * as THREE from 'three'
import { WEAPONS, BOT_NAMES, DIFFICULTIES } from './constants'
import type { DifficultyDef } from './constants'
import type { ZoneManager } from './zone'
import { terrainHeight, groundHeight, floorHeight, bridgeAt, resolveCollisions, autoOpenDoorsNear, raycastColliders, inTunnelVoid, waterSurfaceAt } from './world'
import { bridgeDeckY } from './bridges'
// v189: подземный город удалён — импорт undercity снят
import type { Collider } from './world'
import { raycastVehicle, pointInVehicle } from './vehicles'
import type { Vehicle, VehicleManager } from './vehicles'
import type { ExplosiveBarrel } from './barrels'
import type { GameAudio } from './audio'
import type { EffectsSystem } from './effects'
import { buildWeaponModel, loadRealGuns } from './weapons3d'
import { loadSoldierKit, createSoldierVisual, updateSoldierAnim, SOLDIER_FIRE_T, type SoldierKit, type SoldierAnim } from './soldier'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// v59: scratch-вектор «глаз бота» (гашение GC-давления в бою)
const _eyeBot = new THREE.Vector3()
// v272: scratch для tozone-точки (moveTowards без аллокации —
// было new THREE.Vector3 каждый кадр на каждого tozone-бота)
const _wpTmp = new THREE.Vector3()

export type BotState = 'inplane' | 'freefall' | 'parachute' | 'loot' | 'roam' | 'tozone' | 'combat' | 'camp' | 'redflee'

export interface Bot {
  id: number
  name: string
  alive: boolean
  hp: number
  vestLevel: number     // 0..3
  helmetLevel: number   // 0..3
  weaponId: string
  ammoLeft: number      // патронов «в запасе» абстрактно
  pos: THREE.Vector3
  yaw: number
  state: BotState
  stateTimer: number
  target: number | 'player' | null   // id бота или 'player'
  lastSeenPlayer: number
  aimTimer: number       // время до следующего выстрела
  burstLeft: number
  waypoint: THREE.Vector3 | null
  reactTimer: number
  searchT: number      // кулдаун поиска цели
  /** v251 TIME SLICING: до следующего «дальнего» ИИ-тика (> 400 м) */
  __aiSleep?: number
  /** v285 «СМЕРТИ ПО НАПРАВЛЕНИЮ»: yaw стрелявшего при смертельном
   *  попадании — выбирает направленный клип смерти (PRP) */
  deathFromYaw?: number
  mesh: THREE.Group
  legsPhase: number
  speedNow: number
  landingSpot: THREE.Vector3
  lootTimer: number
  kills: number
  deathTime: number
  flashT: number            // таймер вспышки на дуле
  fireT: number             // v79: окно «стреляет» (клип Firing_Rifle)
  flashMesh: THREE.Mesh | null
  jumpDist: number           // дистанция до точки, когда бот прыгает
  doorCheckT: number         // кулдаун автооткрытия дверей
  lastSeenPos: THREE.Vector3 // где цель виделась в последний раз
  noLosT: number             // сек с момента потери линии огня
  healT: number              // лечение аптечкой (сек); >0 — стоит на месте
  stepDist: number           // пройдено с последнего шага (для звука)
  swimT: number              // v55: секунд в воде после приводнения (парашют)
  shoreT: number             // v57: пересчёт курса к берегу (аварийный выход из воды)
  shoreSpot: { x: number; z: number } | null // v57: куда грести
  blindT: number             // v13 «ЗАРЯ»: ослеплён — не видит и не стреляет
  grenades: number           // v13: гранаты в кармане (1-2 у части ботов)
  grenadeCd: number          // v13: кулдаун броска гранаты
  failSearch: number         // v15: подряд НЕудачных поисков цели (после 3 — выход из боя)
  deathFallV: number         // v16: скорость падения трупа (убитый в воздухе падает на землю)
  /** v272 ПЕРФ: труп лёг — анимацию смерти больше не гоняем (см.
   *  updateDeathAnim); deathAnimT — таймер доигрывания клипа солдата */
  deathSettled?: boolean
  deathAnimT?: number
  drivingVehicle: Vehicle | null  // v19 «ПЕРЕКАТ»: машина, за рулём которой бот
  driveStuckT: number        // v19: суммарное время буксовки — после 6 с выходим пешком
  tozoneRefD: number         // v49: опорная дистанция до зоны (детектор застревания в tozone)
  ffVy: number               // v58 «ДЕСАНТ»: текущая скорость свободного падения (разгон 0→52)
  // v59 «ЗАПЛЫВ»: назначенная цель за водой (бухта/«ТИХОЕ») — бот
  // ЗАЛАЗИТ в воду и гребёт к ней напрямую (вместо вечного кружения
  // по берегу под ядом зоны); dryT — секунды на сухе (после 2 с
  // заплыв считается завершённым/ненужным)
  swimTo: THREE.Vector3 | null
  dryT: number
  /** v113 «СТОРОЖА» (восстановлено в v158 из опубликованного деплоя):
   *  бот-сторож подземки — спавнится у точек лута под полом, не
   *  участвует в высадке из самолёта и зоне; сражается в тёмных
   *  коридорах, лут падает на месте */
  underground: boolean
}

export interface BotHitEvent {
  bot: Bot
  target: Bot | 'player'
  damage: number
  headshot: boolean
}

// Видимость: луч по сетке коллайдеров (стены, закрытые двери,
// стволы деревьев, скалы) + рельеф. Сквозь стены не видно
// и не летят пули — «вольхакинг» у ботов отключён.
export function lineOfSight(a: THREE.Vector3, b: THREE.Vector3, _colliders: Collider[]): boolean {
  void _colliders
  const dir = b.clone().sub(a)
  const len = dir.length()
  if (len < 0.5) return true
  dir.divideScalar(len)
  const wall = raycastColliders(a, dir, len)
  if (wall && wall.dist < len - 0.6) return false
  // рельеф: холмы перекрывают линию взгляда
  // v34 «ПОДКОП»: луч внутри пустоты подземного хода не считает
  // рельеф над головой преградой — вдоль тоннеля видно (стены
  // по-прежнему ловит raycastColliders выше)
  // v48 БАГФИКС «СНАЙПЕР СКВОЗЬ ГРЯДУ»: 20 сэмплов на дистанции
  // обнаружения снайпера 340 м = шаг 17 м — узкий холм/бруствер
  // не попадал в сэмплы, бот «видел» игрока за гребнем. Шаг ≤5 м
  // (кап 64 сэмпла — ближние дистанции не дорожают)
  const steps = Math.min(64, Math.max(2, Math.ceil(len / 5)))
  for (let i = 1; i < steps; i++) {
    const t = (i / steps) * len
    const px = a.x + dir.x * t, py = a.y + dir.y * t, pz = a.z + dir.z * t
    if (py < terrainHeight(px, pz) + 0.12 && !inTunnelVoid(px, py, pz)) return false
  }
  return true
}

// отрезок a-b проходит сквозь дымовую завесу?
function smokeBlocked(a: THREE.Vector3, b: THREE.Vector3, smokes: { x: number; y: number; z: number; r: number }[]): boolean {
  for (const s of smokes) {
    // расстояние от центра дыма до отрезка (проекция)
    const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z
    const apx = s.x - a.x, apy = s.y - a.y, apz = s.z - a.z
    const len2 = abx * abx + aby * aby + abz * abz
    let t = len2 > 0 ? (apx * abx + apy * aby + apz * abz) / len2 : 0
    t = Math.max(0, Math.min(1, t))
    const dx = apx - abx * t
    const dy = apy - aby * t
    const dz = apz - abz * t
    if (dx * dx + dy * dy + dz * dz < s.r * s.r) return true
  }
  return false
}

// ------------------------------------------------------------
// Модель бойца (суставный low-poly персонаж ~1.85 м).
// ОПТИМИЗАЦИЯ: статичные части тела склеены в ОДИН меш,
// конечности — по одному мешу на сустав, цвет через vertex
// colors (один материал на всех ботов — нет переключений
// материалов при отрисовке). Ориентация: смотрит в локальный +Z
// ------------------------------------------------------------

// ЕДИНСТВЕННЫЙ материал тел всех ботов
const BOT_BODY_MAT = new THREE.MeshLambertMaterial({ vertexColors: true })

// геометрия с запечённым трансформом + vertex color
function coloredPart(
  geo: THREE.BufferGeometry, color: THREE.Color,
  x = 0, y = 0, z = 0, rot?: [number, number, number],
): THREE.BufferGeometry {
  const m = new THREE.Matrix4()
  if (rot) m.makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]))
  m.setPosition(x, y, z)
  geo.applyMatrix4(m)
  const n = geo.attributes.position.count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

const _c = new THREE.Color()
const pBox = (w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, rot?: [number, number, number]) =>
  coloredPart(new THREE.BoxGeometry(w, h, d), _c.set(color).clone(), x, y, z, rot)
const pSph = (r: number, color: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, half = false) => {
  const g = new THREE.SphereGeometry(r, 12, 10, 0, Math.PI * 2, 0, half ? Math.PI / 1.8 : Math.PI)
  g.scale(sx, sy, sz)
  return coloredPart(g, _c.set(color).clone(), x, y, z)
}
const pCyl = (r: number, len: number, color: number, x = 0, y = 0, z = 0, axis: 'x' | 'z' = 'z') => {
  const g = new THREE.CylinderGeometry(r, r, len, 8)
  g.rotateX(axis === 'z' ? Math.PI / 2 : 0)
  if (axis === 'x') g.rotateZ(Math.PI / 2)
  return coloredPart(g, _c.set(color).clone(), x, y, z)
}

function mergedMesh(geos: THREE.BufferGeometry[]): THREE.Mesh {
  // v198: null-защита merge (крайний случай несовместимых атрибутов)
  let g: THREE.BufferGeometry | null = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
  if (!g) g = geos[0]
  const mesh = new THREE.Mesh(g, BOT_BODY_MAT)
  mesh.castShadow = true
  return mesh
}

// v78: парашют бота — купол + стропы одним LineSegments (v60: 4 линии
// = 1 draw call). Вынесен из buildBotMesh: ставится и ящик-боту, и
// скелетному солдату (в userData.rig.chute)
function buildChute(): THREE.Group {
  const chute = new THREE.Group()
  chute.name = 'chute'
  const chuteMat = new THREE.MeshLambertMaterial({ color: 0xc8bca0, side: THREE.DoubleSide })
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2.3), chuteMat)
  canopy.position.y = 5.6
  chute.add(canopy)
  const lineMat = new THREE.LineBasicMaterial({ color: 0x2a2a2a })
  const linePts: number[] = []
  for (const [lx, lz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]] as [number, number][]) {
    linePts.push(lx * 0.12, 1.5, lz * 0.12, lx, 5.0, lz)
  }
  const lg = new THREE.BufferGeometry()
  lg.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3))
  chute.add(new THREE.LineSegments(lg, lineMat))
  chute.visible = false
  return chute
}

function buildBotMesh(vestLevel: number, helmetLevel: number, weaponId: string): THREE.Group {
  const g = new THREE.Group()

  // ---- цвета (случайный камуфляж — запекается в vertex colors) ----
  const camoColors = [0x5a6b48, 0x6b6b52, 0x54604a, 0x7d7050, 0x4f5a44, 0x6a5f47]
  const camo = camoColors[Math.floor(Math.random() * camoColors.length)]
  const cBody = new THREE.Color(camo)
  const cPants = new THREE.Color(camo).offsetHSL(0, -0.06, -0.07)
  const cSkin = new THREE.Color(0xc9a184)
  const cBoot = 0x2b2723, cSole = 0x1a1714, cDark = 0x33372e
  const cGlove = 0x3a3d33, cPad = 0x2e3128
  const cPack = 0x4d4a36, cPack2 = 0x5d5942, cStrap = 0x26241e

  // ================= СТАТИЧНОЕ ТЕЛО (всё в 1 меш) =================
  const body: THREE.BufferGeometry[] = []
  // торс: грудь + живот + таз + пояс + воротник
  body.push(pBox(0.46, 0.35, 0.27, camo, 0, 1.36, 0))
  body.push(pBox(0.42, 0.24, 0.25, camo, 0, 1.08, 0))
  body.push(pBox(0.44, 0.2, 0.26, cPants.getHex(), 0, 0.94, 0))
  body.push(pBox(0.47, 0.07, 0.28, cStrap, 0, 0.86, 0))
  // плечи + накладки
  body.push(pBox(0.15, 0.17, 0.25, camo, -0.28, 1.47, 0))
  body.push(pBox(0.15, 0.17, 0.25, camo, 0.28, 1.47, 0))
  body.push(pBox(0.19, 0.05, 0.27, cPad, -0.28, 1.55, 0))
  body.push(pBox(0.19, 0.05, 0.27, cPad, 0.28, 1.55, 0))
  body.push(pBox(0.3, 0.09, 0.24, camo, 0, 1.56, 0))
  // рюкзак со скаткой и флягой + лямки
  body.push(pBox(0.36, 0.44, 0.2, cPack, 0, 1.22, -0.23))
  body.push(pCyl(0.09, 0.34, cPack2, 0, 1.48, -0.23, 'x'))
  body.push(pBox(0.12, 0.16, 0.1, cPack2, 0.2, 0.82, -0.16))
  body.push(pBox(0.06, 0.34, 0.03, cStrap, -0.13, 1.3, 0.145))
  body.push(pBox(0.06, 0.34, 0.03, cStrap, 0.13, 1.3, 0.145))
  // голова: шея + череп + челюсть + глаза + брови + нос + уши
  body.push(pBox(0.12, 0.1, 0.12, cSkin.getHex(), 0, 1.57, 0))
  body.push(pSph(0.155, cSkin.getHex(), 0, 1.75, 0, 0.95, 1.05, 1.0))
  body.push(pBox(0.16, 0.09, 0.13, cSkin.getHex(), 0, 1.65, 0.05))
  body.push(pBox(0.245, 0.05, 0.09, cDark, 0, 1.77, 0.1))
  body.push(pBox(0.25, 0.025, 0.05, cStrap, 0, 1.81, 0.09))
  body.push(pBox(0.04, 0.06, 0.05, cSkin.getHex(), 0, 1.73, 0.14))
  body.push(pBox(0.03, 0.07, 0.05, cSkin.getHex(), -0.15, 1.75, 0))
  body.push(pBox(0.03, 0.07, 0.05, cSkin.getHex(), 0.15, 1.75, 0))
  // головной убор по уровню шлема
  if (helmetLevel > 0) {
    const helmColors = [0, 0x6b6b6b, 0x55606a, 0x3a4550]
    const hc = helmColors[helmetLevel]!
    body.push(pSph(0.185, hc, 0, 1.84, 0, 1, 1, 1, true))
    body.push(pBox(0.25, 0.05, 0.28, hc, 0, 1.77, 0.02))
    if (helmetLevel >= 2) {
      body.push(pBox(0.06, 0.12, 0.14, hc, -0.15, 1.76, 0))
      body.push(pBox(0.06, 0.12, 0.14, hc, 0.15, 1.76, 0))
      body.push(pBox(0.03, 0.03, 0.1, cStrap, 0.16, 1.82, 0.08))
    }
    if (helmetLevel === 3) body.push(pBox(0.22, 0.06, 0.06, 0x1a2620, 0, 1.79, 0.15))
  } else {
    body.push(pBox(0.28, 0.09, 0.28, 0x4a523c, 0, 1.9, 0))
    body.push(pBox(0.24, 0.03, 0.13, 0x3a4230, 0, 1.87, 0.19))
  }
  // бронежилет по уровню + базовая разгрузка
  if (vestLevel > 0) {
    const vestColors = [0, 0x777766, 0x555f55, 0x3d4a3d]
    const vc = vestColors[vestLevel]!
    body.push(pBox(0.52, 0.4, 0.34, vc, 0, 1.3, 0))
    body.push(pBox(0.13, 0.17, 0.06, vc, -0.13, 1.24, 0.19))
    body.push(pBox(0.13, 0.17, 0.06, vc, 0.13, 1.24, 0.19))
    if (vestLevel >= 2) {
      body.push(pBox(0.1, 0.13, 0.05, vc, 0, 1.4, 0.19))
      body.push(pBox(0.17, 0.1, 0.22, vc, -0.28, 1.51, 0))
      body.push(pBox(0.17, 0.1, 0.22, vc, 0.28, 1.51, 0))
    }
    if (vestLevel === 3) body.push(pBox(0.08, 0.14, 0.05, vc, 0.24, 1.1, 0.18))
  } else {
    body.push(pBox(0.5, 0.2, 0.31, cDark, 0, 1.22, 0))
    body.push(pBox(0.12, 0.14, 0.05, cDark, -0.12, 1.2, 0.17))
    body.push(pBox(0.12, 0.14, 0.05, cDark, 0.12, 1.2, 0.17))
  }
  // кобура на бедре
  body.push(pBox(0.09, 0.16, 0.07, cStrap, 0.26, 0.78, 0.02))
  g.add(mergedMesh(body))

  // ================= НОГИ (бедро+голень — по 1 мешу на сустав) =================
  function makeLeg(side: number, name: string, shinName: string): THREE.Group {
    const leg = new THREE.Group()
    leg.position.set(side * 0.125, 0.92, 0)
    leg.name = name
    const thigh = mergedMesh([
      pBox(0.17, 0.46, 0.2, cPants.getHex(), 0, -0.23, 0),
      pBox(0.07, 0.12, 0.12, cStrap, side * 0.1, -0.2, 0.09),
    ])
    leg.add(thigh)
    const shin = new THREE.Group()
    shin.position.set(0, -0.46, 0)
    shin.name = shinName
    shin.add(mergedMesh([
      pBox(0.15, 0.42, 0.17, cPants.getHex(), 0, -0.21, 0),
      pBox(0.16, 0.12, 0.05, cPad, 0, -0.02, 0.1),
      pBox(0.17, 0.12, 0.29, cBoot, 0, -0.4, 0.05),
      pBox(0.18, 0.035, 0.31, cSole, 0, -0.465, 0.05),
    ]))
    leg.add(shin)
    return leg
  }
  const legL = makeLeg(-1, 'legL', 'shinL')
  const legR = makeLeg(1, 'legR', 'shinR')
  g.add(legL, legR)

  // ================= РУКИ (плечо+предплечье — по 1 мешу) =================
  function makeArm(side: number, name: string, foreName: string): THREE.Group {
    const arm = new THREE.Group()
    arm.position.set(side * 0.3, 1.44, 0.02)
    arm.name = name
    arm.add(mergedMesh([pBox(0.13, 0.34, 0.16, camo, 0, -0.16, 0)]))
    const fore = new THREE.Group()
    fore.position.set(0, -0.33, 0)
    fore.name = foreName
    fore.add(mergedMesh([
      pBox(0.11, 0.3, 0.13, camo, 0, -0.14, 0),
      pBox(0.12, 0.1, 0.05, cPad, 0, -0.04, -0.075),
      pBox(0.095, 0.1, 0.12, cGlove, 0, -0.3, 0.02),
      pBox(0.105, 0.045, 0.13, cStrap, 0, -0.26, 0.02),
    ]))
    arm.add(fore)
    return arm
  }
  const armL = makeArm(-1, 'armL', 'foreL')
  const armR = makeArm(1, 'armR', 'foreR')
  // статичная поза «у оружия» (левая поддерживает цевьё)
  armL.rotation.set(-1.05, 0, 0.35)
  armR.rotation.set(-0.75, 0, -0.25)
  const foreL = armL.getObjectByName('foreL') as THREE.Group
  const foreR = armR.getObjectByName('foreR') as THREE.Group
  if (foreL) foreL.rotation.x = -0.6
  if (foreR) foreR.rotation.x = -0.85
  g.add(armL, armR)

  // ---- оружие в руках (смотрит в +Z; модель уже слита в 1 меш) ----
  const gun = buildWeaponModel(weaponId)
  gun.scale.setScalar(0.95)
  gun.rotation.y = Math.PI // модель смотрит в -Z → разворачиваем
  gun.position.set(0.09, 1.26, 0.3)
  gun.name = 'gun'
  g.add(gun)

  // ---- парашют (виден только в фазе спуска) — общий для ящик-бота
  // и солдата v78 (купол + стропы одним LineSegments) ----
  const chute = buildChute()
  g.add(chute)

  // кэш ссылок на части рига (без getObjectByName каждый кадр)
  g.userData.rig = {
    legL, legR,
    shinL: legL.getObjectByName('shinL'), shinR: legR.getObjectByName('shinR'),
    armL, armR, foreL, foreR, chute,
  }
  return g
}

export class BotManager {
  bots: Bot[] = []
  scene: THREE.Scene
  zone: ZoneManager
  colliders: Collider[]
  audio: GameAudio
  difficulty: DifficultyDef
  playerPos: THREE.Vector3
  // v54: ник игрока — чтобы отличать ЕГО урон от чужого при агре
  // (раньше любой раненый бот телепортировал lastSeenPos к игроку)
  playerNick = ''
  playerAlive: boolean

  onKillFeed?: (killer: string, victim: string, weapon: string) => void
  onBotDeath?: (bot: Bot, killer: string) => void
  onPlayerDamaged?: (damage: number, fromDir: number, attacker: string, weaponId: string, headshot: boolean) => void
  /** v13: бот решился бросить гранату (в последнюю известную позицию цели) */
  onBotGrenade?: (bot: Bot, targetPos: THREE.Vector3) => void
  /** v13: пуля бота попала в машину — урон технике через менеджер */
  damageVehicle?: (v: Vehicle, dmg: number) => void
  /** v16 «ЗАПРАВКА»: пуля бота попала в бочку — урон/детонация */
  damageBarrel?: (b: ExplosiveBarrel, dmg: number, byPlayer: boolean) => void
  /** v13: список транспорта (укрытия для линии огня ботов) */
  vehicles: Vehicle[] = []

  /** Поза бота внутри самолёта (позиция+yaw), пока он не прыгнул */
  inPlanePose: ((bot: Bot) => { pos: THREE.Vector3; yaw: number }) | null = null

  private staggerIdx = 0
  /** Общая система эффектов (трассеры, декали) — назначается игрой */
  effects: EffectsSystem | null = null

  /** Активные дымовые завесы: сквозь них боты не видят и не стреляют */
  smokeZones: { x: number; y: number; z: number; r: number }[] = []

  /** v14: дальность отсечения мешей ботов — привязана к туману
   * (раньше жёсткие 480 м при тумане 950-1150: боты исчезали
   * задолго до тумана, а стрелять по ним было можно) */
  cullDist = 480

  /** v15 «ШТУРМ»: множитель дальности обнаружения (в тумане — 0.45):
   *  задают game.ts по погоде; влияет только на НАХОЖЕНИЕ цели */
  detectMul = 1

  /** v33 «НОЧНАЯ СМЕНА»: включённый ФОНАРИК игрока — демаскирует
   *  (×1.55 к дальности обнаружения ИГРОКА, только в темноте;
   *  на ботов-соперников не влияет — те без фонарей) */
  playerVisMul = 1

  /** v19 «ПЕРЕКАТ»: менеджер транспорта (прокидывает game.ts; сам
   * список машин для укрытий — в vehicles выше) */
  vehicleMgr: VehicleManager | null = null

  private rand: () => number = Math.random

  constructor(
    scene: THREE.Scene,
    zone: ZoneManager,
    colliders: Collider[],
    audio: GameAudio,
    difficultyId: string,
    rand: () => number,
    count: number,
  ) {
    this.rand = rand
    this.scene = scene
    this.zone = zone
    this.colliders = colliders
    this.audio = audio
    this.playerPos = new THREE.Vector3()
    this.playerAlive = true
    this.difficulty = DIFFICULTIES.find(d => d.id === difficultyId) ?? DIFFICULTIES[1]

    const names = [...BOT_NAMES]
    for (let i = 0; i < count; i++) {
      const nameIdx = Math.floor(rand() * names.length)
      const name = names.splice(nameIdx, 1)[0] ?? `Бот_${i}`
      const vestLevel = rand() < 0.5 ? 0 : rand() < 0.6 ? 1 : rand() < 0.8 ? 2 : 3
      const helmetLevel = rand() < 0.5 ? 0 : rand() < 0.6 ? 1 : rand() < 0.85 ? 2 : 3
      // v13: + С-1897 «ПОЛЕВОЙ» и «ВОРОН» .45
      // v16: + ПП-19 «БИЗОН» в среднюю группу
      // v22: + СВД-63 «ТАЙГА» в снайперскую группу (с КАР-98/СКС)
      // v30: + САЙГА-12К «ВИХРЬ» в топ-группу (с РПК/ВСС)
      // v85 «АНИМИРОВАННЫЕ СТВОЛЫ»: + ФН Р-90 в среднюю группу — у ботов
      // видно живой затвор (клип Fire CC0-пака quaternius)
      const weaponPool = ['p92', 'mk23', 'uzi', 'akm', 'm416', 'm16a2', 'aug', 'awm', 's1897',
        'g17', 'p250', 'colt', 'l1a1', 'scarh', 'romero'] // v93 «АРСЕНАЛ 15»: стволы игрока
      const wq = rand()
      // v93: 15 стволов — лёгкие (0-3): П-92/МК-23/УЗИ/АК-М;
      // средние (4-8): М-416/М-16А2/АУГ/АВМ/С-1897; новинки (9-14):
      // Г-17/П-250/«ФРОНТИР»/Л-1А1/С-17/«РОМЕО»
      const weaponId = wq < 0.4 ? weaponPool[Math.floor(rand() * 4)] :
        wq < 0.8 ? weaponPool[4 + Math.floor(rand() * 5)] :
          weaponPool[9 + Math.floor(rand() * 6)]
      const bot: Bot = {
        id: i,
        name,
        alive: true,
        hp: 100,
        vestLevel,
        helmetLevel,
        weaponId,
        ammoLeft: 90,
        pos: new THREE.Vector3(0, 300, 0),
        yaw: rand() * Math.PI * 2,
        state: 'inplane',
        stateTimer: 0,
        target: null,
        lastSeenPlayer: 0,
        aimTimer: 0,
        burstLeft: 0,
        waypoint: null,
        reactTimer: 0,
        searchT: Math.random() * 0.5,
        mesh: buildBotMesh(vestLevel, helmetLevel, weaponId),
        legsPhase: rand() * Math.PI * 2,
        speedNow: 0,
        landingSpot: new THREE.Vector3(),
        lootTimer: 0,
        kills: 0,
        deathTime: 0,
        flashT: 0,
        fireT: 0,
        flashMesh: null,
        jumpDist: 85 + rand() * 65,
        doorCheckT: Math.random() * 0.5,
        lastSeenPos: new THREE.Vector3(),
        noLosT: 0,
        healT: 0,
        stepDist: 0,
        swimT: 0,
        shoreT: 0,
        shoreSpot: null,
        blindT: 0,
        grenades: rand() < 0.5 ? (rand() < 0.3 ? 2 : 1) : 0,
        grenadeCd: 20 + rand() * 35,
        failSearch: 0,
        deathFallV: 0,
        drivingVehicle: null,
        tozoneRefD: -1,
        driveStuckT: 0,
        ffVy: 0,
        swimTo: null,
        dryT: 0,
        underground: false,
      }
      const gunObj = bot.mesh.getObjectByName('gun')
      const fl = gunObj?.getObjectByName('flash')
      bot.flashMesh = fl instanceof THREE.Mesh ? fl : null
      bot.mesh.visible = false
      scene.add(bot.mesh)
      this.bots.push(bot)
    }

    // v78 «ШТУРМОВИК»: как только GLB солдата (Mixamo-риг three.js)
    // загружен — все боты пересобираются в скелетных бойцов.
    // Ящик-модель остаётся фолбэком, если файл не взялся (оффлайн/
    // сбой сети): игра тогда полностью идентична v77.
    // v80 «СТВОЛЫ КАК В РЕАЛЕ»: свап ждёт и настоящий арсенал —
    // к моменту пересборки buildWeaponModel уже отдаёт винтовки
    // Quaternius (1 меш/1 материал на ствол), а не процедурные боксы
    Promise.all([loadSoldierKit(), loadRealGuns()]).then(([kit]) => {
      if (!kit || this.disposed || this.bots.length === 0) return
      this.soldierKit = kit
      this.swapAllToSoldiers()
    })
  }

  /** v113 «СТОРОЖА» (восстановлено в v158 из опубликованного деплоя
   *  space-z.ai, эпоха v113-v115): боты-сторожа подземного города.
   *  Спавнятся у точек лута подземки (UNDERCITY_SPAWNS), броня/шлем
   *  чаще 2-го уровня, оружие из полного пула, имя «СТОРОЖ_N»,
   *  id 9000+. underground-боты не десантируются из самолёта и не
   *  гонятся за зоной — их война внизу, в тёмных коридорах. */
  spawnUnderground(spots: { x: number; z: number }[], floorY: number, count: number): void {
    for (let i = 0; i < Math.min(count, spots.length); i++) {
      const spot = spots[Math.floor(this.rand() * spots.length)]
      const vestLevel = this.rand() < 0.3 ? 2 : 1
      const helmetLevel = this.rand() < 0.4 ? 2 : 1
      // пул из опубликованной версии (тамошний spawnUnderground):
      // 14 стволов, включая v93-арсенал
      const pool = ['p92', 'mk23', 'uzi', 'akm', 'm416', 'm16a2', 'aug', 'awm', 'g17', 'p250', 'colt', 'l1a1', 'scarh', 'romero']
      const weaponId = pool[Math.floor(this.rand() * pool.length)]
      const bot: Bot = {
        id: 9000 + i,
        name: `СТОРОЖ_${i + 1}`,
        alive: true,
        hp: 100,
        vestLevel,
        helmetLevel,
        weaponId,
        ammoLeft: 90,
        pos: new THREE.Vector3(spot.x + (this.rand() - 0.5) * 4, floorY + 0.05, spot.z + (this.rand() - 0.5) * 4),
        yaw: this.rand() * Math.PI * 2,
        state: 'roam',
        stateTimer: 0,
        target: null,
        lastSeenPlayer: 0,
        aimTimer: 0,
        burstLeft: 0,
        waypoint: null,
        reactTimer: 0,
        searchT: Math.random() * 0.5,
        mesh: buildBotMesh(vestLevel, helmetLevel, weaponId),
        legsPhase: this.rand() * Math.PI * 2,
        speedNow: 0,
        landingSpot: new THREE.Vector3(spot.x, floorY, spot.z),
        lootTimer: 0,
        kills: 0,
        deathTime: 0,
        flashT: 0,
        fireT: 0,
        flashMesh: null,
        jumpDist: 0,
        doorCheckT: Math.random() * 0.5,
        lastSeenPos: new THREE.Vector3(),
        noLosT: 0,
        healT: 0,
        stepDist: 0,
        swimT: 0,
        shoreT: 0,
        shoreSpot: null,
        blindT: 0,
        grenades: 0,
        grenadeCd: 30,
        failSearch: 0,
        deathFallV: 0,
        drivingVehicle: null,
        tozoneRefD: -1,
        driveStuckT: 0,
        ffVy: 0,
        swimTo: null,
        dryT: 0,
        underground: true,
      }
      const gunObj = bot.mesh.getObjectByName('gun')
      const fl = gunObj?.getObjectByName('flash')
      bot.flashMesh = fl instanceof THREE.Mesh ? fl : null
      bot.mesh.visible = true
      bot.mesh.position.copy(bot.pos)
      bot.mesh.rotation.y = bot.yaw
      this.scene.add(bot.mesh)
      this.bots.push(bot)
    }
  }

  /** v78: комплект солдата (заполняется после загрузки GLB) */
  soldierKit: SoldierKit | null = null
  private soldierSwapped = false
  private disposed = false
  /** снятые с бокс-ботов меши: их геометрии частично ОБЩИЕ с кэшем
   * оружия (weaponProtoCache) — диспозим только в dispose() матча,
   * как раньше делалось всем ботам разом */
  private retiredMeshes: THREE.Group[] = []

  /** v78: пересобрать визуалы всех ботов в анимированных солдат.
   *  Позиция/поворок/видимость/парашют/вспышка — переносятся;
   *  интерфейс bot.mesh не меняется (syncMesh/смерть/наблюдение
   *  продолжают работать без правок) */
  private swapAllToSoldiers() {
    if (this.soldierSwapped) return
    this.soldierSwapped = true
    for (const bot of this.bots) {
      const kit = this.soldierKit
      if (!kit) break
      const old = bot.mesh
      const next = createSoldierVisual(kit, bot.weaponId, this.rand)
      next.position.copy(old.position)
      next.rotation.copy(old.rotation)
      next.visible = old.visible
      // контракт рига: парашют в userData.rig.chute (killBot/syncMesh)
      const chute = buildChute()
      next.add(chute)
      next.userData.rig = { chute }
      this.scene.remove(old)
      this.retiredMeshes.push(old)
      this.scene.add(next)
      bot.mesh = next
      // вспышка на дуле (как при спавне ящик-бота)
      const gunObj = next.getObjectByName('gun')
      const fl = gunObj?.getObjectByName('flash')
      bot.flashMesh = fl instanceof THREE.Mesh ? fl : null
    }
  }

  aliveCount(): number {
    let n = 0
    // v113 «СТОРОЖА» (v158): сторожа подземки — не участники матча,
    // победителя они не задерживают (живут своей войной внизу)
    for (const b of this.bots) if (b.alive && !b.underground) n++
    return n
  }

  // Назначить точки приземления: 60% по городам, 40% поодиночке по острову
  assignDrops(towns: { x: number; z: number; radius: number }[], rand: () => number) {
    // v55 «ПРИЛИВ»: «суша» = выше 2 м И вне воды — дно водохранилища
    // «ТИХОЕ» как раз 2.5 м (выше старого порога!) — без проверки
    // waterSurfaceAt боты целились в середину озера
    const landOk = (x: number, z: number) => terrainHeight(x, z) >= 2 && waterSurfaceAt(x, z) === null
    for (const b of this.bots) {
      if (rand() < 0.6) {
        const t = towns[Math.floor(rand() * towns.length)]
        const ang = rand() * Math.PI * 2
        const off = rand() * t.radius
        let x = t.x + Math.cos(ang) * off
        let z = t.z + Math.sin(ang) * off
        // v14 БАГФИКС «боты ходят по дну»: городская точка не
        // проверялась на сушу — часть ботов приземлялась в воду
        // и «ходила» по дну залива.
        // v25 БАГФИКС «карьер топит ботов»: старая цепочка фолбэков
        // (25% радиуса → центр) упиралась в ЗАТОПЛЕННЫЙ центр карьера
        // «ГЛУБИНЫЙ» (v24, вода на r<50 при радиусе локации 55) — боты
        // падали в озеро. Теперь: несколько случайных проб в городе,
        // затем радиальный поиск суши от центра наружу (для карьера
        // находит берег/уступ, для прибрежных городов — сушу рядом)
        if (!landOk(x, z)) {
          let dry = false
          for (let i = 0; i < 8 && !dry; i++) {
            const a2 = rand() * Math.PI * 2
            const o2 = t.radius * (0.45 + rand() * 0.55)
            x = t.x + Math.cos(a2) * o2
            z = t.z + Math.sin(a2) * o2
            dry = landOk(x, z)
          }
          if (!dry) {
            search: for (let r = 6; r <= 220; r += 6) {
              for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
                const x2 = t.x + Math.cos(a) * r
                const z2 = t.z + Math.sin(a) * r
                if (landOk(x2, z2)) { x = x2; z = z2; break search }
              }
            }
          }
        }
        b.landingSpot.set(x, terrainHeight(x, z), z)
      } else {
        // одиночный дроп в случайной точке суши
        let x = 0, z = 0, tries = 0
        do {
          const ang = rand() * Math.PI * 2
          const off = Math.sqrt(rand()) * 600
          x = Math.cos(ang) * off
          z = Math.sin(ang) * off
          tries++
        } while (!landOk(x, z) && tries < 20)
        // v17 БАГФИКС: после 20 неудачных попыток точка оставалась ВОДЯНОЙ
        // (бот падал в океан и «ходил» по дну) — фолбэк на центр случайного
        // города: суша гарантирована towns-layout «плашками».
        // v25: центр города тоже проверяем на воду (карьер «ГЛУБИНЫЙ» —
        // центр в затопленном котловане): мокро → радиальный поиск суши
        if (!landOk(x, z) && towns.length) {
          const t = towns[Math.floor(rand() * towns.length)]
          x = t.x + (rand() - 0.5) * t.radius * 0.3
          z = t.z + (rand() - 0.5) * t.radius * 0.3
          if (!landOk(x, z)) {
            search: for (let r = 6; r <= 220; r += 6) {
              for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
                const x2 = t.x + Math.cos(a) * r
                const z2 = t.z + Math.sin(a) * r
                if (landOk(x2, z2)) { x = x2; z = z2; break search }
              }
            }
          }
        }
        b.landingSpot.set(x, terrainHeight(x, z), z)
      }
    }
  }

  // Прыжок из самолёта (когда борт ДОГОНЯЕТ точку по трассе) — с задней рампы
  // v62 «РАССЫПКА» БАГФИКС «21 бот в одной точке»: триггер был по
  // ЕВКЛИДОВОЙ дистанции d < jumpDist (85..150 м) — точки ДАЛЬШЕ 150 м
  // СБОКУ от трассы не срабатывали вовсе (кратчайшая дистанция борта
  // до точки = боковое удаление); к t>0.82 все непристроенные
  // вылетали у выхода и перенацеливались на ОДИН nearestDryLand(exit)
  // ±8 м — живая проба v62_probe: 21/29 ботов кучей <25 м, min
  // дистанция 1 м (репорт игрока: «боты примерно 20 спавнятся в одном
  // месте»). Теперь: (1) прыжок по ВДОЛЬ-ТРАССОВОЙ проекции — бот
  // прыгает «над» своей точкой при любом боковом удалении; (2) слишком
  // боковые (>320 м — купол не донесёт) точки подтягиваются к сухой
  // проекции на трассе; (3) аварийный выброс у t>0.82 рассыпается
  // ПОБОТНО (случайный веер 12–67 м от суши — была одна точка на всех)
  jumpIfClose(bot: Bot, planeX: number, planeZ: number, dirX: number, dirZ: number, exit: THREE.Vector3, planeT: number) {
    if (bot.state !== 'inplane') return
    const relX = bot.landingSpot.x - planeX
    const relZ = bot.landingSpot.z - planeZ
    // вдоль трассы: сколько до «над точкой» (вперёд по курсу)
    const s = relX * dirX + relZ * dirZ
    // поперечное удаление точки от линии курса
    const lateral = Math.abs(relX * -dirZ + relZ * dirX)
    if (s < bot.jumpDist || planeT > 0.82) {
      if (planeT > 0.82 && s >= bot.jumpDist) {
        // аварийный выброс у выхода: v57 «десант в море» — суша вместо
        // кромки (хорда через центр, концы в океане); v62 «рассыпка» —
        // каждому боту СВОЙ случайный веер вокруг ближайшей суши
        const dry = this.nearestDryLand(exit.x, exit.z)
        const bx = dry ? dry.x : exit.x, bz = dry ? dry.z : exit.z
        const ang = Math.random() * Math.PI * 2
        const off = 12 + Math.random() * 55
        let nx = bx + Math.cos(ang) * off, nz = bz + Math.sin(ang) * off
        if (terrainHeight(nx, nz) < 2 || waterSurfaceAt(nx, nz) !== null) { nx = bx; nz = bz }
        bot.landingSpot.set(nx, terrainHeight(nx, nz), nz)
      } else if (lateral > 320) {
        // точка слишком сбоку от трассы — купол не донесёт; сажаем
        // к сухой точке у ПРОЕКЦИИ на трассу (бот как раз над ней)
        const projX = planeX + dirX * s
        const projZ = planeZ + dirZ * s
        const dry = this.nearestDryLand(projX, projZ)
        if (dry) {
          const ang = Math.random() * Math.PI * 2
          const off = Math.random() * 40
          let nx = dry.x + Math.cos(ang) * off, nz = dry.z + Math.sin(ang) * off
          if (terrainHeight(nx, nz) < 2 || waterSurfaceAt(nx, nz) !== null) { nx = dry.x; nz = dry.z }
          bot.landingSpot.set(nx, terrainHeight(nx, nz), nz)
        }
      }
      bot.state = 'freefall'
      // вылетаем с рампы с небольшим разбросом по ширине
      bot.pos.set(
        exit.x + (Math.random() - 0.5) * 2.2,
        exit.y + 0.4,
        exit.z + (Math.random() - 0.5) * 2.2,
      )
      bot.mesh.visible = true
      bot.stateTimer = 0
    }
  }

  // ------------------------------------------------------------
  // Обновление
  // ------------------------------------------------------------
  // v57: ближайшая сухая точка от (x,z) в сторону центра острова.
  // Шаг 15 м, лимит 750 м — с кромки (r ≤ 720) до любого берега
  private nearestDryLand(x: number, z: number): { x: number; z: number } | null {
    const d = Math.hypot(x, z) || 1
    const ux = -x / d, uz = -z / d // курс на центр — там суша гарантирована
    for (let r = 0; r <= 750; r += 15) {
      const px = x + ux * r, pz = z + uz * r
      if (waterSurfaceAt(px, pz) === null && terrainHeight(px, pz) > 0.6) return { x: px, z: pz }
    }
    return null
  }

  // v57 БАГФИКС «боты ходят по дну под мостом»: исключение моста в
  // проверках воды срабатывало по ОДНОМУ XZ-пятну (bridgeAt), без
  // высоты: бот, идущий берегом к пролёту, шагал «на мост» — но
  // floorHeight при ногах ниже палубы −0.9 отдаёт ДНО, и бот уходил
  // под палубу ходить по дну через всю бухту (живая трассировка:
  // Прапор «сухой → y −17.16» за 1 с; зонд: в точке входа палуба
  // +5.15, дно −17.16). Мост — «проходим» только если палуба
  // реально достижима с текущей высоты бота (шаг-ап ≤ 1 м)
  // v59 БАГФИКС «боты-статуи на настилах»: правило знало ТОЛЬКО мосты —
  // пирс ГЭС (палуба 7.25 над «ТИХОМ»), баржа-земснаряд карьера,
  // понтонные мостки и ПОЛОСА ГРЕБНЯ плотины (подходный канал
  // объявлялся «водой» по XZ при теле плотины выше) — бот,
  // севший туда парашютом, замерзал навсегда: все подшаги «в воду».
  // Теперь: под ногами есть ТВЁРДАЯ опора выше зеркала (floorHeight
  // с высотой бота) — настил проходим; мосты — прежняя ветка
  private deckReachable(x: number, z: number, y: number): boolean {
    const ws = waterSurfaceAt(x, z)
    if (ws === null) return true
    if (floorHeight(x, z, y + 0.7) > ws + 0.3) return true
    const b = bridgeAt(x, z)
    if (!b) return false
    return bridgeDeckY(b, x, z) - y < 1.0
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    playerAlive: boolean,
    playerDamageFn: (dmg: number, dir: number, attacker: string, weaponId: string, headshot: boolean) => void,
  ) {
    this.playerPos.copy(playerPos)
    this.playerAlive = playerAlive

    // ОПТИМИЗАЦИЯ: дальних ботов не рисуем (туман всё равно скрывает,
    // а вот draw calls и тени экономим). v14: порог привязан к дальности
    // тумана (cullDist задаёт game.ts по качеству); в самолёте/при
    // десанте все рядом.
    const cullDistSq = this.cullDist * this.cullDist
    for (const bot of this.bots) {
      if (!bot.alive) {
        const dx0 = bot.pos.x - playerPos.x
        const dz0 = bot.pos.z - playerPos.z
        // v48: TTL трупов 40 с — раньше «deathTime > 0» всегда истинно
        // и до 29 покойников с castShadow рендерились весь матч
        bot.mesh.visible = performance.now() - bot.deathTime < 40_000
          && dx0 * dx0 + dz0 * dz0 < cullDistSq
        // v272 ПЕРФ (аудит «ПРОКАЧАЙ ИГРУ»): updateDeathAnim гонялся
        // для КАЖДОГО трупа каждый кадр ВЕЧНО — floorHeight на 949
        // считался и для лежащих, у солдат updateSoldierAnim делал
        // root.updateMatrixWorld(true) по скелету; к концу матча —
        // до 29 трупов × полный обход в кадр. Падение конечно:
        // once deathFallV==0 и труп на полу, обновлять нечего.
        // Флаг settled ставится в updateDeathAnim при завершении.
        if (!bot.deathSettled) this.updateDeathAnim(bot, dt)
        continue
      }
      // v19 «ПЕРЕКАТ»: бот за рулём — позицией владеет машина.
      // Проверяем выход: доехал до зоны / машина дымит / застрял —
      // дальше пешком (движение/бой для водителя пропускаем)
      if (bot.drivingVehicle) {
        const v = bot.drivingVehicle
        // v48 БАГФИКС «ИММУНИТЕТ ЗА РУЛЁМ»: ветка водителя делала
        // continue ДО updateGround с уроном зоны — бот в машине
        // пересекал всю ядовитую зону без единого очка HP, тогда
        // как пеший умирал. Яд и в салоне достаёт (кабины без
        // фильтров — грузовики/джипы открыты)
        if (this.zone.outside(bot.pos.x, bot.pos.z)) {
          bot.hp -= this.zone.dps * dt
          if (bot.hp <= 0) { this.killBot(bot, 'СИНЯЯ ЗОНА', 'зона'); continue }
        }
        if (v.destroyed) {
          this.vehicleMgr?.exitBot(v, bot)
        } else {
          const safe = this.zone.safePoint(bot.pos.x, bot.pos.z)
          const d = Math.hypot(safe.x - bot.pos.x, safe.y - bot.pos.z)
          // v55 БАГФИКС «высадка за 140 м до купола»: порог писался под
          // ранние зоны (R 468→281), а в фазах 5–7 (R 42.5/21.3/9.6)
          // бот выпрыгивал за ~115 м ВНЕ круга и бежал через синюю
          // зону 15-17 с (150-400 урона) — гарантированная смерть.
          // Теперь порог ужимается вместе с зоной
          const exitD = Math.max(25, Math.min(140, this.zone.radius + 15))
          // буксовка: копим общее время — 6 с и выходим
          if (Math.abs(v.speed) < 0.6) bot.driveStuckT += dt
          else bot.driveStuckT = 0
          if (d < exitD || v.hp < 30 || bot.driveStuckT > 6) {
            this.vehicleMgr?.exitBot(v, bot)
          } else {
            v.botTarget.set(safe.x, 0, safe.y)
          }
        }
        bot.mesh.visible = false
        continue
      }
      const dx = bot.pos.x - playerPos.x
      const dz = bot.pos.z - playerPos.z
      const near = bot.state === 'inplane' || dx * dx + dz * dz < cullDistSq
      bot.mesh.visible = near
      // v251 TIME SLICING: дальше 400 м ИИ-тик раз в 1 с с двойным dt —
      // глазом не видно (туман), логика зоны/маршрута сохранена крупными
      // шагами. Ближний бой (< 400 м) — каждый кадр как раньше.
      let bdt = dt
      {
        const d2 = dx * dx + dz * dz
        if (d2 > 160_000) {
          bot.__aiSleep = (bot.__aiSleep ?? 0) - dt
          if (bot.__aiSleep > 0) { this.syncMesh(bot, 0); continue }
          // v272 БАГФИКС (аудит «ПРОКАЧАЙ ИГРУ»): после сна бот получал
          // dt*2 с кэпом 0.1 (факт. 0.033 с) — жил 1/30 реального времени:
          // урон зоны угасал в ~30 раз медленнее, полз к зоне 0.2 м/с,
          // матч тянулся, aliveCount врал. Теперь проснувшийся тик
          // отрабатывает накопленную секунду ЦЕЛИКОМ (кэп 1.15 против
          // интегрирования при лагах) — дальние боты живут в реальном
          // темпе, просто с редкими крупными шагами (в тумане не видно).
          bdt = Math.min(1 + dt, 1.15)
          bot.__aiSleep = 1
        }
      }
      switch (bot.state) {
        case 'inplane': {
          // бот сидит/стоит в грузовом отсеке самолёта
          if (this.inPlanePose) {
            const p = this.inPlanePose(bot)
            bot.pos.copy(p.pos)
            bot.yaw = p.yaw
            bot.mesh.visible = true
          }
          break
        }
        case 'freefall': this.updateFreefall(bot, bdt); break
        case 'parachute': this.updateParachute(bot, bdt); break
        default: this.updateGround(bot, bdt, playerDamageFn); break
      }
      this.syncMesh(bot, bdt)
    }
  }

  private updateDeathAnim(bot: Bot, dt: number) {
    // v16 БАГФИКС «трупы висят в воздухе»: убитый в свободном
    // падении/на парашюте замирал НА ВЫСОТЕ (позицию мёртвые не
    // обновляют) — над картой висели «плавающие» тела. Теперь
    // труп падает с гравитацией до опоры (палуба/рельеф)
    // v51 БАГФИКС «труп сквозь крышу»: живые боты с v49 ходят по
    // floorHeight (крыши/перекрытия), а смерть считала groundHeight
    // (рельеф+мосты) — убитый на крыше/этаже опускался СКВОЗЬ плиту
    // на землю. Лут при этом спавнился по bot.pos в момент смерти —
    // наверху. Опора теперь та же, что у живых
    const floorY = floorHeight(bot.pos.x, bot.pos.z, bot.pos.y)
    // v272 ПЕРФ: труп уже на земле и лежит — выходим сразу, не
    // гоняем floorHeight/скелет каждый кадр (см. вызов с флагом
    // deathSettled); «вращение до упора» ниже завершится само.
    if (bot.deathSettled) return
    const soldierAnim = bot.mesh.userData.soldier as SoldierAnim | undefined
    if (soldierAnim) updateSoldierAnim(bot, soldierAnim, dt)
    if (bot.pos.y > floorY + 0.02) {
      bot.deathFallV -= 16 * dt
      bot.pos.y = Math.max(floorY, bot.pos.y + bot.deathFallV * dt)
      // мёртвым syncMesh не зовётся — двигаем меш вручную
      bot.mesh.position.copy(bot.pos)
      // лёгкий крен при падении (только ящик-боты)
      if (!soldierAnim) {
        bot.mesh.rotation.x = Math.max(-Math.PI / 2, bot.mesh.rotation.x - dt * 1.2)
      }
      return
    }
    bot.deathFallV = 0
    // v272: труп дошёл до опоры и докатился — фиксируем settled
    if (!soldierAnim && bot.mesh.rotation.x > -Math.PI / 2) {
      bot.mesh.rotation.x = Math.max(-Math.PI / 2, bot.mesh.rotation.x - dt * 3)
    } else {
      // солдат: клип Rifle_Death конечен, но у него нет признака
      // завершённости — даём 3 с на проигрыш позы, дальше не гоняем
      bot.deathAnimT = (bot.deathAnimT ?? 0) + dt
      if (bot.deathAnimT > 3) bot.deathSettled = true
    }
    if (!soldierAnim) bot.deathSettled = true
  }

  private updateFreefall(bot: Bot, dt: number) {
    const dx = bot.landingSpot.x - bot.pos.x
    const dz = bot.landingSpot.z - bot.pos.z
    const d = Math.hypot(dx, dz)
    const speed = 38
    if (d > 1) {
      const move = Math.min(d, speed * dt)
      bot.pos.x += dx / d * move
      bot.pos.z += dz / d * move
      bot.yaw = Math.atan2(dx, dz)
    }
    // v58 «ДЕСАНТ»: разгон падения 0→52 м/с за ~1.7 с (раньше —
    // мгновенные 52 с первой секунды) + раскрытие по ПЕРЕКРЫТИЯМ
    // (floorHeight): над крышами купол открывался поздно
    bot.ffVy = Math.min(52, bot.ffVy + 30 * dt)
    bot.pos.y -= bot.ffVy * dt
    // v10: приземление и на палубу моста; v12 — с учётом высоты бота
    // v58: floorHeight вместо groundHeight — и крыши считают опорой
    const groundY = floorHeight(bot.pos.x, bot.pos.z, bot.pos.y)
    if (bot.pos.y < groundY + 100) {
      bot.state = 'parachute'
      bot.stateTimer = 0
    }
  }

  private updateParachute(bot: Bot, dt: number) {
    const dx = bot.landingSpot.x - bot.pos.x
    const dz = bot.landingSpot.z - bot.pos.z
    const d = Math.hypot(dx, dz)
    // v55 БАГФИКС «парашютист на дне»: floorHeight над водой — ДНО
    // (−3..−8 у моря, 2.5 у «ТИХОГО»): бот миновал зеркало, «приземлялся»
    // на дне и приклеивался навсегда (moveTowards не шагает в воду) —
    // числился живым, давил aliveCount. У игрока приводнение с v49 —
    // теперь и у бота: держим поверхность и ГРЁБЁМ к точке (на суше)
    const wsB = waterSurfaceAt(bot.pos.x, bot.pos.z)
    if (wsB !== null && bot.pos.y <= wsB + 0.05) {
      // v59 БАГФИКС «бот плывёт под куполом»: приводнившийся десантник
      // оставался в состоянии 'parachute' — весь заплыв (до 60 с) над
      // ним висел полный купол (syncMesh), AI молчал, стрелять он не
      // мог. Как в реале: отцепили купол и плывём — штатный аварийный
      // выход из воды (v57) подхватывает греблю к берегу
      bot.pos.y = Math.max(terrainHeight(bot.pos.x, bot.pos.z), wsB - 1.25)
      bot.state = 'roam'
      bot.stateTimer = 12 + Math.random() * 20
      bot.waypoint = null
      bot.swimT = 0
      bot.shoreT = 0
      bot.shoreSpot = this.nearestDryLand(bot.pos.x, bot.pos.z)
      return
    }
    if (d > 1) {
      const move = Math.min(d, 7 * dt)
      bot.pos.x += dx / d * move
      bot.pos.z += dz / d * move
      bot.yaw = Math.atan2(dx, dz)
    }
    // v58 «ДЕСАНТ»: первые 0.9 с под куполом — НАПОЛНЕНИЕ: скорость
    // плавно падает с входной (52) до 6.5 м/с (у игрока то же самое,
    // только с рывком и звуком). Раньше бот замедлялся мгновенно
    bot.stateTimer += dt
    const vy = bot.stateTimer < 0.9
      ? 6.5 + (52 - 6.5) * Math.max(0, 1 - bot.stateTimer / 0.9)
      : 6.5
    bot.pos.y -= vy * dt
    // v10: приземление и на палубу моста; v12 — с учётом высоты бота
    // v49 БАГФИКС «боты проваливаются сквозь крыши»: посадка бота
    // считалась по groundHeight (террен + мосты) — дом под траекторией
    // не считался препятствием: парашютист проходил СКВОЗЬ крышу
    // и материализовался на первом этаже (у игрока с v11 floorHeight).
    // Теперь и боты садятся на перекрытия/крыши
    const groundY = floorHeight(bot.pos.x, bot.pos.z, bot.pos.y)
    if (bot.pos.y <= groundY) {
      bot.pos.y = groundY
      bot.state = 'loot'
      bot.stateTimer = 20 + Math.random() * 30 // «лутает» без агрессии
      bot.waypoint = null
      bot.swimT = 0
    }
  }

  private updateGround(
    bot: Bot,
    dt: number,
    playerDamageFn: (dmg: number, dir: number, attacker: string, weaponId: string, headshot: boolean) => void,
  ) {
    // --- v15 БАГФИКС: урон от зоны — ДО ветки ослепления (раньше
    // «зажмуренный» бот до 5 с был НЕУЯЗВИМ для синей зоны, хотя
    // стоял за кругом; лечение и так идёт после — порядок честный) ---
    // v113 «СТОРОЖА» (v158): подземка — вне войны зон, сторожа
    // не травятся синевой (в опубликованной версии так же)
    if (!bot.underground && this.zone.outside(bot.pos.x, bot.pos.z)) {
      bot.hp -= this.zone.dps * dt
      if (bot.hp <= 0) { this.killBot(bot, 'СИНЯЯ ЗОНА', 'зона'); return }
    }

    // v57 БАГФИКС «бот стоит на дне»: наземный бот оказался в глубокой
    // воде (выпал из машины у берега, взрыв/наезд отбросил, зашёл под
    // мост до фикса deckReachable) — прежде он просто «стоял на дне»
    // в своём состоянии: цель недостижима (шаги в воду блокированы),
    // бот толпился под водой живым и бессмысленным. Теперь — аварийный
    // выход: держим поверхность и ГРЁБЁМ к ближайшему берегу (как
    // десант v55), 60 с на спасение, иначе «ВОДА → …» в фид. Вышел
    // на сушу — ветка перестаёт срабатывать, обычная жизнь продолжается
    {
      const wsG = waterSurfaceAt(bot.pos.x, bot.pos.z)
      if (wsG !== null && wsG - bot.pos.y > 0.5) {
        bot.pos.y = Math.max(terrainHeight(bot.pos.x, bot.pos.z), wsG - 1.25)
        bot.swimT += dt
        if (bot.swimT > 60) { this.killBot(bot, 'ВОДА', 'вода'); return }
        bot.dryT = 0
        bot.shoreT -= dt
        // v59 «ЗАПЛЫВ»: если бот САМ полез в воду (цель за бухтой/
        // «ТИХОМ») — гребём к ЦЕЛИ, а не назад на родной берег;
        // цели нет (упал/выбросило) — прежний курс к ближайшей суше
        const goal = bot.swimTo ?? bot.shoreSpot
        if (bot.swimTo && !bot.shoreSpot) {
          bot.shoreSpot = this.nearestDryLand(bot.pos.x, bot.pos.z)
        }
        if (bot.shoreT <= 0) {
          bot.shoreT = 2 // пересчёт курса раз в 2 с — берега изломаны
          if (!bot.swimTo) bot.shoreSpot = this.nearestDryLand(bot.pos.x, bot.pos.z)
        }
        if (goal) {
          const dx = goal.x - bot.pos.x, dz = goal.z - bot.pos.z
          const d = Math.hypot(dx, dz)
          if (d > 1) {
            const move = Math.min(d, 3.2 * dt)
            bot.pos.x += dx / d * move
            bot.pos.z += dz / d * move
            bot.yaw = Math.atan2(dx, dz)
            bot.speedNow = 3.2
          }
        }
        return
      }
      // v59: на сухе — копим dryT; 2 с подряд без воды = заплыв
      // завершён (дошёл/передумал) — разрешаем обычную логику,
      // новые «мокрые» шаги снова блокируются
      if (bot.swimTo !== null) {
        bot.dryT += dt
        if (bot.dryT > 2) { bot.swimTo = null; bot.swimT = 0 }
      }
      if (bot.swimT > 0) bot.swimT = 0 // на суше — таймер сброшен
    }

    // v13 «ЗАРЯ»: ослеплённый бот «жмурится» — не воюет и мечется
    if (bot.blindT > 0) {
      bot.blindT -= dt
      bot.speedNow = 0
      // крутится на месте, «трёт глаза»
      bot.yaw += dt * 1.6 * (bot.legsPhase > 3 ? 1 : -1)
      if (bot.blindT <= 0) {
        // отошёл — цель потеряна, идём проверять последнюю точку
        bot.target = null
        if (bot.state === 'combat') { bot.state = 'roam'; bot.stateTimer = 10 }
      }
      return
    }
    bot.grenadeCd -= dt
    // боты сами открывают двери на пути
    bot.doorCheckT -= dt
    if (bot.doorCheckT <= 0) {
      bot.doorCheckT = 0.45
      autoOpenDoorsNear(bot.pos.x, bot.pos.z, 2.6)
    }

    // --- лечение: раненый бот перевязывается, если его не атакуют ---
    if (bot.healT > 0) {
      bot.healT -= dt
      bot.speedNow = 0
      if (bot.healT <= 0) bot.hp = Math.min(100, bot.hp + 45)
      return // во время перевязки бот пассивен и стоит на месте
    }
    // v51 БАГФИКС «перевязка в яде»: у старта лечения не было запрета
    // «вне зоны» — догнанный ядом раненый беженец (target null, не combat)
    // с вероятностью ~20%/с ОСТАНАВЛИВАЛСЯ на 3.5 с прямо в ядре зоны
    // (return выше глушил свитч состояний — к зоне он не бежал) и
    // гарантированно умирал. То же — в красной зоне под барражем.
    // Перевязываться можно только В БЕЗОПАСНОСТИ (в круге и вне красной)
    if (bot.hp < 45 && bot.target === null && bot.state !== 'combat'
      && !this.zone.outside(bot.pos.x, bot.pos.z)
      && !(this.zone.redActive && this.zone.inRed(bot.pos.x, bot.pos.z))
      && Math.random() < dt * 0.22) {
      bot.healT = 3.5
      return
    }

    // --- стрельба по игроку и другим ботам (стаггер) ---
    bot.aimTimer -= dt
    bot.reactTimer -= dt
    // v14 БАГФИКС «вечная погоня»: таймер потери линии огня рос
    // только в моменты ПОПЫТОК выстрела (реже реального времени —
    // паузы между очередями не считались). Теперь — реальным временем
    if (bot.target !== null) bot.noLosT += dt
    this.combatLogic(bot, dt, playerDamageFn)

    // --- смена состояний ---
    bot.stateTimer -= dt

    // вне зоны — беги в зону с приоритетом
    if (this.zone.outside(bot.pos.x, bot.pos.z)) {
      // v49: таймер — только на ПЕРЕХОДЕ в tozone (раньше оставался
      // ≤0 от прошлого состояния — детектор застревания срабатывал
      // мгновенно у каждого вышедшего из зоны)
      if (bot.state !== 'tozone') {
        bot.state = 'tozone'
        bot.stateTimer = 18
        bot.tozoneRefD = -1
      }
    }
    // v18 «БАРРАЖ»: сирена красной зоны — боты БЕГАТ из круга
    // обстрела (приоритет ниже синей зоны и боя: под огнём всё
    // равно отстреливаются). До v18 стояли на месте и гибли под
    // бомбами — «нечестные» смерти без шанса
    else if (this.zone.redActive && this.zone.inRed(bot.pos.x, bot.pos.z)
      && bot.state !== 'combat' && bot.state !== 'tozone' && bot.state !== 'redflee') {
      bot.state = 'redflee'
    }

    switch (bot.state) {
      case 'loot': {
        if (bot.stateTimer <= 0) {
          bot.state = Math.random() < 0.35 ? 'camp' : 'roam'
          bot.stateTimer = 10 + Math.random() * 25
          bot.waypoint = this.pickWaypoint(bot)
        }
        break
      }
      case 'roam': {
        this.moveTowards(bot, bot.waypoint, dt, 5.8)
        if (!bot.waypoint || bot.pos.distanceTo(bot.waypoint) < 4 || bot.stateTimer <= 0) {
          // после роама — иногда к центру зоны
          if (Math.random() < 0.4) { bot.state = 'tozone'; bot.stateTimer = 20 }
          else { bot.waypoint = this.pickWaypoint(bot); bot.stateTimer = 10 + Math.random() * 25 }
        }
        break
      }
      case 'camp': {
        // сидит на месте, крутится
        bot.yaw += dt * 0.4 * (Math.sin(bot.legsPhase) > 0 ? 1 : -1)
        if (bot.stateTimer <= 0) { bot.state = 'roam'; bot.stateTimer = 20; bot.waypoint = this.pickWaypoint(bot) }
        break
      }
      case 'tozone': {
        // v19 «ПЕРЕКАТ»: до зоны далеко (>220 м) и рядом стоит машина —
        // за руль! Максимум 3 бота-водителя, не в первой фазе (пусть
        // сначала все разбредутся по луту). Дальше — обычная логика
        if (this.vehicleMgr && this.zone.phaseIndex >= 1
          && this.vehicleMgr.botDriverCount() < 3
          && Math.hypot(bot.pos.x - this.zone.center.x, bot.pos.z - this.zone.center.y) > 220) {
          // v55 БАГФИКС «телепорт за руль»: enterBot с дистанции 26 м
          // мгновенно растворял фигуру бота (mesh.visible=false) — на
          // глазах игрока «человек исчезает в 20 м от машины». Теперь:
          // далеко — идём к машине пешком (обход препятствий/воды —
          // обычным moveTowards), садимся только вплотную (<6 м)
          const v = this.vehicleMgr.freeVehicleNear(bot.pos.x, bot.pos.z, 26)
          if (v) {
            const dV = Math.hypot(v.pos.x - bot.pos.x, v.pos.z - bot.pos.z)
            if (dV < 6 && this.vehicleMgr.enterBot(v, bot)) {
              bot.drivingVehicle = v
              bot.driveStuckT = 0
              bot.target = null
              break
            }
            this.moveTowards(bot, new THREE.Vector3(v.pos.x, 0, v.pos.z), dt, 7.2)
            break
          }
        }
        const safe = this.zone.safePoint(bot.pos.x, bot.pos.z)
        // v49 БАГФИКС «вечное к зоне»: у tozone не было ни тайм-аута,
        // ни детектора застревания — прямой путь, перекрытый длинной
        // стеной/бухтой, бот «протирал» до смерти в зоне (у водителей
        // был driveStuckT, у пеших — ничего). Теперь: раз в окно —
        // сверка прогресса к safePoint; меньше 4 м за окно → «крюк»
        // через боковую обходную точку, из неё — снова напрямую
        let tx = safe.x, tz = safe.y
        if (bot.waypoint) {
          // идём обходным «крюком»
          tx = bot.waypoint.x; tz = bot.waypoint.z
          if (bot.pos.distanceTo(bot.waypoint) < 4 || bot.stateTimer <= 0) {
            bot.waypoint = null
            bot.stateTimer = 18
            bot.tozoneRefD = -1
          }
        } else if (bot.stateTimer <= 0) {
          const dSafe = Math.hypot(safe.x - bot.pos.x, safe.y - bot.pos.z)
          const progressed = bot.tozoneRefD < 0 || bot.tozoneRefD - dSafe > 4
          if (!progressed) {
            // боковая точка: 26 м к зоне + 30 м вбок (сторона случайна)
            const sx = safe.x - bot.pos.x, sz = safe.y - bot.pos.z
            const sl = Math.hypot(sx, sz) || 1
            const side = Math.random() < 0.5 ? 1 : -1
            let wx = bot.pos.x + sx / sl * 26 - sz / sl * side * 30
            let wz = bot.pos.z + sz / sl * 26 + sx / sl * side * 30
            let bothWet = false
            if (terrainHeight(wx, wz) < 1.5 || waterSurfaceAt(wx, wz) !== null) {
              // тот бок — вода: пробуем противоположный
              wx = bot.pos.x + sx / sl * 26 + sz / sl * side * 30
              wz = bot.pos.z + sz / sl * 26 - sx / sl * side * 30
              if (terrainHeight(wx, wz) < 1.5 || waterSurfaceAt(wx, wz) !== null) {
                // v59 БАГФИКС «робинзоны»: ОБЕ стороны мокрые (залив/
                // «ТИХОЕ» между ботом и зоной) — раньше фолбэк ставил
                // прямую цель ПОВЕРХ воды, и бот до смерти наматывал
                // 9-метровый пляж под ядом. Теперь при далёкой цели —
                // ЗАПЛЫВ: полезаем в воду и гребём напрямую (60 с
                // бюджета, дальше — честное «ВОДА → …»); близко —
                // идём вдоль берега как раньше
                bothWet = true
                if (dSafe > 60) {
                  bot.swimTo = new THREE.Vector3(safe.x, 0, safe.y)
                  bot.swimT = 0
                  bot.dryT = 0
                  bot.stateTimer = 25
                  bot.waypoint = null
                  tx = safe.x; tz = safe.y
                } else {
                  wx = safe.x; wz = safe.y
                }
              }
            }
            if (!bothWet || dSafe <= 60) {
              // v272: y = рельеф (было 0 — «прибытие» было недостижимо,
              // см. фикс alertFromShot)
              bot.waypoint = new THREE.Vector3(wx, terrainHeight(wx, wz), wz)
              bot.stateTimer = 9
              tx = wx; tz = wz
            }
          } else {
            bot.stateTimer = 12
          }
          bot.tozoneRefD = Math.hypot(safe.x - bot.pos.x, safe.y - bot.pos.z)
        }
        // v272: движение к точке — тоже с высотой рельефа (y=0
        // ломало проверку прибытия и y-компонент дистанции)
        this.moveTowards(bot, _wpTmp.set(tx, terrainHeight(tx, tz), tz), dt, 7.2)
        if (!this.zone.outside(bot.pos.x, bot.pos.z) && Math.hypot(safe.x - bot.pos.x, safe.y - bot.pos.z) < 12) {
          bot.state = Math.random() < 0.4 ? 'camp' : 'roam'
          bot.stateTimer = 12 + Math.random() * 20
          bot.waypoint = this.pickWaypoint(bot)
          bot.tozoneRefD = -1
        }
        break
      }
      case 'redflee': {
        // v18 «БАРРАЖ»: прочь из круга по лучу от центра — на 15 м
        // за границу (запас на разлёт осколков)
        const dx = bot.pos.x - this.zone.redCenter.x
        const dz = bot.pos.z - this.zone.redCenter.y
        const d = Math.max(0.001, Math.hypot(dx, dz))
        // v59 БАГФИКС «redflee в океан»: точка побега была чистой
        // геометрией — у берега «наружу» означало В ВОДУ, и бот стоял
        // статуей все 20 с под снарядами (11 урона/80 м). Крутим
        // вектор побега по 45°, пока не найдём СУХУЮ точку за кругом
        let wx = this.zone.redCenter.x + dx / d * (this.zone.redRadius + 15)
        let wz = this.zone.redCenter.y + dz / d * (this.zone.redRadius + 15)
        for (let k = 1; k < 8; k++) {
          if (waterSurfaceAt(wx, wz) === null && terrainHeight(wx, wz) > 0.6) break
          const a = Math.atan2(dz, dx) + k * Math.PI / 4 * (k % 2 ? 1 : -1)
          wx = this.zone.redCenter.x + Math.cos(a) * (this.zone.redRadius + 15)
          wz = this.zone.redCenter.y + Math.sin(a) * (this.zone.redRadius + 15)
        }
        const wp = new THREE.Vector3(wx, 0, wz)
        this.moveTowards(bot, wp, dt, 7.0)
        if (!this.zone.redActive || !this.zone.inRed(bot.pos.x, bot.pos.z)) {
          bot.state = Math.random() < 0.3 ? 'camp' : 'roam'
          bot.stateTimer = 12 + Math.random() * 15
          bot.waypoint = this.pickWaypoint(bot)
        }
        break
      }
      case 'combat': {
        // движение в бою: страф + приближение
        this.combatMove(bot, dt)
        if (bot.stateTimer <= 0) { bot.state = 'roam'; bot.stateTimer = 15; bot.waypoint = this.pickWaypoint(bot); bot.target = null }
        break
      }
      default: break
    }
  }

  private pickWaypoint(bot: Bot): THREE.Vector3 {
    // v189: подземки нет — ветка underground мертва (ботов под землёй
    // не спавним), оставлена защита на случай старых сейвов
    if (bot.underground) {
      return new THREE.Vector3(bot.pos.x, bot.pos.y, bot.pos.z)
    }
    // точка в зоне
    const ang = Math.random() * Math.PI * 2
    const r = Math.sqrt(Math.random()) * this.zone.radius * 0.8
    let x = this.zone.center.x + Math.cos(ang) * r
    let z = this.zone.center.y + Math.sin(ang) * r
    // не в воде (v56: и в «ТИХОМ» — дно чаши +2.5 проходило
    // морской порог 1.5, roam-боты столбили берег озера попусту)
    if (terrainHeight(x, z) < 1.5 || waterSurfaceAt(x, z) !== null) {
      x = this.zone.center.x + Math.cos(ang) * this.zone.radius * 0.4
      z = this.zone.center.y + Math.sin(ang) * this.zone.radius * 0.4
    }
    return new THREE.Vector3(x, terrainHeight(x, z), z)
  }

  private moveTowards(bot: Bot, wp: THREE.Vector3 | null, dt: number, speed: number) {
    if (!wp) return
    const dx = wp.x - bot.pos.x, dz = wp.z - bot.pos.z
    const d = Math.hypot(dx, dz)
    if (d < 0.5) return
    const dist = Math.min(d, speed * dt)
    // подтакты + выталкивание из стен (боты тоже не проходят сквозь здания)
    const steps = Math.max(1, Math.min(12, Math.ceil(dist / 0.3)))
    for (let s = 0; s < steps; s++) {
      let tx = bot.pos.x + dx / d * dist / steps
      let tz = bot.pos.z + dz / d * dist / steps
      // v10: по мосту можно идти (палуба над водой), воду обходим берегом
      // v55: вода — и озеро «ТИХОЕ» (дно чаши 2.5 проходило старый
      // порог <0.3: боты «шли по дну» под зеркалом 6.5)
      // v57: исключение моста — только при ДОСТИЖИМОЙ палубе (см.
      // deckReachable): иначе бот под пролётом шагал «на мост» в воду
      // v59 «ЗАПЛЫВ»: назначенный заплыв — мокрые подшаги РАЗРЕШЕНЫ
      // (бот специально лезет в воду к цели за бухтой/«ТИХОМ»)
      if (waterSurfaceAt(tx, tz) !== null && !this.deckReachable(tx, tz, bot.pos.y)
        && bot.swimTo === null) {
        // прём вдоль берега
        // v49 БАГФИКС «однобокий обход воды»: шаг ВСЕГДА был в +90° от
        // курса — у круглых водоёмов/затопленного карьера бот кружил
        // по одному и тому же берегу до смерти в зоне. Пробуем ОБЕ
        // стороны; если обе «мокрые» — подшаг пропускаем (стоим)
        const base = Math.atan2(dz, dx)
        let perp = base + Math.PI / 2
        let px = bot.pos.x + Math.cos(perp) * dist / steps
        let pz = bot.pos.z + Math.sin(perp) * dist / steps
        if (waterSurfaceAt(px, pz) !== null && !this.deckReachable(px, pz, bot.pos.y)) {
          perp = base - Math.PI / 2
          px = bot.pos.x + Math.cos(perp) * dist / steps
          pz = bot.pos.z + Math.sin(perp) * dist / steps
          if (waterSurfaceAt(px, pz) !== null && !this.deckReachable(px, pz, bot.pos.y)) continue
        }
        tx = px
        tz = pz
      }
      // v189: подземки нет — проверка полов подземки убрана
      bot.pos.x = tx
      bot.pos.z = tz
      resolveCollisions(bot.pos, 0.33, 1.8, bot.pos.y)
    }
    // v12: высота — с учётом текущей высоты бота (под мостом
    // бот остаётся на берегу, а не «выпрыгивает» на палубу).
    // v14 БАГФИКС: floorHeight вместо groundHeight — боты теперь
    // ЗАХОДЯТ НА лестницы и стоят на перекрытиях/крышах ящиков,
    // а не «врастают» в них
    // v59 БАГФИКС «боты-скелептики»: у ботов НЕ БЫЛО урона от
    // падения — с боевой площадки ВЫШКИ (24 м) они сходили
    // мгновенным «прыжком» без последствий, а стенки карьера
    // «взбирали» вертикально. Теперь обрыв >7 м за кадр = урон
    // (как у игрока, мягче: −3.5 HP/м); смертельный — «ПАДЕНИЕ»
    {
      const prevY = bot.pos.y
      bot.pos.y = floorHeight(bot.pos.x, bot.pos.z, bot.pos.y)
      const dropY = prevY - bot.pos.y
      if (dropY > 7) {
        bot.hp -= (dropY - 7) * 3.5
        if (bot.hp <= 0) { this.killBot(bot, 'ПАДЕНИЕ', 'падение'); return }
      }
    }
    bot.yaw = Math.atan2(dx, dz)
    bot.speedNow = speed
    bot.legsPhase += dt * speed * 1.8
    // шаги слышны игроку, если бот рядом
    bot.stepDist += dist
    if (bot.stepDist > 2.3) {
      bot.stepDist = 0
      const d = bot.pos.distanceTo(this.playerPos)
      if (d < 32) this.audio.footstepFar(d, this.soundDir(bot))
    }
  }

  private combatMove(bot: Bot, dt: number) {
    // идём к последней замеченной точке цели — сквозь стены не «читерим»
    const live = this.targetPos(bot)
    const targetPos = bot.lastSeenPos.lengthSq() > 0.01 ? bot.lastSeenPos : live
    if (!targetPos) { bot.state = 'roam'; return }
    const dx = targetPos.x - bot.pos.x
    const dz = targetPos.z - bot.pos.z
    const d = Math.hypot(dx, dz)
    bot.yaw = Math.atan2(dx, dz)
    const w = WEAPONS[bot.weaponId]
    const ideal = w?.cls === 'sniper' ? 90 : w?.cls === 'shotgun' ? 12 : 35
    let mvx = 0, mvz = 0
    if (d > ideal + 10) { mvx = dx / d; mvz = dz / d }
    else if (d < ideal - 10) { mvx = -dx / d; mvz = -dz / d }
    // страф
    const st = Math.sin(bot.legsPhase * 2) * 0.7
    const strafx = -dz / d * st, strafz = dx / d * st
    const speed = 4.8
    let tx = bot.pos.x + (mvx + strafx) * speed * dt
    let tz = bot.pos.z + (mvz + strafz) * speed * dt
    // v10: на мосту воюем свободно (палуба), воду не заходим.
    // v56 БАГФИКС «бот воюет со дна «ТИХОГО»»: порог был
    // террен-порогом (дно 0.3) — дно озера +2.5 его ПРОХОДИЛО:
    // страфящий бот шаг за шагом заходил в чашу, опускался на ложе
    // (floorHeight) и расстреливал игрока ИЗ-ПОД зеркала воды.
    // Теперь — вода ЛЮБОГО уровня табу (мосты — как были;
    // v57: только с ДОСТИЖИМОЙ палубой — см. deckReachable)
    if ((waterSurfaceAt(tx, tz) === null && terrainHeight(tx, tz) > 0.3) || this.deckReachable(tx, tz, bot.pos.y)) {
      bot.pos.x = tx; bot.pos.z = tz
      resolveCollisions(bot.pos, 0.33, 1.8, bot.pos.y)
    }
    // v12: высота — с учётом текущей высоты бота (как в moveTowards);
    // v14: floorHeight — боты поднимаются по лестницам/на перекрытия
    // v59: урон от обрыва — симметрично moveTowards (см. там)
    {
      const prevY = bot.pos.y
      bot.pos.y = floorHeight(bot.pos.x, bot.pos.z, bot.pos.y)
      const dropY = prevY - bot.pos.y
      if (dropY > 7) {
        bot.hp -= (dropY - 7) * 3.5
        if (bot.hp <= 0) { this.killBot(bot, 'ПАДЕНИЕ', 'падение'); return }
      }
    }
    bot.speedNow = speed
    bot.legsPhase += dt * 5
    // шаги в бою тоже слышны
    bot.stepDist += speed * dt
    if (bot.stepDist > 2.3) {
      bot.stepDist = 0
      const d = bot.pos.distanceTo(this.playerPos)
      if (d < 32) this.audio.footstepFar(d, this.soundDir(bot))
    }
  }

  private targetPos(bot: Bot): THREE.Vector3 | null {
    if (bot.target === 'player') return this.playerAlive ? this.playerPos : null
    if (bot.target === null) return null
    const t = this.bots[bot.target]
    return t?.alive ? t.pos : null
  }

  // ------------------------------------------------------------
  // Боевая логика: обнаружение и стрельба
  // ------------------------------------------------------------
  /** v14: высота глаз игрока по стойке (раньше всегда 1.5 м —
   * лежащего за низким забором боты «видели» сквозь укрытие) */
  private playerEyeH(): number {
    return this.playerStance === 'prone' ? 0.45 : this.playerStance === 'kneel' ? 0.8 : this.playerStance === 'crouch' ? 0.95 : 1.5
  }

  private combatLogic(
    bot: Bot,
    dt: number,
    playerDamageFn: (dmg: number, dir: number, attacker: string, weaponId: string, headshot: boolean) => void,
  ) {
    // v59: глаз бота — в переиспользуемом scratch-векторе (раньше
    // НОВЫЙ Vector3 на каждого живого бота каждый кадр — сотни
    // аллокаций/с в жарких перестрелках; глаз никем не удерживается)
    const eyeBot = _eyeBot.set(bot.pos.x, bot.pos.y + 1.7, bot.pos.z)

    // во время лутания боты не воюют (темп матча)
    if (bot.state === 'loot') return

    // поиск цели (с кулдауном — дорогое LOS); ослеплённый не видит никого
    bot.searchT -= dt
    if (bot.blindT <= 0 && bot.searchT <= 0 && (bot.target === null || bot.reactTimer <= -2)) {
      bot.searchT = 0.55 + Math.random() * 0.5
      let bestD = 999999
      let bestTarget: number | 'player' | null = null
      // v14 «СНАЙПЕРЫ»: дальность обнаружения зависит от класса
      // оружия — бот с КАР-98 замечает игрока с 340 м (и точнее
      // на дистанции), с СКС — с 240 м, остальные — 160 м
      // v15: в тумане всё это — × detectMul (0.45): снайпер видит
      // лишь со 153 м, обычный бот — с 72 м
      const wSelf = WEAPONS[bot.weaponId]
      const detectR = (wSelf?.cls === 'sniper' ? 340 : wSelf?.cls === 'dmr' ? 240 : 160) * this.detectMul
      // игрок (лёжа/сидя замечают дальше не так быстро;
      // v33: включённый фонарик в темноте — ДАЛЬШЕ заметен)
      if (this.playerAlive) {
        const stanceMul = (this.playerStance === 'prone' ? 0.55 : this.playerStance === 'kneel' ? 0.7 : this.playerStance === 'crouch' ? 0.8 : 1) * this.playerVisMul
        const d = eyeBot.distanceTo(this.playerPos)
        if (d < detectR * stanceMul) {
          const eyePlayer = new THREE.Vector3(this.playerPos.x, this.playerPos.y + this.playerEyeH(), this.playerPos.z)
          if (this.los(eyeBot, eyePlayer)) { bestD = d; bestTarget = 'player' }
        }
      }
      // другие боты (ближайшие кандидаты, меньший радиус — темп матча)
      for (const other of this.bots) {
        if (!other.alive || other.id === bot.id) continue
        if (other.state === 'inplane' || other.state === 'freefall' || other.state === 'parachute') continue
        const d = eyeBot.distanceTo(other.pos)
        if (d < bestD && d < 55) {
          if (this.los(eyeBot, new THREE.Vector3(other.pos.x, other.pos.y + 1.4, other.pos.z))) {
            bestD = d; bestTarget = other.id
          }
        }
      }
      if (bestTarget !== null) {
        bot.failSearch = 0
        if (bot.target !== bestTarget) {
          bot.reactTimer = this.difficulty.reaction * (0.6 + Math.random() * 0.8)
          // v48 БАГФИКС «НАСЛЕДОВАННАЯ ПОТЕРЯ»: noLosT копился по МЁРТВОЙ
          // цели (пока reactTimer не дошёл), и при захвате НОВОЙ цели за
          // укрытием условие noLosT > 3.5 уже было выполнено — бот сразу
          // бросал бой вместо 3.5-секундной осады
          bot.noLosT = 0
        }
        bot.target = bestTarget
        if (bot.state !== 'combat') {
          bot.state = 'combat'
          bot.stateTimer = 8 + Math.random() * 10
        }
      } else if (bot.state === 'combat') {
        // v15 БАГФИКС «боты бросают бой»: проверка bot.searchT > 0.4 была
        // ВСЕГДА истинной (searchT только что выставлен в 0.55..1.05) —
        // первая же неудачная проверка LOS мгновенно выкидывала бота
        // из боя со СЛУЧАЙНОЙ точкой маршрута, а задуманная погоня за
        // lastSeenPos (noLosT > 3.5) не успевала сработать. Теперь нужно
        // 3 подряд неудачных поиска (~2 с), и бот идёт ПРОВЕРЯТЬ
        // последнюю известную позицию цели, а не гулять
        bot.failSearch++
        if (bot.failSearch >= 3) {
          bot.failSearch = 0
          bot.target = null
          bot.state = 'roam'
          bot.stateTimer = 14
          bot.waypoint = bot.lastSeenPos.lengthSq() > 0.01
            ? bot.lastSeenPos.clone()
            : this.pickWaypoint(bot)
        }
      }
    }

    // стрельба
    if (bot.target !== null && bot.reactTimer <= 0 && bot.aimTimer <= 0) {
      const w = WEAPONS[bot.weaponId]
      if (!w || w.cls === 'melee') return
      const targetPos = this.targetPos(bot)
      if (!targetPos) return

      // ---- линия огня: СКВОЗЬ СТЕНЫ И ДЫМ БОТЫ НЕ СТРЕЛЯЮТ ----
      // v14: высота глаз цели — по стойке игрока (лежачего не
      // «видно» сквозь бруствер)
      const eyeTarget = new THREE.Vector3(
        targetPos.x,
        targetPos.y + (bot.target === 'player' ? this.playerEyeH() : 1.4),
        targetPos.z,
      )
      if (this.los(eyeBot, eyeTarget)) {
        bot.noLosT = 0
        bot.lastSeenPos.copy(targetPos)
        // v13: граната — если цель за среднюю дистанцию и не уходит
        if (bot.grenades > 0 && bot.grenadeCd <= 0) {
          const gd = eyeBot.distanceTo(targetPos)
          if (gd > 7 && gd < 30) {
            bot.grenades--
            bot.grenadeCd = 22 + Math.random() * 24
            // бросок с разбросом ~4 м — как живой
            const toss = targetPos.clone().add(new THREE.Vector3(
              (Math.random() - 0.5) * 7, 0, (Math.random() - 0.5) * 7))
            this.onBotGrenade?.(bot, toss)
            return
          }
        }
      } else {
        // долго не видим — бросаем погоню, идём проверять последнюю точку
        if (bot.noLosT > 3.5) {
          bot.target = null
          bot.state = 'roam'
          bot.stateTimer = 14
          bot.waypoint = bot.lastSeenPos.clone()
          return
        }
        return // ждать, пока цель снова покажется
      }

      const dist = eyeBot.distanceTo(targetPos)
      if (dist > w.range * 1.15) return
      // v14 БАГФИКС «исчезающий хит»: решение отступить принималось
      // ПОСЛЕ расчёта попадания — 40% точных попаданий бот «проглатывал».
      // Теперь отступление решается ДО выстрела (и это настоящий
      // отход от противника, а не «стояние» в центре зоны)
      if (bot.hp < 50 && Math.random() < 0.4) {
        this.retreatFrom(bot, targetPos)
        return
      }
      // очередь
      if (bot.burstLeft <= 0) {
        bot.burstLeft = Math.max(1, Math.round(this.difficulty.fireBurst * (0.5 + Math.random() * 0.7)))
        bot.aimTimer = 0.5 + Math.random() * 0.5 // пауза между очередями
        return
      }
      bot.burstLeft--
      bot.aimTimer = Math.max(w.rof, 0.09)

      // звук выстрела (с направлением относительно игрока)
      // v14 БАГФИКС: ВСС «Винторез» у бота звучал как обычная
      // винтовка — не передавался флаг глушителя
      const relDir = this.soundDir(bot)
      const distToPlayer = eyeBot.distanceTo(this.playerPos)
      this.audio.gunshot(w.cls, distToPlayer, relDir, w.silenced)
      // v14 «ЖИВАЯ КАРТА»: выстрелы ботов тоже СЛЫШНО — соседние
      // боты в радиусе ~130 м идут проверять точку (ВСС — 14 м).
      // Перестрелки теперь стягивают бойцов: можно «подслушать» бой
      // и зайти во фланг
      this.alertFromShot(bot.pos, w.silenced ? 14 : 130)

      // ---- точка прицеливания с ошибкой + стена на пути пули ----
      bot.flashT = 0.07
      bot.fireT = SOLDIER_FIRE_T
      const fx = Math.sin(bot.yaw), fz = Math.cos(bot.yaw)
      const muzzle = new THREE.Vector3(bot.pos.x + fx * 0.55, bot.pos.y + 1.32, bot.pos.z + fz * 0.55)
      // v14: прицеливание по стойке игрока — по лежачему трассеры
      // больше не летят «над головой» на полметра
      const aimCenterY = bot.target === 'player'
        ? (this.playerStance === 'prone' ? 0.35 : this.playerStance === 'kneel' ? 0.7 : this.playerStance === 'crouch' ? 0.85 : 1.1)
        : 1.1
      const aim = new THREE.Vector3(
        targetPos.x + (Math.random() - 0.5) * 2.4,
        targetPos.y + aimCenterY + (Math.random() - 0.5) * (bot.target === 'player' ? 0.7 : 1.6),
        targetPos.z + (Math.random() - 0.5) * 2.4,
      )
      const shotDir = aim.clone().sub(muzzle)
      const aimDist = shotDir.length()
      if (aimDist > 0.5) {
        shotDir.divideScalar(aimDist)
        const wallHit = raycastColliders(muzzle, shotDir, aimDist)
        if (wallHit && wallHit.dist < aimDist - 0.15) {
          // v16: пуля попала во взрывную бочку — урон ей
          if (wallHit.collider.barrel) {
            this.spawnTracer(muzzle, wallHit.point)
            this.effects?.impact(wallHit.point, wallHit.normal, 'metal')
            this.damageBarrel?.(wallHit.collider.barrel as ExplosiveBarrel, w.damage * 1.4, false)
            return
          }
          // пуля застряла в стене: трассер до стены, урона нет
          this.spawnTracer(muzzle, wallHit.point)
          this.effects?.impact(wallHit.point, wallHit.normal, 'wall')
          return
        }
        // v13 БАГФИКС: машина — честное укрытие и от ботов (раньше
        // пули ботов летели сквозь джип, за которым прятался игрок)
        // v55 БАГФИКС «остров прозрачен для ИИ»: destroyed-скип делал
        // обгоревший остов «стеклом» для ботов — их пули и взгляд
        // проходили насквозь, а пули ИГРОКА честно гасились об OBB:
        // прятаться за остовом в финале было самоубийством. Теперь
        // остов — укрытие для ВСЕХ (симметрия с fireHitscan)
        for (const veh of this.vehicles) {
          const vt = raycastVehicle(veh, muzzle, shotDir)
          if (vt !== null && vt < aimDist) {
            const vPoint = muzzle.clone().addScaledVector(shotDir, vt)
            this.spawnTracer(muzzle, vPoint)
            this.effects?.impact(vPoint, shotDir.clone().negate(), 'metal')
            this.damageVehicle?.(veh, w.damage * 1.1)
            return
          }
        }
        this.spawnTracer(muzzle, aim)
      }

      // вероятность попадания (по ботам — ниже: цели маневрируют)
      // v14 «СНАЙПЕРЫ»: ошибка прицеливания растёт с дистанцией
      // медленнее у снайперских стволов — на 300 м снайпер опасен
      const errBase = this.difficulty.aimError
      const distFactor = Math.min(1.6, dist / (w.cls === 'sniper' ? 300 : w.cls === 'dmr' ? 160 : 60))
      const err = errBase * distFactor * (1.2 - Math.min(1, bot.hp / 100) * 0.4)
      const vsBot = bot.target !== 'player'
      const hitProb = Math.max(0.04, Math.min(0.85, 1 / (1 + err * err * 2.2))) * (vsBot ? 0.3 : 1)
      const hit = Math.random() < hitProb
      if (!hit) return

      const headshot = Math.random() < (vsBot ? 0.05 : 0.12)
      let dmg = w.damage * (headshot ? w.headMul : 1)
      // броня цели
      if (bot.target === 'player') {
        playerDamageFn(dmg, relDir, bot.name, bot.weaponId, headshot)
      } else {
        const t = this.bots[bot.target]
        if (t?.alive) {
          const red = headshot ? [0, 0.3, 0.4, 0.55][t.helmetLevel] : [0, 0.3, 0.4, 0.55][t.vestLevel]
          dmg = dmg * 0.5 * (1 - red) // боты друг по другу бьют слабее — темп матча
          t.hp -= dmg
          // жертва отбивается и может отступить
          if (t.target === null) {
            t.target = bot.id
            t.state = 'combat'
            t.stateTimer = 8 + Math.random() * 8
            t.reactTimer = this.difficulty.reaction * 0.8
            t.lastSeenPos.copy(bot.pos)
            t.noLosT = 0
            // v14 БАГФИКС «перевязка под огнём»: жертва бросала лечиться
            // только от урона ИГРОКА — под огнём другого бота стояла
            // «перевязывалась» до 3.5 с, не отстреливаясь
            t.healT = 0
          }
          if (t.hp > 0 && t.hp < 50 && Math.random() < 0.4) {
            this.retreatFrom(t, bot.pos)
          }
          if (t.hp <= 0) {
            this.killBot(t, bot.name, w.name)
            bot.kills++
            bot.target = null
            bot.state = 'roam'; bot.stateTimer = 12
          }
        }
      }
    }
  }

  /** v14: отход от противника (раньше «отступление» ставило состояние
   * tozone — внутри зоны бот ПОЛЮБО стоял на месте, т.к. safePoint
   * возвращал его собственную позицию). Теперь — реальный бег ОТ
   * атакующего с последующей перевязкой */
  private retreatFrom(bot: Bot, from: THREE.Vector3) {
    bot.target = null
    bot.state = 'roam'
    bot.stateTimer = 7 + Math.random() * 5
    const dx = bot.pos.x - from.x, dz = bot.pos.z - from.z
    const d = Math.hypot(dx, dz) || 1
    let wx = bot.pos.x + dx / d * 45
    let wz = bot.pos.z + dz / d * 45
    // не в воду и не наружу зоны — иначе бежим к центру зоны
    // (v56: вода — любого уровня, см. pickWaypoint)
    if (terrainHeight(wx, wz) < 1.5 || waterSurfaceAt(wx, wz) !== null || this.zone.outside(wx, wz)) {
      const safe = this.zone.safePoint(bot.pos.x, bot.pos.z)
      wx = safe.x; wz = safe.y
    }
    bot.waypoint = new THREE.Vector3(wx, terrainHeight(wx, wz), wz)
    bot.healT = 0
  }

  private soundDir(bot: Bot): number {
    // экранный угол источника относительно взгляда игрока (0 = впереди, +π/2 = справа)
    const dx = bot.pos.x - this.playerPos.x
    const dz = bot.pos.z - this.playerPos.z
    const worldAng = Math.atan2(dx, dz)
    return this.listenerYaw + Math.PI - worldAng
  }

  listenerYaw = 0
  playerStance: 'stand' | 'crouch' | 'kneel' | 'prone' = 'stand' // заметность игрока

  // ------------------------------------------------------------
  // v13 «ЗАРЯ»: ослепление ботов вспышкой
  // ------------------------------------------------------------
  blindNear(at: THREE.Vector3, radius: number) {
    for (const bot of this.bots) {
      if (!bot.alive) continue
      const d = Math.hypot(bot.pos.x - at.x, bot.pos.z - at.z)
      if (d > radius) continue
      // чем ближе — тем дольше «белым бело» (2..5 с)
      const power = 1 - d / radius
      bot.blindT = Math.max(bot.blindT, 1.8 + 3.2 * power)
      bot.aimTimer = Math.max(bot.aimTimer, bot.blindT)
      bot.burstLeft = 0
      // v14 БАГФИКС: lastSeenPos больше НЕ затирается собственной
      // позицией (после ослепления боты шли «проверять» точку, в
      // которой уже стоят) — остаётся последняя позиция ЦЕЛИ
    }
  }

  // СЛУХ: громкий выстрел игрока привлекает ботов в радиусе.
  // Глушитель (или ВСС) сжимает радиус с ~90-150 м до 24 м.
  // v14: вызывается и для ВЫСТРЕЛОВ БОТОВ — перестрелки стягивают
  // соседей; спасающихся в зону (tozone) не отвлекаем
  alertFromShot(pos: THREE.Vector3, radius: number) {
    const r2 = radius * radius
    for (const bot of this.bots) {
      if (!bot.alive) continue
      if (bot.state === 'combat' || bot.state === 'tozone' || bot.state === 'redflee' || bot.state === 'inplane' || bot.state === 'freefall' || bot.state === 'parachute') continue
      const dx = bot.pos.x - pos.x
      const dz = bot.pos.z - pos.z
      const d2 = dx * dx + dz * dz
      if (d2 > r2) continue
      // заинтересовались: идут проверять точку (не знают, где именно игрок)
      const ang = Math.random() * Math.PI * 2
      const off = 4 + Math.random() * 12
      // v272 БАГФИКС (аудит): waypoint строился с y=0, а проверка
      // прибытия distanceTo < 4 сравнивает ПОЛНУЮ 3D-дистанцию —
      // рельеф 5-30 м делал «прибытие» недостижимым, бот стоял до
      // истечения stateTimer. Тот же класс бага, что чинили в fauna
      // v51. Теперь y = terrainHeight (как pickWaypoint/retreatFrom).
      const wpx = pos.x + Math.cos(ang) * off
      const wpz = pos.z + Math.sin(ang) * off
      bot.waypoint = new THREE.Vector3(wpx, terrainHeight(wpx, wpz), wpz)
      bot.state = 'roam'
      bot.stateTimer = 12 + Math.random() * 10
      if (d2 < r2 * 0.2) bot.lastSeenPos.set(pos.x, pos.y, pos.z) // совсем рядом — слышали точно
    }
  }

  /** v14 «ПРИМАНКА»: аирдроп приземлился — боты в радиусе бросают
   * лут/кемп и идут к ящику (с разбросом — не толпой в точку).
   * Появляются стычки за топовый лут */
  alertAirdrop(pos: THREE.Vector3, radius: number) {
    const r2 = radius * radius
    for (const bot of this.bots) {
      if (!bot.alive) continue
      if (bot.state === 'combat' || bot.state === 'tozone' || bot.state === 'redflee' || bot.state === 'inplane' || bot.state === 'freefall' || bot.state === 'parachute') continue
      const dx = bot.pos.x - pos.x
      const dz = bot.pos.z - pos.z
      if (dx * dx + dz * dz > r2) continue
      const ang = Math.random() * Math.PI * 2
      const off = 3 + Math.random() * 9
      // v272: y = рельеф (см. фикс alertFromShot) — было 0, прибытие
      // distanceTo<4 было недостижимо из-за высоты
      const wpx = pos.x + Math.cos(ang) * off
      const wpz = pos.z + Math.sin(ang) * off
      bot.waypoint = new THREE.Vector3(wpx, terrainHeight(wpx, wpz), wpz)
      bot.state = 'roam'
      bot.stateTimer = 25 + Math.random() * 15
    }
  }

  // полная проверка видимости: стены/рельеф + дымовые завесы
  private los(a: THREE.Vector3, b: THREE.Vector3): boolean {
    if (!lineOfSight(a, b, this.colliders)) return false
    if (this.smokeZones.length > 0 && smokeBlocked(a, b, this.smokeZones)) return false
    // v54 БАГФИКС «взгляд сквозь машину»: пули ботов честно бились об
    // OBB техники (v13), а ЛИНИЯ ВЗГЛЯДА машины пропускала — бот
    // «видел» игрока за грузовиком, noLosT не рос и он НИКОГДА не
    // выходил из боя: расстреливал укрытие-машину до детонации у ног
    // игрока. Теперь техника закрывает и взгляд (как стены)
    if (this.vehicleMgr) {
      const dir = b.clone().sub(a)
      const len = dir.length()
      if (len > 0.5) {
        dir.divideScalar(len)
        for (const veh of this.vehicleMgr.vehicles) {
          // v55: остов закрывает и взгляд (см. фикс выше — симметрия)
          // цель ВНУТРИ этой машины (водитель/пассажир) — её не
          // считаем укрытием: боты видят едущего игрока и бьют по
          // машине (пули честно попадают в OBB — v13)
          if (pointInVehicle(veh, b)) continue
          const vt = raycastVehicle(veh, a, dir)
          if (vt !== null && vt < len - 0.6) return false
        }
      }
    }
    return true
  }

  // ------------------------------------------------------------
  killBot(bot: Bot, killerName: string, weaponName: string) {
    if (!bot.alive) return
    bot.alive = false
    bot.hp = 0
    bot.target = null
    // v48 БАГФИКС «ТРУП ЗА РУЛЁМ»: убитый водитель НЕ покидал машину —
    // труп весь матч ездил (машина продолжала рулиться, слот водителя
    // из лимита 3 занят навсегда, зайти нельзя). Теперь смерть = высадка
    if (bot.drivingVehicle) {
      this.vehicleMgr?.exitBot(bot.drivingVehicle, bot)
      bot.drivingVehicle = null
    }
    bot.deathTime = performance.now()
    const rig = bot.mesh.userData.rig as { chute?: THREE.Object3D } | undefined
    if (rig?.chute) rig.chute.visible = false
    if (bot.flashMesh) (bot.flashMesh.material as THREE.MeshBasicMaterial).opacity = 0
    this.onKillFeed?.(killerName, bot.name, weaponName)
    this.onBotDeath?.(bot, killerName)
  }

  // трассер выстрела бота — через общую систему эффектов
  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3) {
    this.effects?.spawnTracer(from, to)
  }

  // Урон боту от игрока
  // v14 БАГФИКС «двойной килл-фид»: раньше killBot внутри брал оружие
  // ЖЕРТВЫ, а каждый call-site в game.ts после этого пушрил ВТОРУЮ
  // запись со своим оружием — каждый килл = 2 строки в фиде, первая
  // с неверным оружием. Теперь оружие убийцы передаётся сюда,
  // а дублирующие пуши из game.ts убраны
  damageBot(bot: Bot, damage: number, headshot: boolean, killerName: string, weaponLabel = ''): { killed: boolean; actual: number } {
    if (!bot.alive) return { killed: false, actual: 0 }
    const red = headshot ? [0, 0.3, 0.4, 0.55][bot.helmetLevel] : [0, 0.3, 0.4, 0.55][bot.vestLevel]
    const actual = damage * (1 - red)
    bot.hp -= actual
    bot.healT = 0 // перевязку прерывает попадание — бот отвечает огнём
    // агримся на игрока — только если урон ДЕЙСТВИТЕЛЬНО от него
    // v54 БАГФИКС «вотхак после чужой перестрелки»: раньше любой
    // источник (граната ДРУГОГО бота, взрыв бочки от его пули,
    // наезд бота-водителя, бомбардировка) агрил жертву на игрока
    // и выдавал ей ТОЧНУЮ позицию игрока (lastSeenPos = playerPos,
    // марши сквозь стены). Теперь чужой урон бота лишь «беспокоит»
    const fromPlayer = killerName === this.playerNick
    if (fromPlayer && bot.target === null) {
      bot.target = 'player'
      bot.state = 'combat'
      bot.stateTimer = 10
      bot.reactTimer = this.difficulty.reaction * 0.5
    }
    if (fromPlayer) {
      // знают, откуда прилетело: обновляют последнюю позицию игрока
      bot.lastSeenPos.copy(this.playerPos)
      bot.noLosT = 0
    }
    if (bot.hp <= 0) {
      // v285 «СМЕРТИ ПО НАПРАВЛЕНИЮ»: yaw стрелявшего относительно
      // бота — updateSoldierAnim выберет клип падения В СТОРОНУ
      // попадания (спереди — на спину, сзади — лицом вниз и т.д.)
      if (fromPlayer) {
        const dx = this.playerPos.x - bot.pos.x
        const dz = this.playerPos.z - bot.pos.z
        bot.deathFromYaw = Math.atan2(dx, dz)
      }
      this.killBot(bot, killerName, weaponLabel)
      return { killed: true, actual }
    }
    return { killed: false, actual }
  }

  private syncMesh(bot: Bot, dt: number) {
    bot.mesh.position.copy(bot.pos)
    bot.mesh.rotation.y = bot.yaw
    const rig = bot.mesh.userData.rig as {
      legL?: THREE.Object3D; legR?: THREE.Object3D
      shinL?: THREE.Object3D; shinR?: THREE.Object3D
      armL?: THREE.Object3D; armR?: THREE.Object3D
      foreL?: THREE.Object3D; foreR?: THREE.Object3D
      chute?: THREE.Object3D
    } | undefined

    if (rig?.chute) {
      rig.chute.visible = bot.state === 'parachute'
      // v58 «ДЕСАНТ»: наполнение купола бота — масштаб 0.15→1 за 0.75 с
      // (синхронно с плавным замедлением в updateParachute)
      const s = bot.state === 'parachute'
        ? Math.min(1, 0.15 + 0.85 * Math.min(1, bot.stateTimer / 0.75))
        : 1
      rig.chute.scale.setScalar(s)
    }
    // дальний бот не виден — анимацию поз можно не гнать (экономия CPU)
    if (!bot.mesh.visible) return

    // v292 ОПТ-3 «LOD СКЕЛЕТОВ»: mixer.update + updateMatrixWorld по
    // всему скелету — самая дорогая часть видимого бота. Дальше 150 м
    // поза не читается (туман + мелкий силуэт): миксер спит, поза
    // заморожена на последнем кадре. 29 ботов × полный обход скелета
    // каждый кадр → теперь только ближние 3-6
    const adx = bot.pos.x - this.playerPos.x
    const adz = bot.pos.z - this.playerPos.z
    const animFar = adx * adx + adz * adz > 150 * 150

    // v78 «ШТУРМОВИК»: скелетный солдат — клипы Mixamo, синхрон
    // со скоростью (mixer.update только у видимых ботов)
    const soldier = bot.mesh.userData.soldier as SoldierAnim | undefined
    if (soldier) {
      if (!animFar) updateSoldierAnim(bot, soldier, dt)
      bot.speedNow = Math.max(0, bot.speedNow - dt * 8)
      // вспышка на дуле бота (общий хвост, ниже — для ящик-бота)
      if (bot.flashMesh) {
        const fm = bot.flashMesh.material as THREE.MeshBasicMaterial
        if (bot.flashT > 0) {
          bot.flashT -= dt
          fm.opacity = 0.95
          bot.flashMesh.scale.setScalar(2.2 + Math.random() * 1.6)
          bot.flashMesh.rotation.z += 2.5
        } else if (fm.opacity > 0) {
          fm.opacity = 0
          bot.flashMesh.scale.setScalar(1)
        }
      }
      return
    }

    const legL = rig?.legL
    const legR = rig?.legR
    const shinL = rig?.shinL
    const shinR = rig?.shinR
    const armL = rig?.armL
    const armR = rig?.armR
    const foreL = rig?.foreL
    const foreR = rig?.foreR

    // плавный переход между позами
    const k = Math.min(1, dt * 10)
    const lerpA = (o: THREE.Object3D | undefined, axis: 'x' | 'z', target: number) => {
      if (!o) return
      o.rotation[axis] += (target - o.rotation[axis]) * k
    }

    if (bot.state === 'inplane') {
      // в самолёте: сидим на лавке (первые 14) или стоим в проходе
      if (bot.id < 14) {
        lerpA(legL, 'x', -1.45); lerpA(legR, 'x', -1.45)
        lerpA(legL, 'z', 0.06); lerpA(legR, 'z', -0.06)
        lerpA(shinL, 'x', 1.35); lerpA(shinR, 'x', 1.35)
        lerpA(armL, 'x', -0.5); lerpA(armR, 'x', -0.5)
        lerpA(armL, 'z', 0.22); lerpA(armR, 'z', -0.22)
        lerpA(foreL, 'x', -0.95); lerpA(foreR, 'x', -0.95)
      } else {
        // стоит в проходе, держит оружие у груди
        lerpA(legL, 'x', -0.07); lerpA(legR, 'x', 0.07)
        lerpA(legL, 'z', 0.04); lerpA(legR, 'z', -0.04)
        lerpA(shinL, 'x', -0.07); lerpA(shinR, 'x', -0.07)
        lerpA(armL, 'x', -1.05); lerpA(armR, 'x', -0.75)
        lerpA(armL, 'z', 0.35); lerpA(armR, 'z', -0.25)
        lerpA(foreL, 'x', -0.6); lerpA(foreR, 'x', -0.85)
      }
    } else if (bot.state === 'freefall') {
      // поза «звёздочка» в свободном падении
      lerpA(legL, 'x', 0.45); lerpA(legR, 'x', -0.3)
      lerpA(legL, 'z', 0.3); lerpA(legR, 'z', -0.3)
      lerpA(shinL, 'x', -0.55); lerpA(shinR, 'x', -0.45)
      lerpA(armL, 'x', -0.5); lerpA(armR, 'x', -0.5)
      lerpA(armL, 'z', 1.15); lerpA(armR, 'z', -1.15)
      lerpA(foreL, 'x', -0.5); lerpA(foreR, 'x', -0.5)
    } else if (bot.state === 'parachute') {
      // висит на стропах, руки подняты
      lerpA(legL, 'x', 0.12); lerpA(legR, 'x', 0.12)
      lerpA(legL, 'z', 0.12); lerpA(legR, 'z', -0.12)
      lerpA(shinL, 'x', -0.35); lerpA(shinR, 'x', -0.35)
      lerpA(armL, 'x', -2.4); lerpA(armR, 'x', -2.4)
      lerpA(armL, 'z', 0.45); lerpA(armR, 'z', -0.45)
      lerpA(foreL, 'x', -0.3); lerpA(foreR, 'x', -0.3)
    } else {
      // ходьба: бёдра качаются, колени сгибаются, руки у оружия
      const walk = Math.min(1, bot.speedNow / 4)
      const swing = Math.sin(bot.legsPhase) * 0.6 * walk
      lerpA(legL, 'x', swing); lerpA(legR, 'x', -swing)
      lerpA(legL, 'z', 0); lerpA(legR, 'z', 0)
      const kneeL = -Math.max(0, Math.sin(bot.legsPhase + 0.9)) * 0.85 * walk
      const kneeR = -Math.max(0, Math.sin(bot.legsPhase + Math.PI + 0.9)) * 0.85 * walk
      lerpA(shinL, 'x', kneeL); lerpA(shinR, 'x', kneeR)
      const bob = Math.sin(bot.legsPhase) * 0.06 * walk
      lerpA(armL, 'x', -1.05 + bob); lerpA(armR, 'x', -0.75 - bob)
      lerpA(armL, 'z', 0.35); lerpA(armR, 'z', -0.25)
      lerpA(foreL, 'x', -0.6); lerpA(foreR, 'x', -0.85)
    }
    bot.speedNow = Math.max(0, bot.speedNow - dt * 8)

    // вспышка на дуле бота
    if (bot.flashMesh) {
      const fm = bot.flashMesh.material as THREE.MeshBasicMaterial
      if (bot.flashT > 0) {
        bot.flashT -= dt
        fm.opacity = 0.95
        bot.flashMesh.scale.setScalar(2.2 + Math.random() * 1.6)
        bot.flashMesh.rotation.z += 2.5
      } else if (fm.opacity > 0) {
        fm.opacity = 0
        bot.flashMesh.scale.setScalar(1)
      }
    }
  }

  dispose() {
    // v15 БАГФИКС «утечка GPU»: раньше меши ботов просто снимались
    // со сцены ДО общего traverse в game.dispose() — обход их уже
    // не видел, и ~10 геометрий × 30 ботов за матч оставались в
    // памяти видеокарты. Диспозим всё явно (с дедупом: материалы
    // у ботов общие — BOT_BODY_MAT и парочка на бот)
    this.disposed = true
    const geos = new Set<THREE.BufferGeometry>()
    const mats = new Set<THREE.Material>()
    // v78: снятые ящик-меши (свап на солдат) — тем же порядком
    for (const g of [...this.bots.map(b => b.mesh), ...this.retiredMeshes]) {
      g.traverse(o => {
        const m = o as THREE.Mesh
        if (m.geometry) geos.add(m.geometry)
        const mm = m.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mm)) mm.forEach(x => mats.add(x))
        else if (mm) mats.add(mm)
      })
      this.scene.remove(g)
    }
    this.retiredMeshes.length = 0
    for (const g of geos) g.dispose()
    for (const m of mats) m.dispose()
    this.bots.length = 0
  }
}
