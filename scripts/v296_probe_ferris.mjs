// v296_probe_ferris.mjs — структура ferris_wheel.glb: какие узлы в СПИНЕ,
// какие материалы у рамы (обод/спицы/ступица). Цель: понять, что можно
// склеить в 1 меш по материалу (рама жёсткая, вращается целиком).
// Без WebGL: голый GLTFLoader + Draco (как decoder_test_v179).
// Node без self/URL для WebP-текстур: подменяем загрузку картинок заглушкой
// (нас интересует СТРУКТУРА, не текстуры) — патч FileLoader на пустой ArrayBuffer
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { readFileSync } from 'node:fs'

// three FileLoader в Node: текстуры нам не нужны (структура!) —
// зануляем fetch для картинок: GLTFLoader получит пустой буфер
globalThis.self = globalThis
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} })
const origFetch = globalThis.fetch
globalThis.fetch = async (url) => {
  if (String(url).endsWith('.glb') || String(url).includes('/models/props/ferris')) {
    return origFetch('file:///home/z/my-project/public/models/props/ferris_wheel.glb')
  }
  return { ok: false, status: 404 }
}

const buf = readFileSync('/home/z/my-project/public/models/props/ferris_wheel.glb')
const loader = new GLTFLoader()
const draco = new DRACOLoader()
draco.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(draco)

const g = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
const root = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
const FERRIS = { hubY: 0.14, rimR: 1.57 }

console.log('=== дети корня (имя, тип, радиус от ступицы, материалов):')
for (const o of [...root.children]) {
  const b = new THREE.Box3().setFromObject(o)
  const c = b.getCenter(new THREE.Vector3())
  const r = Math.hypot(c.x, c.y - FERRIS.hubY)
  const mats = new Set()
  let meshes = 0
  o.traverse(m => { if (m.isMesh) { meshes++; const mm = Array.isArray(m.material) ? m.material : [m.material]; mm.forEach(x => mats.add(x.uuid)) } })
  console.log(`  ${o.name.padEnd(24)} ${o.type.padEnd(10)} r=${r.toFixed(2)} мешей=${meshes} мат=${mats.size}`)
}

console.log('\n=== материалы по UUID (какие текстуры):')
const seen = new Set()
for (const o of root.children) {
  o.traverse(m => {
    if (!m.isMesh) return
    const mm = Array.isArray(m.material) ? m.material : [m.material]
    for (const mt of mm) {
      if (seen.has(mt.uuid)) continue
      seen.add(mt.uuid)
      console.log(`  ${mt.uuid.slice(0, 8)} ${mt.type} map=${mt.map ? 'да' : 'нет'} color=#${mt.color?.getHexString()} имя="${mt.name}"`)
    }
  })
}

console.log('\n=== меши рамы (имя узла, мат, трис):')
for (const o of root.children) {
  const b = new THREE.Box3().setFromObject(o)
  const c = b.getCenter(new THREE.Vector3())
  const r = Math.hypot(c.x, c.y - FERRIS.hubY)
  const isWheel = ['1_114', '2_117', '3_116', '4_118', '6_113', 'bolts1_115'].includes(o.name)
  if (!isWheel && r <= 1.2) continue // рама = колёсные имена + всё на радиусе >1.2
  o.traverse(m => {
    if (!m.isMesh) return
    const g2 = m.geometry
    const tris = g2.index ? g2.index.count / 3 : g2.attributes.position.count / 3
    const mm = Array.isArray(m.material) ? m.material : [m.material]
    console.log(`  ${o.name.padEnd(22)} ${m.name.padEnd(18)} трис=${String(Math.round(tris)).padStart(6)} мат=${mm.map(x => x.uuid.slice(0, 8)).join(',')}`)
  })
}
