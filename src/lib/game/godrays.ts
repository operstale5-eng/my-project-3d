// ============================================================
// v200 «ЛУЧИ СКВОЗЬ КРОНУ» — атмосферные световые шахты в лесу
// ============================================================
// Репорт юзера: «световые лучи сквозь крону в лесу вот это мне
// нравится». Реализация — объёмные КОНУСЫ света (классические
// «god ray shafts»): полупрозрачные AdditiveBlending-конусы
// высотой ~30 м, наклонённые по солнцу, стоят в ГУСТЫХ лесных
// ячейках (по NATURE_SPOTS-плотности). Постпроцессинг-годилы
// (radial blur от солнца) отклонены: на swiftshader/мобилках
// это −20 fps, а конусы почти бесплатны (1 draw call на ячейку,
// InstancedMesh). Появление — плавное: шахты видны только когда
// игрок СМОТРИТ примерно в сторону солнца (dot>0.35) и не ночью.
import * as THREE from 'three'
import { SUN_DIR } from './world'

export interface GodrayOptions { quality: 'low' | 'high' | 'ultra' }

interface Shaft { x: number; z: number; phase: number }

export class ForestGodrays {
  group = new THREE.Group()
  private mat: THREE.MeshBasicMaterial | null = null
  private mesh: THREE.InstancedMesh | null = null
  private shafts: Shaft[] = []
  private time = 0
  private sunWorld = new THREE.Vector3()
  private enabled = true
  /** видимая сейчас доля прозрачности (плавный вход/выход) */
  private fade = 0

  /** собрать шахты по плотности лесных точек */
  build(spots: { x: number; z: number }[], opts: GodrayOptions) {
    this.dispose()
    const budget = opts.quality === 'low' ? 40 : opts.quality === 'high' ? 90 : 140
    if (!spots.length) return
    // счётчик точек по ячейкам 160 м — ячейки с ≥6 деревьями = «густой лес»
    const cell = 160
    const counts = new Map<string, { n: number; cx: number; cz: number }>()
    for (const sp of spots) {
      const cx = Math.floor(sp.x / cell) * cell + cell / 2
      const cz = Math.floor(sp.z / cell) * cell + cell / 2
      const key = `${cx}:${cz}`
      const e = counts.get(key) ?? { n: 0, cx, cz }
      e.n++
      counts.set(key, e)
    }
    const dense = [...counts.values()].filter(c => c.n >= 6)
      .sort((a, b) => b.n - a.n)
      .slice(0, budget)
    if (!dense.length) return
    // геометрия: узкий конус (радиус низа 2.2, верх 5.5, высота 30)
    // открытый сверху/снизу — снизу под кроной, сверху в кроне
    const geo = new THREE.CylinderGeometry(2.2, 5.5, 30, 10, 1, true)
    // вершины в мировых осях: конус наклоняется МАТРИЦЕЙ инстанса
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xffe8b0,           // тёплый солнечный
      transparent: true,
      opacity: 0.05,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,                // туман не глушит свечение
    })
    this.mesh = new THREE.InstancedMesh(geo, this.mat, dense.length)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    this.shafts = dense.map(c => ({
      x: c.cx + (Math.random() - 0.5) * cell * 0.6,
      z: c.cz + (Math.random() - 0.5) * cell * 0.6,
      phase: Math.random() * Math.PI * 2,
    }))
    // изначально нулевой масштаб (fade-in)
    const m = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)
    for (let i = 0; i < this.shafts.length; i++) this.mesh.setMatrixAt(i, m)
    this.group.add(this.mesh)
    this.sunWorld.copy(SUN_DIR).normalize()
    return this
  }

  /** каждый кадр: наклон по солнцу, лёгкое дыхание, fade по взгляду */
  update(dt: number, camPos: THREE.Vector3, camDir: THREE.Vector3, isNight: boolean) {
    if (!this.mesh || !this.shafts.length) return
    this.time += dt
    // направление НА солнце (SUN_DIR — от сцены К солнцу)
    const toSun = this.sunWorld
    const look = camDir.dot(toSun)
    // смотрим в солнце (0.35+) и не ночь → показываем
    const want = (!isNight && look > 0.35 && this.enabled) ? 1 : 0
    this.fade += (want - this.fade) * Math.min(1, dt * 2.2)
    if (this.fade < 0.01) {
      this.mesh.visible = false
      return
    }
    this.mesh.visible = true
    // обновляем инстансы: наклон шахты = направление лучей солнца
    // шахта — цилиндр по Y; наклоняем так, чтобы ось смотрела
    // вдоль toSun (крону пробивает сверху вниз)
    const up = new THREE.Vector3(0, 1, 0)
    const dir = toSun.clone().negate() // вниз по лучу
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize())
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    const m = new THREE.Matrix4()
    for (let i = 0; i < this.shafts.length; i++) {
      const s = this.shafts[i]
      // дыхание: прозрачность не трогаем (общая), лёгкое покачивание масштаба
      const breath = 1 + Math.sin(this.time * 0.35 + s.phase) * 0.12
      // шахта «висит»: центр на высоте крон (~14 м над землёй)
      pos.set(s.x, 26, s.z)
      scl.set(0.9 * breath * this.fade, 1, 0.9 * breath * this.fade)
      m.compose(pos, quat, scl)
      this.mesh.setMatrixAt(i, m)
    }
    this.mesh.instanceMatrix.needsUpdate = true
    // прозрачность от близости взгляда к солнцу: в самом центре ярче
    this.mat!.opacity = 0.035 + 0.045 * Math.max(0, look) * this.fade
  }

  setEnabled(v: boolean) { this.enabled = v; if (!v) this.fade = 0 }

  dispose() {
    if (this.mesh) {
      this.mesh.geometry.dispose()
      this.mat?.dispose()
      this.group.remove(this.mesh)
      this.mesh = null; this.mat = null
    }
    this.shafts = []
  }
}
