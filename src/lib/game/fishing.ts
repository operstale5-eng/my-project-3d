// ============================================================
// v46 «РЫБАЛКА»: ужение «на поплавок» в трёх точках острова —
// рыбацкий пирс «Каменка» (новый объект карты), понтонные
// мостки карьера и Т-головка пирса санатория.
//
// Мини-игра: F у снастей — берём удочку (driving=true: руки
// заняты, без стрельбы/бега). ЗАБРОС сам (0.7 с, поплавок летит
// по дуге 7.5 м) → ЖДЁМ (поплавок покачивается, круги по воде;
// поклёвка через 3–9 с) → ПОКЛЁВКА: окно 0.95 с — подсекай [F]!
// Успел — рыба вылетает к ногам (лут «Рыба жареная» — как дичь
// с охоты v42, лечит 45); не успел — «сошла…». После паузы —
// перезаброс. Уйти: [F] в ожидании (после первой секунды) или
// сдвинуться нельзя — стой и лови.
// ============================================================

import * as THREE from 'three'
import { FISHING_SPOTS, waterSurfaceAt, type FishingSpot } from './world'
import type { PlayerController } from './player'
import type { GameAudio } from './audio'
import type { LootManager } from './loot'

export const FISH = {
  boardR: 2.2,          // радиус «взять удочку»
  castDist: 7.5,        // дальность заброса
  castTime: 0.7,        // полёт поплавка
  biteMin: 3.0, biteMax: 9.0,   // ждём поклёвку
  biteWindow: 0.95,     // окно подсечки
  reCastDelay: 1.4,     // пауза после результата
  quitGrace: 1.0,       // F в первые секунды — не выход (случайно)
  trophyChance: 0.25,   // «трофей» — двойной улов
}

// v56 «КЛЁВ»: улов по типу воды — с пирса ГЭС/острова «КАРАСЬ»
// клюёт ПРЕСНОВОДНАЯ рыба (зеркало «ТИХОГО» 6.5 — опознаём по
// высоте поверхности в точке заброса), у моря — как раньше
const FRESHWATER = ['КАРАСЬ', 'ЛЕЩ', 'ОКУНЬ', 'ЩУКА']
const SEAWATER = ['КАМБАЛА', 'СЕЛЁДКА', 'КОРЮШКА']
const FRESH_TROPHY = 'ЩУКА-ТРОФЕЙ'
const SEA_TROPHY = 'КАМБАЛА-ТРОФЕЙ'

type Phase = 'idle' | 'cast' | 'wait' | 'bite' | 'result'

export interface FishingState {
  active: boolean
  phase: Phase
  message: string
  hint: string
}

// ------------------------------------------------------------
// снасти у точки (визуальная подсказка): табурет, ведро, удочка
// на стойке, канат-кольцо
// ------------------------------------------------------------
function buildKit(hi: boolean): THREE.Group {
  const g = new THREE.Group()
  const wood = new THREE.MeshLambertMaterial({ color: 0x7a5c38 })
  const dark = new THREE.MeshLambertMaterial({ color: 0x2e3134 })
  const steel = new THREE.MeshLambertMaterial({ color: 0x5a6a72 })
  const box = new THREE.BoxGeometry(1, 1, 1)
  // табурет
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.09, 10), wood)
  stool.position.set(0.55, 0.45, 0.35)
  stool.castShadow = hi
  g.add(stool)
  for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.42, 6), wood)
    leg.position.set(0.55 + lx, 0.21, 0.35 + lz)
    g.add(leg)
  }
  // ведро с уловом
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.3, 10), steel)
  bucket.position.set(-0.6, 0.15, 0.4)
  bucket.castShadow = hi
  g.add(bucket)
  // удочка на стойке (наклонена к воде)
  const rest = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.8, 6), wood)
  rest.position.set(0.25, 0.4, -0.35)
  g.add(rest)
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 2.1, 6), wood)
  rod.position.set(0.05, 1.0, -0.75)
  rod.rotation.x = 0.55
  rod.castShadow = hi
  g.add(rod)
  // канат-кольцо
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 14), dark)
  rope.rotation.x = Math.PI / 2
  rope.position.set(-0.25, 0.05, 0.55)
  g.add(rope)
  return g
}

