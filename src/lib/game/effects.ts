// ============================================================
// Система эффектов: летящие трассеры-«штрихи», декали попаданий,
// дымовые спрайты, огненные кольца взрыва, импульсные источники
// света (дуло/взрыв). Одна подсистема на весь матч.
// ============================================================

import * as THREE from 'three'
import { getSmokeTexture, getDecalTexture } from './textures'

type Quality = 'low' | 'high' | 'ultra'

interface BulletStreak {
  mesh: THREE.Mesh
  dir: THREE.Vector3
  speed: number
  remain: number
}

interface Decal { mesh: THREE.Mesh; life: number; mat: THREE.MeshBasicMaterial }
interface Smoke {
  sprite: THREE.Sprite
  vel: THREE.Vector3
  life: number
  maxLife: number
  grow: number
  baseOp: number
  cloud?: boolean       // режим «дымовой гранаты»: разгорается и держится
  targetScale?: number  // предельный размер клуба
}
interface Ring { mesh: THREE.Mesh; life: number; maxLife: number; maxScale: number; mat: THREE.MeshBasicMaterial }
interface FlashLight { light: THREE.PointLight; life: number; maxLife: number; peak: number }
interface BangOrb { sprite: THREE.Sprite; life: number; maxLife: number }

// Пламя огненной зоны: спрайт с мерцанием, привязанный к точке
interface Flame { sprite: THREE.Sprite; base: THREE.Vector3; seed: number; life: number; maxLife: number; scaleBase: number }
interface FireLight { light: THREE.PointLight; life: number; maxLife: number; peak: number }
interface Scorch { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number; maxLife: number }

// v63 «ОБРАТНАЯ СВЯЗЬ»: всплывающая цифра урона у точки попадания
interface DmgNum { sprite: THREE.Sprite; life: number; maxLife: number; vy: number }

const MAX_BULLETS = 90
const MAX_DECALS = 56

// v292 ОПТ: пул трассеров + константа «вверх» (без new в каждом выстреле)
const _upVec = new THREE.Vector3(0, 1, 0)

export class EffectsSystem {
  private scene: THREE.Scene
  private quality: Quality

  /** v292: пул скрытых трассеров — переиспользование мешей */
  private tracerPool: THREE.Mesh[] = []
  private bullets: BulletStreak[] = []
  private decals: Decal[] = []
  private smokes: Smoke[] = []
  private rings: Ring[] = []
  private flashes: FlashLight[] = []
  private flames: Flame[] = []
  private fireLights: FireLight[] = []
  private scorches: Scorch[] = []
  private bangOrbs: BangOrb[] = []   // v13: белые сферы вспышки «ЗАРЯ»
  private dmgNums: DmgNum[] = []    // v63: цифры урона
  // кэш текстур «цифра × тип» — канвас дорогой, рисуем один раз
  private dmgTexCache = new Map<string, THREE.CanvasTexture>()

  // общие ресурсы
  private bulletGeo = new THREE.CylinderGeometry(0.024, 0.024, 1, 4)
  private bulletMat = new THREE.MeshBasicMaterial({
    color: 0xffdf9a, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  })
  private decalGeo = new THREE.PlaneGeometry(0.42, 0.42)
  private ringGeo = new THREE.RingGeometry(0.86, 1, 28)
  private ringMatProto = new THREE.MeshBasicMaterial({
    color: 0xffb347, transparent: true, opacity: 0.55, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  })
  private smokeMatProto = new THREE.SpriteMaterial({
    map: getSmokeTexture(), transparent: true, opacity: 0.5, depthWrite: false,
  })

  constructor(scene: THREE.Scene, quality: Quality) {
    this.scene = scene
    this.quality = quality
    void this.quality
  }

