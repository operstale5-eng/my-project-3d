// ============================================================
// v141 «СБИВАЕМЫЕ КОНУСЫ»: дорожные конусы, которые можно сбить
// машиной, пулей, взрывом или пинком — летят, кувыркаются,
// лежат до конца матча. Плюс СЛАЛОМ у АЗС «ГАЛОГЕН»:
// трасса-змейка из конусов, арки СТАРТ/ФИНИШ, таймер,
// рекорд в localStorage, штраф +1 с за сбитый конус.
//
// v141.1 — зачистка по аудиту (2 агента):
//  №1  арки хранятся в массиве → disposeArch реально снимает их
//      (был мёртвый метод: archGroup никто не присваивал)
//  №2  трасса сдвинута на запад: финишная арка стояла В 1.6 м от
//      оси Р-9 (Порт→Дубки), т.е. посреди асфальта — теперь зазор
//      до полотна ≥ 18 м
//  №3  старт слалома ИЗ МАШИНЫ (game.ts: за рулём у арки F = заезд)
//  №4  ворота восстанавливаются на каждом старте (resetGates) —
//      расстрелянные заранее конусы не «упрощали» рекорд
//  №5  feetY капсулы столкновений = основание конуса (было +0.62 —
//      капсула парила и конус летел сквозь заборы до ~1.4 м)
//  №6  ДВА сэмплера высоты: спавн — чистый рельеф (не крыша),
//      полёт — floorHeight с нормальным feetY (граната-конвенция)
//  №7  graze-зона/боты: ветка collider.cone в wall-хитскане
//      (game.ts) — раньше «юбка» цилиндра была стеной
//  №13 blast с Y-гейтом (грабля v15 «сбивание сквозь палубы»)
//  №14 probe-вектор переиспользуется; ось трассы нормируется
//
// Паттерны честно подсмотрены:
// - бочки (barrels.ts) — менеджер + точки из world + хуки;
// - сбитая птица (birds.ts:260) — полёт с гравитацией/кувырком;
// - гранаты (game.ts:3443) — отскок с resolveCollisions;
// - ТИР (tir.ts) — raycastHit сферой + счёт в hudState.
// ============================================================

import * as THREE from 'three'
import { dynamicColliders, resolveCollisions } from './physics'
import type { Collider } from './physics'
// v193 «ФОТО-ПРЕДМЕТЫ»: плоские Lambert-цвета конуса выглядели
// «пиксельными» рядом с ГЛБ-моделями — множим цвет фото-текстурой
// пластика с краской (PolyHaven CC0, /assets/v191)
import { applyWorldTexture, loadPhotoTexture, makeMetalTexture } from './textures'

export interface Cone {
  mesh: THREE.Group
  x: number
  z: number
  y: number          // основание (текущее — летит/лежит)
  homeX: number      // v141.1 №4: точка спавна — слалом возвращает ворота
  homeZ: number
  homeY: number
  /** standing → flying (кувырок) → lying (лёг на бок) */
  state: 'standing' | 'flying' | 'lying'
  vel: THREE.Vector3
  tumble: number
  tumbleAxis: THREE.Vector3
  spinY: number
  collider: Collider | null
  /** слаломный конус: сбитый в заезде — штраф +1 с */
  slalom: boolean
  hitT: number       // время полёта (для остановки отскоков)
}

export interface ConeHooks {
  onParticles?: (at: THREE.Vector3, color: number, count: number, speed: number) => void
  onSound?: (kind: 'hit' | 'crash', intensity: number) => void
  /** слалом: конус сбит (для HUD-счётчика и штрафа) */
  onSlalomCone?: (cone: Cone, byPlayer: boolean) => void
}

