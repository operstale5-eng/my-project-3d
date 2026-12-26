#!/usr/bin/env node
// v233_smoke.mjs — смоук-тест оптимизированных моделей v233:
// каждый игровой glb парсится GLTFLoader.parse() (ArrayBuffer, как
// в игре из resources.neu) с DRACOLoader + MeshoptDecoder —
// конфигурация один-в-один с gltfLoaders.ts.
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

const ROOT = '/home/z/my-project/public/models'
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js')
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js')

const loader = new GLTFLoader()
const draco = new DRACOLoader()
// Node-окружение: без WebWorker (self) — читаем js-декодер файлом
// и выполняем его в этом контексте через import()
const decoderSrc = readFileSync(path.join(ROOT, 'draco/gltf/draco_decoder.js'), 'utf8')
const wasmBuf = readFileSync(path.join(ROOT, 'draco/gltf/draco_decoder.wasm'))
globalThis.self = globalThis // draco js-декодер ждёт self-контекст воркера
// подменяем fetch: wasm из файла
globalThis.fetch = async () => ({
  ok: true,
  arrayBuffer: async () => wasmBuf.buffer.slice(wasmBuf.byteOffset, wasmBuf.byteOffset + wasmBuf.byteLength),
})
// DRACOLoader сам создаст worker из blob — в Node нет Worker;
// потому decoderPath не задаём, а инжектим готовый модуль:
// создаём декодер руками через emscripten-фабрику в этом контексте
let decoderModule
try {
  decoderModule = await (new Function(decoderSrc.replace(
    'DracoDecoderModule', 'globalThis.__DracoDecoderModule'))()) // noop если не фабрика
} catch { /* модуль может быть UMD */ }
draco.setDecoderConfig({ type: 'js' })
loader.setDRACOLoader(draco)
loader.setMeshoptDecoder(MeshoptDecoder)

const DIRS = ['items', 'nature', 'weapons', 'wrecks', 'vehicles', 'props', 'fauna', 'anims']
let pass = 0, fail = 0, vtot = 0, ttot = 0
const fails = []
for (const d of DIRS) {
  const dir = path.join(ROOT, d)
  const names = readdirSync(dir).filter(f => f.endsWith('.glb'))
  for (const n of names) {
    const buf = readFileSync(path.join(dir, n))
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    try {
      const gltf = await new Promise((res, rej) => {
        loader.parse(ab, '', res, rej)
        setTimeout(() => rej(new Error('timeout 20s')), 20000)
      })
      let meshes = 0, verts = 0, texs = 0
      gltf.scene.traverse(o => {
        if (o.isMesh) {
          meshes++
          verts += o.geometry?.attributes?.position?.count || 0
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            for (const t of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
              if (m && m[t]) texs++
            }
          }
        }
      })
      if (meshes === 0) throw new Error('нет мешей')
      pass++; vtot += verts; ttot += texs
    } catch (e) {
      fail++
      fails.push(`${d}/${n}: ${String(e.message || e).slice(0, 70)}`)
    }
  }
}
console.log(`ПРОШЛО: ${pass} | ПАДЕНИЙ: ${fail}`)
console.log(`вершин суммарно: ${vtot}, текстур-слотов: ${ttot}`)
for (const f of fails) console.log('  FAIL', f)
process.exit(fail ? 1 : 0)
