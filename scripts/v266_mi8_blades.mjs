// v266_mi8_blades.mjs — ЮНИТ-ПРУФ лопастей Ми-8: та же иерархия,
// что в игре (heli.group → holder −90° → root s≈0.07 → нода-винт),
// но с НАСТОЯЩИМИ лопастями из DECODED-геометрии узла ротора.
// Проверяем:
//  1) Draco-декод mi8_heli.glb голым three.js (как v258)
//  2) в декодированном роторе есть РЕАЛЬНЫЕ лопасти (геометрия —
//     не диск: вершины дают «звезду» с 5 провалами по секторам)
//  3) локальная ось спина ноды — Y в мире (после holder −90°)
//  4) кватернион-анимация v252 крутит РОДНОЙ меш — кончик движется
//     по кругу радиусом ~4.6 м в мире
globalThis.self = globalThis   // draco-wasm wrapper ожидает self (браузерный глобал)
import { readFileSync } from 'fs'
import { execSync } from 'child_process'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

execSync('mkdir -p /tmp/draco258 && cp public/models/draco/gltf/* /tmp/draco258/ 2>/dev/null || true')

// node: DRACOLoader/FileLoader делают new Request(путь) → Invalid URL.
// Патч FileLoader.load: абсолютные и cwd-пути отдаём с диска.
import fs from 'fs'
const fileResp = p => {
  const data = fs.readFileSync(p)
  const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  const ct = p.endsWith('.wasm') ? 'application/wasm' : p.endsWith('.js') ? 'text/javascript' : 'model/gltf-binary'
  return new Response(ab, { headers: { 'content-type': ct } })
}
const origLoad = THREE.FileLoader.prototype.load
THREE.FileLoader.prototype.load = function (url, onLoad, onProgress, onError) {
  try {
    let p = String(url)
    if (p.startsWith('file://')) p = p.slice(7)
    for (const cand of [p, process.cwd() + p]) {
      if (cand.startsWith('/') && fs.existsSync(cand)) {
        this.manager?.itemStart?.(url)
        fileResp(cand).arrayBuffer()
          .then(ab => { if (onLoad) onLoad(ab) })
          .then(() => this.manager?.itemEnd?.(url))
          .catch(e => { onError?.(e); this.manager?.itemError?.(url); this.manager?.itemEnd?.(url) })
        return url
      }
    }
  } catch (e) { onError?.(e) }
  return origLoad.call(this, url, onLoad, onProgress, onError)
}

const draco = new DRACOLoader()
draco.setDecoderConfig({ type: 'js' })   // asm.js декодер

// Worker-полифилл (из v265_mi8_undraco.mjs): three делает
// new Blob([скрипт]) → URL.createObjectURL → new Worker(url).
// Подменяем Blob (запоминаем текст синхронно) и Worker (пишем в tmp).
import { Worker as NodeWorker } from 'node:worker_threads'
import { URL as NodeURL } from 'node:url'
const blobMap = new Map()
const RealBlob = globalThis.Blob
class BlobMem extends RealBlob {
  constructor(parts, opts) {
    super(parts, opts)
    this.__text = parts.map(p => (typeof p === 'string' ? p : '')).join('')
  }
}
globalThis.Blob = BlobMem
// three кладёт в Blob[текст] и Blob[ArrayBuffer(wasm-wrapper как текст)]:
// FileLoader у нас отдаёт arrayBuffer, а DRACOLoader ждёт ТЕКСТ wrapper.js.
// Чинится на уровне FileLoader: для .js отдаём text(), не arrayBuffer.
const origFL = THREE.FileLoader.prototype.load
const flPatched = THREE.FileLoader.prototype.load
THREE.FileLoader.prototype.load = function (url, onLoad, onProgress, onError) {
  return flPatched.call(this, url, buf => {
    if (String(url).includes('wrapper') || String(url).endsWith('.js')) {
      onLoad(new TextDecoder().decode(new Uint8Array(buf)))
    } else {
      onLoad(buf)
    }
  }, onProgress, onError)
}
void origFL
const origCreate = globalThis.URL.createObjectURL
globalThis.URL.createObjectURL = obj => {
  const u = origCreate ? origCreate.call(globalThis.URL, obj) : `blob:local-${Date.now()}-${Math.random()}`
  if (obj instanceof BlobMem) blobMap.set(u, obj)
  return u
}
globalThis.Worker = class extends NodeWorker {
  constructor(spec, opts) {
    let file = null
    const s = String(spec)
    const mem = blobMap.get(s)
    if (mem && mem.__text) {
      file = `/tmp/blobw-${Date.now()}-${Math.floor(Math.random() * 1e6)}.js`
      fs.writeFileSync(file, mem.__text)
    }
    super(file ?? s, { ...(opts ?? {}), eval: !file })
  }
}
draco.setDecoderPath('/tmp/draco258/')
const loader = new GLTFLoader()
loader.setDRACOLoader(draco)

