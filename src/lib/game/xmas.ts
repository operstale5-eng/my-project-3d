// ============================================================
// v244 «НОВОГОДНИЕ ЁЛКИ» — украшение пихт из пака №7.
// Пихты «Realistic fir trees pack» (LOLIPOP, CC-BY-4.0) — голые,
// украшаются здесь: ГИРЛЯНДА-ОГОНЬКИ по спирали (оболочка кроны
// берётся из реальной геометрии модели — natureProfile), ШАРЫ на
// внешних ветках, ЗВЕЗДА на макушке и «СВЕТОВОЕ ПЯТНО» на снегу
// под ёлкой (тёплый отсвет гирлянды — вечером и ночью).
// Всё — ПЯТЬ InstancedMesh на все ёлки острова (огоньки, ореолы,
// шары, звёзды, пятна): сколько бы ёлок ни поставили, draw calls
// не растут. Огоньки мягко переливаются в шейдере (фаза — позиция).
// ============================================================
import * as THREE from 'three'

export type FirKind = 'fir_large' | 'fir_large2' | 'fir_mid' | 'fir_small' | 'fir_ph'

/** [высота исходника, м; запасной радиус кроны у земли, м] — если
 *  профиль из геометрии недоступен */
export const FIR_PROTO: Record<FirKind, [number, number]> = {
  fir_large: [9.293, 2.643],
  fir_large2: [9.229, 2.477],
  fir_mid: [6.592, 2.259],
  fir_small: [1.531, 0.811],
  // v248: ёлка PolyHaven fir_tree_01 (CC0), после simplify 4%:
  // 226К трис, высота исходника 18.94 м, крона у земли ~3.2 м
  fir_ph: [18.94, 3.2],
}

/** схемы гирлянды: тёплая, мультицвет, красно-золотая */
const SCHEMES: [number, number, number][][] = [
  [[1.0, 0.84, 0.5], [1.0, 0.72, 0.25], [1.0, 0.92, 0.65]],
  [[1.0, 0.3, 0.25], [1.0, 0.84, 0.4], [0.35, 1.0, 0.55], [0.4, 0.66, 1.0], [1.0, 0.55, 0.85]],
  [[1.0, 0.24, 0.2], [1.0, 0.78, 0.3], [1.0, 0.24, 0.2], [1.0, 0.88, 0.52]],
]
/** цвета шаров (красный, золото, серебро, синий, зелёный) */
const BALL_COLORS: [number, number, number][] = [
  [0.78, 0.08, 0.1], [1.0, 0.72, 0.2], [0.86, 0.88, 0.92], [0.12, 0.3, 0.75], [0.1, 0.55, 0.3],
]
const GOLD: [number, number, number] = [1.0, 0.78, 0.3]

/** детерминированный «шум» 0..1 от числа */
export const h01 = (n: number): number => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

/** мягкое пятно света (текстура: белый центр → прозрачный край) */
function makePoolTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const g = cv.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)')
  grad.addColorStop(0.7, 'rgba(255,255,255,0.14)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** пятиконечная звезда (плоская, толщина 2 см) — на макушку */
function makeStarGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  const R = 1, r = 0.42
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5
    const rad = i % 2 === 0 ? R : r
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y)
  }
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false })
  geo.translate(0, 0, -0.02)
  return geo
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _c = new THREE.Color()

const HALO_VERT = /* glsl */`
attribute vec3 aPos;
attribute float aSize;
attribute vec3 aCol;
attribute float aPhase;
uniform float uTime;
varying vec3 vCol;
varying vec2 vUv;
varying float vDist;
void main() {
  vCol = aCol * (0.74 + 0.26 * sin(uTime * 2.6 + aPhase));
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
  vDist = -mv.z;
  mv.xy += position.xy * aSize;
  gl_Position = projectionMatrix * mv;
}`
const HALO_FRAG = /* glsl */`
uniform float uK;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vCol;
varying vec2 vUv;
varying float vDist;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = exp(-d * d * 5.0) * (1.0 - smoothstep(0.6, 1.0, d));
  float fog = 1.0 - smoothstep(uFogNear, uFogFar, vDist);
  gl_FragColor = vec4(vCol * a * uK * fog, 1.0);
}`

