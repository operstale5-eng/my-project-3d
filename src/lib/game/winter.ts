// ============================================================
// v239 «ЗИМА»: отдельный режим — тот же открытый остров, но зимой.
// Репорт юзера: «нужна зимняя карта как в реале: физика снега,
// полностью замёрзшие море, озёра, пруды и водопады, машина
// скользит, следы на снегу от персонажа и зверей; это отдельный
// режим как открытый мир — просто модифицируй нашу карту, остальные
// режимы не трогай».
//
// Модуль — ВСЁ зимнее в одном месте (остальные режимы его не видят:
// флаг WINTER выключен, все ветки isWinter() мёртвые):
//  • флаг режима (game.ts ставит ДО сборки мира);
//  • лёд: верх льда = летнее зеркало + ICE_T (world.ts/bridges.ts
//    делают его твёрдой опорой — плавания зимой нет);
//  • шейдер снега: мировая нормаль «вверх» → белый альбедо
//    (земля, крыши, ветви), крутые склоны — лишь присыпаны;
//  • СЛЕДЫ: два InstancedMesh-пула (отпечатки ног/лап/копыт и
//    колеи шин), мультипликативный блендинг «затемнить снег» —
//    след тает (заметается) за ~5 минут, старые затираются новыми;
//  • снегопад: облако хлопьев вокруг камеры (интенсивность — фронт
//    погоды: дождевые фронты зимой идут снегом).
// ============================================================

import * as THREE from 'three'
import type { DayState } from './daycycle'
import { applyWorldTexture } from './textures'

let WINTER = false
export function setWinter(on: boolean): void { WINTER = on }
export function isWinter(): boolean { return WINTER }

/** толщина льда над летним зеркалом воды (м) */
export const ICE_T = 0.14

export type WinterSurface = 'none' | 'snow' | 'ice'

/** поверхность под ногами (y — высота ног, iceTop — верх льда
 *  из world.iceTopAt): на льду ноги стоят НА льду, всё остальное
 *  зимой — снег */
export function winterSurfaceAt(y: number, iceTop: number | null): WinterSurface {
  if (!WINTER) return 'none'
  if (iceTop !== null && y <= iceTop + 0.35) return 'ice'
  return 'snow'
}

/** альбедо снега (линейное) — единый uniform всех зимних шейдеров */
export const SNOW_UNIFORMS = {
  uSnowColor: { value: new THREE.Color(0xe8eef6) },
}

/** температура для HUD (°C): в оттепель-метель до −9, ясной ночью
 *  до −27 — мороз усиливается излучением в чистое небо */
export function winterTempC(nightK: number, cloudK: number, snowK: number): number {
  return Math.round(-21 - 6 * nightK + 6 * cloudK + 6 * snowK)
}

