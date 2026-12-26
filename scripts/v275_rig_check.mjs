// v275_rig_check.mjs — пруф совместимости SF-клипов с ригом Swat
// (без браузера): FBXLoader.parse(Swat.fbx) в node/bun → имена костей
// скелета; треки из 4 JSON-клипов (те же файлы, что игра фетчит)
// должны иметь узлы в скелете. Проверяется РЕАЛЬНЫЙ риск интеграции:
// имя_трека «mixamorigHips.position» → узел «mixamorigHips».
// Запуск: bun scripts/v275_rig_check.mjs
import { readFileSync } from 'fs'
import { pathToFileURL } from 'url'
import { existsSync as _ex } from 'fs'

// --- DOM-заглушки (three в node) ---
globalThis.self = globalThis
if (!globalThis.createImageBitmap) globalThis.createImageBitmap = async () => ({ width: 2, height: 2, close() {} })
if (typeof globalThis.ProgressEvent === 'undefined') {
  globalThis.ProgressEvent = class extends Event { constructor(t, i = {}) { super(t, i); this.lengthComputable = !!i.lengthComputable; this.loaded = i.loaded || 0; this.total = i.total || 0 } }
}
globalThis.URL.createObjectURL = () => 'blob-stub'
globalThis.URL.revokeObjectURL = () => {}
// FBXLoader-текстуры: document.createElementNS в node нет — заглушка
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
globalThis.Image = globalThis.Image ?? class {
  constructor() { this.style = {} }
  addEventListener(ev, fn) { if (ev === 'load') setTimeout(() => fn({ target: this }), 0) }
  removeEventListener() {}
}
globalThis.window = globalThis.window ?? globalThis
const _rsf = readFileSync
globalThis.fetch = async (u, ...rest) => {
  const us = String(u?.url ?? u)
  if (us.startsWith('blob:')) throw new TypeError('blob-заглушка')
  if (us.startsWith('file://') || (us.startsWith('/') && _ex(us))) {
    const path = us.startsWith('file://') ? decodeURIComponent(new URL(us).pathname) : us
    return new Response(_rsf(path), { status: 200, headers: { 'content-type': 'application/octet-stream' } })
  }
  throw new TypeError('fetch-заглушка: ' + us.slice(0, 60))
}

import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'

const ROOT = '/home/z/my-project'
const ok = (n, c, e = '') => { console.log(`${c ? '✔' : '✘'} ${n}${e ? ' — ' + e : ''}`); return c }

// --- 1. скелет Swat.fbx (после той же чистки ':', что в soldier.ts) ---
const fb = readFileSync(`${ROOT}/public/models/Swat.fbx`)
const ab = fb.buffer.slice(fb.byteOffset, fb.byteOffset + fb.byteLength)
const swat = new FBXLoader().parse(ab, '')
const boneNames = new Set()
swat.traverse(o => {
  let n = o.name || ''
  if (n.includes(':')) n = n.replace(/:/g, '')   // soldier.ts: FBX namespace вычищается
  if (n) boneNames.add(n)
})
const skelBones = [...boneNames].filter(n => n.startsWith('mixamorig'))
ok('Swat.fbx: скелет загружен', skelBones.length >= 20, `${skelBones.length} mixamorig-узлов`)
ok('Swat.fbx: кость Hips', boneNames.has('mixamorigHips'))
ok('Swat.fbx: кость Head (для экипировки v274)', boneNames.has('mixamorigHead'))

// --- 2. клипы: треки ⊆ кости ---
const CLIPS = [
  ['swim', 'sfswim_animation.anim.json'],
  ['openDoor', 'sf_open_door.anim.json'],
  ['pickUp', 'sf_picking_up.anim.json'],
  ['pushButton', 'sf_push_button.anim.json'],
]
let allOk = true
for (const [nm, f] of CLIPS) {
  // тот же путь, что в игре: /models/soldier/anims_sf/<файл>
  // (проверяем desktop-web копию — что реально летит в бандле)
  const p = `${ROOT}/desktop-web/models/soldier/${'anims_sf/' + f}`
  if (!_ex(p)) { ok(`${nm}: файл в бандле`, false, 'НЕТ ФАЙЛА'); allOk = false; continue }
  const j = JSON.parse(_rsf(p, 'utf8'))
  const trackBones = new Set(j.tracks.map(t => t.name.split('.').slice(0, -1).join('.')))
  const missing = [...trackBones].filter(b => !boneNames.has(b))
  const tracks = new THREE.AnimationClip(j.name, j.duration,
    j.tracks.map(t => t.type === 'position'
      ? new THREE.VectorKeyframeTrack(t.name, t.times, t.values)
      : new THREE.QuaternionKeyframeTrack(t.name, t.times, t.values)))
  const q = j.tracks.filter(t => t.type === 'quaternion').length
  const pos = j.tracks.filter(t => t.type === 'position').length
  ok(`${nm} (${f}): ${trackBones.size} костей треков`, missing.length === 0,
    missing.length ? `НЕТ В РИГЕ: ${missing.slice(0, 5).join(', ')}` : `pos=${pos} rot=${q}, dur=${tracks.duration.toFixed(1)}с`)
  if (missing.length) allOk = false
}

// --- 3. прогон клипа на скелете (mixer): кость получает rotation ---
const swim = JSON.parse(_rsf(`${ROOT}/desktop-web/models/soldier/anims_sf/sfswim_animation.anim.json`, 'utf8'))
const clip = new THREE.AnimationClip(swim.name, swim.duration,
  swim.tracks.map(t => t.type === 'position'
    ? new THREE.VectorKeyframeTrack(t.name, t.times, t.values)
    : new THREE.QuaternionKeyframeTrack(t.name, t.times, t.values)))
const model = swat.clone(true)
const root = new THREE.Group(); root.add(model); root.updateMatrixWorld(true)
const hips = model.getObjectByName('mixamorigHips')
const arm = model.getObjectByName('mixamorigLeftArm')
const h0 = hips.rotation.clone(), a0 = arm.rotation.clone()
const mixer = new THREE.AnimationMixer(model)
mixer.clipAction(clip).play()
mixer.update(0.5)
const moved = (o, before) => Math.abs(o.rotation.x - before.x) + Math.abs(o.rotation.y - before.y) + Math.abs(o.rotation.z - before.z) > 1e-4
ok('прогон swim 0.5с: Hips вращается', moved(hips, h0))
ok('прогон swim 0.5с: LeftArm вращается', moved(arm, a0))

console.log(allOk ? '\nИТОГ: клипы совместимы с ригом Swat — игра будут играть их' : '\nИТОГ: ЕСТЬ НЕСОВПАДЕНИЯ')
process.exit(allOk ? 0 : 1)