export class FirDecor {
  private bulbs: number[] = []
  private bulbCol: number[] = []
  private balls: number[] = []
  private ballCol: number[] = []
  private stars: number[] = []
  private pools: number[] = []
  private poolCol: number[] = []
  private haloPos: number[] = []
  private haloSize: number[] = []
  private haloCol: number[] = []
  private haloPhase: number[] = []
  private meshes: THREE.Object3D[] = []
  private mats: THREE.Material[] = []
  private geos: THREE.BufferGeometry[] = []
  private haloMat: THREE.ShaderMaterial | null = null
  private poolMat: THREE.MeshBasicMaterial | null = null
  private t = 0
  private treeN = 0

  constructor(private scene: THREE.Scene) {}

  /** украсить пихту вида kind высотой h (м), стоящую основанием в
   *  (x, y, z) с поворотом ствола yaw; profile — оболочка кроны по
   *  слоям высоты (natureProfile), null — конус по запасному радиусу */
  add(kind: FirKind, x: number, y: number, z: number, h: number, yaw: number, seed: number, profile: number[] | null): void {
    this.treeN++
    const [H0, R0] = FIR_PROTO[kind]
    const s = h / H0
    const cos = Math.cos(yaw), sin = Math.sin(yaw)
    const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      x + (lx * cos + lz * sin) * s, y + ly * s, z + (-lx * sin + lz * cos) * s,
    ]
    const rad = (u: number): number => {
      let r: number
      if (profile && profile.length) {
        const i = Math.min(profile.length - 1, Math.floor(u * profile.length))
        r = profile[i]
        if (r <= 0.02) r = 0.06
      } else {
        r = R0 * Math.pow(1 - u, 0.8)
      }
      return Math.max(0.07, r)
    }
    const scheme = SCHEMES[Math.floor(h01(seed + 0.37) * SCHEMES.length) % SCHEMES.length]
    const turns = h > 7 ? 5 : h > 4 ? 4.5 : h > 2.5 ? 4 : 3
    const th0 = h01(seed + 1.1) * Math.PI * 2
    const u0 = kind === 'fir_small' ? 0.2 : 0.1
    const u1 = 0.93
    const bulbR = kind === 'fir_small' ? 0.03 : 0.042

    // --- гирлянда: спираль по оболочке кроны, лампочка каждые ~0.5 м ---
    const N = 260
    let acc = 0
    let nextStep = 0.42 + h01(seed + 2.2) * 0.14
    let prev: [number, number, number] | null = null
    for (let i = 0; i <= N; i++) {
      const u = u0 + (u1 - u0) * i / N
      const th = th0 + u * turns * Math.PI * 2
      const r = rad(u) * 0.9
      const pt: [number, number, number] = [Math.cos(th) * r, u * H0, Math.sin(th) * r]
      if (prev) {
        acc += Math.hypot(pt[0] - prev[0], pt[1] - prev[1], pt[2] - prev[2]) * s
        if (acc >= nextStep) {
          acc = 0
          nextStep = 0.42 + h01(seed + i) * 0.16
          const w = toWorld(pt[0], pt[1], pt[2])
          const c = scheme[i % scheme.length]
          const k = bulbR * (0.85 + h01(seed + i * 3) * 0.3)
          _m.makeScale(k, k, k)
          _m.setPosition(w[0], w[1], w[2])
          for (let j = 0; j < 16; j++) this.bulbs.push(_m.elements[j])
          this.bulbCol.push(c[0], c[1], c[2])
          this.halo(w, bulbR * 13, c, seed * 7 + i)
        }
      }
      prev = pt
    }