// ---- трасса слалома (юго-западнее АЗС «ГАЛОГЕН», вдоль Р-10) ----
export const SLALOM = {
  // v141.1 №2: трасса была (440,120)·dir(0.562,−0.828)×150 — финишная
  // арка попадала в 1.6 м от ОСИ Р-9 (Порт→Дубки), т.е. на асфальт:
  // живой трафик собивал ворота, столб стоял посреди дороги. Сдвиг на
  // запад + укорочение до 132 м: боковой зазор до полотна Р-9 ≥ 18 м,
  // до оси Р-10 ~66 м (трасса параллельна ей, с западной стороны)
  x: 406, z: 132,
  /** продольная ось трассы (нормируется в build(), №14) */
  dir: { x: 0.5571, z: -0.8304 },
  /** длина трассы по прямой (м) */
  len: 132,
  /** слаломные ворота: чередующиеся смещения поперёк оси (м) */
  gates: [-6.5, 6.5, -6, 6, -5, 5, -4.5, 4.5, -4, 4, -3.5, 3.5],
  /** радиус арки СТАРТ/ФИНИШ */
  archR: 6,
  /** рекорд: ключ localStorage */
  bestKey: 'br_slalom_best',
}

export class ConeManager {
  cones: Cone[] = []
  hooks: ConeHooks | null = null
  private scene: THREE.Scene
  private rand: () => number
  private protoGeo: THREE.BufferGeometry
  private protoMat: THREE.Material
  private stripeMat: THREE.Material
  private baseMat: THREE.Material
  private hi: boolean
  /** №14: переиспользуемый вектор пробы (без аллокаций каждый кадр) */
  private _probe = new THREE.Vector3()
  // счётчики для живого зонда
  counters = { spawned: 0, knocked: 0, byPlayer: 0, lying: 0 }

  constructor(scene: THREE.Scene, hi: boolean) {
    this.scene = scene
    this.rand = Math.random
    this.hi = hi
    // конус: тело + белая полоса + база-пятка. Геометрии шарятся
    // всеми клонами (полоса/база — модульные синглтоны), как бочки
    const body = new THREE.ConeGeometry(0.24, 0.62, 10)
    body.translate(0, 0.31, 0)
    this.protoGeo = body
    this.protoMat = applyWorldTexture(
      new THREE.MeshLambertMaterial({ color: 0xd9502a }),
      loadPhotoTexture('metal_painted_diff.webp', makeMetalTexture, 4), 2.5, 0.5)
    this.stripeMat = applyWorldTexture(
      new THREE.MeshLambertMaterial({ color: 0xf2eee6 }),
      loadPhotoTexture('metal_painted_diff.webp', makeMetalTexture, 4), 2.5, 0.45)
    this.baseMat = applyWorldTexture(
      new THREE.MeshLambertMaterial({ color: 0xc44a26 }),
      loadPhotoTexture('metal_painted_diff.webp', makeMetalTexture, 4), 3.0, 0.45)
  }

  /** расставить конус по точке (из world.ts: ворксайты v136) */
  spawn(x: number, z: number, opts: { slalom?: boolean } = {}) {
    // №6: спавн по ЧИСТОМУ рельефу — конус под мостом/навесом
    // не рождается на крыше (бочки решают так же, barrels.ts:103)
    const y = coneGround?.(x, z) ?? 0
    const g = new THREE.Group()
    const body = new THREE.Mesh(this.protoGeo, this.protoMat)
    body.castShadow = this.hi
    g.add(body)
    const stripe = new THREE.Mesh(stripeGeoShared, this.stripeMat)
    g.add(stripe)
    const base = new THREE.Mesh(baseGeoShared, this.baseMat)
    base.castShadow = this.hi
    g.add(base)
    g.position.set(x, y, z)
    g.rotation.y = this.rand() * Math.PI * 2
    this.scene.add(g)
    // коллайдер-цилиндр: пулям виден (raycastColliders + ветка
    // collider.cone в game.ts — №7), ходокам НЕ мешает (v54-порог
    // «низкий цилиндр — не стена» в applyCollider пропускает его)
    const col: Collider = { kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 0.72, r: 0.26, cone: null }
    dynamicColliders.push(col)
    const cone: Cone = {
      mesh: g, x, z, y, homeX: x, homeZ: z, homeY: y, state: 'standing',
      vel: new THREE.Vector3(), tumble: 0,
      tumbleAxis: new THREE.Vector3(1, 0, 0), spinY: g.rotation.y,
      collider: col, slalom: !!opts.slalom, hitT: 0,
    }
    col.cone = cone
    this.cones.push(cone)
    this.counters.spawned++
    return cone
  }

