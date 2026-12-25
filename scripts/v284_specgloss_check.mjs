// ============================================================
// v284 ПРОВЕРКА spec-gloss фикса: grass_chunks.glb
// (KHR_materials_pbrSpecularGlossiness, extensionsRequired) в
// three r186 без плагина даёт material.map=null → «белая бумага».
// Скрипт бандлит ИГРОВОЙ gltfLoaders.ts (esbuild --external:three)
// и вызывает getGLTFLoader() — то есть тестирует РОВНО тот код
// плагина, что работает в игре. Успех = у всех 4 материалов
// map !== null (diffuseTexture назначена).
//
// Node-специфика (не влияет на браузер): текстуры в GLB — webp в
// bufferView → GLTFLoader разворачивает их через createImageBitmap,
// которой в Node нет → полифилл через sharp (декодирует webp в
// RGBA-ImageData: image.width/height/data — как ImageBitmap).
// Запуск: node scripts/v284_specgloss_check.mjs
// ============================================================
globalThis.self = globalThis
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

// --- webp/bitmap-полифилл (ТОЛЬКО для Node-проверки) ---
if (typeof globalThis.createImageBitmap === 'undefined') {
  const sharp = (await import('sharp')).default
  globalThis.createImageBitmap = async (blob) => {
    const buf = Buffer.from(await blob.arrayBuffer())
    const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { width: info.width, height: info.height, data, close() {} }
  }
}

// 1) бандл игрового gltfLoaders.ts (three внешний — берём из node_modules)
const ROOT = '/home/z/my-project'
const OUT = ROOT + '/scripts/.build/gl_v284.mjs'
execSync(
  `npx esbuild ${ROOT}/src/lib/game/gltfLoaders.ts --bundle --format=esm --outfile=${OUT} --external:three --log-level=warning`,
  { cwd: ROOT, stdio: 'inherit' },
)
const mod = await import(OUT)
const loader = mod.getGLTFLoader()

// 2) parse того же GLB, что грузит игра
const buf = readFileSync(ROOT + '/public/models/nature/grass_chunks.glb').buffer.slice(0)
const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej))

// 3) отчёт по материалам: map назначен?
let okAll = true
const seen = new Set()
gltf.scene.traverse((o) => {
  if (!o.isMesh) return
  const mats = Array.isArray(o.material) ? o.material : [o.material]
  for (const m of mats) {
    if (seen.has(m.uuid)) continue
    seen.add(m.uuid)
    const img = m.map?.image
    const imgDesc = img
      ? (img.data
        ? `RGBA ${img.width}x${img.height} (${img.data.byteLength} bytes)`
        : `${img.width ?? '?'}x${img.height ?? '?'}`)
      : '—'
    const ok = !!(m.map && m.map.image)
    if (!ok) okAll = false
    console.log(
      `[v284] material "${m.name}" type=${m.type} map=${ok ? 'OK' : 'NULL'} image=${imgDesc}` +
      ` roughness=${Number(m.roughness ?? 0).toFixed(3)} metalness=${m.metalness}`,
    )
  }
})
console.log(seen.size === 0 ? '[v284] ВНИМАНИЕ: материалы не найдены' : `[v284] материалов проверено: ${seen.size}`)

// 4) бонус-пруф: что было бы БЕЗ плагина (чистый GLTFLoader)
//    — должно быть map=null у всех (демонстрация диагноза)
const { GLTFLoader: BareLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js')
const bare = new BareLoader()
bare.setMeshoptDecoder(MeshoptDecoder)
const gltfBare = await new Promise((res, rej) => bare.parse(buf, '', res, rej))
let bareNull = 0, bareTotal = 0
const seenB = new Set()
gltfBare.scene.traverse((o) => {
  if (!o.isMesh) return
  const mats = Array.isArray(o.material) ? o.material : [o.material]
  for (const m of mats) {
    if (seenB.has(m.uuid)) continue
    seenB.add(m.uuid)
    bareTotal++
    if (!m.map) bareNull++
  }
})
console.log(`[v284] без плагина (чистый GLTFLoader): map=null у ${bareNull}/${bareTotal} материалов`)

console.log(okAll ? '[v284] УСПЕХ: diffuseTexture (map) назначена всем материалам' : '[v284] ПРОВАЛ: есть материалы без map')
process.exit(okAll ? 0 : 1)

