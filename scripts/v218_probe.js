// v218: точные промеры для фиксов юзера.
// 1) кабинка cablewagon_hq: bbox против каната (cabDrop=3.05) —
//    почему «кабинки выше тросов»;
// 2) an2: краски материалов vs bakeExterior (mats[0]) — какая
//    «часть текстуры» теряется.
global.self = globalThis
const fs = require('fs')
const path = require('path')
const THREE = require('/home/z/my-project/node_modules/three')
const ROOT = '/home/z/my-project/node_modules'
const GLTFLoader = require(path.join(ROOT, 'three/examples/jsm/loaders/GLTFLoader.js')).GLTFLoader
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

function bboxOf(obj) {
  const b = new THREE.Box3().setFromObject(obj)
  return { min: b.min.clone(), max: b.max.clone(), size: b.getSize(new THREE.Vector3()) }
}

async function cabin() {
  console.log('==== КАБИНКА cablewagon_hq (сырая сцена) ====')
  const g = await parseGLB('/home/z/my-project/public/models/props/cablewagon_hq.glb')
  const root = g.scene
  // интегрируем нормализацию cablecar.ts requestHQCabins:
  //   репивот (низ в 0, центр X/Z 0), возможно поворот Y90, масштаб
  //   k = max(1.9/x, 1.9/y, 1.6/z), низ снова в 0
  const wrap0 = new THREE.Group()
  wrap0.add(root)
  let b = new THREE.Box3().setFromObject(wrap0)
  let c = b.getCenter(new THREE.Vector3())
  root.position.set(-c.x, -b.min.y, -c.z)
  wrap0.updateMatrixWorld(true)
  b = new THREE.Box3().setFromObject(wrap0)
  let s = b.getSize(new THREE.Vector3())
  console.log('после репивота: size', s.x.toFixed(3), s.y.toFixed(3), s.z.toFixed(3))
  if (s.x > s.z) { wrap0.rotation.y = Math.PI / 2; wrap0.updateMatrixWorld(true) }
  b = new THREE.Box3().setFromObject(wrap0)
  s = b.getSize(new THREE.Vector3())
  const k = Math.max(1.9 / s.x, 1.9 / s.y, 1.6 / s.z)
  console.log('после поворота: size', s.x.toFixed(3), s.y.toFixed(3), s.z.toFixed(3), '→ k =', k.toFixed(3))
  wrap0.scale.multiplyScalar(k)
  wrap0.updateMatrixWorld(true)
  b = new THREE.Box3().setFromObject(wrap0)
  const c3 = b.getCenter(new THREE.Vector3())
  const inner = wrap0.children[0]
  inner.position.y -= b.min.y
  inner.position.x -= c3.x
  inner.position.z -= c3.z
  wrap0.updateMatrixWorld(true)
  const b2 = new THREE.Box3().setFromObject(wrap0)
  console.log('ФИНАЛ: размер', b2.getSize(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join(' × '))
  console.log('низ', b2.min.y.toFixed(3), '→ кабина должна висеть НИЖЕ каната на 3.05 м (cabDrop)')
  console.log('высота корпуса', (b2.max.y - b2.min.y).toFixed(2), 'м; в т.ч. над крышей до каната остаётся', (3.05 - b2.max.y).toFixed(2), 'м (у процедурной был подвес-арм 1.15)')
  // где у модели «лапа»/подвес? отдельные узлы
  for (const nm of ['mount.1', 'suspension.1', 'door.1', 'window.1', 'cab']) {
    const n = root.getObjectByName(nm)
    if (!n) { console.log('  узел', nm, ': нет'); continue }
    const bb = new THREE.Box3().setFromObject(n)
    // к координатам wrap после нормализации: применить локальный сдвиг
    console.log('  узел', nm, 'Y', bb.min.y.toFixed(2), '..', bb.max.y.toFixed(2), '(в сырых координатах)')
  }
}

async function an2() {
  console.log('==== AN2 материалы ====')
  const g = await parseGLB('/home/z/my-project/public/models/vehicles/an2.glb')
  // Симуляция bakeExterior: mats[0] для каждого меша
  let lost = 0, kept = 0
  const perNode = []
  g.scene.traverse(o => {
    if (!o.isMesh) return
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    if (mats.length > 1) {
      // сколько вершин теряют свой цвет
      let vOther = 0, vAll = 0
      // three разделяет группы по материалам — но bake берёт mats[0]
      lost++; perNode.push([o.name, mats.length, mats.map(m => '#' + m.color.getHexString()).join(',')])
    } else kept++
  })
  console.log('мешей с массивом материалов:', lost, '| обычных:', kept)
  for (const [name, n, colors] of perNode.slice(0, 20)) console.log('  MULTI', name, n, colors)
  // теперь габариты как в game.ts: S=1.7, вырез отсека
  const root = new THREE.Group()
  root.add(g.scene)
  root.scale.setScalar(1.7)
  const bb = new THREE.Box3().setFromObject(root)
  console.log('bbox с масштабом 1.7:', bb.getSize(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join(' × '), 'центр', bb.getCenter(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join(','))
}

;(async () => {
  await cabin().catch(e => console.log('cabin FAIL', e.message))
  await an2().catch(e => console.log('an2 FAIL', e.message))
})()
