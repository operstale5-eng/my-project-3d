// ============================================================
// v46 «МУРАВЕЙ»: ДРЕЗИНА — катаемая ручная дрезина на узкоколейке
// разъезда «ПОЛДЕНЬ» → лесопогрузка у Фермы (~211 м).
//
// Репорт-контекст: игрок уже катается на колесе/карусели/канатке;
// дрезина — первый ТРАНСПОРТ С РУЧНЫМ ПРИВОДОМ: W/S качают рычаг
// (разгон вперёд/назад), без качания — накат затухает. Посадка F
// (driving=true: руки заняты — без стрельбы), выход F на малом
// ходу — шаг вбок от пути. Путь следует рельефу (railYAt из
// world.ts — те же формулы, что кладут рельсы), упоры на концах.
// Геометрия пути/рельсов — world.ts (RAILWAY), здесь только
// дрезина, динамика и синхронизация игрока.
// ============================================================

import * as THREE from 'three'
import { RAILWAY, RAIL_UX, RAIL_UZ, railYAt, terrainHeight } from './world'
// v273 «НОВАЯ ВАГОНЕТКА» (репорт юзера: «ты не интегрировал новую
// вагонетку на место старой»): GLB handcar (скетчфаб, скачан в v258)
// заменяет процедурный корпус дрезины; грузим асинхронно, до
// загрузки — прежний процедурный (игра не ждёт)
import { getGLTFLoader } from './gltfLoaders'
let handcarProto: THREE.Group | null = null
let handcarLen = 2.0
function requestHandcar() {
  if (handcarProto !== null || typeof window === 'undefined') return
  getGLTFLoader().load('/models/vehicles/handcar.glb', g => {
    try {
      const first = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
      const wrap = new THREE.Group()
      wrap.add(first)
      const bb = new THREE.Box3().setFromObject(wrap)
      // нормируем к длине 1.9 м (дека дрезины 2.3 м, корпус чуть
      // короче): скейл по максимальной горизонтальной оси
      const size = bb.getSize(new THREE.Vector3())
      const k = 1.9 / Math.max(size.x, size.z)
      wrap.scale.setScalar(k)
      wrap.updateMatrixWorld(true)
      const b2 = new THREE.Box3().setFromObject(wrap)
      const c = b2.getCenter(new THREE.Vector3())
      first.position.set(-c.x, -b2.min.y, -c.z)
      wrap.updateMatrixWorld(true)
      handcarLen = b2.max.z - b2.min.z
      handcarProto = wrap
    } catch (e) { console.warn('[drezina] v273 handcar fail:', e) }
  }, undefined, () => { /* остаёмся на процедурной */ })
}
import type { PlayerController } from './player'
import { dynamicColliders, type Collider } from './physics'

export const DREZ = {
  startS: 9,               // старт: у горловины станции
  // v59 БАГФИКС «дрезина по воздуху»: путь физически заканчивается
  // у берега (упор на s 194.2, вода с s 199) — раньше maxS = 206
  // позволял выкатиться на «воздушные» рельсы и высадиться в воду
  minS: 7, maxS: 192,      // упоры (буфер у кромки воды)
  accel: 2.3,              // м/с² при качании
  maxSpeed: 6.2,           // вперёд ( station → лесопогрузка)
  maxSpeedRev: 3.6,        // назад
  brake: 5.2,              // торможение противоходом
  friction: 0.55,          // накат затухает
  boardR: 2.5,             // радиус посадки
  exitSpeed: 1.2,          // F-выход только на малом ходу
  exitSide: 1.7,           // шаг вбок от пути при высадке
  seatH: 0.62,             // сиденье над декой платформы
}

/** перпендикуляр пути («право») */
const RAIL_PX = -RAIL_UZ, RAIL_PZ = RAIL_UX

function railYaw(): number {
  return Math.atan2(RAIL_UX, RAIL_UZ)
}

