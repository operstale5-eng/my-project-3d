// v288_grass_probe.mjs — живой зонд качества травы: grass_lod.grass_ph
// декодируются draco3d (паттерн v258), затем воспроизводим УПАКОВКУ
// атласа packModel (полки/даунскейл) и отвечаем:
//  1) какие текстуры и размеров входят в атлас 2048;
//  2) режутся ли полки (3×1024² в 2048 → делёж → мыло/белёсость);
//  3) UV-диапазон травинок (тайлинг?);
//  4) рекомендация: grass_lod/grass_ph в HD-лигу атласа 4096?
import { readFileSync, existsSync, mkdirSync } from 'fs'
import { execSync } from 'child_process'
// Node-моки браузера (как v286_kit_check): self + fetch файлов
;(globalThis).self = globalThis
;(globalThis).fetch = async (u) => {
  const p = String(typeof u === 'object' && u?.url ? u.url : u).replace('file://', '')
  const path = p.startsWith('/') ? p : '/home/z/my-project/' + p
  if (!existsSync(path)) throw new Error('нет файла ' + path)
  const data = readFileSync(path)
  return { ok: true, status: 200, arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) }
}
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

execSync('mkdir -p /tmp/draco288 && cp node_modules/draco3d/gltf/* /tmp/draco288/ 2>/dev/null || true')
const draco = new DRACOLoader()
draco.setDecoderPath('file:///tmp/draco288/')
const loader = new GLTFLoader()
loader.setDRACOLoader(draco)
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
loader.setMeshoptDecoder(MeshoptDecoder)

// воспроизведение shelf-упаковки packModel (nature.ts:340-368)
function packShelf(sizes, atlasSize) {
  const items = sizes.map((s, i) => ({ ...s, i })).sort((a, b) => b.h - a.h)
  const rect = []
  let x = 0, y = 0, shelfH = 0
  for (const it of items) {
    let { w, h } = it
    if (x + w > atlasSize) { x = 0; y += shelfH; shelfH = 0 }
    if (y + h > atlasSize) {
      const k = (atlasSize - y) / h
      h = atlasSize - y; w = Math.max(8, Math.round(w * k))
      if (x + w > atlasSize) { w = atlasSize - x; h = Math.max(8, Math.round(h * (atlasSize - x) / w)) }
    }
    rect[it.i] = { x, y, w, h, downscaled: w < it.w || h < it.h }
    x += w
    shelfH = Math.max(shelfH, h)
  }
  return rect
}

for (const f of ['public/models/nature/grass_lod.glb', 'public/models/nature/grass_ph.glb', 'public/models/nature/grass_dry_lod.glb']) {
  const name = f.split('/').pop()
  if (!existsSync(f)) { console.log(name + ': файла нет'); continue }
  try {
    const buf = readFileSync(f)
    const g = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
    const texs = []
    const uvs = []
    g.scene.traverse(o => {
      const m = o
      if (!m.isMesh) return
      if (m.geometry?.attributes?.uv) {
        const u = m.geometry.attributes.uv.array
        let mnU = Infinity, mxU = -Infinity, mnV = Infinity, mxV = -Infinity
        for (let i = 0; i < u.length; i += 2) {
          if (u[i] < mnU) mnU = u[i]; if (u[i] > mxU) mxU = u[i]
          if (u[i + 1] < mnV) mnV = u[i + 1]; if (u[i + 1] > mxV) mxV = u[i + 1]
        }
        uvs.push({ mnU, mxU, mnV, mxV })
      }
      for (const mm of Array.isArray(m.material) ? m.material : [m.material]) {
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) {
          const t = mm[k]
          if (t && !texs.find(x => x.tex.uuid === t.uuid)) {
            const im = t.image
            texs.push({ kind: k, tex: t, w: im?.width ?? '?', h: im?.height ?? '?', alphaTest: mm.alphaTest ?? 0, transparent: !!mm.transparent })
          }
        }
      }
    })
    console.log('=== ' + name + ' ===')
    console.log('  UV:', uvs.map(u => `U[${u.mnU.toFixed(2)},${u.mxU.toFixed(2)}] V[${u.mnV.toFixed(2)},${u.mxV.toFixed(2)}]`).join(' | '))
    console.log('  alphaTest материала:', texs[0]?.alphaTest, 'transparent:', texs[0]?.transparent)
    console.log('  текстуры:', texs.map(t => `${t.kind} ${t.w}×${t.h}`).join(', '))
    // полки атласа 2048 и 4096
    for (const AS of [2048, 4096]) {
      const sizes = texs.map(t => ({ w: Math.min(Number(t.w) || 256, AS), h: Math.min(Number(t.h) || 256, AS) }))
      const rects = packShelf(sizes, AS)
      const cut = rects.filter(r => r.downscaled)
      console.log(`  атлас ${AS}: ${cut.length ? 'РЕЖЕТСЯ: ' + cut.map((r, i) => `${texs[i].kind}→${r.w}×${r.h}`).join(', ') : 'все текстуры целиком'}`)
    }
  } catch (e) {
    console.log(name + ': FAIL — ' + String(e).slice(0, 100))
  }
}