// ------------------------------------------------------------
// Текстуры (canvas — без внешних файлов)
// ------------------------------------------------------------
function lcg(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** лёд: серо-голубая плита с трещинами и пузырьками воздуха */
export function makeIceTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 512
  const g = cv.getContext('2d')!
  const r = lcg(2391)
  g.fillStyle = '#a9c3d4'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 150; i++) {
    const x = r() * 512, y = r() * 512, rad = 18 + r() * 90
    const grad = g.createRadialGradient(x, y, 0, x, y, rad)
    grad.addColorStop(0, r() < 0.55 ? 'rgba(224,237,246,0.30)' : 'rgba(96,132,158,0.22)')
    grad.addColorStop(1, 'rgba(170,200,220,0)')
    g.fillStyle = grad
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }
  // трещины: ломаная с ветвлением (depth — глубина рекурсии)
  const crack = (x: number, y: number, a: number, depth: number): void => {
    g.beginPath()
    g.moveTo(x, y)
    let cx = x, cy = y, ca = a
    const n = 5 + Math.floor(r() * 12)
    for (let i = 0; i < n; i++) {
      ca += (r() - 0.5) * 0.9
      cx += Math.cos(ca) * (8 + r() * 16)
      cy += Math.sin(ca) * (8 + r() * 16)
      g.lineTo(cx, cy)
      if (depth < 2 && r() < 0.14) crack(cx, cy, ca + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), depth + 1)
    }
    g.stroke()
  }
  g.lineCap = 'round'
  g.strokeStyle = 'rgba(58,92,122,0.55)'
  g.lineWidth = 1.3
  for (let i = 0; i < 22; i++) crack(r() * 512, r() * 512, r() * Math.PI * 2, 0)
  // светлый блик вдоль трещины (грань льда ловит небо)
  g.strokeStyle = 'rgba(236,246,252,0.35)'
  g.lineWidth = 0.7
  for (let i = 0; i < 14; i++) crack(r() * 512, r() * 512, r() * Math.PI * 2, 1)
  // пузырьки воздуха
  for (let i = 0; i < 220; i++) {
    g.fillStyle = `rgba(240,248,252,${(0.15 + r() * 0.35).toFixed(2)})`
    g.beginPath()
    g.arc(r() * 512, r() * 512, 0.6 + r() * 2.2, 0, Math.PI * 2)
    g.fill()
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** замёрзший водопад: непрозрачный ледяной панцирь с вертикальными
 *  наплывами (светлые натёки по голубому льду) */
export function makeIcicleTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const g = cv.getContext('2d')!
  const r = lcg(771)
  g.fillStyle = '#a8c9dc'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 90; i++) {
    const x = r() * 256, w = 2 + r() * 12
    g.fillStyle = `rgba(${Math.round(214 + r() * 40)},${Math.round(232 + r() * 22)},255,${(0.25 + r() * 0.6).toFixed(2)})`
    g.fillRect(x, 0, w, 256)
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * 256, w = 1 + r() * 3
    g.fillStyle = `rgba(70,110,140,${(0.25 + r() * 0.4).toFixed(2)})`
    g.fillRect(x, r() * 80, w, 120 + r() * 136)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export type FootKind = 'boot' | 'paw' | 'hoof' | 'hare'
const KIND_CELL: Record<FootKind, number> = { boot: 0, paw: 1, hoof: 2, hare: 3 }

/** атлас отпечатков 4×1 по 256 px: ботинок, лапа (лиса), копыто
 *  (олень), заяц. БЕЛЫЙ = нет следов (мультипликативный блендинг:
 *  пиксель умножает снег), серое — вдавленный снег. Пиксель
 *  «верха» клетки смотрит по ходу движения */
export function makeTrackAtlas(): THREE.CanvasTexture {
  const S = 256
  const cv = document.createElement('canvas')
  cv.width = S * 4
  cv.height = S
  const g = cv.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, S * 4, S)
  const body = 'rgb(204,209,219)'
  const dark = 'rgb(176,183,196)'
  const shadow = () => {
    g.shadowColor = 'rgba(150,160,176,0.9)'
    g.shadowBlur = 7
    g.shadowOffsetY = 3
  }
  const noShadow = () => { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0 }
  // --- клетка 0: ботинок (носок шире, пятка уже, протектор полосами)
  {
    g.save()
    g.translate(0, 0)
    shadow()
    g.fillStyle = body
    rr(g, 50, 28, 156, 108, 40); g.fill()      // носок
    rr(g, 66, 118, 124, 56, 22); g.fill()      // подъём
    rr(g, 70, 164, 116, 64, 16); g.fill()      // пятка
    noShadow()
    g.fillStyle = dark
    for (let y = 44; y <= 122; y += 22) g.fillRect(58, y, 140, 8)
    for (let y = 172; y <= 212; y += 20) g.fillRect(78, y, 100, 7)
    g.fillStyle = 'rgb(214,218,226)'
    g.fillRect(116, 30, 24, 198)               // центральная жилка (менее вдавлена)
    g.restore()
  }
  // --- клетка 1: лапа лисы — подушечка + 4 пальца
  {
    g.save()
    g.translate(S, 0)
    shadow()
    g.fillStyle = body
    g.beginPath(); g.ellipse(128, 162, 44, 32, 0, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.ellipse(74, 112, 16, 21, -0.35, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.ellipse(110, 94, 17, 24, -0.12, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.ellipse(146, 94, 17, 24, 0.12, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.ellipse(182, 112, 15, 20, 0.35, 0, Math.PI * 2); g.fill()
    noShadow()
    g.fillStyle = dark
    g.beginPath(); g.ellipse(128, 166, 30, 20, 0, 0, Math.PI * 2); g.fill()
    g.restore()
  }
  // --- клетка 2: копыто оленя — две половинки
  {
    g.save()
    g.translate(S * 2, 0)
    shadow()
    g.fillStyle = body
    rr(g, 66, 52, 56, 152, 24); g.fill()
    rr(g, 134, 52, 56, 152, 24); g.fill()
    noShadow()
    g.fillStyle = dark
    rr(g, 74, 72, 40, 124, 18); g.fill()
    rr(g, 142, 72, 40, 124, 18); g.fill()
    g.restore()
  }
  // --- клетка 3: заяц — длинный задний отпечаток + два передних
  {
    g.save()
    g.translate(S * 3, 0)
    shadow()
    g.fillStyle = body
    g.beginPath(); g.ellipse(128, 148, 34, 66, 0, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.arc(106, 54, 13, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.arc(150, 60, 13, 0, Math.PI * 2); g.fill()
    noShadow()
    g.fillStyle = dark
    g.beginPath(); g.ellipse(128, 156, 22, 44, 0, 0, Math.PI * 2); g.fill()
    g.restore()
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  return tex
}

/** колея шины: накатанная полоса с грунтозацепами (блоки в шахматном
 *  порядке, центральная канавка не вдавлена). Белое по краям — снег */
export function makeRutTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const g = cv.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 256, 256)
  g.fillStyle = 'rgb(236,239,244)'
  g.fillRect(60, 0, 136, 256)
  g.shadowColor = 'rgba(150,160,176,0.8)'
  g.shadowBlur = 5
  g.fillStyle = 'rgb(184,191,204)'
  for (let row = 0; row < 7; row++) {
    const y = row * 38 + 3
    const off = row % 2 ? 18 : 0
    rr(g, 66 + off, y, 44, 26, 6); g.fill()
    rr(g, 146 + off, y + 19, 44, 26, 6); g.fill()
    rr(g, 146 - off, y, 44, 26, 6); g.fill()
    rr(g, 66 - off, y + 19, 44, 26, 6); g.fill()
  }
  g.shadowColor = 'transparent'
  g.fillStyle = 'rgb(250,251,253)'
  g.fillRect(122, 0, 12, 256)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function makeFlakeTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 64
  const g = cv.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** ледяная плита водоёма: фото-деталь (трещины/пузырьки — мировая
 *  проекция XZ через applyWorldTexture) + снежные заструги шумом
 *  поверх (в shader-цепочке ПОСЛЕ детальной текстуры) */
export function patchIceMaterial(mat: THREE.MeshPhongMaterial, iceTex: THREE.Texture): THREE.MeshPhongMaterial {
  // у льда свои снежные заструги (ниже) — общий «снежный» проход его не трогает
  ;(mat as unknown as { __noSnow?: boolean }).__noSnow = true
  applyWorldTexture(mat, iceTex, 1 / 26, 1, 'xz')
  const prevCompile = mat.onBeforeCompile
  const prevKey = mat.customProgramCacheKey
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(mat, shader, renderer)
    shader.uniforms.uSnowColor = SNOW_UNIFORMS.uSnowColor
    shader.fragmentShader = 'uniform vec3 uSnowColor;\n' + NOISE_GLSL + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float icN = snNoise(vWPos.xz * 0.045) * 0.7 + snNoise(vWPos.xz * 0.16) * 0.3;
          diffuseColor.rgb = mix(diffuseColor.rgb, uSnowColor, smoothstep(0.44, 0.70, icN));
        }`)
  }
  mat.customProgramCacheKey = () => `${prevKey.call(mat)}|ice`
  return mat
}

// ------------------------------------------------------------
// Шейдер снега: «белым лежит то, что смотрит вверх»
// ------------------------------------------------------------
export interface SnowOpts { lo: number; hi: number; min: number }
/** крыши/ветви/заборы: только грани, смотрящие вверх */
export const SNOW_OBJECT: SnowOpts = { lo: 0.42, hi: 0.80, min: 0 }
/** земля: всё в снегу, крутые склоны — лишь присыпаны */
export const SNOW_TERRAIN: SnowOpts = { lo: 0.0, hi: 0.40, min: 0.55 }

const NOISE_GLSL = /* glsl */`
float snHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float snNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(snHash(i), snHash(i + vec2(1.0, 0.0)), f.x),
             mix(snHash(i + vec2(0.0, 1.0)), snHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`

/** пропитанные снегом материалы → их исходные onBeforeCompile/
 *  customProgramCacheKey. Map (не WeakSet): кит солдата, прототипы
 *  машин и природы — СИНГЛТОНЫ и живут дольше одной партии, поэтому
 *  при выходе из зимнего режима снег с них СНЯТЬ (clearSnowShaders),
 *  иначе «Свободный мир» в той же вкладке начинался бы снежным */
const patchedMats = new Map<THREE.Material, { compile: THREE.Material['onBeforeCompile']; key: THREE.Material['customProgramCacheKey'] }>()

/** снять снег со всех материалов (выход из зимнего режима) */
export function clearSnowShaders(): number {
  let n = 0
  for (const [mat, prev] of patchedMats) {
    mat.onBeforeCompile = prev.compile
    mat.customProgramCacheKey = prev.key
    mat.needsUpdate = true
    n++
  }
  patchedMats.clear()
  return n
}

/** пропитать материал «снегом»: возвращает true, если материал
 *  зимний (повторный вызов — no-op). Непрозрачные
 *  Lambert/Phong/Standard без эмиссии; у Standard в снеге
 *  шероховатость 0.96 (снег не блестит) */
export function patchSnowMaterial(mat: THREE.Material | undefined, opts: SnowOpts): boolean {
  if (!mat || patchedMats.has(mat)) return false
  const any = mat as unknown as Record<string, unknown>
  if (any.__noSnow) return false
  if (!(any.isMeshLambertMaterial || any.isMeshStandardMaterial || any.isMeshPhongMaterial)) return false
  if (mat.transparent || any.fog === false) return false
  const em = any.emissive as THREE.Color | undefined
  if (em && em.getHex() !== 0) return false
  patchedMats.set(mat, { compile: mat.onBeforeCompile, key: mat.customProgramCacheKey })
  const prevCompile = mat.onBeforeCompile
  const prevKey = mat.customProgramCacheKey
  const isStd = !!any.isMeshStandardMaterial
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile?.call(mat, shader, renderer)
    shader.uniforms.uSnowColor = SNOW_UNIFORMS.uSnowColor
    shader.uniforms.uSnowLo = { value: opts.lo }
    shader.uniforms.uSnowHi = { value: opts.hi }
    shader.uniforms.uSnowMin = { value: opts.min }
    shader.vertexShader = 'varying float vSnowUp;\nvarying vec3 vSnowWP;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec3 snN = objectNormal;
        #ifdef USE_INSTANCING
          snN = mat3(instanceMatrix) * snN;
        #endif
        vSnowUp = normalize(mat3(modelMatrix) * snN).y;
        // v247: вырезанная листва/хвоя — карточки двусторонние, у части
        // авторов нормали веток смотрят ВНИЗ (маленькая пихта пака: 85 %
        // вершин) — снег на неё не ложился никогда. Для alpha-test
        // материалов «вверх» — по модулю: иголки карточки в снегу с обеих сторон
        #ifdef USE_ALPHATEST
          vSnowUp = abs(vSnowUp);
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 snP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          snP = instanceMatrix * snP;
        #endif
        vSnowWP = (modelMatrix * snP).xyz;`)
    shader.fragmentShader = 'uniform vec3 uSnowColor;\nuniform float uSnowLo;\nuniform float uSnowHi;\nuniform float uSnowMin;\nvarying float vSnowUp;\nvarying vec3 vSnowWP;\n' + NOISE_GLSL + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float snN = snNoise(vSnowWP.xz * 0.9 + vSnowWP.y * 0.37) * 0.65 + snNoise(vSnowWP.xz * 3.1) * 0.35;
          float snM = smoothstep(uSnowLo, uSnowHi, vSnowUp + (snN - 0.5) * 0.5);
          snM = max(snM, uSnowMin * smoothstep(-0.2, 0.3, vSnowUp));
          diffuseColor.rgb = mix(diffuseColor.rgb, uSnowColor, snM);
          ${isStd ? 'roughnessFactor = mix(roughnessFactor, 0.96, snM);' : ''}
        }`)
  }
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ''}|snow${opts.lo}_${opts.hi}_${opts.min}`
  mat.needsUpdate = true
  return true
}

const LAYER0 = new THREE.Layers()

/** пройти сцену и «заснежить» все подходящие материалы.
 *  terrainMat — материал рельефа (ему — снежная «земная» порция).
 *  Слой 1 (вьюмодель оружия) не трогаем; повторы дёшевы — уже
 *  пропитанные материалы отсеиваются по Map, поэтому game.ts
 *  прогоняет обход каждые 2 с (природа/машины/кит подгружаются
 *  позже конструктора) */
export function applySnowShaders(scene: THREE.Object3D, terrainMat?: THREE.Material | null): number {
  let n = 0
  scene.traverse(o => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.material) return
    if (!m.layers.test(LAYER0)) return
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mt of mats) {
      if (patchSnowMaterial(mt, mt === terrainMat ? SNOW_TERRAIN : SNOW_OBJECT)) n++
    }
  })
  return n
}

// ------------------------------------------------------------
// СЛЕДЫ НА СНЕГУ
// ------------------------------------------------------------
const UP = new THREE.Vector3(0, 1, 0)
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _qT = new THREE.Quaternion()
const _qY = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _n = new THREE.Vector3()
const _c = new THREE.Color()

/** сколько клетки занимает отпечаток (доля стороны) — чтобы квадрат
 *  следа был ровно в размер ноги/лапы */
const FILL: Record<FootKind, [number, number]> = {
  boot: [0.61, 0.78],
  paw: [0.69, 0.55],
  hoof: [0.50, 0.59],
  hare: [0.31, 0.70],
}
/** физический размер отпечатка, м (ширина, длина) */
const SIZE: Record<FootKind, [number, number]> = {
  boot: [0.125, 0.30],
  paw: [0.095, 0.125],
  hoof: [0.085, 0.10],
  hare: [0.085, 0.17],
}
/** след живёт столько секунд, потом его «заметает» */
export const TRACK_LIFE = 300

interface Pool {
  mesh: THREE.InstancedMesh
  birth: Float32Array
  k0: Float32Array
  cur: number
  live: number
  n: number
}

function makePool(n: number, map: THREE.Texture, cells: number, blending: THREE.Blending): Pool {
  const geo = new THREE.PlaneGeometry(1, 1)
  geo.rotateX(-Math.PI / 2)
  // vertexColors нужен three.js, чтобы instanceColor доезжал до фрагмента
  // (USE_COLOR) — поэтому геометрия несёт «белый» цвет-атрибут
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3))
  if (cells > 1) geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(n), 1))
  const mat = new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, vertexColors: true,
    // «затемнить снег»: результат = кадр × цвет следа (белый пиксель —
    // ничего не меняет) — след ложится на ЛЮБОЙ снег/лед/дорогу
    blending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    toneMapped: false,
  })
  mat.onBeforeCompile = (shader) => {
    if (cells > 1) {
      shader.vertexShader = 'attribute float aCell;\n' + shader.vertexShader
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          #ifdef USE_MAP
            vMapUv.x = (vMapUv.x + aCell) * ${(1 / cells).toFixed(4)};
          #endif`)
    }
    // в тумане след растворяется вместе со снегом (белый множитель)
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>
      gl_FragColor.rgb = mix(vec3(1.0), gl_FragColor.rgb, 1.0 - fogFactor);`)
  }
  mat.customProgramCacheKey = () => `snowtrack_${cells}`
  const mesh = new THREE.InstancedMesh(geo, mat, n)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3)
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.matrixAutoUpdate = false
  return { mesh, birth: new Float32Array(n), k0: new Float32Array(n), cur: 0, live: 0, n }
}

export class SnowTracks {
  private foot: Pool
  private rut: Pool
  private t = 0
  private fadeT = 0
  /** семплер земли (bridges.groundHeight): след ложится на ВИДИМУЮ
   *  поверхность — рельеф, палубу, лёд */
  groundAt: (x: number, z: number, feetY?: number) => number

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra',
    groundAt: (x: number, z: number, feetY?: number) => number) {
    this.groundAt = groundAt
    const nf = quality === 'low' ? 1500 : quality === 'high' ? 2600 : 3600
    const nr = quality === 'low' ? 1600 : quality === 'high' ? 3000 : 4200
    this.foot = makePool(nf, makeTrackAtlas(), 4, THREE.CustomBlending)
    this.rut = makePool(nr, makeRutTexture(), 1, THREE.CustomBlending)
    scene.add(this.foot.mesh)
    scene.add(this.rut.mesh)
  }

  /** записать инстанс: позиция + наклон по нормали земли + курс */
  private place(pool: Pool, i: number, x: number, y: number, z: number, yaw: number,
    sx: number, sz: number, k: number, cell: number): void {
    const g = this.groundAt
    const e = 0.45
    const fy = y + 0.3
    const hL = g(x - e, z, fy), hR = g(x + e, z, fy)
    const hD = g(x, z - e, fy), hU = g(x, z + e, fy)
    const hC = g(x, z, fy)
    _n.set(-(hR - hL) / (2 * e), 1, -(hU - hD) / (2 * e)).normalize()
    _qT.setFromUnitVectors(UP, _n)
    // «верх» текстуры (носок) — по ходу движения: поворот yaw + π
    _qY.setFromAxisAngle(UP, yaw + Math.PI)
    _q.multiplyQuaternions(_qT, _qY)
    _p.set(x, hC + 0.028, z)
    _s.set(sx, 1, sz)
    _m.compose(_p, _q, _s)
    pool.mesh.setMatrixAt(i, _m)
    // холодный оттенок вдавленного снега (чуть синее)
    _c.setRGB(k, k, Math.min(1, k * 1.035 + 0.012))
    pool.mesh.setColorAt(i, _c)
    const ca = pool.mesh.geometry.getAttribute('aCell') as THREE.InstancedBufferAttribute | undefined
    if (ca) ca.setX(i, cell)
    pool.birth[i] = this.t
    pool.k0[i] = k
    pool.mesh.instanceMatrix.needsUpdate = true
    pool.mesh.instanceColor!.needsUpdate = true
    if (ca) ca.needsUpdate = true
  }

  private next(pool: Pool): number {
    const i = pool.cur
    pool.cur = (pool.cur + 1) % pool.n
    if (pool.live < pool.n) pool.live++
    pool.mesh.count = pool.live
    return i
  }

  /** отпечаток ноги/лапы. k — темнота (0.8 свежий снег) */
  addFootprint(kind: FootKind, x: number, y: number, z: number, yaw: number, k = 0.8): void {
    const i = this.next(this.foot)
    const [w, l] = SIZE[kind]
    const [fw, fl] = FILL[kind]
    this.place(this.foot, i, x, y, z, yaw, w / fw, l / fl, k, KIND_CELL[kind])
  }

  /** колея одной машины: 2 колеи × 2 оси (следы «шагают» по ходу —
   *  вызывающий печатает каждые ~0.85 м пути). tyreW — ширина шины */
  addVehicleTrack(x: number, y: number, z: number, yaw: number, hx: number, hz: number,
    tyreW: number, k: number): void {
    const sx = Math.sin(yaw), cz = Math.cos(yaw)
    const lat = Math.min(hx * 0.78, hx - tyreW * 0.5)
    const ax = Math.max(0.9, hz * 0.62)
    const qw = tyreW / 0.53
    for (const s of [-1, 1]) {
      for (const a of [-1, 1]) {
        const px = x + sx * ax * a + cz * lat * s
        const pz = z + cz * ax * a - sx * lat * s
        const i = this.next(this.rut)
        this.place(this.rut, i, px, y, pz, yaw, qw, 1.05, k, 0)
      }
    }
  }

  /** заметание: раз в 0.6 с красим живые следы к белому по возрасту */
  update(dt: number): void {
    this.t += dt
    this.fadeT += dt
    if (this.fadeT < 0.6) return
    this.fadeT = 0
    for (const pool of [this.foot, this.rut]) {
      const attr = pool.mesh.instanceColor!
      const arr = attr.array as Float32Array
      for (let i = 0; i < pool.live; i++) {
        const age = (this.t - pool.birth[i]!) / TRACK_LIFE
        const f = age >= 1 ? 1 : age * age * (3 - 2 * age)
        const k0 = pool.k0[i]!
        const k = k0 + (1 - k0) * f
        arr[i * 3] = k
        arr[i * 3 + 1] = k
        arr[i * 3 + 2] = Math.min(1, k * 1.035 + 0.012)
      }
      attr.needsUpdate = true
    }
  }

  stats(): { foot: number; rut: number } {
    return { foot: this.foot.live, rut: this.rut.live }
  }

  dispose(): void {
    for (const pool of [this.foot, this.rut]) {
      pool.mesh.parent?.remove(pool.mesh)
      pool.mesh.geometry.dispose()
      ;(pool.mesh.material as THREE.Material).dispose()
    }
  }
}

// ------------------------------------------------------------
// СНЕГОПАД: хлопья в коробке вокруг камеры (без аллокаций в кадре)
// ------------------------------------------------------------
export class Snowfall {
  private pts: THREE.Points
  private pos: Float32Array
  private spd: Float32Array
  private ph: Float32Array
  private n: number
  private mat: THREE.PointsMaterial
  private geo: THREE.BufferGeometry
  /** интенсивность 0..1 (фронт погоды) */
  intensity = 0.4
  /** v262 «БУРЯ»: направление ветра (из weather.windDir, баллистика
   * v260) — снег летит ПО ВЕТРУ, а не в безымянную сторону */
  windDirX = 0.9
  windDirZ = 0.44

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra') {
    // v262 «БУРЯ»: пул ×2.2 — в шторме рисуются ВСЕ точки (низ 2000,
    // хай 4000, ультра 6200): плотная стена снега. Обычный снегопад
    // режет прежнюю долю (k·1.1) — вид не меняется, память +30 КБ
    this.n = quality === 'low' ? 2600 : quality === 'high' ? 5000 : 7600
    this.pos = new Float32Array(this.n * 3)
    this.spd = new Float32Array(this.n)
    this.ph = new Float32Array(this.n)
    for (let i = 0; i < this.n; i++) {
      this.pos[i * 3] = (Math.random() - 0.5) * 70
      this.pos[i * 3 + 1] = Math.random() * 34 - 4
      this.pos[i * 3 + 2] = (Math.random() - 0.5) * 70
      this.spd[i] = 1.1 + Math.random() * 1.3
      this.ph[i] = Math.random() * Math.PI * 2
    }
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    this.geo.setDrawRange(0, 0)
    this.mat = new THREE.PointsMaterial({
      map: makeFlakeTexture(), size: 0.17, sizeAttenuation: true, transparent: true,
      depthWrite: false, opacity: 0.92, fog: true, toneMapped: false,
    })
    this.pts = new THREE.Points(this.geo, this.mat)
    this.pts.frustumCulled = false
    scene.add(this.pts)
  }

  update(dt: number, cam: THREE.Vector3, t: number): void {
    const k = this.intensity
    // v262 «БУРЯ»: при k>0.88 — штормовой режим: все частицы (1.1k
    // больше не режет), хлопья крупнее (влажный снег), коробка шире
    // (боковой ветер уносит — рециркулируем раньше), скорость выше
    const storm = k > 0.88
    const want = storm ? this.n : Math.round(this.n * Math.min(1, k * 1.1))
    this.geo.setDrawRange(0, want)
    this.pts.visible = want > 0
    // v262: в шторме хлопья заметно крупнее (влажный снег бурана —
    // крупные хлопья-«лапша»; VLM-пруф v262: при 0.21 на дальней
    // камере плотность потока не читалась)
    this.mat.size = storm ? 0.55 : 0.17
    this.mat.opacity = storm ? 0.95 : 0.92
    if (want <= 0) return
    // ветер живёт порывами: в метель сильнее (как дождь v76);
    // в БУРЮ — до ~16 м/с вдоль направления ветра (снег не падает,
    // а летит почти горизонтально, как в настоящий буран)
    const gust = 0.8 + 0.25 * Math.sin(t * 0.31) + 0.12 * Math.sin(t * 1.7)
    // v263.2 «СНЕЖИНКИ КАК v261» (репорт: «падают странно, вращаются»):
    // в v262 даже обычный снегопад нёс постоянный диагональный ветер
    // 1.4–4.2 м/с — вместе с покачиванием каждая снежинка летела по
    // СПИРАЛИ («вращалась»). Без бури — штиль v261: вертикальное
    // падение с мягким покачиванием; ветер (9–16 м/с) — только в БУРЕ
    const wind = storm ? (9 + 7 * k) * gust : 0.3 * gust
    // единичный вектор ветра (горизонт) — v262 из баллистики
    const wx = this.windDirX, wz = this.windDirZ
    const p = this.pos
    const step = Math.min(dt, 0.05)
    for (let i = 0; i < want; i++) {
      const i3 = i * 3
      const ph = this.ph[i]!
      // v262: в бурю снег почти ГОРИЗОНТАЛЕН — падение медленнее
      // (турбулентность держит хлопья в воздухе), снос по ветру
      p[i3 + 1] -= this.spd[i]! * (storm ? 0.55 : 1) * step
      p[i3] += (wind * wx + Math.sin(t * 1.3 + ph) * 0.45) * step
      p[i3 + 2] += (wind * wz + Math.cos(t * 1.1 + ph * 1.7) * 0.4) * step
      // коробка 70×34×70 вокруг камеры (в бурю 110 м — снос до 16 м/с
      // уносит хлопья быстрее, рециркуляция раньше): упал ниже земли/
      // края — наверх, ПРОТИВ ветра (чтобы поток был равномерным)
      const box = storm ? 55 : 36
      if (p[i3 + 1] < -6 || Math.abs(p[i3]) > box || Math.abs(p[i3 + 2]) > box) {
        p[i3] = (Math.random() - 0.5) * (storm ? 110 : 70) - wx * (storm ? 40 : 0)
        p[i3 + 1] = 26 + Math.random() * 6
        p[i3 + 2] = (Math.random() - 0.5) * (storm ? 110 : 70) - wz * (storm ? 40 : 0)
      }
    }
    this.geo.attributes.position.needsUpdate = true
    this.pts.position.set(cam.x, cam.y, cam.z)
  }

  dispose(): void {
    this.pts.parent?.remove(this.pts)
    this.geo.dispose()
    this.mat.dispose()
  }
}

// ------------------------------------------------------------
// ЗИМНИЙ СВЕТ: летнее состояние суток (daycycle.dayStateAt)
// пересчитывается в зимнее НА МЕСТЕ (без аллокаций — в кадре)
// ------------------------------------------------------------
const _wA = new THREE.Color()

/** День: небо — бледная сталь, горизонт — белёсая дымка, свет от
 *  снежной земли яркий и холодный; солнце ходит НИЗКО (высота ×0.5)
 *  и чуть слабее. Ночь: снег отражает луну — не чернота, а синева
 *  (амбиент ×1.3 летней ночи). Летние ключи не тронуты */
export function winterizeDay(o: DayState): void {
  const n = o.nightK
  const day = 1 - n
  // небо: сталь сверху, белёсая дымка у горизонта (закат остаётся
  // бледно-розовым — 28 % летней зари)
  _wA.setHex(0x7f9cc4)
  o.top.lerp(_wA, 0.55 * day)
  _wA.setHex(0xe6ebf0)
  o.bot.lerp(_wA, 0.72 * day)
  // отражённый от снега свет: яркий холодный «подсвет» снизу
  _wA.setHex(0xb3c2d0)
  o.ambGround.lerp(_wA, 0.85 * day)
  _wA.setHex(0x3c4a5c)
  o.ambGround.lerp(_wA, 0.8 * n)
  _wA.setHex(0xc9d6e2)
  o.ambSky.lerp(_wA, 0.5 * day)
  o.ambI *= 1 + 0.12 * day + 0.3 * n
  // солнце: ниже и белее (зимний диск сквозь морозную дымку)
  o.sunDir.y *= 1 - 0.5 * day
  o.sunDir.normalize()
  o.sunRawDir.y *= 1 - 0.5 * day
  o.sunRawDir.normalize()
  o.sunElev *= 1 - 0.5 * day
  _wA.setHex(0xfff4e6)
  o.sun.lerp(_wA, 0.4 * day)
  o.sunI *= 1 - 0.1 * day
  // «зеркало» (лужи/небо в отражениях) — ледяной оттенок
  _wA.setHex(0xb4c8d6)
  o.waterTint.lerp(_wA, 0.8 * day)
}

// ------------------------------------------------------------
// v240 «СВЕЖИЙ СНЕГ» — вторая порция реализма:
//  • ChimneySmoke — дым из печных труб жилых домов: каждый дом —
//    своя цепочка билбордов (спрайт-текстура мягкого клуба),
//    живёт порывами ветра, у дальних домов виден только лёгкий
//    столб (LOD в один спрайт); в метель дым сильнее сносит;
//  • SnowGlints — блёстки снега на солнце: Points с шейдером
//    «мерцание», распределённые по снежной земле вокруг камеры;
//  • IceFog — ледяной туман: низкие билборды над льдом
//    (море/озеро/пруды/канал ГЭС — по iceTopAt), вечером и в
//    оттепель плотнее, ветер ведёт полосу вдоль берега;
//  • SnowDrift — позёмка: вторая коробка хлопьев ВДОЛЬ земли
//    (низкая, горизонтальная, скорость ветра × 3);
//  • Icicles — сосульки на карнизах жилых домов (низкополигональные
//    конусы, случайная длина — следы оттепелей);
//  • BreathSteam — пар дыхания игрока (клубы перед камерой,
//    чаще в беге, пар виден только на морозе).
// ------------------------------------------------------------

/** центры печных труб жилых домов — заполняет world.buildWorld,
 *  чистит game.dispose (повторные партии) */
export const CHIMNEY_SPOTS: { x: number; y: number; z: number }[] = []

/** пар дыхания перед камерой: печатает PlayerController */
export interface BreathPuff { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; power: number }

function makeSmokeTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const g = cv.getContext('2d')!
  const r = lcg(4242)
  // мягкий клуб: 4-слойное пятно с рваным краем
  for (let layer = 0; layer < 4; layer++) {
    const cx = 64 + (r() - 0.5) * 26, cy = 64 + (r() - 0.5) * 26
    const rad = 30 + r() * 22
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, rad)
    grad.addColorStop(0, `rgba(255,255,255,${0.16 + layer * 0.05})`)
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function makeFogTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = 256; cv.height = 128
  const g = cv.getContext('2d')!
  // широкое мягкое «облако»: эллиптический градиент с рваным краем
  for (let i = 0; i < 5; i++) {
    const cx = 128 + (lcg(900 + i)() - 0.5) * 70, cy = 64 + (lcg(910 + i)() - 0.5) * 24
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 70 + i * 9)
    grad.addColorStop(0, 'rgba(255,255,255,0.12)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 256, 128)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** JS-smoothstep (для плавных фейдов без GLSL) */
function ss(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** дым из печных труб: до 48 «топящихся» домов × цепочка из 6 клубов;
 *  клуб рождается у оголовка трубы, расширяется, разгоняется ветром
 *  (в метель сносит сильнее) и растворяется; дальние дома — LOD:
 *  видны только свежие клубы. Билборды по кватерниону камеры */
export class ChimneySmoke {
  private quads: THREE.Mesh[] = []
  private data: { hx: number; hy: number; hz: number; x: number; y: number; z: number; age: number; life: number; seed: number; step: number; far: boolean }[] = []
  private plane: THREE.PlaneGeometry
  private t = 0
  /** v241: «топящиеся» дома (для проталин ChimneyMelt) */
  private warmHomes: { x: number; y: number; z: number }[] = []

  /** v241: координаты труб, над которыми идёт дым (проталины) */
  warm(): { x: number; y: number; z: number }[] { return this.warmHomes }

  constructor(scene: THREE.Scene, homes: { x: number; y: number; z: number }[]) {
    this.plane = new THREE.PlaneGeometry(1, 1)
    const base = new THREE.MeshBasicMaterial({
      map: makeSmokeTexture(), transparent: true, depthWrite: false,
      color: 0xdde5ec, fog: true, toneMapped: false, opacity: 0,
    })
    // детерминированный отбор «топящихся» домов (72%) — без random,
    // чтобы пруфы между сборками совпадали
    const warm: { x: number; y: number; z: number }[] = []
    for (let i = 0; i < homes.length && warm.length < 48; i++) {
      if (((Math.imul(i + 1, 2654435761) >>> 0) % 100) < 72) warm.push(homes[i]!)
    }
    this.warmHomes = warm
    const CH = 6
    for (let h = 0; h < warm.length; h++) {
      const home = warm[h]!
      for (let c = 0; c < CH; c++) {
        const mesh = new THREE.Mesh(this.plane, base.clone())
        mesh.frustumCulled = false
        mesh.matrixAutoUpdate = false
        mesh.renderOrder = 6
        scene.add(mesh)
        this.quads.push(mesh)
        this.data.push({
          hx: home.x, hy: home.y, hz: home.z, x: home.x, y: home.y, z: home.z,
          age: (c / CH) * 7 + (h % 13) * 0.13,
          life: 6 + (c % 3) * 0.9,
          seed: ((h * 31 + c * 17) % 64) / 64,
          step: c, far: false,
        })
      }
    }
    base.dispose() // клоны собрали текстуру/настройки — сам больше не нужен
  }

  update(dt: number, cam: THREE.Vector3, camQ: THREE.Quaternion, windX: number, windZ: number, snowK: number, nightK: number): void {
    this.t += dt
    const gust = 1 + 0.28 * Math.sin(this.t * 0.37) + 0.14 * Math.sin(this.t * 1.31)
    const wind = (0.9 + 2.6 * snowK) * gust
    const dim = 0.7 + 0.3 * (1 - nightK)
    for (let i = 0; i < this.data.length; i++) {
      const d = this.data[i]!
      const q = this.quads[i]!
      d.age += dt
      if (d.age >= d.life) { d.age -= d.life; d.x = d.hx; d.y = d.hy; d.z = d.hz }
      const k = d.age / d.life
      // ветер разгоняет клуб по мере расширения (площадь растёт)
      d.x += windX * wind * (0.3 + 0.8 * k) * dt
      d.z += windZ * wind * (0.3 + 0.8 * k) * dt
      d.y += (0.62 + d.seed * 0.25) * (1 - 0.45 * k) * dt
      const dx = d.x - cam.x, dz = d.z - cam.z
      const far = dx * dx + dz * dz > 57600 // 240²
      d.far = far
      // LOD: дальний дом — только свежие клубы (старые уже не видны)
      const show = !far || d.step < 3
      q.visible = show
      if (!show) continue
      const s = 0.75 + 2.3 * k
      q.position.set(d.x, d.y + k * 0.3, d.z)
      q.scale.setScalar(s)
      q.quaternion.copy(camQ)
      q.updateMatrix()
      const m = q.material as THREE.MeshBasicMaterial
      m.opacity = 0.34 * ss(0, 0.09, k) * (1 - ss(0.5, 1, k)) * (far ? 0.8 : 1) * dim
    }
  }

  dispose(): void {
    for (const q of this.quads) {
      q.parent?.remove(q)
      ;(q.material as THREE.Material).dispose()
    }
    this.plane.dispose()
    this.quads.length = 0
    this.data.length = 0
  }
}

/** блёстки снега на солнце: точки ПРИВЯЗАНЫ к земле (мировые
 *  координаты), мерцание — по фазе точки (резкие искры, не глоу);
 *  яркость падает в метель и ночью; далёкие точки пересеиваются
 *  вокруг камеры каждые 0.45 с */
export class SnowGlints {
  private pts: THREE.Points
  private geo: THREE.BufferGeometry
  private mat: THREE.ShaderMaterial
  private pos: Float32Array
  private n: number
  private reseedT = 0
  private groundAt: (x: number, z: number, feetY?: number) => number

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra',
    groundAt: (x: number, z: number, feetY?: number) => number) {
    this.groundAt = groundAt
    this.n = quality === 'low' ? 140 : quality === 'high' ? 300 : 460
    this.pos = new Float32Array(this.n * 3)
    const seed = new Float32Array(this.n)
    for (let i = 0; i < this.n; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 2.5 + Math.random() * 24
      this.pos[i * 3] = Math.cos(a) * r
      this.pos[i * 3 + 1] = -999
      this.pos[i * 3 + 2] = Math.sin(a) * r
      seed[i] = Math.random()
    }
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    this.geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uK: { value: 0 } },
      vertexShader: /* glsl */`
        uniform float uT; uniform float uK;
        attribute float aSeed;
        varying float vTw; varying float vFade;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d = max(1.0, -mv.z);
          float tw = 0.5 + 0.5 * sin(uT * (3.0 + aSeed * 6.0) + aSeed * 87.0);
          vTw = pow(tw, 6.0);
          vFade = smoothstep(34.0, 10.0, d) * uK;
          gl_PointSize = (14.0 + aSeed * 20.0) / d * (0.6 + vTw);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying float vTw; varying float vFade;
        void main() {
          float a = smoothstep(0.5, 0.08, length(gl_PointCoord - 0.5));
          float k = a * vTw * vFade;
          if (k < 0.004) discard;
          gl_FragColor = vec4(vec3(1.0, 0.97, 0.88) * k, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
    this.pts = new THREE.Points(this.geo, this.mat)
    this.pts.frustumCulled = false
    scene.add(this.pts)
  }

  update(dt: number, cam: THREE.Vector3, k: number, t: number): void {
    this.mat.uniforms.uT!.value = t
    this.mat.uniforms.uK!.value = k
    this.pts.visible = k > 0.02
    if (!this.pts.visible) return
    this.reseedT += dt
    if (this.reseedT < 0.45) return
    this.reseedT = 0
    // пересеять уехавшие за 30 м точки в кольцо 3..26 м вокруг камеры
    const p = this.pos
    for (let i = 0; i < this.n; i++) {
      const i3 = i * 3
      const dx = p[i3]! - cam.x, dz = p[i3 + 2]! - cam.z
      if (dx * dx + dz * dz < 900 && p[i3 + 1]! > -900) continue
      const a = Math.random() * Math.PI * 2
      const r = 3 + Math.random() * 23
      const x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r
      p[i3] = x
      p[i3 + 1] = this.groundAt(x, z, cam.y) + 0.02 + Math.random() * 0.05
      p[i3 + 2] = z
    }
    this.geo.attributes.position.needsUpdate = true
  }

  dispose(): void {
    this.pts.parent?.remove(this.pts)
    this.geo.dispose()
    this.mat.dispose()
  }
}

/** ледяной туман («пар») над замёрзшей водой: широкие низкие
 *  билборды блуждают над льдом (по iceTopAt), плотнее в сумерках
 *  и в оттепель-метель; вдали от воды — сами гаснут */
export class IceFog {
  private quads: THREE.Mesh[] = []
  private data: { x: number; y: number; z: number; w: number; h: number; seed: number; ph: number }[] = []
  private plane: THREE.PlaneGeometry
  private t = 0
  private iceTopAt: (x: number, z: number) => number | null

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra',
    iceTopAt: (x: number, z: number) => number | null) {
    this.iceTopAt = iceTopAt
    const N = quality === 'low' ? 14 : quality === 'high' ? 24 : 34
    this.plane = new THREE.PlaneGeometry(1, 1)
    const base = new THREE.MeshBasicMaterial({
      map: makeFogTexture(), transparent: true, depthWrite: false,
      color: 0xe3edf5, fog: true, toneMapped: false, opacity: 0,
    })
    for (let i = 0; i < N; i++) {
      const q = new THREE.Mesh(this.plane, base.clone())
      q.visible = false
      q.frustumCulled = false
      q.matrixAutoUpdate = false
      q.renderOrder = 5
      scene.add(q)
      this.quads.push(q)
      this.data.push({
        x: 0, y: 0, z: 0,
        w: 10 + Math.random() * 12, h: 2.2 + Math.random() * 1.6,
        seed: Math.random(), ph: Math.random() * 6.28,
      })
    }
    base.dispose()
  }

  /** высадить патч над льдом рядом с камерой (до 10 проб) */
  private reseat(d: { x: number; y: number; z: number; w: number; h: number; seed: number; ph: number }, cam: THREE.Vector3): boolean {
    for (let tries = 0; tries < 10; tries++) {
      const a = Math.random() * Math.PI * 2
      const r = 6 + Math.random() * 46
      const x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r
      const ice = this.iceTopAt(x, z)
      if (ice === null) continue
      d.x = x
      d.z = z
      d.y = ice + 0.5 + d.seed * 1.2
      return true
    }
    return false
  }

  update(dt: number, cam: THREE.Vector3, k: number, windX: number, windZ: number): void {
    this.t += dt
    for (let i = 0; i < this.data.length; i++) {
      const d = this.data[i]!
      const q = this.quads[i]!
      d.x += windX * 0.5 * dt
      d.z += windZ * 0.5 * dt
      const dx = d.x - cam.x, dz = d.z - cam.z
      if (dx * dx + dz * dz > 4096) { // 64² — уплыл за видимость
        if (!this.reseat(d, cam)) { q.visible = false; continue }
      } else if (!q.visible && !this.reseat(d, cam)) {
        q.visible = false
        continue
      }
      q.visible = k > 0.03
      if (!q.visible) continue
      const pulse = 0.75 + 0.25 * Math.sin(this.t * (0.2 + d.seed * 0.2) + d.ph)
      q.position.set(d.x, d.y + Math.sin(this.t * 0.3 + d.ph) * 0.15, d.z)
      q.scale.set(d.w, d.h, 1)
      q.rotation.y = Math.atan2(cam.x - d.x, cam.z - d.z)
      q.updateMatrix()
      ;(q.material as THREE.MeshBasicMaterial).opacity = (0.05 + 0.10 * k) * pulse
    }
  }

  dispose(): void {
    for (const q of this.quads) {
      q.parent?.remove(q)
      ;(q.material as THREE.Material).dispose()
    }
    this.plane.dispose()
    this.quads.length = 0
    this.data.length = 0
  }
}

