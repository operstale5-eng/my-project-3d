// v253 РЕПРОДУКЦИЯ (Node, без WebGL): как игра загружает мировой пропс
// (props.ts loadOne → buildWorldProp → putW) и что с ним делает склейка
// mergeStaticGroup. Цель — на реальных three.js 0.186 показать, что
// происходит с EXT_mesh_gpu_instancing (InstancedMesh) и размером модели.
// Запуск: python3 -m http.server 8098 -d public  &  node scripts/v253_merge_repro.mjs
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const BASE = process.env.BASE || 'http://127.0.0.1:8098'
const OUT = process.env.OUT || '/tmp/v253_dec.glb'

// --- текстуры в Node не нужны: подсунуть заглушки-«картинки» ---
const dummy = () => ({ width: 4, height: 4, close() { /* noop */ } })
THREE.ImageBitmapLoader.prototype.load = function (url, onLoad) { setTimeout(() => onLoad(dummy()), 0); return {} }
THREE.ImageLoader.prototype.load = function (url, onLoad) { setTimeout(() => onLoad(dummy()), 0); return {} }
// браузерные глобали, которых нет в Node (FileLoader шлёт ProgressEvent)
globalThis.ProgressEvent = globalThis.ProgressEvent || class { constructor(type, init) { this.type = type; Object.assign(this, init || {}) } }
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis

const draco = new DRACOLoader()
draco.setDecoderPath(BASE + '/models/draco/gltf/')
draco.setDecoderConfig({ type: 'wasm' })
const loader = new GLTFLoader()
loader.setDRACOLoader(draco)
loader.setMeshoptDecoder(MeshoptDecoder)

// --- реальная склейка игры (staticmerge.ts, собрана esbuild в ESM) ---
const { mergeStaticGroup } = await import(OUT)

const tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3

function stats(root) {
  let meshes = 0, inst = 0, instTotal = 0, trisRendered = 0
  root.traverse(o => {
    if (!o.isMesh) return
    meshes++
    if (o.isInstancedMesh) { inst++; instTotal += o.count; trisRendered += tris(o.geometry) * o.count }
    else trisRendered += tris(o.geometry)
  })
  return { meshes, inst, instTotal, trisRendered: Math.round(trisRendered) }
}

async function repro(file, height, label) {
  const g = await loader.loadAsync(`${BASE}/models/${file}`)
  const first = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
  const wrap = new THREE.Group()
  wrap.add(first)
  const b = new THREE.Box3().setFromObject(wrap)
  const c = b.getCenter(new THREE.Vector3())
  first.position.sub(c)
  first.position.y += b.getSize(new THREE.Vector3()).y / 2
  wrap.updateMatrixWorld(true)
  const b2 = new THREE.Box3().setFromObject(wrap)
  const size = b2.getSize(new THREE.Vector3())
  const proto = stats(wrap)
  console.log(`\n=== ${label} (${file})`)
  console.log(`  прототип: размер ${size.x.toFixed(3)}×${size.y.toFixed(3)}×${size.z.toFixed(3)} м | меши ${proto.meshes} (из них InstancedMesh ${proto.inst}, экземпляров ${proto.instTotal}) | треугольников в кадре ${proto.trisRendered}`)
  if (proto.inst) {
    wrap.updateMatrixWorld(true)
    wrap.traverse(o => {
      if (!o.isInstancedMesh) return
      const bb = new THREE.Box3()
      o.computeBoundingBox()
      bb.copy(o.boundingBox).applyMatrix4(o.matrixWorld)
      const s = bb.getSize(new THREE.Vector3())
      const m = new THREE.Matrix4()
      const p = new THREE.Vector3()
      let far = 0
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); p.setFromMatrixPosition(m); far = Math.max(far, p.length()) }
      console.log(`    InstancedMesh «${o.name}»: count ${o.count}, bbox в мире ${s.x.toFixed(2)}×${s.y.toFixed(2)}×${s.z.toFixed(2)} м, самый дальний экземпляр от узла ${far.toFixed(2)} (лок. ед.), scale узла ${o.getWorldScale(new THREE.Vector3()).x.toFixed(4)}`)
    })
  }
  // buildWorldProp
  const grp = wrap.clone(true)
  if (height > 0) grp.scale.setScalar(height / size.y)
  grp.position.set(100, 5, 100)
  grp.rotation.y = 0.5
  grp.updateMatrixWorld(true)
  grp.matrixAutoUpdate = false
  const wb = new THREE.Box3().setFromObject(grp)
  const ws = wb.getSize(new THREE.Vector3())
  console.log(`  поставлен с height=${height}: масштаб ${(height / size.y).toFixed(4)} → в мире ${ws.x.toFixed(2)}×${ws.y.toFixed(2)}×${ws.z.toFixed(2)} м, низ y=${wb.min.y.toFixed(2)}`)
  // склейка
  const before = stats(grp)
  const out = mergeStaticGroup(grp)
  let after = 0, afterTris = 0
  const mb = new THREE.Box3()
  for (const m of out) {
    after++
    afterTris += tris(m.geometry)
    m.geometry.computeBoundingBox()
    mb.union(m.geometry.boundingBox)
  }
  const ms = mb.getSize(new THREE.Vector3())
  console.log(`  СКЛЕЙКА: мешей ${before.meshes} → ${after}; треугольников в кадре ${before.trisRendered} → ${Math.round(afterTris)}; bbox после ${ms.x.toFixed(2)}×${ms.y.toFixed(2)}×${ms.z.toFixed(2)} м (низ y=${mb.min.y.toFixed(2)})`)
  return { size, height }
}

const jobs = [
  ['buildings/tuas_lighthouse.glb', 17.5, 'ТУАС маяк'],
  ['buildings/rural_house.glb', 4.2, 'домик на ферме'],
  ['props/traffic_cones.glb', 0.8, 'транспортные конусы'],
  ['buildings/meteo_station.glb', 1.9, 'метеостанция SF'],
  ['buildings/grain_elevator.glb', 22, 'зерновой элеватор'],
  ['buildings/water_tower.glb', 16, 'водонапорная башня'],
  ['buildings/watch_tower.glb', 11, 'вышка'],
  ['props/snowman.glb', 2, 'снеговик'],
  ['props/container.glb', 5.9, 'контейнер'],
  ['props/fence_po2.glb', 2.5, 'забор'],
]
for (const [f, h, l] of jobs) {
  try { await repro(f, h, l) } catch (e) { console.log(`\n=== ${l}: ОШИБКА ${e.message}`) }
}
process.exit(0)