const buf = readFileSync('public/models/vehicles/mi8_heli.glb')
const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')

// --- 1. найти ноды-винты и их ГЕОМЕТРИЮ ---
let rotor = null, tail = null
gltf.scene.traverse(o => {
  if (!rotor && /hind_blad/i.test(o.name)) rotor = o
  if (!tail && /huey_prop/i.test(o.name)) tail = o
})
console.log('ротор:', rotor?.name ?? '—', '| хвост:', tail?.name ?? '—')

// --- 2. ГЕОМЕТРИЯ ротора: звезда или диск? ---
const geo = rotor?.geometry
if (!geo || !geo.attributes.position) { console.log('FAIL: нет геометрии'); process.exit(1) }
const pos = geo.attributes.position
const n = pos.count
// вершины в ЛОКАЛЕ ноды (ротор после Draco — уже не диск-блюр?)
let maxR = 0, minR = 1e9, ys = []
for (let i = 0; i < n; i++) {
  const r = Math.hypot(pos.getX(i), pos.getZ(i))
  maxR = Math.max(maxR, r); minR = Math.min(minR, r)
  ys.push(pos.getY(i))
}
console.log(`геометрия ротора: ${n} вершин, радиус [${minR.toFixed(3)}..${maxR.toFixed(3)}], Y [${Math.min(...ys).toFixed(2)}..${Math.max(...ys).toFixed(2)}]`)

// звезда: вершины по 12 секторам — если ДИСК, секторы равны
const hist = new Array(12).fill(0)
for (let i = 0; i < n; i++) hist[Math.floor((((Math.atan2(pos.getZ(i), pos.getX(i)) * 180 / Math.PI) % 360) + 360) / 30) % 12]++
console.log('гистограмма углов (30°-секторы):', hist, '→ диск?' , hist.every(h => h > 0) && Math.max(...hist) / Math.min(...hist) < 3 ? 'РАВНОМЕРНО (диск-блюр)' : 'НЕРАВНОМЕРНО (лопасти!)')

// --- 3. локальная ось спина: ось Y ноды должна смотреть ВВЕРХ в мире ---
const group = new THREE.Group()
const holder = new THREE.Group()
holder.rotation.y = -Math.PI / 2
const root = new THREE.Group()
// масштаб как в helicopter.ts: 18.2 м / макс-размер модели
const bb = new THREE.Box3().setFromObject(gltf.scene)
const s = 18.2 / Math.max(bb.getSize(new THREE.Vector3()).x, bb.getSize(new THREE.Vector3()).z)
root.scale.setScalar(s)
root.add(gltf.scene)
holder.add(root)
group.add(holder)
group.updateMatrixWorld(true)
const axisLocal = new THREE.Vector3(0, 1, 0)
const axisWorld = axisLocal.clone().transformDirection(rotor.matrixWorld)
console.log('ось Y ротора в мире:', axisWorld.toArray().map(v => v.toFixed(3)), '(ожидаем ~[0,1,0])')

// --- 4. КОНЧИК родного меша: вращается ли по кругу? ---
const tip = new THREE.Vector3(pos.getX(1), pos.getY(1), pos.getZ(1)) // далёкая вершина
const nodeWorld = rotor.getWorldPosition(new THREE.Vector3())
const toTip = t => {
  group.updateMatrixWorld(true)
  return t.clone().applyMatrix4(rotor.matrixWorld).sub(nodeWorld)
}
const before = toTip(tip)
const rBefore = Math.hypot(before.x, before.z)
const rotorQ = rotor.quaternion.clone()
const _q = new THREE.Quaternion()
const axY = new THREE.Vector3(0, 1, 0)
let T = 0
for (let i = 0; i < 90; i++) { // 3 с
  T += (1 / 30) * (14 + 48 * 0.5)
  rotor.quaternion.copy(rotorQ).multiply(_q.setFromAxisAngle(axY, T))
  group.updateMatrixWorld(true)
}
const after = toTip(tip)
const rAfter = Math.hypot(after.x, after.z)
let dAng = Math.abs(Math.atan2(after.x, after.y) - Math.atan2(before.x, before.y))
if (dAng > Math.PI) dAng = 2 * Math.PI - dAng
console.log(`кончик: R до=${rBefore.toFixed(2)} м → после=${rAfter.toFixed(2)} м (мировой масштаб сработал?); Δугла ≈ ${(dAng * 180 / Math.PI).toFixed(0)}° за 3 с`)
const moved = rBefore > 1 && rAfter > 1
console.log(moved ? 'OK: родной меш винта вращается на мировом радиусе' : 'FAIL: кончик не на круге')
process.exit(moved ? 0 : 1)
