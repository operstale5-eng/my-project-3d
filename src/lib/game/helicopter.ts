// ============================================================
// v252 «Ми-8»: ТРАНСПОРТНЫЙ ВЕРТОЛЁТ — второй летающий транспорт
// острова (после дельтаплана «ИКАР»).
//
// Модель: helicopter mi-8 (mamont nikita, Sketchfab CC-BY, 8К трис).
// Стоит на площадке БАЗЫ «ЩИТ» (военный полигон) — на том месте,
// где раньше стоял ничего: бетонная плита у ангаров.
//
// УПРАВЛЕНИЕ (руки заняты — driving=true, без стрельбы):
//   [SHIFT] — «шаг-газ» вверх · [CTRL] — снижение
//   [W]/[S] — тангаж вперёд/назад (разгон/торможение в полёте)
//   [A]/[D] — крен и разворот · [SPACE] на земле — заглушить
//   [F] на земле — высадка · [F] в полёте — ПРЫЖОК С ПАРАШЮТОМ
//
// Физика вертолётная (арблейт, но честная по энергии): тяга ротора
// против гравитации при общем шаге > 1; наклон носа переводит тягу
// в горизонтальную скорость (до 60 м/с ~ 215 км/ч — транспортный
// Ми-8); потолок 400 м; авторотация при падении газа — мягкая.
// Крушение: |vy| > 12 при касании земли или удар о воду на
// скорости — взрыв; мягкая посадка — шасси.
//
// АНИМАЦИЯ: несущий винт (5 лопастей, нода hind_blad) и хвостовой
// (нода huey_prop) крутятся по общему шагу; на земле при заглушенном
// — стоят. Модель носом в +X → поворот holder −90° по Y даёт нос +Z.
// ============================================================

import * as THREE from 'three'
import { terrainHeight, waterSurfaceAt } from './world'
import { dynamicColliders, type Collider } from './physics'
import type { PlayerController } from './player'
import { GameAudio } from './audio'

export const HELI = {
  // v261 ФИКС «ВЕРТОЛЁТ НЕ ВИДЕЛ» (репорт юзера): спавн стоял в
  // (−243, 130) — БЕЗДНА с рельефом −10 м (вертолёт утонул под
  // землю задолго до площадки). Реальная вертолётная площадка базы
  // «ЩИТ» — addHelipad(115, −190) (круг r 7.5 с разметкой «H»);
  // ставим ТУДА, носом на юг к плацу базы
  spawnX: 115, spawnZ: -190, spawnYaw: Math.PI,
  boardR: 4.2,
  rotThrust: 11.5,     // тяга ротора, м/с² (при шаге 1)
  maxClimb: 7,         // макс. вертикальная, м/с
  pitchMax: 0.38,      // рад (~22°) — наклон носа вперёд
  pitchRate: 0.9,
  bankMax: 0.5,
  bankRate: 1.2,
  yawPerBank: 0.6,     // рад/с при полном крене
  maxHSpeed: 58,       // ~210 км/ч (транспортный Ми-8)
  hAccel: 21,          // v266: разгон от тангажа, м/с² при полном наклоне
  hDragK: 0.36,        // v266: линейное сопротивление (v→0 за ~3 с)
  ceil: 400,           // м над уровнем моря
  landVy: 4.5,         // мягкая посадка — вертикальная до 4.5 м/с
  crashVy: 12,         // крушение — вертикальная выше
  crashHSpeed: 38,     // ...или горизонтальная выше при касании
  crashDmg: 95,
  exitSide: 3.2,
  eyeH: 1.9,
}

export interface HeliHooks {
  onCrash: (pos: THREE.Vector3, hadPilot: boolean) => void
  onPilotHurt: (dmg: number, reason: string) => void
  onSplash: (pos: THREE.Vector3) => void
}

const _qSpin = new THREE.Quaternion()
const _axisZ = new THREE.Vector3(0, 0, 1)   // v266: нормаль звезды ротора
const _v3 = new THREE.Vector3()   // v273: позиционная страховка захвата винтов

export class HelicopterSystem {
  private group = new THREE.Group()
  /** несущий винт (нода модели) + базовые кватернионы */
  private rotor: THREE.Object3D | null = null
  private rotorQ: THREE.Quaternion | null = null
  /** хвостовой винт */
  private tailRotor: THREE.Object3D | null = null
  private tailQ: THREE.Quaternion | null = null
  private collider: Collider
  private audio: GameAudio
  private hooks: HeliHooks
  private hi: boolean