/** позёмка: плоское облако хлопьев, летящих ВДОЛЬ земли по ветру
 *  (коробка 88×3×88 следует за камерой; перенос через край — на
 *  наветренную сторону, плотность растёт в метель) */
export class SnowDrift {
  private pts: THREE.Points
  private pos: Float32Array
  private ph: Float32Array
  private n: number
  private geo: THREE.BufferGeometry
  private mat: THREE.PointsMaterial

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra') {
    this.n = quality === 'low' ? 350 : quality === 'high' ? 800 : 1300
    this.pos = new Float32Array(this.n * 3)
    this.ph = new Float32Array(this.n)
    for (let i = 0; i < this.n; i++) {
      this.pos[i * 3] = (Math.random() - 0.5) * 88
      this.pos[i * 3 + 1] = Math.random() * 2.8
      this.pos[i * 3 + 2] = (Math.random() - 0.5) * 88
      this.ph[i] = Math.random() * Math.PI * 2
    }
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    this.geo.setDrawRange(0, 0)
    this.mat = new THREE.PointsMaterial({
      map: makeFlakeTexture(), size: 0.11, sizeAttenuation: true, transparent: true,
      depthWrite: false, opacity: 0.55, fog: true, toneMapped: false,
    })
    this.pts = new THREE.Points(this.geo, this.mat)
    this.pts.frustumCulled = false
    scene.add(this.pts)
  }

  update(dt: number, cam: THREE.Vector3, windX: number, windZ: number, k: number, t: number): void {
    const want = Math.round(this.n * Math.min(1, Math.max(0, k)))
    this.geo.setDrawRange(0, want)
    this.pts.visible = want > 0
    if (want <= 0) return
    const spd = 2.2 + 7.5 * k
    const p = this.pos
    const step = Math.min(dt, 0.05)
    for (let i = 0; i < want; i++) {
      const i3 = i * 3
      const ph = this.ph[i]!
      p[i3] += (windX * spd + Math.sin(t * 1.7 + ph) * 0.7) * step
      p[i3 + 2] += (windZ * spd + Math.cos(t * 1.3 + ph * 1.3) * 0.7) * step
      p[i3 + 1] += Math.sin(t * 2.1 + ph * 2.0) * 0.3 * step
      if (p[i3 + 1]! < 0) p[i3 + 1] = 2.6
      if (p[i3 + 1]! > 3.2) p[i3 + 1] = 0.2
      if (p[i3]! > 44) p[i3] -= 88
      else if (p[i3]! < -44) p[i3] += 88
      if (p[i3 + 2]! > 44) p[i3 + 2] -= 88
      else if (p[i3 + 2]! < -44) p[i3 + 2] += 88
    }
    this.geo.attributes.position.needsUpdate = true
    this.pts.position.set(cam.x, cam.y - 1.5, cam.z)
  }

  dispose(): void {
    this.pts.parent?.remove(this.pts)
    this.geo.dispose()
    this.mat.dispose()
  }
}

