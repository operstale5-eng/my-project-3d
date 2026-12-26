// ============================================================
// v179 «ОПТИМИЗАЦИЯ РЕНДЕРА»: склейка СТАТИЧНЫХ групп мира.
// Подземный город (2084 меша) и остров страха (481) добавлялись
// в scene как есть — это +2565 draw calls, кадр умирал (рендер
// падал до 55%). bakeStaticRoot в world.ts работает только по
// staticRoot мира и вызывается ДО построения подземки — сюда
// вынесен тот же алгоритм для ПОЗДНИХ групп:
//  • меши группируются по материалу (сигнатуре) + cast/receive;
//  • вершинные цвета: одноцветные Lambert/Basic запекаются в
//    VC-атрибут (единый материал на бакет — максимум слитья);
//  • текстуры/прозрачность/emissive — свой бакет по материалу;
//  • ВЫХОД: корень заменяется десятками слитых мешей.
// ============================================================
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const CH = 320   // клетка 320×320 м — как в bakeStaticRoot (фрустум-куллинг по клеткам)

interface Bucket {
  mat: THREE.Material
  cast: boolean
  recv: boolean
  geos: THREE.BufferGeometry[]
}

/** сигнатура материала для группировки одинаковых */
function matSignature(mat: THREE.Material): string {
  const any = mat as unknown as Record<string, unknown>
  const parts = [mat.type]
  if (any.color) parts.push('c' + (any.color as THREE.Color).getHexString())
  if (any.map) parts.push('map' + (any.map as THREE.Texture).uuid)
  if (any.transparent) parts.push('tr')
  if (any.opacity !== undefined && any.opacity !== 1) parts.push('o' + any.opacity)
  if (any.side !== THREE.FrontSide) parts.push('s' + any.side)
  if (any.alphaTest) parts.push('at' + any.alphaTest)
  if (any.fog === false) parts.push('nf')
  if (any.emissive && (any.emissive as THREE.Color).getHex() !== 0) parts.push('em')
  if (any.depthWrite === false) parts.push('dw0')
  if (any.blending !== THREE.NormalBlending) parts.push('bl')
  return parts.join('|')
}

/** можно ли запечь цвет в вершины (см. canVertexColor в world.ts) */
function canVertexColor(mat: THREE.Material): boolean {
  const any = mat as unknown as Record<string, unknown>
  if (mat.type !== 'MeshLambertMaterial' && mat.type !== 'MeshBasicMaterial') return false
  if (any.map || any.alphaMap) return false
  if (mat.transparent || (mat.opacity !== undefined && mat.opacity !== 1)) return false
  if (mat.vertexColors) return false
  if (mat.blending !== THREE.NormalBlending || !mat.depthWrite) return false
  if (mat.side !== THREE.FrontSide) return false
  if (mat.alphaTest) return false
  if (any.polygonOffset) return false
  if (any.fog === false) return false
  if (any.emissive && (any.emissive as THREE.Color).getHex() !== 0) return false
  if (!(any.color instanceof THREE.Color)) return false
  return true
}

/** склеить статичную группу: root → массив мешей (root опустошается).
 *  Вызывающий добавляет результат в scene.
 *
 *  v253 ФИКС «БЕЛЫЕ ОБЛОМКИ / ГИГАНТСКИЕ КОНУСЫ»: три пропса из каталога
 *  (метеостанция 248 экз., зерновой элеватор 104, транспортные конусы 11)
 *  несут EXT_mesh_gpu_instancing → GLTFLoader строит THREE.InstancedMesh,
 *  у которого ГЕОМЕТРИЯ В САНТИМЕТРАХ, а пересчёт в метры (масштаб 0.01)
 *  лежит В МАТРИЦЕ КАЖДОГО ЭКЗЕМПЛЯРА. Склейка v252 брала геометрию с
 *  матрицей узла — экземпляры терялись, а единственная копия оставалась
 *  в сантиметрах: у «ВЕЕРА» вырос серый клубок 780×119×475 м (белые
 *  «обломки в небе» на всех скриншотах), в карьере — конусы 32 м.
 *  Теперь каждый экземпляр запекается отдельно: world × instanceMatrix.
 *  Репро: scripts/v253_merge_repro.mjs (three 0.186, без WebGL). */
// v272: синглтоны VC-материалов (см. комментарий в mergeStaticGroup)
const mergeStaticVC = {
  lambert: new THREE.MeshLambertMaterial({ vertexColors: true }),
  basic: new THREE.MeshBasicMaterial({ vertexColors: true }),
}