// удочка в руках (модель в мировых координатах — двигается с игроком)
function buildRod(): THREE.Group {
  const g = new THREE.Group()
  const wood = new THREE.MeshLambertMaterial({ color: 0x8a6a44 })
  const dark = new THREE.MeshLambertMaterial({ color: 0x1e262e })
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 2.4, 6), wood)
  rod.position.set(0, 1.2, 0)
  g.add(rod)
  // ручка и катушка
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.35, 8), dark)
  grip.position.set(0, 0.18, 0)
  g.add(grip)
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 8), dark)
  reel.rotation.z = Math.PI / 2
  reel.position.set(0.07, 0.45, 0)
  g.add(reel)
  return g
}

export class FishingSystem {
  phase: Phase = 'idle'
  spot: FishingSpot | null = null
  message = ''
  hint = ''
  private t = 0                 // таймер фазы
  private biteAt = 0
  private rng: () => number
  private kits: THREE.Group[] = []
  private rod: THREE.Group
  private bobber: THREE.Group
  private line: THREE.Line
  private ripple: THREE.Mesh
  private fishMesh: THREE.Mesh
  private audio: GameAudio
  private loot: LootManager
  private castFrom = new THREE.Vector3()
  private castTo = new THREE.Vector3()
  /** v56: уровень воды в точке заброса (море 0 / «ТИХОЕ» 6.5) —
   *  поплавок/круги/поклёвка/рыбка живут НА МЕСТНОМ зеркале */
  private surfY = 0
  /** v56: вода пресная? (имена улова) */
  private fresh = false
  private _v = new THREE.Vector3()
  private _q = new THREE.Quaternion()

