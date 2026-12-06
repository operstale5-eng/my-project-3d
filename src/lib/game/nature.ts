// ============================================================
// v179 «ПОЛНАЯ ИНТЕГРАЦИЯ ПРИРОДЫ + ОПТИМИЗАЦИЯ»:
//  • ВСЕ деревья/кусты/трава острова — Sketchfab-модели
//    (процедурные ёлки/берёзы v10 УБРАНЫ);
//  • СТАТИКА (сканы) → УПАКОВКА: все меши модели склеиваются в
//    ОДНУ геометрию, текстуры — в ОДИН canvas-атлас → один
//    материал → InstancedMesh = 1 draw call на вид (v178 было
//    4105 мешей-клонов, 5156 calls — рендер падал до 55%);
//  • АНИМАЦИЯ (ветер) — клонами с микшерами, как раньше;
//  • v179 ФИКС «ПРОВАЛИВАНИЕ»: рассадка идёт по сэмплеру
//    ВИДИМОГО рельефа meshHeight() (билиней по сетке меша),
//    а не по аналитической terrainHeight(): сетка ~9 м на
//    склонах выше функции до 2 м — объекты «утопали» в земле.
// grass_scan УДАЛЁН по репорту юзера (30 МБ, 265К трис).
// ============================================================
import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** v179: кит моделей. СТАТИЧЕСКИЕ (без анимации) упаковываются в
 *  атлас + InstancedMesh. АНИМИРОВАННЫЕ (oak_wind/blossom_wind/
 *  grass_anim/grass_yard/node_*) остаются клонами. */
const NATURE_FILES: { key: string; file: string }[] = [
  { key: 'oak', file: 'oak_scan.glb' },          // дуб-скан Savernake (геройский, 792К трис)
  { key: 'oak_group', file: 'oak_group.glb' },   // группа дубов (лёгкий — массовый лес)
  { key: 'pine', file: 'pine_scan.glb' },        // сосна-скан (героическая)
  { key: 'birch', file: 'birch_scan.glb' },      // берёзы-скан (лёгкий)
  { key: 'tree_scan', file: 'tree_scan.glb' },   // дерево-скан (героическое)
  { key: 'birch_twist', file: 'birch_twist.glb' },// изогнутая берёза
  { key: 'bush', file: 'bush_scan.glb' },        // куст-скан
  // v183 «ЛОДЫ ДЛЯ ЛЕСА»: децимированные версии тяжёлых сканов
  // (gltf-transform simplify из несжатых оригиналов .backup_models):
  // массовая рассадка инстансами требовала ≤15% треугольников —
  // иначе 735 сосен × 477К = 350 млн трис/кадр. Героические сканы
  // (без _lod) остаются для одиночных экземпляров.
  { key: 'pine_lod', file: 'pine_scan_lod.glb' },      // 477К → 7К трис (лес)
  { key: 'oak_lod', file: 'oak_scan_lod.glb' },        // 792К → 22К (рощи)
  { key: 'tree_lod', file: 'tree_scan_lod.glb' },      // 369К → 71К (лес)
  { key: 'bush_lod', file: 'bush_scan_lod.glb' },      // 135К → 58К (заросли)
  { key: 'birch_twist_lod', file: 'birch_twist_lod.glb' }, // 104К → 13К (лес)
  // АНИМИРОВАННЫЕ (клоны, не инстансы):
  { key: 'oak_wind', file: 'oak_wind.glb' },     // АНИМ: качается
  { key: 'blossom_wind', file: 'blossom_wind.glb' }, // АНИМ: цветущее
  { key: 'grass_anim', file: 'grass_anim.glb' },  // АНИМ трава (скрин юзера)
  { key: 'grass_yard', file: 'grass_yard.glb' },  // АНИМ дворовая
  { key: 'node_oak_wind', file: 'node_oak_wind.glb' },   // АНИМ (морф)
  { key: 'node_tree_wind', file: 'node_tree_wind.glb' }, // АНИМ (скелет)
  // v180 «РЕАЛИЗМ»: сканы Poly Haven (CC0, Draco+WebP) — камни/пни/
  // ветки досыпают натурализма между деревьями; все статичные
  // (без анимации) → пакуются в атлас + InstancedMesh, как деревья
  { key: 'rock_moss', file: 'rock_moss_set.glb' },       // мшистые валуны
  { key: 'rock_moss2', file: 'rock_moss_set2.glb' },     // второй набор
  { key: 'stones', file: 'stones_set.glb' },             // россыпь камней
  { key: 'stump', file: 'tree_stump.glb' },              // пень
  { key: 'stump2', file: 'tree_stump2.glb' },            // второй пень
  { key: 'dead_branch', file: 'dead_branch.glb' },       // сухая ветка
]

