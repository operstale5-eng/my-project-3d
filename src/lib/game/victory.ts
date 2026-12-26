// victory.ts — v290 «ЭВАКУАЦИЯ ПОБЕДИТЕЛЯ»: кат-сцена в конце матча.
// Репорт юзера: «когда я выиграю в матче, на ровно в том месте, где
// я победил, прилетает вертолёт, оттуда выходит парень со сват-гайном
// (SWAT GUY из Mixamo — модель уже в игре: Swat.fbx) и делает салют
// (Salute.fbx, 54/54 треков на риг mixamorig — пруф v290_salute_check).
// Победитель бежит к вертолёту, останавливается у SWAT-парня, обычными
// шагами залезает в вертолёт (за ним SWAT), и вертолёт взлетает в даль.
// Вертолёт ВРЕМЕННЫЙ — тот же Ми-8 (mi8_heli.glb, копия группы, не
// игровой HelicopterSystem), потом заменим на другой.
import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'
import { loadSoldierKit, createSoldierVisual, type SoldierAnim, type SoldierClipName } from './soldier'
import { terrainHeight } from './world'

/** параметры кат-сцены (все тайминги — секунды) */
export const VICT = {
  heliDist: 260,       // спавн вертолёта: далеко за спиной победителя
  heliAlt: 65,         // высота подлёта
  approachT: 9.5,      // время подлёта (спойлер: плавное торможение)
  salutefxDelay: 0.4,  // пауза после посадки перед выходом SWAT
  swatWalkOut: 2.6,    // SWAT идёт от вертолёта к точке салюта
  saluteDur: 2.83,     // длительность Salute.fbx (замер пруфа)
  winnerRunT: 3.2,     // победитель бежит к SWAT
  winnerWalkT: 2.4,    // победитель идёт «обычными шагами» к люку
  swatFollowT: 1.6,    // SWAT за ним в вертолёт
  climbT: 1.8,         // победитель поднимается в салон (по трапу)
  liftT: 7.5,          // завис + разгон + уход в даль
  liftGain: 34,        // высота набора за liftT
  flyAway: 520,        // дистанция ухода
}

type Phase =
  | { k: 'idle' }
  | { k: 'approach'; t: number }
  | { k: 'swatOut'; t: number }
  | { k: 'salute'; t: number }
  | { k: 'winnerRun'; t: number }
  | { k: 'winnerWalk'; t: number }
  | { k: 'swatIn'; t: number }
  | { k: 'climb'; t: number }
  | { k: 'lift'; t: number }
  | { k: 'done'; t: number }

/**
 * Кат-сцена эвакуации. Создаёт СВОЮ копию Ми-8 и ДВУХ солдат
 * (SWAT-встречающий и модель победителя) — игровой вертолёт и
 * playerChar не трогаем. Победитель сажается «телеметрией»: игра
 * передаёт позицию/взгляд игрока на момент победы, дальше сцена
 * двигает модель сама.
 */
export class VictoryScene {
  private scene: THREE.Scene
  private group = new THREE.Group()
  private heli: THREE.Group | null = null
  private rotor: THREE.Object3D | null = null
  private tailRotor: THREE.Object3D | null = null
  private swat: THREE.Group | null = null
  private swatAnim: SoldierAnim | null = null
  private winner: THREE.Group | null = null
  private winnerAnim: SoldierAnim | null = null
  private mixer: THREE.AnimationMixer | null = null   // салют SWAT
  private saluteAction: THREE.AnimationAction | null = null
  private phase: Phase = { k: 'idle' }
  private t = 0
  private landX = 0; private landZ = 0; private landY = 0
  private startYaw = 0
  private heliStart = new THREE.Vector3()
  private heliLand = new THREE.Vector3()
  private salutPoint = new THREE.Vector3()
  private heliExit = new THREE.Vector3()   // точка у люка
  private onDone?: () => void
  private hi: boolean
  active = false
  disposed = false

  constructor(scene: THREE.Scene, hi: boolean) {
    this.scene = scene
    this.hi = hi
  }

