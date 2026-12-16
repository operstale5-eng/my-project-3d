// ============================================================
// v243 «СНЕГОВИКИ И СУГРОБЫ»: живой зимний остров.
//  • Снеговики трёх размеров (малой/средний/большой) — ставятся
//    у городов/дворов; их можно СНОСИТЬ машиной (разлетаются
//    комьями), расстреливать (пуля выбивает ком), взрывать.
//    С маленькими можно играть в «снежки»: подходишь [F] — лепит
//    нового снеговика рядом (если рядом снег).
//  • Сугробы (drifts) — настоящие препятствия из снега: машина
//    продирается с замедлением и снежным взрывом, пешеход
//    вязнет (скорость −55%), взрыв раскидывает сугроб.
//  Модуль паттерну cones.ts/barrels.ts: коллайдер со ссылкой
//  .snowman/.snowdrift, машина сбивает через vehicleHit, пуля —
//  через ветку collider в wall-хитскане (game.ts).
// ============================================================

import * as THREE from 'three'
import { dynamicColliders } from './physics'
import type { Collider } from './physics'
import { isWinter } from './winter'

// ------------------------------------------------------------
// СНЕГОВИК: 3 шара + нос-морковка + угольки-глаза + руки-ветки
// (процедурный; когда юзер выберет модель — заменим билдер)
// ------------------------------------------------------------
export interface Snowman {
  mesh: THREE.Group
  x: number
  z: number
  y: number
  scale: number       // 0.55 малой / 0.8 средний / 1.15 большой
  hp: number
  destroyed: boolean
  hitByPlayer: boolean
  collider: Collider | null
  /** комья при попадании: сколько ещё «выбито» шаров */
  balled: number
}

export interface SnowmanHooks {
  onParticles?: (pos: THREE.Vector3, color: number, count: number, speed: number) => void
  onSound?: (kind: 'thud' | 'crash', power: number) => void
  /** снеговика снесли — «поле снежной битвы» (для статистики) */
  onSnowmanDown?: (s: Snowman, byPlayer: boolean) => void
}

// точки спавна: у городов и дворов (где дети лепят)
// [x, z, scale]
// v244: Приморск и Луговое убраны из списка — в v243 их шесть точек
// стояли «от нуля карты» (−32,−52 / 212,118 — двор Центрального);
// теперь снеговики этих двух городов ставятся в game.ts (placeXmasTrees)
// возле ёлки-героя, по свободным местам
const SNOWMAN_SPOTS: [number, number, number][] = [
  // Санаторий — променад
  [160, 198, 0.8], [166, 192, 0.55],
  // Парк «ЛУЧ» — у аллеи
  [140, 468, 1.15], [148, 474, 0.8],
  // Каменка — у дороги
  [-536, 456, 0.8], [-544, 462, 0.55],
  // ГЭС — двор машинного зала
  [-90, 196, 0.8],
  // Метеостанция — у домика
  [-262, -292, 0.55],
  // Обсерватория — у купола
  [-146, -414, 0.8],
  // Разъезд «ПОЛДЕНЬ» — у вокзала
  [-58, 438, 0.55],
]

export class SnowmanManager {
  snowmen: Snowman[] = []
  hooks: SnowmanHooks | null = null
  private scene: THREE.Scene
  private snowMat: THREE.MeshLambertMaterial
  private coalMat: THREE.MeshLambertMaterial
  private carrotMat: THREE.MeshLambertMaterial
  private branchMat: THREE.MeshLambertMaterial
  private scarfMat: THREE.MeshLambertMaterial
  private hatMat: THREE.MeshLambertMaterial
  private hi: boolean
  private rand: () => number
  private _probe = new THREE.Vector3()

  constructor(scene: THREE.Scene, groundY: (x: number, z: number) => number, rand: () => number, hi: boolean) {
    this.scene = scene
    this.rand = rand
    this.hi = hi
    // материалы: снег чуть голубоватый в тени (зимний альбедо),
    // уголь — чёрный глянец, морковка — оранжевая
    this.snowMat = new THREE.MeshLambertMaterial({ color: 0xf4f7fb })
    this.coalMat = new THREE.MeshLambertMaterial({ color: 0x1d1f22 })
    this.carrotMat = new THREE.MeshLambertMaterial({ color: 0xe07820 })
    this.branchMat = new THREE.MeshLambertMaterial({ color: 0x5a4028 })
    this.scarfMat = new THREE.MeshLambertMaterial({ color: 0xb03030 })
    this.hatMat = new THREE.MeshLambertMaterial({ color: 0x2a2d33 })
    if (!isWinter()) return
    for (const [x, z, scale] of SNOWMAN_SPOTS) {
      this.spawn(x, z, scale, groundY(x, z))
    }
  }