  /** сбить конус (импульс — направление и сила) */
  knock(c: Cone, dirX: number, dirZ: number, power: number, byPlayer: boolean) {
    if (c.state !== 'standing') return
    c.state = 'flying'
    c.hitT = 0
    c.vel.set(dirX * power, 2.2 + this.rand() * 2.5, dirZ * power)
    c.tumbleAxis.set(this.rand() - 0.5, 0, this.rand() - 0.5).normalize()
    c.tumble = 0
    this.counters.knocked++
    if (byPlayer) this.counters.byPlayer++
    // коллайдер снимается (как у бочки barrels.ts:154): кувыркающийся
    // конус ничего не блокирует (грабля soldier.ts:471 — AABB гуляет)
    if (c.collider) {
      const i = dynamicColliders.indexOf(c.collider)
      if (i >= 0) dynamicColliders.splice(i, 1)
      c.collider = null
    }
    this.hooks?.onParticles?.(this._probe.set(c.x, c.y + 0.3, c.z), 0xe8a070, 3, 1.6)
    if (c.slalom) this.hooks?.onSlalomCone?.(c, byPlayer)
  }

  /** рейкаст по конусам (сфера на середине тела, как утки тира) */
  raycastHit(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { cone: Cone, dist: number } | null {
    let best: { cone: Cone, dist: number } | null = null
    for (const c of this.cones) {
      if (c.state !== 'standing') continue
      const dx = c.x - origin.x, dy = c.y + 0.34 - origin.y, dz = c.z - origin.z
      const proj = dx * dir.x + dy * dir.y + dz * dir.z
      if (proj < 0 || proj > maxDist) continue
      const px = origin.x + dir.x * proj - c.x
      const py = origin.y + dir.y * proj - (c.y + 0.34)
      const pz = origin.z + dir.z * proj - c.z
      if (px * px + py * py + pz * pz < 0.3 * 0.3) {
        if (!best || proj < best.dist) best = { cone: c, dist: proj }
      }
    }
    return best
  }

  /** машина едет — сбить standing-конусы в OBB с запасом
   *  (грабля v55: круг от центра машины не достаёт углов жертвы) */
  vehicleHit(vx: number, vz: number, vy: number, yaw: number, hx: number, hz: number, speed: number, byPlayer: boolean): Cone[] {
    const res: Cone[] = []
    if (speed < 2) return res
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw)
    for (const c of this.cones) {
      if (c.state !== 'standing') continue
      if (Math.abs(c.y - vy) > 2.2) continue // грабля v15: палубы
      const rdx = c.x - vx, rdz = c.z - vz
      const lx = rdx * cosY - rdz * sinY
      const lz = rdx * sinY + rdz * cosY
      if (Math.abs(lx) < hx + 0.35 && Math.abs(lz) < hz + 0.35) {
        const d = Math.hypot(rdx, rdz) || 1
        this.knock(c, rdx / d, rdz / d, Math.min(9, 2.5 + speed * 0.45), byPlayer)
        this.hooks?.onSound?.('crash', Math.min(10, speed * 0.8))
        res.push(c)
      }
    }
    return res
  }

  /** ближайший стоячий конус в 1.6 м (для [F] «пнуть») */
  kickable(pos: THREE.Vector3): Cone | null {
    let best: Cone | null = null
    let bd = 1.6 * 1.6
    for (const c of this.cones) {
      if (c.state !== 'standing') continue
      if (Math.abs(c.y - pos.y) > 2) continue
      const d = (c.x - pos.x) ** 2 + (c.z - pos.z) ** 2
      if (d < bd) { bd = d; best = c }
    }
    return best
  }