// ------------------------------------------------------------
// модель: платформа на колёсных парах, рычаг-качалка, сиденье,
// буфера. Дека на railYAt(s)+0.30 (колёса R 0.24 на рельсе)
// ------------------------------------------------------------
function buildDrezina(hi: boolean): { group: THREE.Group; lever: THREE.Group } {
  const g = new THREE.Group()
  const wood = new THREE.MeshLambertMaterial({ color: 0x7a5c38 })
  const dark = new THREE.MeshLambertMaterial({ color: 0x2e3134 })
  const rust = new THREE.MeshLambertMaterial({ color: 0x7a4a32 })
  const red = new THREE.MeshLambertMaterial({ color: 0xa03428 })
  const box = new THREE.BoxGeometry(1, 1, 1)
  // рама-платформа 1.2×2.3 (дека на локальном y=0)
  const deck = new THREE.Mesh(box, wood)
  deck.scale.set(1.2, 0.12, 2.3)
  deck.position.y = 0
  deck.castShadow = hi; deck.receiveShadow = hi
  g.add(deck)
  // настил-рейки (визуальные полосы)
  for (let i = -2; i <= 2; i++) {
    const plank = new THREE.Mesh(box, wood)
    plank.scale.set(1.24, 0.04, 0.3)
    plank.position.set(0, 0.08, i * 0.42)
    g.add(plank)
  }
  // колёсные пары (2 пары, в колее ±0.36)
  for (const z of [-0.78, 0.78]) {
    for (const x of [-0.36, 0.36]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10), rust)
      wheel.rotation.z = Math.PI / 2
      wheel.position.set(x, -0.28, z)
      wheel.castShadow = hi
      g.add(wheel)
    }
    // ось
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 6), dark)
    axle.rotation.z = Math.PI / 2
    axle.position.set(0, -0.28, z)
    g.add(axle)
  }
  // v273 «НОВАЯ ВАГОНЕТКА»: GLB-корпус вместо процедурной деки/
  // настила (колёса/рычаг/буфера остаются — физика/анимация те же).
  // GLB грузится асинхронно: до готовности — процедурная дека ниже
  if (handcarProto) {
    const body = handcarProto.clone(true)
    body.position.y = 0.1
    g.add(body)
  }
  // рычаг-качалка: П-образная скоба на пивоте (анимация качания)
  const lever = new THREE.Group()
  lever.position.set(0, 0.06, 0.15)
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.15, 8), wood)
  bar.rotation.x = Math.PI / 2
  bar.position.set(0, 0.66, 0)
  lever.add(bar)
  for (const x of [-0.5, 0.5]) {
    const arm = new THREE.Mesh(box, wood)
    arm.scale.set(0.09, 0.72, 0.09)
    arm.position.set(x, 0.33, 0)
    lever.add(arm)
  }
  g.add(lever)
  // сиденье на переднем торце
  const seat = new THREE.Mesh(box, wood)
  seat.scale.set(0.55, 0.08, 0.4)
  seat.position.set(0, 0.34, 1.0)
  g.add(seat)
  // стойка-фонарь + огонёк (ночная езда)
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.75, 6), dark)
  lampPole.position.set(0.5, 0.42, -0.95)
  g.add(lampPole)
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.2), new THREE.MeshBasicMaterial({ color: 0xffd88a }))
  lamp.position.set(0.5, 0.85, -0.95)
  g.add(lamp)
  // ящик-скамья и буфера
  const crate = new THREE.Mesh(box, red)
  crate.scale.set(0.5, 0.35, 0.55)
  crate.position.set(-0.36, 0.24, -0.75)
  crate.castShadow = hi
  g.add(crate)
  for (const z of [-1.2, 1.2]) {
    const buf = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 8), dark)
    buf.rotation.x = Math.PI / 2
    buf.position.set(0, -0.1, z)
    g.add(buf)
  }
  return { group: g, lever }
}

export class DrezinaSystem {
  // v273: запуск загрузки GLB-корпуса (один раз на процесс)
  static __handcarReq = requestHandcar()
  private group: THREE.Group
  private lever: THREE.Group
  private collider: Collider
  private s = DREZ.startS
  private v = 0                 // скорость вдоль пути (м/с)
  private leverT = 0            // фаза качания (для анимации)
  riding = false

  constructor(scene: THREE.Scene, hi: boolean) {
    const b = buildDrezina(hi)
    this.group = b.group
    this.lever = b.lever
    scene.add(this.group)
    this.collider = {
      kind: 'box',
      cx: 0, cz: 0, y0: 0, y1: 0,
      hx: 0.85, hz: 1.35,
    }
    dynamicColliders.push(this.collider)
    this.place()
  }

  /** позиция дрезины (дека) на дистанции s */
  private place() {
    const y = railYAt(this.s)
    this.group.position.set(RAILWAY.sx + RAIL_UX * this.s, y + 0.30, RAILWAY.sz + RAIL_UZ * this.s)
    this.group.rotation.y = railYaw()
    // коллайдер следует за дрезиной
    this.collider.cx = this.group.position.x
    this.collider.cz = this.group.position.z
    this.collider.y0 = y + 0.1
    this.collider.y1 = y + 1.1
  }

  get pos(): THREE.Vector3 { return this.group.position }
  get speed(): number { return this.v }
  get sDist(): number { return this.s }