  // ------------------------------------------------------------
  // v63 «ОБРАТНАЯ СВЯЗЬ»: ЦИФРА УРОНА — всплывает из точки попадания,
  // чуть разбегаясь в стороны. Кэш текстур по «значение|тип».
  // Тип: обычный — белый, хедшот — янтарный, килл — алая «+».
  // ------------------------------------------------------------
  private dmgTexture(value: number, kind: 'hit' | 'head' | 'kill'): THREE.CanvasTexture {
    const key = `${Math.round(value)}|${kind}`
    let tex = this.dmgTexCache.get(key)
    if (!tex) {
      const cv = document.createElement('canvas')
      cv.width = 160; cv.height = 96
      const cc = cv.getContext('2d')!
      cc.clearRect(0, 0, 160, 96)
      cc.textAlign = 'center'
      cc.textBaseline = 'middle'
      const col = kind === 'kill' ? '#ff5040' : kind === 'head' ? '#ffb347' : '#f4f0e8'
      cc.font = 'bold 58px Arial'
      // жирная тёмная обводка — читается на любом фоне
      cc.lineWidth = 9
      cc.strokeStyle = 'rgba(20,16,12,0.9)'
      cc.strokeText(String(Math.round(value)), 80, 44)
      cc.fillStyle = col
      cc.fillText(String(Math.round(value)), 80, 44)
      if (kind === 'kill') {
        cc.font = 'bold 26px Arial'
        cc.strokeText('ЛИКВИДАЦИЯ', 80, 80)
        cc.fillText('ЛИКВИДАЦИЯ', 80, 80)
      } else if (kind === 'head') {
        cc.font = 'bold 24px Arial'
        cc.strokeText('В ГОЛОВУ', 80, 80)
        cc.fillText('В ГОЛОВУ', 80, 80)
      }
      tex = new THREE.CanvasTexture(cv)
      this.dmgTexCache.set(key, tex)
    }
    return tex
  }

  spawnDmgNum(pos: THREE.Vector3, dmg: number, killed: boolean, headshot: boolean) {
    const kind = killed ? 'kill' : headshot ? 'head' : 'hit'
    const mat = new THREE.SpriteMaterial({
      map: this.dmgTexture(dmg, kind),
      transparent: true, depthTest: false, depthWrite: false, fog: false,
    })
    const sprite = new THREE.Sprite(mat)
    sprite.position.set(pos.x + (Math.random() - 0.5) * 0.35, pos.y, pos.z + (Math.random() - 0.5) * 0.35)
    sprite.scale.set(1.15, 0.69, 1)
    sprite.renderOrder = 20
    this.scene.add(sprite)
    this.dmgNums.push({ sprite, life: 0.85, maxLife: 0.85, vy: 1.35 + Math.random() * 0.4 })
    if (this.dmgNums.length > 28) {
      const old = this.dmgNums.shift()!
      this.scene.remove(old.sprite)
      ;(old.sprite.material as THREE.SpriteMaterial).dispose()
    }
  }

  // ------------------------------------------------------------
  // Трассер: быстрый светящийся «штрих», летящий от дула к цели
  // ------------------------------------------------------------
  spawnTracer(from: THREE.Vector3, to: THREE.Vector3, speed = 400) {
    if (this.bullets.length >= MAX_BULLETS) return
    const dir = to.clone().sub(from)
    const dist = dir.length()
    if (dist < 1) return
    // v260 «БАЛЛИСТИКА»: скорость трассера = bulletSpeed оружия
    // (АКМ 700 м/с, М16 900, дробовик 320) — раньше всегда 400:
    // винтовочные пули летели «лениво» наравне с пистолетными
    dir.divideScalar(dist)
    const streak = Math.min(10, dist * 0.5)
    // v292 ОПТ: пул трассеров — new Mesh на каждый выстрел (очередь
    // бота = 3-8 мешей в мусорку за очередь) → переиспользуем
    // скрытые меши пула, до 40 одновременных трассеров хватает всем
    let mesh = this.tracerPool.pop()
    if (!mesh) { mesh = new THREE.Mesh(this.bulletGeo, this.bulletMat); this.scene.add(mesh) }
    mesh.visible = true
    mesh.scale.set(1, streak, 1)
    mesh.quaternion.setFromUnitVectors(_upVec, dir)
    mesh.position.copy(from).addScaledVector(dir, streak / 2)
    this.bullets.push({
      mesh, dir,
      speed: Math.max(60, speed),
      remain: dist - streak / 2,
    })
  }

