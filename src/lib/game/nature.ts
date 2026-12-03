// ============================================================
// v171 «KENNEY-ПРИРОДА»: качественные GLB-модели растительности
// (Kenney Nature Kit, CC0 — тот же стиль, что парк машин и
// оружие Quaternius/KayKit). Грузим в синглтон, инстансы —
// через SkeletonUtils-независимый clone (тут нет скелетов).
// ТЕСТ: небольшая зона у Лугового — посмотреть, оставлять ли
// по всей карте (решает игрок по скриншоту/вживую).
// ============================================================
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

/** файлы пака (public/models/nature/, Kenney Nature Kit 2.1 CC0):
 *  деревья 4 вида, кусты 2, трава 2, цветы 2 — размножаем случайно */
const NATURE_FILES: { key: string; file: string }[] = [
  { key: 'tree_detailed', file: 'tree_detailed.glb' },       // дуб, лиственное
  { key: 'tree_pineTall', file: 'tree_pineTallA.glb' },      // ель высокая
  { key: 'tree_pineRound', file: 'tree_pineRoundA.glb' },    // сосна круглая
  { key: 'tree_thin', file: 'tree_thin.glb' },               // тонкое дерево
  { key: 'bush_large', file: 'plant_bushLarge.glb' },
  { key: 'bush_small', file: 'plant_bushSmall.glb' },
  { key: 'grass_large', file: 'grass_large.glb' },
  { key: 'grass_leafs', file: 'grass_leafsLarge.glb' },
  { key: 'flower_red', file: 'flower_redA.glb' },
  { key: 'flower_yellow', file: 'flower_yellowA.glb' },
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

/** грузить пак (однократно); false — вне браузера или все файлы битые */
export function loadNatureKit(): Promise<boolean> {
  if (natPromise) return natPromise
  if (typeof window === 'undefined') {
    natPromise = Promise.resolve(false)
    return natPromise
  }
  natPromise = (async () => {
    const loader = new GLTFLoader()
    let ok = 0
    for (const { key, file } of NATURE_FILES) {
      try {
        const g = await loader.loadAsync('/models/nature/' + file)
        const group = g.scene
        // bbox: высота/радиус исходника (нормируем при спавне)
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
    console.log('[nature] Kenney-кит:', ok, 'моделей')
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

/** один инстанс: клон прототипа (геометрия/материалы общие —
 *  у Kenney они без скелетов, тинтов и текстурных атласов),
 *  нормированный размер, случайный поворот; null — прото нет */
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

/** список ключей (для зон: деревья отдельно от травы) */
export function natureKeys(): string[] {
  return [...protos.keys()]
}
