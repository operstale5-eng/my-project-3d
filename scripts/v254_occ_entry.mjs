// v254_occ_entry.mjs — «заполнение» моделей по высоте: где пол, стены,
// проёмы (для коллайдеров и посадочных точек). Модели — настоящим
// загрузчиком игры (props.ts → buildWorldProp, масштаб по высоте).
// Результат — window.__probeOut (текст).
import * as THREE from 'three'
import * as P from '../src/lib/game/props.ts'

const f = (n) => Number.isFinite(n) ? +n.toFixed(2) : NaN

function trisOf(root) {
  const tris = []
  root.updateMatrixWorld(true)
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    const pa = o.geometry.attributes.position, ia = o.geometry.index
    const v = new THREE.Vector3()
    const n = ia ? ia.count : pa.count
    for (let i = 0; i + 2 < n; i += 3) {
      const t = []
      for (let j = 0; j < 3; j++) { v.fromBufferAttribute(pa, ia ? ia.getX(i + j) : i + j).applyMatrix4(o.matrixWorld); t.push(v.clone()) }
      tris.push(t)
    }
  })
  return tris
}

function levels(root, cell = 0.5, maxLevels = 24, withMap) {
  const tris = trisOf(root)
  const bb = new THREE.Box3().setFromObject(root)
  const sz = bb.getSize(new THREE.Vector3())
  const NX = Math.ceil(sz.x / cell) + 1, NZ = Math.ceil(sz.z / cell) + 1
  const NY = Math.min(maxLevels, Math.ceil(sz.y / cell) + 1)
  const occ = new Uint8Array(NX * NZ * NY)
  for (const t of tris) {
    const e1 = t[1].clone().sub(t[0]), e2 = t[2].clone().sub(t[0])
    const n = Math.max(1, Math.ceil(Math.max(e1.length(), e2.length()) / (cell * 0.7)))
    const p = new THREE.Vector3()
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) {
      p.copy(t[0]).addScaledVector(e1, a / n).addScaledVector(e2, b / n)
      const ix = Math.floor((p.x - bb.min.x) / cell), iz = Math.floor((p.z - bb.min.z) / cell)
      if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue
      const iy = Math.min(NY - 1, Math.max(0, Math.floor((p.y - bb.min.y) / cell)))
      occ[(iy * NZ + iz) * NX + ix] = 1
    }
  }
  const out = [`bbox x ${f(bb.min.x)}..${f(bb.max.x)} y ${f(bb.min.y)}..${f(bb.max.y)} z ${f(bb.min.z)}..${f(bb.max.z)} | трисов ${tris.length} | сетка ${NX}×${NZ}, шаг ${cell} м`]
  // радиальный профиль: занятые ячейки по кольцам (от центра bbox)
  const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2
  const NR = Math.ceil(Math.hypot(sz.x, sz.z) / 2 / cell) + 1
  for (let iy = NY - 1; iy >= 0; iy--) {
    let cnt = 0
    const ring = new Uint8Array(NR)
    const rows = []
    for (let iz = 0; iz < NZ; iz++) {
      let r = ''
      for (let ix = 0; ix < NX; ix++) {
        const v = occ[(iy * NZ + iz) * NX + ix]
        r += v ? '#' : '.'
        if (v) { cnt++; ring[Math.min(NR - 1, Math.floor(Math.hypot(bb.min.x + (ix + 0.5) * cell - cx, bb.min.z + (iz + 0.5) * cell - cz) / cell))] = 1 }
      }
      rows.push(r)
    }
    let rmin = -1, rmax = -1
    for (let k = 0; k < NR; k++) if (ring[k]) { if (rmin < 0) rmin = k; rmax = k }
    out.push(`y ${f(bb.min.y + iy * cell)}..${f(bb.min.y + (iy + 1) * cell)}: занято ${cnt} | радиус ${rmin < 0 ? '-' : f(rmin * cell) + '..' + f(rmax * cell)}`)
    if (withMap && withMap(iy)) out.push(...rows)
  }
  return out
}