/** пар дыхания игрока: маленький пул билбордов; печатает
 *  PlayerController (onBreath) — чаще и плотнее в беге, пар
 *  поднимается и тает за ~1 с */
export class BreathSteam {
  private quads: THREE.Mesh[] = []
  private data: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; power: number }[] = []
  private plane: THREE.PlaneGeometry
  private cur = 0
  private readonly N = 12

  constructor(scene: THREE.Scene) {
    this.plane = new THREE.PlaneGeometry(1, 1)
    const base = new THREE.MeshBasicMaterial({
      map: makeSmokeTexture(), transparent: true, depthWrite: false,
      color: 0xeef4f8, fog: true, toneMapped: false, opacity: 0,
    })
    for (let i = 0; i < this.N; i++) {
      const q = new THREE.Mesh(this.plane, base.clone())
      q.visible = false
      q.frustumCulled = false
      q.matrixAutoUpdate = false
      q.renderOrder = 7
      scene.add(q)
      this.quads.push(q)
      this.data.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 9, life: 1, power: 0 })
    }
    base.dispose()
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, power: number): void {
    const i = this.cur
    this.cur = (this.cur + 1) % this.N
    const d = this.data[i]!
    d.x = x; d.y = y; d.z = z
    d.vx = vx; d.vy = vy; d.vz = vz
    d.age = 0
    d.life = 0.9 + 0.35 * power
    d.power = power
  }

  update(dt: number, cam: THREE.Vector3, camQ: THREE.Quaternion): void {
    for (let i = 0; i < this.N; i++) {
      const d = this.data[i]!
      const q = this.quads[i]!
      if (d.age >= d.life) { q.visible = false; continue }
      d.age += dt
      if (d.age >= d.life) { q.visible = false; continue }
      const k = d.age / d.life
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.z += d.vz * dt
      d.vx -= d.vx * 0.55 * dt
      d.vz -= d.vz * 0.55 * dt
      d.vy += 0.12 * dt // тёплый пар всплывает
      q.visible = true
      const s = (0.10 + 0.42 * k) * (0.7 + 0.5 * d.power)
      q.position.set(d.x, d.y, d.z)
      q.scale.setScalar(s)
      q.quaternion.copy(camQ)
      q.updateMatrix()
      ;(q.material as THREE.MeshBasicMaterial).opacity = 0.30 * d.power * ss(0, 0.12, k) * (1 - k)
    }
  }

  dispose(): void {
    for (const q of this.quads) {
      q.parent?.remove(q)
      ;(q.material as THREE.Material).dispose()
    }
    this.plane.dispose()
    this.quads.length = 0
    this.data.length = 0
  }
}

