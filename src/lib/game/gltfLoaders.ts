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
  }
  return sharedLoader
}
