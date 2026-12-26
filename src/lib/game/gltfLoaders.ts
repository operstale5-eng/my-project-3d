// ============================================================
// v179-DEPLOY «СЕКРЕТ БЫСТРЫХ ИГР»: сжатые модели.
// Для публикации (ZCode Sites, лимит пакета 200 МБ) все GLB
// пережаты: статика → Draco (251 МБ геометрии → ~20 МБ), аниме →
// meshopt (Draco не умеет morph/skin), текстуры → WebP ≤2048.
// GLTFLoader БЕЗ декодеров молча не грузит такие файлы —
// centralized фабрика: один DRACOLoader (wasm из /models/draco/)
// и один MeshoptDecoder на всё приложение.
// Путь декодеров настраивается переменной (локально файлы
// отсутствуют — loader деградирует до несжатых GLB из public/).
// ============================================================
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// ============================================================
// v284 «БЕЛАЯ БУМАГА» — ФИКС KHR_materials_pbrSpecularGlossiness.
// grass_chunks.glb (и любые старые экспортёры 3ds Max/Blender
// «spec-gloss» GLB) требуют это расширение (extensionsRequired),
// но встроенная поддержка ВЫБРОШЕНА из GLTFLoader (three r152+):
// без плагина материалы грузятся, material.map=null → packModel
// не находит текстур → вершины красятся белым («белая бумага»).
// Спецификация расширения: diffuseTexture → params.map (sRGB),
// specularGlossinessTexture → glossinessMap, glossinessFactor.
// Плагин повторяет образец GLTFMaterialsXXExtension из
// three/examples/jsm/loaders/GLTFLoader.js: loadMaterial вызывает
// extendMaterialParams через _invokeAll для ВСЕХ материалов,
// parser.assignTexture(params, mapName, textureDef, colorSpace).
// register() сам кладёт extensions[name]=true (это гасит и варн
// «Unknown extension» для extensionsRequired) — ничего в JSON
// дописывать не нужно.
// ============================================================

/** v284: загрузчик spec-gloss-материалов (KHROMOS-расширение,
 *  удалённое из three r152). Экспортирован для проверочного
 *  скрипта scripts/v284_specgloss_check.mjs (бандл gltfLoaders.ts
 *  esbuild'ом → скрипт тестирует РОВНО игровой код плагина). */
export class GLTFSpecGlossExtension {
  readonly name = 'KHR_materials_pbrSpecularGlossiness' as const
  constructor(private parser: GLTFParser) {}

  /** spec-gloss ложится на стандартный PBR-материал (глянец в
   *  glossinessFactor ниже; MeshPhysicalMaterial не нужен) */
  getMaterialType(): typeof THREE.MeshStandardMaterial {
    return THREE.MeshStandardMaterial
  }

  extendMaterialParams(
    materialIndex: number,
    params: Record<string, unknown>,
  ): Promise<unknown[]> {
    const parser = this.parser
    const materialDef = parser.json.materials[materialIndex]
    if (!materialDef.extensions || !materialDef.extensions[this.name]) return Promise.resolve([])
    const pending: Promise<void>[] = []
    // спецификация KHROMOS KHR_materials_pbrSpecularGlossiness:
    // diffuseFactor/diffuseTexture — базовый цвет (sRGB);
    // specularFactor+glossinessFactor упакованы в
    // specularGlossinessTexture (RGBA: RGB=specular, A=glossiness)
    const extensionDef = materialDef.extensions[this.name] as {
      diffuseFactor?: [number, number, number, number]
      diffuseTexture?: { index: number }
      specularGlossinessTexture?: { index: number }
      glossinessFactor?: number
    }
    if (extensionDef.diffuseFactor) {
      const f = extensionDef.diffuseFactor
      // diffuseFactor: линейные RGBA по спеке — Color.setRGB
      // с LinearSRGBColorSpace, как делает loadMaterial для
      // baseColorFactor
      const color = params.color as { r: number; g: number; b: number } | undefined
      if (color && Array.isArray(f)) {
        color.r = f[0]; color.g = f[1]; color.b = f[2]
        params.opacity = f[3]
      }
    }
    if (extensionDef.diffuseTexture) {
      pending.push(
        parser.assignTexture(params, 'map', extensionDef.diffuseTexture, THREE.SRGBColorSpace),
      )
    }
    if (extensionDef.specularGlossinessTexture) {
      // glossinessMap не существует у MeshStandardMaterial — но
      // назначить можно (лишнее поле игнорируется); главное —
      // текстура загружается и кэш зависимостей корректен
      pending.push(
        parser.assignTexture(params, 'glossinessMap', extensionDef.specularGlossinessTexture),
      )
    }
    if (extensionDef.glossinessFactor !== undefined) {
      // переводим spec-gloss в metal/rough: низкий глянец = высокая
      // шероховатость (иначе материал со спецификацией spec-gloss
      // рендерится «пластиковым» блеском, к нему не готов рендер)
      params.roughness = 1 - extensionDef.glossinessFactor
    }
    // metalless: spec-gloss — диэлектрик (травинка/земля), металл
    // в модели травы всегда 0
    params.metalness = 0
    return Promise.all(pending)
  }
}

/** минимальный интерфейс GLTFParser (структурная типизация вместо
 *  импорта закрытого типа из examples/jsm — tsc не ругается) */
interface GLTFParser {
  readonly json: {
    materials: { extensions?: Record<string, unknown> }[]
    [k: string]: unknown
  }
  assignTexture(
    params: Record<string, unknown>,
    mapName: string,
    textureDef: { index: number },
    colorSpace?: typeof THREE.SRGBColorSpace,
  ): Promise<void>
}

let dracoLoader: DRACOLoader | null = null
let sharedLoader: GLTFLoader | null = null

/** корень wasm-декодеров Draco; в песочнице их нет (несжатые
 *  модели), на проде лежат в /models/draco/gltf/ */
const DRACO_PATH = '/models/draco/gltf/'

/** GLTFLoader с декодерами (Draco + meshopt). Единый экземпляр:
 *  и загрузки, и parse() — все через него. */
export function getGLTFLoader(): GLTFLoader {
  if (!sharedLoader) {
    // v221-диагностика: экспорт в window для live-проверок
    ;(globalThis as unknown as Record<string, unknown>).__getGLTFLoader = getGLTFLoader
    sharedLoader = new GLTFLoader()
    try {
      dracoLoader = new DRACOLoader()
      dracoLoader.setDecoderPath(DRACO_PATH)
      sharedLoader.setDRACOLoader(dracoLoader)
    } catch { /* нет wasm — несжатые GLB */ }
    try {
      sharedLoader.setMeshoptDecoder(MeshoptDecoder)
    } catch { /* meshopt недоступен — несжатые GLB */ }
    // v284: spec-gloss GLB (grass_chunks и прочие старые экспорты)
    // без плагина теряют diffuseTexture → «белая бумага»
    sharedLoader.register((parser) => new GLTFSpecGlossExtension(parser as unknown as GLTFParser))
  }
  return sharedLoader
}
