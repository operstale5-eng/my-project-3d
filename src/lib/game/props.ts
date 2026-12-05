// ============================================================
// v175/v176 «ИСХОДНОЕ КАЧЕСТВО» + фикс «КОЛЕСО НЕ ЗАГРУЗИЛОСЬ»:
// HQ-пропы со Sketchfab (через download-API игрока):
//  • Колесо обозрения «Припять» (Yarik16, CC-BY, 116 нод):
//    модель = опоры/лестницы (СТАТИКА) + обод/спицы (СПИН) +
//    19 кабинок на ободе. При загрузке разделяем дерево:
//    «спин»-группа → parkAnim.wheel (вращение game.ts), опоры —
//    в сцену, кабинки — группы-обёртки gondolas[i] (контр-
//    вращение, посадка F как раньше, схема v45 сохранена).
//    ФИКС v176 (жалоба «колесо не загрузилось»): прошлая версия
//    искала кабинки по /^cab\d+/ — реальные имена cab_13 /
//    cab.001_18 НЕ матчатся → 0 кабинок → колесо молча не
//    вращалось и не сажалось. Теперь: /^cab/ + перенос корпуса
//    в обёртку на ободе.
//  • Деревянные окна (Colin.Greenall, CC-BY, «OLD PAINTED
//    WOODEN WINDOWS», 5 вариантов) — на фронтоны жилых домов
//    (там, где процедурные addWindow не ставит), норм-высота.
// ============================================================
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

/** колесо «Припять» (Yarik16): центры/радиусы в МОДЕЛЬНЫХ единицах
 *  (проверено пробой scripts/probe_ferris.mjs: ступица (0, 0.14, −0.04),
 *  обод r=1.57, низ опор −1.79, кабинки r≈1.475, 19 шт) */
export const FERRIS = {
  hubY: 0.14,
  rimR: 1.57,
  groundY: -1.79,
  cabR: 1.475,
  cabins: 19,
}

interface FerrisProto {
  /** вращающаяся часть: обод+спицы+кабинки (pivot в центре колеса) */
  spin: THREE.Group
  /** статика: опоры/лестницы/основание (pivot в центре колеса) */
  support: THREE.Group
  loaded: true
}

interface WindowProto {
  group: THREE.Group
  w: number
  h: number
}

let ferrisProto: FerrisProto | null = null
let windowProto: WindowProto | null = null
let propsPromise: Promise<boolean> | null = null
const propsCbs: (() => void)[] = []

export function propsReady(): boolean {
  return ferrisProto !== null || windowProto !== null
}

export function onPropsLoaded(cb: () => void): void {
  if (propsReady()) { cb(); return }
  propsCbs.push(cb)
}

/** грузить оба пропа (однократно) */
export function loadProps(): Promise<boolean> {
  if (propsPromise) return propsPromise
  if (typeof window === 'undefined') {
    propsPromise = Promise.resolve(false)
    return propsPromise
  }
  propsPromise = (async () => {
    const loader = new GLTFLoader()
    // --- колесо ---
    try {
      const g = await loader.loadAsync('/models/props/ferris_wheel.glb')
      const root = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
      const spin = new THREE.Group()    // вращается
      const support = new THREE.Group() // стоит
      // имена узлов спиц/ободов из пробы (2_117 — внешний обод
      // d=3.14; 3_116/4_118 — внутренние кольца; 6_113 — центр;
      // 1_114/bolts1_115 — ступичные болты)
      const wheelNames = new Set(['1_114', '2_117', '3_116', '4_118', '6_113', 'bolts1_115'])
      for (const o of [...root.children]) {
        const b = new THREE.Box3().setFromObject(o)
        if (b.isEmpty()) { support.add(o); continue }
        const c = b.getCenter(new THREE.Vector3())
        const s = b.getSize(new THREE.Vector3())
        const r = Math.hypot(c.x, c.y - FERRIS.hubY)   // радиус от ступицы
        if (wheelNames.has(o.name)) {
          spin.add(o)                                   // обод/спицы/ступица
        } else if (r > 1.2) {
          spin.add(o)                                   // кабинки + тяги на ободе
        } else {
          support.add(o)                                // опоры/лестницы/мотор у земли
        }
      }
      // pivot обеих групп — в ЦЕНТРЕ колеса (как у процедурного v44)
      const center = new THREE.Vector3(0, FERRIS.hubY, 0)
      const repivot = (grp: THREE.Group) => {
        const wrap = new THREE.Group()
        wrap.add(grp)
        grp.position.sub(center)
        return wrap
      }
      ferrisProto = { spin: repivot(spin), support: repivot(support), loaded: true }
      console.log('[props] колесо «Припять»:', spin.children.length, 'нод спин /', support.children.length, 'опоры')
    } catch (e) {
      console.warn('[props] колесо load fail:', (e as Error).message?.slice(0, 80))
    }
    // --- окна ---
    // v179 ФИКС «ОКНА ВИСЯТ В 3-4 М»: у GLB-меша окна origin в
    // стороне от самого переплёта (модель-сцена со смещением) —
    // клон ставился «рядом с точкой», а не В точке. Репивот:
    // обёртка переносит bbox-центр в (0,0,0), низ меша — на y=0.
    // v179 ФИКС «НЕ ПРОЗРАЧНЫЕ»: стекло модели — opaque-материал
    // (Sketchfab конвертация) → делаем полупрозрачным (opacity
    // 0.55, тёмно-синее бутылочное) + рама остаётся деревом
    try {
      const g = await loader.loadAsync('/models/props/window_wood.glb')
      const first = g.scene.getObjectByName('WINDOW1_standardSurface6_0')
      if (first) {
        // прозрачное стекло: материалы с картой в названии glass
        // ИЛИ самый гладкий/тёмный материал → PhysicalMaterial
        first.traverse(o => {
          const m = o as THREE.Mesh
          if (!m.isMesh) return
          const mats = Array.isArray(m.material) ? m.material : [m.material]
          for (const mat of mats) {
            const std = mat as THREE.MeshStandardMaterial
            const nm = (std.name || '').toLowerCase() + (std.userData?.name || '')
            if (/glass|стекл/.test(nm) || std.metalness > 0.1) {
              std.transparent = true
              std.opacity = 0.55
              std.roughness = 0.1
              std.metalness = 0
              std.depthWrite = false
              std.side = THREE.DoubleSide
              std.color.multiplyScalar(0.6)
            }
          }
        })
        // репивот: bbox-центр (x,z) и низ — в origin обёртки
        const wrap = new THREE.Group()
        wrap.add(first)
        const b = new THREE.Box3().setFromObject(wrap)
        const c = b.getCenter(new THREE.Vector3())
        first.position.sub(c)                      // центр bbox → (0,0,0)
        first.position.y += b.getSize(new THREE.Vector3()).y / 2   // низ на 0
        // замеряем уже репивоченный
        const b2 = new THREE.Box3().setFromObject(wrap)
        const s2 = b2.getSize(new THREE.Vector3())
        // v179-ФИКС «ОКНО 130 МЕТРОВ»: модель в сантиметрах (Sketchfab
        // export) — нормируем прототип к 1×1 м: тогда игровой масштаб
        // задаётся ТОЛЬКО в game.ts (targetH/targetW), сюрпризов нет
        const norm = 1 / Math.max(s2.x, s2.y)
        first.scale.setScalar(norm)
        const b3 = new THREE.Box3().setFromObject(wrap)
        const s3 = b3.getSize(new THREE.Vector3())
        windowProto = { group: wrap, w: Math.max(0.01, s3.x), h: Math.max(0.01, s3.y) }
        console.log('[props] окно дерево (репивот+норм v179):', windowProto.w.toFixed(3), '×', windowProto.h.toFixed(3))
      }
    } catch (e) {
      console.warn('[props] окно load fail:', (e as Error).message?.slice(0, 80))
    }
    for (const cb of propsCbs) { try { cb() } catch (e) { console.warn(e) } }
    propsCbs.length = 0
    return propsReady()
  })()
  return propsPromise
}