/** кромка кровли — линия роста сосулек (заполняет world.ts addGableRoof) */
export interface IcicleEave { x1: number; z1: number; x2: number; z2: number; y: number }

/** сосульки на КРАЯХ КРОВЛИ. v244 «СОСУЛЬКИ ВИДНЫ» (репорт: «сосульки
 *  я не увидел»). Причина невидимости: их вешали на линию СТЕНЫ
 *  (y = верх стены) — они росли ВНУТРИ стены под свесом кровли, и с
 *  земли виднелась половинка конуса радиусом 3,5 см. Теперь:
 *  • линия роста — нижняя кромка ската, выступающая ЗА стену
 *    (addGableRoof пишет обе кромки С/Ю);
 *  • плотный ряд с прозодами (шаг 0,24 м, ~74% занято) — как после
 *    настоящей оттепели; длина 0,14–0,46 м, каждый ~9-й — длинная
 *    0,55–1,05 м; основание 3–8 см;
 *  • форма не «игла»: утолщение у основания и рёбра натекания;
 *  • лёд голубее и контрастнее белого снега, блик жёстче;
 *  • пул разбит на ячейки 200 м — город за спиной не рисует свои
 *    тысячи сосулек (frustum-куллинг по ячейке).
 *  Детерминировано по позиции (хэш вместо Math.random — пруфы между
 *  сборками совпадают). Материал — лёд, «снежный» проход его не
 *  трогает (__noSnow). Возвращает группу InstancedMesh-ячеек */
