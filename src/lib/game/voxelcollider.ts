// ============================================================
// v254 «ВОЙТИ В МОДЕЛЬ»: воксельные коллайдеры по РЕАЛЬНЫМ
// треугольникам GLB-модели (репорт: «почему я не могу зайти в новые
// дома и в новые объекты — краны, экскаваторы, радиостанции, вышки»).
//
// Причина запрета — классы коллайдеров v249.2: глухая коробка по
// bbox (гаражи, АЗС, жилой дом, элеватор…) и «нога»-цилиндр у вышек.
// Коробка не пускает ни под крону крана, ни внутрь ангара.
//
// Здесь сетка XZ × слои по высоте: ячейка занята, если в неё попадает
// геометрия модели (выборка по треугольникам). Занятые ячейки
// склеиваются в прямоугольники (жадно, слой за слоем) → AABB-боксы
// для physics.ts. Пустоты модели остаются проходимы: под кроной крана,
// между ног вышки, сквозь открытый ворот ангара, между гусениц.
// Нижний слой не блокируется (пол модели стоит на земле — игрок
// ходит по рельефу внутри), а в закрытых моделях вырезается дверной
// проём (door), чтобы внутрь можно было войти.
// ============================================================
import * as THREE from 'three'
import type { Collider } from './physics'

export interface VoxelDoor {
  /** сторона модели, на которой вырезается проём: '+x' | '-x' | '+z' | '-z' */
  side: '+x' | '-x' | '+z' | '-z'
  /** ширина проёма, м */
  w: number
  /** высота проёма, м */
  h: number
  /** смещение центра проёма вдоль стены (вдоль другой оси), м */
  at?: number
}

export interface VoxelOpts {
  /** шаг сетки по XZ, м */
  cell?: number
  /** толщина слоя по высоте, м */
  slab?: number
  /** дверной проём (в локальных осях модели) */
  door?: VoxelDoor
  /** защита от взрыва числа боксов */
  maxBoxes?: number
}

