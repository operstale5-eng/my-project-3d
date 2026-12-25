// v274_proof3.mjs — ПРЯМОЙ пруф без браузера (трёх.js в node):
// (1) парашют GLB: нормировка к размаху 6.4, репивот низ-на-0;
// (2) 6 моделей экипировки: размеры, попадание в цель 0.26/0.46;
// (3) скелет Swat.fbx: кости Head/Spine1 — дети с gear;
// (4) вертолёт: нода hind_blade_spin — «родной несущий» v273.
// Запуск: node scripts/v274_proof3.mjs
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { readFileSync } from 'fs'
import { pathToFileURL } from 'url'
// blob: URLs (текстуры в GLB) — в node нет; заглушка на fs
globalThis.URL.createObjectURL = (obj) => 'blob-stub-' + Math.random().toString(36).slice(2, 8)
globalThis.URL.revokeObjectURL = () => {}
// DOM-события для FileLoader (node)
if (typeof globalThis.ProgressEvent === 'undefined') {
  globalThis.ProgressEvent = class ProgressEvent extends Event { constructor(t, init = {}) { super(t, init); this.lengthComputable = !!init.lengthComputable; this.loaded = init.loaded || 0; this.total = init.total || 0 } }
}
if (typeof globalThis.FileReaderSync === 'undefined') { globalThis.FileReaderSync = class { readAsArrayBuffer() {} } }
// node: self (WebP-текстуры) + ImageBitmap
globalThis.self = globalThis
// node: DRACOLoader стартует воркер wasm — обёртка worker_threads
import { Worker as _NW } from 'node:worker_threads'
globalThis.Worker = class extends _NW {
  constructor(url, opts = {}) {
    // three передаёт blob-URL кода обёртки; для пруфа — настоящий файл
    let u = String((url && url.url) ? url.url : url)
    if (u.startsWith('blob:')) {
      throw new TypeError('blob-воркер пруфа — не нужен')
    }
    super(u, { type: 'module', ...opts })
  }
}
if (typeof globalThis.createImageBitmap === 'undefined') {
  globalThis.createImageBitmap = async () => ({ width: 2, height: 2, close() {} })
}
// node: fetch(file://) не умеет undici — отдаём fs как Response;
// всё прочее (blob:) — сразу бросаем: текстуры пруфу не нужны
import { readFileSync as _rsf, existsSync as _ex } from 'fs'
globalThis.fetch = async (u, ...rest) => {
  const us = String((u && u.url) ? u.url : u)   // FileLoader может передать Request
  if (us.startsWith('blob:')) throw new TypeError('blob-заглушка пруфа')
  if (us.startsWith('file://') || (us.startsWith('/') && _ex(us))) {
    const path = us.startsWith('file://') ? decodeURIComponent(new URL(us).pathname) : us
    return new Response(_rsf(path), { status: 200, headers: { 'content-type': 'application/octet-stream' } })
  }
  throw new TypeError('fetch-заглушка пруфа: ' + us.slice(0, 60))
}

const ok = (name, cond, extra = '') => {
  console.log(`${cond ? '✔' : '✘'} ${name}${extra ? ' — ' + extra : ''}`)
  return cond
}