/** деревянное окно-прототип (норм-ширина прото.w) — для клонирования;
 *  null пока кит не загружен */
export function getWoodWindowProto(): { group: THREE.Group; w: number; h: number } | null {
  if (!windowProto) return null
  return { group: windowProto.group.clone(true), w: windowProto.w, h: windowProto.h }
}

/** колесо в масштабе мира.
 *  Возвращает { spin, support, gondolas, cabinWorldR, hubLift }:
 *   spin/support — pivot в центре колеса (позиция = ступица),
 *   gondolas[i] — группы-обёртки кабинок: pivot в ТОЧКЕ ЦЕНТРА
 *   корпуса (сиденье ниже на RIDE.wheelSeatDrop, см. rides.ts),
 *   cabinWorldR — радиус кабинок в мировых метрах,
 *   hubLift — высота ступицы НАД ЗЕМЛЁЙ в мировых метрах при
 *   данном масштабе (низ опор модели стоит на земле) */
export function buildFerrisWheel(targetR: number): {
  spin: THREE.Group
  support: THREE.Group
  gondolas: THREE.Group[]
  cabinWorldR: number
  hubLift: number
} | null {
  if (!ferrisProto) return null
  const scale = targetR / FERRIS.rimR
  const spin = ferrisProto.spin.clone(true)
  const support = ferrisProto.support.clone(true)
  for (const grp of [spin, support]) {
    grp.scale.setScalar(scale)
    grp.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true }
    })
  }
  // кабинки: ищем рекурсивно узлы-корпуса /^cab/ (cab_13,
  // cab.001_18, …). repivot-обёртка перенесла прототип на
  // (0, −0.14, 0) — центры кабинок в системе спина ≈ их
  // модельные координаты минус ступица
  const gondolas: THREE.Group[] = []
  const cabList: THREE.Object3D[] = []
  spin.traverse(o => { if (/^cab/.test(o.name)) cabList.push(o) })
  for (const cab of cabList) {
    const b = new THREE.Box3().setFromObject(cab)
    if (b.isEmpty()) continue
    const c = b.getCenter(new THREE.Vector3())
    const r = Math.hypot(c.x, c.y)
    if (r < 0.8 || r > 2.2) continue
    const wrapper = new THREE.Group()
    wrapper.position.copy(c)
    // отцепить корпус от родителя и перенести в обёртку,
    // сохраняя мировую позицию локальным сдвигом
    cab.parent?.remove(cab)
    cab.position.sub(c)
    wrapper.add(cab)
    spin.add(wrapper)
    gondolas.push(wrapper)
  }
  gondolas.sort((a, b) => Math.atan2(a.position.x, a.position.y) - Math.atan2(b.position.x, b.position.y))
  // высота ступицы над землёй: (hubY − groundY) модельных → мир
  const hubLift = (FERRIS.hubY - FERRIS.groundY) * scale
  return { spin, support, gondolas, cabinWorldR: FERRIS.cabR * scale, hubLift }
}
