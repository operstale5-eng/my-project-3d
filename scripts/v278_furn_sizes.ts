// v278_furn_sizes.ts — точные XZ-габариты предметов мебели после
// нормировки unpackFurniture (props.ts): парсим furniture_soviet.glb
// тем же алгоритмом (bbox узла → скейл к hM → репивот) и печатаем
// размеры каждого ключа. Нужны для отступов шаблона рассадки.
// Запуск: npx tsx scripts/v278_furn_sizes.ts
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { readFileSync } from 'node:fs'

// FURN_DEFS из props.ts
const FURN_DEFS: Record<string, { nodeIdx: number[]; hM: number }> = {
  wardrobe: { nodeIdx: [0], hM: 2.1 },
  wardrobe2: { nodeIdx: [1], hM: 2.1 },
  bed: { nodeIdx: [5, 6], hM: 0.55 },
  chair: { nodeIdx: [2, 3], hM: 0.46 },
  table: { nodeIdx: [7, 8], hM: 0.78 },
  dresser: { nodeIdx: [9], hM: 0.85 },
  shelf: { nodeIdx: [10, 11], hM: 1.2 },
}

// головной парсер GLB без WebGL: достаём позиции вершин узлов
// (упрощение GLTFLoader: читаем JSON-чанк + BIN-чанк вручную)
const buf = readFileSync('public/models/props/furniture_soviet.glb')
const magic = buf.readUInt32LE(0), version = buf.readUInt32LE(4), len = buf.readUInt32LE(12)
if (magic !== 0x46546c67) throw new Error('not GLB')
let off = 12
let json: any = null, bin: Buffer | null = null
while (off < len) {
  const clen = buf.readUInt32LE(off), ctype = buf.readUInt32LE(off + 4)
  const data = buf.subarray(off + 8, off + 8 + clen)
  if (ctype === 0x4e4f534a) json = JSON.parse(data.toString('utf8'))
  else if (ctype === 0x004e4942) bin = data
  off += 8 + clen
}

// декодеры аксессувов
const dec = new TextDecoder()
function accData(acc: any): Float32Array | null {
  if (acc.bufferView === undefined) return null // декоративный пустой узел
  const bv = json.bufferViews[acc.bufferView]
  const start = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0)
  const arr = new Float32Array(bin!.subarray(start, start + acc.count * 12).buffer, 0, acc.count * 3)
  return arr
}
// TRS узла → Matrix4
function nodeMatrix(n: any): THREE.Matrix4 {
  const m = new THREE.Matrix4()
  if (n.matrix) m.fromArray(n.matrix)
  else {
    const t = new THREE.Vector3().fromArray(n.translation ?? [0, 0, 0])
    const q = new THREE.Quaternion().fromArray(n.rotation ?? [0, 0, 0, 1])
    const s = new THREE.Vector3().fromArray(n.scale ?? [1, 1, 1])
    m.compose(t, q, s)
  }
  return m
}
// bbox геометрии меша в локальных осях узла
function meshBBox(meshIdx: number, out: THREE.Box3): void {
  const mesh = json.meshes[meshIdx]
  for (const prim of mesh.primitives) {
    const posAcc = json.accessors[prim.attributes.POSITION]
    const arr = accData(posAcc)
    if (!arr) continue
    for (let i = 0; i < arr.length; i += 3) {
      _v.set(arr[i], arr[i + 1], arr[i + 2])
      out.expandByPoint(_v)
    }
  }
}
const _v = new THREE.Vector3()

// сцена: дети root-узла сцены = Object_4..22 (как в unpackFurniture)
const scene = json.scenes[json.scene || 0]
const rootNodes = scene.nodes.map((i: number) => json.nodes[i])
// GLTFLoader оборачивает в Group: дети сцены — топ-узлы; unpackFurniture
// берёт sceneRoot.children — это топ-узлы сцены (Object_4...)
console.log('топ-узлов сцены:', rootNodes.length)

const results: Record<string, { x: number; y: number; z: number }> = {}
for (const [key, def] of Object.entries(FURN_DEFS)) {
  // union bbox детей выбранных узлов (объект может иметь mesh + детей)
  const bb = new THREE.Box3()
  const collect = (node: any, parentMat: THREE.Matrix4) => {
    const m = new THREE.Matrix4().multiplyMatrices(parentMat, nodeMatrix(node))
    if (node.mesh !== undefined) {
      const local = new THREE.Box3()
      meshBBox(node.mesh, local)
      local.applyMatrix4(m)
      bb.union(local)
    }
    for (const c of node.children ?? []) collect(json.nodes[c], m)
  }
  for (const di of def.nodeIdx) {
    const n = rootNodes[di]
    if (!n) continue
    collect(n, new THREE.Matrix4())
  }
  const size = bb.getSize(new THREE.Vector3())
  // нормировка как unpackFurniture: k = hM / size.y, размер XZ × k
  const k = def.hM / Math.max(0.01, size.y)
  results[key] = { x: +(size.x * k).toFixed(2), y: +(size.y * k).toFixed(2), z: +(size.z * k).toFixed(2) }
}
console.log('нормированные габариты (X×Y×Z, м):')
for (const [k, v] of Object.entries(results)) console.log(`  ${k}: ${v.x} × ${v.y} × ${v.z}`)
