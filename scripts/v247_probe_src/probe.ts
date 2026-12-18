// v247 ЗОНД НЕБА И ЁЛОК — РЕАЛЬНЫЕ модули игры (skyv245, gltfLoaders,
// nature, daycycle, winter) на РЕАЛЬНОМ рендер-пайплайне игры (ACES,
// экспозиция, hemisphere+directional свет, купол неба — шейдер world.ts
// 1:1). Полный мир в 4-ГБ песочнице падает по памяти, поэтому мир
// заменён: снег-плоскость + купол. Все числа света/неба — из game.ts.
/* global __probe */
import * as THREE from 'three'
import { loadMoon, loadMilkyDome, updateMoonHiQ, updateMilkyDome, moonHiQReady, milkyDomeReady, moonTexReady, SKY_TUNE } from '../../src/lib/game/skyv245'
import { getGLTFLoader } from '../../src/lib/game/gltfLoaders'
import { dayStateAt, mkDayState } from '../../src/lib/game/daycycle'
import { winterizeDay, setWinter, applySnowShaders, clearSnowShaders } from '../../src/lib/game/winter'
import { loadNatureKit, placeNatureInstanced, natureProtoStatus, _debugPack } from '../../src/lib/game/nature'

const W = 960, H = 540
const canvas = document.createElement('canvas')
canvas.width = W; canvas.height = H
canvas.style.width = '100%'; canvas.style.maxWidth = W + 'px'
document.body.style.margin = '0'; document.body.style.background = '#000'
document.body.appendChild(canvas)

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(1)
renderer.setSize(W, H, false)
renderer.outputColorSpace = THREE.SRGBColorSpace
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(75, W / H, 0.1, 3000)