  spawn(x: number, z: number, scale: number, y: number): Snowman {
    const g = new THREE.Group()
    // три шара: ноги/торс/голова (классика). Радиусы по scale
    const rBot = 0.55 * scale, rMid = 0.4 * scale, rTop = 0.3 * scale
    const bot = new THREE.Mesh(new THREE.SphereGeometry(rBot, 14, 10), this.snowMat)
    bot.position.y = rBot * 0.85
    bot.castShadow = this.hi
    g.add(bot)
    const mid = new THREE.Mesh(new THREE.SphereGeometry(rMid, 14, 10), this.snowMat)
    mid.position.y = rBot * 1.5 + rMid * 0.6
    mid.castShadow = this.hi
    g.add(mid)
    const top = new THREE.Mesh(new THREE.SphereGeometry(rTop, 14, 10), this.snowMat)
    top.position.y = rBot * 1.5 + rMid * 1.35 + rTop * 0.5
    top.castShadow = this.hi
    g.add(top)
    const headY = rBot * 1.5 + rMid * 1.35 + rTop * 0.5
    // нос-морковка (конус вперёд)
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.3 * scale, 8), this.carrotMat)
    nose.rotation.x = Math.PI / 2
    nose.position.set(0, headY + 0.02, rTop * 0.85)
    g.add(nose)
    // глаза-угольки + улыбка из трёх угольков
    for (const [ex, ey] of [[-0.09, 0.07], [0.09, 0.07]]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035 * scale, 8, 6), this.coalMat)
      eye.position.set(ex * scale, headY + ey * scale, rTop * 0.82)
      g.add(eye)
    }
    for (let i = -1; i <= 1; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.025 * scale, 6, 4), this.coalMat)
      m.position.set(i * 0.06 * scale, headY - 0.08 * scale, rTop * 0.86 - Math.abs(i) * 0.01)
      g.add(m)
    }
    // руки-ветки (цилиндры под углом)
    for (const sgn of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * scale, 0.03 * scale, 0.75 * scale, 6), this.branchMat)
      arm.position.set(sgn * (rMid + 0.28 * scale), rBot * 1.5 + rMid * 0.75, 0)
      arm.rotation.z = sgn * 1.1
      g.add(arm)
    }
    // шарф (у средних и больших) — тор + свисающий конец
    if (scale >= 0.8) {
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(rTop * 1.02, 0.05 * scale, 8, 14), this.scarfMat)
      scarf.rotation.x = Math.PI / 2
      scarf.position.y = headY - rTop * 0.45
      g.add(scarf)
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.09 * scale, 0.3 * scale, 0.04 * scale), this.scarfMat)
      tail.position.set(0.08 * scale, headY - rTop * 0.45 - 0.16 * scale, rTop * 0.95)
      g.add(tail)
    }
    // ведро на голове (у больших)
    if (scale >= 1.15) {
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.2 * scale, 0.16 * scale, 10), this.hatMat)
      hat.position.y = headY + rTop * 0.92
      g.add(hat)
    }
    g.position.set(x, y, z)
    g.rotation.y = this.rand() * Math.PI * 2
    this.scene.add(g)
    const h = (rBot * 1.5 + rMid * 1.35 + rTop * 0.5 + rTop) * 1.05
    const col: Collider = { kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + h, r: 0.5 * scale, snowman: null }
    dynamicColliders.push(col)
    const s: Snowman = {
      mesh: g, x, z, y, scale,
      hp: scale >= 1.15 ? 120 : scale >= 0.8 ? 70 : 40,
      destroyed: false, hitByPlayer: false, collider: col, balled: 0,
    }
    col.snowman = s
    this.snowmen.push(s)
    return s
  }

  /** пуля: выбить ком снега (лёгкий урон; HP 40-120 — больше для
   *  больших; снеговик «рассыпается» при 0) */
  damage(s: Snowman, dmg: number, byPlayer: boolean) {
    if (s.destroyed) return
    if (byPlayer) s.hitByPlayer = true
    s.hp -= dmg
    this.hooks?.onParticles?.(this._probe.set(s.x, s.y + 0.8 * s.scale, s.z), 0xf4f7fb, 5, 2.5)
    this.hooks?.onSound?.('thud', 1)
    if (s.hp <= 0) this.burst(s)
  }

  /** машина/взрыв: снеговик разлетается комьями снега */
  burst(s: Snowman, dirX = 0, dirZ = 0, power = 5) {
    if (s.destroyed) return
    s.destroyed = true
    if (s.collider) {
      const i = dynamicColliders.indexOf(s.collider)
      if (i >= 0) dynamicColliders.splice(i, 1)
      s.collider = null
    }
    this.scene.remove(s.mesh)
    // комья: до 3 сфер-обломков летят по направлению удара
    const n = Math.round(3 + s.scale * 4)
    this.hooks?.onParticles?.(this._probe.set(s.x + dirX * 0.5, s.y + 0.9 * s.scale, s.z + dirZ * 0.5), 0xf4f7fb, n, 3 + power * 0.5)
    this.hooks?.onSound?.('thud', 2)
    this.hooks?.onSnowmanDown?.(s, s.hitByPlayer)
  }

  /** машина едет — снести снеговиков в OBB (как конусы v141) */
  vehicleHit(vx: number, vz: number, vy: number, yaw: number, hx: number, hz: number, speed: number, byPlayer: boolean): Snowman[] {
    const res: Snowman[] = []
    if (speed < 1.5) return res
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw)
    for (const s of this.snowmen) {
      if (s.destroyed) continue
      if (Math.abs(s.y - vy) > 2.4) continue
      const rdx = s.x - vx, rdz = s.z - vz
      const lx = rdx * cosY - rdz * sinY
      const lz = rdx * sinY + rdz * cosY
      if (Math.abs(lx) < hx + 0.5 * s.scale && Math.abs(lz) < hz + 0.5 * s.scale) {
        const d = Math.hypot(rdx, rdz) || 1
        if (byPlayer) s.hitByPlayer = true
        this.burst(s, rdx / d, rdz / d, Math.min(9, 2 + speed * 0.5))
        res.push(s)
      }
    }
    return res
  }

  /** взрыв рядом — разметает снеговиков в радиусе */
  blast(at: THREE.Vector3, radius: number, byPlayer = false) {
    for (const s of this.snowmen) {
      if (s.destroyed) continue
      const d = Math.hypot(s.x - at.x, s.z - at.z)
      if (d < radius && Math.abs(s.y + 0.8 - at.y) < radius) {
        if (byPlayer) s.hitByPlayer = true
        this.burst(s, (s.x - at.x) / (d || 1), (s.z - at.z) / (d || 1), 4 + (1 - d / radius) * 6)
      }
    }
  }

  update(dt: number): void {
    // лёгкое «дыхание» живого снега не делаем — статика дешёвая
    void dt
  }

  dispose(): void {
    for (const s of this.snowmen) {
      if (s.collider) {
        const i = dynamicColliders.indexOf(s.collider)
        if (i >= 0) dynamicColliders.splice(i, 1)
      }
      this.scene.remove(s.mesh)
    }
    this.snowmen.length = 0
  }
}

