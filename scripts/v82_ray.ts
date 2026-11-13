// v82: решающий тест «просвечивания» — лучевая непрозрачность.
// Смотрим на испечённый ствол сбоку (+X), сетка лучей через силуэт:
//  • попадания FrontSide = что рисует рендер (наш материал)
//  • попадания DoubleSide = геометрия вообще
//  • дыры = лучи в силеэте, где FrontSide НЕ попадает, а DoubleSide ДА
//    (вывернутый обход) или не попадает никто (открытые края)
import * as fs from 'fs'
import * as THREE from 'three'
import { buildRealGunFromData, realGunIds } from '../src/lib/game/weapons3d'

async function main() {
  const rc = new THREE.Raycaster()
  const orig = new THREE.Vector3()
  const dir = new THREE.Vector3(-1, 0, 0)
  for (const id of realGunIds()) {
    const buf = fs.readFileSync(`public/models/weapons/${id}.glb`)
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    const proto = await buildRealGunFromData(id, ab)
    if (!proto) { console.log(`${id}: не собрался`); continue }
    const mesh = proto.getObjectByName('merged') as THREE.Mesh
    const mat = mesh.material as THREE.MeshLambertMaterial
    const geo = mesh.geometry as THREE.BufferGeometry
    geo.computeBoundingBox()
    const bb = geo.boundingBox!
    const x0 = bb.max.x + 0.5
    const H = bb.max.y - bb.min.y, D = bb.max.z - bb.min.z
    const ny = Math.max(24, Math.round(H * 60))
    const nz = Math.max(48, Math.round(D * 60))
    const hy = H / ny, hz = D / nz
    let front = 0, dbl = 0, total = 0
    // FrontSide — как рисует рендер
    mat.side = THREE.FrontSide
    for (let iy = 0; iy < ny; iy++) {
      const y = bb.min.y + hy * (iy + 0.5)
      for (let iz = 0; iz < nz; iz++) {
        const z = bb.min.z + hz * (iz + 0.5)
        total++
        orig.set(x0, y, z)
        rc.set(orig, dir)
        if (rc.intersectObject(mesh, false).length > 0) front++
      }
    }
    // DoubleSide — вся геометрия
    mat.side = THREE.DoubleSide
    for (let iy = 0; iy < ny; iy++) {
      const y = bb.min.y + hy * (iy + 0.5)
      for (let iz = 0; iz < nz; iz++) {
        const z = bb.min.z + hz * (iz + 0.5)
        orig.set(x0, y, z)
        rc.set(orig, dir)
        if (rc.intersectObject(mesh, false).length > 0) dbl++
      }
    }
    mat.side = THREE.FrontSide
    const cf = front / total, cd = dbl / total
    const holes = (dbl - front) / total // вывернутые передние грани
    const open = 1 - cd // открытые края (никто не попал)
    console.log(`${id.padEnd(9)} покрытие FrontSide=${(cf * 100).toFixed(0)}% DoubleSide=${(cd * 100).toFixed(0)}% дыры-выворота=${(holes * 100).toFixed(1)}% открытые-края=${(open * 100).toFixed(1)}%`)
  }
}
main().catch(e => { console.error(e); process.exit(1) })
