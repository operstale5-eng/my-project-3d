// ============================================================
// Боты: 29 ИИ-противников. Лутают, перемещаются, воюют,
// бегут в зону, умирают от яда и друг от друга.
// ============================================================

import * as THREE from 'three'
import { WEAPONS, BOT_NAMES, DIFFICULTIES } from './constants'
import type { DifficultyDef } from './constants'
import type { ZoneManager } from './zone'
import { terrainHeight, collidersNear } from './world'
import type { Collider } from './world'
import type { GameAudio } from './audio'
import { buildWeaponModel } from './weapons3d'

export type BotState = 'inplane' | 'freefall' | 'parachute' | 'loot' | 'roam' | 'tozone' | 'combat' | 'camp'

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
  mesh: THREE.Group
  legsPhase: number
  speedNow: number
  landingSpot: THREE.Vector3
  lootTimer: number
  kills: number
  deathTime: number
}

export interface BotHitEvent {
  bot: Bot
  target: Bot | 'player'
  damage: number
  headshot: boolean
}

// Видимость: линия без зданий (грубая проверка, bbox-префильтр)
const losBuffer: Collider[] = []
export function lineOfSight(a: THREE.Vector3, b: THREE.Vector3, colliders: Collider[]): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz)
  if (len < 0.5) return true
  // префильтр: только коллайдеры в габаритах отрезка
  const minX = Math.min(a.x, b.x) - 1, maxX = Math.max(a.x, b.x) + 1
  const minZ = Math.min(a.z, b.z) - 1, maxZ = Math.max(a.z, b.z) + 1
  losBuffer.length = 0
  for (const c of colliders) {
    if (c.kind !== 'box') continue
    const hx = c.hx ?? 0, hz = c.hz ?? 0
    if (c.cx + hx < minX || c.cx - hx > maxX) continue
    if (c.cz + hz < minZ || c.cz - hz > maxZ) continue
    losBuffer.push(c)
  }
  if (losBuffer.length === 0) return true
  const steps = Math.min(24, Math.ceil(len / 8))
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    const x = a.x + dx * t, y = a.y + dy * t, z = a.z + dz * t
    for (const c of losBuffer) {
      if (y < c.y0 || y > c.y1) continue
      if (Math.abs(x - c.cx) < (c.hx ?? 0) && Math.abs(z - c.cz) < (c.hz ?? 0)) return false
    }
  }
  return true
}