  /** запустить кат-сцену в точке победы (мир → сцена сама всё построит) */
  async start(x: number, z: number, yaw: number, onDone?: () => void): Promise<void> {
    if (this.active || this.disposed) return
    this.active = true
    this.onDone = onDone
    this.t = 0
    this.phase = { k: 'approach', t: 0 }
    this.landX = x; this.landZ = z
    this.landY = terrainHeight(x, z)
    this.startYaw = yaw
    // вертолёт садится В 22 м от победителя (не на голову), носом на
    // победителя; подлетает ПРОТИВ взгляда игрока — видно приближение
    const back = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(-22)
    this.heliLand.set(x + back.x, this.landY, z + back.z)
    this.heliStart.copy(this.heliLand).add(new THREE.Vector3(-140, VICT.heliAlt, -190))
    this.heliExit.set(
      this.heliLand.x + Math.sin(yaw) * 3.4,
      this.heliLand.y,
      this.heliLand.z + Math.cos(yaw) * 3.4,
    )
    this.salutPoint.set(
      this.heliLand.x + Math.sin(yaw) * 7.5,
      this.heliLand.y,
      this.heliLand.z + Math.cos(yaw) * 7.5,
    )
    this.scene.add(this.group)

    // --- модель вертолёта (копия Ми-8, масштаб как в helicopter.ts) ---
    try {
      const g = await getGLTFLoader().loadAsync('/models/vehicles/mi8_heli.glb')
      if (this.disposed) return
      const bb = new THREE.Box3().setFromObject(g.scene)
      const sz = bb.getSize(new THREE.Vector3())
      const s = 18.2 / Math.max(sz.x, sz.z)
      const root = new THREE.Group()
      root.add(g.scene)
      root.scale.setScalar(s)
      const bb2 = new THREE.Box3().setFromObject(root)
      const c = bb2.getCenter(new THREE.Vector3())
      root.position.set(-c.x, -bb2.min.y + 0.12, -c.z)
      const holder = new THREE.Group()
      holder.rotation.y = -Math.PI / 2
      holder.add(root)
      holder.traverse(o => {
        const m = o as THREE.Mesh
        if (m.isMesh) m.castShadow = this.hi
      })
      this.heli = new THREE.Group()
      this.heli.add(holder)
      this.group.add(this.heli)
      this.heli.position.copy(this.heliStart)
      // винты — те же имена, что в helicopter.ts (hind_blade_spin /
      // huey_prop): имена нод из GLB
      let rotor: THREE.Object3D | null = null
      let tail: THREE.Object3D | null = null
      holder.traverse(o => {
        if (!rotor && /hind_blade_spin/i.test(o.name)) rotor = o
        if (!tail && /huey_prop/i.test(o.name)) tail = o
      })
      if (!rotor) {
        const cands: THREE.Object3D[] = []
        holder.traverse(o => { if (/blade/i.test(o.name)) cands.push(o) })
        if (cands.length) rotor = cands.reduce((a, b) => (b.getWorldPosition(new THREE.Vector3()).y > a.getWorldPosition(new THREE.Vector3()).y ? b : a), cands[0])
      }
      this.rotor = rotor
      this.tailRotor = tail
    } catch { /* без модели вертолёт невидим, но сцена живёт */ }

    // --- SWAT-встречающий + модель победителя (один и тот же Swat.fbx;
    // победитель — визуально «ты», SWAT — «встречающий с сват-гайном») ---
    try {
      const kit = await loadSoldierKit()
      if (this.disposed) return
      const mk = (): THREE.Group => {
        const ch = createSoldierVisual(kit!, 'fists', () => 0.5)
        ch.visible = true
        this.group.add(ch)
        return ch
      }
      this.swat = mk()
      this.swatAnim = (this.swat.userData.soldier ?? null) as SoldierAnim | null
      this.winner = mk()
      this.winnerAnim = (this.winner.userData.soldier ?? null) as SoldierAnim | null
      // Salute.fbx — отдельный клип юзера (не из SoldierKit): свой микшер
      if (kit && this.swat) {
        const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
        const sal = await new FBXLoader().loadAsync('/models/anims/Salute.fbx')
        if (this.disposed) return
        const clip = sal.animations.find(c => c.tracks.length > 0)
        if (clip && this.swat) {
          const model = this.swat.children[0] ?? this.swat
          this.mixer = new THREE.AnimationMixer(model)
          this.saluteAction = this.mixer.clipAction(clip)
          this.saluteAction.setLoop(THREE.LoopOnce, 1)
          this.saluteAction.clampWhenFinished = true
        }
      }
    } catch { /* солдаты факультативны */ }
    this.placeActors(0)
  }

