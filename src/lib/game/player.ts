// ============================================================
// Игрок: контроллер FPP, инвентарь, стрельба, лечение, гранаты
// ============================================================

import * as THREE from 'three'
import { WEAPONS, HEALS, VESTS, HELMETS, ATTACHMENTS, NV } from './constants'
import type { AmmoType, WeaponDef, AttachId } from './constants'
import { terrainHeight, floorHeight, resolveCollisions, groundHeight, raycastColliders, waterSurfaceAt } from './world'
import type { GameAudio } from './audio'
import type { LootEntity, LootItem, LootManager } from './loot'
import { buildWeaponModel, applyAttachments } from './weapons3d'

export interface WeaponSlot {
  weaponId: string | null
  mag: number
  att: string[]     // надетые модули
}

// Эффективные параметры оружия с учётом модулей и стойки
export interface EffStats {
  mag: number          // ёмкость магазина
  adsZoom: number
  spreadMul: number    // множитель разброса (модули)
  recoilMul: number    // множитель отдачи
  reload: number       // время перезарядки
  silenced: boolean    // глушитель (встроенный или модуль)
  scope: boolean       // сетка оптики при ADS
  stanceMul: number    // множитель разброса от стойки
  hearRadius: number   // радиус слуха ботов на выстрел (м)
  // v54: динамическая часть разброса (ADS/спринт/движение) — раньше
  // учитывалась только у НЕ-дробовиков: конус дроби игнорировал
  // прицеливание/присед/бег, а прицел HUD рисовал сжатие ×0.35 — врал
  spreadDyn: number
}

export interface PlayerInventory {
  slots: [WeaponSlot, WeaponSlot, WeaponSlot, WeaponSlot] // 1,2 основные | 3 пистолет | 4 кулаки
  activeSlot: number
  ammo: Record<AmmoType, number>
  heals: Record<string, number>
  grenades: number
  smokes: number
  molotovs: number
  flashes: number        // v13 «ЗАРЯ»: светошумовые
  mines: number         // v37 «ЗАПАДНЯ»: осколочные мины «ЛЕПЕСТОК»
  pnv: boolean          // v38 «СОВА»: прибор ночного видения надет (в рюкзаке)
  pnvCharge: number     // v38: остаток батареи, с
  vestLevel: number   // 0..3
  helmetLevel: number
}

export interface PlayerStats {
  kills: number
  damage: number
  survivedTime: number
  shotsFired: number
  shotsHit: number
  headshots: number
}

export type PlayerState = 'plane' | 'freefall' | 'parachute' | 'ground' | 'dead' | 'won'

// ОПТИМИЗАЦИЯ v9: позиции viewmodel — предсозданные векторы
// (раньше здесь аллоцировалось 2 Vector3 каждый кадр — мусор для GC)
const VM_POS_ADS = new THREE.Vector3(0.001, -0.148, -0.30)
const VM_POS_HIP = new THREE.Vector3(0.16, -0.20, -0.38)

export class PlayerController {
  pos = new THREE.Vector3(0, 400, 0)      // ноги
  vel = new THREE.Vector3()
  yaw = 0
  pitch = 0
  hp = 100
  boost = 0
  state: PlayerState = 'plane'
  crouched = false
  prone = false            // позиция «лёжа» (Z)
  sprinting = false
  grounded = true
  eyeH = 1.62
  private eyeCur = 1.62   // текущая высота глаз (плавная смена стойки)
  driving = false   // за рулём транспорта
  /** v45 «ПРОКАТ»: на аттракционе парка (кабинка колеса/лошадка
   *  карусели) — движение заблокировано, позицию синхронизирует
   *  RideSystem; СТРЕЛЬБА РАЗРЕШЕНА (верх колеса — снайперское
   *  гнездо 29 м), лечение/перезарядка — как обычно */
  riding = false
  /** v36 «КАРАУЛ»: за станковым пулемётом «УТЁС» (движение
   *  заблокировано, взгляд = наводка ствола; огонь — через
   *  onTurretFire, всё хозяйство — в game.ts) */
  manning = false

  // v15 «ШТУРМ» — ВЫНОСЛИВОСТЬ: спринт расходует запас (9/с),
  // восстановление — 7/с на ходу, 11/с стоя, 14/с сидя/лёжа;
  // при 0 — «сдох»: спринт блокируется до 25% (чтобы нельзя было
  // «пульсировать» на нулевой выносливости)
  stamina = 100
  private sprintLock = false

  // v17 «ШТОРМА» — ЗАГЛЯДЫВАНИЕ (Q/E): корпус остаётся за укрытием,
  // голова выносится вбок. Стена ограничивает вынос (рейкаст).
  leanTarget = 0        // -1 влево · +1 вправо (желаемое)
  leanCur = 0           // сглаженное 0..±1 (для камеры и глаз)

  // v22 «ПОЛДЕНЬ» — СВОБОДНЫЙ ОБЗОР (удерж. ALT): голова вертится,
  // корпус НЕТ — движение и стрельба остаются по основному курсу
  // (как в PUBG). Пока голова свёрнута — стрелять/бросать нельзя,
  // прицел скрыт. Отпустил ALT — голова плавно возвращается
  freeLook = false
  freeYaw = 0           // смещение взгляда по горизонтали (±2.4 рад)
  freePitch = 0         // по вертикали (±1.05 рад)

  inv: PlayerInventory = {
    slots: [
      { weaponId: null, mag: 0, att: [] },
      { weaponId: null, mag: 0, att: [] },
      { weaponId: null, mag: 0, att: [] },
      { weaponId: 'fists', mag: 0, att: [] },
    ],
    activeSlot: 3,
    // v25: + '545' — патроны АКС-74У «КСЮХА»
    ammo: { '9mm': 0, '45acp': 0, '556': 0, '545': 0, '762': 0, '12g': 0, '300mag': 0, '939': 0, 'rocket': 0, 'bolt': 0 },
    heals: { bandage: 0, firstaid: 0, medkit: 0, energy: 0, painkiller: 0 },
    grenades: 0,
    smokes: 0,
    molotovs: 0,
    flashes: 0,
    mines: 0, // v37 «ЗАПАДНЯ»
    pnv: false,       // v38 «СОВА»
    pnvCharge: 0,     // v38: заряд батареи, с
    vestLevel: 0,
    helmetLevel: 0,
  }

