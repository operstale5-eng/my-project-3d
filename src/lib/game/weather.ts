// ============================================================
// Погода. v76 «ЦИКЛОН»: погода ЖИВЁТ — фронтами.
// Вместо одной брошенной кости «дождь/туман/ясно» на весь матч
// остров получает график ключевых кадров (облачность, дождь,
// гроза, туман 0..1), который плавно разворачивается во времени:
// ясно → пасмурно → морось/ливень → прояснение. Фронты приходят
// и уходят, туман рассеивается, гроза гремит только в грозе.
//
// В БР — 2-3 фронта за матч (период 330 с); в СВОБОДНОМ МИРЕ
// фронтовал rollers бесконечно (период 240 с): погода меняется
// каждые ~4 минуты, как настоящий остров.
//
// Рендер прежний и лёгкий: дождь — ОДИН LineSegments в коробке
// вокруг камеры (интенсивность = доля нарисованных штрихов через
// setDrawRange, без аллокаций), молнии — ленты-каналы v14.
// Модуль детерминирован от rand-зерна матча (для юнит-тестов).
// ============================================================

import * as THREE from 'three'
import { terrainHeight, waterSurfaceAt } from './world'

/** состояние погоды в каналах 0..1 */
export interface WVec {
  cloud: number   // облачность (0 ясный круг → 1 свинцовое небо)
  rain: number    // дождь (морось 0.3 → ливень 1.0)
  storm: number   // гроза (молнии только > 0.55)
  fog: number     // туман (видимость 950 → 250 м)
}

/** детерминированный PRNG (тот же mulberry32, что в world.ts —
 * свой, чтобы weather.ts не тянул 19k строк мира в тесты) */
function mulberry32(a: number) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const sm = (k: number) => k * k * (3 - 2 * k)   // smoothstep 0..1

export class WeatherSystem {
  // текущие значения (обновляются в update; game.ts читает)
  cloudK = 0.15
  rainK = 0
  stormK = 0
  fogK = 0

  /** совместимость v74: «идёт дождь» (HUD/звук/гейты) */
  get active(): boolean { return this.rainK > 0.12 }
  /** совместимость v15: «туман» */
  get foggy(): boolean { return this.fogK > 0.55 }
  /** v76: видимость ИИ — плавно (лёгкая дымка уже мешает);
   * полная = 0.45 (контракт v15 сохранён) */
  get visibilityK(): number { return 1 - 0.55 * this.fogK }
  /** v162 «ПОГОДА-ФИЗИКА»: сцепление с дорогой (1 = сухо). Дождь
   *  смачивает асфальт: сцепление падает до 0.62 в ливень (тормозной
   *  путь длиннее, занос легче сорвать) — как в реале */
  get gripK(): number { return 1 - 0.38 * this.rainK }

