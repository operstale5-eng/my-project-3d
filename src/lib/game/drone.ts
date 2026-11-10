// v63 «ФИЛИН»: РАЗВЕДЫВАТЕЛЬНЫЙ КВАДРОКОПТЕР — пульт в рюкзаке,
// запуск [V] с земли. Камера переключается на FPV дрона:
// WASD — горизонтальный полёт по курсу, SPACE/SHIFT — вверх/вниз,
// мышь — поворот камеры (и курса). Оператор стоит на коленях
// без оружия в руках (классический риск разведки). Батарея
// тает (75 с), дрон бесшумен для ботов, зато САМ засекает
// врагов в радиусе 48 м — метки живут 10 с на миникарте.
// Радиосвязь — 300 м от оператора: дальше борт не уходит.
import * as THREE from 'three'
import { floorHeight, terrainHeight } from './world'
import type { GameAudio } from './audio'

export const DRONE = {
  batterySec: 75,   // полный заряд одного борта
  maxSpeed: 14,     // м/с горизонтально
  accel: 30,        // разгон, м/с²
  vertSpeed: 5.5,   // м/с вертикально
  maxY: 60,         // потолок над опорой (крыши считаются опорой)
  maxRange: 300,    // радиус радиосвязи от оператора
  markRadius: 48,   // «взгляд» бортового сканера: враг ближе — метка
  markT: 10,        // сколько секунд живёт метка на миникарте
}

export interface DroneMark { x: number; z: number; t: number }

export class DroneSystem {
  active = false
  mesh: THREE.Group | null = null
  pos = new THREE.Vector3()
  yaw = 0
  pitch = 0                 // наклон FPV-камеры (не корпуса)
  battery = 0
  marks: DroneMark[] = []
  /** радиосвязь потеряна (дальше maxRange) — HUD предупреждает */
  outOfRange = false

  private vel = new THREE.Vector3()
  private vy = 0
  private rotors: THREE.Object3D[] = []
  private led: THREE.MeshBasicMaterial | null = null
  private scanT = 0
  private beepT = 0
  private scene: THREE.Scene
  private hi: boolean
  private audio: GameAudio | null

  constructor(scene: THREE.Scene, hi: boolean, audio: GameAudio | null) {
    this.scene = scene
    this.hi = hi
    this.audio = audio
  }

  /** старт с земли оператора: борт взлетает перед ним */
  launch(fromX: number, fromZ: number, yaw: number, charge: number): boolean {
    if (this.active) return false
    this.battery = Math.max(0, charge)
    if (this.battery <= 0.5) return false
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
    const x = fromX + fx * 1.6, z = fromZ + fz * 1.6
    const g = Math.max(terrainHeight(x, z), floorHeight(x, z, terrainHeight(x, z) + 2))
    this.pos.set(x, g + 1.1, z)
    this.yaw = yaw
    this.pitch = -0.18
    this.vel.set(0, 0, 0)
    this.vy = 0
    this.buildMesh()
    this.active = true
    this.outOfRange = false
    this.audio?.droneLaunch()
    return true
  }

  /** отзыв: борт садится к оператору, остаток батареи возвращается */
  recall(): number {
    const rest = this.active ? Math.max(0, this.battery) : -1
    if (this.active) this.despawn()
    return rest
  }

  private despawn() {
    this.active = false
    if (this.mesh) {
      this.scene.remove(this.mesh)
      this.mesh.traverse(o => {
        const m = o as THREE.Mesh
        if (m.geometry) m.geometry.dispose()
      })
      this.mesh = null
    }
    this.rotors = []
    this.led = null
    this.marks = []
  }

  /** засечь врага сканером (вызывает game.ts каждые 0.5 с) */
  addMark(x: number, z: number) {
    for (const m of this.marks) {
      if (m.t > 2 && Math.hypot(x - m.x, z - m.z) < 10) { m.x = x; m.z = z; m.t = DRONE.markT; return }
    }
    this.marks.push({ x, z, t: DRONE.markT })
    if (this.marks.length > 24) this.marks.shift()
  }