  // ------------------------------------------------------------
  // Попадание: декаль + пыль/искры
  // ------------------------------------------------------------
  impact(point: THREE.Vector3, normal: THREE.Vector3, kind: 'wall' | 'ground' | 'metal') {
    // декаль (кроме металла машин — они уезжают)
    // v14 БАГФИКС «следы пропадают»: при 56 деках новые попадания
    // вообще не оставляли следов до истечения старых (22 с) —
    // в затяжной перестрелке следов не было. Теперь FIFO:
    // вытесняем самый старый
    if (kind !== 'metal') {
      while (this.decals.length >= MAX_DECALS) {
        const old = this.decals.shift()!
        this.scene.remove(old.mesh)
        old.mat.dispose()
      }
      const mat = new THREE.MeshBasicMaterial({
        map: getDecalTexture(), transparent: true, opacity: 0.85,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
      })
      const mesh = new THREE.Mesh(this.decalGeo, mat)
      mesh.position.copy(point).addScaledVector(normal, 0.025)
      mesh.lookAt(point.clone().add(normal))
      mesh.rotation.z = Math.random() * Math.PI * 2
      const s = 0.8 + Math.random() * 0.5
      mesh.scale.set(s, s, 1)
      this.scene.add(mesh)
      this.decals.push({ mesh, life: 22, mat })
    }
    // пыль
    const dustCol = kind === 'metal' ? 0xd8b840 : kind === 'ground' ? 0x8a7a5c : 0x9a9088
    this.puff(point, normal, dustCol, kind === 'metal' ? 4 : 3, 1.6)
  }