// ------------------------------------------------------------
// СУГРОБ: куча снега — препятствие для машин и пешеходов
// (НЕ коллайдер: снег мягкий; эффект — замедление + взрыв снега)
// ------------------------------------------------------------
export interface Snowdrift {
  x: number
  z: number
  r: number
  h: number
  mesh: THREE.Mesh
  /** сколько снега осталось (0..1): машина проехала — утоптала */
  flatten: number
}

// где растут сугробы: вдоль дорог (их надувает ветром),
// у стен домов, на льду — торосы
// [x, z, r]
const DRIFT_SPOTS: [number, number, number][] = [
  // Р-1 трасса: придорожные сугробы (машины буксуют)
  [-60, 300, 2.2], [-40, 220, 1.8], [-20, 120, 2.5], [-10, 20, 1.9],
  [10, -80, 2.2], [30, -180, 1.8], [50, -280, 2.4],
  // серпантин карьера
  [-380, -20, 2.0], [-400, 10, 1.7],
  // городские улицы Приморска
  [-36, -40, 1.6], [-20, -36, 1.4], [-52, -28, 1.8],
  // плотина ГЭС
  [-120, 203, 2.1], [-100, 203, 1.8], [-80, 203, 2.0],
  // лёд у берега — торосы
  [-30, 400, 2.6], [80, 430, 2.2], [180, 420, 2.0],
  // Санаторий — променад
  [155, 200, 1.5], [168, 210, 1.7],
  // Парк
  [136, 470, 1.6], [152, 476, 1.4],
]

