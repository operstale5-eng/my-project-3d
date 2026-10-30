// ============================================================
// Погода: дождь (штрихи-LineSegments в коробке вокруг камеры)
// + редкие вспышки молний. Один draw call, без аллокаций в кадре.
// Дождь выпадает примерно в трети матчей — атмосфера + вариативность.
// ============================================================

import * as THREE from 'three'

export class WeatherSystem {
  active: boolean

  private mesh: THREE.LineSegments | null = null
  private geo: THREE.BufferGeometry | null = null
  private positions: Float32Array | null = null
  private count = 0
  private vel = 26        // скорость падения, м/с
  private wind = 5        // снос по ветру, м/с
  private boltT = 0       // таймер до следующей молнии
  private flashT = 0      // сколько ещё держится вспышка
  onThunder?: (dist: number) => void

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra', rand: () => number) {
    this.active = rand() < 0.35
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

    // молнии: вспышка + гром (со задержкой, как в жизни)
    let flash = 0
    this.boltT -= dt
    if (this.boltT <= 0) {
      this.boltT = 14 + Math.random() * 24
      this.flashT = 0.22
      const dist = 150 + Math.random() * 600
      this.onThunder?.(dist)
    }
    if (this.flashT > 0) {
      this.flashT -= dt
      flash = Math.max(0, Math.sin((0.22 - Math.max(0, this.flashT)) / 0.22 * Math.PI))
    }
    return { flash }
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
  }
}
