// v201: проверка декодером three.js — elk (spec-gloss фикс), fox,
// cablecar, windturbine (анимация лопастей)
global.self = globalThis
const fs = require('fs')
const THREE = require('/home/z/my-project/node_modules/three')
const path = require('path')
const ROOT = '/home/z/my-project/node_modules'
const DRACOLoader = require(path.join(ROOT, 'three/examples/jsm/loaders/DRACOLoader.js')).DRACOLoader
const GLTFLoader = require(path.join(ROOT, 'three/examples/jsm/loaders/GLTFLoader.js')).GLTFLoader
const MeshoptDecoder = require(path.join(ROOT, 'meshoptimizer/meshopt_decoder.cjs')).MeshoptDecoder
const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)
// драко-модели в Node: wasm-обёртка требует fetch — здесь
// проверяем только skin-модели (elk/fox); драко-структура уже
// проверена конвертером (gltf-transform читал их без ошибок)

function parseGLB(path) {
  return new Promise((res, rej) => {
    const b = fs.readFileSync(path)
    const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
    loader.parse(ab, '', g => res(g), e => rej(e))
  })
}

async function check(name, path) {
  try {
    const g = await parseGLB(path)
    let meshes = 0, tris = 0, mats = new Set()
    g.scene.traverse(o => { if (o.isMesh) { meshes++; tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; mats.add(o.material) } })
    // у материала baseColor-текстура?
    let texOk = 0, texTotal = 0
    for (const m of mats) {
      if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
        texTotal++
        if (m.map) texOk++
      }
    }
    console.log(`[OK] ${name}: мешей=${meshes} трис=${Math.round(tris)} | мат-std=${texTotal} с текстурой=${texOk} | аним=${g.animations.length} ${g.animations.map(a => a.name).slice(0, 5).join(',') || ''}`)
  } catch (e) {
    console.log(`[FAIL] ${name}: ${e.message?.slice(0, 120)}`)
  }
}

(async () => {
  await check('elk (фикс белых)', '/home/z/my-project/public/models/fauna/elk_hq.glb')
  await check('fox', '/home/z/my-project/public/models/fauna/fox_hq.glb')
  await check('cablecar', '/home/z/my-project/public/models/props/cablecar_hq.glb')
  await check('windturbine', '/home/z/my-project/public/models/props/windturbine_hq.glb')
  await check('boar (на удаление)', '/home/z/my-project/public/models/fauna/boar_hq.glb')
  await check('hare', '/home/z/my-project/public/models/fauna/hare_hq.glb')
})()
