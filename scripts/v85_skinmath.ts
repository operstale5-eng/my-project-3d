// v85_skinmath.ts — воспроизводим формулу шейдера скиннинга в JS:
// final = mesh.matrixWorld × bindMatrixInv × [Σ wᵢ·(boneᵢ.matrixWorld × boneInvᵢ)] × bindMatrix × vertex
// Сравниваем с "bind-позой" (geometry × matrixWorld) для:
//  а) СВОЕЙ пушки (q/s/pos на FBX-root)  б) Swat-солдата (scale 0.01 на root)
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { readFileSync } from 'fs'

// FBX-парсеру нужны DOM-примитивы (встроенные текстуры)
;(globalThis as { document?: unknown }).document ??= {
  createElementNS: () => ({ style: {} }),
  createElement: () => ({ style: {} }),
}

function skinnedWorldCenter(mesh: THREE.SkinnedMesh) {
  const geo = mesh.geometry
  const pos = geo.attributes.position.array as ArrayLike<number>
  const skinIdx = geo.attributes.skinIndex.array as ArrayLike<number>
  const skinW = geo.attributes.skinWeight.array as ArrayLike<number>
  const bones = mesh.skeleton.bones
  const inv = mesh.skeleton.boneInverses
  const bm = mesh.bindMatrix.elements
  const bmi = mesh.bindMatrixInverse.elements
  const mw = mesh.matrixWorld.elements
  const apply = (m: number[], x: number, y: number, z: number) => [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ]
  let cx = 0, cy = 0, cz = 0, n = 0
  const step = Math.max(1, Math.floor(geo.attributes.position.count / 200))
  for (let i = 0; i < geo.attributes.position.count; i += step) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]
    // bindMatrix × vertex
    const sv = apply(bm, x, y, z)
    let sx = 0, sy = 0, sz = 0
    for (let k = 0; k < 4; k++) {
      const w = skinW[i * 4 + k]
      if (w <= 0) continue
      const b = bones[skinIdx[i * 4 + k]]
      const off = new THREE.Matrix4().multiplyMatrices(b.matrixWorld, inv[skinIdx[i * 4 + k]])
      const v = apply(off.elements, sv[0], sv[1], sv[2])
      sx += v[0] * w; sy += v[1] * w; sz += v[2] * w
    }
    // bindMatrixInverse × skinned, затем matrixWorld
    const t = apply(bmi, sx, sy, sz)
    const f = apply(mw, t[0], t[1], t[2])
    cx += f[0]; cy += f[1]; cz += f[2]; n++
  }
  return { center: [+ (cx / n).toFixed(3), +(cy / n).toFixed(3), +(cz / n).toFixed(3)], n }
}

// --- а) моя пушка через РЕАЛЬНЫЙ пайплайн (без текстур — DOM не нужен) ---
import { buildAnimGunFromFBX } from '../src/lib/game/weapons3d'
const buf = readFileSync('/home/z/my-project/public/models/weapons/anim/akm.fbx')
const proto = buildAnimGunFromFBX('akm', new Uint8Array(buf).buffer)!
proto.updateMatrixWorld(true)
const gmesh = proto.getObjectByName('merged') as THREE.SkinnedMesh
console.log('AKM (q/s/pos на root): скелетный центр мира:', JSON.stringify(skinnedWorldCenter(gmesh)))
// для сравнения — bind-поза (geometry×matrixWorld):
const bb = gmesh.geometry.boundingBox ?? (gmesh.geometry.computeBoundingBox(), gmesh.geometry.boundingBox)
console.log('AKM bind bbox по matrixWorld: z=[', bb.min.z.toFixed(2), '..', bb.max.z.toFixed(2), '] (ожидаю ±0.55)')

// --- б) Swat-солдат: scale на root (эталон работы) — с текстурами,
// нужен полный шим картинки ---
;(globalThis as { Image?: unknown }).Image = class {
  addEventListener() { /* сразу «загружено» не нужно — FBX ждёт onload */ }
  removeEventListener() {}
}
;(globalThis as { document?: unknown }).document = {
  createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }),
  createElement: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }),
}
try {
  const swatBuf = readFileSync('/home/z/my-project/public/models/Swat.fbx')
  const swat = new FBXLoader().parse(new Uint8Array(swatBuf).buffer, '')
  swat.updateMatrixWorld(true)
  let swatMesh: THREE.SkinnedMesh | null = null
  swat.traverse(o => { const m = o as THREE.Mesh; if (!swatMesh && m.isMesh) swatMesh = m as THREE.SkinnedMesh })
  swat.scale.multiplyScalar(0.01)
  swat.updateMatrixWorld(true)
  console.log('SWAT скейл-на-root: скелетный центр мира:', JSON.stringify(skinnedWorldCenter(swatMesh!)))
} catch (e) {
  console.log('SWAT пропущен:', (e as Error).message.slice(0, 60))
}