  /** пешком пнуть конус */
  kick(c: Cone, dirX: number, dirZ: number) {
    this.knock(c, dirX, dirZ, 3.2, true)
    this.hooks?.onSound?.('hit', 3)
  }

  /** взрывная волна — конусы в радиусе разлетаются от центра */
  blast(at: THREE.Vector3, radius: number) {
    for (const c of this.cones) {
      if (c.state !== 'standing') continue
      const dx = c.x - at.x, dz = c.z - at.z
      const d = Math.hypot(dx, dz)
      if (d > radius) continue
      // №13: и по вертикали (грабля v15 «сбивание сквозь палубы»)
      if (Math.abs(c.y - at.y) > radius) continue
      const k = 1 - d / radius
      const dd = d || 1
      this.knock(c, dx / dd, dz / dd, 4 + 7 * k, false)
    }
  }

  update(dt: number) {
    for (const c of this.cones) {
      if (c.state !== 'flying') continue
      c.hitT += dt
      // полёт — паттерн сбитой птицы birds.ts:260
      c.vel.y = Math.max(-9.5, c.vel.y - 12 * dt)
      c.x += c.vel.x * dt
      c.y += c.vel.y * dt
      c.z += c.vel.z * dt
      c.tumble += dt * 7.5
      c.spinY += dt * 2
      // отскок от стен — как граната. №5: feetY = ОСНОВАНИЕ конуса
      // (было c.y+0.62 — капсула парила на метр выше и конус летел
      // сквозь заборы/ящики до ~1.4 м). №14: probe без аллокаций
      this._probe.set(c.x, c.y, c.z)
      resolveCollisions(this._probe, 0.3, 0.62, this._probe.y)
      if (Math.abs(this._probe.x - c.x) > 0.001) { c.vel.x *= -0.4; c.x = this._probe.x }
      if (Math.abs(this._probe.z - c.z) > 0.001) { c.vel.z *= -0.4; c.z = this._probe.z }
      // №6: пол летящего конуса — floorHeight с нормальным feetY
      // (граната-конвенция), а не «+999» (крыша навеса АЗС)
      const floor = coneFloor ? coneFloor(c.x, c.z, c.y) : (coneGround?.(c.x, c.z) ?? 0)
      if (c.y <= floor + 0.02) {
        if (c.vel.y < -3.2 && c.hitT < 2) {
          // ещё живой отскок
          c.y = floor + 0.02
          c.vel.y = Math.abs(c.vel.y) * 0.3
          c.vel.x *= 0.55; c.vel.z *= 0.55
        } else {
          c.y = floor + 0.02
          c.state = 'lying'
          this.counters.lying++
          c.mesh.rotation.set(0, c.spinY, Math.PI / 2 * 0.94)
          c.mesh.position.set(c.x, c.y + 0.14, c.z)
          this.hooks?.onSound?.('crash', 2)
          continue
        }
      }
      c.mesh.position.set(c.x, c.y, c.z)
      c.mesh.rotation.set(c.tumble, c.spinY, Math.sin(c.tumble * 0.7) * 0.8)
    }
  }

  dispose() {
    for (const c of this.cones) {
      if (c.collider) {
        const i = dynamicColliders.indexOf(c.collider)
        if (i >= 0) dynamicColliders.splice(i, 1)
      }
      this.scene.remove(c.mesh)
    }
    // №10 (мелочь аудита): общие геометрии НЕ диспозим в цикле по
    // клонам (убивали их N-кратно) — шарятся всеми конусами и
    // следующим матчем; материалы шарятся, диспозим по одному разу
    this.protoMat.dispose()
    this.stripeMat.dispose()
    this.baseMat.dispose()
    this.cones = []
  }
}

// ============================================================
// СЛАЛОМ: трасса-змейка из конусов у АЗС. Таймер от старта у арки
// до финишной арки, штраф +1 с за сбитый слаломный конус, рекорд
// в localStorage. Ворота восстанавливаются на каждом заезде (№4).
// ============================================================
export interface SlalomState {
  active: boolean
  time: number
  penalties: number
  finished: boolean
  best: number | null
  progress: number
  hint: string
}