  /** FPV-камера: чуть перед корпусом, пропеллеры остаются в кадре */
  cameraPos(out: THREE.Vector3): THREE.Vector3 {
    return out.set(
      this.pos.x - Math.sin(this.yaw) * 0.34,
      this.pos.y + 0.16,
      this.pos.z - Math.cos(this.yaw) * 0.34,
    )
  }

  /** мышь оператора: поворот курса и наклон камеры */
  onMouse(dx: number, dy: number) {
    this.yaw -= dx * 0.0022
    this.pitch = Math.max(-1.25, Math.min(0.9, this.pitch - dy * 0.0022))
  }

  update(dt: number, keys: Record<string, boolean>, opX: number, opZ: number): 'ok' | 'dead' {
    if (!this.active || !this.mesh) return 'ok'

    // ---- батарея ----
    this.battery -= dt
    if (this.battery <= 0) {
      this.battery = 0
      this.despawn()
      return 'dead'
    }

    // ---- управление: WASD в плоскости ПО КУРСУ ----
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw)
    const rx = -fz, rz = fx
    let ax = 0, az = 0
    if (keys['KeyW']) { ax += fx; az += fz }
    if (keys['KeyS']) { ax -= fx; az -= fz }
    if (keys['KeyA']) { ax -= rx; az -= rz }
    if (keys['KeyD']) { ax += rx; az += rz }
    const al = Math.hypot(ax, az)
    if (al > 0.01) { ax = (ax / al) * DRONE.accel; az = (az / al) * DRONE.accel }
    this.vel.x += ax * dt
    this.vel.z += az * dt
    // экспоненциальное торможение (без управления — мягкий дрейф к стопу)
    const drag = Math.exp(-2.6 * dt)
    this.vel.x *= drag
    this.vel.z *= drag
    const sp = Math.hypot(this.vel.x, this.vel.z)
    if (sp > DRONE.maxSpeed) { this.vel.x *= DRONE.maxSpeed / sp; this.vel.z *= DRONE.maxSpeed / sp }
    this.pos.x += this.vel.x * dt
    this.pos.z += this.vel.z * dt

    // ---- вертикаль ----
    let tvy = 0
    if (keys['Space']) tvy += DRONE.vertSpeed
    if (keys['ShiftLeft'] || keys['ShiftRight']) tvy -= DRONE.vertSpeed
    this.vy += (tvy - this.vy) * Math.min(1, dt * 8)
    this.pos.y += this.vy * dt

    // ---- радиосвязь: дальше maxRange борт не уходит ----
    const rox = this.pos.x - opX, roz = this.pos.z - opZ
    const rod = Math.hypot(rox, roz)
    this.outOfRange = rod > DRONE.maxRange * 0.97
    if (rod > DRONE.maxRange) {
      const k = DRONE.maxRange / rod
      this.pos.x = opX + rox * k
      this.pos.z = opZ + roz * k
      // гасим составляющую «от оператора»
      const nx = rox / rod, nz = roz / rod
      const outV = this.vel.x * nx + this.vel.z * nz
      if (outV > 0) { this.vel.x -= nx * outV; this.vel.z -= nz * outV }
    }

    // ---- пол/потолок: floorHeight видит и крыши (посадка на них) ----
    const g = Math.max(terrainHeight(this.pos.x, this.pos.z), floorHeight(this.pos.x, this.pos.z, this.pos.y))
    const minY = g + 0.55
    const maxY = g + DRONE.maxY
    if (this.pos.y < minY) { this.pos.y = minY; if (this.vy < 0) this.vy = 0 }
    if (this.pos.y > maxY) { this.pos.y = maxY; if (this.vy > 0) this.vy = 0 }

    // ---- визуал: винты, крен по скорости, LED ----
    for (const r of this.rotors) r.rotation.y += dt * 95
    const bank = (this.vel.x * rx + this.vel.z * rz) / DRONE.maxSpeed   // крен в сторону движения
    const fwd = (this.vel.x * fx + this.vel.z * fz) / DRONE.maxSpeed      // наклон вперёд
    const m = this.mesh
    m.position.copy(this.pos)
    const bl = Math.min(1, dt * 6)
    // плавный поворот корпуса к курсу (модель смотрит по -Z, как камера)
    let dyaw = this.yaw - m.rotation.y
    if (dyaw > Math.PI) dyaw -= Math.PI * 2
    if (dyaw < -Math.PI) dyaw += Math.PI * 2
    m.rotation.y += dyaw * Math.min(1, dt * 10)
    m.rotation.x += (fwd * 0.3 - m.rotation.x) * bl
    m.rotation.z += (-bank * 0.26 - m.rotation.z) * bl

