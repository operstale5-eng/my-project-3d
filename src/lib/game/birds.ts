// ============================================================
// v47 «СТАЯ»: ПТИЦЫ и БАБОЧКИ.
//  ЧАЙКИ (белые, серые крылья) — 2 стаи над бухтой у пирса
//    санатория и над рыбачьим пирсом Каменки: широкие круги
//    22-34 м с креном в вираж, периодические планирования
//    (взмах замирает), посадка НА ВОДУ (болтание на волнах),
//    взлёт при приближении игрока/выстреле.
//  ВОРОНЫ (чёрные) — 2 стаи над лесами (северо-запад и юг):
//    кружат ниже чайек, садятся на ЗЕМЛЮ — прыжки-пошажки,
//    «клюют» (корпус вниз), взлёт при игроке <18 м.
//  ОТСТРЕЛ: сфера 0.42 м, килл с любой пули/болта/мачете —
//    килл-фид «ЧАЙКА»/«ВОРОНА», перья (частицы у game.ts),
//    падение кувырком вниз до земли/воды.
//  БАБОЧКИ — 10 шт. на лугах/полях: два крыла-плоскости,
//    быстрый флаптер, порхание по цветам, разлёт от игрока.
// ГЛАВНЫЙ УРОК v47: модель строится ВПЕРЁД ПО +Z — морда/нос
//  на +Z, крылья по X; yaw по конвенции движения (sin, cos)
//  разворачивает корпус ТОЧНО по вектору скорости. Никакого
//  «бега боком» (как было у фауны до v47).
// ============================================================
import * as THREE from 'three'
import { terrainHeight, ROAD_AXES, waterLevelAt } from './world'

export type BirdKind = 'gull' | 'crow'
export type BirdState = 'soar' | 'descend' | 'ground' | 'takeoff' | 'falling' | 'dead'

export interface Bird {
  /** v251 TIME SLICING: до следующего дальнего тика (> 600 м) */
  __sleep?: number
  kind: BirdKind
  pos: THREE.Vector3
  yaw: number
  speed: number
  state: BirdState
  stateT: number
  /** смена состояния по таймеру (детерминизм — rand только при смене) */
  nextT: number
  /** центр стаи + базовая высота полёта (абсолютная) */
  anchor: { x: number; z: number; h: number }
  /** фаза кружения вокруг якоря и угловая скорость (знак = сторона) */
  ang: number
  angVel: number
  R: number
  /** фаза взмаха крыльев (рад) */
  phase: number
  glideT: number
  /** цель посадки */
  land: THREE.Vector3
  hopT: number
  /** кувырок при падении */
  tumble: number
  vy: number
  hp: number
  alive: boolean
  group: THREE.Group
  wingL: THREE.Object3D
  wingR: THREE.Object3D
}

/** стая: якорь (x,z), высота полёта h (абсолютная), особей n */
const FLOCKS: { kind: BirdKind; x: number; z: number; dh: number; n: number }[] = [
  { kind: 'gull', x: 238, z: 200, dh: 15, n: 4 },    // бухта у пирса санатория (вода с x≈224)
  { kind: 'gull', x: -676, z: 470, dh: 12, n: 4 },   // открытое море у рыбачьего пирса Каменки
  { kind: 'crow', x: -596, z: -84, dh: 22, n: 4 },   // северо-западный лес (стадо оленей №1)
  { kind: 'crow', x: 36, z: 396, dh: 20, n: 4 },     // южный лес меж Фермой и Разъездом
  // v278: стая над ВЕТРОПАРКОМ СНЯТА — её вернули в v276 как «живое
  // небо», но юзер снова прислал репорт «что за летающие объекты в
  // небе»: с земли 5 чёрных точек на 44 м читаются как висящие
  // обломки. Небо над ветропарком чистое.
]

const GULL_COLORS = { body: 0xf0efe8, wing: 0xb0b6ba, beak: 0xe8a020 }
const CROW_COLORS = { body: 0x1a1a1e, wing: 0x141418, beak: 0x3a3a40 }

