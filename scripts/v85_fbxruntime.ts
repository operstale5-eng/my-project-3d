// v85_fbxruntime.ts — проверка РЕАЛЬНОГО рантайм-пайплайна
// buildAnimGunFromFBX: итоговый прототип дуло -Z, длина = weaponLength,
// клипы зарегистрированы, материал Lambert(vertexColors)
import { buildAnimGunFromFBX, animGunActions, weaponLength } from '../src/lib/game/weapons3d'
import * as THREE from 'three'
import { readFileSync } from 'fs'

const D = '/home/z/my-project/public/models/weapons/anim'
for (const id of ['akm', 'awm', 's1897', 'p92', 'nagant', 'p90']) {
  const buf = readFileSync(`${D}/${id}.fbx`)
  const proto = buildAnimGunFromFBX(id, new Uint8Array(buf).buffer)
  if (!proto) { console.log(`${id}: FAIL (null)`); continue }
  // мировой bbox прототипа (bind-поза, прототип в нуле)
  const mesh = proto.getObjectByName('merged') as THREE.Mesh
  mesh.updateWorldMatrix(true, false)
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
  const L = weaponLength(id)
  const acts = animGunActions(id)
  const mat = mesh.material as THREE.MeshLambertMaterial
  // тонкость концов: посчитаем по 12 срезам вдоль Z (по вершинам мира)
  const pos = mesh.geometry.attributes.position
  const n = pos.count
  const N = 12
  const cnt = new Array(N).fill(0)
  for (let i = 0; i < n; i++) {
    const x = pos.array[i * 3], y = pos.array[i * 3 + 1], z = pos.array[i * 3 + 2]
    const wz = mw[2] * x + mw[6] * y + mw[10] * z + mw[14]
    let s = Math.floor((wz - minZ) / (maxZ - minZ || 1) * N)
    if (s < 0) s = 0; if (s >= N) s = N - 1
    cnt[s]++
  }
  const head = cnt[0] + cnt[1] + cnt[2]
  const tail = cnt[N - 1] + cnt[N - 2] + cnt[N - 3]
  console.log(`${id}: len=${(maxZ - minZ).toFixed(2)} (L=${L}) H=${(maxY - minY).toFixed(2)} W=${(maxX - minX).toFixed(2)} ` +
    `thin=${head < tail ? '-Z(дуло спереди)' : '+Z(ПЕРЕВЁРНУТО!)'} ` +
    `z=[${minZ.toFixed(2)}..${maxZ.toFixed(2)}] mat=${mat?.type}vc=${mat?.vertexColors} ` +
    `fire=${acts?.fire?.name ?? '-'} reload=${acts?.reload?.name ?? '-'}`)
}
