// victory.ts — v291 «ЭВАКУАЦИЯ ПОБЕДИТЕЛЯ · РЕЖИССЁРСКАЯ ВЕРСИЯ».
// Репорт юзера (полный сценарий по секундам, 68 секунд — «можешь
// сделать больше минуты для погружения»):
//   0-25с  камера ЖЁСТКО на вертолёте: он заводится и улетает,
//          камера приклеена к нему
//   25-30с камера ОСТАНАВЛИВАЕТСЯ на месте, вертолёт уходит дальше
//   30-40с камера переключается ВНИЗ, в ДРУГУЮ локацию — вертолёт
//          пролетает там (видно приближение издалека)
//   40-50с камера на персонаже юзера: он бежит к вертолёту, камера
//          за спиной ~5 м, преследует и ОБГОНЯЕТ его на 5 м
//   до 50с вертолёт МЯГКО опускается (приземлился к 50-й секунде)
//   50-56с камера с ПРАВОГО БОКА, посередине-внизу, видны в полный
//          рост персонаж и SWAT; бег → шаг → остановка у SWAT,
//          SWAT исполняет СВОЮ анимацию (Salute.fbx), садятся
//   56-68с взлёт и уход в даль
// ФИКСЫ v291 по репорту:
//   - вертолёт ПРОВАЛИЛСЯ ПОД ЗЕМЛЮ → было terrainHeight (аналитика),
//     теперь groundHeight (видимый меш, v179-семплер) + посадочная
//     площадка ищется на РОВНОМ месте (перепад высот < 2.5 м в
//     радиусе 9 м, вода/дыры отсеиваются)
//   - SWAT-парень был НЕВИДИМ → стоял внутри вертолёта до середины
//     сцены; теперь выходит сразу при приземлении и виден в полный
//     рост в плане 5
//   - персонажем УПРАВЛЯЛ юзер → сцена сама двигает модель, ввод
//     игрока отключён (game.ts гейтит player.update по victoryLock),
//     камера принадлежит сцене до самого конца
// Вертолёт ВРЕМЕННЫЙ (Ми-8) — потом заменим, как договорились.
import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'
import { loadSoldierKit, createSoldierVisual, type SoldierAnim, type SoldierClipName } from './soldier'
import { groundHeight } from './bridges'

/** тайминги кат-сцены (секунды от старта сцены) */
export const VICT = {
  tEngine: 3.5,      // 0-3.5: вертолёт заводится (винты раскручиваются)
  tFreeze: 5,        // 25-30: камера замирает, вертолёт уходит
  tFlyBy: 10,        // 30-40: пролёт в «другой локации»
  tRun: 10,          // 40-50: бег победителя + мягкая посадка к 50-й
  tMeet: 6,          // 50-56: шаг → стоп → Salute → садятся
  tLift: 12,         // 56-68: взлёт и уход
  // ИТОГО: 68 секунд («больше минуты для погружения»)
  heliAlt: 55,       // крейсерская высота перелёта
  flyByDist: 900,    // длина пролёта в «другой локации»
  camBack: 5,        // камера за спиной: 5 м (репорт)
  salutPointOff: 8,  // SWAT встречает в 8 м от вертолёта
  resultAt: 63,      // секунда, когда показываем экран итогов
}

/** позиция+взгляд камеры сцены (game.ts применяет, пока active) */
export interface VictCam {
  x: number; y: number; z: number
  tx: number; ty: number; tz: number   // lookAt
}

/**
 * Режиссёрская кат-сцена. Полностью владеет камерой (game.ts
 * применяет this.cam, пока active), двигает ДВА вертолёта (уходящий
 * и садящийся) и двух солдат (SWAT-встречающий + модель победителя).
 * Игровой Ми-8 и playerChar не трогаем; ввод игрока отключён.
 */