  /** расстановка участников по фазе (t — локальное время фазы) */
  private placeActors(t: number): void {
    if (!this.swat || !this.winner) return
    const yaw = this.startYaw
    const lookAtHeli = Math.atan2(this.heliLand.x - this.landX, this.heliLand.z - this.landZ)
    // победитель стартует на месте победы, лицом к вертолёту
    const setActor = (g: THREE.Group, x: number, z: number, ry: number) => {
      g.position.set(x, this.landY, z)
      g.rotation.y = ry
    }
    const p = this.phase
    switch (p.k) {
      case 'approach':
      case 'swatOut':
      case 'salute':
        setActor(this.winner, this.landX, this.landZ, lookAtHeli)
        break
      case 'winnerRun': {
        // бег победителя к точке у SWAT (лерп по дуге — небольшой обход)
        const k = Math.min(1, t / VICT.winnerRunT)
        const ease = k * k * (3 - 2 * k)
        const x = this.landX + (this.salutPoint.x - 3.2 * Math.sin(yaw) - this.landX) * ease
        const z = this.landZ + (this.salutPoint.z - 3.2 * Math.cos(yaw) - this.landZ) * ease
        setActor(this.winner, x, z, lookAtHeli)
        break
      }
      case 'winnerWalk': {
        // «обычными шагами» от SWAT к люку
        const k = Math.min(1, t / VICT.winnerWalkT)
        const x = this.winner.position.x + (this.heliExit.x - this.winner.position.x) * 0.08
        const z = this.winner.position.z + (this.heliExit.z - this.winner.position.z) * 0.08
        setActor(this.winner, x, z, lookAtHeli)
        break
      }
      case 'climb': {
        // подъём в салон: у люка → внутрь/вверх
        const k = Math.min(1, t / VICT.climbT)
        const x = this.heliExit.x + (this.heliLand.x - this.heliExit.x) * k
        const z = this.heliExit.z + (this.heliLand.z - this.heliExit.z) * k
        this.winner.position.set(x, this.landY + k * 0.9, z)
        this.winner.rotation.y = lookAtHeli
        break
      }
      case 'lift':
      case 'done':
        // оба внутри: победитель «сидит» в салоне (клип sit), SWAT тоже
        this.winner.position.set(this.heliLand.x, this.landY + 1.0, this.heliLand.z)
        break
    }
    // SWAT: выходит из вертолёта при swatOut, салютует, уходит обратно
    switch (p.k) {
      case 'approach':
        setActor(this.swat, this.heliLand.x, this.heliLand.z, lookAtHeli)
        this.swat.visible = false
        break
      case 'swatOut': {
        this.swat.visible = true
        const k = Math.min(1, t / VICT.swatWalkOut)
        const ease = k
        const x = this.heliLand.x + (this.salutPoint.x - this.heliLand.x) * ease
        const z = this.heliLand.z + (this.salutPoint.z - this.heliLand.z) * ease
        setActor(this.swat, x, z, lookAtHeli)
        break
      }
      case 'salute':
      case 'winnerRun':
      case 'winnerWalk':
        setActor(this.swat, this.salutPoint.x, this.salutPoint.z, lookAtHeli)
        break
      case 'swatIn': {
        const k = Math.min(1, t / VICT.swatFollowT)
        const x = this.salutPoint.x + (this.heliLand.x - this.salutPoint.x) * k
        const z = this.salutPoint.z + (this.heliLand.z - this.salutPoint.z) * k
        setActor(this.swat, x, z, lookAtHeli)
        break
      }
      case 'climb':
      case 'lift':
      case 'done':
        this.swat.position.set(this.heliLand.x, this.landY + 1.0, this.heliLand.z)
        break
    }
  }

  /** клип для фазы (победитель) */
  private winnerClip(): SoldierClipName | null {
    switch (this.phase.k) {
      case 'approach': return 'aimIdle'
      case 'swatOut': return 'aimIdle'
      case 'salute': return 'aimIdle'
      case 'winnerRun': return 'run'
      case 'winnerWalk': return 'walk'
      case 'climb': return 'jumpUp'
      case 'lift': return 'sit'
      case 'done': return 'sit'
      default: return 'aimIdle'
    }
  }

  private swatClip(): SoldierClipName | null {
    switch (this.phase.k) {
      case 'swatOut': return 'walk'
      case 'salute': return null   // играет Salute (свой микшер)
      case 'winnerRun': return 'aimIdle'
      case 'winnerWalk': return 'aimIdle'
      case 'swatIn': return 'walk'
      case 'climb': return 'jumpUp'
      case 'lift': return 'sit'
      case 'done': return 'sit'
      default: return null   // невидим/в вертолёте
    }
  }

