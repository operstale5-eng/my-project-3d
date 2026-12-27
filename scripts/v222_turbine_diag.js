// v222 ДИАГНОСТИКА турбины: где REALLY стоит ротор после нормализации?
// Проверяем 3 варианта: (A) оригинал, (B) зануление всего перевода
// (прошлый фикс v221 — «опустил вниз»), (C) зануление x/z.
// Истина: ступица на 26-29 м (95% от 30), звезда не пересекает башню.
import { readFileSync } from 'node:fs'
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis
if (typeof globalThis.createImageBitmap === 'undefined') {
  globalThis.createImageBitmap = async () => { throw new Error('no image decode in node') }
}
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const buf = readFileSync('/home/z/my-project/public/models/props/windturbine_hq.glb')
const loader = new GLTFLoader()
const g = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')

g.scene.updateMatrixWorld(true)
const bl = g.scene.getObjectByName('Blades')
console.log('Blades position (как в GLB):', bl.position.toArray().map(v => v.toFixed(1)))
console.log('Blades quaternion:', bl.quaternion.toArray().map(v => v.toFixed(3)))
console.log('Blades scale:', bl.scale.toArray())
const chain = []
for (let p = bl; p; p = p.parent) chain.unshift(p)
console.log('цепочка от корня:', chain.map(o => o.name || o.type).join(' > '))

function measure(label) {
  let fullBox = new THREE.Box3().setFromObject(g.scene)
  const size = fullBox.getSize(new THREE.Vector3())
  if (size.x > size.y * 1.6) g.scene.rotation.z = Math.PI / 2
  else if (size.z > size.y * 1.6) g.scene.rotation.x = -Math.PI / 2
  g.scene.updateMatrixWorld(true)
  const towerNode = g.scene.getObjectByName('Main Unit') ?? g.scene
  const tbox = new THREE.Box3().setFromObject(towerNode)
  const tsize = tbox.getSize(new THREE.Vector3())
  const c = tbox.getCenter(new THREE.Vector3())
  g.scene.position.set(-c.x, -tbox.min.y, -c.z)
  const wrap = new THREE.Group()
  wrap.add(g.scene)
  const k = 30 / Math.max(0.01, tsize.y)
  wrap.scale.setScalar(k)
  wrap.updateMatrixWorld(true)
  const wb = new THREE.Box3().setFromObject(wrap)
  const ws = wb.getSize(new THREE.Vector3())
  bl.updateMatrixWorld(true)
  const hubPos = new THREE.Vector3()
  bl.getWorldPosition(hubPos)
  const star = new THREE.Box3().setFromObject(bl)
  console.log(`\n[${label}] k=${k.toFixed(5)}`)
  console.log(`  общий bbox: ${ws.x.toFixed(1)}×${ws.y.toFixed(1)}×${ws.z.toFixed(1)} м`)
  console.log(`  ступица (Blades world pos): x=${hubPos.x.toFixed(2)} y=${hubPos.y.toFixed(2)} z=${hubPos.z.toFixed(2)} м`)
  console.log(`  звезда bbox в мире: y ${star.min.y.toFixed(1)}..${star.max.y.toFixed(1)}, X-радиус ~${((star.max.x - star.min.x) / 2).toFixed(1)}`)
  const hubOk = hubPos.y > 26 && hubPos.y < 33
  console.log(`  ${hubOk ? '✔ СТУПИЦА НА 26-33 м (верх башни)' : '✘ СТУПИЦА НЕ НА ВЕРХУ'}`)
  return hubOk
}

const orig = bl.position.clone()
measure('A: оригинал GLB (перевод нетронут)')
bl.position.set(0, 0, 0)
measure('B: зануление всего перевода (фикс v221)')
bl.position.set(0, orig.y, 0)
measure('C: зануление x/z, y сохранён')
