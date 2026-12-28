// ============================================================
// v28 «ВЫСОТА»: канатная дорога «ЗАРЯ» — Санаторий «Сосновый»
// ↔ Обсерватория «Зенит». 664 м, 7 опор, 6 кабин, две встречные
// петли канатов. Кабины циркулируют непрерывно; у станций
// замедляются (1.4 м/с — «отстёгивающиеся»), в пути 6.2 м/с.
// Посадка/высадка — как в транспорт: E у кабины на платформе.
// Геометрия трассы (CABLECAR/CABLE_TOWERS/канатные функции) —
// в world.ts (terrainHeight читает площадки станций; здесь —
// только динамика кабин, импорт однонаправленный, без циклов).
// Игрок в кабине держит player.driving=true (общий гейтинг
// «руки заняты»: без стрельбы/гранат/прицела), позицию
// синхронизирует система (аналог seatWorld у машин).
// ============================================================

import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'
import { dynamicColliders, type Collider } from './physics'
import type { PlayerController } from './player'
import { CABLECAR, CABLE_LEN, cableRopeY, cabinFloorAt, terrainHeight } from './world'

// ------------------------------------------------------------
// v272 «МЯГКИЙ РАЗВОРОТ»: математика сглаживания + скретч-векторы
// (без аллокаций в кадровом цикле — паттерн _v1/_v2 из vehicles.ts)
// ------------------------------------------------------------
function smoothstep01(t: number): number {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)
}
const _cabA = new THREE.Vector3()
const _cabB = new THREE.Vector3()
const _cabOut = new THREE.Vector3()

// направление трассы + перпендикуляр (для спрыгивания/высадки)
const UX = (CABLECAR.bx - CABLECAR.ax) / CABLE_LEN
const UZ = (CABLECAR.bz - CABLECAR.az) / CABLE_LEN
const PX = -UZ, PZ = UX

/** скорость кабины на дистанции d (у станций — ползём) */
function speedAt(d: number): number {
  const near = Math.min(Math.abs(d), Math.abs(CABLE_LEN - d))
  if (near >= CABLECAR.stationZone) return CABLECAR.speed
  const k = Math.max(0.12, near / CABLECAR.stationZone)
  return CABLECAR.speedStation + (CABLECAR.speed - CABLECAR.speedStation) * k * k
}

/** курс кабины (yaw): вдоль трассы при side=+1, против при −1 */
function cabinYaw(side: number): number {
  // forward=(sin yaw, cos yaw); хотим forward = ±(UX,UZ)
  return side > 0 ? Math.atan2(UX, UZ) : Math.atan2(-UX, -UZ)
}

// ------------------------------------------------------------
// Кабина (визуал): корпус с оконным поясом, подвес к канату.
// Окно на уровне глаз (0.78..1.80) — из кабины видно вид; стекло
// FrontSide: снаружи тонированное, изнутри прозрачное (кулевация
// задних граней изнутри бокса)
// ------------------------------------------------------------
function buildCabin(idx: number, hi: boolean): THREE.Group {
  const g = new THREE.Group()
  const red = new THREE.MeshLambertMaterial({ color: idx % 2 === 0 ? 0xb03a30 : 0xd8cfba })
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2d31 })
  const steel = new THREE.MeshLambertMaterial({ color: 0x8b8f94 })
  const glass = new THREE.MeshLambertMaterial({
    color: 0x9fc3d0, transparent: true, opacity: 0.42,
  })
  // корпус: W×(поперёк)×D×(вдоль), высота H
  const W = 1.9, D = 1.6, H = 1.9
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, 0.78, D), red)
  body.position.y = 0.39
  g.add(body)
  // оконный пояс на уровне глаз (0.78..1.80)
  const win = new THREE.Mesh(new THREE.BoxGeometry(W - 0.05, 1.02, D - 0.05), glass)
  win.position.y = 0.78 + 0.51
  g.add(win)
  // крыша
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.16, D + 0.12), dark)
  roof.position.y = H + 0.08
  g.add(roof)
  // стойки-рама окон (4 угловые)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.06, 0.09), dark)
    post.position.set(sx * (W / 2 - 0.05), 0.78 + 0.53, sz * (D / 2 - 0.05))
    g.add(post)
  }
  // подвес: лапа к канату (от крыши вверх ~1.15)
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 1.05, 0.2), steel)
  arm.position.y = H + 0.16 + 0.5
  g.add(arm)
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.3), dark)
  clamp.position.y = H + 0.16 + 1.02
  g.add(clamp)
  if (hi) { g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true }) }
  return g
}