// v272 БАГФИКС (аудит): спред { ...GULL, ...CROW } сливал два вида в
// один комплект — одинаковые ключи body/wing/beak перезаписывались,
// чайки рендерились чёрными (ворона), а тернарник в spawn() для обоих
// видов выбирал один и тот же набор. Теперь материалы отдельные на вид.
const BIRD_MAT_BY_KIND = {
  gull: { b: 'gull_body', w: 'gull_wing', k: 'gull_beak' },
  crow: { b: 'crow_body', w: 'crow_wing', k: 'crow_beak' },
} as const

// ---------- бабочки ----------
export interface Butterfly {
  pos: THREE.Vector3
  yaw: number
  speed: number
  target: THREE.Vector3
  home: { x: number; z: number }
  phase: number
  scareT: number
  group: THREE.Group
  wingL: THREE.Object3D
  wingR: THREE.Object3D
}

const BUTTERFLY_SPOTS: { x: number; z: number }[] = [
  { x: -135, z: -60 },  // луг у Лугового
  { x: -45, z: 135 },   // поля к Ферме Заречье
  { x: 120, z: 245 },   // парк санатория «СОСНОВЫЙ»
  { x: -15, z: 355 },   // луговина у разъезда «ПОЛДЕНЬ»
  { x: -640, z: -60 },  // западный луг перед Маяком «РУМБ»
  { x: 235, z: 130 },   // восточное нагорье к Железногорску
  { x: -310, z: -40 },  // гребень меж Луговым и карьером
  { x: -259, z: -120 }, // пшеничное поле в клину Р-12/Р-15
  { x: 40, z: 320 },    // южный луг за Фермой
  { x: -90, z: -200 },  // южный луг Лугового
]
const BUTTERFLY_COLORS = [0xf0e8d8, 0xe8c848, 0x7898d8, 0xd87898, 0xa8d888]

export class BirdSystem {
  birds: Bird[] = []
  private scene: THREE.Scene
  private rand: () => number
  private mats: Record<string, THREE.MeshLambertMaterial> = {}

  constructor(scene: THREE.Scene, rand: () => number) {
    this.scene = scene
    this.rand = rand
    // v272: раздельные материалы видов (см. фикс выше) + gull подфарб:
    // тело белое с холодным крылом и оранжевым клювом; crow — чёрный
    const kinds: [string, Record<string, number>][] = [
      ['gull', GULL_COLORS], ['crow', CROW_COLORS],
    ]
    for (const [prefix, cols] of kinds) {
      for (const [part, c] of Object.entries(cols)) {
        this.mats[`${prefix}_${part}`] = new THREE.MeshLambertMaterial({ color: c })
      }
    }
    for (const f of FLOCKS) {
      const baseH = f.kind === 'gull' ? f.dh : terrainHeight(f.x, f.z) + f.dh
      for (let i = 0; i < f.n; i++) {
        const a = rand() * Math.PI * 2
        const R = (f.kind === 'gull' ? 22 : 18) + rand() * (f.kind === 'gull' ? 12 : 10)
        this.spawn(f.kind, f.x + Math.cos(a) * R, f.z + Math.sin(a) * R,
          baseH + (rand() - 0.5) * 5, { x: f.x, z: f.z, h: baseH }, R)
      }
    }
  }