  stats: PlayerStats = { kills: 0, damage: 0, survivedTime: 0, shotsFired: 0, shotsHit: 0, headshots: 0 }

  // таймеры
  reloadTimer = 0
  healTimer = 0
  healItemId: string | null = null
  fireCooldown = 0
  switchTimer = 0

  // ввод
  keys: Record<string, boolean> = {}
  mouseDown = false
  ads = false
  firing = false

  audio: GameAudio
  sensitivity = 1.0
  fovBase = 75

  // viewmodel: детализированное оружие + руки
  viewModel = new THREE.Group()
  private vmGun = new THREE.Group()
  private weaponModels = new Map<string, THREE.Group>()
  private vmArms = new THREE.Group()
  private vmFlash: THREE.Mesh | null = null
  private vmRecoil = 0
  private stepDist = 0
  private vmCurrentId = ''
  private vmAttsKey = ''   // ключ набора модулей (пере-применение только при смене)

  onShot?: (w: WeaponDef, dir: THREE.Vector3, origin: THREE.Vector3, eff: EffStats) => void
  onMelee?: () => void
  /** v36 «КАРАУЛ»: ЛКМ за станковым «УТЁСом» — очередь (логика
   *  ленты/перегрева в game.ts; здесь только делегирование) */
  onTurretFire?: () => void
  onStateChange?: (s: PlayerState) => void
  /** v12 «ПАДЕНИЕ»: сильный удар о землю (вызывается при приземлении
   *  со скоростью выше безопасной; killed — упал насмерть) */
  onFallDamage?: (dmg: number, killed: boolean) => void

  /** v12: 0..1 — плавный признак «игрок движется» (для динамического прицела) */
  moveBlend = 0