// ------------------------------------------------------------
// v203: кабинка = Rusty Cable Wagon (скрин юзера, CC-BY 24К трис):
// v201: HQ-кабина (Sketchfab CC-BY, 33.5К трис): грузим GLB
// один раз, все кабины — клоны с масштабом под станок
// (W1.9 × H1.9 × D1.6 + подвес 1.15 к канату как у процедурной)
// ------------------------------------------------------------
let hqCabinProto: THREE.Group | null = null
// v272 БАГФИКС (аудит «ПРОКАЧАЙ ИГРУ»): раньше ранний выход
// `if (hqCabinProto !== null) return` срабатывал после ПЕРВОЙ
// загрузки GLB — при рестарте матча (dispose + новый
// CableCarSystem) прототип уже не null, и колбэк переодевания
// больше никогда не выполнялся: все матчи после первого летели
// на процедурных кабинах, HQ-грузчик не применялся. Теперь:
// прототип кэшируется (GLB не перекачивается), но переодевание
// выполняется на КАЖДОЙ системе заново по готовности.
function requestHQCabins(scene: THREE.Scene, cabins: Cabin[]) {
  const applyProto = () => {
    for (const cab of cabins) {
      if (cab.disposed) continue
      const old = cab.mesh
      const inst = hqCabinProto!.clone(true)
      inst.rotation.copy(old.rotation)
      inst.position.copy(old.position)
      scene.add(inst)
      cab.mesh = inst
      scene.remove(old)
    }
  }
  if (hqCabinProto !== null) { applyProto(); return }
  getGLTFLoader().load('/models/props/cablewagon_hq.glb', g => {
    try {
      // нормализация: репивот (низ в 0, центр в 0 по X/Z)
      const box = new THREE.Box3().setFromObject(g.scene)
      const c = box.getCenter(new THREE.Vector3())
      g.scene.position.set(-c.x, -box.min.y, -c.z)
      const wrap = new THREE.Group()
      wrap.add(g.scene)
      // v218 «КАБИНКИ ПОД ТРОСАМИ» (репорт: «кабинки выше тросов»):
      // 1) БЫЛО: разворот size.x>size.z по ПОЛНОМУ bbox — корпус
      //    вставал поперёк трассы (1.06 м шириной при глубине 1.85).
      //    Тело модели (узел cab) уже широкое по X (1.85, как станок
      //    W=1.9) — РАЗВОРОТ НЕ НУЖЕН, дверные узлы смотрят вдоль Z.
      // 2) БЫЛО: k=max(1.9/x,1.9/y,1.6/z)=1.8 — модель раздувалась
      //    до 6.8 м и торчала НАД канатом на 3.7 м. Теперь
      //    k= cabDrop/высота: пол на канате−3.05, тело (63% высоты)
      //    ~1.92 м + колонна-подвес suspension1 (37%) ~1.13 м до
      //    каната — как у процедурной (арм 1.15), кламп у троса.
      wrap.updateMatrixWorld(true)
      const b2 = new THREE.Box3().setFromObject(wrap)
      const s2 = b2.getSize(new THREE.Vector3())
      const k = CABLECAR.cabDrop / s2.y
      wrap.scale.multiplyScalar(k)
      // ещё раз репивот после масштаба (низ в 0)
      wrap.updateMatrixWorld(true)
      const b3 = new THREE.Box3().setFromObject(wrap)
      const c3 = b3.getCenter(new THREE.Vector3())
      const inner = wrap.children[0]
      inner.position.y -= b3.min.y
      inner.position.x -= c3.x
      inner.position.z -= c3.z
      // v296 «КУЛЛИНГ КАБИНЫ»: frustumCulled=false был перестраховкой —
      // кабина это ЖЁСТКАЯ группа мешей (не скелет), сферы геометрии
      // честные и следуют за matrixWorld движущейся кабины. 6 кабин ×
      // 7 мешей рисуются в каждом кадре каким бы боком ни стояла камера
      // (замер переписи: 42 вызова в каждом повороте). Включаем кулл —
      // кабина за холмом больше не рисуется; внутри кабины ничего
      // относительно неё не анимируется (двери нет, подвес жёсткий)
      wrap.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = true } })
      hqCabinProto = wrap
      console.log('[cablecar] v201 HQ-кабины: прототип готов')
      // v272: переодевание через applyProto (работает в каждом матче,
      // см. фикс выше); колбэк мог прилететь после dispose — гейт cab.disposed
      applyProto()
    } catch (e) { console.warn('[cablecar] v201 HQ сломан:', e) }
  }, undefined, () => { /* остаёмся на процедурных */ })
}