  // ---------- модель: нос на +Z, крылья по X (урок v47) ----------
  private spawn(kind: BirdKind, x: number, z: number, h: number, anchor: { x: number; z: number; h: number }, R: number) {
    const g = new THREE.Group()
    // v272: набор по виду (раньше — один комплект для обоих)
    const set = BIRD_MAT_BY_KIND[kind]
    const mats = { b: this.mats[set.b], w: this.mats[set.w], k: this.mats[set.k] }
    // корпус веретеном + хвост
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.34), mats.b)
    body.castShadow = true
    g.add(body)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.13), mats.w)
    tail.position.set(0, 0.01, -0.22)
    g.add(tail)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.1), mats.b)
    head.position.set(0, 0.035, 0.2)
    g.add(head)
    const beak = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.09), mats.k)
    beak.position.set(0, 0.02, 0.28)
    g.add(beak)
    // крылья на пивотах (взмах — вокруг продольной оси Z)
    const wingGeo = new THREE.BoxGeometry(0.52, 0.02, 0.17)
    const mkWing = (sgn: number) => {
      const piv = new THREE.Group()
      piv.position.set(sgn * 0.055, 0.03, 0)
      const w = new THREE.Mesh(wingGeo, mats.w)
      w.position.set(sgn * 0.26, 0, 0)
      w.castShadow = true
      piv.add(w)
      g.add(piv)
      return piv
    }
    const wingR = mkWing(1)
    const wingL = mkWing(-1)
    const s = kind === 'gull' ? 1.0 : 0.86
    g.scale.setScalar(s)
    g.position.set(x, h, z)
    this.scene.add(g)

    const bird: Bird = {
      kind,
      pos: g.position.clone(),
      yaw: this.rand() * Math.PI * 2,
      speed: kind === 'gull' ? 3.4 : 2.8,
      state: 'soar',
      stateT: 0,
      nextT: 6 + this.rand() * 14,
      anchor,
      ang: Math.atan2(z - anchor.z, x - anchor.x),
      angVel: (this.rand() < 0.5 ? -1 : 1) * (0.10 + this.rand() * 0.07),
      R,
      phase: this.rand() * Math.PI * 2,
      glideT: 0,
      land: new THREE.Vector3(x, h, z),
      hopT: 0,
      tumble: 0,
      vy: 0,
      hp: 12,
      alive: true,
      group: g,
      wingL,
      wingR,
    }
    this.birds.push(bird)
    return bird
  }

  /** выстрел/взрыв рядом — стаи снимаются с земли/воды */
  alert(x: number, z: number) {
    for (const b of this.birds) {
      if (!b.alive || b.state === 'falling' || b.state === 'dead') continue
      if (b.state === 'ground' && Math.hypot(b.pos.x - x, b.pos.z - z) < 90) {
        b.state = 'takeoff'; b.stateT = 0
      }
    }
  }

  /** пуля/болт ищет птицу — сфера 0.42 м (щедро: цель мелкая и в движении) */
  raycastHit(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { bird: Bird; dist: number } | null {
    let best: { bird: Bird; dist: number } | null = null
    for (const b of this.birds) {
      if (!b.alive) continue
      if (b.pos.distanceToSquared(origin) > 220 * 220) continue
      const t = raySphere(origin, dir, b.pos, 0.42)
      if (t >= 0 && t < maxDist && (!best || t < best.dist)) best = { bird: b, dist: t }
    }
    return best
  }

  /** урон: 12 HP — любая пуля/болт/мачете кладут птицу сразу */
  damage(b: Bird, dmg: number): { killed: boolean; actual: number } {
    if (!b.alive) return { killed: false, actual: 0 }
    const actual = Math.min(b.hp, dmg)
    b.hp -= dmg
    if (b.hp <= 0) {
      b.alive = false
      b.state = 'falling'
      b.stateT = 0
      b.vy = -1.2
      return { killed: true, actual }
    }
    // раненая птица — экстренно уходит вверх
    b.state = 'takeoff'; b.stateT = 0
    return { killed: false, actual }
  }

  // ---------- посадочная точка ----------
  private sampleLand(b: Bird): THREE.Vector3 {
    // чайка — на воду (глубина > 0.8 — любого уровня: море И «ТИХОЕ»),
    // ворона — на землю (h > 2, вне полотна; v56 — и не в воде озера:
    // дно чаши +2.5 проходило порог — ворона села бы ПОД зеркало)
    for (let i = 0; i < 10; i++) {
      const a = this.rand() * Math.PI * 2
      const r = 6 + this.rand() * 16
      const x = b.anchor.x + Math.cos(a) * r
      const z = b.anchor.z + Math.sin(a) * r
      const h = terrainHeight(x, z)
      const wsL = waterLevelAt(x, z)
      if (b.kind === 'gull') {
        if (wsL !== null && wsL - h > 0.8) return new THREE.Vector3(x, wsL + 0.18, z)
      } else {
        if (wsL === null && h > 2 && !onRoad(x, z)) return new THREE.Vector3(x, h, z)
      }
    }
    return b.pos.clone() // не нашли — остаёмся в воздухе (nextT переназначится)
  }

  // ============================================================
  // основной цикл
  // ============================================================
  update(dt: number, playerPos: THREE.Vector3) {
    const t = performance.now() * 0.001
    for (const b of this.birds) {
      const distP = Math.hypot(b.pos.x - playerPos.x, b.pos.z - playerPos.z)
      // v251 TIME SLICING: живую птицу дальше 600 м не видно за
      // туманом — обновляем раз в 2 с (dead/falling — каждый кадр:
      // падение может происходить рядом с игроком)
      let bdt = dt
      if (b.state !== 'dead' && b.state !== 'falling' && distP > 600) {
        b.__sleep = (b.__sleep ?? 0) - dt
        if (b.__sleep > 0) continue
        b.__sleep = 2
        bdt = dt * 2
      }

      // ---- мёртвая: тушка на земле, через 8 с истаевает ----
      if (b.state === 'dead') {
        b.stateT += bdt
        if (b.stateT > 8) b.group.visible = b.stateT < 11 ? (Math.floor(b.stateT * 7) % 2 === 0) : false
        continue
      }
      // ---- падение кувырком ----
      if (b.state === 'falling') {
        b.stateT += bdt
        b.vy = Math.max(-9.5, b.vy - 12 * bdt)
        b.pos.y += b.vy * bdt
        b.pos.x += Math.sin(b.yaw) * b.speed * bdt
        b.pos.z += Math.cos(b.yaw) * b.speed * bdt
        b.speed = Math.max(0.6, b.speed - 1.8 * bdt)
        b.tumble += bdt * 6.5
        b.group.rotation.set(b.tumble, b.yaw, Math.sin(b.tumble * 0.7) * 0.8)
        const g = terrainHeight(b.pos.x, b.pos.z)
        // на воду тоже «ложится» (v56: на МЕСТНОЕ зеркало — в «ТИХОМ»
        // тушка плавает на 6.45, а не тонет на ложе 2.5)
        const floor = Math.max(g, (waterLevelAt(b.pos.x, b.pos.z) ?? -0.05) - 0.05)
        if (b.pos.y <= floor + 0.1) {
          b.pos.y = floor + 0.08
          b.state = 'dead'; b.stateT = 0
          b.group.rotation.set(0, b.yaw, Math.PI / 2) // тушка на боку
        }
        b.group.position.copy(b.pos)
        this.animateWings(b, bdt, 0.95, 8.5) // отчаянный флаптер при падении
        continue
      }

      b.stateT += bdt

      // ---- взлёт: набор высоты к кругу ----
      if (b.state === 'takeoff') {
        const targetH = b.anchor.h
        b.speed = Math.min(b.kind === 'gull' ? 6.5 : 5.2, b.speed + 3.5 * bdt)
        b.pos.y += Math.max(1.6, (targetH - b.pos.y) * 0.5) * bdt
        if (b.pos.y >= targetH - 1.2 || b.stateT > 7) {
          b.state = 'soar'; b.stateT = 0
          b.nextT = 10 + this.rand() * 16
          // вписываемся в круг с текущего азимута
          b.ang = Math.atan2(b.pos.z - b.anchor.z, b.pos.x - b.anchor.x)
          b.R = Math.min(44, Math.max(14, Math.hypot(b.pos.x - b.anchor.x, b.pos.z - b.anchor.z)))
        }
      }

      // ---- снижение к посадочной точке ----
      if (b.state === 'descend') {
        const dx = b.land.x - b.pos.x, dz = b.land.z - b.pos.z
        const L = Math.hypot(dx, dz)
        if (L < 0.9 || b.stateT > 14) {
          b.state = 'ground'; b.stateT = 0
          b.nextT = 5 + this.rand() * 10
          b.pos.y = b.land.y
          b.speed = 0
        } else {
          const wantYaw = Math.atan2(dx, dz)
          b.yaw = turnToward(b.yaw, wantYaw, 2.2 * bdt)
          b.speed = Math.min(4.2, Math.max(1.6, L * 0.35))
          const glide = Math.min(1, L / 6)
          b.pos.y += (b.land.y - b.pos.y) * Math.min(1, bdt * 0.9) * glide
        }
      }

      // ---- на земле/воде ----
      if (b.state === 'ground') {
        // испуг близостью игрока
        const scareR = b.kind === 'gull' ? 16 : 18
        if (distP < scareR) { b.state = 'takeoff'; b.stateT = 0 }
        if (b.stateT > b.nextT) { b.state = 'takeoff'; b.stateT = 0 }
        if (b.kind === 'gull') {
          // на воде: болтание на волнах + медленный дрейф.
          // v56: уровень — МЕСТНЫЙ, и у кромки дрейф СТОП (иначе
          // за 5-15 сидений чайку выносило на сухой пляж — «полупесок»)
          const wsG = waterLevelAt(b.pos.x, b.pos.z)
          if (wsG !== null) {
            b.pos.y = wsG + 0.16 + Math.sin(t * 1.7 + b.phase) * 0.09
            b.yaw += Math.sin(t * 0.35 + b.phase) * 0.25 * bdt
            b.pos.x += Math.sin(b.yaw) * 0.25 * bdt
            b.pos.z += Math.cos(b.yaw) * 0.25 * bdt
          }
          b.group.rotation.z = Math.sin(t * 1.1 + b.phase) * 0.06
        } else {
          // на земле: прыжки-пошажки + «клюёт»
          b.hopT -= bdt
          if (b.hopT <= 0) {
            b.hopT = 0.9 + this.rand() * 2.2
            b.yaw += (this.rand() - 0.5) * 1.9
          }
          const hop = Math.max(0, Math.sin((0.9 - Math.min(0.9, b.hopT % 0.9)) / 0.9 * Math.PI))
          b.pos.x += Math.sin(b.yaw) * 0.55 * bdt
          b.pos.z += Math.cos(b.yaw) * 0.55 * bdt
          b.pos.y = terrainHeight(b.pos.x, b.pos.z) + hop * 0.14
          // «клюёт»: наклон корпуса вниз между прыжками
          b.group.rotation.x = b.hopT % 0.9 < 0.45 ? 0.45 : 0
        }
      }

      // ---- полёт по кругу ----
      if (b.state === 'soar') {
        b.ang += b.angVel * bdt
        const R = b.R
        const tx = b.anchor.x + Math.cos(b.ang) * R
        const tz = b.anchor.z + Math.sin(b.ang) * R
        // курс — по касательной к кругу
        const wantYaw = Math.atan2(tx - b.pos.x, tz - b.pos.z)
        b.yaw = turnToward(b.yaw, wantYaw, 2.6 * bdt)
        b.speed = Math.abs(b.angVel) * R + 0.8
        const ty = b.anchor.h + Math.sin(t * 0.3 + b.phase) * 2.6
        b.pos.x += Math.sin(b.yaw) * b.speed * bdt
        b.pos.z += Math.cos(b.yaw) * b.speed * bdt
        b.pos.y += (ty - b.pos.y) * Math.min(1, bdt * 0.6)
        // высота не ниже рельефа+6 (вороны над лесом) — МГНОВЕННО:
        // круг заходит на гребень — птица приподнимается, не ныряет
        const g = terrainHeight(b.pos.x, b.pos.z) + 6
        if (b.pos.y < g) b.pos.y = g
        // крен в вираж + планирование
        b.group.rotation.z = -Math.sign(b.angVel) * 0.16
        if (b.stateT > b.nextT) {
          const land = this.sampleLand(b)
          if (land.distanceToSquared(b.pos) > 0.01) {
            b.land.copy(land)
            b.state = 'descend'; b.stateT = 0
          } else {
            b.nextT = b.stateT + 8 + this.rand() * 10
          }
        }
      } else if (b.state !== 'ground') {
        // v51 БАГФИКС «мёртвая качка»: эта ветка затирала rotation.z = 0
        // ПОСЛЕ водной (строка выше ставила качку чайки в том же кадре)
        // — сидящие на воде чайки никогда не покачивались. Для
        // наземных птиц крен не трогаем (у вороны он всегда 0 и так)
        b.group.rotation.z = 0
      }

      // видимы издалека (птицы в небе), у земли скрываем за горизонтом рельефа не проверяем
      b.group.visible = distP < 600
      if (!b.group.visible) continue

      b.group.position.copy(b.pos)
      // (dead/falling уже закончились continue выше — тут их нет)
      if (b.state === 'ground') {
        b.group.rotation.y = b.yaw
      } else {
        b.group.rotation.y = b.yaw
        b.group.rotation.x = b.state === 'takeoff' ? -0.18 : (b.state === 'descend' ? 0.1 : 0)
      }

      // крылья: полёт — взмахи с паузами-планированиями, на земле — сложены
      const flapping = b.state === 'soar' || b.state === 'descend' || b.state === 'takeoff'
      if (flapping) {
        if (b.glideT <= 0 && this.rand() < bdt * 0.14) b.glideT = 1.2 + this.rand() * 1.8
        if (b.glideT > 0) b.glideT -= bdt
        const amp = b.glideT > 0 ? 0.1 : (b.state === 'takeoff' ? 0.85 : 0.55)
        const freq = b.state === 'takeoff' ? 5.5 : 3.0
        this.animateWings(b, bdt, amp, freq)
      } else if (b.state === 'ground') {
        // сложены вдоль корпуса
        b.wingL.rotation.z += (1.25 - b.wingL.rotation.z) * Math.min(1, bdt * 5)
        b.wingR.rotation.z += (-1.25 - b.wingR.rotation.z) * Math.min(1, bdt * 5)
      }
    }
  }

  private animateWings(b: Bird, dt: number, amp: number, freq: number) {
    b.phase += dt * freq * Math.PI * 2
    const flap = Math.sin(b.phase) * amp
    // правое крыло (на +X): +z-поворот поднимает; левое — зеркально
    b.wingR.rotation.z = flap
    b.wingL.rotation.z = -flap
  }

  /** v54: полный диспоуз птиц (материалы this.mats + геометрия крыльев
   *  создавались на каждый спавн) — до этого GPU-утечка на каждый матч */
  dispose() {
    const geos = new Set<THREE.BufferGeometry>()
    const mats = new Set<THREE.Material>()
    for (const b of this.birds) {
      b.group.traverse(m => {
        const mesh = m as THREE.Mesh
        if (mesh.geometry) geos.add(mesh.geometry)
        const mm = mesh.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mm)) mm.forEach(x => mats.add(x))
        else if (mm) mats.add(mm)
      })
      this.scene.remove(b.group)
    }
    for (const g of geos) g.dispose()
    for (const m of mats) m.dispose()
    for (const m of Object.values(this.mats)) m.dispose()
  }
}