export function buildIcicles(scene: THREE.Scene, eaves: IcicleEave[], density = 1): THREE.Group {
  const group = new THREE.Group()
  group.name = 'icicles'
  // геометрия: конус 5 граней, 2 сегмента по высоте; профиль по
  // высоте — толстое основание, сужение к острию, рёбра натекания
  const geo = new THREE.ConeGeometry(1, 1, 5, 2, true)
  {
    const p = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) + 0.5          // 0 = основание, 1 = остриё
      const k = Math.pow(1 - t, 0.62) * (1 + 0.16 * Math.sin(t * Math.PI * 4.5))
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k)
    }
    geo.rotateX(Math.PI)      // остриё вниз
    geo.translate(0, -0.5, 0) // основание в y=0, остриё в y=-1
    geo.computeVertexNormals()
  }
  const mat = new THREE.MeshPhongMaterial({
    color: 0x86b4d8, shininess: 170, specular: 0xffffff,
    transparent: true, opacity: 0.9,
  })
  ;(mat as unknown as { __noSnow?: boolean }).__noSnow = true
  const det = (a: number, b: number): number => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return v - Math.floor(v)
  }
  const cells = new Map<number, THREE.Matrix4[]>()
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  let total = 0
  const step = 0.24 / Math.max(0.35, Math.min(1.5, density))
  for (let e = 0; e < eaves.length; e++) {
    const ev = eaves[e]!
    const dx = ev.x2 - ev.x1, dz = ev.z2 - ev.z1
    const len = Math.hypot(dx, dz)
    if (len < 0.3) continue
    const ux = dx / len, uz = dz / len
    const n = Math.floor(len / step)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5 + (det(e * 1.3 + i, 7.1) - 0.5) * 0.7) * step
      if (t > len) continue
      const x = ev.x1 + ux * t, z = ev.z1 + uz * t
      if (det(x * 3.7, z * 5.1) < 0.26) continue   // прозод в ряду
      const long = det(x * 1.9 + 3, z * 2.3 - 5) > 0.91
      const L = long ? 0.55 + det(z, x) * 0.5 : 0.14 + det(x * 7.3, z * 6.1) * 0.32
      const rad = 0.028 + det(x * 11.1, z * 13.7) * 0.042 + (long ? 0.012 : 0)
      p.set(x, ev.y + 0.02, z)
      s.set(rad, L, rad)
      m.compose(p, q, s)
      const key = Math.floor(x / 200) * 1000 + Math.floor(z / 200)
      let arr = cells.get(key)
      if (!arr) { arr = []; cells.set(key, arr) }
      arr.push(m.clone())
      total++
    }
  }
  for (const arr of cells.values()) {
    const im = new THREE.InstancedMesh(geo, mat, arr.length)
    for (let i = 0; i < arr.length; i++) im.setMatrixAt(i, arr[i]!)
    im.instanceMatrix.needsUpdate = true
    im.castShadow = false
    im.receiveShadow = false
    im.computeBoundingSphere()
    group.add(im)
  }
  scene.add(group)
  console.log('[winter] v244 сосульки:', total, 'шт на', eaves.length, 'кромках | ячеек:', cells.size)
  return group
}