export class SlalomSystem {
  private cones: ConeManager
  private best: number | null = null
  active = false
  private time = 0
  private penalties = 0
  private finished = false
  /** v141.1 №11: последний ЗАВЕРШЁННЫЙ заезд — HUD показывает
   *  финальное время и после гашения active (раньше панель мигала
   *  и исчезала в тот же кадр, время жил только в тосте) */
  private lastRun: { time: number; penalties: number } | null = null
  private startX = 0
  private startZ = 0
  private finX = 0
  private finZ = 0
  private runDirX = 0
  private runDirZ = 0
  /** кулдаун повторного старта (анти-дребезг арки) */
  private cd = 0
  private progress = 0
  private lastPos = { x: 0, z: 0 }
  /** №1: арки в массиве — disposeArch реально их снимает */
  private arches: THREE.Group[] = []
  private finishArch: THREE.Group | null = null
  private scene: THREE.Scene | null = null

  constructor(cones: ConeManager, scene?: THREE.Scene) {
    this.cones = cones
    this.scene = scene ?? null
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(SLALOM.bestKey) : null
      if (raw) this.best = parseFloat(raw)
    } catch { /* noop — паттерн gameStore.loadStats */ }
  }

  /** геометрия трассы: ворота-змейка вдоль оси + маркеры ширины */
  build() {
    // №14: ось нормируем (хардкод был длиной 1.0007)
    const dl = Math.hypot(SLALOM.dir.x, SLALOM.dir.z) || 1
    const dx = SLALOM.dir.x / dl, dz = SLALOM.dir.z / dl
    this.runDirX = dx
    this.runDirZ = dz
    const { x, z, gates } = SLALOM
    const n = gates.length
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const gx = x + dx * SLALOM.len * t - dz * gates[i]
      const gz = z + dz * SLALOM.len * t + dx * gates[i]
      this.cones.spawn(gx, gz, { slalom: true })
    }
    // маркеры-парные конусы краёв трассы (визуальная ширина ±8 м)
    for (let i = 0; i < n; i += 2) {
      const t = (i + 0.5) / n
      for (const s of [-8, 8]) {
        const gx = x + dx * SLALOM.len * t - dz * s
        const gz = z + dz * SLALOM.len * t + dx * s
        this.cones.spawn(gx, gz, { slalom: false })
      }
    }
    this.startX = x
    this.startZ = z
    this.finX = x + dx * SLALOM.len
    this.finZ = z + dz * SLALOM.len
    const sa = this.buildArch(this.startX, this.startZ, 'СТАРТ')
    if (sa) this.arches.push(sa)
    const fa = this.buildArch(this.finX, this.finZ, 'ФИНИШ')
    this.finishArch = fa
    if (fa) this.arches.push(fa)
  }

  /** ближайшая точка входа на трассу (для подсказки «[F] — СТАРТ») */
  nearStart(pos: THREE.Vector3): boolean {
    const d = Math.hypot(pos.x - this.startX, pos.z - this.startZ)
    if (d > SLALOM.archR + 4) return false
    // порог по рельефу, не по «крышному» полу (грабля v49 тира:
    // без ΔY-гейта старт сработал бы с крыши/из-под земли)
    return Math.abs(pos.y - groundT(this.startX, this.startZ)) < 3
  }

  /** игрок/машина в окрестности трассы (гейт HUD-панели, 45 м) */
  nearTrack(pos: { x: number; z: number }): boolean {
    const rel = (pos.x - this.startX) * this.runDirX + (pos.z - this.startZ) * this.runDirZ
    if (rel < -25 || rel > SLALOM.len + 25) return false
    const lat = Math.abs(-(pos.x - this.startX) * this.runDirZ + (pos.z - this.startZ) * this.runDirX)
    return lat < 45
  }

  /** старт заезда (пешком у арки или за рулём — game.ts №3) */
  start(pos: THREE.Vector3): string {
    if (this.active) return ''
    // №4: ворота в стойку — расстрелянные/сбитые раньше конусы
    // не «упрощали» трассу под новый рекорд
    this.resetGates()
    this.active = true
    this.time = 0
    this.penalties = 0
    this.finished = false
    this.lastRun = null
    this.lastPos = { x: pos.x, z: pos.z }
    return 'СЛАЛОМ: СТАРТ! ВОРОТА И В АРКУ «ФИНИШ». СБИТЫЙ КОНУС = +1 с'
  }

  /** №4: слаломные ворота — назад в стойку (на старте заезда) */
  private resetGates() {
    for (const c of this.cones.cones) {
      if (!c.slalom || c.state === 'standing') continue
      c.state = 'standing'
      c.x = c.homeX
      c.z = c.homeZ
      c.y = c.homeY
      c.vel.set(0, 0, 0)
      c.tumble = 0
      c.hitT = 0
      c.mesh.rotation.set(0, c.spinY, 0)
      c.mesh.position.set(c.x, c.y, c.z)
      if (!c.collider) {
        const col: Collider = { kind: 'cylinder', cx: c.x, cz: c.z, y0: c.y, y1: c.y + 0.72, r: 0.26, cone: c }
        dynamicColliders.push(col)
        c.collider = col
      }
    }
  }

  /** главный тик: следим за позицией игрока/машины */
  update(dt: number, pos: THREE.Vector3, driving: boolean): string | null {
    this.cd = Math.max(0, this.cd - dt)
    if (!this.active) return null
    this.time += dt
    const rel = (pos.x - this.startX) * this.runDirX + (pos.z - this.startZ) * this.runDirZ
    this.progress = Math.max(0, Math.min(1, rel / SLALOM.len))
    const fd = Math.hypot(pos.x - this.finX, pos.z - this.finZ)
    if (this.cd <= 0 && fd < SLALOM.archR + 3) return this.finish()
    // сошла с трассы (> 30 м от оси) — заезд аннулирован
    const lat = Math.abs(-(pos.x - this.startX) * this.runDirZ + (pos.z - this.startZ) * this.runDirX)
    if (lat > 30) {
      this.active = false
      this.lastRun = null
      this.cd = 1.5
      return 'СЛАЛОМ ПРОВАЛЕН: СОШЛА С ТРАССЫ'
    }
    void driving
    this.lastPos = { x: pos.x, z: pos.z }
    return null
  }

  /** финиш: время+штрафы, рекорд в localStorage, арка — за спину */
  private finish(): string {
    this.active = false
    this.finished = true
    this.lastRun = { time: this.time, penalties: this.penalties }
    this.cd = 2.5
    const total = this.time + this.penalties
    const isBest = this.best === null || total < this.best
    if (isBest) {
      this.best = total
      try {
        if (typeof window !== 'undefined') window.localStorage.setItem(SLALOM.bestKey, String(total))
      } catch { /* noop */ }
    }
    // арку финиша — на 12 м дальше по оси: следующий заезд не
    // финишируется в ту же секунду стоя у той же арки (анти-дребезг
    // cd гасит её только 2.5 с — перенесём и саму арку)
    const nx = this.finX + this.runDirX * 12, nz = this.finZ + this.runDirZ * 12
    if (this.finishArch) this.finishArch.position.set(nx, groundT(nx, nz), nz)
    this.finX = nx
    this.finZ = nz
    return isBest
      ? `НОВЫЙ РЕКОРД СЛАЛОМА: ${total.toFixed(1)} с!`
      : `ФИНИШ: ${total.toFixed(1)} с (рекорд ${this.best!.toFixed(1)} с)`
  }

  /** v141.1: явная отмена заезда (тест/выход из машины на трассе):
   *  сбрасывает active БЕЗ записи lastRun — «заезда не было» */
  abort() {
    if (!this.active) return
    this.active = false
    this.lastRun = null
    this.cd = 1.5
  }

  /** штраф за сбитый воротный конус (из onSlalomCone → game.ts) */
  addPenalty(byPlayer: boolean): string | null {
    if (!this.active) return null
    if (!byPlayer) return null
    this.penalties += 1
    return `КОНУС! +1 с (штраф ${this.penalties})`
  }

  state(): SlalomState {
    return {
      active: this.active,
      time: this.time,
      penalties: this.penalties,
      finished: this.finished,
      best: this.best,
      progress: this.progress,
      hint: '',
    }
  }

  // публичные геттеры для hudState (game.ts)
  get timeValue(): number { return this.time }
  get penaltiesCount(): number { return this.penalties }
  get bestValue(): number | null { return this.best }
  get progressValue(): number { return this.progress }
  get activeRun(): boolean { return this.active }
  get lastRunValue(): { time: number; penalties: number } | null { return this.lastRun }

  /** №1: арки — рамки с шашечками и табличкой (не в staticRoot:
   *  слалом строится после запекания мира, в живую сцену) */
  private buildArch(x: number, z: number, label: string): THREE.Group | null {
    const g = new THREE.Group()
    const y0 = groundT(x, z)
    g.position.set(x, y0, z)
    g.rotation.y = Math.atan2(this.runDirX, this.runDirZ)
    const poleMat = new THREE.MeshLambertMaterial({ color: 0xd8d4c8 })
    const bandMat = new THREE.MeshLambertMaterial({ color: 0x1c1e22 })
    for (const s of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.1, 8), poleMat)
      pole.position.set(s * SLALOM.archR, 1.55, 0)
      pole.castShadow = true
      g.add(pole)
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.34, 8), bandMat)
      band.position.set(s * SLALOM.archR, 1.55, 0)
      g.add(band)
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(SLALOM.archR * 2 + 0.4, 0.34, 0.14), poleMat)
    beam.position.set(0, 3.05, 0)
    beam.castShadow = true
    g.add(beam)
    const cnv = document.createElement('canvas')
    cnv.width = 256; cnv.height = 64
    const gc = cnv.getContext('2d')!
    gc.fillStyle = '#1c1e22'
    gc.fillRect(0, 0, 256, 64)
    gc.fillStyle = '#ffd257'
    gc.font = 'bold 44px Arial'
    gc.textAlign = 'center'
    gc.textBaseline = 'middle'
    gc.fillText(label, 128, 34)
    const tex = new THREE.CanvasTexture(cnv)
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.1),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
    )
    plate.position.set(0, 2.35, 0)
    g.add(plate)
    if (this.scene) this.scene.add(g)
    return g
  }

  disposeArch() {
    for (const g of this.arches) {
      g.traverse(o => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          m.geometry.dispose()
          const mat = m.material as THREE.Material | THREE.Material[]
          if (Array.isArray(mat)) mat.forEach(x => x.dispose())
          else mat.dispose()
        }
      })
      this.scene?.remove(g)
    }
    this.arches = []
    this.finishArch = null
  }
}

// --- общие геометрии-синглтоны (полоса/база) на все конусы ---
const stripeGeoShared = new THREE.CylinderGeometry(0.16, 0.21, 0.14, 10)
stripeGeoShared.translate(0, 0.36, 0)
const baseGeoShared = new THREE.CylinderGeometry(0.34, 0.36, 0.09, 10)
baseGeoShared.translate(0, 0.045, 0)

// --- сэмплеры высоты (подключает game.ts) ---
// №6: спавн/арки — ЧИСТЫЙ рельеф; полёт — floor c нормальным feetY
let coneGround: ((x: number, z: number) => number) | null = null
let coneFloor: ((x: number, z: number, fy: number) => number) | null = null
let coneTerrain: ((x: number, z: number) => number) | null = null

export function setConeGroundSampler(fn: (x: number, z: number) => number) {
  coneGround = fn
}
export function setConeFloorSampler(fn: (x: number, z: number, fy: number) => number) {
  coneFloor = fn
}
export function setConeTerrainSampler(fn: (x: number, z: number) => number) {
  coneTerrain = fn
}

function groundT(x: number, z: number): number {
  return (coneTerrain ?? coneGround)?.(x, z) ?? 0
}