// ------------------------------------------------------------
// Система кабин
// ------------------------------------------------------------
interface Cabin {
  mesh: THREE.Group
  d: number          // позиция вдоль трассы
  side: number       // +1: канат A→B, −1: B→A
  dir: number        // знак движения по d (= side)
  collider: Collider // динамический коллайдер кабины
  playerIn: boolean
  /** v205: маятник подвеса (угол, рад) + его скорость */
  sw?: number
  swv?: number
  /** v205: прошлая скорость (для силы разгона у станций) */
  pv?: number
  /** v272: система с dispose() — HQ-колбэк при позднем прилёте
   *  не должен переодевать мёртвые кабины */
  disposed?: boolean
  /** v272 «МЯГКИЙ РАЗВОРОТ»: прогресс сглаживания смены каната
   *  (0 — только что переехала, 1 — прижалась к новому канату).
   *  Раньше flip side при том же d мгновенно переносил кабину
   *  на встречный канат: у станций канаты сходятся к 0.55 м, но
   *  это всё равно рывок 1.1 м вбок для кабины, коллайдера и
   *  ПАССАЖИРА (player.pos.set из cabinFloorAt) раз за цикл. */
  flipBlend?: number
  /** v272: сторона ДО разворота (для интерполяции позиции) */
  prevSide?: number
}

export class CableCarSystem {
  cabins: Cabin[] = []
  private scene: THREE.Scene
  /** v205: общее время системы (для фаз порывов) */
  private tS = 0

  constructor(scene: THREE.Scene, hi: boolean) {
    this.scene = scene
    const N = CABLECAR.cabinN
    const perRope = N / 2
    for (let i = 0; i < N; i++) {
      const side = i < perRope ? 1 : -1
      const k = i % perRope
      const d = CABLE_LEN * (k + 0.5) / perRope
      const mesh = buildCabin(i, hi)
      mesh.rotation.y = cabinYaw(side)
      scene.add(mesh)
      const collider: Collider = { kind: 'box', cx: 0, cz: 0, y0: 0, y1: 0, hx: 1.2, hz: 1.1 }
      dynamicColliders.push(collider)
      this.cabins.push({ mesh, d, side, dir: side, collider, playerIn: false })
      this.placeCabin(this.cabins[i])
    }
    // v201: HQ-кабины — асинхронно подменяют процедурные
    requestHQCabins(scene, this.cabins)
  }

  /** применить позицию кабины (меш + коллайдер)
   *  v272 «МЯГКИЙ РАЗВОРОТ»: добавлен flipK — прогресс сглаживания
   *  смены каната при кругообороте (см. update). */
  private placeCabin(c: Cabin, flipK = 1) {
    const p = this.cabinPosSmoothed(c, flipK)
    c.mesh.position.copy(p)
    // курс: в flip-фазе плавно доворачиваем к новому направлению
    const yawFrom = cabinYaw(c.prevSide ?? c.side)
    const yawTo = cabinYaw(c.side)
    let dy = yawTo - yawFrom
    while (dy > Math.PI) dy -= Math.PI * 2
    while (dy < -Math.PI) dy += Math.PI * 2
    c.mesh.rotation.y = yawFrom + dy * flipK
    c.collider.cx = p.x
    c.collider.cz = p.z
    c.collider.y0 = p.y - 0.25   // чуть ниже пола — «порог»
    c.collider.y1 = p.y + 2.05
  }

