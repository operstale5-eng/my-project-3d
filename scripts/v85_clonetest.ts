// v85_clonetest.ts — прототип vs КЛОН (SkeletonUtils): bbox мира меша.
// Симптом в браузере: клон рассыпается → проверяем где именно ломается.
import { buildAnimGunFromFBX } from '../src/lib/game/weapons3d'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import * as THREE from 'three'
import { readFileSync } from 'fs'

function meshWorldBBox(obj: THREE.Object3D): { len: number; h: number; z: [number, number] } | null {
  const mesh = obj.getObjectByName('merged') as THREE.Mesh | null
  if (!mesh) return null
  const root = obj
  root.updateMatrixWorld(true)
  const bb = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox!)
  const mw = mesh.matrixWorld.elements
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9
  for (const cx of [bb.min.x, bb.max.x]) for (const cy of [bb.min.y, bb.max.y]) for (const cz of [bb.min.z, bb.max.z]) {
    const wx = mw[0] * cx + mw[4] * cy + mw[8] * cz + mw[12]
    const wy = mw[1] * cx + mw[5] * cy + mw[9] * cz + mw[13]
    const wz = mw[2] * cx + mw[6] * cy + mw[10] * cz + mw[14]
    minX = Math.min(minX, wx); maxX = Math.max(maxX, wx)
    minY = Math.min(minY, wy); maxY = Math.max(maxY, wy)
    minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz)
  }
  return { len: +(maxZ - minZ).toFixed(3), h: +(maxY - minY).toFixed(3), z: [+minZ.toFixed(2), +maxZ.toFixed(2)] }
}

const D = '/home/z/my-project/public/models/weapons/anim'
const buf = readFileSync(`${D}/akm.fbx`)
const proto = buildAnimGunFromFBX('akm', new Uint8Array(buf).buffer)!
console.log('PROTO :', JSON.stringify(meshWorldBBox(proto)))
const clone = cloneSkinned(proto)
console.log('CLONE :', JSON.stringify(meshWorldBBox(clone)))
// а теперь как в солдате: трансформ НА КОРНЕ FBX (без обёртки) — тот же
// эксперимент: возьмём сырой FBX, положим кватернион+масштаб на root
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
const root2 = new FBXLoader().parse(new Uint8Array(buf).buffer, '')
root2.updateMatrixWorld(true)
const wrap2 = new THREE.Group()
wrap2.add(root2)
root2.quaternion.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0))
root2.scale.setScalar(0.001146)
;(root2.getObjectByName('Rifle') as THREE.Mesh).name = 'merged'
wrap2.updateMatrixWorld(true)
console.log('ROOT-T (поворот на корне):', JSON.stringify(meshWorldBBox(wrap2)))
const clone2 = cloneSkinned(wrap2)
console.log('ROOT-T CLONE:', JSON.stringify(meshWorldBBox(clone2)))