export function mergeStaticGroup(root: THREE.Object3D): THREE.Mesh[] {
  root.updateMatrixWorld(true)
  const buckets = new Map<string, Bucket>()
  // v272 УТЕЧКА (аудит «ПРОКАЧАЙ ИГРУ»): vcLambert/vcBasic создавались
  // в КАЖДОМ вызове mergeStaticGroup и никогда не диспозились — при
  // повторных матчах материалы накапливались в GPU (геометрию снимает
  // traverse в game.dispose, материалы — никто). Теперь — модульные
  // синглтоны: один комплект на процесс, переиспользуется всеми
  // матчами; dispose-цепочка game.ts трогает только геометрию, а
  // синглтоны переживают матч намеренно (это КЭШ, не мусор).
  const vcLambert = mergeStaticVC.lambert
  const vcBasic = mergeStaticVC.basic
  const remove: THREE.Object3D[] = []
  const inst = new THREE.Matrix4()
  const world = new THREE.Matrix4()
  /** один меш (без экземпляров): геометрия в мировых координатах → бакет */
  const add = (src: THREE.Mesh, geo: THREE.BufferGeometry) => {
    const n = geo.attributes.position.count
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i))
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
    const mat = src.material as THREE.Material
    let key: string, bucketMat: THREE.Material
    if (canVertexColor(mat)) {
      if (!geo.attributes.normal) geo.computeVertexNormals()
      const c = (mat as unknown as { color: THREE.Color }).color
      const arr = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
      const isLam = mat.type === 'MeshLambertMaterial'
      key = `VC${isLam ? 'L' : 'B'}|${src.castShadow ? 1 : 0}|${src.receiveShadow ? 1 : 0}|${cellOf(src)}`
      bucketMat = isLam ? vcLambert : vcBasic
    } else {
      const attrs = Object.keys(geo.attributes).sort().join('+')
      key = `${matSignature(mat)}|${src.castShadow ? 1 : 0}|${src.receiveShadow ? 1 : 0}|${cellOf(src)}|${attrs}`
      bucketMat = mat
    }
    let b = buckets.get(key)
    if (!b) { b = { mat: bucketMat, cast: src.castShadow, recv: src.receiveShadow, geos: [] }; buckets.set(key, b) }
    b.geos.push(geo)
  }
  root.traverse(o => {
    const m = o as THREE.Mesh
    if (!(m as unknown as { isMesh?: boolean }).isMesh) return
    if (!m.geometry?.attributes?.position) return
    // мульти-материал (несколько групп примитивов) — не клеим: меш остаётся
    // на месте целиком, рисуется как раньше
    if (Array.isArray(m.material)) return
    remove.push(m)
    const im = m as THREE.InstancedMesh
    if (im.isInstancedMesh && im.instanceMatrix) {
      // экземпляр с зеркальной матрицей (det < 0) вывернул бы грани —
      // таким переворачиваем порядок индексов в каждом треугольнике
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, inst)
        world.multiplyMatrices(m.matrixWorld, inst)
        const g = m.geometry.clone().applyMatrix4(world)
        if (world.determinant() < 0 && g.index) flipWinding(g)
        add(m, g)
      }
      return
    }
    add(m, m.geometry.clone().applyMatrix4(m.matrixWorld))
  })
  // снять обработанные меши из root (сам root остаётся пустым)
  for (const o of remove) o.parent?.remove(o)
  const out: THREE.Mesh[] = []
  for (const b of buckets.values()) {
    if (!b.geos.length) continue
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false)
    if (!merged) {
      // несовместимые атрибуты — выходим по одному (ничего не теряем)
      for (const g of b.geos) {
        const mesh = new THREE.Mesh(g, b.mat)
        mesh.castShadow = b.cast; mesh.receiveShadow = b.recv
        mesh.matrixAutoUpdate = false
        out.push(mesh)
      }
      continue
    }
    const mesh = new THREE.Mesh(merged, b.mat)
    mesh.castShadow = b.cast; mesh.receiveShadow = b.recv
    mesh.matrixAutoUpdate = false
    out.push(mesh)
  }
  return out
}

function cellOf(m: THREE.Mesh): number {
  const e = m.matrixWorld.elements
  return (Math.floor(e[12] / CH) + 8) * 64 + (Math.floor(e[14] / CH) + 8)
}

/** перевернуть обход треугольников (зеркальная матрица экземпляра) */
function flipWinding(g: THREE.BufferGeometry) {
  const idx = g.index
  if (!idx) return
  const a = idx.array as unknown as number[]
  for (let i = 0; i + 2 < a.length; i += 3) {
    const t = a[i + 1]
    a[i + 1] = a[i + 2]
    a[i + 2] = t
  }
  idx.needsUpdate = true
}