  /** точка сиденья (для посадки/синхронизации игрока) */
  seatPos(out: THREE.Vector3): THREE.Vector3 {
    const y = railYAt(this.s)
    return out.set(
      RAILWAY.sx + RAIL_UX * this.s,
      y + 0.30 + DREZ.seatH,
      RAILWAY.sz + RAIL_UZ * this.s,
    )
  }

  /** можно ли сесть (F-подсказка): близко и стоим на земле */
  boardable(pos: THREE.Vector3): boolean {
    if (this.riding) return false
    const sp = this.seatPos(_sv)
    const d2 = (sp.x - pos.x) ** 2 + (sp.z - pos.z) ** 2
    if (d2 > DREZ.boardR * DREZ.boardR) return false
    if (Math.abs(sp.y - pos.y) > 2.2) return false
    return Math.abs(this.v) < 0.4
  }

  /** посадка: подпись для тоста */
  board(player: PlayerController): string {
    this.riding = true
    player.driving = true
    player.cancelActions()
    this.syncPlayer(player)
    return 'ДРЕЗИНА «МУРАВЕЙ»: [W]/[S] — КАЧАТЬ · [F] — СЛЕЗТЬ'
  }

  /** упоры концов пути */
  private clampS() {
    if (this.s < DREZ.minS) { this.s = DREZ.minS; this.v = 0 }
    if (this.s > DREZ.maxS) { this.s = DREZ.maxS; this.v = 0 }
  }

  /** каждый кадр: физика хода + синхронизация игрока */
  update(dt: number, player: PlayerController) {
    if (!this.riding) {
      // без ездока дрезина докатывается и стоит
      if (Math.abs(this.v) > 0.01) {
        const dec = Math.sign(this.v) * DREZ.friction * dt
        this.v = Math.abs(dec) > Math.abs(this.v) ? 0 : this.v - dec
        this.s += this.v * dt
        this.clampS()
        this.place()
      }
      return
    }
    // качание: W — вперёд (к лесопогрузке), S — назад/тормоз
    const w = player.keys['KeyW'] === true
    const sKey = player.keys['KeyS'] === true
    if (w && !sKey) {
      this.v += DREZ.accel * dt
    } else if (sKey && !w) {
      if (this.v > 0.05) this.v = Math.max(0, this.v - DREZ.brake * dt)  // тормоз ДО нуля
      else this.v = Math.max(-DREZ.maxSpeedRev, this.v - DREZ.accel * 0.72 * dt)  // качаем назад
    } else {
      const dec = Math.sign(this.v) * DREZ.friction * dt  // накат
      this.v = Math.abs(dec) > Math.abs(this.v) ? 0 : this.v - dec
    }
    this.v = Math.max(-DREZ.maxSpeedRev, Math.min(DREZ.maxSpeed, this.v))
    this.s += this.v * dt
    // буфера концов пути
    if (this.s < DREZ.minS) { this.s = DREZ.minS; this.v = 0 }
    if (this.s > DREZ.maxS) { this.s = DREZ.maxS; this.v = 0 }
    this.place()
    // анимация рычага: качаемся пропорционально скорости
    const target = Math.abs(this.v) > 0.3
    this.leverT += dt * (1.1 + Math.abs(this.v) * 1.5)
    this.lever.rotation.x = target ? Math.sin(this.leverT) * 0.26 * Math.min(1, Math.abs(this.v) / 2.5 + 0.35) : 0
    this.syncPlayer(player)
  }

  private syncPlayer(player: PlayerController) {
    this.seatPos(_sv)
    player.pos.set(_sv.x, _sv.y, _sv.z)
  }

  /** F: слезть (только на малом ходу); подпись для тоста */
  exit(player: PlayerController): string {
    if (!this.riding) return ''
    if (Math.abs(this.v) > DREZ.exitSpeed) return 'ДРЕЗИНА: СНАЧАЛА ОСТАНОВИСЬ ([S])'
    this.riding = false
    player.driving = false
    // шаг вбок от пути (в «право» — к обочине)
    const ex = player.pos.x + RAIL_PX * DREZ.exitSide
    const ez = player.pos.z + RAIL_PZ * DREZ.exitSide
    player.pos.set(ex, terrainHeight(ex, ez) + 0.02, ez)
    player.setState('ground')
    player.grounded = true
    player.vel.set(0, 0, 0)
    return 'СЛЕЗЛИ С ДРЕЗИНЫ'
  }

  /** смерть/конец матча: освободить */
  detachPlayer(player: PlayerController) {
    if (!this.riding) return
    this.riding = false
    player.driving = false
  }

  dispose() {
    const i = dynamicColliders.indexOf(this.collider)
    if (i >= 0) dynamicColliders.splice(i, 1)
    this.group.parent?.remove(this.group)
    this.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose?.() })
  }
}

const _sv = new THREE.Vector3()
