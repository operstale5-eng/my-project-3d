// v258_decoder_test.mjs — проверка 10 GLB голым three.js (headless):
// DRACO-декод + подсчёт мешей/трис/текстур. Успех = игра загрузит.
import { readFileSync } from 'fs'
import { execSync } from 'child_process'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

// распаковать wasm-декодер из node_modules (three ставит его отдельно)
execSync('mkdir -p /tmp/draco258 && cp node_modules/draco3d/gltf/* /tmp/draco258/ 2>/dev/null || true')

const draco = new DRACOLoader()
draco.setDecoderPath('/tmp/draco258/')
const loader = new GLTFLoader()
loader.setDRACOLoader(draco)

const FILES = [
  'public/models/props/swing_set.glb',
  'public/models/props/mailbox_ru.glb',
  'public/models/buildings/tower_crane.glb',
  'public/models/props/cattail.glb',
  'public/models/props/buoy.glb',
  'public/models/props/life_preserver.glb',
  'public/models/props/tank_trap.glb',
  'public/models/props/barbed_spool.glb',
  'public/models/buildings/rbm_radio.glb',
  'public/models/props/guardrail.glb',
]

let ok = 0
for (const f of FILES) {
  try {
    const buf = readFileSync(f)
    const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
    let meshes = 0, tris = 0, mats = 0, texs = 0
    const seen = new Set()
    gltf.scene.traverse(o => {
      const m = o
      if (m.isMesh) {
        meshes++
        const g = m.geometry
        tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3
        for (const mm of Array.isArray(m.material) ? m.material : [m.material]) {
          if (!seen.has(mm.uuid)) { seen.add(mm.uuid); mats++ }
          for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) {
            if (mm[k]) { if (!seen.has(mm[k].uuid)) { seen.add(mm[k].uuid); texs++ } }
          }
        }
      }
    })
    console.log(`${f.split('/').pop()}: OK meshes=${meshes} tris=${tris} mats=${mats} textures=${texs}`)
    ok++
  } catch (e) {
    console.log(`${f.split('/').pop()}: FAIL — ${String(e).slice(0, 120)}`)
  }
}
console.log(`ИТОГО: ${ok}/${FILES.length}`)
process.exit(ok === FILES.length ? 0 : 1)