// ---- купол неба: шейдер world.ts (копия 1:1) ----
const skyUniforms = {
  topColor: { value: new THREE.Color(0x5f97cf) },
  bottomColor: { value: new THREE.Color(0xd9e6ec) },
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, -0.3).normalize() },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uNightK: { value: 0 },
  uCloudK: { value: 0.15 },
  uRain: { value: 0 },
  uTime: { value: 0 },
  uCamPos: { value: new THREE.Vector3() },
}
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
  vertexShader: `varying vec3 vDir;
    void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 topColor; uniform vec3 bottomColor; uniform vec3 uSunDir; uniform vec3 uSunCol;
    uniform float uNightK; uniform float uCloudK; uniform float uRain; uniform float uTime; uniform vec3 uCamPos;
    varying vec3 vDir;
    float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y); }
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.03 + vec2(19.7, 7.3); a *= 0.5; } return v; }
    void main() {
      vec3 d = normalize(vDir);
      float h = clamp(d.y, -1.0, 1.0);
      float t = pow(clamp(h + 0.06, 0.0, 1.0), 0.62);
      vec3 sky = mix(bottomColor, topColor, t);
      float cosSun = dot(d, uSunDir);
      float sunUp = clamp(uSunDir.y * 2.2, 0.0, 1.0);
      float glow = pow(max(cosSun, 0.0), 6.0) * 0.22 + pow(max(cosSun, 0.0), 48.0) * 0.6;
      vec3 warm = mix(uSunCol * 1.3 + vec3(0.30, 0.08, -0.04), uSunCol, sunUp);
      sky += warm * glow * (1.0 - uNightK * 0.85);
      if (d.y > 0.015) {
        float dist = (650.0 - uCamPos.y) / d.y;
        vec2 wp = (uCamPos + d * dist).xz;
        vec2 uv = wp * 0.0016 + vec2(uTime * 0.006, uTime * 0.0023);
        float n = fbm(uv * 3.0 + fbm(uv) * 0.6);
        float clearK = clamp(1.0 - uCloudK * 1.8 - uRain * 0.8, 0.0, 1.0);
        float cirr = smoothstep(0.5, 0.78, n) * 0.55 * clearK;
        float band = smoothstep(0.015, 0.12, d.y);
        vec3 cirCol = mix(bottomColor * 1.25 + vec3(0.05), uSunCol * 0.6 + topColor * 0.75, sunUp);
        cirCol *= (1.0 - 0.45 * uNightK);
        sky = mix(sky, cirCol, cirr * band);
      }
      sky += vec3(hash21(d.xz * 211.0 + d.zy * 137.0) - 0.5) * 0.004;
      gl_FragColor = vec4(sky, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 20), skyMat)
skyMesh.frustumCulled = false
skyMesh.renderOrder = -100
scene.add(skyMesh)

// ---- свет: как в game.ts (hiQ: hemisphere 1.05, directional 1.6) ----
const ambientLight = new THREE.HemisphereLight(0xdfeaf2, 0x6b7a5a, 1.05)
const sunLight = new THREE.DirectionalLight(0xfff2dd, 1.6)
sunLight.position.set(300, 500, 200)
scene.add(ambientLight, sunLight)
const SUN_BASE = 1.6, AMB_BASE = 1.05

// снег-плоскость (контекст, как на скрине юзера)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0xe8eef6, roughness: 0.96 }))
ground.rotation.x = -Math.PI / 2
ground.position.y = -0.01
scene.add(ground)

const day = mkDayState()
const st = {
  dayP: 0.7, quality: 'high' as 'low' | 'high', cloudK: 0.06, rain: 0, fog: 0, time: 0,
  moonHiQ: false, milky: false, camY: 1.7, camX: 0, camZ: 0, fov: 75, error: '', loaded: '',
  moonRot: -Math.PI / 2, moonScale: 1, milkyBoost: SKY_TUNE.milkyBoost, moonI: SKY_TUNE.moonI, milkyFlip: SKY_TUNE.milkyFlip,
}
declare const __probe: unknown
;(window as unknown as { __probe: unknown }).__probe = {
  st,
  state: () => ({ ...st, nightK: day.nightK, sunI: day.sunI, ambI: day.ambI, sun: day.sun.getHexString(), ambSky: day.ambSky.getHexString(), ambGround: day.ambGround.getHexString(), top: day.top.getHexString(), bot: day.bot.getHexString(), readyMoon: moonHiQReady(), readyMilky: milkyDomeReady(), readyTex: moonTexReady() }),
  look: (dx: number, dy: number, dz: number) => {
    const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l
    camera.rotation.set(Math.asin(THREE.MathUtils.clamp(dy, -1, 1)), Math.atan2(-dx, -dz), 0, 'YXZ')
  },
  /** отладочный доступ: обход сцены, рендерер, мировая bbox объекта */
  sceneTraverse: (fn: (o: THREE.Object3D) => void) => { scene.traverse(o => fn(o)) },
  renderer: () => renderer,
  bboxOf: (o: THREE.Object3D) => {
    const b = new THREE.Box3().setFromObject(o)
    const f = (v: number) => +v.toFixed(2)
    return { min: b.min.toArray().map(f), max: b.max.toArray().map(f) }
  },
  /** материалы героя-клона (нарядная ёлка): эмиссия/металл/прозрачность */
  heroInfo: () => {
    const out: Record<string, unknown>[] = []
    const seen = new Set<unknown>()
    scene.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      let p: THREE.Object3D | null = o
      while (p && !p.name?.startsWith('hero:')) p = p.parent
      if (!p) return
      const mat = m.material as THREE.MeshStandardMaterial
      if (seen.has(mat)) return
      seen.add(mat)
      out.push({
        name: mat.name, emissive: mat.emissive?.getHexString(), ei: mat.emissiveIntensity, color: mat.color?.getHexString(),
        metal: mat.metalness, rough: mat.roughness, transparent: mat.transparent, alphaTest: mat.alphaTest,
        visible: m.visible, count: m.geometry?.attributes?.position?.count ?? 0,
      })
    })
    return out
  },
  /** яркие пиксели в кадре (для ночной ёлки-гирлянды): lum>thr */
  brightStats: (thr = 140) => {
    const gl = renderer.getContext()
    const px = new Uint8Array(W * H * 4)
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let bright = 0, maxL = 0
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
      if (lum > thr) bright++
      if (lum > maxL) maxL = lum
    }
    return { bright, maxL: Math.round(maxL), total: W * H }
  },
  /** пиксели «дерева» во всём кадре: тёмные (lum<120) или зелёные
   *  (фон — светлое небо и снег); dark — очень тёмные (lum<60) */
  frameStats: () => {
    const gl = renderer.getContext()
    const px = new Uint8Array(W * H * 4)
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let tree = 0, dark = 0
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2]
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
      if (lum < 120 || (g > r + 12 && g > b + 12)) tree++
      if (lum < 60) dark++
    }
    return { tree, dark, total: W * H }
  },
  /** камера в точку (x,y,z), взгляд на (tx,ty,tz) — для линейки ёлок */
  camAt: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => {
    st.camX = x; st.camY = y; st.camZ = z
    const l = Math.hypot(tx - x, ty - y, tz - z) || 1
    camera.rotation.set(Math.asin(THREE.MathUtils.clamp((ty - y) / l, -1, 1)), Math.atan2(-(tx - x), -(tz - z)), 0, 'YXZ')
    camera.position.set(x, y, z)
  },
  /** статистика яркости квадрата в центре кадра (луна) */
  centerStats: (half = 34) => {
    const gl = renderer.getContext()
    const w = half * 2, h = half * 2
    const px = new Uint8Array(w * h * 4)
    gl.readPixels((W - w) / 2, (H - h) / 2, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let mn = 255, mx = 0, sum = 0, sq = 0, sat = 0
    const n = w * h
    for (let i = 0; i < px.length; i += 4) {
      const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
      if (y < mn) mn = y; if (y > mx) mx = y
      sum += y; sq += y * y
      if (y > 247) sat++
    }
    const mean = sum / n
    return { min: +mn.toFixed(1), max: +mx.toFixed(1), mean: +mean.toFixed(1), std: +Math.sqrt(Math.max(0, sq / n - mean * mean)).toFixed(2), satFrac: +(sat / n).toFixed(3) }
  },
  /** доля тёмных пикселей («моря») в центре кадра — для выбора поворота луны */
  centerDark: (half = 60, thr = 120) => {
    const gl = renderer.getContext()
    const w = half * 2, h = half * 2
    const px = new Uint8Array(w * h * 4)
    gl.readPixels((W - w) / 2, (H - h) / 2, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let dark = 0, lit = 0
    for (let i = 0; i < px.length; i += 4) {
      const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
      if (y > 40) { lit++; if (y < thr) dark++ }
    }
    return { litFrac: +(lit / (w * h)).toFixed(3), darkFracOfLit: lit ? +(dark / lit).toFixed(3) : 0 }
  },
  /** яркость всего кадра */
  fullStats: () => {
    const gl = renderer.getContext()
    const px = new Uint8Array(W * H * 4)
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let mx = 0, sum = 0, n = W * H
    for (let i = 0; i < px.length; i += 4) {
      const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
      if (y > mx) mx = y
      sum += y
    }
    return { mean: +(sum / n).toFixed(2), max: +mx.toFixed(1) }
  },
  /** сырые атрибуты меша: тип, normalized, первые значения, UV-центр против ожидаемой равнопромежуточной развёртки */
  rawDump: (which: 'moon' | 'milky') => {
    const root = which === 'moon' ? scene.getObjectByName('moonHiQ') : scene.getObjectByName('milkyDome')
    if (!root) return null
    const out: unknown[] = []
    let n = 0
    root.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh || n >= 3) return
      n++
      const g = m.geometry
      const attrs: Record<string, unknown> = {}
      for (const k of Object.keys(g.attributes)) {
        const at = g.attributes[k] as THREE.BufferAttribute
        const a = at.array as ArrayLike<number>
        attrs[k] = { itemSize: at.itemSize, norm: at.normalized, type: a.constructor.name, count: at.count, first: Array.from(a.slice(0, 6)).map(v => +v.toFixed(4)) }
      }
      let du = 0, dv = 0, dp = 0
      const p = g.attributes.position as THREE.BufferAttribute
      const uv = g.attributes.uv as THREE.BufferAttribute | undefined
      if (uv) {
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
          const l = Math.hypot(x, y, z) || 1
          const eu = (Math.atan2(z / l, x / l) / (Math.PI * 2) + 0.5) % 1
          const ev = Math.acos(Math.max(-1, Math.min(1, y / l))) / Math.PI
          du += Math.abs(uv.getX(i) - eu); dv += Math.abs(uv.getY(i) - ev); dp++
        }
      }
      out.push({ name: m.name, attrs, meanAbsDu: +(du / dp).toFixed(3), meanAbsDv: +(dv / dp).toFixed(3), scale: m.scale.x })
    })
    return out
  },
  render: (frames = 2) => { for (let i = 0; i < frames; i++) frame(); return true },
  /** что реально в модели луны и куполе: мешы, карты, радиус, состояние */
  moonInfo: () => {
    const mh = scene.getObjectByName('moonHiQ')
    const out: Record<string, unknown> = { moon: null, milky: null }
    if (mh) {
      let meshes = 0
      let tex = '', col = '', op = 0
      let r0 = Infinity, r1 = 0
      mh.traverse(o => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        meshes++
        const g = m.geometry
        const p = g.attributes.position as THREE.BufferAttribute
        const sc = m.getWorldScale(new THREE.Vector3()).x
        for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) * sc; r0 = Math.min(r0, d); r1 = Math.max(r1, d) }
        const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshBasicMaterial
        const im = mat.map?.image as { width?: number; height?: number } | undefined
        tex = `${im?.width}x${im?.height} cs=${mat.map?.colorSpace} flipY=${mat.map?.flipY} type=${mat.type}`
        col = mat.color.getHexString(); op = mat.opacity
      })
      out.moon = { meshes, tex, color: col, opacity: +op.toFixed(3), rWorld: [+r0.toFixed(1), +r1.toFixed(1)], visible: mh.visible, yaw: +((mh.getObjectByName('moonSphere') as THREE.Object3D)?.rotation.y ?? 0).toFixed(3) }
    }
    const dg = scene.getObjectByName('milkyDome')
    const dm = dg ? (dg.children[0] as THREE.Mesh) : null
    if (dm) {
      const g = dm.geometry
      const mat = dm.material as THREE.MeshBasicMaterial
      const im = mat.map?.image as { width?: number; height?: number } | undefined
      const pr = g.attributes.position as THREE.BufferAttribute
      const bad = Array.from(pr.array as ArrayLike<number>).filter(v => !Number.isFinite(v) || Math.abs(v) > 1e3).length
      out.milky = { verts: pr.count, idx: g.index?.count ?? 0, badPos: bad, r: +dm.scale.x.toFixed(0), tex: `${im?.width}x${im?.height}`, color: +mat.color.r.toFixed(3), visible: dm.visible, blend: mat.blending, side: mat.side }
    }
    return out
  },
  /** диск луны в центре кадра: радиус (px), яркостные перцентили внутри
   *  диска, доля «морей» (<140) и нагорий (>=170) — метрика разворота */
  moonDisc: (half = 130) => {
    const gl = renderer.getContext()
    const w = half * 2, h = half * 2
    const px = new Uint8Array(w * h * 4)
    gl.readPixels((W - w) / 2, (H - h) / 2, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    const ys: number[] = []
    let skySum = 0, skyN = 0
    for (let i = 0; i < px.length; i += 4) {
      const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
      const k = i / 4
      const dx = (k % w) - half + 0.5, dy = Math.floor(k / w) - half + 0.5
      if (Math.hypot(dx, dy) < half * 0.78) ys.push(y)
      else { skySum += y; skyN++ }
    }
    ys.sort((a, b) => a - b)
    const q = (f: number) => ys.length ? ys[Math.min(ys.length - 1, Math.floor(f * ys.length))] : 0
    const lit = ys.filter(v => v > 45)
    const maria = lit.filter(v => v < 140).length
    const high = lit.filter(v => v >= 170).length
    return { rPx: +Math.sqrt(ys.length / Math.PI).toFixed(1), sky: +(skySum / Math.max(1, skyN)).toFixed(1),
      p10: +q(0.1).toFixed(0), p50: +q(0.5).toFixed(0), p90: +q(0.9).toFixed(0), p99: +q(0.99).toFixed(0),
      litFrac: +(lit.length / Math.max(1, ys.length)).toFixed(3),
      mariaFracOfLit: lit.length ? +(maria / lit.length).toFixed(3) : 0, highFracOfLit: lit.length ? +(high / lit.length).toFixed(3) : 0 }
  },
  /** яркость в центре кадра (полоса галактики): вызывающий наводит камеру */
  bandStats: () => {
    const gl = renderer.getContext()
    const w = 200, h = 40
    const px = new Uint8Array(w * h * 4)
    gl.readPixels((W - w) / 2, (H - h) / 2, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let sum = 0, mx = 0
    for (let i = 0; i < px.length; i += 4) { const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; sum += y; if (y > mx) mx = y }
    return { mean: +(sum / (w * h)).toFixed(1), max: +mx.toFixed(0) }
  },
}

function frame() {
  const p = st
  dayStateAt(p.dayP, day)
  winterizeDay(day)   // матч зимний
  // погодные множители света — game.ts
  const wCloud = Math.max(0, p.cloudK - 0.35)
  const sunW = (1 - 0.42 * p.rain) * (1 - 0.45 * wCloud) * (1 - 0.5 * p.fog)
  const ambW = (1 - 0.34 * p.rain) * (1 - 0.27 * wCloud) * (1 - 0.12 * p.fog)
  sunLight.color.copy(day.sun)
  sunLight.intensity = SUN_BASE * day.sunI * sunW
  sunLight.position.copy(day.sunDir).multiplyScalar(500)
  ambientLight.color.copy(day.ambSky)
  ambientLight.groundColor.copy(day.ambGround)
  ambientLight.intensity = AMB_BASE * day.ambI * ambW
  // небо
  skyMesh.position.set(0, p.camY, 0)
  skyUniforms.topColor.value.copy(day.top)
  skyUniforms.bottomColor.value.copy(day.bot)
  skyUniforms.uSunDir.value.copy(day.sunRawDir)
  skyUniforms.uSunCol.value.copy(day.sun).multiplyScalar(0.35 + 0.65 * day.sunI)
  skyUniforms.uNightK.value = day.nightK
  skyUniforms.uCloudK.value = p.cloudK
  skyUniforms.uRain.value = p.rain
  skyUniforms.uTime.value = p.time
  skyUniforms.uCamPos.value.set(0, p.camY, 0)
  const fogCol = skyUniforms.bottomColor.value.clone()
  scene.fog = new THREE.Fog(fogCol, 140, 950)
  scene.background = fogCol.clone()
  // качество: high → ACES 1.22; low — без тонмаппинга
  if (p.quality === 'high') { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22 }
  else renderer.toneMapping = THREE.NoToneMapping
  camera.fov = p.fov; camera.updateProjectionMatrix()
  camera.position.set(p.camX, p.camY, p.camZ)
  p.time += 0.016
  const nk = day.nightK
  SKY_TUNE.moonYaw = p.moonRot
  SKY_TUNE.moonI = p.moonI
  SKY_TUNE.milkyBoost = p.milkyBoost
  SKY_TUNE.milkyFlip = p.milkyFlip
  p.milky = updateMilkyDome(scene, camera.position, nk, p.cloudK)
  p.moonHiQ = updateMoonHiQ(scene, camera.position, day.moonDir, nk, p.cloudK)
  // зонд: масштаб модели луны (1 = как в игре)
  const mh = scene.getObjectByName('moonHiQ')
  if (mh && mh.children[0]) mh.children[0].scale.setScalar(p.moonScale)
  renderer.render(scene, camera)
}
;(window as unknown as { __probeFrame: () => void }).__probeFrame = frame

// ---- запуск: грузим луну + купол (первый кадр ночи делает это сам) ----
loadMoon(scene)
loadMilkyDome(scene)

// ---- ЁЛКИ: реальный кит (только 5 зимних моделей) + «оригинал» из GLB ----
let firRoots: THREE.Group[] = []
const firGroup = new THREE.Group()
firGroup.visible = false
scene.add(firGroup)
;(window as unknown as { __probeFir: unknown }).__probeFir = {
  load: async (withOrig = false) => {
    setWinter(true)
    const ok = await loadNatureKit(true, k => k.startsWith('fir_') || k === 'xmas_tree')
    // оригинальные сцены пака — как их отдал бы Sketchfab (без упаковки);
    // в 4-ГБ песочнице 4 сцены с 4K-текстурами роняют страницу — по флагу
    if (!withOrig) return { ok, protos: natureProtoStatus(), scenes: [] as string[] }
    const buf = await (await fetch('/models/nature/fir_pack.glb')).arrayBuffer()
    const loader = getGLTFLoader()
    const g: { scenes: THREE.Group[] } = await new Promise((res, rej) => loader.parse(buf, '', gg => res(gg as unknown as { scenes: THREE.Group[] }), rej))
    firRoots = g.scenes
    return { ok, protos: natureProtoStatus(), scenes: g.scenes.map(s => s.name) }
  },
  /** lineup: слева упакованные (как в игре), справа оригиналы; h — высота */
  lineup: (h = 7) => {
    while (firGroup.children.length) firGroup.remove(firGroup.children[0])
    const keys = ['fir_large', 'fir_large2', 'fir_mid', 'fir_small']
    const res: Record<string, unknown> = {}
    keys.forEach((k, i) => {
      const z = (i - 1.5) * 7
      const okP = placeNatureInstanced(firGroup, k, -12, z, 0, k === 'fir_small' ? 2.2 : h, 0.1, 0)
      const orig = firRoots[i]
      if (orig) {
        const c = orig.clone(true)
        const bb = new THREE.Box3().setFromObject(c)
        const sy = (k === 'fir_small' ? 2.2 : h) / Math.max(0.01, bb.max.y - bb.min.y)
        c.scale.setScalar(sy)
        c.position.set(12, -bb.min.y * sy, z)
        firGroup.add(c)
      }
      res[k] = { placed: okP, orig: !!orig }
    })
    applySnowShaders(firGroup)
    return res
  },
  show: (v: boolean) => { firGroup.visible = v; ground.visible = v; return v },
  /** снег на материалах вкл/выкл (как в игре зимой / «как на Sketchfab») */
  snow: (v: boolean) => { clearSnowShaders(); return v ? applySnowShaders(firGroup) : 0 },
  /** поставить один экземпляр ключа (новогодняя ёлка и т.п.) */
  place: (key: string, x: number, z: number, h: number) => placeNatureInstanced(firGroup, key, x, z, 0, h, 0.1, 0),
  /** альфа-гистограмма атласа(ов) упакованных материалов линейки: доля
   *  пустых (α=0), полных (α=255), промежуточных пикселей + размер */
  atlasStats: () => {
    const out: Record<string, unknown> = {}
    const seen = new Set<unknown>()
    firGroup.traverse(o => {
      const m = o as THREE.InstancedMesh
      if (!m.isInstancedMesh) return
      const mat = m.material as THREE.MeshStandardMaterial
      if (seen.has(mat) || !mat.map) return
      seen.add(mat)
      const src = mat.map.image as { width: number; height: number }
      const cv = document.createElement('canvas')
      cv.width = cv.height = 512
      const g = cv.getContext('2d', { willReadFrequently: true })!
      g.drawImage(src as CanvasImageSource, 0, 0, 512, 512)
      const d = g.getImageData(0, 0, 512, 512).data
      let zero = 0, full = 0, mid = 0, r = 0, gg = 0, b = 0, nf = 0
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3]
        if (a === 0) zero++; else if (a === 255) { full++; r += d[i]; gg += d[i + 1]; b += d[i + 2]; nf++ } else mid++
      }
      const n = 512 * 512
      out[mat.uuid.slice(0, 6) + ' ' + src.width + '×' + src.height] = {
        zero: +(zero / n).toFixed(3), full: +(full / n).toFixed(3), mid: +(mid / n).toFixed(3),
        fullRGB: nf ? [Math.round(r / nf), Math.round(gg / nf), Math.round(b / nf)] : null,
        alphaTest: mat.alphaTest, side: mat.side, normalMap: !!mat.normalMap,
      }
    })
    return out
  },
  /** нормали хвои: доля вершин треугольников, смотрящих вверх (>0.42 —
   *  порог снега SNOW_OBJECT) / вбок / вниз; ключ — высота прототипа */
  upStats: () => {
    const out: Record<string, unknown> = {}
    firGroup.traverse(o => {
      const m = o as THREE.InstancedMesh
      if (!m.isInstancedMesh) return
      const geo = m.geometry
      geo.computeBoundingBox()
      const h = (geo.boundingBox!.max.y - geo.boundingBox!.min.y).toFixed(2)
      const nrm = geo.attributes.normal as THREE.BufferAttribute
      const idx = geo.index
      const cnt = idx ? idx.count : nrm.count
      let up = 0, side = 0, down = 0
      for (let i = 0; i < cnt; i++) {
        const y = nrm.getY(idx ? idx.getX(i) : i)
        if (y > 0.42) up++; else if (y > -0.2) side++; else down++
      }
      out[h + ' м'] = { tris: cnt / 3, upFrac: +(up / cnt).toFixed(3), sideFrac: +(side / cnt).toFixed(3), downFrac: +(down / cnt).toFixed(3) }
    })
    return out
  },
  protoInfo: () => {
    const out: Record<string, unknown> = {}
    for (const k of ['fir_large', 'fir_large2', 'fir_mid', 'fir_small', 'xmas_tree']) {
      const pk = (natureProtoStatus() as Record<string, { packed: boolean; h: number }>)[k]
      out[k] = pk
    }
    return out
  },
  dbg: () => _debugPack,
}
frame()
