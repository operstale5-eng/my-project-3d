// ============================================================
// v42 «ФАУНА»: дикая природа острова — олени и кабаны.
//  ОЛЕНИ: 3 стада (самец с рогами + самки + детёныш) на опушках;
//    пасутся → блуждают → ЧУТКО бегут (игрок ближе 26 м или выстрел
//    в 130 м). Добыча = «Дичь жареная» (лечит 55).
//  КАБАНЫ: 5 одиночек у карьера/лесов; при угрозе или ране —
//    ТАРАН (22 урона + отброс), потом отход и повтор.
// Животные не ходят по асфальту (образец цели — вне коридоров
// ROAD_AXES) и не заходят в воду; танцуют по рельефу terrainHeight.
// В_kill-фид попадают как «ОЛЕНЬ»/«КАБАН» — фраг не считается.
// ============================================================
import * as THREE from 'three'
import { terrainHeight, ROAD_AXES, TOWNS_LAYOUT } from './world'

export type AnimalKind = 'deer' | 'boar'
export type AnimalState = 'graze' | 'wander' | 'flee' | 'charge' | 'retreat' | 'dead'

export interface Animal {
  kind: AnimalKind
  pos: THREE.Vector3
  yaw: number
  hp: number
  maxHp: number
  alive: boolean
  state: AnimalState
  stateT: number
  deadT: number
  target: THREE.Vector3
  home: { x: number; z: number }
  group: THREE.Group
  legs: THREE.Mesh[]
  neck: THREE.Object3D | null
  legPhase: number
  scale: number
  chargeCd: number
}

/** точки стада (сеточный отбор v42: h≥4, вне городов/дорог,
 *  окно блуждания ±45 м по суше ≥69% — животные у воды не тонут) */
const DEER_HERDS: { x: number; z: number }[] = [
  { x: -600, z: -80 },  // лес северо-западного полуострова (за Маяком)
  { x: 220, z: -120 },  // восточный лес на склоне у Радиостанции
  { x: 40, z: 400 },    // южный лес меж Фермой и Разъездом
]
/** кабаны-одиночки */
const BOAR_SPOTS: { x: number; z: number }[] = [
  { x: -580, z: 120 },  // юго-западный прибрежный лес
  { x: -120, z: 160 },  // центрально-западная холмистая роща
  { x: 140, z: 80 },    // высокий восточный склон (29 м)
  { x: 100, z: -300 },  // северо-восточный берег пролива
  { x: 20, z: -420 },   // северные леса под Ветропарком
]

const DEER_COLORS = { body: 0x8a6a44, belly: 0xa89070, head: 0x7a5a38, antler: 0x6a5232 }
const BOAR_COLORS = { body: 0x4a3a2c, head: 0x3e3024, tusk: 0xd8d0c0 }

export class FaunaSystem {
  animals: Animal[] = []
  private scene: THREE.Scene
  private rand: () => number
  /** урон игроку от тарана кабана (пробрасывается в game.ts) */
  onPlayerDamaged: ((dmg: number, dirX: number, dirZ: number, attacker: string) => void) | null = null

  private mats: Record<string, THREE.MeshLambertMaterial> = {}
  private legGeo: THREE.BufferGeometry
  private deerLegGeo: THREE.BufferGeometry

  constructor(scene: THREE.Scene, rand: () => number) {
    this.scene = scene
    this.rand = rand
    for (const [k, c] of Object.entries({ ...DEER_COLORS, ...BOAR_COLORS })) {
      this.mats[k] = new THREE.MeshLambertMaterial({ color: c })
    }
    // ноги: тонкий бокс с пивотом ВВЕРХУ (анатомичная точка качания)
    const mkLeg = (len: number) => {
      const g = new THREE.BoxGeometry(0.09, len, 0.09)
      g.translate(0, -len / 2, 0)
      return g
    }
    this.deerLegGeo = mkLeg(0.95)
    this.legGeo = mkLeg(0.55)

    for (const h of DEER_HERDS) {
      const n = 4
      for (let i = 0; i < n; i++) {
        const isBuck = i === 0
        const isFawn = i === n - 1
        this.spawn('deer', h.x + (rand() - 0.5) * 18, h.z + (rand() - 0.5) * 18, isBuck, isFawn)
      }
    }
    for (const b of BOAR_SPOTS) {
      this.spawn('boar', b.x + (rand() - 0.5) * 10, b.z + (rand() - 0.5) * 10, false, false)
    }
  }