// ============================================================
// БАБОЧКИ: чистый амбиент лугов — не стреляются, не interacтят
// ============================================================
export class ButterflySystem {
  butterflies: Butterfly[] = []
  private scene: THREE.Scene
  private rand: () => number
  /** v249 «БАБОЧКА ПОЛЬЗОВАТЕЛЯ» (выбор 50.1): Animated Flying
   *  Butterfly Loop (SF CC-BY, 9,4К трис, клип полёта) — пока GLB
   *  не пришёл, летают прежние процедурные Plane-крылья */
  private hqProto: THREE.Group | null = null
  private hqClip: THREE.AnimationClip | null = null
  private mixers: THREE.AnimationMixer[] = []

  constructor(scene: THREE.Scene, rand: () => number) {
    this.scene = scene
    this.rand = rand
    const wingGeo = new THREE.PlaneGeometry(0.1, 0.085)
    wingGeo.rotateX(-Math.PI / 2)
    for (const sp of BUTTERFLY_SPOTS) {
      const g = new THREE.Group()
      const col = BUTTERFLY_COLORS[Math.floor(rand() * BUTTERFLY_COLORS.length)]
      const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 0.018, 0.1),
        new THREE.MeshBasicMaterial({ color: 0x38342c }))
      g.add(body)
      const mkWing = (sgn: number) => {
        const piv = new THREE.Group()
        piv.position.set(sgn * 0.012, 0.005, 0)
        const w = new THREE.Mesh(wingGeo, mat)
        w.position.set(sgn * 0.05, 0, -0.01)
        piv.add(w)
        g.add(piv)
        return piv
      }
      const wingR = mkWing(1)
      const wingL = mkWing(-1)
      const x = sp.x + (rand() - 0.5) * 10
      const z = sp.z + (rand() - 0.5) * 10
      g.position.set(x, terrainHeight(x, z) + 1, z)
      this.scene.add(g)
      this.butterflies.push({
        pos: g.position.clone(),
        yaw: rand() * Math.PI * 2,
        speed: 0.9,
        target: new THREE.Vector3(x, 0, z),
        home: { x: sp.x, z: sp.z },
        phase: rand() * Math.PI * 2,
        scareT: 0,
        group: g,
        wingL,
        wingR,
      })
    }
    this.requestHQ()
  }

  /** v249: подменить Plane-крылья на HQ-скан (анимация полёта) */
  private requestHQ(): void {
    if (typeof window === 'undefined') return
    import('./gltfLoaders').then(({ getGLTFLoader }) => {
      getGLTFLoader().load('/models/fauna/butterfly.glb', g => {
        try {
          const root = g.scene
          const b = new THREE.Box3().setFromObject(root)
          const sz = b.getSize(new THREE.Vector3())
          // масштаб к размаху ~9 см (как прежние), репивот в центр
          root.scale.setScalar(0.09 / Math.max(sz.x, sz.y, sz.z))
          const b2 = new THREE.Box3().setFromObject(root)
          const c = b2.getCenter(new THREE.Vector3())
          root.position.sub(c)
          this.hqProto = root
          this.hqClip = g.animations?.[0] ?? null
          // подмена в живых бабочках
          for (const bf of this.butterflies) {
            for (const piv of [bf.wingL, bf.wingR]) piv.visible = false
            const m = this.hqProto.clone(true)
            m.name = 'butterfly_hq'
            bf.group.add(m)
            if (this.hqClip) {
              const mix = new THREE.AnimationMixer(m)
              mix.clipAction(this.hqClip).play()
              this.mixers.push(mix)
            }
          }
          console.log('[butterfly] v249 HQ-скан: подменено', this.butterflies.length, 'шт, клип:', this.hqClip?.name ?? '—')
        } catch (e) {
          console.warn('[butterfly] HQ fail:', (e as Error).message?.slice(0, 60))
        }
      }, undefined, () => { /* остаёмся процедурными */ })
    })
  }

  update(dt: number, playerPos: THREE.Vector3) {
    const t = performance.now() * 0.001
    // v249: анимация полёта HQ-бабочек (машет крыльями по клипу)
    // v292 ОПТ: миксер — только видимых бабочек (дальше 70 м крыльев
    // не видно, а полный скелетный update гонялся для ВСЕХ всегда)
    let anyBf = false
    for (const bf of this.butterflies) {
      const distP = Math.hypot(bf.pos.x - playerPos.x, bf.pos.z - playerPos.z)
      if (distP > 70) { bf.group.visible = false; continue }
      bf.group.visible = true
      anyBf = true
    }
    if (anyBf) for (const mix of this.mixers) mix.update(dt)
    for (const bf of this.butterflies) {
      if (!bf.group.visible) continue
      const distP = Math.hypot(bf.pos.x - playerPos.x, bf.pos.z - playerPos.z)

      // испуг: игрок в 3.5 м — вспорхнула и унеслась
      if (distP < 3.5 && bf.scareT <= 0) {
        bf.scareT = 1.6
        const dx = bf.pos.x - playerPos.x, dz = bf.pos.z - playerPos.z
        const L = Math.hypot(dx, dz) || 1
        bf.target.set(bf.pos.x + dx / L * 7, 0, bf.pos.z + dz / L * 7)
      }
      if (bf.scareT > 0) bf.scareT -= dt

      // цель: цветочная точка в радиусе 9 м от дома
      // v51 БАГФИКС «вечный цветок»: цель — 2D-точка (y=0), а бабочка
      // летит на рельеф+0.9±0.35 — 3D-дистанция всегда ≥ 0.55 > 0.5,
      // цель НЕ ПЕРЕВЫБИРАЛАСЬ никогда: каждая бабочка вечно порхала
      // вокруг одного цветка (перевыбор — только от испуга). ВЕСЬ роум
      // по лугу не работал. Сравнение — по XZ
      if (Math.hypot(bf.pos.x - bf.target.x, bf.pos.z - bf.target.z) < 0.5 || bf.target.lengthSq() === 0) {
        const a = this.rand() * Math.PI * 2
        const r = 2 + this.rand() * 7
        bf.target.set(bf.home.x + Math.cos(a) * r, 0, bf.home.z + Math.sin(a) * r)
      }
      const dx = bf.target.x - bf.pos.x, dz = bf.target.z - bf.pos.z
      const L = Math.hypot(dx, dz) || 1
      const wantYaw = Math.atan2(dx, dz)
      let dYaw = wantYaw - bf.yaw
      while (dYaw > Math.PI) dYaw -= Math.PI * 2
      while (dYaw < -Math.PI) dYaw += Math.PI * 2
      bf.yaw += Math.max(-3.2 * dt, Math.min(3.2 * dt, dYaw))
      bf.speed = bf.scareT > 0 ? 3.4 : 0.55 + 0.5 * Math.abs(Math.sin(t * 0.8 + bf.phase))
      bf.pos.x += Math.sin(bf.yaw) * bf.speed * dt
      bf.pos.z += Math.cos(bf.yaw) * bf.speed * dt
      // высота: порхание над травой 0.45..1.5 м
      const ty = terrainHeight(bf.pos.x, bf.pos.z) + 0.9 + Math.sin(t * 1.3 + bf.phase) * 0.35
      bf.pos.y += (ty - bf.pos.y) * Math.min(1, dt * 1.8)

      bf.group.position.copy(bf.pos)
      bf.group.rotation.y = bf.yaw
      // флаптер 12 Гц: крылья почти всё время сверху, хлопают вниз
      bf.phase += dt * 12 * Math.PI * 2
      const flap = Math.abs(Math.sin(bf.phase)) * 1.15 + 0.1
      bf.wingR.rotation.z = -flap
      bf.wingL.rotation.z = flap
    }
  }

  /** v54: полный диспоуз бабочек (по 2 уникальных материала на
   *  каждую из 10 — никто не освобождал) */
  dispose() {
    const geos = new Set<THREE.BufferGeometry>()
    const mats = new Set<THREE.Material>()
    for (const bf of this.butterflies) {
      bf.group.traverse(m => {
        const mesh = m as THREE.Mesh
        if (mesh.geometry) geos.add(mesh.geometry)
        const mm = mesh.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mm)) mm.forEach(x => mats.add(x))
        else if (mm) mats.add(mm)
      })
      this.scene.remove(bf.group)
    }
    for (const g of geos) g.dispose()
    for (const m of mats) m.dispose()
  }
}

// ---------- утилиты ----------
function raySphere(origin: THREE.Vector3, dir: THREE.Vector3, center: THREE.Vector3, radius: number): number {
  const ox = origin.x - center.x, oy = origin.y - center.y, oz = origin.z - center.z
  const b = ox * dir.x + oy * dir.y + oz * dir.z
  const c = ox * ox + oy * oy + oz * oz - radius * radius
  const disc = b * b - c
  if (disc < 0) return -1
  const t = -b - Math.sqrt(disc)
  return t >= 0 ? t : -1
}

function turnToward(yaw: number, want: number, maxStep: number): number {
  let d = want - yaw
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return yaw + Math.max(-maxStep, Math.min(maxStep, d))
}

function onRoad(x: number, z: number): boolean {
  for (const rd of ROAD_AXES) {
    const abx = rd.bx - rd.ax, abz = rd.bz - rd.az
    const L2 = abx * abx + abz * abz || 1e-9
    const t = Math.max(0, Math.min(1, ((x - rd.ax) * abx + (z - rd.az) * abz) / L2))
    if (Math.hypot(x - (rd.ax + abx * t), z - (rd.az + abz * t)) < 7) return true
  }
  return false
}
