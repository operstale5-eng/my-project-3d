// Эмуляция логики buildFerrisWheel v176 на чистом three
import { readFileSync } from 'node:fs'
globalThis.self = globalThis
globalThis.createImageBitmap = async () => { throw new Error('no') }
const THREE = await import('three')
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
const buf = readFileSync('public/models/props/ferris_wheel.glb')
const g = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
const root = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
const FERRIS = { hubY: 0.14, rimR: 1.57, groundY: -1.79, cabR: 1.475 }
const wheelNames = new Set(['1_114','2_117','3_116','4_118','6_113','bolts1_115'])
const spin = new THREE.Group(), support = new THREE.Group()
for (const o of [...root.children]) {
  const b = new THREE.Box3().setFromObject(o)
  if (b.isEmpty()) { support.add(o); continue }
  const c = b.getCenter(new THREE.Vector3())
  const r = Math.hypot(c.x, c.y - FERRIS.hubY)
  if (wheelNames.has(o.name)) spin.add(o)
  else if (r > 1.2) spin.add(o)
  else support.add(o)
}
const center = new THREE.Vector3(0, FERRIS.hubY, 0)
const repivot = grp => { const wrap = new THREE.Group(); wrap.add(grp); grp.position.sub(center); return wrap }
const spinP = repivot(spin), supportP = repivot(support)
console.log('спин нод:', spin.children.length, '/ опоры нод:', support.children.length)
// кабинки
const scale = 8.6 / 1.57
const gondolas = []
const cabList = []
spinP.traverse(o => { if (/^cab/.test(o.name)) cabList.push(o) })
console.log('найдено cab-нод:', cabList.length)
for (const cab of cabList) {
  const b = new THREE.Box3().setFromObject(cab)
  if (b.isEmpty()) continue
  const c = b.getCenter(new THREE.Vector3())
  const r = Math.hypot(c.x, c.y)
  if (r < 0.8 || r > 2.2) continue
  gondolas.push({ x: +c.x.toFixed(3), y: +c.y.toFixed(3), r: +r.toFixed(3) })
}
console.log('кабинок-обёрток:', gondolas.length, '(ожидалось 19)')
console.log('первые 3:', JSON.stringify(gondolas.slice(0, 3)))
const hubLift = (FERRIS.hubY - FERRIS.groundY) * scale
console.log('hubLift =', hubLift.toFixed(2), 'м → ступица y =', (9.2 + hubLift).toFixed(2), '(было процедурное 20.7)')
// проверка опор: minY supportP при position (120, 9.2+hubLift, 512)
supportP.scale.setScalar(scale)
supportP.position.set(120, 9.2 + hubLift, 512)
supportP.updateMatrixWorld(true)
const bb = new THREE.Box3().setFromObject(supportP)
console.log('опоры: minY =', bb.min.y.toFixed(2), '(земля 9.2), maxY =', bb.max.y.toFixed(2))