  private yaw = HELI.spawnYaw
  private vx = 0          // горизонтальная скорость (мир)
  private vz = 0
  private vy = 0
  private collective = 0  // общий шаг 0..1
  private pitch = 0       // тангаж (рад, + нос вниз/вперёд)
  private bank = 0
  private airborne = false
  private rotorT = 0
  /** v263: grace-окно после отрыва — не «садиться» мгновенно */
  private takeoffGrace = 0
  private engineOn = false
  private loaded = false
  riding = false
  destroyed = false

  constructor(scene: THREE.Scene, hi: boolean, audio: GameAudio, hooks: HeliHooks) {
    this.audio = audio
    this.hooks = hooks
    this.hi = hi
    this.group.position.set(HELI.spawnX, terrainHeight(HELI.spawnX, HELI.spawnZ), HELI.spawnZ)
    scene.add(this.group)
    this.collider = { kind: 'box', cx: 0, cz: 0, y0: 0, y1: 0, hx: 2.6, hz: 2.6 }
    dynamicColliders.push(this.collider)
    this.place()
    // v252: модель Ми-8 (Draco). Нос модели +X → holder −90° Y → нос +Z
    void (async () => {
      try {
        const { getGLTFLoader } = await import('./gltfLoaders')
        getGLTFLoader().load('/models/vehicles/mi8_heli.glb', g => {
          if (this.destroyed) return
          const bb = new THREE.Box3().setFromObject(g.scene)
          const sz = bb.getSize(new THREE.Vector3())
          const s = 18.2 / Math.max(sz.x, sz.z)   // длина фюзеляжа ~18 м (честный Ми-8)
          const root = new THREE.Group()
          root.add(g.scene)
          root.scale.setScalar(s)
          const bb2 = new THREE.Box3().setFromObject(root)
          const c = bb2.getCenter(new THREE.Vector3())
          root.position.set(-c.x, -bb2.min.y + 0.12, -c.z)   // +0.12: шасси чуть в снег
          const holder = new THREE.Group()
          holder.rotation.y = -Math.PI / 2   // нос +X → +Z
          holder.add(root)
          holder.traverse(o => {
            const m = o as THREE.Mesh
            if (m.isMesh) m.castShadow = hi
          })
          // винты по именам мешей модели (см. GLB: hind_blad — несущий,
          // huey_prop — хвостовой)
          // v273 «РОДНЫЕ ПРОПЕЛЛЕРЫ» (репорт юзера: «вертолет у тебя не
          // крутятся основные пропеллеры от исходного, ты сгенерировал,
          // а этого делать было не нужно»): v266-патч искал /hind_blad/i
          // — НЕ МАТЧИЛ ноду hind_blade_spin (без «е»)! rot[] набирался
          // только /blade/i, а ПЕРВЫМ туда попадал huey_prop (хвостовой,
          // blur-диск) — «несущим» назначался ХВОСТОВОЙ, а настоящий
          // несущий hind_blade_spin (18 вершин, звезда 5 лопастей) не
          // вращался вовсе. Чиним: точные имена из GLB (см. JSON-чанк:
          // TomMesh_..._hind_blade_spin_0 — несущий у ступицы на крыше;
          // ..._huey_prop_hub_blur_0 — хвостовой blur-диск).
          const byName = (re: RegExp): THREE.Object3D | null => {
            let found: THREE.Object3D | null = null
            holder.traverse(o => { if (!found && re.test(o.name)) found = o })
            return found
          }
          this.rotor = byName(/hind_blade_spin/i) ?? byName(/blade_spin/i) ?? byName(/blade/i)
          this.tailRotor = byName(/huey_prop/i) ?? byName(/prop_hub/i) ?? byName(/_prop/i)
          // страховка по позиции: несущий — ВЫШЕ всего (крыша), хвостовой —
          // в хвостовой половине по Z (нос +Z после holder-поворота)
          if (!this.rotor || !this.tailRotor) {
            const cands: THREE.Object3D[] = []
            holder.traverse(o => { if (/blade|prop/i.test(o.name)) cands.push(o) })
            if (!this.rotor && cands.length) {
              this.rotor = cands.reduce((a, b) => (b.getWorldPosition(_v3).y > a.getWorldPosition(_v3).y ? b : a), cands[0])
            }
            if (!this.tailRotor && cands.length) {
              this.tailRotor = cands.reduce((a, b) => (b.getWorldPosition(_v3).y < a.getWorldPosition(_v3).y ? b : a), cands[0])
            }
          }
          this.rotorQ = this.rotor ? this.rotor.quaternion.clone() : null
          this.tailQ = this.tailRotor ? this.tailRotor.quaternion.clone() : null
          this.group.add(holder)
          // v266 «РОДНЫЕ ЛОПАСТИ» (репорт юзера: «у вертолёта должны
          // двигаться основные пропеллеры, а не сгенерированные»):
          // headless-пруф (scripts/v266_mi8_headless.js) показал —
          // РОТОР УЖЕ ЗВЕЗДА из 5 лопастей (18 вершин, 15 трис,
          // гистограмма секторов [3,0,2,1,0,8,4,...] — НЕ диск):
          // в GLB нода hind_blade_spin несёт rotation −90° по X:
          // звезда лежит в ЛОКАЛЬНОЙ плоскости XY → её нормаль —
          // локальная Z, и в мире (после holder −90° Y) она смотрит
          // ВВЕРХ [0,1,0] (пруф: rotorAxisZ=[0,1,0]). Спин вокруг
          // локальной Y (v252) крутил её «кубырком» — глазу казалось
          // «не крутится» (2° за 3 с вместо 180°). СПИН ПЕРЕВЕДЁН на
          // локальную Z (см. update), хвостовой — тоже вокруг локальной Z
          // (его нормаль в мире = [0,0,1]). Сгенерированные лопасти-
          // коробки v265 УДАЛЕНЫ — вращается РОДНАЯ геометрия модели.
          // Материал ротора: полупрозрачный блюр → насыщенный тёмный
          // (звезда читается на скайбоксе)
          try {
            const rm = (o: THREE.Object3D | null) => {
              if (!o) return
              o.traverse(c => {
                const m = c as THREE.Mesh
                if (m.isMesh && m.material && !Array.isArray(m.material)
                  && 'opacity' in m.material) {
                  const mm = m.material as THREE.MeshStandardMaterial
                  mm.transparent = false
                  mm.opacity = 1
                  mm.color.setHex(0x23262b)
                  mm.depthWrite = true
                }
              })
            }
            rm(this.rotor); rm(this.tailRotor)
          } catch { /* материал необязателен */ }
          this.loaded = true
          console.log('[mi8] v266 Ми-8: 18 м, нос +Z, несущий =', this.rotor?.name ?? '—', ', хвостовой =', this.tailRotor?.name ?? '—')
        }, undefined, e => console.warn('[mi8] GLB не встал:', (e as Error).message?.slice(0, 80)))
      } catch (e) {
        console.warn('[mi8] import fail:', (e as Error).message?.slice(0, 80))
      }
    })()
  }

