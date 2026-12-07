// Проба опор колеса «Припять»: полные bbox по осям для named-нод.
import { readFileSync } from 'node:fs'
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis
if (typeof globalThis.createImageBitmap === 'undefined') {
  globalThis.createImageBitmap = async () => { throw new Error('no image decode in node') }
}
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const path = '/home/z/my-project/public/models/props/ferris_wheel.glb'
const buf = readFileSync(path)
const loader = new GLTFLoader()
const g = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
const root = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene

const want = ['wood001_0','wood_1','other001_2','ladder_3','legs_4','other_5','legs001_6','ladder001_7','bolts2001_8','bolts2_9','cab_13','1_114','bolts1_115','2_117']
for (const o of root.children) {
  const b = new THREE.Box3().setFromObject(o)
  if (b.isEmpty()) continue
  const c = b.getCenter(new THREE.Vector3())
  const s = b.getSize(new THREE.Vector3())
  // нормализованное имя (без .###_#)
  const nm = o.name.replace(/\.\d+_\d+$/, '').replace(/_\d+$/, '')
  if (!['wood','other','ladder','legs','bolts2','cab','bolts1','1','2'].includes(nm)) continue
  console.log(`${o.name.padEnd(16)} min=(${b.min.x.toFixed(2)},${b.min.y.toFixed(2)},${b.min.z.toFixed(2)}) max=(${b.max.x.toFixed(2)},${b.max.y.toFixed(2)},${b.max.z.toFixed(2)}) центр=(${c.x.toFixed(2)},${c.y.toFixed(2)},${c.z.toFixed(2)})`)
}
