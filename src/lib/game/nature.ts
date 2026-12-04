// ============================================================
// v172 «ФОТОРЕАЛ-ПРИРОДА»: ультра-реалистичные GLB-модели —
// Polyy.AI (PBR-текстуры, CC0) деревья + freegameui.net киты
// кустов/травы (CC0). Стиль = парк машин (настоящие текстуры,
// не стилизованный low-poly — Kenney-кит v171 снят по решению
// игрока). Синглтон-загрузчик как weapons/vehicles.
// ============================================================
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

/** набор v172 (public/models/nature/, всё CC0):
 *  деревья Polyy.AI (1 меш, 2-4 PBR-текстуры) + киты
 *  freegameui (мультимиш: кусты 37 мешей, трава 21) */
const NATURE_FILES: { key: string; file: string; pick?: number }[] = [
  { key: 'oak', file: 'oak.glb' },              // дуб зелёный (Polyy)
  { key: 'broadleaf', file: 'broadleaf.glb' },  // лиственное круглое
  { key: 'birch', file: 'birch.glb' },          // берёза-группа
  { key: 'spruce', file: 'spruce.glb' },        // чёрная ель
  { key: 'fir', file: 'fir.glb' },              // европейская пихта
  { key: 'cedar', file: 'cedar.glb' },          // ливанский кедр
  { key: 'bush', file: 'bushes.glb', pick: 4 },  // куст (кит, подсеть)
  { key: 'grass', file: 'grass.glb', pick: 3 }, // трава-камыш (кит)
  { key: 'grass_detail', file: 'grass_detail.glb', pick: 2 },
]

interface NatureProto {
  group: THREE.Group
  /** высота исходника (м) — нормируем к целевому размеру */
  h: number
  r: number
}

const protos = new Map<string, NatureProto>()
let natPromise: Promise<boolean> | null = null
const natCbs: (() => void)[] = []

/** из кита (мультимиш-сцены) взять один меш-объект: дети сцены —
 *  отдельные растения/пучки, берём один корневой child */
function pickFromKit(scene: THREE.Object3D, pick: number): THREE.Group | null {
  const kids = scene.children.filter(c => {
    // валидный кандидат: у него (или у детей) есть меши
    let has = false
    c.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) has = true })
    return has
  })
  if (kids.length === 0) return null
  const g = new THREE.Group()
  g.add(kids[pick % kids.length].clone(true))
  return g
}

/** грузить набор (однократно); false — вне браузера или все битые */
export function loadNatureKit(): Promise<boolean> {
  if (natPromise) return natPromise
  if (typeof window === 'undefined') {
    natPromise = Promise.resolve(false)
    return natPromise
  }
  natPromise = (async () => {
    const loader = new GLTFLoader()
    let ok = 0
    for (const { key, file, pick } of NATURE_FILES) {
      try {
        const g = await loader.loadAsync('/models/nature/' + file)
        // кит → один меш; дерево — вся сцена
        const group = pick !== undefined
          ? (pickFromKit(g.scene, pick) ?? g.scene)
          : g.scene
        const bb = new THREE.Box3().setFromObject(group)
        const size = bb.getSize(new THREE.Vector3())
        protos.set(key, {
          group,
          h: Math.max(0.01, size.y),
          r: Math.max(0.2, Math.max(size.x, size.z) * 0.5),
        })
        ok++
      } catch (e) {
        console.warn('[nature] load fail', key, (e as Error).message?.slice(0, 80))
      }
    }
    console.log('[nature] фотореал-кит:', ok, 'моделей')
    for (const cb of natCbs) { try { cb() } catch (e) { console.warn(e) } }
    natCbs.length = 0
    return ok > 0
  })()
  return natPromise
}

export function natureReady(): boolean {
  return protos.size > 0
}

export function onNatureLoaded(cb: () => void): void {
  if (natureReady()) { cb(); return }
  natCbs.push(cb)
}

/** один инстанс: клон прототипа, нормированная высота, случайный
 *  yaw; материалы НЕ клонируем (деревья не тинтуются, в отличие
 *  от машин — взрывы их не красят) */
export function buildNatureInstance(key: string, heightM: number): THREE.Group | null {
  const p = protos.get(key)
  if (!p) return null
  const g = p.group.clone(true)
  const s = heightM / p.h
  g.scale.setScalar(s)
  g.rotation.y = Math.random() * Math.PI * 2
  g.traverse(o => {
    const m = o as THREE.Mesh
    if (m.isMesh) {
      m.castShadow = true
      m.receiveShadow = true
    }
  })
  return g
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