  get pos(): THREE.Vector3 { return this.group.position }
  get vSpeed(): number { return Math.hypot(this.vx, this.vz) }
  get alt(): number { return this.group.position.y }
  get isAirborne(): boolean { return this.airborne }
  get gasPct(): number { return Math.round(this.collective * 100) }

  seatPos(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.group.position.x, this.group.position.y + 1.1, this.group.position.z)
  }

  private place() {
    this.group.rotation.set(0, this.yaw, 0, 'YXZ')
    this.group.rotation.x = this.airborne ? this.pitch : 0
    this.group.rotation.z = this.bank
    this.collider.cx = this.group.position.x
    this.collider.cz = this.group.position.z
    this.collider.y0 = this.group.position.y + 0.1
    this.collider.y1 = this.group.position.y + 3.6
  }

  boardable(pos: THREE.Vector3): boolean {
    if (this.riding || this.destroyed || this.airborne || !this.loaded) return false
    const d2 = (this.group.position.x - pos.x) ** 2 + (this.group.position.z - pos.z) ** 2
    if (d2 > HELI.boardR * HELI.boardR) return false
    return true
  }

  board(player: PlayerController): string {
    this.riding = true
    player.driving = true
    player.cancelActions()
    this.syncPlayer(player)
    this.startEngine()
    return 'ВЕРТОЛЁТ «Ми-8»: [SHIFT]/[CTRL] — ШАГ-ГАЗ · [W]/[S] — НАКЛОН · [F] — ВЫХОД/ПРЫЖОК'
  }

  exit(player: PlayerController): string {
    if (!this.riding) return ''
    if (this.airborne) {
      this.riding = false
      player.driving = false
      player.pos.set(this.group.position.x, this.group.position.y + 2.2, this.group.position.z)
      player.setState('freefall')
      const jf = Math.min(this.vSpeed, 30)
      player.ffVel.set(this.vx, 0, this.vz).normalize().multiplyScalar(jf)
      player.vel.set(0, 0, 0)
      this.collective = 0
      this.stopEngine()
      return 'ПРЫЖОК С «Ми-8» — ПАРАШЮТ!'
    }
    if (this.vSpeed > 1.2) return '«Ми-8»: СНАЧАЛА ОСТАНОВИСЬ'
    this.riding = false
    player.driving = false
    const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
    const ex = this.group.position.x + side.x * HELI.exitSide
    const ez = this.group.position.z + side.z * HELI.exitSide
    player.pos.set(ex, terrainHeight(ex, ez) + 0.02, ez)
    player.setState('ground')
    player.grounded = true
    player.vel.set(0, 0, 0)
    this.collective = 0
    this.stopEngine()
    return 'ВЫШЛИ ИЗ «Ми-8»'
  }

  detachPlayer(player: PlayerController) {
    if (!this.riding) return
    this.riding = false
    player.driving = false
    this.stopEngine()
  }

  private startEngine() {
    if (this.engineOn) return
    this.engineOn = true
    this.audio.engineStart()
  }
  private stopEngine() {
    if (!this.engineOn) return
    this.engineOn = false
    this.audio.engineStop()
  }

  private crash(hadPilot: boolean, player: PlayerController | null, water: boolean) {
    if (this.destroyed) return
    this.destroyed = true
    this.airborne = false
    this.vx = this.vz = this.vy = 0
    this.collective = 0
    this.bank = this.pitch = 0
    this.stopEngine()
    if (this.riding && player) this.hooks.onPilotHurt(HELI.crashDmg, 'КАТАСТРОФА «Ми-8»')
    if (water) {
      this.hooks.onSplash(this.group.position.clone())
    } else {
      this.hooks.onCrash(this.group.position.clone(), hadPilot)
    }
  }

  private syncPlayer(player: PlayerController) {
    this.seatPos(player.pos)
    player.pos.y = this.group.position.y + HELI.eyeH
  }

  update(dt: number, player: PlayerController | null) {
    if (this.destroyed) return
    const k = player?.keys ?? {} as Record<string, boolean>
    const riding = this.riding && player

    // ввод
    if (riding) {
      if (k['ShiftLeft'] || k['ShiftRight']) this.collective = Math.min(1, this.collective + dt * 0.9)
      else if (k['ControlLeft'] || k['ControlRight']) this.collective = Math.max(0, this.collective - dt * 0.9)
      if (k['KeyW']) this.pitch = Math.min(HELI.pitchMax, this.pitch + HELI.pitchRate * dt)
      else if (k['KeyS']) this.pitch = Math.max(-HELI.pitchMax * 0.7, this.pitch - HELI.pitchRate * dt)
      else this.pitch *= Math.max(0, 1 - dt * 2.2)
      if (k['KeyA']) this.bank = Math.min(HELI.bankMax, this.bank + HELI.bankRate * dt)
      else if (k['KeyD']) this.bank = Math.max(-HELI.bankMax, this.bank - HELI.bankRate * dt)
      else this.bank *= Math.max(0, 1 - dt * 2.6)
    } else if (this.airborne) {
      // без пилота: шаг падает, машина плавно снижается (авторотация)
      this.collective *= Math.max(0, 1 - dt * 0.5)
      this.pitch *= Math.max(0, 1 - dt)
      this.bank *= Math.max(0, 1 - dt)
    }

    // отрыв/полёт: тяга ротора
    const thrust = this.collective * HELI.rotThrust
    if (this.airborne) {
      this.vy += (thrust - 9.81) * dt
      this.vy = Math.max(-HELI.crashVy * 1.4, Math.min(HELI.maxClimb, this.vy))
      // потолок
      if (this.group.position.y > HELI.ceil) this.vy = Math.min(this.vy, -0.5)
      // наклон носа → горизонтальная тяга по курсу
      const hThrust = Math.sin(this.pitch) * HELI.hAccel
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw)
      this.vx += fx * hThrust * dt
      this.vz += fz * hThrust * dt
      // крен доворачивает курс
      this.yaw -= this.bank * HELI.yawPerBank * dt
      // v266 «НЕ ЛЕТЕЛ В СТОРОНУ» (репорт юзера: «не могу лететь в
      // сторону, только вниз и вверх»): было hAccel=7.5 при sin(0.38)
      // → тяга 2.8 м/с² против экспоненциального hDrag 0.9 —
      // терминальная скорость ~3 м/с (11 км/ч): верт зависал на месте,
      // наклон читался только вертикально. Теперь: hAccel 21 (тяга до
      // 7.8 м/с²), сопротивление ЛИНЕЙНОЕ k=0.36 → равновесие
      // 7.8/0.36 ≈ 22 м/с за 3-4 с разгона, дальше кеп 58 м/с (210 км/ч)
      const hs0 = Math.hypot(this.vx, this.vz)
      if (hs0 > 0.01) {
        const dec = HELI.hDragK * hs0 * dt   // линейное: ~0.36·v
        const k = Math.max(0, 1 - dec / hs0)
        this.vx *= k; this.vz *= k
      }
      // ограничение скорости
      const hs = Math.hypot(this.vx, this.vz)
      if (hs > HELI.maxHSpeed) {
        this.vx *= HELI.maxHSpeed / hs
        this.vz *= HELI.maxHSpeed / hs
      }
      this.group.position.x += this.vx * dt
      this.group.position.z += this.vz * dt
      this.group.position.y += this.vy * dt
    } else if (this.collective > 0.88) {
      // отрыв при шаге ~0.9 (тяга > гравитации)
      // v263 ФИКС «ВЕРТОЛЁТ НЕ ЛЕТИТ»: отрыв давал vy=0.5 — за кадр
      // верт поднимался на 8 мм и тут же «приземлялся» обратно
      // (порог floor+0.12), а посадочный кэп шага 0.85 навсегда
      // запирал тягу ниже отрыва — ДЭДЛОК: стоит на площадке, газ
      // 85%, не взлетает. Теперь: стартовый vy выше порога за 1 кадр
      // + grace-окно 0.5 с после отрыва без «посадки»
      this.airborne = true
      this.vy = 1.6
      this.takeoffGrace = 0.5
    }

    // земля/вода
    const gy = terrainHeight(this.group.position.x, this.group.position.z)
    const ws = waterSurfaceAt(this.group.position.x, this.group.position.z)
    const floor = Math.max(gy, ws ?? -Infinity)
    if (this.takeoffGrace > 0) this.takeoffGrace -= dt
    if (this.airborne && this.group.position.y <= floor + 0.12 && this.takeoffGrace <= 0) {
      const hs = Math.hypot(this.vx, this.vz)
      if (ws !== null && ws >= gy) {
        // вода: крушение на скорости (у Ми-8 нет поплавков)
        this.crash(!!(this.riding && player), player, true)
        return
      }
      if (-this.vy > HELI.crashVy || hs > HELI.crashHSpeed) {
        this.crash(!!(this.riding && player), player, false)
        return
      }
      // мягкая посадка: шасси
      this.airborne = false
      this.group.position.y = gy
      this.vx = this.vz = 0
      this.vy = 0
      this.pitch = 0
      this.bank = 0
      // v263: кэп снимается, только если пилот НЕ держит шаг — иначе
      // после мягкой посадки вертолёт запирался на земле навсегда
      const wantsUp = !!(player?.keys?.['ShiftLeft'] || player?.keys?.['ShiftRight'])
      if (!wantsUp) this.collective = Math.min(this.collective, 0.85)
    } else if (!this.airborne) {
      this.group.position.y = gy
    }

    // винты: несущий крутится всегда при запущенном двигателе
    // (шаг влияет на обороты), хвостовой — быстрее и в другую сторону.
    // v266: спин вокруг ЛОКАЛЬНОЙ Z ноды (нормаль звезды ротора —
    // пруф v266_mi8_headless: в мире это строго [0,1,0]); раньше
    // крутили вокруг Y → «кубырком» не читался глазом (репорт юзера
    // «пропеллеры не двигаются»). ХВОСТОВОЙ — тоже вокруг локальной
    // Z: его звезда тоже в ЛОКАЛЬНОЙ плоскости XY (tailExt
    // [82,87,15] см — минимальный размах по Z); после GLB-поворота
    // ноды −90°X локальная Z смотрит в мире вдоль +Z (вбок от
    // фюзеляжа) — вертикальный винт в плоскости борта, как у Ми-8.
    // Оба материала из GLB ПОЛНОСТЬЮ прозрачны (opacity:0, пруф) —
    // поэтому винтов не было видно вовсе; чинится при загрузке
    // (transparent=false, opacity=1, тёмный цвет).
    this.rotorT += dt * (this.engineOn ? 14 + this.collective * 48 : 0)
    if (this.rotor && this.rotorQ) {
      this.rotor.quaternion.copy(this.rotorQ)
        .multiply(_qSpin.setFromAxisAngle(_axisZ, this.rotorT))
    }
    if (this.tailRotor && this.tailQ) {
      this.tailRotor.quaternion.copy(this.tailQ)
        .multiply(_qSpin.setFromAxisAngle(_axisZ, -this.rotorT * 2.6))
    }

    this.place()
    if (riding && player) this.syncPlayer(player)
  }

  dispose() {
    const i = dynamicColliders.indexOf(this.collider)
    if (i >= 0) dynamicColliders.splice(i, 1)
  }
}
