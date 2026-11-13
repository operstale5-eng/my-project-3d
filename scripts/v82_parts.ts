// v82: по-частная правда о вывернутости — det узла + доля граней
// наружу ОТНОСИТЕЛЬНО ЦЕНТРА ЧАСТИ (как majorityInward в bake)
import * as fs from 'fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

function partOutward(g: THREE.BufferGeometry): number {
  const arr = (g.attributes.position as THREE.BufferAttribute).array as Float32Array
  g.computeBoundingBox()
  const bb = g.boundingBox!
  const cx = (bb.max.x + bb.min.x) / 2, cy = (bb.max.y + bb.min.y) / 2, cz = (bb.max.z + bb.min.z) / 2
  let out = 0, tot = 0
  for (let i = 0; i + 8 < arr.length; i += 9) {
    const ux = arr[i+3]-arr[i], uy = arr[i+4]-arr[i+1], uz = arr[i+5]-arr[i+2]
    const vx = arr[i+6]-arr[i], vy = arr[i+7]-arr[i+1], vz = arr[i+8]-arr[i+2]
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx
    const mx = (arr[i]+arr[i+3]+arr[i+6])/3-cx, my = (arr[i+1]+arr[i+4]+arr[i+7])/3-cy, mz = (arr[i+2]+arr[i+5]+arr[i+8])/3-cz
    tot++
    if (nx*mx+ny*my+nz*mz > 0) out++
  }
  return tot ? out/tot : 0
}

async function main() {
  for (const id of ['akm','m416','uzi','p92','voron','awm']) {
    const buf = fs.readFileSync(`public/models/weapons/${id}.glb`)
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    const scene = await new Promise((res, rej) => new GLTFLoader().parse(ab, '', g => res(g.scene), rej))
    scene.updateMatrixWorld(true)
    console.log(`== ${id}`)
    scene.traverse(o => {
      const m = o as THREE.Mesh
      if (!(m as any).isMesh) return
      const geo = m.geometry as THREE.BufferGeometry
      if (!geo?.attributes.position?.count) return
      const flat = geo.index ? geo.toNonIndexed() : geo.clone()
      flat.applyMatrix4(m.matrixWorld)
      const det = m.matrixWorld.determinant()
      const f = partOutward(flat)
      console.log(`  part "${m.name || '(anon)'}" det=${det >= 0 ? '+' : '−'}${Math.abs(det).toFixed(1)} outward=${(f*100).toFixed(0)}% verts=${flat.attributes.position.count}`)
      flat.dispose()
    })
  }
}
main().catch(e => { console.error(e); process.exit(1) })
