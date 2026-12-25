// ============================================================
// v16 «ЗАПРАВКА»: ВЗРЫВНЫЕ БОЧКИ.
// Красные бочки с топливом у складов/АЗС/порта. Пуля или взрыв
// рядом — детонация (урон как граната + цепная реакция).
// Коллайдер бочки живёт в dynamicColliders со ссылкой barrel →
// рейкаст пуль попадает в неё автоматически (physics.ts).
// ============================================================

import * as THREE from 'three'
import { dynamicColliders } from './physics'
import type { Collider } from './physics'
import { terrainHeight } from './world'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
// v193 «ФОТО-ПРЕДМЕТЫ»: плоские Lambert-цвета бочек выглядели
// «пиксельными» рядом с ГЛБ-моделями. Множим цвет фото-текстурой
// металла с краской (PolyHaven CC0, /assets/v191) — зерно краски
// как у настоящих бочек
import { applyWorldTexture, loadPhotoTexture, makeMetalTexture } from './textures'

export interface ExplosiveBarrel {
  mesh: THREE.Group
  x: number
  z: number
  y: number          // основание
  hp: number
  destroyed: boolean
  hitByPlayer: boolean
  chainT: number     // ≤ 0 — детонирует (задержка цепочки)
  collider: Collider
}

export interface BarrelHooks {
  /** Детонация бочки: (позиция центра, от игрока ли) */
  onExplode: (pos: THREE.Vector3, byPlayer: boolean) => void
  onParticles: (pos: THREE.Vector3, color: number, count: number, speed: number) => void
}

// ------------------------------------------------------------
// Визуал: красный корпус + жёлтая предупреждающая полоса +
// горловина + обручи. Все бочки — 2 общих материала (батчинг)
// ------------------------------------------------------------
const BARREL_RED = applyWorldTexture(
  new THREE.MeshLambertMaterial({ color: 0xa83226 }),
  loadPhotoTexture('metal_painted_diff.webp', makeMetalTexture, 4), 1.8, 0.5)
const BARREL_STRIPE = applyWorldTexture(
  new THREE.MeshLambertMaterial({ color: 0xd8b02a }),
  loadPhotoTexture('metal_painted_diff.webp', makeMetalTexture, 4), 1.8, 0.5)
const BARREL_DARK = applyWorldTexture(
  new THREE.MeshLambertMaterial({ color: 0x3a2a24 }),
  loadPhotoTexture('metal_painted_diff.webp', makeMetalTexture, 4), 2.2, 0.45)

function buildBarrelMesh(): THREE.Group {
  // v16 ОПТИМИЗАЦИЯ: все части склеиваются по материалу в ОДИН меш
  // (36 бочек × 6 мешей = 216 draw calls → 36). Прототип кэшируется,
  // клоны делят геометрию
  if (!barrelProto) {
    const g = buildBarrelProto()
    barrelProto = g
  }
  const g = new THREE.Group()
  const merged = barrelProto.clone()
  g.add(merged)
  return g
}

let barrelProto: THREE.Group | null = null

function buildBarrelProto(): THREE.Group {
  const g = new THREE.Group()
  const parts: Record<string, THREE.BufferGeometry[]> = {
    red: [],
    stripe: [],
    dark: [],
  }
  const add = (mat: 'red' | 'stripe' | 'dark', geo: THREE.BufferGeometry, x: number, y: number, z: number) => {
    geo.translate(x, y, z)
    parts[mat].push(geo)
  }
  add('red', new THREE.CylinderGeometry(0.42, 0.42, 1.1, 12), 0, 0.55, 0)
  add('dark', new THREE.CylinderGeometry(0.445, 0.445, 0.07, 12), 0, 0.18, 0)
  add('dark', new THREE.CylinderGeometry(0.445, 0.445, 0.07, 12), 0, 0.92, 0)
  add('stripe', new THREE.CylinderGeometry(0.425, 0.425, 0.16, 12), 0, 0.55, 0)
  add('dark', new THREE.CylinderGeometry(0.09, 0.11, 0.14, 8), 0.18, 1.16, 0)
  add('stripe', new THREE.CylinderGeometry(0.11, 0.11, 0.05, 8), 0.18, 1.24, 0)
  const mats: Record<string, THREE.Material> = {
    red: BARREL_RED, stripe: BARREL_STRIPE, dark: BARREL_DARK,
  }
  for (const key of Object.keys(parts)) {
    if (!parts[key].length) continue
    const merged = parts[key].length === 1 ? parts[key][0] : (mergeGeometries(parts[key], false) ?? parts[key][0])
    const m = new THREE.Mesh(merged, mats[key])
    m.castShadow = true
    m.receiveShadow = true
    g.add(m)
  }
  return g
}