export class DriftManager {
  drifts: Snowdrift[] = []
  private scene: THREE.Scene
  private mat: THREE.MeshLambertMaterial
  private rand: () => number
  private _probe = new THREE.Vector3()
  hooks: { onParticles?: (pos: THREE.Vector3, color: number, count: number, speed: number) => void } | null = null

  constructor(scene: THREE.Scene, groundY: (x: number, z: number) => number, rand: () => number) {
    this.scene = scene
    this.rand = rand
    this.mat = new THREE.MeshLambertMaterial({ color: 0xeef3f8 })
    if (!isWinter()) return
    for (const [x, z, r] of DRIFT_SPOTS) {
      this.spawn(x, z, r, groundY(x, z))
    }
  }

  spawn(x: number, z: number, r: number, y: number): Snowdrift {
    // сугроб — приплюснутая полусфера с неровным краем (вершины
    // чуть сдвинуты по нормали — «надуло»)
    const geo = new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    // неровность: сдвиг вершин по XZ
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i)
      const wob = 0.82 + 0.25 * Math.abs(Math.sin(vx * 3.1 + vz * 2.7))
      pos.setX(i, vx * wob)
      pos.setZ(i, vz * wob)
      pos.setY(i, vy * 0.55)
    }
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, this.mat)
    mesh.position.set(x, y - 0.05, z)
    mesh.receiveShadow = true
    this.scene.add(mesh)
    const d: Snowdrift = { x, z, r, h: r * 0.55, mesh, flatten: 1 }
    this.drifts.push(d)
    return d
  }

  /** замедление в сугробе для машины: 0 (нет) .. 0.85 (центр глубокого) */
  resistanceAt(x: number, z: number): number {
    let k = 0
    for (const d of this.drifts) {
      if (d.flatten <= 0.05) continue
      const dist = Math.hypot(x - d.x, z - d.z)
      if (dist < d.r) {
        k = Math.max(k, (1 - dist / d.r) * d.flatten * 0.85)
      }
    }
    return k
  }

  /** вязание пешехода в сугробе: 0 (нет) .. 1 (по пояс) */
  sinkAt(x: number, z: number): number {
    let k = 0
    for (const d of this.drifts) {
      if (d.flatten <= 0.05) continue
      const dist = Math.hypot(x - d.x, z - d.z)
      if (dist < d.r * 0.8) {
        k = Math.max(k, (1 - dist / (d.r * 0.8)) * d.flatten)
      }
  }
    return k
  }

  /** машина проехала сугроб — утаптывает его (flatten 1 → 0) и
   *  выбивает снег вперёд-вверх (эффект «пробивания») */
  vehiclePlow(x: number, z: number, speed: number): number {
    let plowed = 0
    for (const d of this.drifts) {
      if (d.flatten <= 0.05) continue
      const dist = Math.hypot(x - d.x, z - d.z)
      if (dist < d.r * 1.1) {
        const k = Math.min(1, speed / 8)
        d.flatten = Math.max(0.12, d.flatten - 0.25 * k)
        d.mesh.scale.y = 0.3 + 0.7 * d.flatten
        plowed = Math.max(plowed, (1 - dist / d.r) * d.flatten)
        if (speed > 3) {
          this.hooks?.onParticles?.(this._probe.set(d.x + (x - d.x) * 0.3, d.mesh.position.y + 0.4, d.z + (z - d.z) * 0.3), 0xf4f8ff, 6, Math.min(7, speed * 0.6))
        }
      }
    }
    return plowed
  }

  /** взрыв — сугроб разметает (в снежную пыль) */
  blast(at: THREE.Vector3, radius: number) {
    for (const d of this.drifts) {
      const dist = Math.hypot(d.x - at.x, d.z - at.z)
      if (dist < radius) {
        d.flatten = Math.max(0, d.flatten - 0.8 * (1 - dist / radius))
        d.mesh.scale.y = 0.3 + 0.7 * d.flatten
        if (d.flatten > 0.1) {
          this.hooks?.onParticles?.(this._probe.set(d.x, d.mesh.position.y + 0.5, d.z), 0xf4f8ff, 10, 5)
        }
      }
    }
  }

  dispose(): void {
    for (const d of this.drifts) this.scene.remove(d.mesh)
    this.drifts.length = 0
  }
}
