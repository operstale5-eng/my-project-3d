#!/usr/bin/env node
// probe_house.js — числовой пруф диагнозов ФИКС 1 и ФИКС 3:
// грузим log_cabin / soviet_dacha / shop_soviet GLB так же, как
// props.ts loadWorldProps (репивот в центр, низ на 0), нормируем
// высоту как buildWorldProp(height), и повторяем РОВНО тот raycast
// пола из game.ts: 5 проб (центр/углы footprint*0.8), луч сверху
// вниз от bb.max.y-0.3, длина (bb.max.y-bb.min.y)+1, hits[0].
// Сравниваем со старым фильтром (h < bb.max.y - 0.5, max по пробам)
// и с новым (минимальный Y выше подошвы+0.2).
import fs from 'node:fs'
import path from 'node:path'
// полифилл браузерного окружения для GLTFLoader (self/URL/createImageBitmap)
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis
if (typeof globalThis.createImageBitmap === 'undefined') {
  globalThis.createImageBitmap = async () => { throw new Error('no image decode in node') }
}
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

// Node-окружение: паттерн v233_smoke.mjs + FakeWorker — DRACOWorker
// исполняется в главном потоке: подменяем global Worker классом,
// который эвалит тело воркера (draco_decoder.js + DRACOWorker) и
// гоняет протокол init/decode через onmessage
const ROOT = '/home/z/my-project/public/models'
const wasmBuf = fs.readFileSync(path.join(ROOT, 'draco/gltf/draco_decoder.wasm'))
if (typeof ProgressEvent === 'undefined') {
  globalThis.ProgressEvent = class ProgressEvent extends Event {
    constructor(t, o = {}) { super(t); this.lengthComputable = !!o.lengthComputable; this.loaded = o.loaded || 0; this.total = o.total || 0 }
  }
}
globalThis.fetch = async () =>
  new Response(wasmBuf.buffer.slice(wasmBuf.byteOffset, wasmBuf.byteOffset + wasmBuf.byteLength),
    { status: 200, headers: { 'Content-Length': String(wasmBuf.length) } })

// тело DRACOWorker из three: вырезаем из исходника пакета
const dracoSrcFile = fs.readFileSync('/home/z/my-project/node_modules/three/examples/jsm/loaders/DRACOLoader.js', 'utf8')
const mMatch = dracoSrcFile.match(/function DRACOWorker\(\) \{[\s\S]*?\n\}/)
if (!mMatch) { console.error('DRACOWorker source not found'); process.exit(1) }
const workerBody = mMatch[0].replace(/^function DRACOWorker\(\) \{/, '').replace(/\n\}$/, '')
const decoderJs = fs.readFileSync(path.join(ROOT, 'draco/gltf/draco_decoder.js'), 'utf8')

// псевдо-воркер: тело DRACOWorker исполняется в главном потоке,
// протокол init/decode — через onmessage/postMessage (синхронно
// через setTimeout, как браузерный воркер)
import { createRequire } from 'node:module'
const nodeRequire = createRequire(import.meta.url)
class FakeWorker {
  constructor() {
    this.onmessage = null
    // decodeAttribute: self[attributeTypes[name]] — типизированные
    // массивы должны быть видны через self
    this.Float32Array = Float32Array
    this.Int8Array = Int8Array
    this.Int16Array = Int16Array
    this.Int32Array = Int32Array
    this.Uint8Array = Uint8Array
    this.Uint16Array = Uint16Array
    this.Uint32Array = Uint32Array
    const post = (data) => { setTimeout(() => this.onmessage?.({ data }), 0) }
    // self внутри воркера: отдельный объект, чей postMessage = post
    // (НЕ инстанс: иначе self.postMessage уйдёт обратно в воркера);
    // decodeAttribute: self[attributeTypes[name]] — типизированные
    // массивы тоже должны быть видны через self
    const selfScope = {
      postMessage: post,
      Float32Array, Int8Array, Int16Array, Int32Array,
      Uint8Array, Uint16Array, Uint32Array,
    }
    const initWorker = new Function('self', 'postMessage', 'require', 'process', 'module', '__dirname',
      decoderJs + '\n' + workerBody + '\nreturn onmessage')
    this._workerOnMessage = initWorker(selfScope, post, nodeRequire, process, { exports: {} }, '/home/z/my-project/public/models/draco/gltf')
  }
  postMessage(msg) { setTimeout(() => this._workerOnMessage?.({ data: msg }), 0) }
  addEventListener(_t, fn) { this.onmessage = fn }
  terminate() {}
}
globalThis.Worker = FakeWorker // DRACOLoader._getWorker: new Worker(...)

// текстуры в node не грузятся (blob:) — пустая заглушка
THREE.TextureLoader.prototype.load = function (url, onLoad) {
  const t = new THREE.Texture()
  setTimeout(() => onLoad?.(t), 0)
  return t
}

const loader = new GLTFLoader()
const draco = new DRACOLoader()
draco.setDecoderConfig({ type: 'js' })
loader.setDRACOLoader(draco)

const files = [
  ['logcabin_sf', 'log_cabin.glb', 6.5],
  ['dacha_sf', 'soviet_dacha.glb', 7],
  ['shop_sf', 'shop_soviet.glb', 0],   // height=0 → масштаб 1 (как в game.ts)
]