  private mode: 'br' | 'free'
  private period: number      // длина одного фронта, с
  private seed: number
  private mesh: THREE.LineSegments | null = null
  private geo: THREE.BufferGeometry | null = null
  private positions: Float32Array | null = null
  private count = 0
  private vel = 26        // скорость падения, м/с
  private wind = 5        // снос по ветру, м/с (живой — с порывами)
  private boltT = 0       // таймер до следующей молнии
  private flashT = 0      // сколько ещё держится вспышка
  // v14 «ГРОЗА»: видимый болт — ЛЕНТА-канал (к ядру и свечению)
  // + ветвь. Лента развёрнута к камере — видна с любой точки
  private boltCore: THREE.Mesh | null = null
  private boltGlow: THREE.Mesh | null = null
  private boltBranch: THREE.Line | null = null
  private boltTTL = 0
  private boltPts: THREE.Vector3[] = []
  onThunder?: (dist: number) => void

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra',
    rand: () => number, mode: 'br' | 'free' = 'br') {
    this.mode = mode
    this.period = mode === 'free' ? 240 : 330
    this.seed = Math.floor(rand() * 2 ** 31) || 12345

    // v76: сетку дождя создаём ВСЕГДА — фронт может прийти и
    // на 300-й секунде (раньше в «ясных» матчах меша не было и
    // дождь не смог бы начаться). Интенсивность — drawRange.
    this.count = quality === 'low' ? 240 : quality === 'high' ? 420 : 640
    const pos = new Float32Array(this.count * 6)
    for (let i = 0; i < this.count; i++) {
      const x = (Math.random() - 0.5) * 70
      const y = Math.random() * 34
      const z = (Math.random() - 0.5) * 70
      const len = 0.55 + Math.random() * 0.35
      pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z
      pos[i * 6 + 3] = x + this.wind * 0.022
      pos[i * 6 + 4] = y - len
      pos[i * 6 + 5] = z
    }
    this.positions = pos
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const mat = new THREE.LineBasicMaterial({
      color: 0xaebfcc, transparent: true, opacity: 0.34, fog: false,
    })
    this.mesh = new THREE.LineSegments(this.geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.visible = false        // включается первым дождём
    scene.add(this.mesh)
    this.boltT = 10 + Math.random() * 14

    // v14 «ГРОЗА»: болт — пара лент (ядро + свечение) и ветвь.
    // Геометрия — 16 точек × 2 края (заполняется при ударе)
    const mkRibbon = (color: number, opacity: number, additive: boolean) => {
      const g2 = new THREE.BufferGeometry()
      g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 2 * 3), 3))
      const idx: number[] = []
      for (let i = 0; i < 15; i++) {
        const a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1
        idx.push(a, b, c, b, d, c)
      }
      g2.setIndex(idx)
      const m2 = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, fog: false, side: THREE.DoubleSide,
        depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
      const mesh = new THREE.Mesh(g2, m2)
      mesh.frustumCulled = false
      mesh.visible = false
      scene.add(mesh)
      return mesh
    }
    this.boltCore = mkRibbon(0xf4f8ff, 0.92, false)
    this.boltGlow = mkRibbon(0x9fc0ff, 0.35, true)
    const branchGeo = new THREE.BufferGeometry()
    branchGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 3), 3))
    this.boltBranch = new THREE.Line(branchGeo, new THREE.LineBasicMaterial({ color: 0xd7e4ff, transparent: true, opacity: 0.7, fog: false }))
    this.boltBranch.frustumCulled = false
    this.boltBranch.visible = false
    scene.add(this.boltBranch)
    for (let i = 0; i < 16; i++) this.boltPts.push(new THREE.Vector3())
  }

  /** v76: цель фронта №i (i = −1 — стартовое состояние матча).
   * Коррелировано по-настоящему: гроза без ливня не бывает,
   * туман — под низкая облачность без дождя, как на острове */
  private target(i: number): WVec {
    const r = mulberry32((this.seed + Math.max(0, i + 1) * 7919) | 0)
    const roll = r()
    if (roll < 0.40) {          // ясный фронт
      return { cloud: 0.08 + r() * 0.22, rain: 0, storm: 0, fog: 0 }
    }
    if (roll < 0.58) {          // пасмурный фронт
      return { cloud: 0.55 + r() * 0.3, rain: 0, storm: 0, fog: 0.04 * r() }
    }
    if (roll < 0.80) {          // дождливый фронт
      return { cloud: 0.7 + r() * 0.25, rain: 0.35 + r() * 0.5, storm: 0, fog: 0.05 * r() }
    }
    if (roll < 0.88) {          // ГРОЗА
      return { cloud: 0.95 + r() * 0.05, rain: 0.8 + r() * 0.2, storm: 0.7 + r() * 0.3, fog: 0.1 * r() }
    }
    // туманный фронт (утренняя дымка с моря)
    return { cloud: 0.15 + r() * 0.2, rain: 0, storm: 0, fog: 0.75 + r() * 0.25 }
  }

  /** v76: состояние погоды в момент t (сек матча). Блок i —
   * переход от фронта (i−1) к фронту i за период: конец блока
   * стыкуется с началом следующего БЕЗ шва (обе точки — target(i)).
   * Первый блок разгоняется в 1.6 раза быстрее — стартовое
   * состояние («что было за дверью») успевает смениться к прыжку */
  stateAt(t: number): WVec {
    const i = Math.max(0, Math.floor(t / this.period))
    const frac = (t - i * this.period) / this.period
    const a = this.target(i - 1)
    const b = this.target(i)
    const k = sm(Math.min(1, i === 0 ? frac * 1.6 : frac))
    return {
      cloud: a.cloud + (b.cloud - a.cloud) * k,
      rain: a.rain + (b.rain - a.rain) * k,
      storm: a.storm + (b.storm - a.storm) * k,
      fog: a.fog + (b.fog - a.fog) * k,
    }
  }

  /** v76: погода словами — для HUD */
  label(): string {
    if (this.fogK > 0.6) return 'ТУМАН'
    if (this.stormK > 0.55) return 'ГРОЗА'
    if (this.rainK > 0.65) return 'ЛИВЕНЬ'
    if (this.rainK > 0.12) return 'ДОЖДЬ'
    if (this.cloudK > 0.62) return 'ПАСМУРНО'
    if (this.cloudK > 0.32) return 'ОБЛАЧНО'
    return 'ЯСНО'
  }

  /** Обновление: дождь следует за камерой; интенсивность фронтов;
   * возвращает силу вспышки молнии 0..1 + каналы погоды */
  update(dt: number, cameraPos: THREE.Vector3, t: number): {
    flash: number; cloud: number; rain: number; storm: number; fog: number
  } {
    const s = this.stateAt(t)
    this.cloudK = s.cloud
    this.rainK = s.rain
    this.stormK = s.storm
    this.fogK = s.fog

    const raining = this.rainK > 0.02
    if (this.mesh && this.geo && this.positions) {
      this.mesh.visible = raining
      if (raining) {
        // ветер живёт: бриз + порывы, сильнее в дождь/грозу
        this.wind = (2.5 + 6.5 * this.rainK + 3 * this.stormK)
          * (0.8 + 0.25 * Math.sin(t * 0.31) + 0.12 * Math.sin(t * 1.7))
        const fall = this.vel * (0.85 + 0.3 * this.rainK) * dt
        const drift = this.wind * dt
        // все капли падают всегда (чтобы усиление дождя не
        // «выпрыгивало» из воздуха) — рисуется только доля
        for (let i = 0; i < this.count; i++) {
          const i6 = i * 6
          this.positions[i6 + 1] -= fall
          this.positions[i6 + 4] -= fall
          this.positions[i6] += drift
          this.positions[i6 + 3] += drift
          if (this.positions[i6 + 4] < -4) {
            const x = (Math.random() - 0.5) * 70
            const z = (Math.random() - 0.5) * 70
            const y = 30 + Math.random() * 8
            const len = 0.55 + Math.random() * 0.35
            this.positions[i6] = x; this.positions[i6 + 1] = y; this.positions[i6 + 2] = z
            this.positions[i6 + 3] = x + this.wind * 0.022
            this.positions[i6 + 4] = y - len
            this.positions[i6 + 5] = z
          }
        }
        this.geo.attributes.position.needsUpdate = true
        this.mesh.position.copy(cameraPos)
        // v76: интенсивность = сколько штрихов рисуем (drawRange
        // — ноль аллокаций) + плотнее цвет в ливень
        const activeN = Math.round(this.count * Math.min(1, this.rainK * 1.15))
        this.geo.setDrawRange(0, activeN * 2)
        const mat = this.mesh.material as THREE.LineBasicMaterial
        mat.opacity = 0.34 * (0.25 + 0.75 * Math.min(1, this.rainK))
      }
    }

    // молнии: только в ГРОЗЕ (stormK > 0.55), чаще при пике;
    // вспышка + видимый болт + гром (с задержкой, как в жизни)
    let flash = 0
    if (this.stormK > 0.55) {
      this.boltT -= dt
      if (this.boltT <= 0) {
        this.boltT = (14 + Math.random() * 24) * (1.25 - 0.55 * this.stormK)
        this.flashT = 0.22
        const dist = 150 + Math.random() * 600
        this.spawnBolt(cameraPos, dist)
        this.onThunder?.(dist)
      }
    } else {
      // фронт ушёл — следующая гроза начинается «с нуля»
      this.boltT = Math.max(this.boltT, 8)
    }
    if (this.flashT > 0) {
      this.flashT -= dt
      flash = Math.max(0, Math.sin((0.22 - Math.max(0, this.flashT)) / 0.22 * Math.PI))
    }
    // v14: болт живёт ~0.26 с и мерцает (двойная вспышка, как настоящий)
    if (this.boltTTL > 0 && this.boltCore && this.boltGlow && this.boltBranch) {
      this.boltTTL -= dt
      const k = Math.max(0, this.boltTTL / 0.26)
      const flicker = k > 0.55 ? 1 : k > 0.42 ? 0.12 : k > 0.2 ? 0.85 : Math.max(0, k / 0.2)
      ;(this.boltCore.material as THREE.MeshBasicMaterial).opacity = 0.92 * flicker
      ;(this.boltGlow.material as THREE.MeshBasicMaterial).opacity = 0.35 * flicker
      ;(this.boltBranch.material as THREE.LineBasicMaterial).opacity = 0.7 * flicker
      if (this.boltTTL <= 0) {
        this.boltCore.visible = false
        this.boltGlow.visible = false
        this.boltBranch.visible = false
      }
    }
    return { flash, cloud: this.cloudK, rain: this.rainK, storm: this.stormK, fog: this.fogK }
  }

  /** v14 «ГРОЗА»: ломаный канал от неба до земли + ветвь.
   * Точка удара — на реальной дистанции молнии от камеры
   * (гром теперь приходит с честной задержкой dist/343 c).
   * Канал — ЛЕНТА, развёрнутая к камере: ядро ~1.2 м + свечение ~3.5 м */
  private spawnBolt(cameraPos: THREE.Vector3, dist: number) {
    if (!this.boltCore || !this.boltGlow || !this.boltBranch) return
    const ang = Math.random() * Math.PI * 2
    const gx = cameraPos.x + Math.cos(ang) * dist
    const gz = cameraPos.z + Math.sin(ang) * dist
    const topY = 185
    // v56: низ канала — над МЕСТНОЙ поверхностью (море 0 / «ТИХОЕ»
    // 6.5): раньше max(террен,0) клал болт «в воду» озера на 4 м
    const botY = Math.max(waterSurfaceAt(gx, gz) ?? terrainHeight(gx, gz), 0) + 2
    // канал: 16 точек, дрожь сильнее в середине
    for (let i = 0; i < 16; i++) {
      const t = i / 15
      const sway = (1 - Math.abs(t - 0.5) * 2) * 13
      this.boltPts[i]!.set(
        gx + (Math.random() - 0.5) * sway,
        topY + (botY - topY) * t,
        gz + (Math.random() - 0.5) * sway)
    }
    // лента развёрнута к камере: перпендикуляр к лучу камера→удар
    const toCam = new THREE.Vector3(cameraPos.x - gx, 0, cameraPos.z - gz).normalize()
    const perp = new THREE.Vector3(-toCam.z, 0, toCam.x)
    const fillRibbon = (mesh: THREE.Mesh, halfW: number) => {
      const attr = mesh.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < 16; i++) {
        const p = this.boltPts[i]!
        attr.setXYZ(i * 2, p.x + perp.x * halfW, p.y, p.z + perp.z * halfW)
        attr.setXYZ(i * 2 + 1, p.x - perp.x * halfW, p.y, p.z - perp.z * halfW)
      }
      attr.needsUpdate = true
      mesh.geometry.computeBoundingSphere()
      mesh.visible = true
    }
    // ядро 0.6 м полуширины + свечение 1.8 м (аддитивное)
    fillRibbon(this.boltCore, 0.6)
    fillRibbon(this.boltGlow, 1.8)
    // ветвь от середины канала вниз-вбок
    const bp = this.boltBranch.geometry.attributes.position as THREE.BufferAttribute
    const mid = this.boltPts[8]!
    const dirX = (Math.random() - 0.5) * 46
    const dirZ = (Math.random() - 0.5) * 46
    for (let i = 0; i < 6; i++) {
      const t = i / 5
      bp.setXYZ(i,
        mid.x + dirX * t + (Math.random() - 0.5) * 7,
        mid.y - (mid.y - botY) * 0.55 * t,
        mid.z + dirZ * t + (Math.random() - 0.5) * 7)
    }
    bp.needsUpdate = true
    this.boltBranch.geometry.computeBoundingSphere()
    this.boltBranch.visible = true
    this.boltTTL = 0.26
  }

  dispose(scene: THREE.Scene) {
    if (this.mesh) {
      scene.remove(this.mesh)
      this.geo?.dispose()
      ;(this.mesh.material as THREE.Material).dispose()
      this.mesh = null
      this.geo = null
      this.positions = null
    }
    for (const m of [this.boltCore, this.boltGlow]) {
      if (!m) continue
      scene.remove(m)
      m.geometry.dispose()
      ;(m.material as THREE.Material).dispose()
    }
    this.boltCore = null
    this.boltGlow = null
    if (this.boltBranch) {
      scene.remove(this.boltBranch)
      this.boltBranch.geometry.dispose()
      ;(this.boltBranch.material as THREE.Material).dispose()
      this.boltBranch = null
    }
  }
}
