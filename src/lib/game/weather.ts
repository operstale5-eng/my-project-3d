// ============================================================
// Погода: дождь (штрихи-LineSegments в коробке вокруг камеры)
// + редкие вспышки молний. Один draw call, без аллокаций в кадре.
// Дождь выпадает примерно в трети матчей — атмосфера + вариативность.
// v15 «ШТУРМ»: + ТУМАН (~1 матч из 5) — молочная дымка, снайперский
// матч превращается в игру на подступах.
// ============================================================

import * as THREE from 'three'
import { terrainHeight, waterSurfaceAt } from './world'

export class WeatherSystem {
  active: boolean
  /** v15: туман — отдельный режим (взаимоисключающ с дождём) */
  foggy = false
  /** v15: множитель видимости для ИИ (в тумане — 0.45) */
  get visibilityK(): number { return this.foggy ? 0.45 : 1 }

  private mesh: THREE.LineSegments | null = null
  private geo: THREE.BufferGeometry | null = null
  private positions: Float32Array | null = null
  private count = 0
  private vel = 26        // скорость падения, м/с
  private wind = 5        // снос по ветру, м/с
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

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra', rand: () => number) {
    // v15: расклад погоды — 32% дождь, 18% туман, 50% ясно
    const roll = rand()
    this.active = roll < 0.32
    this.foggy = !this.active && roll < 0.5
    if (!this.active) return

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

  /** Обновление: дождь следует за камерой; возвращает силу вспышки молнии 0..1 */
  update(dt: number, cameraPos: THREE.Vector3): { flash: number } {
    if (!this.active || !this.positions || !this.mesh || !this.geo) return { flash: 0 }

    const fall = this.vel * dt
    const drift = this.wind * dt
    for (let i = 0; i < this.count; i++) {
      const i6 = i * 6
      this.positions[i6 + 1] -= fall
      this.positions[i6 + 4] -= fall
      this.positions[i6] += drift
      this.positions[i6 + 3] += drift
      if (this.positions[i6 + 4] < -4) {
        // упавшая капля «рождается» сверху в случайной точке коробки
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

    // молнии: вспышка + видимый болт + гром (со задержкой, как в жизни)
    let flash = 0
    this.boltT -= dt
    if (this.boltT <= 0) {
      this.boltT = 14 + Math.random() * 24
      this.flashT = 0.22
      const dist = 150 + Math.random() * 600
      this.spawnBolt(cameraPos, dist)
      this.onThunder?.(dist)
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
    return { flash }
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
