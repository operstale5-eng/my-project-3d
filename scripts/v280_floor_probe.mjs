// v280_floor_probe.mjs — замер полов ENTERABLE-домов (головной three.js).
// Вопрос: на какой высоте над ПОДОШВОЙ модели (bb.min.y=0 после репивота)
// находится ВИДИМЫЙ пол/настил террасы — чтобы поставить box-коллайдер
// пола. Паттерн: decoder_test_v179.js (голый three.js, Node).
// Запуск: node scripts/v280_floor_probe.mjs
// three.js в Node ждёт browser-globals (TextDecoder через self)
if (typeof globalThis.self === 'undefined') globalThis.self = globalThis
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// Draco в Node: читаем wrapper/wasm сами и подаём через preload
const DRACO_DIR = '/home/z/my-project/public/models/draco/gltf/'
async function loadGLB(path) {
  const loader = new GLTFLoader()
  const draco = new DRACOLoader()
  // Node: fetch по file:// не работает — отдаём декодер вручную
  const wrapperSrc = readFileSync(DRACO_DIR + 'draco_wasm_wrapper.js', 'utf-8')
  const wasmBin = readFileSync(DRACO_DIR + 'draco_decoder.wasm')
  draco.setDecoderPath(DRACO_DIR)
  // подменяем загрузку: DRACOLoader грузит wrapper как скрипт —
  // в Node проще исполнить его в этом контексте
  const wasmBinary = wasmBin.buffer.slice(wasmBin.byteOffset, wasmBin.byteOffset + wasmBin.byteLength)
  const moduleScope = { wasmBinary }
  new Function('module', 'exports', wrapperSrc)(undefined, undefined)
  // DRACOLoader JS-декодер (не wasm) тоже сгодится для замера:
  draco.setDecoderConfig({ type: 'js' })
  loader.setDRACOLoader(draco)
  loader.setMeshoptDecoder(MeshoptDecoder)
  const buf = readFileSync(path)
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  return new Promise((res, rej) => loader.parse(ab, '', res, rej))
}

const MODELS = [
  ['buildings/log_cabin.glb', 'logcabin_sf', 6.5],
  ['buildings/soviet_dacha.glb', 'dacha_sf', 7],
  ['buildings/shop_soviet.glb', 'shop_sf', 4.5],
  ['buildings/rural_house.glb', 'rural_house_sf', 4.2],
]

for (const [rel, key, heightM] of MODELS) {
  try {
    const g = await loadGLB('/home/z/my-project/public/models/' + rel)
    const root = g.scene
    root.updateMatrixWorld(true)
    // РЕПИВОТ как в props.ts: bbox всей модели, низ на 0
    const bb = new THREE.Box3().setFromObject(root)
    const sz = bb.getSize(new THREE.Vector3())
    const k = heightM / (sz.y || 1) // масштаб putW(height)
    // Собираем меши с высотами (после масштаба k): ищем «пол» —
    // большие плоские горизонтальные поверхности в нижней трети
    const meshes = []
    root.traverse(o => {
      const m = o
      if (!m.isMesh || !m.geometry?.attributes?.position) return
      const b = new THREE.Box3().setFromObject(m)
      meshes.push({
        name: m.name || m.parent?.name || '?',
        min: b.min, max: b.max,
        sx: (b.max.x - b.min.x) * k, sy: (b.max.y - b.min.y) * k, sz: (b.max.z - b.min.z) * k,
        // высота НИЗА этого меша над подошвой модели (после масштаба)
        y0: (b.min.y - bb.min.y) * k,
        y1: (b.max.y - bb.min.y) * k,
      })
    })
    console.log(`\n=== ${key} (${rel}) масштаб k=${k.toFixed(3)}, размер ${((sz.x) * k).toFixed(1)}x${((sz.y) * k).toFixed(1)}x${((sz.z) * k).toFixed(1)} м, мешей ${meshes.length}`)
    // Кандидаты пола: плоские (sy < 0.5 м) и широкие (sx>2 или sz>2) в нижней половине
    const floors = meshes.filter(m => m.sy < 0.5 && m.y0 < 3 && Math.max(m.sx, m.sz) > 2.5)
      .sort((a, b) => b.sx * b.sz - a.sx * a.sz).slice(0, 6)
    for (const f of floors) {
      console.log(`  ПОЛ? ${f.name}: низ +${f.y0.toFixed(2)} м, верх +${f.y1.toFixed(2)} м, ${f.sx.toFixed(1)}x${f.sz.toFixed(1)}x${f.sy.toFixed(2)} м`)
    }
    // Итог: медиана верхней грани самых широких «полов»
    if (floors.length) {
      const best = floors[0]
      console.log(`  >>> ВЫВОД: коллайдер пола на y1 ≈ +${best.y1.toFixed(2)} м над подошвой (верх самого широкого настила)`)
    }
  } catch (e) {
    console.log(`\n=== ${key} (${rel}): ОШИБКА ${e.message}`)
  }
}
process.exit(0)