// ------------------------------------------------------------
// Модель бойца (детализированный low-poly персонаж ~1.85 м)
// Ориентация: смотрит в локальный +Z
// ------------------------------------------------------------
function buildBotMesh(vestLevel: number, helmetLevel: number, weaponId: string): THREE.Group {
  const g = new THREE.Group()
  const uniformColors = [0x5a6b48, 0x6b6b52, 0x54604a, 0x7a6b50, 0x4f5a44, 0x645c46]
  const uc = uniformColors[Math.floor(Math.random() * uniformColors.length)]
  const bodyMat = new THREE.MeshLambertMaterial({ color: uc })
  const pantsMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(uc).offsetHSL(0, -0.05, -0.06) })
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xc8a080 })
  const bootMat = new THREE.MeshLambertMaterial({ color: 0x2a2622 })

  // ---- торс (грудь + таз) ----
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.3), bodyMat)
  chest.position.y = 1.28
  g.add(chest)
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.28), pantsMat)
  pelvis.position.y = 0.97
  g.add(pelvis)
  // пояс
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.3), new THREE.MeshLambertMaterial({ color: 0x3a3226 }))
  belt.position.y = 0.9
  g.add(belt)

  // ---- рюкзак ----
  const packMat = new THREE.MeshLambertMaterial({ color: 0x4a4a38 })
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.2), packMat)
  pack.position.set(0, 1.28, -0.24)
  g.add(pack)
  const packTop = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.16), packMat)
  packTop.position.set(0, 1.56, -0.22)
  g.add(packTop)

  // ---- голова ----
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.14), skinMat)
  neck.position.y = 1.55
  g.add(neck)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.27), skinMat)
  head.position.y = 1.75
  g.add(head)
  // нос (чтобы видно направление взгляда)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.05), skinMat)
  nose.position.set(0, 1.75, 0.15)
  g.add(nose)
  // головной убор: шлем по уровню или кепка
  if (helmetLevel > 0) {
    const helmColors = [null, 0x6b6b6b, 0x55606a, 0x3a4550]
    const helmMat = new THREE.MeshLambertMaterial({ color: helmColors[helmetLevel]! })
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8, 0, Math.PI * 2, 0, Math.PI / 1.9), helmMat)
    helm.position.y = 1.82
    g.add(helm)
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.29), helmMat)
    brim.position.set(0, 1.76, 0.03)
    g.add(brim)
  } else {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.29), new THREE.MeshLambertMaterial({ color: 0x4a523c }))
    cap.position.y = 1.9
    g.add(cap)
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.12), new THREE.MeshLambertMaterial({ color: 0x3a4230 }))
    capBrim.position.set(0, 1.86, 0.19)
    g.add(capBrim)
  }

  // ---- бронежилет по уровню ----
  if (vestLevel > 0) {
    const vestColors = [null, 0x777766, 0x555f55, 0x3d4a3d]
    const vestMat = new THREE.MeshLambertMaterial({ color: vestColors[vestLevel]! })
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.38), vestMat)
    vest.position.y = 1.26
    g.add(vest)
    // подсумки на груди
    for (const px of [-0.14, 0.14]) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.06), vestMat)
      pouch.position.set(px, 1.22, 0.21)
      g.add(pouch)
    }
  }

  // ---- ноги (пивот в бедре) ----
  const legGeo = new THREE.BoxGeometry(0.2, 0.88, 0.24)
  legGeo.translate(0, -0.44, 0)
  const legL = new THREE.Mesh(legGeo, pantsMat)
  legL.position.set(-0.13, 0.92, 0); legL.name = 'legL'
  const legR = new THREE.Mesh(legGeo, pantsMat)
  legR.position.set(0.13, 0.92, 0); legR.name = 'legR'
  g.add(legL); g.add(legR)
  // ботинки
  for (const leg of [legL, legR]) {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.32), bootMat)
    boot.position.set(0, -0.82, 0.03)
    leg.add(boot)
  }

  // ---- руки (согнуты, держат оружие) ----
  const armGeo = new THREE.BoxGeometry(0.15, 0.55, 0.17)
  armGeo.translate(0, -0.27, 0)
  const armL = new THREE.Mesh(armGeo, bodyMat)
  armL.position.set(-0.33, 1.46, 0.02); armL.rotation.x = -0.85; armL.rotation.z = 0.25
  const armR = new THREE.Mesh(armGeo, bodyMat)
  armR.position.set(0.33, 1.46, 0.02); armR.rotation.x = -0.95; armR.rotation.z = -0.2
  g.add(armL); g.add(armR)
  // кисти
  const handL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.13), skinMat)
  handL.position.set(0, -0.5, 0.09); armL.add(handL)
  const handR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.13), skinMat)
  handR.position.set(0, -0.52, 0.08); armR.add(handR)

  // ---- оружие в руках (детализированное, смотрит в +Z) ----
  const gun = buildWeaponModel(weaponId)
  gun.scale.setScalar(0.92)
  gun.rotation.y = Math.PI // модель смотрит в -Z → разворачиваем
  gun.position.set(0.12, 1.24, 0.38)
  gun.name = 'gun'
  g.add(gun)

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
  playerAlive: boolean

  onKillFeed?: (killer: string, victim: string, weapon: string) => void
  onBotDeath?: (bot: Bot, killer: string) => void
  onPlayerDamaged?: (damage: number, fromDir: number, attacker: string, weaponId: string, headshot: boolean) => void

  private staggerIdx = 0

  constructor(
    scene: THREE.Scene,
    zone: ZoneManager,
    colliders: Collider[],
    audio: GameAudio,
    difficultyId: string,
    rand: () => number,
    count: number,
  ) {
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
      const weaponPool = ['p92', 's686', 'uzi', 'ump', 'akm', 'm416', 'sks', 'kar98']
      const wq = rand()
      const weaponId = wq < 0.25 ? weaponPool[Math.floor(rand() * 3)] :
        wq < 0.8 ? weaponPool[3 + Math.floor(rand() * 3)] :
          weaponPool[6 + Math.floor(rand() * 2)]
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
      }
      bot.mesh.visible = false
      scene.add(bot.mesh)
      this.bots.push(bot)
    }
  }

  aliveCount(): number {
    let n = 0
    for (const b of this.bots) if (b.alive) n++
    return n
  }

  // Назначить точки приземления: 60% по городам, 40% поодиночке по острову
  assignDrops(towns: { x: number; z: number; radius: number }[], rand: () => number) {
    for (const b of this.bots) {
      if (rand() < 0.6) {
        const t = towns[Math.floor(rand() * towns.length)]
        const ang = rand() * Math.PI * 2
        const off = rand() * t.radius
        const x = t.x + Math.cos(ang) * off
        const z = t.z + Math.sin(ang) * off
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
        } while (terrainHeight(x, z) < 2 && tries < 20)
        b.landingSpot.set(x, terrainHeight(x, z), z)
      }
    }
  }

  // Прыжок из самолёта (когда самолёт ближе к точке)
  jumpIfClose(bot: Bot, planeX: number, planeZ: number, planeT: number) {
    if (bot.state !== 'inplane') return
    const d = Math.hypot(planeX - bot.landingSpot.x, planeZ - bot.landingSpot.z)
    if (d < 120 || planeT > 0.82) {
      bot.state = 'freefall'
      bot.pos.set(planeX, 380, planeZ)
      bot.mesh.visible = true
      bot.stateTimer = 0
    }
  }

  // ------------------------------------------------------------
  // Обновление
  // ------------------------------------------------------------
  update(
    dt: number,
    playerPos: THREE.Vector3,
    playerAlive: boolean,
    playerDamageFn: (dmg: number, dir: number, attacker: string, weaponId: string, headshot: boolean) => void,
  ) {
    this.playerPos.copy(playerPos)
    this.playerAlive = playerAlive

    for (const bot of this.bots) {
      if (!bot.alive) { this.updateDeathAnim(bot, dt); continue }
      switch (bot.state) {
        case 'inplane': break
        case 'freefall': this.updateFreefall(bot, dt); break
        case 'parachute': this.updateParachute(bot, dt); break
        default: this.updateGround(bot, dt, playerDamageFn); break
      }
      this.syncMesh(bot, dt)
    }
  }

  private updateDeathAnim(bot: Bot, _dt: number) {
    // труп лежит
    if (bot.mesh.rotation.x > -Math.PI / 2) bot.mesh.rotation.x = Math.max(-Math.PI / 2, bot.mesh.rotation.x - 0.08)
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
    bot.pos.y -= 52 * dt
    const groundY = terrainHeight(bot.pos.x, bot.pos.z)
    if (bot.pos.y < groundY + 90) {
      bot.state = 'parachute'
      bot.stateTimer = 0
    }
  }

  private updateParachute(bot: Bot, dt: number) {
    const dx = bot.landingSpot.x - bot.pos.x
    const dz = bot.landingSpot.z - bot.pos.z
    const d = Math.hypot(dx, dz)
    if (d > 1) {
      const move = Math.min(d, 7 * dt)
      bot.pos.x += dx / d * move
      bot.pos.z += dz / d * move
      bot.yaw = Math.atan2(dx, dz)
    }
    bot.pos.y -= 6.5 * dt
    const groundY = terrainHeight(bot.pos.x, bot.pos.z)
    if (bot.pos.y <= groundY) {
      bot.pos.y = groundY
      bot.state = 'loot'
      bot.stateTimer = 20 + Math.random() * 30 // «лутает» без агрессии
      bot.waypoint = null
    }
  }

  private updateGround(
    bot: Bot,
    dt: number,
    playerDamageFn: (dmg: number, dir: number, attacker: string, weaponId: string, headshot: boolean) => void,
  ) {
    // --- урон от зоны ---
    if (this.zone.outside(bot.pos.x, bot.pos.z)) {
      bot.hp -= this.zone.dps * dt
      if (bot.hp <= 0) { this.killBot(bot, 'СИНЯЯ ЗОНА', 'зона'); return }
    }

    // --- стрельба по игроку и другим ботам (стаггер) ---
    bot.aimTimer -= dt
    bot.reactTimer -= dt
    this.combatLogic(bot, dt, playerDamageFn)

    // --- смена состояний ---
    bot.stateTimer -= dt

    // вне зоны — беги в зону с приоритетом
    if (this.zone.outside(bot.pos.x, bot.pos.z)) {
      bot.state = 'tozone'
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
        const safe = this.zone.safePoint(bot.pos.x, bot.pos.z)
        const wp = new THREE.Vector3(safe.x, 0, safe.y)
        this.moveTowards(bot, wp, dt, 7.2)
        if (!this.zone.outside(bot.pos.x, bot.pos.z) && bot.pos.distanceTo(wp) < 12) {
          bot.state = Math.random() < 0.4 ? 'camp' : 'roam'
          bot.stateTimer = 12 + Math.random() * 20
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
    // точка в зоне
    const ang = Math.random() * Math.PI * 2
    const r = Math.sqrt(Math.random()) * this.zone.radius * 0.8
    let x = this.zone.center.x + Math.cos(ang) * r
    let z = this.zone.center.y + Math.sin(ang) * r
    // не в воде
    if (terrainHeight(x, z) < 1.5) {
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
    // обход воды
    let tx = bot.pos.x + dx / d * speed * dt
    let tz = bot.pos.z + dz / d * speed * dt
    if (terrainHeight(tx, tz) < 0.3) {
      // прём вдоль берега
      const perp = Math.atan2(dz, dx) + Math.PI / 2
      tx = bot.pos.x + Math.cos(perp) * speed * dt
      tz = bot.pos.z + Math.sin(perp) * speed * dt
    }
    // коллизии со зданиями (простое выталкивание, через сетку)
    for (const c of collidersNear(tx, tz)) {
      if (c.kind !== 'box') continue
      if (bot.pos.y > c.y1 + 0.3) continue
      const hx = c.hx ?? 0, hz = c.hz ?? 0
      if (Math.abs(tx - c.cx) < hx + 0.4 && Math.abs(tz - c.cz) < hz + 0.4) {
        // скользим вдоль стены
        if (Math.abs(tx - c.cx) / (hx + 0.4) > Math.abs(tz - c.cz) / (hz + 0.4)) {
          tx += Math.sign(tx - c.cx) * (hx + 0.45 - Math.abs(tx - c.cx))
        } else {
          tz += Math.sign(tz - c.cz) * (hz + 0.45 - Math.abs(tz - c.cz))
        }
      }
    }
    bot.pos.x = tx; bot.pos.z = tz
    bot.pos.y = terrainHeight(tx, tz)
    bot.yaw = Math.atan2(dx, dz)
    bot.speedNow = speed
    bot.legsPhase += dt * speed * 1.8
  }

  private combatMove(bot: Bot, dt: number) {
    // страф вокруг цели
    const targetPos = this.targetPos(bot)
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
    if (terrainHeight(tx, tz) > 0.3) { bot.pos.x = tx; bot.pos.z = tz }
    bot.pos.y = terrainHeight(bot.pos.x, bot.pos.z)
    bot.speedNow = speed
    bot.legsPhase += dt * 5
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
  private combatLogic(
    bot: Bot,
    dt: number,
    playerDamageFn: (dmg: number, dir: number, attacker: string, weaponId: string, headshot: boolean) => void,
  ) {
    const eyeBot = new THREE.Vector3(bot.pos.x, bot.pos.y + 1.7, bot.pos.z)

    // во время лутания боты не воюют (темп матча)
    if (bot.state === 'loot') return

    // поиск цели (с кулдауном — дорогое LOS)
    bot.searchT -= dt
    if (bot.searchT <= 0 && (bot.target === null || bot.reactTimer <= -2)) {
      bot.searchT = 0.55 + Math.random() * 0.5
      let bestD = 999999
      let bestTarget: number | 'player' | null = null
      // игрок
      if (this.playerAlive) {
        const d = eyeBot.distanceTo(this.playerPos)
        if (d < 160) {
          const eyePlayer = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.5, this.playerPos.z)
          if (lineOfSight(eyeBot, eyePlayer, this.colliders)) { bestD = d; bestTarget = 'player' }
        }
      }
      // другие боты (ближайшие кандидаты, меньший радиус — темп матча)
      for (const other of this.bots) {
        if (!other.alive || other.id === bot.id) continue
        if (other.state === 'inplane' || other.state === 'freefall' || other.state === 'parachute') continue
        const d = eyeBot.distanceTo(other.pos)
        if (d < bestD && d < 55) {
          if (lineOfSight(eyeBot, new THREE.Vector3(other.pos.x, other.pos.y + 1.4, other.pos.z), this.colliders)) {
            bestD = d; bestTarget = other.id
          }
        }
      }
      if (bestTarget !== null) {
        if (bot.target !== bestTarget) {
          bot.reactTimer = this.difficulty.reaction * (0.6 + Math.random() * 0.8)
        }
        bot.target = bestTarget
        if (bot.state !== 'combat') {
          bot.state = 'combat'
          bot.stateTimer = 8 + Math.random() * 10
        }
      } else if (bot.state === 'combat' && bot.searchT > 0.4) {
        bot.state = 'roam'; bot.stateTimer = 12; bot.target = null
        bot.waypoint = this.pickWaypoint(bot)
      }
    }

    // стрельба
    if (bot.target !== null && bot.reactTimer <= 0 && bot.aimTimer <= 0) {
      const w = WEAPONS[bot.weaponId]
      if (!w || w.cls === 'melee') return
      const targetPos = this.targetPos(bot)
      if (!targetPos) return
      const dist = eyeBot.distanceTo(targetPos)
      if (dist > w.range * 1.15) return
      // очередь
      if (bot.burstLeft <= 0) {
        bot.burstLeft = Math.max(1, Math.round(this.difficulty.fireBurst * (0.5 + Math.random() * 0.7)))
        bot.aimTimer = 0.5 + Math.random() * 0.5 // пауза между очередями
        return
      }
      bot.burstLeft--
      bot.aimTimer = Math.max(w.rof, 0.09)

      // звук выстрела (с направлением относительно игрока)
      const relDir = this.soundDir(bot)
      const distToPlayer = eyeBot.distanceTo(this.playerPos)
      this.audio.gunshot(w.cls, distToPlayer, relDir)

      // вероятность попадания (по ботам — ниже: цели маневрируют)
      const errBase = this.difficulty.aimError
      const distFactor = Math.min(1.6, dist / 60)
      const err = errBase * distFactor * (1.2 - Math.min(1, bot.hp / 100) * 0.4)
      const vsBot = bot.target !== 'player'
      const hitProb = Math.max(0.04, Math.min(0.85, 1 / (1 + err * err * 2.2))) * (vsBot ? 0.3 : 1)
      const hit = Math.random() < hitProb
      if (!hit) return

      const headshot = Math.random() < (vsBot ? 0.05 : 0.12)
      let dmg = w.damage * (headshot ? w.headMul : 1)
      // отступление при низком HP — бой не всегда до смерти
      if (bot.hp < 50 && Math.random() < 0.4) {
        bot.state = 'tozone'
        bot.target = null
        bot.stateTimer = 20
        return
      }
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
          }
          if (t.hp > 0 && t.hp < 50 && Math.random() < 0.4) {
            t.state = 'tozone'
            t.target = null
            t.stateTimer = 20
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

  private soundDir(bot: Bot): number {
    // экранный угол источника относительно взгляда игрока (0 = впереди, +π/2 = справа)
    const dx = bot.pos.x - this.playerPos.x
    const dz = bot.pos.z - this.playerPos.z
    const worldAng = Math.atan2(dx, dz)
    return this.listenerYaw + Math.PI - worldAng
  }

  listenerYaw = 0

  // ------------------------------------------------------------
  killBot(bot: Bot, killerName: string, weaponName: string) {
    if (!bot.alive) return
    bot.alive = false
    bot.hp = 0
    bot.target = null
    bot.deathTime = performance.now()
    this.onKillFeed?.(killerName, bot.name, weaponName)
    this.onBotDeath?.(bot, killerName)
  }

  // Урон боту от игрока
  damageBot(bot: Bot, damage: number, headshot: boolean, killerName: string): { killed: boolean; actual: number } {
    if (!bot.alive) return { killed: false, actual: 0 }
    const red = headshot ? [0, 0.3, 0.4, 0.55][bot.helmetLevel] : [0, 0.3, 0.4, 0.55][bot.vestLevel]
    const actual = damage * (1 - red)
    bot.hp -= actual
    // агримся на игрока
    if (bot.target === null) {
      bot.target = 'player'
      bot.state = 'combat'
      bot.stateTimer = 10
      bot.reactTimer = this.difficulty.reaction * 0.5
    }
    if (bot.hp <= 0) {
      this.killBot(bot, killerName, WEAPONS[bot.weaponId]?.name ?? '')
      return { killed: true, actual }
    }
    return { killed: false, actual }
  }

  private syncMesh(bot: Bot, dt: number) {
    bot.mesh.position.copy(bot.pos)
    bot.mesh.rotation.y = bot.yaw
    // парашют виден в полёте
    const falling = bot.state === 'freefall' || bot.state === 'parachute'
    // анимация ног
    if (!falling) {
      const legL = bot.mesh.getObjectByName('legL')
      const legR = bot.mesh.getObjectByName('legR')
      const swing = Math.sin(bot.legsPhase) * 0.55 * Math.min(1, bot.speedNow / 4)
      if (legL) legL.rotation.x = swing
      if (legR) legR.rotation.x = -swing
    }
    bot.speedNow = Math.max(0, bot.speedNow - dt * 8)
  }

  dispose() {
    for (const b of this.bots) this.scene.remove(b.mesh)
  }
}
