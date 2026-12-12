// v218 probe3: полная раскладка AN2 — все 25 мешей: raw bbox →
// planeMesh координаты (root: scale 1.7, pos = (−c, −c+1.15, −c)).
// Цель: переписать вырез отсека в ЕДИНЫХ координатах raw.
global.self = globalThis
const fs = require('fs')
const path = require('path')
const THREE = require('/home/z/my-project/node_modules/three')
const GLTFLoader = require(path.join('/home/z/my-project/node_modules', 'three/examples/jsm/loaders/GLTFLoader.js')).GLTFLoader
const mo = require('/home/z/my-project/node_modules/meshoptimizer/meshopt_decoder.cjs')
const loader = new GLTFLoader()
loader.setMeshoptDecoder(mo)
function parseGLB(p) {
  return new Promise((res, rej) => {
    const b = fs.readFileSync(p)
    const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
    loader.parse(ab, '', g => res(g), e => rej(e))
  })
}
;(async () => {
  const g = await parseGLB('/home/z/my-project/public/models/vehicles/an2.glb')
  // как game.ts: root с масштабом и центровкой
  const root = new THREE.Group()
  root.add(g.scene)
  root.scale.setScalar(1.7)
  root.updateMatrixWorld(true)
  const bb = new THREE.Box3().setFromObject(root)
  const c = bb.getCenter(new THREE.Vector3())
  const sz = bb.getSize(new THREE.Vector3())
  console.log('SCALED bbox: size', sz.toArray().map(v=>v.toFixed(2)).join('×'), 'center', c.toArray().map(v=>v.toFixed(2)).join(','))
  // root.position = (-c.x, -c.y+1.15, -c.z); planeP = 1.7*rawP + rootPos
  // => rawP = (planeP - rootPos)/1.7
  // RAW bbox:
  const rawBB = new THREE.Box3().setFromObject(g.scene)
  const rawC = rawBB.getCenter(new THREE.Vector3())
  console.log('RAW bbox: size', rawBB.getSize(new THREE.Vector3()).toArray().map(v=>v.toFixed(2)).join('×'),
    'min', rawBB.min.toArray().map(v=>v.toFixed(2)).join(','), 'max', rawBB.max.toArray().map(v=>v.toFixed(2)).join(','))
  // формула перевода: plane = 1.7*raw + (-c.x, -c.y+1.15, -c.z)
  // => raw = (plane + (c.x, c.y-1.15, c.z))/1.7
  const toRaw = (px, py, pz) => [(px + c.x) / 1.7, (py + c.y - 1.15) / 1.7, (pz + c.z) / 1.7]
  console.log('перевод: интерьер planeX -7.2..+7.2 → rawX', toRaw(-7.2, 0, 0)[0].toFixed(2), '..', toRaw(7.2, 0, 0)[0].toFixed(2))
  console.log('                 planeY 1.15±2.6 → rawY', toRaw(0, 1.15 - 2.6, 0)[1].toFixed(2), '..', toRaw(0, 1.15 + 2.6, 0)[1].toFixed(2))
  console.log('                 planeZ ±2.3 → rawZ', toRaw(0, 0, -2.3)[2].toFixed(2), '..', toRaw(0, 0, 2.3)[2].toFixed(2))
  console.log('v217-вырез рампы (planeX>3.85 && planeY<1.45) → rawX', toRaw(3.85, 0, 0)[0].toFixed(2), '..хвост', toRaw(10.6, 0, 0)[0].toFixed(2))
  // все меши: raw bbox
  console.log('\nмешы (raw bbox X..X, Y..Y, Z..Z):')
  g.scene.updateMatrixWorld(true)
  g.scene.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    const b2 = new THREE.Box3().setFromObject(o)
    if (b2.isEmpty()) return
    const col = (o.material && !Array.isArray(o.material) && o.material.color) ? '#' + o.material.color.getHexString() : '?'
    // «наружность» по signed volume
    const pos = o.geometry.attributes.position
    const idx = o.geometry.index
    let vol = 0
    const v = [[0,0,0],[0,0,0],[0,0,0]]
    const n = idx ? idx.count : pos.count
    for (let i = 0; i < Math.min(n, 90000); i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(i + k) : i + k
        v[k][0] = pos.getX(vi); v[k][1] = pos.getY(vi); v[k][2] = pos.getZ(vi)
      }
      vol += (v[0][0] * (v[1][1] * v[2][2] - v[2][1] * v[1][2])
            - v[0][1] * (v[1][0] * v[2][2] - v[2][0] * v[1][2])
            + v[0][2] * (v[1][0] * v[2][1] - v[2][0] * v[1][1])) / 6
    }
    console.log(`  ${o.name.padEnd(16)} X ${b2.min.x.toFixed(2).padStart(6)}..${b2.max.x.toFixed(2).padStart(6)}  Y ${b2.min.y.toFixed(2).padStart(6)}..${b2.max.y.toFixed(2).padStart(6)}  Z ${b2.min.z.toFixed(2).padStart(6)}..${b2.max.z.toFixed(2).padStart(6)}  vol=${(vol / 1000).toFixed(1)}${vol < 0 ? ' ИНВЕРТ' : ''} ${col}`)
  })
})().catch(e => console.log('FAIL', e.message))