export function voxelColliders(group: THREE.Object3D, o: VoxelOpts = {}): Collider[] {
  const cell = o.cell ?? 0.6
  const slab = o.slab ?? 0.6
  group.updateMatrixWorld(true)
  const bb = new THREE.Box3().setFromObject(group)
  // v273 «ДВЕРЬ ПОВЁРНУТОЙ МОДЕЛИ»: двери задаются стороной в ЛОКАЛЬНЫХ
  // осях модели ('+z' = фасад), а вырез считался по МИРОВОМУ bbox — у
  // повёрнутой модели (yaw) проём резался по чужой грани и не совпадал
  // с дверью модели: в дом было НЕ войти (репорт юзера). Считаем
  // ЛОКАЛЬНЫЙ bbox (геометрия в осях группы) и inverse matrixWorld —
  // клетки переводим в локальный кадр в inDoor ниже.
  const invG = group.matrixWorld.clone().invert()
  const localBB = new THREE.Box3()
  {
    let has = false
    const v = new THREE.Vector3()
    group.traverse(obj => {
      const m = obj as THREE.Mesh
      if (!m.isMesh || !m.geometry) return
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      const gb = m.geometry.boundingBox!
      if (!gb) return
      for (let ci = 0; ci < 8; ci++) {
        v.set(ci & 1 ? gb.max.x : gb.min.x, ci & 2 ? gb.max.y : gb.min.y, ci & 4 ? gb.max.z : gb.min.z)
        v.applyMatrix4(m.matrixWorld).applyMatrix4(invG)
        if (!has) { localBB.min.copy(v); localBB.max.copy(v); has = true }
        else localBB.expandByPoint(v)
      }
    })
    if (!has) localBB.copy(bb)   // без мешей — откат на мировой
  }
  const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z
  if (!(sx > 0 && sy > 0 && sz > 0)) return []
  const NX = Math.max(1, Math.ceil(sx / cell)), NZ = Math.max(1, Math.ceil(sz / cell)), NY = Math.max(1, Math.ceil(sy / slab))
  if (NX * NZ * NY > 90000) return []
  const occ = new Uint8Array(NX * NZ * NY)
  const base = bb.min
  const mark = (x: number, y: number, z: number) => {
    const ix = Math.floor((x - base.x) / cell), iz = Math.floor((z - base.z) / cell)
    if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) return
    const iy = Math.floor((y - base.y) / slab)
    if (iy < 0 || iy >= NY) return
    occ[(iy * NZ + iz) * NX + ix] = 1
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3()
  let tris = 0
  group.traverse((obj) => {
    const m = obj as THREE.Mesh
    if (!m.isMesh || !m.geometry?.attributes?.position) return
    const pa = m.geometry.attributes.position
    const ia = m.geometry.index
    const n = ia ? ia.count : pa.count
    const step = cell * 0.5
    for (let i = 0; i + 2 < n; i += 3) {
      a.fromBufferAttribute(pa, ia ? ia.getX(i) : i).applyMatrix4(m.matrixWorld)
      b.fromBufferAttribute(pa, ia ? ia.getX(i + 1) : i + 1).applyMatrix4(m.matrixWorld)
      c.fromBufferAttribute(pa, ia ? ia.getX(i + 2) : i + 2).applyMatrix4(m.matrixWorld)
      tris++
      // выборка по барицентрической решётке: шаг ~cell/2 по длинной стороне
      const lab = a.distanceTo(b), lbc = b.distanceTo(c), lca = c.distanceTo(a)
      const lmax = Math.max(lab, lbc, lca)
      const k = Math.max(1, Math.ceil(lmax / step))
      for (let u = 0; u <= k; u++) {
        for (let v = 0; v <= k - u; v++) {
          const w = k - u - v
          p.set((a.x * w + b.x * u + c.x * v) / k, (a.y * w + b.y * u + c.y * v) / k, (a.z * w + b.z * u + c.z * v) / k)
          mark(p.x, p.y, p.z)
        }
      }
    }
  })
  if (!tris) return []

  // дверной проём: клетки в полосе стены на заданной стороне
  const door = o.door
  // v273 «ДВЕРЬ ПОВЁРНУТОЙ МОДЕЛИ» (репорт: «почему я не могу зайти в
  // новые дома»): двери задаются в ЛОКАЛЬНЫХ осях модели ('+z' = фасад
  // модели), но вырез считался по МИРОВОМУ bbox — у повёрнутой модели
  // (yaw) проём резался по чужой грани, не совпадая с дверью модели.
  // Теперь: клетка (мир) → ЛОКАЛЬ точка (inverse matrixWorld),
  // полоса двери — по localBB (оси модели, поворот учтён сам собой)
  const _dp = new THREE.Vector3()
  const inDoor = (ix: number, iz: number, iy: number): boolean => {
    if (!door || iy * slab >= door.h) return false
    _dp.set(base.x + (ix + 0.5) * cell, base.y + (iy + 0.5) * slab, base.z + (iz + 0.5) * cell)
    _dp.applyMatrix4(invG)
    const lx = _dp.x, lz = _dp.z
    const cx = (localBB.min.x + localBB.max.x) / 2, cz = (localBB.min.z + localBB.max.z) / 2
    const along = door.at ?? 0
    if (door.side === '+x') return lx > localBB.max.x - cell * 1.5 && Math.abs(lz - cz - along) < door.w / 2
    if (door.side === '-x') return lx < localBB.min.x + cell * 1.5 && Math.abs(lz - cz - along) < door.w / 2
    if (door.side === '+z') return lz > localBB.max.z - cell * 1.5 && Math.abs(lx - cx - along) < door.w / 2
    return lz < localBB.min.z + cell * 1.5 && Math.abs(lx - cx - along) < door.w / 2
  }

  const out: Collider[] = []
  const maxBoxes = o.maxBoxes ?? 900
  const y0All = base.y
  for (let iy = 0; iy < NY; iy++) {
    // нижний слой — пол модели: не блокируем (вход с земли)
    if (iy === 0) continue
    const y0 = y0All + iy * slab, y1 = y0 + slab
    // жадная склейка прямоугольников в слое
    const used = new Uint8Array(NX * NZ)
    for (let iz = 0; iz < NZ; iz++) {
      for (let ix = 0; ix < NX; ix++) {
        const id = iz * NX + ix
        if (used[id] || !occ[(iy * NZ + iz) * NX + ix] || inDoor(ix, iz, iy)) continue
        // ширина
        let w = 1
        while (ix + w < NX) {
          const nid = iz * NX + ix + w
          if (used[nid] || !occ[(iy * NZ + iz) * NX + ix + w] || inDoor(ix + w, iz, iy)) break
          w++
        }
        // высота (глубина по z) при той же ширине
        let d = 1
        grow: while (iz + d < NZ) {
          for (let q = 0; q < w; q++) {
            const nid = (iz + d) * NX + ix + q
            if (used[nid] || !occ[(iy * NZ + iz + d) * NX + ix + q] || inDoor(ix + q, iz + d, iy)) break grow
          }
          d++
        }
        for (let q = 0; q < d; q++) for (let r = 0; r < w; r++) used[(iz + q) * NX + ix + r] = 1
        out.push({
          kind: 'box',
          cx: base.x + (ix + w / 2) * cell, cz: base.z + (iz + d / 2) * cell,
          y0, y1,
          hx: (w * cell) / 2, hz: (d * cell) / 2,
        })
        if (out.length >= maxBoxes) return out
      }
    }
  }
  return out
}
