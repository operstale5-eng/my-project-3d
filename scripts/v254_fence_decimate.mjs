// v254_fence_decimate.mjs — декимация забора ПО-2 (fence_po2.glb).
// СЕТКА модели разобрана на 2773 отдельных лоскутов (вершины не общие),
// поэтому gltf-transform simplify / meshopt simplify не схлопывают ни
// одного ребра. Работает только meshopt simplifySloppy (близость по
// позиции): его индексы ссылаются на ИСХОДНЫЕ вершины — UV/нормали
// исходника сохраняются.
// Пайплайн: gltf-transform dequantize+weld → simplifySloppy → новый GLB
// (дописываем accessors в bin) → gltf-transform optimize (draco+webp).
// Запуск: node scripts/v254_fence_decimate.mjs [ratio]
import fs from 'fs'
import { execFileSync } from 'child_process'
import { MeshoptSimplifier } from 'meshoptimizer'
import * as THREE from 'three'

const ratio = Number(process.argv[2] || 0.09)
const SRC = 'public/models/props/fence_po2.glb'
const OUT = 'public/models/props/fence_po2_lo.glb'
const TMP = '/tmp/fence_lo'
fs.mkdirSync(TMP, { recursive: true })
const G = 'node_modules/.bin/gltf-transform'
execFileSync(G, ['dequantize', SRC, `${TMP}/fd.glb`], { stdio: 'ignore' })
execFileSync(G, ['weld', `${TMP}/fd.glb`, `${TMP}/fw.glb`], { stdio: 'ignore' })

const buf = fs.readFileSync(`${TMP}/fw.glb`)
const jsonLen = buf.readUInt32LE(12)
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
const bin = buf.subarray(20 + jsonLen + 8)
const compSize = (c) => ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[c])
const compType = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
function readAccessor(i) {
  const a = json.accessors[i], bv = json.bufferViews[a.bufferView]
  const n = compSize(a.type), T = compType[a.componentType]
  const stride = bv.byteStride || T.BYTES_PER_ELEMENT * n
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0)
  if (stride === T.BYTES_PER_ELEMENT * n) return new T(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + a.count * n * T.BYTES_PER_ELEMENT))
  const out = new T(a.count * n)
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = new T(bin.buffer, bin.byteOffset + off + k * stride + c * T.BYTES_PER_ELEMENT, 1)[0]
  return out
}
const prim = json.meshes[0].primitives[0]
// узел модели повёрнут (кватернион в json.nodes) — печём поворот в атрибуты
const node = json.nodes.find((n) => n.mesh === 0) || {}
const nq = node.rotation ? new THREE.Quaternion(...node.rotation) : new THREE.Quaternion()
const rotArr = (arr) => { const v = new THREE.Vector3(); for (let i = 0; i < arr.length; i += 3) { v.set(arr[i], arr[i + 1], arr[i + 2]).applyQuaternion(nq); arr[i] = v.x; arr[i + 1] = v.y; arr[i + 2] = v.z } return arr }
// simplifySloppy чувствителен к осям: в СЫРОЙ системе (толщина по Y) он
// работает, после поворота «в высоту» (толщина по Z) схлопывает всё в 1
// треугольник. Поэтому упрощаем в сырой системе, а поворот узла печём в
// атрибуты уже ПОСЛЕ упрощения
const pos = readAccessor(prim.attributes.POSITION)
let idx = readAccessor(prim.indices)
if (!(idx instanceof Uint32Array)) idx = new Uint32Array(idx)
console.log(`исходно: вершин ${pos.length / 3}, треугольников ${idx.length / 3}, атрибуты ${Object.keys(prim.attributes).join(',')}`)

await MeshoptSimplifier.ready
const target = Math.max(3, Math.floor(idx.length * ratio / 3) * 3)
// (эмпирика: после getScale+simplify sloppy стабильно даёт результат)
MeshoptSimplifier.getScale(pos, 3)
MeshoptSimplifier.simplify(idx, pos, 3, Math.floor(idx.length / 3) * 3, 1)
const sidx = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, target, 0.05)
console.log(`simplifySloppy: ${sidx.length / 3} треугольников`)