// ------------------------------------------------------------
// v241 «СНЕГ ИДЁТ» — третья порция зимнего реализма:
//  • SunHalo — атмосферное гало: кольцо 22° вокруг низкого
//    солнца + верхний столб + «ложные солнца» по бокам; ночью
//    тот же эффект вокруг луны (лунное гало в мороз);
//  • SnowShed — снег валится с веток деревьев порывами
//    (сильнее в метель);
//  • VehicleExhaust — выхлоп из глушителей моторных машин:
//    плотный тёмный клуб на газу, ленивый дымок на холостых;
//  • ChimneyMelt — проталины у топящихся труб (тёмные пятна
//    на снегу под столбами дыма);
//  • звериное дыхание — пар из ноздрей (печатается из
//    onTrack-хука в общий пул BreathSteam);
//  • whiteout — в метель дальний план растворяется в белую
//    мглу (сжатие fog в game.ts по snowK).
// ------------------------------------------------------------

/** мягкое кольцо гало с резким внутренним краем (22° — минимум
 *  отклонения света в ледяных призмах) */
function makeHaloRingTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const g = cv.getContext('2d')!
  const cx = 128, cy = 128
  const rad = 104
  const outer = g.createRadialGradient(cx, cy, 0, cx, cy, rad + 26)
  outer.addColorStop(0, 'rgba(255,255,255,0)')
  outer.addColorStop(0.76, 'rgba(255,255,255,0)')
  outer.addColorStop((rad - 5) / (rad + 26), 'rgba(255,244,214,0.9)')
  outer.addColorStop(rad / (rad + 26), 'rgba(255,244,214,0.5)')
  outer.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = outer
  g.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** вертикальный столб света над солнцем (солнечный столб) */
function makeHaloColumnTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = 64; cv.height = 256
  const g = cv.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0, 'rgba(255,246,220,0.85)')
  grad.addColorStop(0.25, 'rgba(255,246,220,0.35)')
  grad.addColorStop(0.6, 'rgba(255,246,220,0.08)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 256)
  // мягкие края по X (вырезаем бока)
  const gx = g.createLinearGradient(0, 0, 64, 0)
  gx.addColorStop(0, 'rgba(0,0,0,1)')
  gx.addColorStop(0.5, 'rgba(0,0,0,0)')
  gx.addColorStop(1, 'rgba(0,0,0,1)')
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = gx
  g.fillRect(0, 0, 64, 256)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** атмосферное гало: кольцо 22° + солнечный столб + ложные
 *  солнца. Днём — вокруг солнца, морозной ночью — вокруг луны.
 *  Сила зависит от мороза и чистоты неба (в метель гало нет) */
export class SunHalo {
  private ring: THREE.Mesh
  private ringMat: THREE.MeshBasicMaterial
  private column: THREE.Mesh
  private colMat: THREE.MeshBasicMaterial
  private dogs: THREE.Mesh[] = []
  private dogMat: THREE.MeshBasicMaterial

  constructor(scene: THREE.Scene) {
    this.ringMat = new THREE.MeshBasicMaterial({
      map: makeHaloRingTexture(), transparent: true, depthWrite: false,
      depthTest: true, fog: false, toneMapped: false, opacity: 0,
      blending: THREE.AdditiveBlending,
    })
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.ringMat)
    this.ring.frustumCulled = false
    this.ring.renderOrder = -50
    scene.add(this.ring)

    this.colMat = new THREE.MeshBasicMaterial({
      map: makeHaloColumnTexture(), transparent: true, depthWrite: false,
      depthTest: true, fog: false, toneMapped: false, opacity: 0,
      blending: THREE.AdditiveBlending,
    })
    this.column = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.colMat)
    this.column.frustumCulled = false
    this.column.renderOrder = -51
    scene.add(this.column)

    this.dogMat = new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, depthTest: true,
      fog: false, toneMapped: false, opacity: 0, blending: THREE.AdditiveBlending,
    })
    for (let i = 0; i < 2; i++) {
      const dog = new THREE.Mesh(new THREE.CircleGeometry(1, 20), this.dogMat)
      dog.frustumCulled = false
      dog.renderOrder = -49
      scene.add(dog)
      this.dogs.push(dog)
    }
  }

  /** k — сила гало 0..1 (мороз + чистое небо) */
  update(cam: THREE.Vector3, camQ: THREE.Quaternion, lightDir: THREE.Vector3,
    k: number, t: number, sunElev: number, nightK: number): void {
    const night = nightK > 0.6 && sunElev < -0.06
    const visible = k > 0.04 && (sunElev > 0.04 || (night && lightDir.y > 0.12))
    this.ring.visible = this.column.visible = visible
    for (const d of this.dogs) d.visible = false
    if (!visible) return
    // билборды на 380 м по направлению на светило
    const c = lightDir.clone().multiplyScalar(380).add(cam)
    const shimmer = 0.85 + 0.15 * Math.sin(t * 0.9)
    this.ring.position.copy(c)
    this.ring.quaternion.copy(camQ)
    this.ringMat.opacity = 0.16 * k * shimmer * (night ? 0.6 : 1)
    this.ring.scale.setScalar(150 * (0.96 + 0.06 * Math.sin(t * 0.53)))
    this.column.position.copy(c)
    this.column.quaternion.copy(camQ)
    this.colMat.opacity = 0.10 * k * (night ? 0.5 : 1)
    // ложные солнца: только днём, солнце низко (5°..30°) и небо
    // чистое — два пятна на кольце на высоте солнца
    if (!night && sunElev > 0.05 && sunElev < 0.5 && k > 0.35) {
      const yaw = Math.atan2(lightDir.x, lightDir.z)
      const rx = Math.cos(yaw), rz = -Math.sin(yaw)
      const R = 380 * Math.tan(22 * Math.PI / 180)
      for (let i = 0; i < 2; i++) {
        const sgn = i === 0 ? 1 : -1
        const dog = this.dogs[i]!
        dog.position.set(c.x + rx * R * sgn, c.y, c.z + rz * R * sgn)
        dog.quaternion.copy(camQ)
        dog.scale.setScalar(6 + 2 * Math.sin(t * 0.7 + i * 2.1))
        dog.visible = true
      }
      this.dogMat.opacity = 0.13 * k
    }
  }

  dispose(): void {
    for (const m of [this.ring, this.column, ...this.dogs]) {
      m.parent?.remove(m)
      m.geometry.dispose()
    }
    this.ringMat.map?.dispose()
    this.colMat.map?.dispose()
    this.ringMat.dispose()
    this.colMat.dispose()
    this.dogMat.dispose()
  }
}

/** снег с веток: пул хлопьев, «шапки» сбрасываются порывами
 *  ветра (в метель чаще) и проехавшими машинами (shake).
 *  v244 ФИКС: раньше точки брались из NATURE_SPOTS (старый лес,
 *  удалённый ещё в v217) и высота хлопьев считалась от ВЫСОТЫ
 *  ЗЕМЛИ над морем (h·0.55..0.9 — под землёй): снег «с веток» был
 *  не виден. Теперь список — реальные пихты v244 (setTrees:
 *  основание ствола и высота кроны), хлопья сыплются из кроны */
