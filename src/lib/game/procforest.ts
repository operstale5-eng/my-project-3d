// ============================================================
// v191 «ГАРАНТИРОВАННЫЙ ЛЕС»: процедурный слой деревьев.
// Юзер: «расставь деревья сам по одному в каждом месте на всю
// карту». GLB-кит зависит от сети/таймаутов/памяти — на слабом
// железе масс-лес не доезжал вовсе («деревья остались там же»).
// Этот слой ставится СИНХРОННО при старте матча: 0 сети,
// 2 draw call (хвойные + лиственные InstancedMesh), ~11К деревьев.
// GLB-модели (герои-сканы/анимации/кусты/декор) — сверху, как
// детализация; их недогруз больше не влияет на наличие леса.
// ============================================================
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { addCollidersToGrid } from './physics'
import { NATURE_SPOTS } from './world'

export interface ProcForestStats { placed: number; conifers: number; deciduous: number; colliders: number }
const stats: ProcForestStats = { placed: 0, conifers: 0, deciduous: 0, colliders: 0 }
export function procForestStats(): ProcForestStats { return stats }

type Spot = { x: number; z: number; h: number; s: number; conifer: boolean; road?: boolean }

function paint(geo: THREE.BufferGeometry, r: number, g: number, b: number): THREE.BufferGeometry {
  const n = geo.attributes.position.count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { arr[i * 3] = r; arr[i * 3 + 1] = g; arr[i * 3 + 2] = b }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return geo
}

/** прототип ЮНИТ-высоты (bbox ровно 0..1 по y): ствол+крона одним
 *  мешем с vertexColors (низкополигонально: ~50-150 трис на дерево) */
function proto(conifer: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  if (conifer) {
    const trunk = new THREE.CylinderGeometry(0.05, 0.09, 0.20, 6, 1, true)
    trunk.translate(0, 0.10, 0)
    parts.push(paint(trunk, 0.33, 0.23, 0.15))
    const crown = new THREE.ConeGeometry(0.30, 0.86, 8, 3)
    crown.translate(0, 0.18 + 0.43, 0)
    parts.push(paint(crown, 0.10, 0.27, 0.11))
  } else {
    const trunk = new THREE.CylinderGeometry(0.055, 0.10, 0.44, 6, 1, true)
    trunk.translate(0, 0.22, 0)
    parts.push(paint(trunk, 0.36, 0.27, 0.18))
    const crown = new THREE.SphereGeometry(0.34, 9, 7)
    crown.scale(1, 0.8, 1)
    crown.translate(0, 0.60, 0)
    parts.push(paint(crown, 0.19, 0.37, 0.15))
  }
  const geo = mergeGeometries(parts, false)!
  geo.computeBoundingBox()
  const maxY = geo.boundingBox!.max.y
  geo.scale(1 / maxY, 1 / maxY, 1 / maxY)
  return geo
}

/** Рассадить лес по ВСЕМ NATURE_SPOTS синхронно. meshY — сэмплер
 *  видимого рельефа; rand — ГПСЧ матча. Коллайдеры стволов — только
 *  у точек «у дороги/города» (флаг road от world.ts), всегда ровно
 *  под поставленным деревом — слепых «капсул Unity» не бывает. */
export function buildProceduralForest(
  scene: THREE.Scene,
  meshY: (x: number, z: number) => number,
  rand: () => number,
): void {
  const t0 = performance.now()
  const spots = NATURE_SPOTS as Spot[]
  if (!spots.length) return
  const cols: import('./physics').Collider[] = []
  const mk = (list: Spot[], isConifer: boolean): void => {
    if (!list.length) return
    const im = new THREE.InstancedMesh(proto(isConifer), new THREE.MeshLambertMaterial({ vertexColors: true }), list.length)
    im.castShadow = false      // v191: FPS — теневой проход по 11К деревьев ×2 рендера не нужен
    im.receiveShadow = false
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const col = new THREE.Color()
    list.forEach((sp, i) => {
      const my = meshY(sp.x, sp.z)
      const y = isFinite(my) ? my : sp.h     // fallback на высоту генерации
      const h = (isConifer ? 11 : 9) * sp.s * (0.9 + rand() * 0.3)
      q.setFromAxisAngle(up, rand() * Math.PI * 2)
      m4.compose(new THREE.Vector3(sp.x, y - 0.25, sp.z), q, new THREE.Vector3(h, h, h))
      im.setMatrixAt(i, m4)
      const v = 0.88 + rand() * 0.24        // вариация яркости ±12%
      col.setRGB(v, v * (0.94 + rand() * 0.12), v * 0.92)
      im.setColorAt(i, col)
      stats.placed++
      if (isConifer) stats.conifers++; else stats.deciduous++
      if (sp.road) {
        cols.push({ kind: 'cylinder', cx: sp.x, cz: sp.z, y0: y, y1: y + Math.min(5, h * 0.55), r: 0.45 * sp.s + 0.15 })
      }
    })
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.computeBoundingSphere()
    scene.add(im)
    layer.push(im)
  }
  mk(spots.filter(s => s.conifer), true)
  mk(spots.filter(s => !s.conifer), false)
  if (cols.length) { addCollidersToGrid(cols); stats.colliders = cols.length }
  console.log('[forest] v191 ГАРАНТИРОВАННЫЙ лес (процедурный слой):', stats.placed, 'деревьев (',
    stats.conifers, 'хвойных +', stats.deciduous, 'лиственных),', stats.colliders, 'коллайдеров у дорог | 2 draw call, 0 сети,',
    ((performance.now() - t0) / 1000).toFixed(2) + 'с')
}

// ============================================================
// v192 «СВАП»: процедурный слой сменяемый. Когда кит загрузился и
// массовый ГЛБ-лес встал на ТЕ ЖЕ NATURE_SPOTS (game.ts, цикл 1),
// примитивы убираются со сцены: вся карта получает фото-качество
// GLB-сканов (те же модели, что «в центре» на скрине юзера).
// Коллайдеры не трогаем: они привязаны к точкам, ГЛБ встаёт ровно
// на места примитивов.
// ============================================================
let layer: THREE.InstancedMesh[] = []

/** Убрать процедурную страховку (только после того, как массовый
 *  ГЛБ-лес реально встал). stats сохраняется — история «сколько
 *  деревьев было с первого кадра». */
export function disposeProceduralForest(scene: THREE.Scene): boolean {
  if (!layer.length) return false
  for (const im of layer) {
    scene.remove(im)
    im.geometry.dispose()
    ;(im.material as THREE.Material).dispose()
  }
  layer = []
  console.log('[forest] v192 СВАП: процедурная страховка убрана —',
    'весь остров теперь на ГЛБ-сканах (страховкой было', stats.placed, 'примитивов)')
  return true
}