  update(dt: number, camY: number): void {
    if (!this.active || this.disposed) return
    this.t += dt
    const p = this.phase as { k: string; t: number }
    p.t += dt

    // вертолёт: подлёт → посадка → взлёт
    if (this.heli) {
      if (p.k === 'approach') {
        const k = Math.min(1, p.t / VICT.approachT)
        // плавное торможение (ease-out) + снижение к площадке
        const ease = 1 - Math.pow(1 - k, 2.2)
        this.heli.position.lerpVectors(this.heliStart, this.heliLand, ease)
        this.heli.position.y = this.heliLand.y + VICT.heliAlt * (1 - ease) + Math.sin(k * Math.PI) * 6
        // нос к площадке
        const dir = new THREE.Vector3().subVectors(this.heliLand, this.heli.position)
        if (dir.lengthSq() > 1) this.heli.rotation.y = Math.atan2(dir.x, dir.z) - Math.PI / 2
        this.heli.rotation.z = Math.sin(k * Math.PI * 2) * 0.05
      } else if (p.k === 'lift' || p.k === 'done') {
        const k = Math.min(1, p.t / VICT.liftT)
        const ease = k * k * (3 - 2 * k)
        this.heli.position.set(
          this.heliLand.x - 140 * ease,
          this.heliLand.y + VICT.liftGain * Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5),
          this.heliLand.z - VICT.flyAway * ease,
        )
        this.heli.rotation.y += dt * 0.6
        this.heli.rotation.z = -0.12 * ease
      } else {
        // стоит на земле (посадка) — микропросадка шасси
        this.heli.position.y = this.heliLand.y
      }
      // винты крутятся ВСЕГДА (прилёт/посадка/взлёт)
      if (this.rotor) this.rotor.rotation.y += dt * 28
      if (this.tailRotor) this.tailRotor.rotation.x += dt * 34
    }

    // смены фаз
    const next = (): void => {
      switch (p.k) {
        case 'approach': this.phase = { k: 'swatOut', t: 0 }; break
        case 'swatOut': this.phase = { k: 'salute', t: 0 }
          // старт Salute.fbx
          this.saluteAction?.reset().play()
          break
        case 'salute': this.phase = { k: 'winnerRun', t: 0 }; break
        case 'winnerRun': this.phase = { k: 'winnerWalk', t: 0 }; break
        case 'winnerWalk': this.phase = { k: 'swatIn', t: 0 }; break
        case 'swatIn': this.phase = { k: 'climb', t: 0 }; break
        case 'climb': this.phase = { k: 'lift', t: 0 }
          this.onDone?.()   // экран итогов можно показывать с начала взлёта
          break
        case 'lift': this.phase = { k: 'done', t: 0 }; break
        case 'done': break
      }
    }
    const dur: Record<string, number> = {
      approach: VICT.approachT,
      swatOut: VICT.swatWalkOut,
      salute: VICT.saluteDur,
      winnerRun: VICT.winnerRunT,
      winnerWalk: VICT.winnerWalkT,
      swatIn: VICT.swatFollowT,
      climb: VICT.climbT,
      lift: VICT.liftT,
      done: Infinity,
    }
    if (p.t >= (dur[p.k] ?? Infinity)) next()
    // «winnerWalk» — экспоненциальное приближение к люку: считаем
    // завершённым, когда близко (см. placeActors: 0.08/кадр — за
    // winnerWalkT дойдёт; страховка по времени уже есть в dur)
    this.placeActors(p.t)

    // анимации солдат: клипы переключаем напрямую (кроссфейд как в
    // soldier.ts CROSSFADE), поза-машина ботов не нужна — сцена сама
    // знает, что играет (winnerClip/swatClip по фазе)
    const playClip = (anim: SoldierAnim | null, clip: SoldierClipName | null) => {
      if (!anim || !clip) return
      if (anim.current === clip) { anim.mixer.update(dt); return }
      const next = anim.actions[clip]
      if (!next) { anim.mixer.update(dt); return }
      const prev = anim.current ? anim.actions[anim.current] : null
      next.reset()
      next.fadeIn(0.14)
      next.play()
      if (prev) prev.fadeOut(0.14)
      anim.current = clip
      anim.mixer.update(dt)
    }
    playClip(this.winnerAnim, this.winnerClip())
    playClip(this.swatAnim, this.swatClip())
    // Salute-микшер SWAT (перекрывает позу солдата)
    if (this.mixer && (p.k === 'salute' || (this.saluteAction?.isRunning() ?? false))) this.mixer.update(dt)
    else if (this.mixer && p.k === 'swatOut') this.mixer.update(dt)
  }

  dispose(): void {
    this.disposed = true
    this.active = false
    this.scene.remove(this.group)
    this.group.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.geometry?.dispose?.()
      }
    })
    this.heli = null
    this.swat = null
    this.winner = null
    this.mixer = null
  }
}
