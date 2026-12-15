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
        vSnowUp = normalize(mat3(modelMatrix) * snN).y;`)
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

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra') {
    this.n = quality === 'low' ? 900 : quality === 'high' ? 1800 : 2800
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
    const want = Math.round(this.n * Math.min(1, k * 1.1))
    this.geo.setDrawRange(0, want)
    this.pts.visible = want > 0
    if (want <= 0) return
    // ветер живёт порывами: в метель сильнее (как дождь v76)
    const wind = (1.4 + 4.2 * k) * (0.8 + 0.25 * Math.sin(t * 0.31) + 0.12 * Math.sin(t * 1.7))
    const p = this.pos
    const step = Math.min(dt, 0.05)
    for (let i = 0; i < want; i++) {
      const i3 = i * 3
      const ph = this.ph[i]!
      p[i3 + 1] -= this.spd[i]! * step
      p[i3] += (wind + Math.sin(t * 1.3 + ph) * 0.45) * step
      p[i3 + 2] += Math.cos(t * 1.1 + ph * 1.7) * 0.4 * step
      // коробка 70×34×70 вокруг камеры: упал ниже земли/края — наверх
      if (p[i3 + 1] < -6 || Math.abs(p[i3]) > 36 || Math.abs(p[i3 + 2]) > 36) {
        p[i3] = (Math.random() - 0.5) * 70
        p[i3 + 1] = 26 + Math.random() * 6
        p[i3 + 2] = (Math.random() - 0.5) * 70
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