export class BarrelManager {
  barrels: ExplosiveBarrel[] = []
  /** v16: остовы взорванных бочек (лежат до конца матча) */
  private wrecks: THREE.Mesh[] = []
  hooks: BarrelHooks | null = null
  private scene: THREE.Scene
  private rand: () => number

  constructor(scene: THREE.Scene, spots: { x: number; z: number }[], rand: () => number) {
    this.scene = scene
    this.rand = rand
    for (const s of spots) this.spawn(s.x, s.z)
  }

  private spawn(x: number, z: number) {
    const y = terrainHeight(x, z)
    if (y < 1.5) return // в воду не ставим
    const mesh = buildBarrelMesh()
    mesh.position.set(x, y, z)
    // лёгкий случайный поворот/крен — не строем же стоять
    mesh.rotation.y = this.rand() * Math.PI * 2
    this.scene.add(mesh)
    const collider: Collider = {
      kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 1.15, r: 0.46,
    }
    const b: ExplosiveBarrel = {
      mesh, x, z, y,
      hp: 55,
      destroyed: false,
      hitByPlayer: false,
      chainT: -1,
      collider,
    }
    collider.barrel = b
    dynamicColliders.push(collider)
    this.barrels.push(b)
  }

  /** Попадание пули: урон бочке (от игрока/бота) */
  damage(b: ExplosiveBarrel, dmg: number, byPlayer: boolean) {
    if (b.destroyed) return
    if (byPlayer) b.hitByPlayer = true
    b.hp -= dmg
    if (b.hp <= 0) this.explode(b)
  }

  /** Взрыв рядом: бочки в радиусе детонируют с короткой задержкой — цепочка.
   *  v49: byPlayer — авторство инициатора наследуется по всей цепочке
   *  (раньше подожжённая игроком бочка детонировала соседей уже
   *  «ничьими»: килл-фид «ВЗРЫВ БОЧКИ» без фрага/статвы) */
  chainFrom(at: THREE.Vector3, radius: number, byPlayer = false) {
    for (const b of this.barrels) {
      if (b.destroyed || b.chainT >= 0) continue
      const d = Math.hypot(b.x - at.x, b.z - at.z)
      if (d < radius && Math.abs((b.y + 0.55) - at.y) < radius) {
        if (byPlayer) b.hitByPlayer = true
        // чем дальше — тем позже рванёт (красивая волна)
        b.chainT = 0.12 + (d / radius) * 0.3 + Math.random() * 0.08
      }
    }
  }

  private explode(b: ExplosiveBarrel) {
    if (b.destroyed) return
    b.destroyed = true
    // убираем коллайдер — пули/ходьба больше не задевают
    const i = dynamicColliders.indexOf(b.collider)
    if (i >= 0) dynamicColliders.splice(i, 1)
    this.hooks?.onExplode(new THREE.Vector3(b.x, b.y + 0.7, b.z), b.hitByPlayer)
    this.hooks?.onParticles(new THREE.Vector3(b.x, b.y + 1.2, b.z), 0xff8830, 9, 6)
    // бочка исчезает, остаётся обгоревший остов набок
    this.scene.remove(b.mesh)
    const wreck = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.44, 0.85, 10), BARREL_DARK)
    wreck.position.set(b.x, b.y + 0.2, b.z)
    wreck.rotation.z = Math.PI / 2 * 0.94
    wreck.rotation.y = Math.random() * Math.PI * 2
    wreck.castShadow = true
    this.scene.add(wreck)
    this.wrecks.push(wreck)
  }

  update(dt: number) {
    for (const b of this.barrels) {
      if (b.destroyed || b.chainT < 0) continue
      b.chainT -= dt
      // перед детонацией — искры-предвестники
      if (b.chainT < 0.12 && b.chainT + dt >= 0.12) {
        this.hooks?.onParticles(new THREE.Vector3(b.x, b.y + 1.3, b.z), 0xffcc66, 4, 2.2)
      }
      if (b.chainT <= 0) this.explode(b)
    }
  }

  dispose(scene: THREE.Scene) {
    for (const b of this.barrels) {
      const i = dynamicColliders.indexOf(b.collider)
      if (i >= 0) dynamicColliders.splice(i, 1)
      scene.remove(b.mesh)
    }
    for (const w of this.wrecks) {
      scene.remove(w)
      w.geometry.dispose()
    }
    this.wrecks.length = 0
    this.barrels.length = 0
  }
}