interface NatureProto {
  group: THREE.Group
  /** высота исходника (м) — нормируем к целевому размеру */
  h: number
  r: number
  /** анимационный клип (ветра) — если есть */
  clip: THREE.AnimationClip | null
  /** v179: упакованная статика (одна геометрия + атлас-материал) */
  packedGeo?: THREE.BufferGeometry
  packedMat?: THREE.MeshStandardMaterial
}

const protos = new Map<string, NatureProto>()
let natPromise: Promise<boolean> | null = null
const natCbs: (() => void)[] = []
/** живые микшеры анимированной растительности */
const mixers: THREE.AnimationMixer[] = []
/** v179: инстанс-пулы по ключу */
const instPools = new Map<string, { im: THREE.InstancedMesh; n: number }>()

// ------------------------------------------------------------
// v179 УПАКОВКА: меши модели → одна геометрия, текстуры → атлас
// ------------------------------------------------------------
const ATLAS = 2048
function packModel(root: THREE.Object3D): { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } | null {
  const meshes: THREE.Mesh[] = []
  root.updateMatrixWorld(true)
  root.traverse(o => {
    const m = o as THREE.Mesh
    if ((m as unknown as { isMesh?: boolean }).isMesh && m.geometry?.attributes?.position) meshes.push(m)
  })
  if (!meshes.length) return null

  // карта текстур → клетка атласа (уникальные baseColor-текстуры)
  const texList: THREE.Texture[] = []
  const cellFor = new Map<THREE.Texture, number>()
  for (const m of meshes) {
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial
      if (std.map && !cellFor.has(std.map)) {
        cellFor.set(std.map, texList.length)
        texList.push(std.map)
      }
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = ATLAS
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, ATLAS, ATLAS)
  const grid = Math.ceil(Math.sqrt(Math.max(1, texList.length)))
  const cell = Math.floor(ATLAS / grid)
  texList.forEach((tex, i) => {
    const cx = (i % grid) * cell, cy = Math.floor(i / grid) * cell
    try { ctx.drawImage(tex.image as CanvasImageSource, cx, cy, cell, cell) } catch { /* битая картинка — белая клетка */ }
  })
  // v179: качество атласа — мипмапы обязательны (вдали не рябит)
  // NOTE: anisotropy выставит рендерер при первом рендере
  const atlasTex = new THREE.CanvasTexture(canvas)
  atlasTex.colorSpace = THREE.SRGBColorSpace

  // геометрии: bake матрицы + ремап UV в клетку + цвет материала
  const geos: THREE.BufferGeometry[] = []
  for (const m of meshes) {
    const std = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial
    const geo = m.geometry.clone()
    geo.applyMatrix4(m.matrixWorld)
    const n = geo.attributes.position.count
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i))
    if (!geo.attributes.normal) geo.computeVertexNormals()
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
    const hasMap = !!std.map && texList.length > 0
    if (hasMap) {
      const k = cellFor.get(std.map!)!
      const cx = (k % grid) * cell, cy = Math.floor(k / grid) * cell
      const u = geo.attributes.uv.array as Float32Array
      for (let i = 0; i < n; i++) {
        // CanvasTexture flipY=true (как обычно у glTF) — v инвертируем
        u[i * 2] = (cx + u[i * 2] * cell) / ATLAS
        u[i * 2 + 1] = 1 - (cy + (1 - u[i * 2 + 1]) * cell) / ATLAS
      }
      geo.attributes.uv.needsUpdate = true
    }
    const c = std.color ?? new THREE.Color(1, 1, 1)
    const tint = hasMap ? new THREE.Color(1, 1, 1) : c
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { arr[i * 3] = tint.r; arr[i * 3 + 1] = tint.g; arr[i * 3 + 2] = tint.b }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    // v179-ФИКС merge: у части GLB-мешей есть tangent/skin-атрибуты,
    // у части нет — mergeGeometries требует ОДИНАКОВЫЙ набор.
    // Статике tangent не нужен (нет normal-map), skin-атрибуты —
    // тем более: удаляем ВСЁ кроме position/normal/uv/color
    for (const key of Object.keys(geo.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') geo.deleteAttribute(key)
    }
    // groups (мульти-материал) не нужны — один материал на всё
    geo.clearGroups()
    geos.push(geo)
  }
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
  if (!merged) return null
  const mat = new THREE.MeshStandardMaterial({
    map: texList.length ? atlasTex : null,
    vertexColors: true,
    roughness: 0.9, metalness: 0,
  })
  return { geo: merged, mat }
}

