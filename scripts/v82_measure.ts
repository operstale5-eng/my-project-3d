// v82-замер: пропорции испечённых стволов ДО починки (H/L, W/L) —
// данные для зажима сечений («большие») + доля вывернутых граней
// («просвечиваются»). Тот же путь, что в игре.
import * as fs from 'fs'
import * as THREE from 'three'
import { buildRealGunFromData, weaponLength, realGunIds } from '../src/lib/game/weapons3d'
import { WEAPONS } from '../src/lib/game/constants'

async function main() {
  const rows: string[] = []
  for (const id of realGunIds()) {
    const buf = fs.readFileSync(`public/models/weapons/${id}.glb`)
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    const proto = await buildRealGunFromData(id, ab)
    if (!proto) { rows.push(`${id}: не собрался`); continue }
    const mesh = proto.getObjectByName('merged') as THREE.Mesh
    const geo = mesh.geometry as THREE.BufferGeometry
    geo.computeBoundingBox()
    const bb = geo.boundingBox!
    const L = bb.max.z - bb.min.z
    const H = bb.max.y - bb.min.y
    const W = bb.max.x - bb.min.x
    // доля треугольников «наружу» (обход)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const arr = pos.array as Float32Array
    const c = bb.getCenter(new THREE.Vector3())
    let out = 0, tot = 0
    for (let i = 0; i + 8 < arr.length; i += 9) {
      const ax = arr[i], ay = arr[i + 1], az = arr[i + 2]
      const bx = arr[i + 3], by = arr[i + 4], bz = arr[i + 5]
      const cx = arr[i + 6], cy = arr[i + 7], cz = arr[i + 8]
      const ux = bx - ax, uy = by - ay, uz = bz - az
      const vx = cx - ax, vy = cy - ay, vz = cz - az
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      const mx = (ax + bx + cx) / 3 - c.x, my = (ay + by + cy) / 3 - c.y, mz = (az + bz + cz) / 3 - c.z
      tot++
      if (nx * mx + ny * my + nz * mz > 0) out++
    }
    const cls = WEAPONS[id]?.cls ?? '?'
    rows.push(`${id.padEnd(9)} cls=${cls.padEnd(7)} L=${L.toFixed(2)} (дог=${weaponLength(id).toFixed(2)}) H=${H.toFixed(2)} (${(H / L).toFixed(2)}·L) W=${W.toFixed(2)} (${(W / L).toFixed(2)}·L) граней-наружу=${(100 * out / tot).toFixed(0)}%`)
  }
  console.log(rows.join('\n'))
}
main().catch(e => { console.error(e); process.exit(1) })
