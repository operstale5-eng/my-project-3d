// v218 зонд 2: (1) вывернутые нормали an2 (меши, чьи треугольники
// смотрят внутрь фюзеляжа — после bake FrontSide они исчезнут
// снаружи = «пропавшая часть текстуры»); (2) у какого X нос.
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
  const root = new THREE.Group()
  root.add(g.scene)
  root.scale.setScalar(1.7)
  root.updateMatrixWorld(true)
  const bb = new THREE.Box3().setFromObject(root)
  const c = bb.getCenter(new THREE.Vector3())
  // ось фюзеляжа: Y-центр на 1.15, X вдоль. Для меша «наружная»
  // нормаль = от оси (x, 1.15): dot(n, p - axis) > 0
  let inverted = 0, total = 0
  const bad = []
  g.scene.updateMatrixWorld(true)
  g.scene.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    const pos = o.geometry.attributes.position
    const nor = o.geometry.attributes.normal
    if (!nor) return
    const m = new THREE.Matrix4().copy(o.matrixWorld)
    // в мировых с масштабом root (без сдвига — сдвиг не важен)
    m.premultiply(new THREE.Matrix4().makeScale(1.7, 1.7, 1.7))
    const v = new THREE.Vector3(), n = new THREE.Vector3()
    let out = 0, cnt = 0
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m)
      if (nor) n.fromBufferAttribute(nor, i).transformDirection(m)
      // ось: (y=1.15, z=0); для носовых/хвостовых участков ось-x сам центр
      const axis = new THREE.Vector3(c.x, 1.15, 0)
      const d = v.clone().sub(axis)
      d.x *= 0.35 // фюзеляж длинный — X-вклад меньше
      if (Math.abs(d.z) < 0.35 && Math.abs(d.y - 0) < 0.35) {
        // близко к оси (носовая/хвостовая часть) — наружность по X
        d.set(v.x < c.x ? -1 : 1, 0, 0)
      }
      d.normalize()
      if (n.dot(d) > 0) out++
      cnt++
    }
    total++
    if (out < cnt * 0.5) { inverted++; bad.push([o.name, Math.round(out / cnt * 100)]) }
  })
  console.log('мешей всего:', total, '| вывернутых (нормали внутрь):', inverted)
  for (const [nm, pc] of bad) console.log('  ИНВЕРТ', nm, pc + '% наружу')
  // где нос: узел винта прячется «у носа (X 0..1.1)» — проверим min-X меши
  let minX = 1e9, maxX = -1e9
  g.scene.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    o.geometry.attributes.position &&
      o.geometry.boundingBox === null && o.geometry.computeBoundingBox()
    if (o.geometry.boundingBox) {
      const b2 = o.geometry.boundingBox
      const v0 = new THREE.Vector3(b2.min.x, 0, 0).applyMatrix4(o.matrixWorld)
      const v1 = new THREE.Vector3(b2.max.x, 0, 0).applyMatrix4(o.matrixWorld)
      minX = Math.min(minX, v0.x); maxX = Math.max(maxX, v1.x)
    }
  })
  console.log('raw X диапазон:', minX.toFixed(2), '..', maxX.toFixed(2), '→ нос в X =', minX < 12.49 - maxX ? minX.toFixed(2) + ' (min)' : maxX.toFixed(2) + ' (max)')
})().catch(e => console.log('FAIL', e.message))