/** грузить набор (однократно); false — вне браузера или все битые */
export function loadNatureKit(): Promise<boolean> {
  if (natPromise) return natPromise
  if (typeof window === 'undefined') {
    natPromise = Promise.resolve(false)
    return natPromise
  }
  natPromise = (async () => {
    const loader = getGLTFLoader()
    let ok = 0, packed = 0
    // v179-ФИКС «ЗАГРУЗКА МИНУТЫ»: модели грузились ПОСЛЕДОВАТЕЛЬНО
    // (каждая ждала распарса предыдущей — 15→78→100→136 с на 4 из
    // 13). Секрет быстрых игр — ПАРАЛЛЕЛЬНЫЙ стриминг: все GLB
    // качаются одновременно (браузер сам лимитирует 6 соединений),
    // парс тоже перекрывается с сетью
    await Promise.all(NATURE_FILES.map(async ({ key, file }) => {
      try {
        const g = await loader.loadAsync('/models/nature/' + file)
        const bb = new THREE.Box3().setFromObject(g.scene)
        const size = bb.getSize(new THREE.Vector3())
        const p: NatureProto = {
          group: g.scene,
          h: Math.max(0.01, size.y),
          r: Math.max(0.2, Math.max(size.x, size.z) * 0.5),
          clip: g.animations[0] ?? null,
        }
        if (!p.clip) {
          try {
            const pk = packModel(g.scene)
            if (pk) { p.packedGeo = pk.geo; p.packedMat = pk.mat; packed++ }
          } catch { /* pack fail — клон-путь */ }
        }
        protos.set(key, p)
        ok++
      } catch (e) {
        console.warn('[nature] load fail', key, (e as Error).message?.slice(0, 80))
      }
    }))
    console.log('[nature] v179 кит (параллельно):', ok, 'моделей,', packed, 'упаковано (атлас+merge)')
    for (const cb of natCbs) { try { cb() } catch (e) { console.warn(e) } }
    natCbs.length = 0
    return ok > 0
  })()
  return natPromise
}

/** тик анимаций растительности (вызывается из game-loop) */
export function tickNature(dt: number): void {
  for (let i = 0; i < mixers.length; i++) mixers[i].update(dt)
}

export function natureReady(): boolean {
  return protos.size > 0
}

export function onNatureLoaded(cb: () => void): void {
  if (natureReady()) { cb(); return }
  natCbs.push(cb)
}

