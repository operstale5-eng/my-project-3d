// ============================================================
// Синяя зона (сжатие) и красная зона (бомбардировка)
// ============================================================

import * as THREE from 'three'
import { ZONE_PHASES, ISLAND_RADIUS } from './constants'
import type { ZonePhase } from './constants'
import { waterSurfaceAt, terrainHeight } from './world'

/** v59 БАГФИКС «финал в море»: притягивает точку к ближайшей СУШЕ
 *  (шаг 15 м к центру острова, лимит 750 м — паттерн nearestDryLand
 *  из десанта v57). Центр зоны/красного круга, вставший в океане
 *  или в чаше «ТИХОГО», делал финал лотереей RNG: игрок плавал без
 *  укрытий, а не-плавающие боты толпились на берегу и умирали от
 *  яда без единого выстрела. Используется ТОЛЬКО для точек-центров
 *  (круги фаз 1–3 всё равно накрывают воду частями — это норма) */
function snapToDryLand(x: number, z: number): { x: number; z: number } {
  let px = x, pz = z
  for (let r = 0; r <= 750; r += 15) {
    if (waterSurfaceAt(px, pz) === null && terrainHeight(px, pz) > 0.6) return { x: px, z: pz }
    const d = Math.hypot(px, pz) || 1
    px -= px / d * 15
    pz -= pz / d * 15
  }
  return { x: px, z: pz }
}

export type ZoneState = 'idle' | 'waiting' | 'shrinking' | 'final'

/** v18 «БАРРАЖ»: стадия красной зоны — предупреждение (сирена,
 * круг пульсирует) → обстрел (снаряды со свистом) → гашение */
export type RedStage = 'idle' | 'warn' | 'barrage'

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
  redStage: RedStage = 'idle'
  redMesh: THREE.Mesh

  onPhaseChange?: (phase: number, total: number) => void
  onWarn?: () => void
  /** v18: красная зона активировалась (аргумент — игрок внутри?) */
  onRedStart?: (playerInside: boolean, px: number, pz: number) => void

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
    // v59: следующий центр — только на СУШУ (см. snapToDryLand):
    // раньше чисто геометрический дрейф за 8 фаз легко уводил его
    // на 500–600 м в заливы/океан или в середину «ТИХОГО» — финал
    // решал RNG, а не бой. Двигаем К ЦЕНТРУ карты (там суша выше 0.6
    // гарантирована) — maxD-ограничение остаётся честным
    {
      const dry = snapToDryLand(nx, nz)
      nx = dry.x
      nz = dry.z
    }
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
    // v59: точка-цель бота — на СУШЕ (snapToDryLand): мокрый safePoint
    // отправлял к берегу с «утопленниками-робинзонами» (класс v57)
    const dry = snapToDryLand(
      this.center.x + (x - this.center.x) * k,
      this.center.y + (z - this.center.y) * k,
    )
    return new THREE.Vector2(dry.x, dry.z)
  }

  update(dt: number, playerPos?: THREE.Vector3): { shrank: boolean } {
    let shrank = false
    // v14 БАГФИКС «вечный финал»: после последней фазы цикл
    // waiting→shrinking повторялся бесконечно — каждые ~20 с зона
    // «сжималась» ещё в 1000 раз и заново дёргала колбэки. Теперь
    // терминальное состояние: финальная точка — конец сжатий
    if (this.state === 'final') {
      this.updateRed(dt, playerPos)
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
        // v54 БАГФИКС «мёртвая 8-я фаза»: инкремент ДО проверки
        // «последняя ли» убивал саму фазу №7 (wait 10 + shrink 10 +
        // radiusMul 0.001, dps 24): как только phaseIndex ДОСТИГАЛ
        // 7, state сразу становился 'final' — зона навсегда
        // останавливалась на радиусе 9.57 м, «коллапс в точку»
        // не играл НИКОГДА (матч висел в кружке 9.6 м). Теперь
        // терминальное состояние ставится только когда ЗАВЕРШИЛАСЬ
        // последняя фаза (radiusMul 0.001 → честная точка)
        const finishedPhase = this.phaseIndex
        this.phaseIndex = Math.min(this.phaseIndex + 1, ZONE_PHASES.length - 1)
        // v14: последняя фаза ОТЫГРАНА — стоп (не крутим по кругу)
        if (finishedPhase >= ZONE_PHASES.length - 1) {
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
    this.updateRed(dt, playerPos)
    return { shrank }
  }

  /** v18: идёт ли ОБСТРЕЛ (снаряды падают только в этой стадии) */
  get bombing(): boolean { return this.redActive && this.redStage === 'barrage' }

  private updateRed(dt: number, playerPos?: THREE.Vector3) {
    if (this.redActive) {
      this.redTimer -= dt
      // v18 «БАРРАЖ»: предупреждение 8 с (сирена, круг пульсирует)
      // → обстрел 20 с. До v18 снаряды начинали падать мгновенно —
      // игрок не успевал среагировать, а боты просто гибли на месте
      if (this.redStage === 'warn' && this.redTimer <= 0) {
        this.redStage = 'barrage'
        this.redTimer = 20
      } else if (this.redStage === 'barrage' && this.redTimer <= 0) {
        this.redActive = false
        this.redStage = 'idle'
        this.redMesh.visible = false
      }
      // пульсация купола: предупреждение — тревожно часто,
      // обстрел — редкие «удары сердца»
      if (this.redMesh.visible) {
        const mat = this.redMesh.material as THREE.MeshBasicMaterial
        const ph = this.redStage === 'warn' ? 4.5 : 1.4
        mat.opacity = 0.16 + 0.13 * (0.5 + 0.5 * Math.sin(performance.now() / 1000 * Math.PI * 2 * ph))
      }
    } else if (this.state === 'waiting' && this.phaseIndex >= 1 && this.rand() < dt * 0.011) {
      // редкий шанс активации
      const ang = this.rand() * Math.PI * 2
      const off = this.rand() * this.radius * 0.85
      let rx = this.center.x + Math.cos(ang) * off
      let rz = this.center.y + Math.sin(ang) * off
      // v59: красный круг — на СУШЕ: барраж «в никуда» над водой
      // не задевал никого, а боты в redflee бежали ОТ него в океан
      // и стояли там статуями до конца обстрела
      {
        const dry = snapToDryLand(rx, rz)
        rx = dry.x; rz = dry.z
      }
      this.redCenter.set(rx, rz)
      this.redRadius = 55
      this.redActive = true
      this.redStage = 'warn'
      this.redTimer = 8
      this.redMesh.visible = true
      this.redMesh.position.set(this.redCenter.x, 100, this.redCenter.y)
      this.redMesh.scale.set(this.redRadius, 1, this.redRadius)
      const inside = !!playerPos && Math.hypot(playerPos.x - this.redCenter.x, playerPos.z - this.redCenter.y) < this.redRadius
      this.onRedStart?.(inside, this.redCenter.x, this.redCenter.y)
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