    // --- шары: на внешних ветках, между витками гирлянды ---
    const nb = h > 7 ? 16 : h > 4 ? 12 : h > 2.5 ? 8 : 3
    for (let i = 0; i < nb; i++) {
      const u = 0.14 + 0.72 * (i + 0.5) / nb + (h01(seed + i * 7) - 0.5) * 0.05
      const th = th0 + u * turns * Math.PI * 2 + Math.PI * (i % 2) + 0.6
      const r = rad(u) * 0.97
      const w = toWorld(Math.cos(th) * r, u * H0 - 0.1, Math.sin(th) * r)
      const br = kind === 'fir_small' ? 0.045 : 0.065 + h01(seed + i * 5) * 0.035
      _m.makeScale(br, br, br)
      _m.setPosition(w[0], w[1], w[2])
      for (let j = 0; j < 16; j++) this.balls.push(_m.elements[j])
      const c = BALL_COLORS[Math.floor(h01(seed + i * 11) * BALL_COLORS.length) % BALL_COLORS.length]
      this.ballCol.push(c[0], c[1], c[2])
    }

    // --- звезда на макушке (плоскость — вертикально, с лёгким наклоном) ---
    const top = toWorld(0, H0 + 0.1 / s, 0)
    const stR = kind === 'fir_small' ? 0.11 : h > 7 ? 0.24 : 0.18
    _e.set(0, yaw + h01(seed + 3.3) * Math.PI, (h01(seed + 4.4) - 0.5) * 0.5)
    _q.setFromEuler(_e)
    _m.compose(_p.set(top[0], top[1], top[2]), _q, _s.set(stR, stR, stR))
    for (let j = 0; j < 16; j++) this.stars.push(_m.elements[j])
    this.halo(top, stR * 7, GOLD, seed * 13)

