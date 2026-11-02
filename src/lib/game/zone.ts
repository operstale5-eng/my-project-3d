// ============================================================
// Синяя зона (сжатие) и красная зона (бомбардировка)
// ============================================================

import * as THREE from 'three'
import { ZONE_PHASES, ISLAND_RADIUS } from './constants'
import type { ZonePhase } from './constants'

export type ZoneState = 'idle' | 'waiting' | 'shrinking' | 'final'

export class ZoneManager {
  center = new THREE.Vector2(0, 0)
  radius = ISLAND_RADIUS * 1.05
  prevCenter = new THREE.Vector2(0, 0)
  prevRadius = ISLAND_RADIUS * 1.05
  nextCenter = new THREE.Vector2(0, 0)
  nextRadius = ISLAND_RADIUS * 1.05

  phaseIndex = 0
  state: ZoneState = 'waiting'
  timer = ZONE_PHASES[0].wait
  rand: () => number

  wallMesh: THREE.Mesh
  nextWallMesh: THREE.Mesh

  // красная зона
  redCenter = new THREE.Vector2(0, 0)
  redRadius = 0
  redActive = false
  redTimer = 0
  redMesh: THREE.Mesh

  onPhaseChange?: (phase: number, total: number) => void
  onWarn?: () => void

  constructor(scene: THREE.Scene, rand: () => number) {
    this.rand = rand
    // Стена синей зоны
    const wallGeo = new THREE.CylinderGeometry(1, 1, 240, 64, 1, true)
    const wallMat = new THREE.MeshBasicMaterial({
      color: 0x2f7fd0, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false,
    })
    this.wallMesh = new THREE.Mesh(wallGeo, wallMat)
    this.wallMesh.position.set(0, 100, 0)
    scene.add(this.wallMesh)

    const nextMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false,
    })
    this.nextWallMesh = new THREE.Mesh(wallGeo.clone(), nextMat)
    this.nextWallMesh.position.set(0, 100, 0)
    this.nextWallMesh.visible = false
    scene.add(this.nextWallMesh)

    // красная зона (прозрачный красный цилиндр)
    const redGeo = new THREE.CylinderGeometry(1, 1, 240, 32, 1, true)
    const redMat = new THREE.MeshBasicMaterial({
      color: 0xd03020, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
    })
    this.redMesh = new THREE.Mesh(redGeo, redMat)
    this.redMesh.visible = false
    this.redMesh.position.set(0, 100, 0)
    scene.add(this.redMesh)

    this.planNext()
  }

  private currentPhase(): ZonePhase {
    return ZONE_PHASES[Math.min(this.phaseIndex, ZONE_PHASES.length - 1)]
  }

  private planNext() {
    const ph = this.currentPhase()
    // следующая зона внутри текущей
    const mul = ph.radiusMul
    this.nextRadius = this.radius * mul
    const maxOff = Math.max(0, this.radius - this.nextRadius) * 0.8
    const ang = this.rand() * Math.PI * 2
    const off = this.rand() * maxOff
    // держим центр в пределах острова
    let nx = this.center.x + Math.cos(ang) * off
    let nz = this.center.y + Math.sin(ang) * off
    const d = Math.hypot(nx, nz)
    const maxD = Math.max(0, ISLAND_RADIUS - this.nextRadius * 0.9)
    if (d > maxD && d > 0) { nx = nx / d * maxD; nz = nz / d * maxD }
    this.nextCenter.set(nx, nz)
  }

  get dps(): number {
    return this.currentPhase().dps
  }

  outside(x: number, z: number): boolean {
    return Math.hypot(x - this.center.x, z - this.center.y) > this.radius
  }

  distToEdge(x: number, z: number): number {
    return this.radius - Math.hypot(x - this.center.x, z - this.center.y)
  }

  // ближайшая безопасная точка (для ботов)
  safePoint(x: number, z: number): THREE.Vector2 {
    const d = Math.hypot(x - this.center.x, z - this.center.y)
    if (d < this.radius * 0.7) return new THREE.Vector2(x, z)
    const k = (this.radius * 0.6) / Math.max(1, d)
    return new THREE.Vector2(
      this.center.x + (x - this.center.x) * k,
      this.center.y + (z - this.center.y) * k,
    )
  }

  update(dt: number): { shrank: boolean } {
    let shrank = false
    // v14 БАГФИКС «вечный финал»: после последней фазы цикл
    // waiting→shrinking повторялся бесконечно — каждые ~20 с зона
    // «сжималась» ещё в 1000 раз и заново дёргала колбэки. Теперь
    // терминальное состояние: финальная точка — конец сжатий
    if (this.state === 'final') {
      this.updateRed(dt)
      return { shrank: false }
    }
    this.timer -= dt

    if (this.state === 'waiting' && this.timer <= 0) {
      // старт сжатия
      this.state = 'shrinking'
      this.timer = this.currentPhase().shrink
      this.prevCenter.copy(this.center)
      this.prevRadius = this.radius
      this.onWarn?.()
    } else if (this.state === 'shrinking') {
      const ph = this.currentPhase()
      const k = 1 - Math.max(0, this.timer) / ph.shrink
      this.center.lerpVectors(this.prevCenter, this.nextCenter, k)
      this.radius = this.prevRadius + (this.nextRadius - this.prevRadius) * k
      if (this.timer <= 0) {
        this.center.copy(this.nextCenter)
        this.radius = this.nextRadius
        this.phaseIndex = Math.min(this.phaseIndex + 1, ZONE_PHASES.length - 1)
        // v14: последняя фаза отыграна — стоп (не крутим её по кругу)
        if (this.phaseIndex >= ZONE_PHASES.length - 1) {
          this.state = 'final'
          this.timer = 0
          this.nextWallMesh.visible = false
        } else {
          this.state = 'waiting'
          this.timer = this.currentPhase().wait
        }
        this.planNext()
        shrank = true
        this.onPhaseChange?.(this.phaseIndex, ZONE_PHASES.length)
      }
    }

    // визуал
    this.wallMesh.position.set(this.center.x, 100, this.center.y)
    this.wallMesh.scale.set(this.radius, 1, this.radius)
    if (this.nextRadius < this.radius - 1) {
      this.nextWallMesh.visible = true
      this.nextWallMesh.position.set(this.nextCenter.x, 100, this.nextCenter.y)
      this.nextWallMesh.scale.set(this.nextRadius, 1, this.nextRadius)
    } else {
      this.nextWallMesh.visible = false
    }

    // красная зона: активируется в фазах ожидания
    this.updateRed(dt)
    return { shrank }
  }

  private updateRed(dt: number) {
    if (this.redActive) {
      this.redTimer -= dt
      if (this.redTimer <= 0) {
        this.redActive = false
        this.redMesh.visible = false
      }
    } else if (this.state === 'waiting' && this.phaseIndex >= 1 && this.rand() < dt * 0.011) {
      // редкий шанс активации
      const ang = this.rand() * Math.PI * 2
      const off = this.rand() * this.radius * 0.85
      this.redCenter.set(this.center.x + Math.cos(ang) * off, this.center.y + Math.sin(ang) * off)
      this.redRadius = 55
      this.redActive = true
      this.redTimer = 22
      this.redMesh.visible = true
      this.redMesh.position.set(this.redCenter.x, 100, this.redCenter.y)
      this.redMesh.scale.set(this.redRadius, 1, this.redRadius)
    }
  }

  inRed(x: number, z: number): boolean {
    if (!this.redActive) return false
    return Math.hypot(x - this.redCenter.x, z - this.redCenter.y) < this.redRadius
  }

  label(): string {
    const ph = this.currentPhase()
    if (this.state === 'final') return 'Финальная зона — решающий бой'
    if (this.state === 'waiting') {
      const m = Math.floor(this.timer / 60), s = Math.floor(this.timer % 60)
      return `Синяя зона сузится через ${m}:${s.toString().padStart(2, '0')}`
    }
    const m = Math.floor(Math.max(0, this.timer) / 60), s = Math.floor(Math.max(0, this.timer) % 60)
    return `Зона СУЖАЕТСЯ! ${m}:${s.toString().padStart(2, '0')}`
  }

  /** v14 БАГФИКС: у зоны не было dispose — материалы стен/красной
   * зоны никогда не освобождались (геометрии чистил обход сцены) */
  dispose(scene: THREE.Scene) {
    scene.remove(this.wallMesh)
    scene.remove(this.nextWallMesh)
    scene.remove(this.redMesh)
    this.wallMesh.geometry.dispose()
    this.nextWallMesh.geometry.dispose()
    this.redMesh.geometry.dispose()
    ;(this.wallMesh.material as THREE.Material).dispose()
    ;(this.nextWallMesh.material as THREE.Material).dispose()
    ;(this.redMesh.material as THREE.Material).dispose()
  }
}