  constructor(scene: THREE.Scene, hi: boolean, audio: GameAudio, loot: LootManager, rand: () => number) {
    this.audio = audio
    this.loot = loot
    this.rng = rand
    // снасти у точек
    for (const sp of FISHING_SPOTS) {
      const kit = buildKit(hi)
      // стойка снастей чуть в стороне от точки стояния
      const px = -Math.sin(sp.yaw), pz = Math.cos(sp.yaw)   // лево от взгляда
      kit.position.set(sp.x + px * 0.9 + Math.sin(sp.yaw) * 0.6, sp.y - 0.02, sp.z + pz * 0.9 + Math.cos(sp.yaw) * 0.6)
      kit.rotation.y = sp.yaw
      scene.add(kit)
      this.kits.push(kit)
    }
    // удочка в руках (вне сцены, пока не активна)
    this.rod = buildRod()
    this.rod.visible = false
    scene.add(this.rod)
    // поплавок: красно-белый
    this.bobber = new THREE.Group()
    const red = new THREE.MeshLambertMaterial({ color: 0xd83838 })
    const white = new THREE.MeshLambertMaterial({ color: 0xf0ece0 })
    const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.12, 8), white)
    this.bobber.add(bt)
    const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.08, 8), red)
    bb.position.y = 0.09
    this.bobber.add(bb)
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 4), red)
    ant.position.y = 0.2
    this.bobber.add(ant)
    this.bobber.visible = false
    scene.add(this.bobber)
    // леска (2 точки, обновляем буфер)
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3))
    this.line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xd8d8d8 }))
    this.line.visible = false
    scene.add(this.line)
    // круг по воде
    this.ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.2, 20),
      new THREE.MeshBasicMaterial({ color: 0xbfd8e0, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
    )
    this.ripple.rotation.x = -Math.PI / 2
    this.ripple.visible = false
    scene.add(this.ripple)
    // рыбка (для момента улова)
    this.fishMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.42, 8),
      new THREE.MeshLambertMaterial({ color: 0x7a9ab0 }),
    )
    this.fishMesh.visible = false
    scene.add(this.fishMesh)
  }

  /** рядом ли снасти (F-подсказка) */
  nearSpot(pos: THREE.Vector3): FishingSpot | null {
    for (const sp of FISHING_SPOTS) {
      const d2 = (sp.x - pos.x) ** 2 + (sp.z - pos.z) ** 2
      // v49 БАГФИКС «телепорт с воды на понтон»: допуск по высоте был
      // 2.4 м — плывущий у понтонов карьера (y −1.25) «дотягивался»
      // до снастей, и F переносил его из ГЛУБОКОЙ ВОДЫ на настил
      // (бесплатные 2 м вверх + блокировка в мини-игру). Теперь
      // порог 1.2 м — как у подбора лута: рыбачить можно только
      // СТОЯ на сооружении
      if (d2 < FISH.boardR * FISH.boardR && Math.abs(sp.y - pos.y) < 1.2) return sp
    }
    return null
  }

  get active(): boolean { return this.phase !== 'idle' }

  /** F у снастей: начать ужение */
  start(spot: FishingSpot, player: PlayerController): string {
    this.spot = spot
    this.phase = 'cast'
    this.t = 0
    this.biteAt = FISH.biteMin + this.rng() * (FISH.biteMax - FISH.biteMin)
    player.driving = true          // руки заняты: без стрельбы/движения
    player.cancelActions()
    // v56 БАГФИКС «рыбак спиной к воде» (v46): yaw спота — это
    // направление ЗАБРОСА в конвенции (sin, cos), а камера игрока
    // смотрит по (−sin, −cos): yaw = spot.yaw разворачивал рыбака
    // ЛИЦОМ ОТ воды — поплавок/поклёвка/круги были ЗА СПИНОЙ
    // (леска проходила сквозь игрока). +π — лицом к забросу
    player.yaw = spot.yaw + Math.PI
    player.pitch = 0
    // стой на месте, лицом к воде
    player.pos.set(spot.x, spot.y - 0.01, spot.z)
    this.castFrom.set(spot.x, spot.y + 1.45, spot.z)   // «руки» — выше пояса
    this.castTo.set(
      spot.x + Math.sin(spot.yaw) * FISH.castDist,
      0.02,
      spot.z + Math.cos(spot.yaw) * FISH.castDist,
    )
    // v56: зеркало — МЕСТНОЕ. Раньше все Y были захардкожены под
    // уровень моря: на «ТИХОМ» поплавок/круги/клёв ушли бы на 6.5 м
    // ПОД воду (ripple — под поверхностью, поклёвка не видна).
    // Заодно запоминаем тип воды — от него зависит улов
    this.surfY = waterSurfaceAt(this.castTo.x, this.castTo.z) ?? 0
    this.castTo.y = this.surfY + 0.02
    this.fresh = this.surfY > 1
    this.rod.visible = true
    this.bobber.visible = false
    this.line.visible = false
    this.ripple.visible = false
    this.fishMesh.visible = false
    this.audio.fishing('cast')
    this.message = 'ЗАБРОС…'
    this.hint = ''
    return 'РЫБАЛКА: [F] — ПОДСЕЧКА НА ПОКЛЁВКЕ · [F] В ОЖИДАНИИ — УЙТИ'
  }

  /** каждый кадр */
  update(dt: number, player: PlayerController) {
    if (this.phase === 'idle' || !this.spot) return
    this.t += dt
    const sp = this.spot
    switch (this.phase) {
      case 'cast': {
        // поплавок летит по дуге к точке
        const k = Math.min(1, this.t / FISH.castTime)
        this.bobber.visible = true
        this.bobber.position.set(
          THREE.MathUtils.lerp(this.castFrom.x, this.castTo.x, k),
          THREE.MathUtils.lerp(this.castFrom.y, this.castTo.y, k) + Math.sin(k * Math.PI) * 2.2,
          THREE.MathUtils.lerp(this.castFrom.z, this.castTo.z, k),
        )
        if (k >= 1) {
          this.phase = 'wait'
          this.t = 0
          this.message = 'ЖДЁМ ПОКЛЁВКУ…'
          this.hint = '[F] — УЙТИ'
        }
        break
      }
      case 'wait': {
        // поплавок покачивается на месте (v56: на местном зеркале)
        this.bobber.position.set(this.castTo.x, this.surfY + 0.02 + Math.sin(this.t * 2.2) * 0.035, this.castTo.z)
        // круги по воде каждые 2.4 с
        if (this.t % 2.4 < dt) {
          this.ripple.position.set(this.castTo.x, this.surfY + 0.05, this.castTo.z)
          this.ripple.visible = true
          this.ripple.scale.set(1, 1, 1)
          ;(this.ripple.material as THREE.MeshBasicMaterial).opacity = 0.6
        }
        if (this.ripple.visible) {
          const sc = 1 + (this.t % 2.4) * 1.6
          this.ripple.scale.set(sc, sc, sc)
          ;(this.ripple.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 - (this.t % 2.4) * 0.35)
        }
        if (this.t >= this.biteAt) {
          this.phase = 'bite'
          this.t = 0
          this.message = 'ПОКЛЁВКА!'
          this.hint = '[F] — ПОДСЕЧКА!'
          this.audio.fishing('bite')
        }
        break
      }
      case 'bite': {
        // поплавок ныряет (v56: от местного зеркала)
        this.bobber.position.set(this.castTo.x, this.surfY - 0.06 + Math.sin(this.t * 14) * 0.04, this.castTo.z)
        this.bobber.rotation.z = Math.sin(this.t * 14) * 0.4
        if (this.t > FISH.biteWindow) {
          // прозевали
          this.audio.fishing('miss')
          this.finishResult('РЫБА СОШЛА…', false)
        }
        break
      }
      case 'result': {
        // рыбка летит к игроку (0.5 с), затем пауза и перезаброс
        const k = Math.min(1, this.t / 0.5)
        if (this.fishMesh.visible) {
          this.fishMesh.position.set(
            THREE.MathUtils.lerp(this.castTo.x, sp.x, k),
            THREE.MathUtils.lerp(this.surfY + 0.1, sp.y + 1.2, k) + Math.sin(k * Math.PI) * 1.1,
            THREE.MathUtils.lerp(this.castTo.z, sp.z, k),
          )
          this.fishMesh.rotation.z = k * 4
        }
        if (this.t >= FISH.reCastDelay) {
          // перезаброс
          this.phase = 'cast'
          this.t = 0
          this.biteAt = FISH.biteMin + this.rng() * (FISH.biteMax - FISH.biteMin)
          this.fishMesh.visible = false
          this.audio.fishing('cast')
          this.message = 'ЗАБРОС…'
          this.hint = ''
        }
        break
      }
    }
    // удочка в руках: правее игрока, наклон к воде
    const yaw = player.yaw
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw)   // forward игрока
    this.rod.position.set(
      player.pos.x + fx * 0.25 - fz * 0.28,
      player.pos.y + 0.55,
      player.pos.z + fz * 0.25 + fx * 0.28,
    )
    this._v.set(0, Math.sin(player.pitch), 0).normalize()
    this.rod.rotation.set(-0.35 + this._v.y * 0.5, yaw + 0.35, 0)
    // леска от кончика удочки к поплавку
    if (this.bobber.visible) {
      this.rod.updateMatrixWorld()
      this._v.set(0, 2.3, 0).applyQuaternion(this.rod.getWorldQuaternion(this._q))
      const tipX = this.rod.position.x + this._v.x
      const tipY = this.rod.position.y + this._v.y
      const tipZ = this.rod.position.z + this._v.z
      const attr = this.line.geometry.getAttribute('position') as THREE.BufferAttribute
      attr.setXYZ(0, tipX, tipY, tipZ)
      attr.setXYZ(1, this.bobber.position.x, this.bobber.position.y + 0.05, this.bobber.position.z)
      attr.needsUpdate = true
      this.line.visible = true
    } else {
      this.line.visible = false
    }
  }

  /** результат: улов/промах */
  private finishResult(msg: string, caught: boolean) {
    this.phase = 'result'
    this.t = 0
    this.message = msg
    this.hint = ''
    if (caught && this.spot) {
      const trophy = this.rng() < FISH.trophyChance
      const n = trophy ? 2 : 1
      // v56 «КЛЁВ»: имя улова — по типу воды (пресная/морская)
      const pool = this.fresh ? FRESHWATER : SEAWATER
      const fishName = pool[Math.floor(this.rng() * pool.length)]
      for (let i = 0; i < n; i++) {
        this.loot.spawn(
          { kind: 'heal', id: 'fish', amount: 1 },
          this.spot.x - Math.sin(this.spot.yaw + Math.PI / 2) * (0.6 + i * 0.5),
          this.spot.y + 0.15,
          this.spot.z - Math.cos(this.spot.yaw + Math.PI / 2) * (0.6 + i * 0.5),
        )
      }
      this.message = trophy
        ? `ТРОФЕЙ! ${this.fresh ? FRESH_TROPHY : SEA_TROPHY} · РЫБА ЖАРЕНАЯ ×2`
        : `ПОЙМАЛИ! ${fishName} · РЫБА ЖАРЕНАЯ`
      this.fishMesh.visible = true
      this.fishMesh.scale.setScalar(trophy ? 1.5 : 1)
      // цвет чешуи — пресная светлее/зеленее морской
      ;(this.fishMesh.material as THREE.MeshLambertMaterial).color.setHex(this.fresh ? 0x9ab07a : 0x7a9ab0)
    }
    this.ripple.visible = false
  }

  /** F во время ужения: подсечка в окно / выход в ожидании
   *  (и спустя 0.6 с после результата — сразу после улова тоже можно уйти) */
  action(player: PlayerController): string {
    if (this.phase === 'bite') {
      this.audio.fishing('catch')
      this.finishResult('', true)
      return this.message
    }
    if ((this.phase === 'wait' && this.t > FISH.quitGrace) || (this.phase === 'result' && this.t > 0.6)) {
      return this.stop(player)
    }
    return ''
  }

  /** закончить ужение */
  stop(player: PlayerController): string {
    const was = this.phase !== 'idle'
    this.phase = 'idle'
    this.spot = null
    this.message = ''
    this.hint = ''
    player.driving = false
    this.rod.visible = false
    this.bobber.visible = false
    this.line.visible = false
    this.ripple.visible = false
    this.fishMesh.visible = false
    return was ? 'РЫБАЛКА ОКОНЧЕНА' : ''
  }

  /** смерть/конец матча */
  detachPlayer(player: PlayerController) {
    if (this.phase === 'idle') return
    this.phase = 'idle'
    this.spot = null
    this.message = ''
    this.hint = ''
    player.driving = false
    this.rod.visible = false
    this.bobber.visible = false
    this.line.visible = false
    this.ripple.visible = false
    this.fishMesh.visible = false
  }

  state(): FishingState {
    return { active: this.phase !== 'idle', phase: this.phase, message: this.message, hint: this.hint }
  }

  dispose() {
    // v52 БАГФИКС «УТЕЧКА СНАСТЕЙ»: сцена-свип в game.ts НЕ видит
    // объекты, уже снятые со сцены — снимали раньше свипа, и ~34
    // геометрии + ~13 материалов (снасти/удочка/поплавок) жили
    // в GPU до перезагрузки вкладки. Теперь диспоузим сами
    const free = (o: THREE.Object3D) => {
      o.traverse(m => {
        const mesh = m as THREE.Mesh
        const isMesh = (mesh as unknown as { isMesh?: boolean }).isMesh
        const isLine = (m as unknown as { isLine?: boolean }).isLine
        if (!isMesh && !isLine) return
        mesh.geometry?.dispose?.()
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const mm of mats) mm?.dispose?.()
      })
      o.parent?.remove(o)
    }
    for (const k of this.kits) free(k)
    free(this.rod)
    free(this.bobber)
    free(this.ripple)
    free(this.fishMesh)
    this.line.geometry.dispose()
    const lm = this.line.material as THREE.Material | THREE.Material[]
    for (const mm of (Array.isArray(lm) ? lm : [lm])) mm.dispose()
    this.line.parent?.remove(this.line)
  }
}