export class SnowShed {
  private pts: THREE.Points
  private pos: Float32Array
  private vel: Float32Array
  private life: Float32Array
  private n: number
  private geo: THREE.BufferGeometry
  private mat: THREE.PointsMaterial
  private spots: { x: number; z: number; base: number; top: number }[]
  private burstT = 2

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra',
    spots: { x: number; z: number; base: number; top: number }[]) {
    this.spots = spots.filter(s => s.top > 2)   // только деревья с кроной
    this.n = quality === 'low' ? 250 : quality === 'high' ? 600 : 900
    this.pos = new Float32Array(this.n * 3)
    this.vel = new Float32Array(this.n * 3)
    this.life = new Float32Array(this.n)
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    this.geo.setDrawRange(0, 0)
    this.mat = new THREE.PointsMaterial({
      map: makeFlakeTexture(), size: 0.16, sizeAttenuation: true, transparent: true,
      depthWrite: false, opacity: 0.85, fog: true, toneMapped: false,
    })
    this.pts = new THREE.Points(this.geo, this.mat)
    this.pts.frustumCulled = false
    scene.add(this.pts)
  }

  /** v244: реальные деревья (пихты посажены после загрузки кита —
   *  в конструкторе их ещё нет); base — высота земли, top — высота кроны, м */
  setTrees(trees: { x: number; z: number; base: number; top: number }[]): void {
    this.spots = trees.filter(s => s.top > 2 && isFinite(s.base))
  }

  /** внешний толчок: машина проехала под деревом (game.ts) */
  shake(x: number, z: number, power = 1): void {
    this.burst(x, z, power)
  }

  private burst(x: number, z: number, power: number): void {
    let made = 0
    for (const s of this.spots) {
      if (made >= 12) break
      const dx = s.x - x, dz = s.z - z
      if (dx * dx + dz * dz > 576) continue
      const take = Math.min(24, Math.floor(this.n * 0.03 * power))
      for (let j = 0; j < take; j++) {
        const i = this.findDead()
        if (i < 0) return
        const i3 = i * 3
        const a = Math.random() * Math.PI * 2
        const r = Math.random() * Math.max(0.8, s.top * 0.24)
        this.pos[i3] = s.x + Math.cos(a) * r
        this.pos[i3 + 1] = s.base + s.top * (0.55 + Math.random() * 0.35)
        this.pos[i3 + 2] = s.z + Math.sin(a) * r
        this.vel[i3] = (Math.random() - 0.5) * 1.2 * power
        this.vel[i3 + 1] = -0.2 - Math.random() * 0.4
        this.vel[i3 + 2] = (Math.random() - 0.5) * 1.2 * power
        this.life[i] = 1
      }
      made++
    }
  }

  private findDead(): number {
    for (let t = 0; t < 6; t++) {
      const i = (Math.random() * this.n) | 0
      if (this.life[i]! <= 0) return i
    }
    for (let i = 0; i < this.n; i++) if (this.life[i]! <= 0) return i
    return -1
  }

  update(dt: number, cam: THREE.Vector3, windK: number, t: number): void {
    // авто-порывы: в метель чаще и сильнее
    this.burstT -= dt
    if (this.burstT <= 0) {
      this.burstT = 4 + Math.random() * 6 / (0.25 + windK)
      const a = Math.random() * Math.PI * 2
      const r = 12 + Math.random() * 26
      this.burst(cam.x + Math.cos(a) * r, cam.z + Math.sin(a) * r, 0.7 + windK)
    }
    let alive = 0
    const p = this.pos, v = this.vel, lf = this.life
    for (let i = 0; i < this.n; i++) {
      if (lf[i]! <= 0) { this.pos[i * 3 + 1] = -999; continue }
      const i3 = i * 3
      lf[i] -= dt * 0.55
      if (lf[i]! <= 0) { p[i3 + 1] = -999; continue }
      p[i3] += (v[i3]! + Math.sin(t * 1.9 + i) * 0.5) * dt
      p[i3 + 1] += v[i3 + 1]! * dt
      p[i3 + 2] += (v[i3 + 2]! + Math.cos(t * 1.7 + i * 1.3) * 0.5) * dt
      v[i3 + 1] -= 0.35 * dt
      if (p[i3 + 1]! < cam.y - 14) { lf[i] = 0; p[i3 + 1] = -999; continue }
      alive++
    }
    // компактный drawRange: живые хлопья сжаты к началу (swap)
    if (alive > 0) {
      let w = 0
      for (let i = 0; i < this.n; i++) {
        if (lf[i]! <= 0) continue
        if (i !== w) {
          const a = i * 3, b = w * 3
          for (let c = 0; c < 3; c++) {
            p[b + c] = p[a + c]!
            v[b + c] = v[a + c]!
          }
          lf[w] = lf[i]!
        }
        w++
      }
      this.geo.setDrawRange(0, w)
    } else this.geo.setDrawRange(0, 0)
    this.geo.attributes.position.needsUpdate = true
    this.pts.visible = alive > 0
  }

  dispose(): void {
    this.pts.parent?.remove(this.pts)
    this.geo.dispose()
    this.mat.dispose()
  }
}

/** выхлоп моторных машин зимой: клубы из глушителей — тёмный
 *  плотный на газу, светлый ленивый дымок на холостых */
export class VehicleExhaust {
  private quads: THREE.Mesh[] = []
  private data: { age: number; life: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; dark: number }[] = []
  private plane: THREE.PlaneGeometry
  private cur = 0
  private readonly N: number

  constructor(scene: THREE.Scene, maxVehicles: number) {
    this.N = Math.max(8, maxVehicles * 3)
    this.plane = new THREE.PlaneGeometry(1, 1)
    const base = new THREE.MeshBasicMaterial({
      map: makeSmokeTexture(), transparent: true, depthWrite: false,
      color: 0xcfd6dc, fog: true, toneMapped: false, opacity: 0,
    })
    for (let i = 0; i < this.N; i++) {
      const q = new THREE.Mesh(this.plane, base.clone())
      q.visible = false
      q.frustumCulled = false
      q.matrixAutoUpdate = false
      q.renderOrder = 6
      scene.add(q)
      this.quads.push(q)
      this.data.push({ age: 9, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dark: 0 })
    }
    base.dispose()
  }

  /** печать клуба: thr — газ 0..1, moving — машина едет */
  emit(x: number, y: number, z: number, yaw: number, thr: number, moving: boolean): void {
    const i = this.cur
    this.cur = (this.cur + 1) % this.N
    const d = this.data[i]!
    d.x = x; d.y = y; d.z = z
    // снос назад по ходу (выхлоп остаётся позади машины)
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
    d.vx = fx * (0.3 + thr * 1.6) + (Math.random() - 0.5) * 0.2
    d.vz = fz * (0.3 + thr * 1.6) + (Math.random() - 0.5) * 0.2
    d.vy = 0.5 + thr * 0.8 + (moving ? 0.2 : 0)
    d.age = 0
    d.life = 0.8 + thr * 0.9
    d.dark = thr
  }

  update(dt: number, camQ: THREE.Quaternion): void {
    for (let i = 0; i < this.N; i++) {
      const d = this.data[i]!
      const q = this.quads[i]!
      if (d.age >= d.life) { q.visible = false; continue }
      d.age += dt
      if (d.age >= d.life) { q.visible = false; continue }
      const k = d.age / d.life
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt
      d.vx -= d.vx * 0.8 * dt; d.vz -= d.vz * 0.8 * dt
      d.vy += 0.25 * dt
      q.visible = true
      const s = (0.16 + 0.55 * k) * (0.8 + d.dark * 0.6)
      q.position.set(d.x, d.y, d.z)
      q.scale.setScalar(s)
      q.quaternion.copy(camQ)
      q.updateMatrix()
      const m = q.material as THREE.MeshBasicMaterial
      m.opacity = (0.26 - 0.10 * d.dark) * ss(0, 0.15, k) * (1 - ss(0.55, 1, k))
      m.color.setRGB(0.82 - 0.30 * d.dark, 0.84 - 0.32 * d.dark, 0.86 - 0.33 * d.dark)
    }
  }

  dispose(): void {
    for (const q of this.quads) {
      q.parent?.remove(q)
      ;(q.material as THREE.Material).dispose()
    }
    this.plane.dispose()
    this.quads.length = 0
    this.data.length = 0
  }
}

/** проталины у топящихся труб: тёмные «мокрые» пятна на снегу
 *  под столбами дыма — там, где топят печь, снег подтаял и
 *  утоптан. Декали-билборды чуть выше земли, полигонально
 *  дешёвые; рисуются под следами (renderOrder ниже) */
export class ChimneyMelt {
  private quads: THREE.Mesh[] = []
  private tex: THREE.CanvasTexture
  private plane: THREE.PlaneGeometry

  constructor(scene: THREE.Scene, homes: { x: number; y: number; z: number }[],
    groundAt: (x: number, z: number, feetY?: number) => number) {
    this.plane = new THREE.PlaneGeometry(1, 1)
    this.tex = makeMeltTexture()
    const base = new THREE.MeshBasicMaterial({
      map: this.tex, transparent: true, depthWrite: false,
      fog: true, toneMapped: false, opacity: 0.85,
    })
    for (const home of homes) {
      // пятно смещено от трубы к стороне дома (дым + ходьба)
      const ang = ((Math.imul(Math.round(home.x) + Math.round(home.z) * 31, 2654435761) >>> 0) % 628) / 100
      const r = 1.1 + (ang % 1) * 1.4
      const x = home.x + Math.sin(ang) * r
      const z = home.z + Math.cos(ang) * r
      const gy = groundAt(x, z, home.y - 2)
      const q = new THREE.Mesh(this.plane, base.clone())
      q.position.set(x, gy + 0.015, z)
      q.rotation.x = -Math.PI / 2
      q.rotation.z = ang * 3.1
      q.scale.setScalar(2.1 + (ang % 1) * 1.3)
      q.renderOrder = 1
      q.matrixAutoUpdate = false
      q.updateMatrix()
      scene.add(q)
      this.quads.push(q)
    }
    base.dispose()
  }

  dispose(): void {
    for (const q of this.quads) q.parent?.remove(q)
    for (const q of this.quads) (q.material as THREE.Material).dispose()
    this.quads.length = 0
    this.tex.dispose()
    this.plane.dispose()
  }
}

/** текстура проталины: тёмное «мокрое» пятно с рваным краем
 *  и лёгкими тёмными тропинками к дому */
function makeMeltTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const g = cv.getContext('2d')!
  const r = lcg(20241)
  // основное пятно — тёмная влажная земля сквозь снег
  for (let i = 0; i < 7; i++) {
    const cx = 64 + (r() - 0.5) * 30, cy = 64 + (r() - 0.5) * 30
    const rad = 26 + r() * 22
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, rad)
    grad.addColorStop(0, 'rgba(74,62,52,0.55)')
    grad.addColorStop(0.7, 'rgba(84,72,60,0.38)')
    grad.addColorStop(1, 'rgba(90,78,66,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
  }
  // тропинка к дому — пара тёмных мазков от края
  g.strokeStyle = 'rgba(70,58,48,0.42)'
  g.lineWidth = 7
  g.lineCap = 'round'
  for (let i = 0; i < 2; i++) {
    g.beginPath()
    g.moveTo(64, 64)
    g.quadraticCurveTo(64 + (r() - 0.5) * 60, 64 + (r() - 0.5) * 60, 64 + (r() - 0.5) * 90, 64 + (r() - 0.5) * 90)
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