/** клон-инстанц (анимированные модели): норм-высота, случайный yaw;
 *  у скинов — SkeletonUtils (клоны не делят кости) */
export function buildNatureInstance(key: string, heightM: number): THREE.Group | null {
  const p = protos.get(key)
  if (!p) return null
  const g = new THREE.Group()
  g.add(p.clip ? skeletonClone(p.group) : p.group.clone(true))
  if (p.clip) {
    const mixer = new THREE.AnimationMixer(g)
    mixer.clipAction(p.clip).play()
    // рассинхрон фаз, чтобы роща не махала единообразно
    mixer.update(Math.random() * 3)
    mixers.push(mixer)
  }
  const s = heightM / p.h
  g.scale.setScalar(s)
  g.rotation.y = Math.random() * Math.PI * 2
  g.traverse(o => {
    const m = o as THREE.Mesh
    if (m.isMesh) {
      // v179: тени — только деревьям (кусты/трава без: каждый
      // castShadow ×2 draw calls при 60 fps — дорого)
      m.castShadow = heightM > 2.5
      m.receiveShadow = false
    }
  })
  return g
}

const _m4 = new THREE.Matrix4()
const _v3 = new THREE.Vector3()

/** v179: статичный инстанс через пул InstancedMesh — ВЕСЬ вид
 *  деревьев = 1 draw call. Возвращает true если поставлено. */
export function placeNatureInstanced(
  scene: THREE.Scene, key: string,
  x: number, z: number, groundY: number, heightM: number, sink = 0.15,
): boolean {
  const p = protos.get(key)
  if (!p?.packedGeo || !p?.packedMat) return false
  let pool = instPools.get(key)
  if (!pool) {
    const im = new THREE.InstancedMesh(p.packedGeo, p.packedMat, 512)
    im.count = 0
    im.castShadow = true
    im.receiveShadow = false
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    // инстансы по всему острову: единый bbox чанка не имеет смысла
    im.frustumCulled = false
    scene.add(im)
    pool = { im, n: 0 }
    instPools.set(key, pool)
  }
  // v179: динамический рост пула (лес > 512 — расширяем ×2,
  // копируя матрицы; дешевле, чем держать 4096 пустых сразу)
  if (pool.n >= pool.im.count && pool.n >= 512) {
    const bigger = new THREE.InstancedMesh(p.packedGeo, p.packedMat, pool.im.count * 2)
    bigger.instanceMatrix.array.set(pool.im.instanceMatrix.array)
    bigger.count = pool.n
    bigger.castShadow = true
    bigger.receiveShadow = false
    bigger.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    bigger.frustumCulled = false
    scene.remove(pool.im)
    pool.im.dispose()
    scene.add(bigger)
    pool.im = bigger
  }
  if (pool.n >= pool.im.count) return false
  const s = heightM / p.h
  _m4.makeRotationY(Math.random() * Math.PI * 2)
  _m4.scale(_v3.set(s, s, s))
  _m4.setPosition(x, groundY - sink, z)
  pool.im.setMatrixAt(pool.n, _m4)
  pool.n++
  pool.im.count = pool.n
  pool.im.instanceMatrix.needsUpdate = true
  return true
}

/** есть ли упакованная статика у ключа (выбор стратегии рассадки) */
export function naturePacked(key: string): boolean {
  const p = protos.get(key)
  return !!(p?.packedGeo && p?.packedMat)
}

/** радиус кроны нормированного инстанса (для коллайдеров) */
export function natureRadius(key: string, heightM: number): number {
  const p = protos.get(key)
  if (!p) return 0.5
  return p.r * (heightM / p.h)
}

/** список ключей */
export function natureKeys(): string[] {
  return [...protos.keys()]
}

/** v179: итоговое число инстансов по видам (пруфы) */
export function natureInstCounts(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of instPools) out[k] = v.n
  return out
}