  /** v272: сглаженная точка пола кабины: при flip-фазе — интерполяция
   *  между точками старого (prevSide) и нового (side) каната.
   *  БЫЛО (аудит): flip side при том же d мгновенно переносил кабину
   *  на встречный канат — у станций канаты сходятся к 0.55 м, что
   *  давало рывок 1.1 м вбок для кабины, коллайдера и ПАССАЖИРА
   *  (player.pos.set из cabinFloorAt) раз за цикл у каждой станции. */
  private cabinPosSmoothed(c: Cabin, flipK = 1): THREE.Vector3 {
    if (flipK >= 1 || c.prevSide === undefined) return cabinFloorAt(c.d, c.side)
    const a = cabinFloorAt(c.d, c.prevSide, _cabA)
    const b = cabinFloorAt(c.d, c.side, _cabB)
    return _cabOut.copy(a).lerp(b, flipK)
  }

  /** v205 «ЖИВАЯ КАНАТКА»: покачивание кабин на подвесе —
   *  маятник от ветра в пролётах + рывок разгона у станций.
   *  Амплитуда ≤0.05 рад (≈3°): коллайдер/посадка не страдают,
   *  кабины перестают быть «прибитыми к канату» */
  private swingCabin(c: Cabin, dt: number) {
    const near = Math.min(Math.abs(c.d), Math.abs(CABLE_LEN - c.d))
    const v = speedAt(c.d) * c.dir
    if (c.sw === undefined) { c.sw = 0; c.swv = 0; c.pv = v }
    // «порыв ветра» вдоль трассы: две синусоиды — медленная + быстрая
    const gust = Math.sin(c.d * 0.61 + this.tS * 1.7) * 0.5
      + Math.sin(c.d * 0.23 - this.tS * 0.9) * 0.5
    // сила: ветер + ускорение (станции: разгон/торможение)
    const drive = (gust * 0.030 + (v - (c.pv ?? v)) * 0.026) * 60 * dt
    c.swv = (c.swv ?? 0) + drive
    c.swv *= Math.pow(0.30, dt)      // демпфер: качание гасится за ~1-2 с
    c.sw = (c.sw ?? 0) + (c.swv ?? 0) * 60 * dt
    c.sw = Math.max(-0.05, Math.min(0.05, c.sw))
    c.pv = v
    // у станций амплитуда вдвое меньше (кабины ползут — качать нечего)
    const k = near < 24 ? 0.5 : 1
    c.mesh.rotation.z = (c.sw ?? 0) * k
    c.mesh.rotation.x = (c.sw ?? 0) * 0.35 * Math.cos(this.tS * 0.8 + c.d)
  }

  update(dt: number, player: PlayerController) {
    this.tS += dt
    for (const c of this.cabins) {
      // v272 «МЯГКИЙ РАЗВОРОТ»: прогресс сглаживания смены каната.
      // БЫЛО: при достижении конца при том же d менялся side →
      // cabinFloorAt(d, −1) мгновенно переносил кабину на встречный
      // канат (рывок 1.1 м вбок раз за цикл, дёргало пассажира).
      // Теперь за 1.2 с интерполируем между канатами (см.
      // cabinPosSmoothed); движение по d продолжается честно.
      let flipK = 1
      if (c.flipBlend !== undefined) {
        c.flipBlend = Math.min(1, c.flipBlend + dt / 1.2)
        flipK = smoothstep01(c.flipBlend)
        if (flipK >= 1) { c.flipBlend = undefined; c.prevSide = undefined }
      }
      // движение: на канате side=+1 едем A→B (d растёт), side=−1 — обратно
      const v = speedAt(c.d) * c.dir
      c.d += v * dt
      // кругооборот: доехали до конца — перетекаем на встречный канат
      if (c.d >= CABLE_LEN) {
        c.d = CABLE_LEN; c.side = -1; c.dir = -1
        if (c.flipBlend === undefined && c.prevSide === undefined) { c.flipBlend = 0; c.prevSide = 1 }
      }
      if (c.d <= 0) {
        c.d = 0; c.side = 1; c.dir = 1
        if (c.flipBlend === undefined && c.prevSide === undefined) { c.flipBlend = 0; c.prevSide = -1 }
      }
      this.placeCabin(c, flipK)
      this.swingCabin(c, dt)
      // пассажир едет вместе с кабиной (той же сглаженной позицией)
      if (c.playerIn) {
        const p = this.cabinPosSmoothed(c, flipK)
        player.pos.set(p.x, p.y + 0.06, p.z)
      }
    }
  }