    // LED: зелёный в норме, мигает красным при остатке < 15 с
    if (this.led) {
      const low = this.battery < 15
      const blink = low ? (Math.sin(performance.now() / 90) > 0 ? 1 : 0.15) : 1
      this.led.color.setHex(low ? 0xff3020 : 0x30ff60)
      this.led.opacity = blink
    }
    // тревожный писк последние 10 с
    if (this.battery < 10) {
      this.beepT -= dt
      if (this.beepT <= 0) { this.beepT = 1; this.audio?.droneBeep() }
    }

    // ---- метки: старение ----
    for (const mk of this.marks) mk.t -= dt
    this.marks = this.marks.filter(mk => mk.t > 0)

    this.scanT -= dt
    return 'ok'
  }

  /** пора сканировать врагов? (раз в 0.5 с) — game.ts спрашивает
   *  и кормит addMark; сброс счётчика здесь же */
  scanDue(): boolean {
    if (!this.active) return false
    if (this.scanT <= 0) { this.scanT = 0.5; return true }
    return false
  }

  dispose() { if (this.active) this.despawn() }

  // ------------------------------------------------------------
  // МЕШ: компактный «ФИЛИН» — тёмный корпус, объектив, 4 руки-луча,
  // диски-винты (в кадре FPV), LED, антенки. Ось модели: вперёд = -Z.
  // ------------------------------------------------------------
  private buildMesh() {
    const g = new THREE.Group()
    const dark = new THREE.MeshLambertMaterial({ color: 0x23282e })
    const grey = new THREE.MeshLambertMaterial({ color: 0x3a4048 })
    // корпус
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.36), dark)
    g.add(body)
    // «лоб» камеры-объектива
    const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 10), new THREE.MeshLambertMaterial({ color: 0x101318 }))
    cam.rotation.x = Math.PI / 2
    cam.position.set(0, 0.02, -0.19)
    g.add(cam)
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), new THREE.MeshBasicMaterial({ color: 0x3a78c8 }))
    lens.position.set(0, 0.02, -0.235)
    g.add(lens)
    // 4 руки + моторы + винты
    const armG = new THREE.BoxGeometry(0.05, 0.035, 0.3)
    const rotG = new THREE.CylinderGeometry(0.115, 0.115, 0.012, 16)
    const rotM = new THREE.MeshBasicMaterial({ color: 0x9aa8b8, transparent: true, opacity: 0.4, depthWrite: false })
    const motorG = new THREE.CylinderGeometry(0.026, 0.03, 0.05, 8)
    const corners: [number, number][] = [[1, 1], [-1, 1], [1, -1], [-1, -1]]
    for (const [sx, sz] of corners) {
      const arm = new THREE.Mesh(armG, grey)
      arm.position.set(sx * 0.13, 0.02, sz * 0.13)
      arm.rotation.y = Math.atan2(sx, sz) + (sx * sz > 0 ? 0 : Math.PI)
      g.add(arm)
      const motor = new THREE.Mesh(motorG, dark)
      motor.position.set(sx * 0.235, 0.045, sz * 0.235)
      g.add(motor)
      const rotor = new THREE.Mesh(rotG, rotM)
      rotor.position.set(sx * 0.235, 0.085, sz * 0.235)
      g.add(rotor)
      this.rotors.push(rotor)
    }
    // LED сзади
    this.led = new THREE.MeshBasicMaterial({ color: 0x30ff60 })
    const ledMesh = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), this.led)
    ledMesh.position.set(0, -0.04, 0.17)
    g.add(ledMesh)
    // антенки
    for (const ax of [-0.06, 0.06]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.14, 4), grey)
      ant.position.set(ax, 0.1, 0.13)
      ant.rotation.z = ax * 0.6
      g.add(ant)
    }
    g.position.copy(this.pos)
    g.rotation.y = this.yaw
    if (this.hi) { g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true }) }
    this.scene.add(g)
    this.mesh = g
  }
}