  // маленькое облачко частиц-спрайтов
  puff(at: THREE.Vector3, normal: THREE.Vector3, color: number, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const mat = this.smokeMatProto.clone()
      mat.color = new THREE.Color(color)
      mat.opacity = 0.4
      const sprite = new THREE.Sprite(mat)
      sprite.position.copy(at)
      sprite.scale.setScalar(0.3 + Math.random() * 0.25)
      const vel = normal.clone().multiplyScalar(speed * (0.5 + Math.random() * 0.5))
      vel.x += (Math.random() - 0.5) * speed
      vel.y += Math.random() * speed * 0.6
      vel.z += (Math.random() - 0.5) * speed
      this.scene.add(sprite)
      this.pushSmoke({ sprite, vel, life: 0.5 + Math.random() * 0.3, maxLife: 0.8, grow: 1.6, baseOp: 0.4 })
    }
  }

  /** v59 БАГФИКС «дымы без крышки»: массив smokes рос БЕЗ предела
  *  (у декалей/пуль/трассеров лимиты есть) — красный барраж + ЛМГ-бой
  *  оставляли сотни спрайтов с КЛОНАМИ материалов (сотни draw
  *  calls). Лимит 80 с FIFO-вытеснением старейших — как декали */
  private pushSmoke(s: Smoke) {
    while (this.smokes.length >= 80) {
      const old = this.smokes.shift()!
      this.scene.remove(old.sprite)
      ;(old.sprite.material as THREE.SpriteMaterial).dispose()
    }
    this.smokes.push(s)
  }

  // ------------------------------------------------------------
  // Дымовая граната: плотная завеса ~16 клубов на ~18 сек.
  // Быстро разгорается, держится, затем тает.
  // ------------------------------------------------------------
  smokeCloud(pos: THREE.Vector3) {
    const N = 16
    for (let i = 0; i < N; i++) {
      const mat = this.smokeMatProto.clone()
      mat.color = new THREE.Color(0xc9cdd2)
      mat.opacity = 0
      const sprite = new THREE.Sprite(mat)
      sprite.position.copy(pos).add(new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        0.3 + Math.random() * 2.6,
        (Math.random() - 0.5) * 4,
      ))
      const s0 = 1.4 + Math.random() * 1.2
      sprite.scale.set(s0, s0, 1)
      this.scene.add(sprite)
      this.pushSmoke({
        sprite,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.4,
          0.12 + Math.random() * 0.18,
          (Math.random() - 0.5) * 0.4,
        ),
        life: 15 + Math.random() * 4,
        maxLife: 19,
        grow: 0,
        baseOp: 0.55 + Math.random() * 0.15,
        cloud: true,
        targetScale: 7 + Math.random() * 3.5,
      })
    }
  }

  // ------------------------------------------------------------
  // ОГНЕННАЯ ЗОНА (молотов): ~14 языков пламени ~9 сек,
  // мерцающий свет, выжженное пятно на земле
  // ------------------------------------------------------------
  fireZone(pos: THREE.Vector3, dur: number, radius = 4.2) {
    const N = 14
    for (let i = 0; i < N; i++) {
      const mat = this.smokeMatProto.clone()
      mat.blending = THREE.AdditiveBlending
      mat.color = new THREE.Color(i % 3 === 0 ? 0xffd060 : i % 3 === 1 ? 0xff8a20 : 0xff5510)
      const sprite = new THREE.Sprite(mat)
      const ang = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * radius
      const base = pos.clone().add(new THREE.Vector3(Math.cos(ang) * r, 0.25 + Math.random() * 0.3, Math.sin(ang) * r))
      sprite.position.copy(base)
      const s0 = 0.9 + Math.random() * 1.1
      sprite.scale.set(s0, s0 * 1.5, 1)
      this.scene.add(sprite)
      this.flames.push({ sprite, base, seed: Math.random() * 10, life: dur * (0.85 + Math.random() * 0.3), maxLife: dur, scaleBase: s0 })
    }
    // выжженное пятно
    const smat = new THREE.MeshBasicMaterial({ color: 0x140d08, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    const smesh = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.05, 20), smat)
    smesh.rotation.x = -Math.PI / 2
    smesh.position.copy(pos).add(new THREE.Vector3(0, 0.06, 0))
    this.scene.add(smesh)
    this.scorches.push({ mesh: smesh, mat: smat, life: dur, maxLife: dur })
    // мерцающий свет зоны
    const light = new THREE.PointLight(0xff7a28, 0, radius * 7, 1.7)
    light.position.copy(pos).add(new THREE.Vector3(0, 1.3, 0))
    this.scene.add(light)
    this.fireLights.push({ light, life: dur, maxLife: dur, peak: 46 })
  }

  // ------------------------------------------------------------
  // Вспышка на дуле игрока (импульсный свет)
  // ------------------------------------------------------------
  private muzzleLight: THREE.PointLight | null = null
  private muzzleT = 0
  muzzleFlash(pos: THREE.Vector3, dir: THREE.Vector3) {
    if (!this.muzzleLight) {
      this.muzzleLight = new THREE.PointLight(0xffc86e, 0, 22, 1.8)
      this.scene.add(this.muzzleLight)
    }
    this.muzzleLight.position.copy(pos).addScaledVector(dir, 1.1)
    this.muzzleLight.intensity = 26
    this.muzzleT = 0.06
  }

  // ------------------------------------------------------------
  // Взрыв: кольцо ударной волны + огненный дым + вспышка света
  // ------------------------------------------------------------
  explosion(pos: THREE.Vector3, radius: number) {
    // кольцо
    const mat = this.ringMatProto.clone()
    const mesh = new THREE.Mesh(this.ringGeo, mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.copy(pos).add(new THREE.Vector3(0, 0.25, 0))
    mesh.scale.setScalar(0.5)
    this.scene.add(mesh)
    this.rings.push({ mesh, life: 0.5, maxLife: 0.5, maxScale: radius * 1.9, mat })

    // клубы огня/дыма
    for (let i = 0; i < 10; i++) {
      const mat2 = this.smokeMatProto.clone()
      const hot = i < 5
      mat2.color = new THREE.Color(hot ? 0xff9a33 : 0x3a3835)
      mat2.opacity = hot ? 0.85 : 0.6
      const sprite = new THREE.Sprite(mat2)
      sprite.position.copy(pos).add(new THREE.Vector3(
        (Math.random() - 0.5) * radius * 0.5,
        0.4 + Math.random() * 1.4,
        (Math.random() - 0.5) * radius * 0.5,
      ))
      sprite.scale.setScalar(hot ? 1.6 + Math.random() * 1.2 : 2.2 + Math.random() * 2)
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 3.4,
        2.2 + Math.random() * 3.4,
        (Math.random() - 0.5) * 3.4,
      )
      this.scene.add(sprite)
      this.pushSmoke({
        sprite, vel,
        life: hot ? 0.55 + Math.random() * 0.3 : 1.7 + Math.random() * 0.9,
        maxLife: 2.4,
        grow: hot ? 4 : 2.4,
        baseOp: hot ? 0.85 : 0.6,
      })
    }

    // импульсный свет (пул из 4)
    // v14 БАГФИКС «протухший пул»: при переиспользовании света
    // оставались peak/color/distance/maxLife от ПРОШЛОГО эффекта —
    // «Заря» на взрывном свете была оранжевой и тусклой, взрыв
    // на «заря»-свете — слепяще-белым. Теперь параметры задаются
    // при каждом взятии из пула
    this.flashPulse(pos, 0xffa050, 90, radius * 6, 0.3, 1.6)
  }

  /** Взять свет из пула и задать ему СВЕЖИЕ параметры */
  private flashPulse(pos: THREE.Vector3, color: number, peak: number, distance: number, maxLife: number, upY: number) {
    let fl = this.flashes.find(f => f.life <= 0)
    if (!fl && this.flashes.length < 4) {
      fl = { light: new THREE.PointLight(color, 0, distance, 1.6), life: 0, maxLife, peak }
      this.scene.add(fl.light)
      this.flashes.push(fl)
    }
    if (fl) {
      fl.light.color.setHex(color)
      fl.light.distance = distance
      fl.peak = peak
      fl.maxLife = maxLife
      fl.light.position.copy(pos).add(new THREE.Vector3(0, upY, 0))
      fl.light.intensity = peak
      fl.life = maxLife
    }
  }

  // ------------------------------------------------------------
  // v13 «ЗАРЯ»: светошумовая — белая сфера-вспышка + мощный свет
  // ------------------------------------------------------------
  flashBang(pos: THREE.Vector3) {
    // ядро вспышки: белый спрайт, резко раздувается и тает
    const mat = this.smokeMatProto.clone()
    mat.color = new THREE.Color(0xffffff)
    mat.blending = THREE.AdditiveBlending
    mat.opacity = 1
    const sprite = new THREE.Sprite(mat)
    sprite.position.copy(pos).add(new THREE.Vector3(0, 0.9, 0))
    sprite.scale.setScalar(0.8)
    this.scene.add(sprite)
    this.bangOrbs.push({ sprite, life: 0.42, maxLife: 0.42 })
    // ослепляющий свет на 0.4 с (пул общий с взрывами — параметры
    // задаются при каждом взятии, v14)
    this.flashPulse(pos, 0xffffff, 200, 90, 0.42, 1.4)
  }

  // ------------------------------------------------------------
  update(dt: number) {
    // v63: цифры урона — всплывают и тают
    for (let i = this.dmgNums.length - 1; i >= 0; i--) {
      const n = this.dmgNums[i]
      n.life -= dt
      n.sprite.position.y += n.vy * dt
      const m = n.sprite.material as THREE.SpriteMaterial
      m.opacity = Math.max(0, n.life / n.maxLife)
      // лёгкий «подъём-подкрутка» масштаба в первой трети
      const grow = n.life > n.maxLife * 0.66 ? 1 + (1 - (n.life - n.maxLife * 0.66) / (n.maxLife * 0.34)) * 0.18 : 1
      n.sprite.scale.set(1.15 * grow, 0.69 * grow, 1)
      if (n.life <= 0) {
        this.scene.remove(n.sprite)
        m.dispose()
        this.dmgNums.splice(i, 1)
      }
    }

    // трассеры
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]
      const step = Math.min(b.speed * dt, b.remain)
      b.mesh.position.addScaledVector(b.dir, step)
      b.remain -= step
      if (b.remain <= 0) {
        // v292 ОПТ: трассер в пул (не remove из сцены — это дёргает
        // граф; просто прячем, следующий выстрел переиспользует)
        b.mesh.visible = false
        this.tracerPool.push(b.mesh)
        this.bullets.splice(i, 1)
      }
    }

    // декали — медленное исчезновение
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i]
      d.life -= dt
      if (d.life < 5) d.mat.opacity = Math.max(0, d.life / 5) * 0.85
      if (d.life <= 0) {
        this.scene.remove(d.mesh)
        d.mat.dispose()
        this.decals.splice(i, 1)
      }
    }

    // дым
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i]
      s.life -= dt
      if (s.cloud) {
        // дымовая граната: клуб дорастает до предела и держится
        if (s.targetScale !== undefined) {
          const k = Math.min(1, dt * 0.45)
          s.sprite.scale.x += (s.targetScale - s.sprite.scale.x) * k
          s.sprite.scale.y += (s.targetScale - s.sprite.scale.y) * k
        }
        s.sprite.position.addScaledVector(s.vel, dt)
        const age = s.maxLife - s.life
        const fadeIn = Math.min(1, age / 1.4)
        const fadeOut = Math.min(1, s.life / 4)
        ;(s.sprite.material as THREE.SpriteMaterial).opacity = Math.min(fadeIn, fadeOut) * s.baseOp
      } else {
        s.vel.y += 1.2 * dt // клубы всплывают
        s.vel.multiplyScalar(1 - Math.min(1, dt * 1.1))
        s.sprite.position.addScaledVector(s.vel, dt)
        // v14 БАГФИКС «дым-гигант»: рост был ЭКСПОНЕНЦИАЛЬНЫМ
        // (умножение каждый кадр = e^(grow·life), до 512×) — клубы
        // взрыва раздувались до сотен метров. Теперь линейный
        // прирост (м/с): клуб взрыва дорастает до ~5-9 м — как задумано
        s.sprite.scale.x += s.grow * dt
        s.sprite.scale.y += s.grow * dt
        const t = Math.max(0, s.life / s.maxLife)
        ;(s.sprite.material as THREE.SpriteMaterial).opacity = t * s.baseOp
      }
      if (s.life <= 0) {
        this.scene.remove(s.sprite)
        ;(s.sprite.material as THREE.SpriteMaterial).dispose()
        this.smokes.splice(i, 1)
      }
    }

    // кольца взрыва
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]
      r.life -= dt
      const t = 1 - r.life / r.maxLife
      r.mesh.scale.setScalar(0.5 + t * r.maxScale)
      r.mat.opacity = 0.55 * (1 - t) ** 1.5
      if (r.life <= 0) {
        this.scene.remove(r.mesh)
        r.mat.dispose()
        this.rings.splice(i, 1)
      }
    }

    // v13: сферы вспышки «ЗАРЯ»
    for (let i = this.bangOrbs.length - 1; i >= 0; i--) {
      const o = this.bangOrbs[i]
      o.life -= dt
      const t = Math.max(0, o.life / o.maxLife)
      ;(o.sprite.material as THREE.SpriteMaterial).opacity = Math.min(1, t * 1.6)
      const s = 0.8 + (1 - t) * 9
      o.sprite.scale.set(s, s, 1)
      if (o.life <= 0) {
        this.scene.remove(o.sprite)
        ;(o.sprite.material as THREE.SpriteMaterial).dispose()
        this.bangOrbs.splice(i, 1)
      }
    }

    // импульсные источники
    for (const f of this.flashes) {
      if (f.life > 0) {
        f.life -= dt
        f.light.intensity = Math.max(0, f.life / f.maxLife) * f.peak
      }
    }
    if (this.muzzleLight && this.muzzleT > 0) {
      this.muzzleT -= dt
      this.muzzleLight.intensity = Math.max(0, this.muzzleT / 0.06) * 26
      if (this.muzzleT <= 0) this.muzzleLight.intensity = 0
    }

    // пламя огненных зон
    const now = performance.now() * 0.001
    for (let i = this.flames.length - 1; i >= 0; i--) {
      const f = this.flames[i]
      f.life -= dt
      const flick = 0.72 + 0.28 * Math.sin(now * (6 + f.seed * 0.7) + f.seed * 3)
      const age = f.maxLife - f.life
      const fadeIn = Math.min(1, age / 0.35)
      const fadeOut = Math.min(1, f.life / 1.4)
      const k = fadeIn * fadeOut * flick
      ;(f.sprite.material as THREE.SpriteMaterial).opacity = 0.8 * k
      const s = f.scaleBase * (0.85 + 0.3 * flick)
      f.sprite.scale.set(s, s * 1.6, 1)
      f.sprite.position.y = f.base.y + 0.1 * Math.sin(now * 3 + f.seed)
      if (f.life <= 0) {
        this.scene.remove(f.sprite)
        ;(f.sprite.material as THREE.SpriteMaterial).dispose()
        this.flames.splice(i, 1)
      }
    }
    // мерцающие огни
    for (let i = this.fireLights.length - 1; i >= 0; i--) {
      const fl = this.fireLights[i]
      fl.life -= dt
      if (fl.life <= 0) {
        this.scene.remove(fl.light)
        this.fireLights.splice(i, 1)
        continue
      }
      const flick = 0.7 + 0.3 * Math.sin(now * 11 + i * 2.7) * Math.sin(now * 5.3 + i)
      const fade = Math.min(1, fl.life / 1.5) * Math.min(1, (fl.maxLife - fl.life) / 0.3)
      fl.light.intensity = fl.peak * flick * fade
    }
    // выжженные пятна тают
    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const sc = this.scorches[i]
      sc.life -= dt
      if (sc.life < 3) sc.mat.opacity = Math.max(0, sc.life / 3) * 0.62
      if (sc.life <= 0) {
        this.scene.remove(sc.mesh)
        sc.mat.dispose()
        sc.mesh.geometry.dispose()
        this.scorches.splice(i, 1)
      }
    }
  }

  dispose() {
    for (const b of this.bullets) this.scene.remove(b.mesh)
    for (const d of this.decals) { this.scene.remove(d.mesh); d.mat.dispose() }
    for (const n of this.dmgNums) { this.scene.remove(n.sprite); (n.sprite.material as THREE.SpriteMaterial).dispose() }
    this.dmgTexCache.forEach(t => t.dispose())
    this.dmgTexCache.clear()
    for (const s of this.smokes) { this.scene.remove(s.sprite); (s.sprite.material as THREE.SpriteMaterial).dispose() }
    for (const r of this.rings) { this.scene.remove(r.mesh); r.mat.dispose() }
    for (const f of this.flashes) this.scene.remove(f.light)
    for (const f of this.flames) { this.scene.remove(f.sprite); (f.sprite.material as THREE.SpriteMaterial).dispose() }
    for (const f of this.fireLights) this.scene.remove(f.light)
    for (const s of this.scorches) { this.scene.remove(s.mesh); s.mat.dispose(); s.mesh.geometry.dispose() }
    for (const o of this.bangOrbs) { this.scene.remove(o.sprite); (o.sprite.material as THREE.SpriteMaterial).dispose() }
    if (this.muzzleLight) this.scene.remove(this.muzzleLight)
    this.bullets.length = 0
    this.decals.length = 0
    this.smokes.length = 0
    this.rings.length = 0
    this.flashes.length = 0
    this.flames.length = 0
    this.fireLights.length = 0
    this.scorches.length = 0
    this.bangOrbs.length = 0
    this.bulletGeo.dispose()
    this.bulletMat.dispose()
    this.decalGeo.dispose()
    this.ringGeo.dispose()
    this.ringMatProto.dispose()
    this.smokeMatProto.dispose()
  }
}