  /** ближайшая кабина в радиусе посадки (горизонталь+вертикаль) */
  cabinNear(pos: THREE.Vector3): Cabin | null {
    let best: Cabin | null = null
    let bd = CABLECAR.boardR * CABLECAR.boardR
    for (const c of this.cabins) {
      const dx = c.mesh.position.x - pos.x
      const dz = c.mesh.position.z - pos.z
      const dy = Math.abs(c.mesh.position.y + 0.9 - pos.y)
      const d2 = dx * dx + dz * dz
      if (d2 < bd && dy < 3.2) { bd = d2; best = c }
    }
    return best
  }

  get riding(): Cabin | null {
    return this.cabins.find(c => c.playerIn) ?? null
  }

  /** посадка игрока в кабину */
  board(c: Cabin, player: PlayerController): boolean {
    if (c.playerIn) return false
    c.playerIn = true
    player.driving = true
    player.crouched = false
    player.cancelActions()
    return true
  }

  /**
   * высадка: у платформы (в зоне станции) — на палубу;
   * в пути — «спрыгнуть» (freefall с высоты каната).
   * Возвращает подпись для тоста.
   */
  exit(player: PlayerController): string {
    const c = this.riding
    if (!c) return ''
    c.playerIn = false
    player.driving = false
    const nearA = c.d < CABLECAR.stationZone + 2
    const nearB = CABLE_LEN - c.d < CABLECAR.stationZone + 2
    if (nearA || nearB) {
      // на палубу ближайшей станции: точка на ОСИ трассы (между канатами).
      // Ось параметризована ОТ СТАНЦИИ A: axis(d) = a + u·d — для B
      // точка автоматически оказывается у станции (d≈L → ≈b)
      const ex = CABLECAR.ax + UX * c.d
      const ez = CABLECAR.az + UZ * c.d
      const padH = nearA ? CABLECAR.aPadH : CABLECAR.bPadH
      player.pos.set(ex, padH + CABLECAR.deckH + 0.06, ez)
      player.setState('ground')
      player.grounded = true
      player.vel.set(0, 0, 0)
      return nearA ? 'ВЫШЛИ: НИЖНЯЯ СТАНЦИЯ' : 'ВЫШЛИ: ВЕРХНЯЯ СТАНЦИЯ'
    }
    // спрыгнули в пути — с высоты каната (freefall)
    const p = cabinFloorAt(c.d, c.side)
    player.pos.set(p.x + PX * 1.4, p.y, p.z + PZ * 1.4)
    player.setState('freefall')
    player.vel.set(0, 0, 0)
    return 'ПРЫЖОК ИЗ КАБИНЫ!'
  }

  /** смерть/конец матча: аккуратно освободить кабину */
  detachPlayer(player: PlayerController) {
    const c = this.riding
    if (!c) return
    c.playerIn = false
    player.driving = false
  }

  dispose() {
    // v272: пометить до удаления — поздний HQ-колбэк увидит флаг
    for (const c of this.cabins) c.disposed = true
    for (const c of this.cabins) {
      const i = dynamicColliders.indexOf(c.collider)
      if (i >= 0) dynamicColliders.splice(i, 1)
      this.scene.remove(c.mesh)
      c.mesh.traverse(o => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          m.geometry.dispose()
          const mats = Array.isArray(m.material) ? m.material : [m.material]
          for (const mm of mats) mm.dispose()
        }
      })
    }
    this.cabins.length = 0
  }

  /** отладка/тесты: клиренс низа кабины над рельефом */
  static clearanceAt(d: number): number {
    const ux = (CABLECAR.bx - CABLECAR.ax) / CABLE_LEN
    const uz = (CABLECAR.bz - CABLECAR.az) / CABLE_LEN
    return cableRopeY(d) - CABLECAR.cabDrop - terrainHeight(CABLECAR.ax + ux * d, CABLECAR.az + uz * d)
  }
}