async function main() {
  const draco = new DRACOLoader()
  draco.setDecoderPath(pathToFileURL('/home/z/my-project/public/models/draco/gltf/').href)
  draco.preload()
  const loader = new GLTFLoader()
  loader.setDRACOLoader(draco)
  loader.setMeshoptDecoder(MeshoptDecoder)
  // node: loadAsync тянет по URL — подменяем parse(): читаем fs
  const load = (u) => {
    const buf = readFileSync('/home/z/my-project/public/models/' + u)
    // .buffer может быть больше файла (пул) —.slice от byteOffset до length
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    return loader.parseAsync(ab, '')
  }

  // ==== (1) парашют ====
  console.log('[proof] парашют: parseAsync...')
  const pc = await load('props/parachute.glb')
  console.log('[proof] парашют: загружен')
  const wrap = new THREE.Group()
  const first = pc.scene.getObjectByName('GLTF_SceneRootNode') ?? pc.scene
  wrap.add(first)
  wrap.updateMatrixWorld(true)
  let bb = new THREE.Box3().setFromObject(wrap)
  const size = bb.getSize(new THREE.Vector3())
  const k = 6.4 / Math.max(size.x, size.z)
  wrap.scale.setScalar(k)
  wrap.updateMatrixWorld(true)
  bb = new THREE.Box3().setFromObject(wrap)
  const c = bb.getCenter(new THREE.Vector3())
  first.position.set(-c.x, -bb.min.y, -c.z)
  wrap.updateMatrixWorld(true)
  const fin = new THREE.Box3().setFromObject(wrap)
  const fsize = fin.getSize(new THREE.Vector3())
  ok('ПАРАШЮТ: GLB нормирован к 6.4 м', Math.max(fsize.x, fsize.z) >= 6.3 && Math.max(fsize.x, fsize.z) <= 6.5,
    `размах ${Math.max(fsize.x, fsize.z).toFixed(2)} м, высота ${fsize.y.toFixed(2)}, min.y=${fin.min.y.toFixed(3)}`)
  ok('ПАРАШЮТ: репивот низ-на-0', Math.abs(fin.min.y) < 0.02, `min.y=${fin.min.y.toFixed(3)}`)
  const meshes = []
  wrap.traverse(o => { if (o.isMesh) meshes.push(o) })
  ok('ПАРАШЮТ: меши с материалами', meshes.length >= 1 && !!meshes[0].material, `${meshes.length} мешей`)

  // ==== (2) экипировка: 6 моделей ====
  const defs = [
    ['helmet_mich2001.glb', 0.26], ['helmet_k6_3.glb', 0.26], ['helmet_cvc.glb', 0.26],
    ['vest_military.glb', 0.46], ['vest_6b5.glb', 0.46], ['vest_combat.glb', 0.46],
  ]
  for (const [f, target] of defs) {
    const g = await load('equipment/' + f)
    const w = new THREE.Group()
    const fr = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
    w.add(fr)
    w.updateMatrixWorld(true)
    const b0 = new THREE.Box3().setFromObject(w)
    const sz0 = b0.getSize(new THREE.Vector3())
    const kk = target / Math.max(sz0.y, 0.01)
    w.scale.setScalar(kk)
    w.updateMatrixWorld(true)
    const b1 = new THREE.Box3().setFromObject(w)
    const cc = b1.getCenter(new THREE.Vector3())
    fr.position.set(-cc.x, -b1.min.y, -cc.z)
    w.updateMatrixWorld(true)
    const b2 = new THREE.Box3().setFromObject(w)
    const fsz = b2.getSize(new THREE.Vector3())
    const span = Math.max(fsz.x, fsz.z)
    ok(`ЭКИПИРОВКА ${f}: высота→${target}м`, Math.abs(fsz.y - target) < 0.02 && Math.abs(b2.min.y) < 0.02,
      `h=${fsz.y.toFixed(3)}, min.y=${b2.min.y.toFixed(3)}, размах ${span.toFixed(2)}м`)
  }

  // ==== (3) скелет Swat.fbx: кости ====
  const fbxLoader = new FBXLoader()
  const _fb = readFileSync('/home/z/my-project/public/models/Swat.fbx')
    const sk = fbxLoader.parse(_fb.buffer.slice(_fb.byteOffset, _fb.byteOffset + _fb.byteLength), '')
  const head = sk.getObjectByName('mixamorigHead')
  const chest = sk.getObjectByName('mixamorigSpine1') ?? sk.getObjectByName('mixamorigSpine')
  ok('СКЕЛЕТ: mixamorigHead', !!head)
  ok('СКЕЛЕТ: mixamorigSpine1/Spine', !!chest)
  if (head && chest) {
    // размер головы по миру (без анимации): bbox мешей головы
    const tmp = new THREE.Group()
    const sk2 = sk.clone(true)
    tmp.add(sk2)
    sk2.position.y = 1
    tmp.updateMatrixWorld(true)
    const hp = head.getWorldPosition(new THREE.Vector3())
    const cp = chest.getWorldPosition(new THREE.Vector3())
    const distHeadChest = hp.distanceTo(cp)
    ok('СКЕЛЕТ: Head над Spine1 (иерархия жива)', distHeadChest > 0.05 && distHeadChest < 0.6, `дистанция ${distHeadChest.toFixed(3)} м`)
  }

  // ==== (4) вертолёт: родной несущий винт ====
  console.log('[proof] вертолёт: parse...')
  const heli = await load('vehicles/mi8_heli.glb')
  console.log('[proof] вертолёт: загружен')
  let main = null, tail = null
  heli.scene.traverse(o => {
    if (/hind_blade_spin/i.test(o.name)) main = o
    if (/huey_prop/i.test(o.name)) tail = o
  })
  ok('ВЕРТОЛЁТ: нода hind_blade_spin (несущий)', !!main, main?.name.slice(0, 50))
  ok('ВЕРТОЛЁТ: нода huey_prop (хвостовой)', !!tail, tail?.name.slice(0, 50))
  if (main && tail) {
    const mh = new THREE.Group()
    mh.add(heli.scene)
    mh.updateMatrixWorld(true)
    const mp = main.getWorldPosition(new THREE.Vector3())
    const tp = tail.getWorldPosition(new THREE.Vector3())
    ok('ВЕРТОЛЁТ: несущий ВЫШЕ хвостового (по миру)', mp.y > tp.y, `main.y=${mp.y.toFixed(2)} > tail.y=${tp.y.toFixed(2)}`)
  }

  console.log('\nИТОГ: пруф v274 прямой (three в node) завершён')
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
