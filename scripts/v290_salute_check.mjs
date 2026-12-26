// v290_salute_check.mjs — пруф Salute.fbx (юзер скинул с Mixamo):
// 1) FBXLoader парсит клип в node (как игру);
// 2) имена костей треков совпадают с ригом Swat.fbx;
// 3) длительность/число треков — для поз-машины.
// Запуск: node scripts/v290_salute_check.mjs
import { readFileSync } from 'fs'
import { pathToFileURL } from 'url'

globalThis.self = globalThis
if (!globalThis.createImageBitmap) globalThis.createImageBitmap = async () => ({ width: 2, height: 2, close() {} })
if (typeof globalThis.ProgressEvent === 'undefined') {
  globalThis.ProgressEvent = class extends Event { constructor(t, i = {}) { super(t, i); this.lengthComputable = !!i.lengthComputable; this.loaded = i.loaded || 0; this.total = i.total || 0 } }
}
globalThis.URL.createObjectURL = () => 'blob-stub'
globalThis.URL.revokeObjectURL = () => {}
globalThis.document = globalThis.document ?? {
  createElementNS: () => ({
    style: {},
    addEventListener(ev, fn) { if (ev === 'load') setTimeout(() => fn({ target: this }), 0) },
    removeEventListener() {},
  }),
  createElement: () => ({
    style: {},
    addEventListener(ev, fn) { if (ev === 'load') setTimeout(() => fn({ target: this }), 0) },
    removeEventListener() {},
  }),
}
globalThis.window = globalThis.window ?? globalThis
try { globalThis.navigator = globalThis.navigator ?? { userAgent: 'node' } } catch { /* node 24: navigator readonly — ок */ }

const base = pathToFileURL('/home/z/my-project/node_modules/three/build/three.module.js').href
const THREE = await import(base)
const { FBXLoader } = await import(pathToFileURL('/home/z/my-project/node_modules/three/examples/jsm/loaders/FBXLoader.js').href)

// --- скелет Swat ---
const swatBuf = readFileSync('/home/z/my-project/public/models/Swat.fbx')
const loader = new FBXLoader()
const swat = loader.parse(swatBuf.buffer.slice(swatBuf.byteOffset, swatBuf.byteOffset + swatBuf.byteLength), '')
const swatBones = new Set()
swat.traverse(o => { if (o.isBone) swatBones.add(o.name) })
console.log('Swat.fbx: костей в скелете:', swatBones.size)

// --- клип Salute ---
const salBuf = readFileSync('/home/z/my-project/public/models/anims/Salute.fbx')
const sal = loader.parse(salBuf.buffer.slice(salBuf.byteOffset, salBuf.byteOffset + salBuf.byteLength), '')
const clips = sal.animations || []
console.log('Salute.fbx: клипов:', clips.length)
let ok = true
for (const c of clips) {
  let matched = 0, miss = []
  for (const t of c.tracks) {
    const node = t.name.split('.').slice(0, -1).join('.').replace(/["']/g, '')
    if (swatBones.has(node)) matched++
    else miss.push(node)
  }
  console.log(`клип "${c.name}": dur=${c.duration.toFixed(2)}с, треков=${c.tracks.length}, совпало=${matched}, НЕ НАЙДЕНО=${miss.length}`)
  if (miss.length) { console.log('  примеры misses:', [...new Set(miss)].slice(0, 5)); if (miss.length > c.tracks.length * 0.05) ok = false }
}
console.log(ok && clips.length ? 'ИТОГ: Salute СОВМЕСТИМ с ригом Swat' : 'ИТОГ: ПРОБЛЕМЫ С РИГОМ')