  // ---------- порождение ----------
  private spawn(kind: AnimalKind, x: number, z: number, buck: boolean, fawn: boolean) {
    const g = new THREE.Group()
    const legs: THREE.Mesh[] = []
    let neck: THREE.Object3D | null = null
    const s = kind === 'deer' ? (fawn ? 0.55 : buck ? 1.12 : 0.95) : 1.0

    if (kind === 'deer') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.5), this.mats.body)
      body.position.y = 0.92
      body.castShadow = true
      g.add(body)
      const belly = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.42), this.mats.belly)
      belly.position.y = 0.66
      g.add(belly)
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.1), this.mats.belly)
      tail.position.set(-0.56, 1.06, 0)
      g.add(tail)
      // шея+голова: пивот у плеч — при пастьбе голова вниз
      neck = new THREE.Group()
      neck.position.set(0.52, 1.16, 0)
      const neckM = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.18), this.mats.body)
      neckM.position.set(0.22, 0.1, 0)
      neck.add(neckM)
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.17), this.mats.head)
      head.position.set(0.5, 0.18, 0)
      neck.add(head)
      for (const sgn of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.04), this.mats.head)
        ear.position.set(0.44, 0.3, sgn * 0.09)
        ear.rotation.x = sgn * 0.5
        neck.add(ear)
      }
      if (buck) {
        // рога: две «короны» по 3 отростка
        const antMat = this.mats.antler
        for (const sgn of [-1, 1]) {
          const main = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), antMat)
          main.position.set(0.42, 0.52, sgn * 0.08)
          main.rotation.z = -0.25
          neck.add(main)
          for (let k = 0; k < 3; k++) {
            const tine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.04), antMat)
            tine.position.set(0.42 - 0.08 - k * 0.06, 0.52 + 0.06 + k * 0.06, sgn * (0.08 + 0.02))
            tine.rotation.z = -0.9 + k * 0.35
            neck.add(tine)
          }
        }
      }
      g.add(neck)
      for (const [dx, dz] of [[0.38, 0.16], [0.38, -0.16], [-0.38, 0.16], [-0.38, -0.16]]) {
        const leg = new THREE.Mesh(this.deerLegGeo, this.mats.head)
        leg.position.set(dx, 0.95, dz)
        g.add(leg)
        legs.push(leg)
      }
    } else {
      // кабан: приземистый, щетинистый, с клыками
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.58, 0.55), this.mats.body)
      body.position.y = 0.52
      body.castShadow = true
      g.add(body)
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.2), this.mats.head)
      ridge.position.y = 0.84
      g.add(ridge)
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.34), this.mats.head)
      head.position.set(0.62, 0.5, 0)
      g.add(head)
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.2), this.mats.head)
      snout.position.set(0.9, 0.42, 0)
      g.add(snout)
      for (const sgn of [-1, 1]) {
        const tusk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.045), this.mats.tusk)
        tusk.position.set(0.82, 0.44, sgn * 0.12)
        tusk.rotation.z = 0.5
        g.add(tusk)
      }
      for (const [dx, dz] of [[0.36, 0.2], [0.36, -0.2], [-0.36, 0.2], [-0.36, -0.2]]) {
        const leg = new THREE.Mesh(this.legGeo, this.mats.head)
        leg.position.set(dx, 0.52, dz)
        g.add(leg)
        legs.push(leg)
      }
    }

    g.scale.setScalar(s)
    g.position.set(x, terrainHeight(x, z), z)
    g.rotation.y = this.rand() * Math.PI * 2
    this.scene.add(g)

    this.animals.push({
      kind,
      pos: g.position.clone(),
      yaw: g.rotation.y,
      hp: kind === 'deer' ? 70 : 110,
      maxHp: kind === 'deer' ? 70 : 110,
      alive: true,
      state: 'graze',
      stateT: 2 + this.rand() * 6,
      deadT: 0,
      target: new THREE.Vector3(x, 0, z),
      home: { x, z },
      group: g,
      legs,
      neck,
      legPhase: this.rand() * Math.PI * 2,
      scale: s,
      chargeCd: 0,
    })
  }

  // ---------- пуля/стрела ищет животное (сферы, как у ботов) ----------
  raycastHit(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { animal: Animal; dist: number; head: boolean } | null {
    let best: { animal: Animal; dist: number; head: boolean } | null = null
    for (const a of this.animals) {
      if (!a.alive) continue
      if (a.pos.distanceToSquared(origin) > 160 * 160) continue
      const bodyY = a.kind === 'deer' ? 0.9 * a.scale : 0.55 * a.scale
      const headY = a.kind === 'deer' ? 1.45 * a.scale : 0.75 * a.scale
      const bodyC = new THREE.Vector3(a.pos.x, a.pos.y + bodyY, a.pos.z)
      const headC = new THREE.Vector3(a.pos.x, a.pos.y + headY, a.pos.z)
      const rB = (a.kind === 'deer' ? 0.62 : 0.5) * a.scale
      const rH = 0.24 * a.scale
      // сфера тела (вытянутая — 2 сферы вдоль корпуса)
      let dist = -1, head = false
      for (const [c, r, isHead] of [[bodyC, rB, false], [headC, rH, true], [
        new THREE.Vector3(a.pos.x - Math.sin(a.yaw) * 0.4 * a.scale, a.pos.y + bodyY, a.pos.z - Math.cos(a.yaw) * 0.4 * a.scale), rB * 0.8, false,
      ]] as [THREE.Vector3, number, boolean][]) {
        const t = raySphereLocal(origin, dir, c, r)
        if (t >= 0 && t < maxDist && (dist < 0 || t < dist)) { dist = t; head = isHead }
      }
      if (dist >= 0 && (!best || dist < best.dist)) best = { animal: a, dist, head }
    }
    return best
  }

  /** урон животному; смерть → «туша» (лежит на боку) */
  damage(a: Animal, dmg: number): { killed: boolean; actual: number } {
    if (!a.alive) return { killed: false, actual: 0 }
    const actual = Math.min(a.hp, dmg)
    a.hp -= dmg
    if (a.hp <= 0) {
      a.alive = false
      a.state = 'dead'
      a.deadT = 0
      // падение на бок (анимация в update)
      return { killed: true, actual }
    }
    // раненое животное: олень бежит, кабан — таранит обидчика
    if (a.kind === 'boar') { a.state = 'charge'; a.stateT = 0 }
    else { a.state = 'flee'; a.stateT = 0 }
    return { killed: false, actual }
  }

  /** выстрел/взрыв рядом — вся фауна в радиусе настораживается */
  alert(x: number, z: number) {
    for (const a of this.animals) {
      if (!a.alive) continue
      const d = Math.hypot(a.pos.x - x, a.pos.z - z)
      if (a.kind === 'deer' && d < 130) { a.state = 'flee'; a.stateT = 0 }
      else if (a.kind === 'boar' && d < 70 && a.state !== 'charge') { a.state = 'retreat'; a.stateT = 0 }
    }
  }

  // ---------- цель блуждания: суша, вне полотна и городов ----------
  private sampleTarget(a: Animal): THREE.Vector3 {
    for (let i = 0; i < 8; i++) {
      const ang = this.rand() * Math.PI * 2
      const r = 14 + this.rand() * 34
      const x = a.home.x + Math.cos(ang) * r
      const z = a.home.z + Math.sin(ang) * r
      if (terrainHeight(x, z) < 2) continue
      let bad = false
      for (const t of TOWNS_LAYOUT) {
        if (Math.hypot(x - t.x, z - t.z) < t.radius + 25) { bad = true; break }
      }
      if (bad) continue
      for (const rd of ROAD_AXES) {
        if (distToAxis(x, z, rd) < 7) { bad = true; break }
      }
      if (bad) continue
      return new THREE.Vector3(x, 0, z)
    }
    return new THREE.Vector3(a.home.x, 0, a.home.z)
  }

  // ---------- основной цикл ----------
  update(dt: number, playerPos: THREE.Vector3, playerAlive: boolean, playerVulnerable: boolean) {
    for (const a of this.animals) {
      // туша: 20 с «свежая» (лут уже выпал), потом истаивает
      if (!a.alive) {
        a.deadT += dt
        const fall = Math.min(1, a.deadT / 0.4)
        a.group.rotation.z = -Math.PI / 2 * fall
        a.group.position.y = a.pos.y + 0.15 * fall
        if (a.deadT > 20) a.group.visible = a.deadT < 26 ? (Math.floor(a.deadT * 6) % 2 === 0) : false
        continue
      }

      const distP = Math.hypot(a.pos.x - playerPos.x, a.pos.z - playerPos.z)
      const speedRun = a.kind === 'deer' ? 8.6 : 6.2
      const speedWalk = a.kind === 'deer' ? 1.5 : 1.1

      // --- страх/агрессия ---
      if (a.kind === 'deer') {
        if (playerAlive && distP < 26 && a.state !== 'flee') { a.state = 'flee'; a.stateT = 0 }
      } else if (a.state !== 'charge') {
        if (playerAlive && playerVulnerable && distP < 9 && a.chargeCd <= 0) { a.state = 'charge'; a.stateT = 0 }
      }

      a.stateT += dt
      if (a.chargeCd > 0) a.chargeCd -= dt

      let speed = 0
      let tgt: THREE.Vector3 | null = null

      switch (a.state) {
        case 'graze':
          if (a.neck) a.neck.rotation.z = -0.85 // голова в траве
          if (a.stateT > 4 + this.rand() * 5) { a.state = 'wander'; a.stateT = 0; a.target = this.sampleTarget(a) }
          break
        case 'wander':
          if (a.neck) a.neck.rotation.z = 0
          tgt = a.target
          speed = speedWalk
          if (a.pos.distanceTo(a.target) < 2 || a.stateT > 26) { a.state = 'graze'; a.stateT = 0 }
          break
        case 'flee':
          if (a.neck) a.neck.rotation.z = 0
          speed = speedRun
          // прочь от игрока, по дуге к дому
          {
            const dx = a.pos.x - playerPos.x, dz = a.pos.z - playerPos.z
            const L = Math.hypot(dx, dz) || 1
            const fx = dx / L, fz = dz / L
            const hx = a.home.x - a.pos.x, hz = a.home.z - a.pos.z
            const HL = Math.hypot(hx, hz) || 1
            tgt = new THREE.Vector3(a.pos.x + fx * 22 + (hx / HL) * 8, 0, a.pos.z + fz * 22 + (hz / HL) * 8)
          }
          if (distP > 90 && a.stateT > 6) { a.state = 'wander'; a.stateT = 0; a.target = this.sampleTarget(a) }
          break
        case 'charge': {
          if (a.neck) a.neck.rotation.z = -0.2
          speed = 7.4
          // цель — ЗА игроком (на 3.5 м дальше по линии атаки): кабан
          // проскакивает НАСКВОЗЬ, а не «кружит» вокруг жертвы
          {
            const dxp = playerPos.x - a.pos.x, dzp = playerPos.z - a.pos.z
            const L = Math.hypot(dxp, dzp) || 1
            tgt = new THREE.Vector3(playerPos.x + dxp / L * 3.5, 0, playerPos.z + dzp / L * 3.5)
          }
          // контакт: удар и отход
          if (distP < 1.9 && playerVulnerable && a.chargeCd <= 0) {
            const dx = playerPos.x - a.pos.x, dz = playerPos.z - a.pos.z
            const L = Math.hypot(dx, dz) || 1
            this.onPlayerDamaged?.(22, dx / L, dz / L, 'КАБАН')
            a.chargeCd = 3.2
            a.state = 'retreat'
            a.stateT = 0
          }
          if (a.stateT > 12 || distP > 55 || !playerAlive) { a.state = 'retreat'; a.stateT = 0 }
          break
        }
        case 'retreat':
          if (a.neck) a.neck.rotation.z = 0
          speed = speedRun * 0.7
          {
            const hx = a.home.x - a.pos.x, hz = a.home.z - a.pos.z
            const HL = Math.hypot(hx, hz) || 1
            tgt = new THREE.Vector3(a.pos.x + (hx / HL) * 18, 0, a.pos.z + (hz / HL) * 18)
          }
          if (a.stateT > 5 && a.chargeCd <= 0) { a.state = 'wander'; a.stateT = 0; a.target = this.sampleTarget(a) }
          break
        default: break
      }

      // --- движение ---
      if (tgt && speed > 0) {
        const dx = tgt.x - a.pos.x, dz = tgt.z - a.pos.z
        const L = Math.hypot(dx, dz)
        if (L > 0.1) {
          const wantYaw = Math.atan2(dx, dz)
          let dYaw = wantYaw - a.yaw
          while (dYaw > Math.PI) dYaw -= Math.PI * 2
          while (dYaw < -Math.PI) dYaw += Math.PI * 2
          a.yaw += Math.max(-4 * dt, Math.min(4 * dt, dYaw))
          const step = speed * dt
          const nx = a.pos.x + Math.sin(a.yaw) * step
          const nz = a.pos.z + Math.cos(a.yaw) * step
          // вода или слишком крутой обрыв — разворот
          if (terrainHeight(nx, nz) < 0.6) {
            a.yaw += 1.8 * dt + 0.5
          } else {
            a.pos.x = nx
            a.pos.z = nz
            a.pos.y = terrainHeight(nx, nz)
          }
          a.legPhase += dt * speed * (a.kind === 'deer' ? 1.9 : 2.6)
        }
      } else {
        // пастьба: изредка переступить
        a.legPhase += dt * 0.8
      }

      // --- визуал ---
      a.group.position.copy(a.pos)
      a.group.rotation.y = a.yaw
      const far = a.pos.distanceToSquared(playerPos) > 420 * 420
      a.group.visible = !far
      if (!far) {
        const swing = (a.state === 'graze') ? 0.05 : 0.55
        for (let i = 0; i < a.legs.length; i++) {
          a.legs[i].rotation.x = Math.sin(a.legPhase + (i % 2 === 0 ? 0 : Math.PI) + (i > 1 ? Math.PI / 2 : 0)) * swing
        }
      }
    }
  }
}

// ---------- утилиты ----------
function raySphereLocal(origin: THREE.Vector3, dir: THREE.Vector3, center: THREE.Vector3, radius: number): number {
  const ox = origin.x - center.x, oy = origin.y - center.y, oz = origin.z - center.z
  const b = ox * dir.x + oy * dir.y + oz * dir.z
  const c = ox * ox + oy * oy + oz * oz - radius * radius
  const disc = b * b - c
  if (disc < 0) return -1
  const t = -b - Math.sqrt(disc)
  return t >= 0 ? t : -1
}

function distToAxis(x: number, z: number, r: { ax: number; az: number; bx: number; bz: number }): number {
  const abx = r.bx - r.ax, abz = r.bz - r.az
  const L2 = abx * abx + abz * abz || 1e-9
  const t = Math.max(0, Math.min(1, ((x - r.ax) * abx + (z - r.az) * abz) / L2))
  return Math.hypot(x - (r.ax + abx * t), z - (r.az + abz * t))
}
