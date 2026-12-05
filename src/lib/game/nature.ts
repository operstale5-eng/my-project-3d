// ============================================================
// v173 «ФОТОРЕАЛ-СКАНЫ»: модели как на скринах игрока —
// Sketchfab-фотограмметрия (CC-BY, тот же путь что парк машин:
// Sketchfab CC → рехостинг Objaverse на HuggingFace) +Polyy.AI
// хвойные (CC0) + АНИМИРОВАННЫЕ травы с юзерских скринов
// (Animated Grass / Yard Grass, node-анимация ветра).
// v171 Kenney снят, v172 Polyy-лиственные сняты (не сканы).
// ============================================================
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'

/** набор v173.1 (public/models/nature/, 12 моделей 204 МБ, ВСЁ
 *  в git — песочница перезапускалась и стёрла незакоммиченное):
 *  - *_scan/tree_scan — Sketchfab фотограмметрия CC-BY
 *  - oak_wind/blossom_wind/grass_anim/grass_yard — АНИМИРОВАННЫЕ
 *    (ветер, со скринов игрока)
 *  Polyy-хвойные (spruce/fir/cedar) сняты: источник утерян при
 *  recycle, зона полностью из сканов и аним-деревьев */
const NATURE_FILES: { key: string; file: string }[] = [
  { key: 'oak', file: 'oak_scan.glb' },          // дуб-скан Savernake
  { key: 'oak_group', file: 'oak_group.glb' },   // группа дубов
  { key: 'pine', file: 'pine_scan.glb' },        // сосна-скан
  { key: 'birch', file: 'birch_scan.glb' },      // берёзы-скан
  { key: 'tree_scan', file: 'tree_scan.glb' },   // дерево-скан
  { key: 'birch_twist', file: 'birch_twist.glb' },// изогнутая берёза
  { key: 'oak_wind', file: 'oak_wind.glb' },     // АНИМ: качается
  { key: 'blossom_wind', file: 'blossom_wind.glb' }, // АНИМ: цветущее
  { key: 'bush', file: 'bush_scan.glb' },        // куст-скан
  { key: 'grass', file: 'grass_scan.glb' },      // трава-скан
  { key: 'grass_anim', file: 'grass_anim.glb' },  // АНИМ (скрин юзера)
  { key: 'grass_yard', file: 'grass_yard.glb' },   // АНИМ (скрин юзера)
  // v175 «ИСХОДНОЕ КАЧЕСТВО»: Node_Art деревья с юзерских скринов
  // (download-API, исходное качество): морф-дуб + скелетное дерево
  { key: 'node_oak_wind', file: 'node_oak_wind.glb' },   // АНИМ (MorphBake)
  { key: 'node_tree_wind', file: 'node_tree_wind.glb' }, // АНИМ (ArmatureAction)
]

interface NatureProto {
  group: THREE.Group
  /** высота исходника (м) — нормируем к целевому размеру */
  h: number
  r: number
  /** анимационный клип (ветра) — если есть */
  clip: THREE.AnimationClip | null
}

const protos = new Map<string, NatureProto>()
let natPromise: Promise<boolean> | null = null
const natCbs: (() => void)[] = []
/** v173: живые микшеры анимированной растительности (травы) */
const mixers: THREE.AnimationMixer[] = []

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
    for (const { key, file } of NATURE_FILES) {
      try {
        const g = await loader.loadAsync('/models/nature/' + file)
        const bb = new THREE.Box3().setFromObject(g.scene)
        const size = bb.getSize(new THREE.Vector3())
        protos.set(key, {
          group: g.scene,
          h: Math.max(0.01, size.y),
          r: Math.max(0.2, Math.max(size.x, size.z) * 0.5),
          clip: g.animations[0] ?? null,
        })
        ok++
      } catch (e) {
        console.warn('[nature] load fail', key, (e as Error).message?.slice(0, 80))
      }
    }
    console.log('[nature] фотореал-кит v173:', ok, 'моделей,', mixers.length, 'микшеров')
    for (const cb of natCbs) { try { cb() } catch (e) { console.warn(e) } }
    natCbs.length = 0
    return ok > 0
  })()
  return natPromise
}

/** v173: тик анимаций растительности (вызывается из game-loop) */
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

/** один инстанс: клон прототипа, норм-высота, случайный yaw; у
 *  анимированных — свой AnimationMixer на инстансе; клоны со
 *  скинами через SkeletonUtils (иначе клоны делят кости) */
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