  constructor(audio: GameAudio) {
    this.audio = audio

    // руки viewmodel (в тактических перчатках, держат оружие)
    const gloveMat = new THREE.MeshLambertMaterial({ color: 0x3a3d33 })
    const sleeveMat = new THREE.MeshLambertMaterial({ color: 0x5a6b48 })
    const cuffMat = new THREE.MeshLambertMaterial({ color: 0x26241e })
    // левая рука (согнута, поддерживает цевьё)
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.26), sleeveMat)
    armL.position.set(-0.055, -0.075, -0.16)
    armL.rotation.set(0.6, 0, 0.25)
    const handL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.075, 0.1), gloveMat)
    handL.position.set(-0.035, -0.03, -0.24)
    const cuffL = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.082, 0.035), cuffMat)
    cuffL.position.set(-0.045, -0.045, -0.185)
    cuffL.rotation.set(0.6, 0, 0.25)
    this.vmArms.add(armL, handL, cuffL)
    // часы на левом запястье
    const watch = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.028, 0.035), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }))
    watch.position.set(-0.052, -0.06, -0.17)
    watch.rotation.set(0.6, 0, 0.25)
    this.vmArms.add(watch)
    // правая рука (на рукояти)
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.22), sleeveMat)
    armR.position.set(0.06, -0.10, 0.02)
    armR.rotation.set(0.5, 0, -0.2)
    const handR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.09), gloveMat)
    handR.position.set(0.03, -0.055, -0.08)
    const cuffR = new THREE.Mesh(new THREE.BoxGeometry(0.083, 0.086, 0.035), cuffMat)
    cuffR.position.set(0.05, -0.075, -0.02)
    cuffR.rotation.set(0.5, 0, -0.2)
    this.vmArms.add(armR, handR, cuffR)
    this.vmGun.add(this.vmArms)
    this.viewModel.add(this.vmGun)
    this.rebuildWeaponModel('fists')
  }

  /** Построить модель активного оружия и показать её */
  private rebuildWeaponModel(id: string) {
    if (this.vmCurrentId === id) return
    // скрыть прошлые
    for (const m of this.weaponModels.values()) m.visible = false
    let model = this.weaponModels.get(id)
    if (!model) {
      model = buildWeaponModel(id)
      this.weaponModels.set(id, model)
      this.vmGun.add(model)
    }
    model.visible = true
    this.vmArms.visible = id !== 'fists'
    const fl = model.getObjectByName('flash')
    this.vmFlash = fl instanceof THREE.Mesh ? fl : null
    this.vmCurrentId = id
  }

  setState(s: PlayerState) {
    if (this.state === s) return
    this.state = s
    this.onStateChange?.(s)
  }

  activeWeapon(): WeaponDef {
    const slot = this.inv.slots[this.inv.activeSlot]
    return WEAPONS[slot.weaponId ?? 'fists'] ?? WEAPONS.fists
  }

  activeSlotData(): WeaponSlot {
    return this.inv.slots[this.inv.activeSlot]
  }

  /** Стойка: для HUD и заметности ботами */
  stance(): 'stand' | 'crouch' | 'prone' {
    if (this.prone) return 'prone'
    if (this.crouched) return 'crouch'
    return 'stand'
  }

  // -----------------------------------------------------------
  // Эффективные параметры активного оружия (модули + стойка)
  // -----------------------------------------------------------
  effectiveStats(): EffStats {
    const w = this.activeWeapon()
    const atts = this.activeSlotData().att ?? []
    const eff: EffStats = {
      mag: w.magSize,
      adsZoom: w.adsZoom,
      spreadMul: 1,
      recoilMul: 1,
      reload: w.reloadTime,
      silenced: !!w.silenced,
      scope: !!w.scoped,
      stanceMul: this.prone ? 0.5 : this.crouched ? 0.75 : 1,
      spreadDyn: (this.ads ? 0.35 : 1) * (this.sprinting ? 1.8 : 1) * (1 + this.moveBlend * 0.9),
      hearRadius: w.cls === 'launcher' ? 320 : w.cls === 'sniper' ? 150 : w.cls === 'dmr' ? 110 : w.cls === 'crossbow' ? 24 : 90,
    }
    for (const id of atts) {
      if (id === 'extmag') eff.mag = Math.round(w.magSize * 1.5)
      else if (id === 'scope4x') { eff.adsZoom = Math.max(4, w.adsZoom); eff.scope = true }
      else if (id === 'reddot') eff.spreadMul *= 0.8
      else if (id === 'compensator') eff.recoilMul *= 0.65
      else if (id === 'suppressor') eff.silenced = true
    }
    if (eff.silenced) eff.hearRadius = 24
    return eff
  }

  /** Надеть модуль на совместимое оружие (приоритет — активный слот) */
  attachModule(attId: string): string | null {
    const def = ATTACHMENTS[attId as AttachId]
    if (!def) return null
    const order = [this.inv.activeSlot, 0, 1, 2, 3].filter((v, i, arr) => arr.indexOf(v) === i)
    for (const i of order) {
      const s = this.inv.slots[i]
      const w = WEAPONS[s.weaponId ?? '']
      if (!w || w.cls === 'melee') continue
      if (!def.classes.includes(w.cls)) continue
      if (attId === 'suppressor' && w.silenced) continue // глушитель уже встроен
      if (s.att.includes(attId)) continue
      s.att.push(attId)
      return `${def.name} → ${w.name}`
    }
    return null
  }

  toggleProne() {
    // v48: + riding — на колесе обозрения «лечь» нельзя (глаз
    // проваливался в кабинку, HUD врал prone)
    // v49: + manning — за «УТЁСОМ» тоже нельзя: камера тонула в
    // настиле вышки (0.45 м), а стелс-множитель 0.55 работал даже
    // с очередями 12,7 мм — турель + «невидимка» одновременно
    if (this.state !== 'ground' || this.driving || this.riding || this.manning) return
    this.prone = !this.prone
    if (this.prone) this.crouched = false
    this.audio.click()
  }

  // ------------------------------------------------------------
  // Ввод мыши
  // ------------------------------------------------------------
  onMouseMove(dx: number, dy: number) {
    const sens = this.sensitivity * 0.0022 * (this.ads ? 0.55 : 1)
    // v22: свободный обзор — мышь крутит ГОЛОВУ (камеру),
    // корпус/прицеливание не трогаем
    if (this.freeLook) {
      this.freeYaw = Math.max(-2.4, Math.min(2.4, this.freeYaw - dx * sens))
      this.freePitch = Math.max(-1.05, Math.min(1.05, this.freePitch - dy * sens))
      return
    }
    this.yaw -= dx * sens
    this.pitch -= dy * sens
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch))
  }

  /** v22: угол камеры с учётом свободного обзора (голова + корпус) */
  viewYaw(): number { return this.yaw + this.freeYaw }

  /** v22: наклон камеры с учётом свободного обзора */
  viewPitch(): number {
    return Math.max(-1.45, Math.min(1.45, this.pitch + this.freePitch))
  }

  lookDir(): THREE.Vector3 {
    // v12 БАГФИКС «ПЕРЕВЁРНУТАЯ ВЕРТИКАЛЬ ПРИЦЕЛА»: раньше весь вектор
    // негировался (.negate()), из-за чего вертикаль была ИНВЕРТИРОВАНА
    // относительно камеры — камера смотрит вверх, а пуля летит вниз
    // (и наоборот). Проверено живым тестом: при pitch=+0.5 камера +0.479,
    // lookDir −0.479. Теперь направление СОВПАДАЕТ с камерой:
    // forward = (−sin(yaw)·cos(pitch), sin(pitch), −cos(yaw)·cos(pitch))
    return new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    ).normalize()
  }

  /** v17: вектор «право» от взгляда (для выноса глаз при заглядывании) */
  private rightVec(): THREE.Vector3 {
    return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
  }

  /** v17: текущий вынос −1..1 (для крена камеры и индикатора HUD) */
  get lean(): number { return this.leanCur }

  eyePos(): THREE.Vector3 {
    // v17 «ШТОРМА»: при заглядывании глаза выносятся вбок (до 0.42 м)
    // и чуть опускаются — стрельба идёт ИЗ-ЗА угла, а не сквозь стену
    const eyeH2 = (this.crouched || this.prone) ? this.eyeCur : this.eyeH
    const p = new THREE.Vector3(this.pos.x, this.pos.y + eyeH2 - Math.abs(this.leanCur) * 0.08, this.pos.z)
    if (this.leanCur !== 0) p.addScaledVector(this.rightVec(), this.leanCur * 0.42)
    return p
  }

  // ------------------------------------------------------------
  // Обновление (земля)
  // ------------------------------------------------------------
  update(dt: number, canMove: boolean) {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt)
    this.switchTimer = Math.max(0, this.switchTimer - dt)
    this.stats.survivedTime += dt

    // перезарядка
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt
      if (this.reloadTimer <= 0) this.finishReload()
    }

    // лечение
    if (this.healTimer > 0 && this.healItemId) {
      this.healTimer -= dt
      if (this.healTimer <= 0) this.finishHeal()
    }

    // буст-реген
    if (this.boost > 0) {
      const drain = Math.min(this.boost, dt * 0.9)
      this.boost -= drain
      if (this.hp < 100) this.hp = Math.min(100, this.hp + drain * (this.boost > 60 ? 1.4 : this.boost > 30 ? 0.9 : 0.5))
    }

    if (this.state === 'ground' && canMove) this.updateGround(dt)
    if (this.state === 'freefall') this.updateFreefall(dt)
    if (this.state === 'parachute') this.updateParachute(dt)

    // плавная смена высоты глаз (стоя → сидя → лёжа)
    const targetEye = this.prone ? 0.45 : this.crouched ? 1.05 : this.eyeH
    this.eyeCur += (targetEye - this.eyeCur) * Math.min(1, dt * 7)

    // v17: сглаживание выноса заглядывания (возврат к 0 — тоже плавно);
    // за рулём/в падении вынос мгновенно гасится
    const wantLean = this.state === 'ground' && !this.driving ? this.leanTarget : 0
    this.leanCur += (wantLean - this.leanCur) * Math.min(1, dt * 9)
    if (Math.abs(this.leanCur) < 0.003) this.leanCur = 0

    // v22: возврат головы после свободного обзора — плавный (~0.15 с),
    // не дёргает камеру рывком
    if (!this.freeLook) {
      if (this.freeYaw !== 0) {
        this.freeYaw *= Math.exp(-dt * 15)
        if (Math.abs(this.freeYaw) < 0.002) this.freeYaw = 0
      }
      if (this.freePitch !== 0) {
        this.freePitch *= Math.exp(-dt * 15)
        if (Math.abs(this.freePitch) < 0.002) this.freePitch = 0
      }
    }

    // viewmodel анимация
    this.updateViewModel(dt)
  }

  private updateGround(dt: number) {
    // за рулём позицию синхронизирует транспорт; v36: за станковым
    // «УТЁСом» игрок стоит на месте — наводка только взглядом;
    // v45: на аттракционе — позицию держит RideSystem (катание)
    if (this.driving || this.manning || this.riding) return
    const k = this.keys
    let mx = 0, mz = 0
    if (k['KeyW']) mz += 1
    if (k['KeyS']) mz -= 1
    if (k['KeyA']) mx -= 1
    if (k['KeyD']) mx += 1

    this.crouched = !!k['KeyC'] && !this.prone
    // v15: спринт требует выносливости; блок до 25% после полного
    // исчерпания — бег становится ресурсом, а не «зажал Shift и forgot».
    // Порог > 0 (а не > 1): иначе у нуля возникало бы «дрожание»
    // спринт↔реген и блокировка никогда не включалась
    if (this.sprintLock && this.stamina >= 25) this.sprintLock = false
    const wantSprint = !!k['ShiftLeft'] && mz > 0 && !this.crouched && !this.prone && !this.ads
    this.sprinting = wantSprint && !this.sprintLock && this.stamina > 0
    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 9)
      if (this.stamina <= 0) { this.stamina = 0; this.sprintLock = true; this.sprinting = false }
    } else {
      // буст > 30 — как энергетик: дыхание восстанавливается быстрее
      const moving = mz !== 0 || mx !== 0
      const regen = (this.crouched || this.prone) ? 14 : moving ? 7 : 11
      this.stamina = Math.min(100, this.stamina + dt * regen * (this.boost > 30 ? 1.4 : 1))
    }

    const boostSpeed = this.boost > 50 ? 1.08 : 1
    let speed = this.prone ? 1.6 : this.crouched ? 3.1 : this.sprinting ? 8.6 : 5.5
    if (this.ads) speed *= 0.6
    if (this.healTimer > 0 || this.reloadTimer > 0) speed *= 0.65
    // в воде плывём медленнее (на мосту — как на суше: v10 groundHeight;
    // v12 — с учётом высоты ног: ПОД мостом тоже вода, а не «суша-палуба»;
    // v55 «ПРИЛИВ» — и в водохранилище «ТИХОЕ»: уровень из waterSurfaceAt)
    // v56 БАГФИКС «×0.52 по СУХОМУ пирсу»: waterTh считался через
    // groundHeight — он знает мосты, но НЕ коллайдеры пирсов/гребня:
    // на настиле «ТИХОГО» (7.25) под ногами террен 3.7..6.2 < 6.7 —
    // «вода», и игрок ходил по доскам со скоростью пловца. То же жило
    // и у морских пирсов (Каменка/санаторий: террен под настилом < 0.2).
    // Теперь — floorHeight: настил/гребень/палуба СУХИЕ, брод и плавание — честно медленные
    const wsSpd = waterSurfaceAt(this.pos.x, this.pos.z)
    const waterTh = floorHeight(this.pos.x, this.pos.z, this.pos.y + 0.3)
    if (wsSpd !== null && waterTh < wsSpd + 0.2) speed *= 0.52
    speed *= boostSpeed

    const len = Math.hypot(mx, mz)
    let moveX = 0, moveZ = 0
    if (len > 0) {
      mx /= len; mz /= len
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
      // вперёд = -Z в локальных координатах
      moveX = (mx * cos - mz * sin)
      moveZ = (-mx * sin - mz * cos)
      // движение подтактами (≤0.22 м за такт): стены нельзя «проскочить»
      // ни на каком FPS, коллизия решается на каждом подтакте
      const dist = speed * dt
      const steps = Math.max(1, Math.min(24, Math.ceil(dist / 0.22)))
      for (let s = 0; s < steps; s++) {
        this.pos.x += moveX * dist / steps
        this.pos.z += moveZ * dist / steps
        resolveCollisions(this.pos, 0.4, 1.8, this.pos.y)
      }
      // шаги
      this.stepDist += speed * dt
      const stepLen = this.sprinting ? 2.6 : this.crouched ? 3.4 : 2.0
      if (this.stepDist > stepLen) {
        this.stepDist = 0
        this.audio.footstep(this.sprinting)
      }
    }

    // v12: динамический прицел — плавный признак движения
    this.moveBlend += ((len > 0 ? 1 : 0) - this.moveBlend) * Math.min(1, dt * 7)

    // v17 «ШТОРМА» — ЗАГЛЯДЫВАНИЕ Q/E (hold): цель выноса, стена
    // ограничивает (рейкаст от глаз вправо/влево на 0.6 м)
    {
      let want = 0
      if (k['KeyQ']) want -= 1
      if (k['KeyE']) want += 1
      if (want !== 0) {
        const base = new THREE.Vector3(this.pos.x, this.pos.y + (this.crouched ? this.eyeCur : this.eyeH) - 0.1, this.pos.z)
        const dir = this.rightVec().multiplyScalar(want)
        const hit = raycastColliders(base, dir, 0.62)
        if (hit && hit.dist < 0.55) {
          // до стены — максимум 85% дистанции, но не меньше нуля
          want = Math.sign(want) * Math.max(0, (hit.dist - 0.1) / 0.45)
        }
      }
      this.leanTarget = want
    }

    // гравитация и прыжок (лёжа не встаём в прыжок)
    const floorY = floorHeight(this.pos.x, this.pos.z, this.pos.y)
    if (this.grounded && k['Space'] && !this.crouched && !this.prone) {
      this.vel.y = 5.8
      this.grounded = false
    }
    if (!this.grounded) {
      // v12 «НОСОМ В ВОДУ»: вход в воду гасит вертикальную скорость —
      // иначе падение в залив «разгонялось» до дна и при выходе
      // на берег игрок получал удар несуществующей скорости
      // v55: и озеро «ТИХОЕ» — поверхность из waterSurfaceAt
      const wsFall = waterSurfaceAt(this.pos.x, this.pos.z)
      const inWater = wsFall !== null && this.pos.y < wsFall + 0.8
      if (inWater && this.vel.y < -3) this.vel.y = -3
      this.vel.y -= 16 * dt
      this.pos.y += this.vel.y * dt
      // v11: приземление только при ПАДЕНИИ (vel.y ≤ 0) — прыжок под
      // низким потолком не «прилипает» к полу сверху. Пол выше ног
      // не более чем на 0.7 (правило floorHeight), так что приземление
      // рядом со ступенью/кромкой — честный шаг на неё, а не телепорт
      if (this.vel.y <= 0 && this.pos.y <= floorY) {
        // v12 «ПАДЕНИЕ»: урон от удара о землю. Безопасно до ~4.5 м
        // (12 м/с); вода (пол < 0.2) гасит скорость — с моста можно нырять
        // v55: пол ниже зеркала воды — тоже «вода» (нырок с гребня
        // в «ТИХОЕ» безопасен, как и в море)
        const wsDmg = waterSurfaceAt(this.pos.x, this.pos.z)
        const safeFloor = wsDmg === null ? 0.2 : wsDmg + 0.2
        const impactV = -this.vel.y
        if (impactV > 12 && floorY > safeFloor) {
          const dmg = (impactV - 12) * 4
          this.hp -= dmg
          const killed = this.hp <= 0
          if (killed) { this.hp = 0; this.setState('dead') }
          this.onFallDamage?.(dmg, killed)
        }
        this.pos.y = floorY
        this.vel.y = 0
        this.grounded = true
      }
    } else {
      // v11 «ВЫСОТА»: прилипание к полу.
      // Вверх (ступень ≤ 0.55) — МГНОВЕННО: раньше плавное подтягивание
      // (dt·18) отставало от шага — ступень впереди «прорастала» в стену,
      // подъём дёргался, а между верхней ступенью и перекрытием
      // можно было провалиться насквозь.
      // Вниз до 0.65 м — тоже мгновенно (плавный спуск по лестнице
      // и пандусу), глубже — отрываемся от пола (крыша, обрыв).
      const dy = floorY - this.pos.y
      if (dy >= -0.65) {
        this.pos.y = floorY
      } else {
        this.grounded = false
        this.vel.y = 0
      }
    }

    // коллизии
    resolveCollisions(this.pos, 0.4, 1.8, this.pos.y)

    // вода — плаваем: тело погружено, глаза над поверхностью
    // v55: уровень — из waterSurfaceAt (море 0 / «ТИХОЕ» 6.5)
    const wsSwim = waterSurfaceAt(this.pos.x, this.pos.z)
    if (wsSwim !== null && this.pos.y < wsSwim + 0.5) {
      this.pos.y = Math.max(this.pos.y, wsSwim - 1.25)
    }
  }

  private updateFreefall(dt: number) {
    const k = this.keys
    // управление падением
    const dir = this.lookDir()
    const speed = 34
    let mx = 0, mz = 0
    if (k['KeyW']) { mx += dir.x; mz += dir.z }
    if (k['KeyS']) { mx -= dir.x; mz -= dir.z }
    if (k['KeyA']) { mx += dir.z; mz -= dir.x }
    if (k['KeyD']) { mx -= dir.z; mz += dir.x }
    const len = Math.hypot(mx, mz)
    if (len > 0) {
      this.pos.x += mx / len * speed * dt
      this.pos.z += mz / len * speed * dt
    }
    const dive = this.pitch < -0.6 ? 1.6 : 1
    this.pos.y -= 48 * dive * dt
    // v49 БАГФИКС «приводнение на дно»: свободное падение над глубокой
    // водой «приземлялось» по ДНУ (terrainHeight −5..−8): под куполом
    // камера погружалась на 1–2 с. Теперь встреча с зеркалом воды —
    // уже посадка в режим плавания (глаза у поверхности).
    // v55: и озеро — зеркало из waterSurfaceAt (6.5)
    const wsF = waterSurfaceAt(this.pos.x, this.pos.z)
    if (wsF !== null && this.pos.y <= wsF + 0.02) {
      this.pos.y = Math.max(terrainHeight(this.pos.x, this.pos.z), wsF - 1.25)
      this.vel.set(0, 0, 0)
      this.land()
      return
    }
    // v10: приземляемся и на палубу моста; v11 — и на крыши/перекрытия;
    // v12 — с учётом высоты (падаем именно на палубу, не «подсасываемся»)
    const th = groundHeight(this.pos.x, this.pos.z, this.pos.y)
    if (this.pos.y < th + 85) {
      // авто-парашют
      this.openParachute()
    }
    const floorY = floorHeight(this.pos.x, this.pos.z, this.pos.y)
    if (this.pos.y <= floorY) {
      this.pos.y = floorY
      this.land()
    }
  }

  private updateParachute(dt: number) {
    const dir = this.lookDir()
    // v48 БАГФИКС «СНОС ПОД КУПОЛОМ»: раньше mx = dir.x (+ W: dir.x*1.5)
    // нормализовался — с W и без W вектор ОДИНАКОВЫЙ, и игрока ВСЕГДА
    // сносило 9 м/с по взгляду даже с отпущенными клавишами. Теперь:
    // без клавиш — тихий дрейф 4 м/с, [W] — ход 10 м/с, [A]/[D] — бочовая
    // тяга 4.5 м/с (управление куполом как в десанте).
    const len = Math.hypot(dir.x, dir.z) || 1
    const fwd = this.keys['KeyW'] === true ? 10 : 4
    let vx = dir.x / len * fwd
    let vz = dir.z / len * fwd
    const side = (this.keys['KeyD'] === true ? 1 : 0) - (this.keys['KeyA'] === true ? 1 : 0)
    if (side !== 0) {
      vx += -dir.z / len * side * 4.5
      vz += dir.x / len * side * 4.5
    }
    this.pos.x += vx * dt
    this.pos.z += vz * dt
    this.pos.y -= 6.2 * dt
    // v49 БАГФИКС: купол над глубокой водой опускался ПОД поверхность
    // до самого дна — теперь приводнение = посадка в плавание
    // v55: и озеро — зеркало из waterSurfaceAt
    const wsP = waterSurfaceAt(this.pos.x, this.pos.z)
    if (wsP !== null && this.pos.y <= wsP + 0.02) {
      this.pos.y = Math.max(terrainHeight(this.pos.x, this.pos.z), wsP - 1.25)
      this.land()
      return
    }
    // v10: приземляемся и на палубу моста; v11 — и на крыши/перекрытия
    const floorY = floorHeight(this.pos.x, this.pos.z, this.pos.y)
    if (this.pos.y <= floorY) {
      this.pos.y = floorY
      this.land()
    }
  }

  openParachute() {
    if (this.state === 'freefall') {
      this.setState('parachute')
      this.audio.parachute()
    }
  }

  private land() {
    this.setState('ground')
    this.grounded = true
    this.vel.set(0, 0, 0)
  }

  // ------------------------------------------------------------
  // Стрельба (вызывается из game.ts при ЛКМ)
  // ------------------------------------------------------------
  tryFire(): boolean {
    // v22: голова свёрнута свободным обзором — стрелять нельзя
    // (ствол смотрит по корпусу, прицел скрыт)
    if (this.freeLook) return false
    if (this.state !== 'ground' || this.driving) return false
    // v36 «КАРАУЛ»: за станковым «УТЁСом» — очередь через делегат
    // (лента/перегрев/наведение — в game.ts). freeLook выше уже
    // отсёк случай «голова свёрнута» — пули не летят против взгляда
    if (this.manning) {
      // v52 БАГФИКС «ПЕРЕВЯЗКА + ОЧЕРЕДЬ»: ветка турели стояла ДО
      // гейта healTimer — за «УТЁСОМ» можно было перевязываться и
      // одновременно поливать огнём (любое оружие при лечении
      // блокируется). Лечение глушит и турель
      if (this.healTimer > 0) return false
      this.onTurretFire?.()
      return true
    }
    if (this.fireCooldown > 0 || this.reloadTimer > 0 || this.switchTimer > 0 || this.healTimer > 0) return false
    const w = this.activeWeapon()
    const slot = this.activeSlotData()
    // v25 «ЗЕНИТ»: бинокль — предмет наблюдателя: не стреляет и не
    // «клацает» пустым (весь смысл — ПКМ: 9х оптика). Смена оружия — клавишей
    if (w.cls === 'binocular') return false
    if (w.cls === 'melee') {
      this.fireCooldown = w.rof
      this.vmRecoil = 1
      this.onMelee?.()
      return true
    }
    if (slot.mag <= 0) {
      this.audio.click()
      this.fireCooldown = 0.3
      this.tryReload()
      return false
    }
    slot.mag--
    this.fireCooldown = w.rof
    this.vmRecoil = Math.min(2, this.vmRecoil + 1)
    this.stats.shotsFired++
    const eff = this.effectiveStats()
    // v23 БАГФИКС «выстрел выше прицела»: направление выстрела считалось
    // ПОСЛЕ подброса отдачи — каждый одиночный выстрел уходил выше
    // перекрестия на 1.3×отдачи (РПГ на 25 м — на 1.8 м, снайперка —
    // на 0.7 м). Теперь пуля/ракета летит по прицелу НА МОМЕНТ клика,
    // а подброс камеры влияет на СЛЕДУЮЩИЙ выстрел (как в жанре:
    // очередь «лестницей», одиночный — точный)
    const dir = this.lookDir()
    // v49 БАГФИКС «прицел врал игроку»: полоса движения (moveBlend)
    // раздувала ДИНАМИЧЕСКОЕ ПЕРЕКРЕСТИЕ до +90% (game.ts spreadNow),
    // но в реальный разброс не входила — бег-и-стрельба была лазерной,
    // а честно остановившийся игрок зря «страдал» визуально. Теперь
    // HUD и пуля считают по ОДНОЙ формуле (движение + спринт + стойка)
    // v54: динамические множители (ADS/спринт/движение) вынесены в
    // eff.spreadDyn — теперь ОДНА формула и для дробовиков (раньше
    // конус дроби их полностью игнорировал)
    const spread = w.spread * eff.spreadMul * eff.stanceMul * eff.spreadDyn
    // v49 БАГФИКС «двойной конус дробовика»: базовый джиттер применялся
    // и к дробовикам, а fireHitscan ДОБАВЛЯЛ per-pellet ×2.5 — конус
    // размазывался вдвое, и все 9 дробин несли ОДИН общий сдвиг от
    // точки прицеливания. Для pellets>1 джиттер живёт ТОЛЬКО в
    // fireHitscan — девять НЕЗАВИСИМЫХ дробин
    if ((w.pellets ?? 1) <= 1) {
      dir.x += (Math.random() - 0.5) * spread * 2
      dir.y += (Math.random() - 0.5) * spread * 2
      dir.z += (Math.random() - 0.5) * spread * 2
      dir.normalize()
    }
    // подброс камеры (компенсатор гасит отдачу) — уже ПОСЛЕ выстрела
    this.pitch += w.recoil * eff.recoilMul * (0.7 + Math.random() * 0.6)
    this.yaw += (Math.random() - 0.5) * w.recoil * eff.recoilMul * 0.4
    // v51 БАГФИКС «пуля выше прицела в длинной очереди»: кламп ±1.45
    // жил только в onMouseMove/viewPitch — мышь ре-клампит при ДВИЖЕНИИ,
    // а в очереди без движения камеры pitch от отдачи уходил выше —
    // камера замирала у «потолка», а lookDir() (пули!) продолжал
    // задираться выше перекрестия. Клампим сразу после сложения
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch))
    this.onShot?.(w, dir, this.eyePos(), eff)
    // v23 «ГОРН»: у РПГ свой звук запуска (в game.fireRocket) —
    // обычный выстрел не играем
    if (w.cls !== 'launcher') this.audio.gunshot(w.cls, 0, 0, eff.silenced)
    // вспышка на дуле активной модели (глушитель — слабая и короткая)
    if (this.vmFlash) {
      const fm = this.vmFlash.material as THREE.MeshBasicMaterial
      fm.opacity = eff.silenced ? 0.28 : 0.95
      this.vmFlash.scale.setScalar(eff.silenced ? 0.4 : 0.8 + Math.random() * 0.8)
    }
    return true
  }

  tryReload() {
    const w = this.activeWeapon()
    if (w.cls === 'melee' || !w.ammo) return false
    const slot = this.activeSlotData()
    const eff = this.effectiveStats()
    if (slot.mag >= eff.mag) return false
    if (this.inv.ammo[w.ammo] <= 0) return false
    if (this.reloadTimer > 0) return false
    this.reloadTimer = eff.reload
    this.audio.reload()
    return true
  }

  private finishReload() {
    const w = this.activeWeapon()
    const slot = this.activeSlotData()
    if (!w.ammo) return
    const eff = this.effectiveStats()
    const need = eff.mag - slot.mag
    const take = Math.min(need, this.inv.ammo[w.ammo])
    slot.mag += take
    this.inv.ammo[w.ammo] -= take
  }

  switchSlot(n: number) {
    if (n < 0 || n > 3) return
    if (this.inv.slots[n].weaponId === null) return
    if (this.inv.activeSlot === n) return
    this.inv.activeSlot = n
    this.reloadTimer = 0
    this.switchTimer = 0.45
    this.audio.click()
  }

  // ------------------------------------------------------------
  // Лечение
  // ------------------------------------------------------------
  useHeal(id: string): boolean {
    if (this.healTimer > 0) return false
    if (this.state !== 'ground') return false
    // v13 БАГФИКС: за рулём не лечимся (как и не стреляем) — сначала выйди
    if (this.driving) return false
    const h = HEALS[id]
    if (!h || (this.inv.heals[id] ?? 0) <= 0) return false
    if (h.kind === 'hp') {
      const cap = h.hpCap ?? 100
      if (this.hp >= cap) return false
      // v48: убрана недостижимая строка `hp>=100 && medkit` — cap
      // медпакета и так 100, первая проверка уже отсекает
    } else {
      if (this.boost >= 100) return false
    }
    this.healTimer = h.useTime
    this.healItemId = id
    this.audio.eat()
    return true
  }

  private finishHeal() {
    const id = this.healItemId
    this.healItemId = null
    if (!id) return
    const h = HEALS[id]
    if (!h || (this.inv.heals[id] ?? 0) <= 0) return
    this.inv.heals[id]--
    if (h.kind === 'hp') {
      const cap = h.hpCap ?? 100
      this.hp = Math.min(cap, this.hp + h.value)
      if (id === 'medkit') this.hp = 100
    } else {
      this.boost = Math.min(100, this.boost + h.value)
    }
  }

  cancelActions() {
    this.healTimer = 0
    this.healItemId = null
    this.reloadTimer = 0
  }

  // ------------------------------------------------------------
  // Урон
  // ------------------------------------------------------------
  takeDamage(dmg: number, headshot: boolean): number {
    const red = headshot ? [0, 0.3, 0.4, 0.55][this.inv.helmetLevel] : [0, 0.3, 0.4, 0.55][this.inv.vestLevel]
    const actual = dmg * (1 - red)
    this.hp -= actual
    if (this.hp <= 0) {
      this.hp = 0
      this.setState('dead')
    }
    return actual
  }

  zoneDamage(dps: number, dt: number) {
    this.hp -= dps * dt
    if (this.hp <= 0) { this.hp = 0; this.setState('dead') }
  }

  // ------------------------------------------------------------
  // Лут: подбор
  // ------------------------------------------------------------
  pickup(e: LootEntity, loot: LootManager): string | null {
    const item = e.item
    switch (item.kind) {
      case 'weapon': {
        const w = WEAPONS[item.id]
        if (!w) return null
        // куда кладём
        let slotIdx: number
        if (w.cls === 'pistol') slotIdx = 2
        else if (w.cls === 'melee') slotIdx = 3
        else {
          // основная: в пустой слот или активный
          if (this.inv.slots[0].weaponId === null) slotIdx = 0
          else if (this.inv.slots[1].weaponId === null) slotIdx = 1
          else slotIdx = this.inv.activeSlot <= 1 ? this.inv.activeSlot : 0
        }
        const oldWeapon = this.inv.slots[slotIdx]
        // если там было оружие — выбрасываем его вместе с модулями
        if (oldWeapon.weaponId && oldWeapon.weaponId !== 'fists') {
          const oldW = WEAPONS[oldWeapon.weaponId]
          // v15 БАГФИКС «бесконечные магазины»: раньше выброшенное
          // оружие теряло патроны в стволе, а подбираемое — всегда
          // давало ПОЛНЫЙ магазин: меняй-подбирай → бесконечные
          // патроны без тренчкота. Теперь магазин сохраняется в луте
          // v48 БАГФИКС «ИСПАРИВШИЕСЯ ПАТРОНЫ»: с «Удлинённым магазином»
          // ствол заряжался до 1.5×magSize, при выбросе лут нёс mag=45,
          // а при обратном подборе клампился к 30 — 15 РЕАЛЬНО взятых
          // из запаса патронов исчезали. Теперь излишек при выбросе
          // возвращается в запас, лут несёт только базовую ёмкость.
          let dropMag = oldWeapon.mag ?? 0
          if (dropMag > oldW.magSize) {
            if (oldW.ammo) this.inv.ammo[oldW.ammo] += dropMag - oldW.magSize
            dropMag = oldW.magSize
          }
          loot.spawn({ kind: 'weapon', id: oldWeapon.weaponId, amount: 0, weaponDef: oldW, mag: dropMag }, this.pos.x + 0.8, this.pos.y + 0.2, this.pos.z + 0.8)
          for (const att of oldWeapon.att) {
            loot.spawn({ kind: 'attach', id: att, amount: 0 }, this.pos.x + 1.4, this.pos.y + 0.2, this.pos.z + (Math.random() - 0.5))
          }
        }
        // v15: подбираем СВОЙ магазин (сколько было в стволе),
        // свежий с земли — полный (mag не задан)
        this.inv.slots[slotIdx] = { weaponId: item.id, mag: Math.max(0, Math.min(w.magSize, item.mag ?? w.magSize)), att: [] }
        if (this.inv.activeSlot === 3 || (this.inv.activeSlot <= 1 && slotIdx <= 1)) {
          this.inv.activeSlot = slotIdx
          // v49 БАГФИКС «перезарядка из прошлого ствола»: смена слота
          // ПОДХВАТОМ не сбрасывала reloadTimer — недоигранный цикл
          // РПК (остаток ~0.3 с) доигрывал уже на КАРА-98: мгновенный
          // полный магазин без своих 4 с. Плюс задержка экипировки,
          // как у обычной смены оружия (switchSlot)
          this.reloadTimer = 0
          this.switchTimer = 0.45
        }
        return w.name
      }
      case 'ammo': {
        const t = item.id as AmmoType
        this.inv.ammo[t] += item.amount
        return `+${item.amount} патр.`
      }
      case 'vest': {
        const v = VESTS.find(x => x.id === item.id)
        if (!v || v.level <= this.inv.vestLevel) return null
        // v18: старый бронежилет не исчезает — падает под ноги
        // (можно вернуться за ним, если новый оказался хуже)
        const oldV = VESTS.find(x => x.level === this.inv.vestLevel)
        if (oldV) loot.spawn({ kind: 'vest', id: oldV.id, amount: 0 }, this.pos.x - 0.8, this.pos.y + 0.2, this.pos.z + 0.8)
        this.inv.vestLevel = v.level
        return v.name
      }
      case 'helmet': {
        const h = HELMETS.find(x => x.id === item.id)
        if (!h || h.level <= this.inv.helmetLevel) return null
        // v18: старый шлем — тоже под ноги, а не «в никуда»
        const oldH = HELMETS.find(x => x.level === this.inv.helmetLevel)
        if (oldH) loot.spawn({ kind: 'helmet', id: oldH.id, amount: 0 }, this.pos.x - 0.8, this.pos.y + 0.2, this.pos.z - 0.8)
        this.inv.helmetLevel = h.level
        return h.name
      }
      case 'heal': {
        this.inv.heals[item.id] = (this.inv.heals[item.id] ?? 0) + item.amount
        return `${HEALS[item.id]?.name} +${item.amount}`
      }
      case 'grenade': {
        this.inv.grenades += item.amount
        return `Граната +${item.amount}`
      }
      case 'smoke': {
        this.inv.smokes += item.amount
        return `Дымовая +${item.amount}`
      }
      case 'molotov': {
        this.inv.molotovs += item.amount
        return `Молотов +${item.amount}`
      }
      case 'flash': {
        this.inv.flashes += item.amount
        return `«ЗАРЯ» +${item.amount}`
      }
      case 'mine': {
        this.inv.mines += item.amount
        return `Мина +${item.amount}`
      }
      // v38 «СОВА»: ПНВ — единственный (как броня: вторая пара
      // не нужна — null, остаётся на земле для другого беглеца)
      case 'pnv': {
        if (this.inv.pnv) return null
        this.inv.pnv = true
        this.inv.pnvCharge = NV.batterySec
        return `ПНВ «СОВА» · БАТАРЕЯ ${NV.batterySec} с`
      }
      case 'attach': {
        const label = this.attachModule(item.id)
        return label // null — не подошло ни к одному стволу
      }
    }
  }

  // ------------------------------------------------------------
  // Viewmodel
  // ------------------------------------------------------------
  attachViewModel(camera: THREE.Camera) {
    camera.add(this.viewModel)
    this.viewModel.position.set(0.22, -0.22, -0.45)
  }

  updateViewModel(dt: number) {
    const ads = this.ads && this.state === 'ground'
    const w = this.activeWeapon()
    // модель под активное оружие (+ его модули, только при смене набора)
    this.rebuildWeaponModel(w.id)
    if (w.cls !== 'melee') {
      const att = this.activeSlotData().att
      const attKey = w.id + '|' + att.join(',')
      if (attKey !== this.vmAttsKey) {
        const model = this.weaponModels.get(w.id)
        if (model) applyAttachments(model, att)
        this.vmAttsKey = attKey
      }
    }
    // масштаб по классу (длинные — компактнее в руках);
    // бинокль наоборот крупнее — он маленький, а в руках должен читаться
    const scale = w.cls === 'binocular' ? 1.7 : w.cls === 'pistol' ? 1.0 : w.cls === 'smg' ? 0.9 : w.cls === 'sniper' || w.cls === 'dmr' || w.cls === 'lmg' ? 0.78 : w.cls === 'launcher' ? 0.72 : w.cls === 'crossbow' ? 0.95 : 0.88
    this.vmGun.scale.setScalar(scale)
    // положение: у лица / от бедра (без аллокаций в кадре)
    this.viewModel.position.lerp(ads ? VM_POS_ADS : VM_POS_HIP, Math.min(1, dt * 10))
    // отдача
    this.vmRecoil = Math.max(0, this.vmRecoil - dt * 6)
    this.vmGun.position.z = this.vmRecoil * 0.06
    this.vmGun.position.y = -this.vmRecoil * 0.015
    // перезарядка опускает пушку
    if (this.reloadTimer > 0 || this.healTimer > 0) {
      this.vmGun.rotation.x = Math.min(0.9, this.vmGun.rotation.x + dt * 4)
    } else {
      this.vmGun.rotation.x = Math.max(0, this.vmGun.rotation.x - dt * 4)
    }
    // покачивание при ходьбе
    const bob = Math.sin(performance.now() * 0.008) * (this.sprinting ? 0.012 : 0.005)
    this.viewModel.position.y += bob
    // вспышка гаснет
    if (this.vmFlash) {
      const fm = this.vmFlash.material as THREE.MeshBasicMaterial
      if (fm.opacity > 0) fm.opacity = Math.max(0, fm.opacity - dt * 14)
    }
  }

  get ammoInMag(): number { return this.activeSlotData().mag }
  get ammoReserve(): number {
    const w = this.activeWeapon()
    return w.ammo ? this.inv.ammo[w.ammo] : 0
  }
}
