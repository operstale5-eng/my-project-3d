#!/usr/bin/env node
// v180-аудит сервер: раздаёт three/loader/draco/meshopt + HTML,
// который прогоняет модели через загрузчики игры. Запуск: node scripts/audit_server_v180.cjs <список через запятую> <порт>
const fs = require('fs'), http = require('http'), path = require('path')

const files = (process.argv[2] || '').split(',').filter(Boolean)
const PORT = parseInt(process.argv[3] || '14080', 10)

const HTML = `<!doctype html><script type='importmap'>{"imports":{"three":"/build/three.module.js"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/jsm/loaders/GLTFLoader.js'
const draco = await import('/jsm/loaders/DRACOLoader.js')
const mo = await import('/jsm/libs/meshopt_decoder.module.js')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl); loader.setMeshoptDecoder(mo.MeshoptDecoder)
const FILES = ${JSON.stringify(files)}
const out = []
for (const rel of FILES) {
  try {
    const g = await loader.loadAsync('/models/' + rel)
    let meshes = 0, tris = 0, vc = 0
    g.scene.traverse(o => {
      if (o.isMesh) { meshes++; const gg = o.geometry
        tris += (gg.index ? gg.index.count : gg.attributes.position.count) / 3
        vc += gg.attributes.position.count }
    })
    out.push({ rel, ok: true, meshes, tris: Math.round(tris), vc, anims: g.animations.length })
  } catch (e) { out.push({ rel, ok: false, err: String(e).slice(0, 120) }) }
}
window.__done = out
</script>`

const MIME = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' }
const map = {
  '/three.mjs': '/home/z/my-project/node_modules/three/build/three.module.js',
  '/loader.mjs': '/home/z/my-project/node_modules/three/examples/jsm/loaders/GLTFLoader.js',
  '/draco.mjs': '/home/z/my-project/node_modules/three/examples/jsm/loaders/DRACOLoader.js',
  '/meshopt.mjs': '/home/z/my-project/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js',
}
http.createServer((req, res) => {
  let p = req.url.split('?')[0]
  if (p === '/') { res.setHeader('content-type', 'text/html'); res.end(HTML); return }
  // three-модули: /three.mjs — ядро; всё из /examples/jsm/... — как есть
  // (GLTFLoader тянет utils/BufferGeometryUtils и пр. — нужна вся папка)
  if (p === '/three.mjs') p = '/home/z/my-project/node_modules/three/build/three.module.js'
  // three.module.js импортирует ./three.core.js; GLTFLoader — peers
  // (utils/..., libs/...); раздаём build/ и examples/jsm/ целиком
  else if (p.startsWith('/build/')) p = '/home/z/my-project/node_modules/three/build' + p.slice(6)
  else if (p === '/draco.mjs') p = '/home/z/my-project/node_modules/three/examples/jsm/loaders/DRACOLoader.js'
  else if (p.startsWith('/meshopt.mjs')) p = '/home/z/my-project/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'
  else if (p.startsWith('/loader.mjs')) p = '/home/z/my-project/node_modules/three/examples/jsm/loaders/GLTFLoader.js'
  else if (p.startsWith('/jsm/')) p = '/home/z/my-project/node_modules/three/examples/jsm' + p.slice(4)
  else if (p.startsWith('/models/')) p = '/home/z/my-project/public' + p
  else { res.statusCode = 404; res.end(); return }
  try {
    const d = fs.readFileSync(p)
    res.setHeader('content-type', MIME[path.extname(p)] || 'application/octet-stream')
    res.end(d)
  } catch (e) { console.log('404:', p); res.statusCode = 404; res.end() }
}).listen(PORT, () => console.log(`srv :${PORT}, файлов в прогоне: ${files.length}`))