async function run() {
  const out = []
  await P.loadWorldProps()
  const which = (window.__occ || 'all')
  if (which === 'all' || which === 'carousel') {
    const c = P.buildWorldProp('carousel_sf', 0).group
    c.updateMatrixWorld(true)
    out.push('=== КАРУСЕЛЬ (натуральный масштаб) ===')
    out.push(...levels(c, 0.5, 16, (iy) => iy <= 3))
    // спинки/седла фигур: bbox каждой фигуры-меша под joint
    for (const nm of ['joint2_01', 'joint3_03', 'joint4_05', 'joint5_010', 'joint6_012', 'joint7_014']) {
      const j = c.getObjectByName(nm)
      if (!j) { out.push(`${nm}: нет`); continue }
      const bb = new THREE.Box3().setFromObject(j)
      const m = j.children[0]
      out.push(`${nm}: bbox y ${f(bb.min.y)}..${f(bb.max.y)} x ${f(bb.min.x)}..${f(bb.max.x)} z ${f(bb.min.z)}..${f(bb.max.z)} | фигура=${m?.name} лок.позиция фигуры (${f(m?.position.x)},${f(m?.position.y)},${f(m?.position.z)}) | вращение joint (${j.rotation.x.toFixed(2)},${j.rotation.y.toFixed(2)},${j.rotation.z.toFixed(2)})`)
    }
    // что делает клип «Take 001»: вращает ли карусель, как прыгают фигуры
    const clip = P.getWorldPropClip('carousel_sf')
    if (clip) {
      const c2 = P.buildWorldProp('carousel_sf', 0).group
      c2.updateMatrixWorld(true)
      const mx = new THREE.AnimationMixer(c2)
      mx.clipAction(clip).play()
      const j = c2.getObjectByName('joint2_01'), j4 = c2.getObjectByName('joint4_05')
      const c00 = c2.getObjectByName('Carousel_00'), c16 = c2.getObjectByName('Carousel_016'), rj = c2.getObjectByName('_rootJoint')
      for (const t of [0, 0.5, 1, 2, 3.75, 7.5, 11.25, 14.99]) {
        mx.setTime(t); c2.updateMatrixWorld(true)
        const p = j.getWorldPosition(new THREE.Vector3()), q = j4.getWorldPosition(new THREE.Vector3())
        out.push(`клип t=${t}: joint2 мир (${f(p.x)},${f(p.y)},${f(p.z)}) r=${f(Math.hypot(p.x, p.z))} | joint4 (сани) мир (${f(q.x)},${f(q.y)},${f(q.z)}) | Carousel_00 rot.y=${f(c00.rotation.y)} Carousel_016 rot.y=${f(c16.rotation.y)} root rot.y=${f(rj.rotation.y)}`)
      }
    }
  }
  if (which === 'all' || which === 'pumpjack') {
    const c = P.buildWorldProp('pumpjack_sf', 7).group
    c.updateMatrixWorld(true)
    out.push('\n=== КАЧАЛКА (высота 7 м) ===')
    out.push(...levels(c, 0.5, 16, (iy) => iy <= 2 || iy === 6))
    c.traverse((o) => { if (o.isMesh) { const bb = new THREE.Box3().setFromObject(o); out.push(`меш ${o.name}: y ${f(bb.min.y)}..${f(bb.max.y)} x ${f(bb.min.x)}..${f(bb.max.x)} z ${f(bb.min.z)}..${f(bb.max.z)} v=${o.geometry.attributes.position.count}`) } })
  }
  if (which === 'all' || which === 'bench') {
    const c = P.buildWorldProp('bench_sf', 0).group
    c.updateMatrixWorld(true)
    const tris = trisOf(c)
    let zHi = 0, nHi = 0, zLo = 0, nLo = 0
    for (const t of tris) {
      const y = (t[0].y + t[1].y + t[2].y) / 3, z = (t[0].z + t[1].z + t[2].z) / 3
      if (y > 0.55) { zHi += z; nHi++ } else if (y < 0.3) { zLo += z; nLo++ }
    }
    out.push(`\n=== СКАМЕЙКА: спинка (y>0.55) средний z = ${f(zHi / Math.max(1, nHi))} (трисов ${nHi}); низ (y<0.3) средний z = ${f(zLo / Math.max(1, nLo))}`)
    out.push(...levels(c, 0.25, 5, () => true))
  }
  window.__probeOut = out.join('\n')
}
run().catch((e) => { window.__probeOut = 'ERROR ' + ((e && e.stack) || e) })