    // --- отсвет на снегу: пятно радиусом с крону ---
    this.addPool(x, y, z, Math.max(1.2, R0 * s * 1.15), seed, [1.0, 0.78, 0.45])
  }

  /** световое пятно на снегу (для наряженной ёлки-героя — у неё свои
   *  гирлянда/шары, добавляется только отсвет) */
  addPool(x: number, y: number, z: number, r: number, seed: number, col: [number, number, number]): void {
    _e.set(-Math.PI / 2, 0, h01(seed + 9.1) * Math.PI * 2)
    _q.setFromEuler(_e)
    _m.compose(_p.set(x, y + 0.05, z), _q, _s.set(r * 2, r * 2, 1))
    for (let j = 0; j < 16; j++) this.pools.push(_m.elements[j])
    this.poolCol.push(col[0], col[1], col[2])
  }

  private halo(p: [number, number, number], size: number, col: [number, number, number], phase: number): void {
    this.haloPos.push(p[0], p[1], p[2])
    this.haloSize.push(size)
    this.haloCol.push(col[0], col[1], col[2])
    this.haloPhase.push(phase)
  }

  /** собрать InstancedMesh-ы (после всех add*) */
  finalize(quality: string): void {
    if (this.meshes.length) return
    const nB = this.bulbCol.length / 3
    const nA = this.ballCol.length / 3
    const nS = this.stars.length / 16
    const nP = this.poolCol.length / 3
    const halosOn = quality !== 'low'
    // огоньки
    if (nB) {
      const geo = new THREE.IcosahedronGeometry(1, 0)
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff })
      const im = new THREE.InstancedMesh(geo, mat, nB)
      im.instanceMatrix.array.set(this.bulbs)
      for (let i = 0; i < nB; i++) im.setColorAt(i, _c.setRGB(this.bulbCol[i * 3], this.bulbCol[i * 3 + 1], this.bulbCol[i * 3 + 2]))
      this.push(im, geo, mat)
    }
    // ореолы огоньков (билборды в шейдере, аддитивно; гаснут в тумане)
    if (halosOn && this.haloSize.length) {
      const plane = new THREE.PlaneGeometry(1, 1)
      const geo = new THREE.InstancedBufferGeometry()
      geo.index = plane.index
      geo.setAttribute('position', plane.attributes.position)
      geo.setAttribute('uv', plane.attributes.uv)
      geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(this.haloPos), 3))
      geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(this.haloSize), 1))
      geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(this.haloCol), 3))
      geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(this.haloPhase), 1))
      geo.instanceCount = this.haloSize.length
      const fog = this.scene.fog as THREE.Fog | null | undefined
      const mat = new THREE.ShaderMaterial({
        vertexShader: HALO_VERT,
        fragmentShader: HALO_FRAG,
        uniforms: {
          uTime: { value: 0 }, uK: { value: 0.5 },
          uFogNear: { value: fog?.near ?? 400 }, uFogFar: { value: fog?.far ?? 1000 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.frustumCulled = false
      mesh.renderOrder = 6
      this.haloMat = mat
      this.push(mesh, geo, mat)
    }
    // шары
    if (nA) {
      const geo = new THREE.SphereGeometry(1, 12, 9)
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.2 })
      const im = new THREE.InstancedMesh(geo, mat, nA)
      im.instanceMatrix.array.set(this.balls)
      for (let i = 0; i < nA; i++) im.setColorAt(i, _c.setRGB(this.ballCol[i * 3], this.ballCol[i * 3 + 1], this.ballCol[i * 3 + 2]))
      this.push(im, geo, mat)
    }
    // звёзды
    if (nS) {
      const geo = makeStarGeometry()
      const mat = new THREE.MeshBasicMaterial({ color: 0xffc24a, side: THREE.DoubleSide })
      const im = new THREE.InstancedMesh(geo, mat, nS)
      im.instanceMatrix.array.set(this.stars)
      this.push(im, geo, mat)
    }
    // отсветы на снегу
    if (nP) {
      const geo = new THREE.PlaneGeometry(1, 1)
      const mat = new THREE.MeshBasicMaterial({
        map: makePoolTexture(), transparent: true, opacity: 0.3, depthWrite: false,
        blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      })
      ;(mat as unknown as { __noSnow?: boolean }).__noSnow = true
      const im = new THREE.InstancedMesh(geo, mat, nP)
      im.instanceMatrix.array.set(this.pools)
      for (let i = 0; i < nP; i++) im.setColorAt(i, _c.setRGB(this.poolCol[i * 3], this.poolCol[i * 3 + 1], this.poolCol[i * 3 + 2]))
      im.renderOrder = 5
      this.poolMat = mat
      this.push(im, geo, mat)
    }
    console.log('[xmas] v244 украшения:', this.treeN, 'ёлок | огоньки', nB, '| шары', nA, '| звёзды', nS, '| пятна', nP, '| ореолы', halosOn ? this.haloSize.length : 0)
  }

  private push(o: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material): void {
    const im = o as THREE.InstancedMesh
    if (im.isInstancedMesh) {
      im.instanceMatrix.needsUpdate = true
      if (im.instanceColor) im.instanceColor.needsUpdate = true
      im.frustumCulled = false
      im.castShadow = false
      im.receiveShadow = false
    }
    this.scene.add(o)
    this.meshes.push(o)
    this.geos.push(geo)
    this.mats.push(mat)
  }

  /** время переливания + яркость ореолов/отсветов (nightK 0..1 — темнота) */
  update(dt: number, nightK: number): void {
    this.t += dt
    if (this.haloMat) {
      this.haloMat.uniforms.uTime.value = this.t
      this.haloMat.uniforms.uK.value = 0.32 + 0.85 * nightK
      const fog = this.scene.fog as THREE.Fog | null | undefined
      if (fog) { this.haloMat.uniforms.uFogNear.value = fog.near; this.haloMat.uniforms.uFogFar.value = fog.far }
    }
    if (this.poolMat) this.poolMat.opacity = 0.1 + 0.42 * nightK
  }

  stats(): { trees: number; bulbs: number; balls: number; stars: number; pools: number } {
    return { trees: this.treeN, bulbs: this.bulbCol.length / 3, balls: this.ballCol.length / 3, stars: this.stars.length / 16, pools: this.poolCol.length / 3 }
  }

  dispose(): void {
    for (const o of this.meshes) this.scene.remove(o)
    for (const g of this.geos) g.dispose()
    for (const m of this.mats) { (m as unknown as { map?: THREE.Texture }).map?.dispose(); m.dispose() }
    this.meshes.length = 0
  }
}
