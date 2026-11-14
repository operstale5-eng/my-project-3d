// v85_bindmatrix.ts — какая конфигурация не ломает скиннинг:
// A: всё на FBX-root (нынешняя)
// B: обёртка Group(q,s,pos) → root (как в первой попытке)
// C: soldier-паттерн: scale+pos на root, ПОВОРОТ на обёртке-родителе
// D: soldier-паттерн чистый: scale+pos на root (без поворота) — эталон
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { readFileSync } from 'fs'
;(globalThis as { document?: unknown }).document ??= {
  createElementNS: () => ({ style: {} }), createElement: () => ({ style: {} }),
}

function skinRange(mesh: THREE.SkinnedMesh) {
  const geo = mesh.geometry, pos = geo.attributes.position.array
  const si = geo.attributes.skinIndex.array, sw = geo.attributes.skinWeight.array
  const bones = mesh.skeleton.bones, inv = mesh.skeleton.boneInverses
  const bm = mesh.bindMatrix.elements, bmi = mesh.bindMatrixInverse.elements, mw = mesh.matrixWorld.elements
  const ap = (m: number[], x: number, y: number, z: number) => [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ]
  const off = bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, inv[i]).elements)
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
  for (let i = 0; i < pos.length / 3; i += 3) {
    const sv = ap(bm, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
    let s = [0, 0, 0]
    for (let k = 0; k < 4; k++) {
      const w = sw[i * 4 + k]
      if (w <= 0) continue
      const b = off[si[i * 4 + k]]
      s[0] += (b[0] * sv[0] + b[4] * sv[1] + b[8] * sv[2] + b[12]) * w
      s[1] += (b[1] * sv[0] + b[5] * sv[1] + b[9] * sv[2] + b[13]) * w
      s[2] += (b[2] * sv[0] + b[6] * sv[1] + b[10] * sv[2] + b[14]) * w
    }
    const t = ap(bmi, s[0], s[1], s[2])
    const f = ap(mw, t[0], t[1], t[2])
    for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], f[a]); mx[a] = Math.max(mx[a], f[a]) }
  }
  return `X=${(mx[0] - mn[0]).toFixed(3)} Y=${(mx[1] - mn[1]).toFixed(3)} Z=${(mx[2] - mn[2]).toFixed(3)} центр=(${((mx[0] + mn[0]) / 2).toFixed(2)},${((mx[1] + mn[1]) / 2).toFixed(2)},${((mx[2] + mn[2]) / 2).toFixed(2)})`
}

const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0.5, 0.1))
const s = 0.001146

function fresh(): THREE.Object3D {
  return new FBXLoader().parse(new Uint8Array(readFileSync('/home/z/my-project/public/models/weapons/anim/akm.fbx')).buffer, '')
}

// A: всё на root
{
  const root = fresh()
  root.updateMatrixWorld(true)
  root.quaternion.copy(q); root.scale.setScalar(s)
  root.updateMatrixWorld(true)
  const mesh = root.getObjectByName('Rifle') as THREE.SkinnedMesh
  console.log('A root-T       :', skinRange(mesh))
  const cl = cloneSkinned(root)
  const m2 = cl.getObjectByName('Rifle') as THREE.SkinnedMesh
  cl.updateMatrixWorld(true)
  console.log('A root-T clone :', skinRange(m2))
}
// B: обёртка
{
  const root = fresh()
  const wrap = new THREE.Group()
  wrap.quaternion.copy(q); wrap.scale.setScalar(s)
  wrap.add(root)
  wrap.updateMatrixWorld(true)
  const mesh = root.getObjectByName('Rifle') as THREE.SkinnedMesh
  console.log('B wrapper      :', skinRange(mesh))
}
// C: soldier-паттерн: scale на root, поворот на обёртке-родителе
{
  const root = fresh()
  const wrap = new THREE.Group()
  wrap.quaternion.copy(q)
  root.scale.setScalar(s)
  wrap.add(root)
  wrap.updateMatrixWorld(true)
  const mesh = root.getObjectByName('Rifle') as THREE.SkinnedMesh
  console.log('C soldier-style:', skinRange(mesh))
  const cl = cloneSkinned(wrap)
  const m2 = cl.getObjectByName('Rifle') as THREE.SkinnedMesh
  cl.updateMatrixWorld(true)
  console.log('C clone        :', skinRange(m2))
}
// D: эталон — только масштаб (как солдат)
{
  const root = fresh()
  root.updateMatrixWorld(true)
  root.scale.setScalar(s)
  root.updateMatrixWorld(true)
  const mesh = root.getObjectByName('Rifle') as THREE.SkinnedMesh
  console.log('D только scale :', skinRange(mesh))
}