// компакт: только используемые вершины, вырожденные треугольники — вон
const vmap = new Map()
const keep = []
for (let i = 0; i < sidx.length; i += 3) {
  const a = sidx[i], b = sidx[i + 1], c = sidx[i + 2]
  const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2]
  const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az
  const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx
  if (cx * cx + cy * cy + cz * cz < 1e-14) continue
  const tri = []
  for (const v of [a, b, c]) { let nv = vmap.get(v); if (nv === undefined) { nv = vmap.size; vmap.set(v, nv) } tri.push(nv) }
  keep.push(...tri)
}
const used = [...vmap.keys()]
const pick = (arr, n) => { const out = new arr.constructor(used.length * n); used.forEach((v, i) => { for (let c = 0; c < n; c++) out[i * n + c] = arr[v * n + c] }); return out }
const newPos = pick(pos, 3)
console.log(`результат: вершин ${used.length}, треугольников ${keep.length / 3}`)

// --- новый GLB: тот же JSON/bin + дописанные accessors ---
const chunks = []
let binOut = Buffer.from(bin)
const pushView = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); while (binOut.length % 4) binOut = Buffer.concat([binOut, Buffer.from([0])]); const off = binOut.length; binOut = Buffer.concat([binOut, b]); return off }
const typeOf = (T) => T === Float32Array ? 5126 : T === Uint32Array ? 5125 : T === Uint16Array ? 5123 : 5121
const minMax = (arr, n) => { const mn = new Array(n).fill(Infinity), mx = new Array(n).fill(-Infinity); for (let i = 0; i < arr.length; i += n) for (let c = 0; c < n; c++) { mn[c] = Math.min(mn[c], arr[i + c]); mx[c] = Math.max(mx[c], arr[i + c]) } return [mn, mx] }
const addAccessor = (arr, n) => {
  const [mn, mx] = minMax(arr, n)
  json.bufferViews.push({ buffer: 0, byteOffset: pushView(arr), byteLength: arr.byteLength })
  json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: typeOf(arr.constructor), count: arr.length / n, type: n === 1 ? 'SCALAR' : n === 2 ? 'VEC2' : n === 3 ? 'VEC3' : 'VEC4', min: mn, max: mx })
  return json.accessors.length - 1
}
json.accessors = json.accessors || []
json.bufferViews = json.bufferViews || []
// узловая матрица у dequantize-файла уже единичная/нейтральная — позиции в мировых осях модели
const newAttrs = {}
newAttrs.POSITION = addAccessor(node.rotation ? rotArr(newPos) : newPos, 3)
for (const name of ['NORMAL', 'TEXCOORD_0', 'TANGENT']) {
  const i = prim.attributes[name]
  if (i === undefined) continue
  const n = compSize(json.accessors[i].type)
  let out = pick(readAccessor(i), n)
  if (node.rotation && n === 3) out = rotArr(out)   // нормали/тангенты — поворотом
  newAttrs[name] = addAccessor(out, n)
}
const newIdx = new Uint32Array(keep)
json.bufferViews.push({ buffer: 0, byteOffset: pushView(newIdx), byteLength: newIdx.byteLength })
json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: 5125, count: newIdx.length, type: 'SCALAR' })
prim.attributes = newAttrs
prim.indices = json.accessors.length - 1
delete prim.extensions
json.extensionsUsed = (json.extensionsUsed || []).filter((e) => !/draco|meshopt|quantization/i.test(e))
delete json.extensionsRequired
for (const n of json.nodes || []) { delete n.scale; delete n.rotation; delete n.translation; delete n.matrix }
const jsonBuf = Buffer.from(JSON.stringify(json))
const pad = (4 - (20 + jsonBuf.length) % 4) % 4
const head = Buffer.alloc(20 + jsonBuf.length + pad)
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + jsonBuf.length + pad + 8 + binOut.length, 8)
head.writeUInt32LE(jsonBuf.length + pad, 12); head.writeUInt32LE(0x4e4f534a, 16)
jsonBuf.copy(head, 20)
const binHead = Buffer.alloc(8); binHead.writeUInt32LE(binOut.length, 0); binHead.writeUInt32LE(0x004e4942, 4)
fs.writeFileSync(`${TMP}/fence_decoded.glb`, Buffer.concat([head, binHead, binOut]))
execFileSync(G, ['optimize', `${TMP}/fence_decoded.glb`, `${TMP}/fence_lo.glb`, '--compress', 'draco', '--texture-compress', 'webp'], { stdio: 'ignore' })
fs.copyFileSync(`${TMP}/fence_lo.glb`, OUT)
console.log(`записан ${OUT}: ${(fs.statSync(OUT).size / 1024).toFixed(0)} КБ`)