const bbOf = (o) => new THREE.Box3().setFromObject(o)

for (const [key, file, height] of files) {
  const p = path.resolve(process.cwd(), 'public/models/buildings/' + file)
  const buf = fs.readFileSync(p)
  let g
  try { g = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '') } catch (e) { console.log(key, 'LOAD FAIL', e.message); continue }
  const first = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
  const wrap = new THREE.Group()
  wrap.add(first)
  const b = new THREE.Box3().setFromObject(wrap)
  const c = b.getCenter(new THREE.Vector3())
  first.position.sub(c)
  first.position.y += b.getSize(new THREE.Vector3()).y / 2
  // buildWorldProp: g = wrap.clone(); g.scale.setScalar(height/size)
  // — масштабируется ВЕСЬ wrap (вокруг подошвы), не внутренняя нода
  if (height > 0) wrap.scale.setScalar(height / b.getSize(new THREE.Vector3()).y)
  wrap.updateMatrixWorld(true)
  const bb = bbOf(wrap)
  const sz = bb.getSize(new THREE.Vector3())
  // game.ts: SOLID-ветка: hx/hz по bbox (yaw=0 → без поворота)
  const hx = sz.x / 2, hz = sz.z / 2
  const y0 = bb.min.y, y1 = bb.max.y
  // повторяем raycast-пробу пола (game.ts 2255-2267, verbatim)
  const rayDir = new THREE.Vector3(0, -1, 0)
  const probes = [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]
  let oldFloorY = -Infinity
  const perProbe = []
  for (const [px, pz] of probes) {
    const wx = px * hx * 0.8, wz = pz * hz * 0.8
    const rc = new THREE.Raycaster(new THREE.Vector3(wx, bb.max.y - 0.3, wz), rayDir, 0, (bb.max.y - bb.min.y) + 1)
    const hits = rc.intersectObjects(wrap.children, true)
    if (hits.length) {
      const h = hits[0].point.y
      if (h < bb.max.y - 0.5 && h > oldFloorY) oldFloorY = h
      const ys = hits.map(x => +x.point.y.toFixed(2))
      perProbe.push({ probe: [px, pz], hits: ys.length, first: ys[0], minY: Math.min(...ys), maxY: Math.max(...ys) })
    } else perProbe.push({ probe: [px, pz], hits: 0 })
  }
  // новый алгоритм: минимальный Y выше подошвы+0.2
  const sole = y0 - 0.15 // putW sink default
  let newFloorY = -Infinity
  for (const [px, pz] of probes) {
    const wx = px * hx * 0.8, wz = pz * hz * 0.8
    const rc = new THREE.Raycaster(new THREE.Vector3(wx, bb.max.y - 0.3, wz), rayDir, 0, (bb.max.y - bb.min.y) + 1)
    const hits = rc.intersectObjects(wrap.children, true)
    for (const hit of hits) {
      if (hit.point.y > sole + 0.2 && hit.point.y < newFloorY + 1e-9) newFloorY = hit.point.y
      if (newFloorY === -Infinity && hit.point.y > sole + 0.2) newFloorY = hit.point.y
      if (hit.point.y > sole + 0.2 && hit.point.y < newFloorY) newFloorY = hit.point.y
    }
  }
  // статистика мешей по высоте: где стены/крыша
  let topMeshY = -Infinity, wallTop = -Infinity
  wrap.traverse(o => {
    const m = o
    if (!m.isMesh || !m.geometry) return
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
  })
  console.log('=== ' + key + ' (' + file + ') h=' + height)
  console.log('  bbox y: ' + y0.toFixed(2) + ' .. ' + y1.toFixed(2) + '  size ' + sz.x.toFixed(2) + 'x' + sz.y.toFixed(2) + 'x' + sz.z.toFixed(2) + '  hx=' + hx.toFixed(2) + ' hz=' + hz.toFixed(2))
  console.log('  старый пол (hits[0], фильтр <max-0.5, max): ' + oldFloorY.toFixed(2))
  console.log('  новый пол (min Y > sole+0.2):             ' + (newFloorY === -Infinity ? 'нет' : newFloorY.toFixed(2)))
  console.log('  СТАРЫЙ пол выше нового на: ' + (oldFloorY - (newFloorY === -Infinity ? oldFloorY : newFloorY)).toFixed(2) + ' м')
  for (const p of perProbe) console.log('  probe ' + JSON.stringify(p.probe) + ': hits=' + p.hits + ' first=' + p.first + ' minY=' + p.minY + ' maxY=' + p.maxY)
  // потолок: верх стен ~ уровень, где кончаются вертикальные меши.
  // Простая оценка: гистограмма вершин по Y (10 бинов)
  const bins = new Array(10).fill(0)
  wrap.traverse(o => {
    const m = o
    if (!m.isMesh || !m.geometry) return
    const pos = m.geometry.getAttribute('position')
    if (!pos) return
    const v = new THREE.Vector3()
    m.updateWorldMatrix(true, false)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
      const t = (v.y - y0) / (y1 - y0)
      if (t >= 0 && t < 1) bins[Math.min(9, Math.floor(t * 10))]++
    }
  })
  console.log('  гистограмма вершин по Y (10 бинов, низ→верх): ' + bins.join(' '))
  void topMeshY; void wallTop
}
process.exit(0)