export class VictoryScene {
  private scene: THREE.Scene
  private group = new THREE.Group()
  private heli: THREE.Group & { __rotor: THREE.Object3D | null; __tail: THREE.Object3D | null } = (() => { const g = new THREE.Group() as THREE.Group & { __rotor: THREE.Object3D | null; __tail: THREE.Object3D | null }; g.__rotor = null; g.__tail = null; return g })()
  private heli2: THREE.Group & { __rotor: THREE.Object3D | null; __tail: THREE.Object3D | null } = (() => { const g = new THREE.Group() as THREE.Group & { __rotor: THREE.Object3D | null; __tail: THREE.Object3D | null }; g.__rotor = null; g.__tail = null; return g })()
  private rotor: THREE.Object3D | null = null
  private rotor2: THREE.Object3D | null = null
  private tailRotor: THREE.Object3D | null = null
  private tailRotor2: THREE.Object3D | null = null
  private swat: THREE.Group | null = null
  private swatAnim: SoldierAnim | null = null
  private winner: THREE.Group | null = null
  private winnerAnim: SoldierAnim | null = null
  private saluteMixer: THREE.AnimationMixer | null = null
  private saluteAction: THREE.AnimationAction | null = null
  private salutePlayed = false

  active = false
  disposed = false
  /** секунд с начала сцены */
  t = 0
  /** камера сцены */
  cam: VictCam = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 }
  /** пора показывать экран итогов (63-я секунда — в середине взлёта) */
  get showResult(): boolean { return this.t >= VICT.resultAt }

  // ключевые точки маршрутов
  private startBase = new THREE.Vector3()   // где стоял победитель
  private lz = new THREE.Vector3()          // площадка приземления
  private lzYaw = 0                         // курс вертолёта на посадке
  private heli1A = new THREE.Vector3()      // уходящий: старт
  private heli1B = new THREE.Vector3()      // уходящий: финиш
  private flyFrom = new THREE.Vector3()     // пролёт: откуда
  private flyTo = new THREE.Vector3()       // пролёт: куда (+ подлёт к LZ)
  private freezeCamPos = new THREE.Vector3()
  private freezeCamSet = false
  private winnerStart = new THREE.Vector3()
  /** v292: ключевые точки посчитаны в start() — можно обновляться */
  private lzOk = false
  private swatPos = new THREE.Vector3()
  private heliDoorSide = new THREE.Vector3()   // точка у борта
  private onDone?: () => void
  private hi: boolean

  constructor(scene: THREE.Scene, hi: boolean) {
    this.scene = scene
    this.hi = hi
  }

  /** найти РОВНУЮ площадку рядом с (x,z): перепад < 2.5 м в r=9 м,
   *  вода/дыры отсеиваются (фикс «вертолёт провалился под землю») */
  private findLZ(x: number, z: number): THREE.Vector3 {
    let best = new THREE.Vector3(x, groundHeight(x, z, 999), z)
    let bestScore = Infinity
    for (let ring = 0; ring <= 4; ring++) {
      const r = 12 + ring * 13
      const steps = 8
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2 + ring * 0.7
        const cx = x + Math.cos(a) * r
        const cz = z + Math.sin(a) * r
        const c = groundHeight(cx, cz, 999)
        if (!isFinite(c) || c < 0.5) continue   // вода/дыра — мимо
        let mn = c, mx = c
        let ok = true
        for (const [ox, oz] of [[9, 0], [-9, 0], [0, 9], [0, -9]] as const) {
          const h = groundHeight(cx + ox, cz + oz, 999)
          if (!isFinite(h) || h < 0.5) { ok = false; break }
          mn = Math.min(mn, h); mx = Math.max(mx, h)
        }
        if (!ok) continue
        const score = (mx - mn) + r * 0.04
        if (mx - mn < 2.5 && score < bestScore) {
          bestScore = score
          best = new THREE.Vector3(cx, c, cz)
        }
        if (bestScore < 0.35) return best   // почти идеал — хватит
      }
    }
    return best
  }

  /** запустить кат-сцену в точке победы */
  async start(x: number, z: number, yaw: number, onDone?: () => void): Promise<void> {
    if (this.active || this.disposed) return
    this.active = true
    this.onDone = onDone
    this.t = 0
    this.salutePlayed = false
    this.freezeCamSet = false
    this.lzOk = false

    // база: где стоял победитель (ПО МЕШУ — фикс провала под землю)
    this.startBase.set(x, groundHeight(x, z, 999), z)
    this.winnerStart.copy(this.startBase)

    // площадка: ровная, подальше от победителя (вертолёту нужно
    // место; финальный план видит обоих в полный рост)
    this.lz.copy(this.findLZ(x, z))
    this.lzYaw = Math.atan2(this.startBase.x - this.lz.x, this.startBase.z - this.lz.z)

    // направление вертолёт → победитель (по нему встреча и выход)
    const toWin = new THREE.Vector3().subVectors(this.startBase, this.lz)
    toWin.y = 0
    if (toWin.lengthSq() < 1) toWin.set(Math.sin(yaw), 0, Math.cos(yaw))
    toWin.normalize()
    this.swatPos.copy(this.lz).addScaledVector(toWin, VICT.salutPointOff)
    this.swatPos.y = groundHeight(this.swatPos.x, this.swatPos.z, 999)
    if (!isFinite(this.swatPos.y)) this.swatPos.y = this.lz.y
    this.heliDoorSide.copy(this.lz).addScaledVector(toWin, 2.6)
    this.heliDoorSide.y = this.lz.y

    // уходящий вертолёт: стартует у площадки, уходит в сторону моря
    const dir1 = new THREE.Vector3(Math.sin(yaw + 2.4), 0, Math.cos(yaw + 2.4)).normalize()
    this.heli1A.copy(this.lz).addScaledVector(dir1, -26)
    this.heli1A.y = this.lz.y + 3
    this.heli1B.copy(this.lz).addScaledVector(dir1, 760)
    this.heli1B.y = this.lz.y + VICT.heliAlt

    // пролёт в «другой локации»: 640 м в сторону, мимо контрольной
    // точки; оттуда же вертолёт пойдёт на посадку
    const fbDir = new THREE.Vector3(Math.sin(yaw - 1.2), 0, Math.cos(yaw - 1.2)).normalize()
    const fbMid = this.lz.clone().addScaledVector(fbDir, 640)
    fbMid.y = this.lz.y + VICT.heliAlt
    this.flyFrom.copy(fbMid).addScaledVector(fbDir, -VICT.flyByDist / 2)
    this.flyTo.copy(fbMid).addScaledVector(fbDir, VICT.flyByDist / 2)
    this.lzOk = true   // v292: точки готовы, update() может работать

    this.scene.add(this.group)

    // --- модели: два вертолёта + солдаты ---
    try {
      const g = await getGLTFLoader().loadAsync('/models/vehicles/mi8_heli.glb')
      if (this.disposed) return
      const buildHeli = (): THREE.Group & { __rotor: THREE.Object3D | null; __tail: THREE.Object3D | null } => {
        const bb = new THREE.Box3().setFromObject(g.scene)
        const sz = bb.getSize(new THREE.Vector3())
        const s = 18.2 / Math.max(sz.x, sz.z)
        const root = new THREE.Group()
        root.add(g.scene.clone(true))
        root.scale.setScalar(s)
        const bb2 = new THREE.Box3().setFromObject(root)
        const c = bb2.getCenter(new THREE.Vector3())
        root.position.set(-c.x, -bb2.min.y + 0.12, -c.z)
        const holder = new THREE.Group()
        holder.rotation.y = -Math.PI / 2   // нос модели +X → +Z
        holder.add(root)
        holder.traverse(o => {
          const m = o as THREE.Mesh
          if (m.isMesh) m.castShadow = this.hi
        })
        const heli = new THREE.Group() as THREE.Group & { __rotor: THREE.Object3D | null; __tail: THREE.Object3D | null }
        heli.__rotor = null; heli.__tail = null
        heli.add(holder)
        holder.traverse(o => {
          if (!heli.__rotor && /hind_blade_spin/i.test(o.name)) heli.__rotor = o
          if (!heli.__tail && /huey_prop/i.test(o.name)) heli.__tail = o
        })
        return heli
      }
      this.heli = buildHeli()
      this.heli2 = buildHeli()
      this.rotor = this.heli.__rotor; this.tailRotor = this.heli.__tail
      this.rotor2 = this.heli2.__rotor; this.tailRotor2 = this.heli2.__tail
      this.group.add(this.heli, this.heli2)
      this.heli.position.copy(this.heli1A)
      this.heli2.visible = false
    } catch { /* модель не загрузилась — камера и солдаты всё равно играют */ }

    // --- солдаты (SWAT-встречающий + победитель) ---
    try {
      const kit = await loadSoldierKit()
      if (this.disposed) return
      if (kit) {
        this.winner = createSoldierVisual(kit, 'fists', () => 0.5)
        this.swat = createSoldierVisual(kit, 'fists', () => 0.5)
        this.winnerAnim = (this.winner.userData.soldier ?? null) as SoldierAnim | null
        this.swatAnim = (this.swat.userData.soldier ?? null) as SoldierAnim | null
        this.group.add(this.winner, this.swat)
        this.winner.position.copy(this.winnerStart)
        this.winner.rotation.y = Math.atan2(this.lz.x - this.winnerStart.x, this.lz.z - this.winnerStart.z)
        this.swat.position.copy(this.lz)
        this.swat.visible = false
        // Salute.fbx — «парень с сват-гайном исполняет свою анимацию»
        const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
        const sal = await new FBXLoader().loadAsync('/models/anims/Salute.fbx')
        if (this.disposed) return
        const clip = (sal.animations || []).find(c => c.tracks.length > 0)
        if (clip && this.swat) {
          const model = this.swat.children[0] ?? this.swat
          this.saluteMixer = new THREE.AnimationMixer(model)
          this.saluteAction = this.saluteMixer.clipAction(clip)
          this.saluteAction.setLoop(THREE.LoopOnce, 1)
          this.saluteAction.clampWhenFinished = true
        }
      }
    } catch { /* солдаты факультативны */ }
    this.update(0)
  }

  /** клип победителя по секунде сцены */
  private winnerClip(): SoldierClipName {
    const t = this.t
    if (t < 40) return 'aimIdle'
    if (t < 50) return 'run'
    if (t < 51.5) return 'walk'          // бег → шаг
    if (t < 54) return 'aimIdle'         // остановка у SWAT
    return 'sit'                          // садится в вертолёт
  }

  /** клип SWAT по секунде сцены */
  private swatClip(): SoldierClipName {
    const t = this.t
    if (t < 50) return 'aimIdle'
    if (t < 52.5) return 'walk'          // вышел навстречу
    if (t < 55) return 'aimIdle'         // стоит и салютует (Salute-микшер)
    return 'sit'                          // сел
  }

  private playClip(anim: SoldierAnim | null, clip: SoldierClipName, dt: number): void {
    if (!anim) return
    if (anim.current !== clip) {
      const next = anim.actions[clip]
      if (next) {
        const prev = anim.current ? anim.actions[anim.current] : null
        next.reset()
        next.fadeIn(0.18)
        next.play()
        if (prev) prev.fadeOut(0.18)
        anim.current = clip
      }
    }
    anim.mixer.update(dt)
  }

  update(dt: number): void {
    if (!this.active || this.disposed) return
    this.t += dt
    const t = this.t

    // v292 КРАШ-ФИКС: старт() асинхронный (модели грузятся), а кадры
    // уже идут. Ключевые точки считаются в start() СРАЗУ до загрузки
    // моделей — но если сцена стартует не из start() (крайний случай),
    // уходим в безопасное ожидание, а не в краш кадра
    if (!this.lzOk) {
      // точки не готовы: камера стоит на месте победы, ждём start()
      this.cam.x = 0; this.cam.y = 0; this.cam.z = 0
      this.cam.tx = 0; this.cam.ty = 0; this.cam.tz = -1
      return
    }

    // ============ УХОДЯЩИЙ ВЕРТОЛЁТ (камера 0-30с) ============
    {
      const spin = Math.min(1, t / VICT.tEngine)   // заводка винтов
      this.heli.visible = t < 30.5
      if (t < VICT.tEngine) {
        this.heli.position.copy(this.heli1A)
        this.heli.rotation.y = this.lzYaw
        this.heli.rotation.z = 0
      } else if (t < 25) {
        // взлёт + разгон (ease-in): камера жёстко приклеена
        const k = Math.min(1, (t - VICT.tEngine) / (25 - VICT.tEngine))
        const ease = k * k * (3 - 2 * k)
        this.heli.position.lerpVectors(this.heli1A, this.heli1B, ease)
        this.heli.position.y = this.heli1A.y + (this.heli1B.y - this.heli1A.y) * ease + Math.sin(k * Math.PI) * 7
        const d = new THREE.Vector3().subVectors(this.heli1B, this.heli1A)
        this.heli.rotation.y = Math.atan2(d.x, d.z) - Math.PI / 2
        this.heli.rotation.z = -0.15 * ease
      } else if (t < 30) {
        // камера замерла — вертолёт уходит дальше по курсу
        const k = (t - 25) / 5
        this.heli.position.lerpVectors(this.heli1A, this.heli1B, 1 + k * 0.55)
      }
      if (this.rotor) this.rotor.rotation.y += dt * 30 * Math.max(0.15, spin)
      if (this.tailRotor) this.tailRotor.rotation.x += dt * 36 * Math.max(0.15, spin)
    }

    // ============ САДЯЩИЙСЯ ВЕРТОЛЁТ (30-68с) ============
    {
      this.heli2.visible = t >= 29.5
      if (t < 40) {
        // пролёт мимо контрольной точки в «другой локации»
        const k = Math.min(1, Math.max(0, (t - 30) / VICT.tFlyBy))
        this.heli2.position.lerpVectors(this.flyFrom, this.flyTo, k)
        const d = new THREE.Vector3().subVectors(this.flyTo, this.flyFrom)
        this.heli2.rotation.y = Math.atan2(d.x, d.z) - Math.PI / 2
        this.heli2.rotation.z = -0.16
      } else if (t < 50) {
        // подлёт к площадке и МЯГКАЯ посадка ровно к 50-й секунде
        const k = Math.min(1, (t - 40) / VICT.tRun)
        const ease = 1 - Math.pow(1 - k, 2.4)   // мягкое торможение
        this.heli2.position.lerpVectors(this.flyTo, this.lz, ease)
        this.heli2.position.y = THREE.MathUtils.lerp(this.flyTo.y, this.lz.y, ease)
        const d2 = new THREE.Vector3().subVectors(this.lz, this.heli2.position)
        if (d2.lengthSq() > 9) this.heli2.rotation.y = Math.atan2(d2.x, d2.z) - Math.PI / 2
        else this.heli2.rotation.y = this.lzYaw
        this.heli2.rotation.z = -0.16 * (1 - ease)
      } else if (t < 56) {
        // стоит на площадке (посадка по МЕШУ — не провалится)
        this.heli2.position.copy(this.lz)
        this.heli2.rotation.y = this.lzYaw
        this.heli2.rotation.z = 0
      } else {
        // взлёт в даль (56-68с): набор высоты + разгон + крен
        const k = Math.min(1, (t - 56) / VICT.tLift)
        const ease = k * k * (3 - 2 * k)
        const away = new THREE.Vector3(
          this.lz.x - this.startBase.x, 0, this.lz.z - this.startBase.z).normalize()
        if (!isFinite(away.x)) away.set(Math.sin(this.lzYaw), 0, Math.cos(this.lzYaw))
        this.heli2.position.copy(this.lz).addScaledVector(away, 680 * ease)
        this.heli2.position.y = this.lz.y + 140 * Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.5)
        this.heli2.rotation.y = Math.atan2(away.x, away.z) - Math.PI / 2
        this.heli2.rotation.z = -0.18 * ease
      }
      if (this.rotor2) this.rotor2.rotation.y += dt * 30
      if (this.tailRotor2) this.tailRotor2.rotation.x += dt * 36
    }

    // ============ ПОБЕДИТЕЛЬ (модель; юзер НЕ управляет) ============
    if (this.winner) {
      this.winner.visible = t < 57.5
      if (t < 40) {
        this.winner.position.copy(this.winnerStart)
        const look = t < 30 ? this.heli.position : this.lz
        this.winner.rotation.y = Math.atan2(look.x - this.winnerStart.x, look.z - this.winnerStart.z)
      } else if (t < 50) {
        // БЕЖИТ к вертолёту — к 50-й секунде около SWAT
        const k = Math.min(1, (t - 40) / VICT.tRun)
        const target = this.swatPos.clone().addScaledVector(
          new THREE.Vector3().subVectors(this.winnerStart, this.swatPos).setY(0).normalize(), 2.2)
        this.winner.position.lerpVectors(this.winnerStart, target, k)
        this.winner.position.y = groundHeight(this.winner.position.x, this.winner.position.z, 999)
        this.winner.rotation.y = Math.atan2(this.lz.x - this.winner.position.x, this.lz.z - this.winner.position.z)
      } else if (t < 51.5) {
        // ШАГ — «из бега переключиться к шагу»
        const k = (t - 50) / 1.5
        const from = this.winner.position.clone()
        this.winner.position.lerpVectors(from, this.swatPos, k * 0.85)
        this.winner.position.y = groundHeight(this.winner.position.x, this.winner.position.z, 999)
      } else if (t < 54) {
        // ОСТАНОВИЛСЯ у парня с сват-гайном, лицом к нему
        const off = new THREE.Vector3().subVectors(this.winnerStart, this.swatPos).setY(0).normalize()
        this.winner.position.copy(this.swatPos).addScaledVector(off, 1.7)
        this.winner.position.y = groundHeight(this.winner.position.x, this.winner.position.z, 999)
        this.winner.rotation.y = Math.atan2(this.swatPos.x - this.winner.position.x, this.swatPos.z - this.winner.position.z)
      } else if (t < 55.5) {
        // «обычными шагами» к борту вертолёта
        const k = (t - 54) / 1.5
        const from = this.winner.position.clone()
        this.winner.position.lerpVectors(from, this.heliDoorSide, k)
        this.winner.position.y = this.lz.y + k * 0.55
        this.winner.rotation.y = Math.atan2(this.heliDoorSide.x - from.x, this.heliDoorSide.z - from.z)
      } else if (t < 57.5) {
        this.winner.position.copy(this.heliDoorSide)
        this.winner.position.y = this.lz.y + 0.6
      }
    }

    // ============ SWAT (модель) ============
    if (this.swat) {
      this.swat.visible = t >= 49.5 && t < 57.5
      if (t >= 49.5 && t < 52.5) {
        // вышел из вертолёта навстречу (виден СРАЗУ — фикс «не увидел»)
        const k = (t - 49.5) / 3
        this.swat.position.lerpVectors(this.heliDoorSide, this.swatPos, k)
        this.swat.position.y = groundHeight(this.swat.position.x, this.swat.position.z, 999)
        this.swat.rotation.y = Math.atan2(this.winnerStart.x - this.swat.position.x, this.winnerStart.z - this.swat.position.z)
      } else if (t >= 52.5 && t < 57.5) {
        this.swat.position.copy(this.swatPos)
        const wp = this.winner?.position
        if (wp) this.swat.rotation.y = Math.atan2(wp.x - this.swatPos.x, wp.z - this.swatPos.z)
      }
    }

    // ============ КАМЕРА: режиссёрские планы по секундам ============
    const cam = this.cam
    if (t < 25) {
      // ПЛАН 1 (0-25с): ЖЁСТКО приклеена к уходящему вертолёту —
      // сбоку-спереди, видны нос и винты
      const hp = this.heli.position
      const ry = this.heli.rotation.y + Math.PI / 2   // «вперёд» модели
      const side = 15, up = 4, fwd = 6
      cam.x = hp.x + Math.cos(ry) * side + Math.sin(ry) * fwd
      cam.y = hp.y + up
      cam.z = hp.z - Math.sin(ry) * side + Math.cos(ry) * fwd
      cam.tx = hp.x; cam.ty = hp.y + 1.5; cam.tz = hp.z
    } else if (t < 30) {
      // ПЛАН 2 (25-30с): камера ОСТАНАВЛИВАЕТСЯ (последняя точка
      // плана 1), вертолёт уходит — «провожаем»
      if (!this.freezeCamSet) {
        this.freezeCamPos.set(cam.x, cam.y, cam.z)
        this.freezeCamSet = true
      }
      const hp = this.heli.position
      cam.x = this.freezeCamPos.x; cam.y = this.freezeCamPos.y; cam.z = this.freezeCamPos.z
      cam.tx = hp.x; cam.ty = hp.y + 1.5; cam.tz = hp.z
    } else if (t < 40) {
      // ПЛАН 3 (30-40с): ВНИЗ, в ДРУГОЙ локации — камера на земле,
      // вертолёт пролетает НАД ней, издалека и ближе
      const mid = this.flyFrom.clone().lerp(this.flyTo, 0.45)
      const gy = groundHeight(mid.x, mid.z, 999)
      cam.x = mid.x; cam.y = (isFinite(gy) ? gy : 0) + 2.4; cam.z = mid.z + 70
      cam.tx = this.heli2.position.x; cam.ty = this.heli2.position.y; cam.tz = this.heli2.position.z
    } else if (t < 50) {
      // ПЛАН 4 (40-50с): за спиной победителя ~5 м, ПРЕСЛЕДУЕТ и
      // ОБГОНЯЕТ его (к концу — 5 м впереди)
      const wp = this.winner?.position ?? this.winnerStart   // v292: без модели — стартовая точка
      const runDir = new THREE.Vector3().subVectors(this.lz, this.winnerStart).setY(0).normalize()
      if (!isFinite(runDir.x)) runDir.set(0, 0, 1)
      const k = Math.min(1, (t - 40) / VICT.tRun)
      const ahead = THREE.MathUtils.lerp(-VICT.camBack, VICT.camBack, k)   // -5 → +5
      cam.x = wp.x - runDir.x * ahead
      cam.y = wp.y + 2.6
      cam.z = wp.z - runDir.z * ahead
      cam.tx = wp.x + runDir.x * 2; cam.ty = wp.y + 1.6; cam.tz = wp.z + runDir.z * 2
      // боковой сдвиг — виден и бегун, и вертолёт впереди
      const side2 = new THREE.Vector3(-runDir.z, 0, runDir.x)
      cam.x += side2.x * 2.5; cam.z += side2.z * 2.5
    } else if (t < 56) {
      // ПЛАН 5 (50-56с): ПРАВЫЙ БОК, посередине-внизу — видны В ПОЛНЫЙ
      // РОСТ персонаж и парень с сват-гайном (вертолёт за ними)
      const wpos = this.winner?.position ?? this.swatPos   // v292: без модели — точка SWAT
      const mid = new THREE.Vector3().addVectors(wpos, this.swatPos).multiplyScalar(0.5)
      const facing = new THREE.Vector3(this.swatPos.x - wpos.x, 0, this.swatPos.z - wpos.z)
      if (facing.lengthSq() < 0.01) facing.set(1, 0, 0)
      facing.normalize()
      const right = new THREE.Vector3(facing.z, 0, -facing.x)
      cam.x = mid.x + right.x * 9 - facing.x * 2.5
      cam.y = mid.y + 1.1                     // «посередине внизу»
      cam.z = mid.z + right.z * 9 - facing.z * 2.5
      cam.tx = mid.x; cam.ty = mid.y + 1.35; cam.tz = mid.z
    } else {
      // ПЛАН 6 (56-68с): взлёт — камера остаётся у площадки, низкий
      // ракурс с земли, провожает вертолёт
      const hp = this.heli2.position
      const back = new THREE.Vector3(this.lz.x - this.startBase.x, 0, this.lz.z - this.startBase.z)
      if (back.lengthSq() < 0.01) back.set(0, 0, 1)
      back.normalize()
      cam.x = this.lz.x + back.x * 20
      cam.y = this.lz.y + 2.2
      cam.z = this.lz.z + back.z * 20
      cam.tx = hp.x; cam.ty = hp.y; cam.tz = hp.z
    }

    // ============ АНИМАЦИИ ============
    this.playClip(this.winnerAnim, this.winnerClip(), dt)
    this.playClip(this.swatAnim, this.swatClip(), dt)
    // Salute: SWAT играет на 52.6-55.4 (пока победитель стоит у него)
    if (this.saluteMixer) {
      if (t >= 52.6 && !this.salutePlayed) {
        this.salutePlayed = true
        this.saluteAction?.reset().play()
      }
      this.saluteMixer.update(dt)
    }
  }

  dispose(): void {
    this.disposed = true
    this.active = false
    this.scene.remove(this.group)
    this.group.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh) m.geometry?.dispose?.()
    })
    this.group.clear()
    this.swat = null
    this.winner = null
    this.saluteMixer = null
  }
}
