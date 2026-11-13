// v82: калибровка — плотность силуэта процедурных v79 против реальных
import * as THREE from 'three'
import { buildWeaponModel } from '../src/lib/game/weapons3d'

function coverage(mesh: THREE.Mesh): { cf: number; cd: number; tris: number } {
  const rc = new THREE.Raycaster()
  const mat = mesh.material as THREE.MeshLambertMaterial | THREE.MeshLambertMaterial[]
  const geo = mesh.geometry as THREE.BufferGeometry
  geo.computeBoundingBox()
  const bb = geo.boundingBox!
  const orig = new THREE.Vector3(bb.max.x + 0.5, 0, 0)
  const dir = new THREE.Vector3(-1, 0, 0)
  const H = bb.max.y - bb.min.y, D = bb.max.z - bb.min.z
  const ny = Math.max(24, Math.round(H * 60))
  const nz = Math.max(48, Math.round(D * 60))
  let front = 0, dbl = 0, total = 0
  const sides = [THREE.FrontSide, THREE.DoubleSide]
  for (let s = 0; s < 2; s++) {
    const arr = Array.isArray(mat) ? mat : [mat]
    for (const m of arr) (m as THREE.MeshLambertMaterial).side = sides[s]
    for (let iy = 0; iy < ny; iy++) {
      const y = bb.min.y + (H / ny) * (iy + 0.5)
      for (let iz = 0; iz < nz; iz++) {
        const z = bb.min.z + (D / nz) * (iz + 0.5)
        if (s === 0) total++
        orig.set(bb.max.x + 0.5, y, z)
        rc.set(orig, dir)
        if (rc.intersectObject(mesh, false).length > 0) { if (s === 0) front++; else dbl++ }
      }
    }
  }
  for (const m of (Array.isArray(mat) ? mat : [mat])) (m as THREE.MeshLambertMaterial).side = THREE.FrontSide
  return { cf: front / total, cd: dbl / total, tris: (geo.index ? geo.index.count : geo.attributes.position.count) / 3 }
}

for (const id of ['akm', 'm416', 'p92', 's686']) {
  const model = buildWeaponModel(id)
  const mesh = model.getObjectByName('merged') as THREE.Mesh
  if (!mesh) { console.log(id, 'нет merged'); continue }
  const r = coverage(mesh)
  console.log(`процедурный ${id.padEnd(7)} FrontSide=${(r.cf * 100).toFixed(0)}% DoubleSide=${(r.cd * 100).toFixed(0)}% tris=${r.tris}`)
}
