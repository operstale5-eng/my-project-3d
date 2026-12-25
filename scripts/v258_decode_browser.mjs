// v258_decode_browser.mjs — тест декодирования 10 GLB в headless-браузере
// (как в игре: DRACOLoader на /models/draco/gltf/ + текстуры WebP)
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import { createServer } from 'http'
import { readFileSync } from 'fs'

// мини-сервер: раздаёт public/models (как игра)
const server = createServer((req, res) => {
  const p = req.url.split('?')[0]
  const send = (code, type, data) => { try { res.writeHead(code, { 'Content-Type': type }); res.end(data) } catch { /* уже закрыт */ } }
  if (p === '/favicon.ico') return send(204, 'text/plain', '')
  if (p === '/') return send(200, 'text/html', "<!doctype html><html><body><script type=\"importmap\">{\"imports\":{\"three\":\"http://127.0.0.1:8123/build/three.module.js\",\"three/examples/jsm/\":\"http://127.0.0.1:8123/examples/jsm/\"}}</script></body></html>")
  // раздаём node_modules/three целиком: /build/*, /jsm/*
  const threeRoot = 'node_modules/three/'
  if (p.startsWith('/build/') || p.startsWith('/examples/')) {
    try { return send(200, p.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', readFileSync(threeRoot + p.slice(1))) } catch { return send(404, 'text/plain', 'x') }
  }
  try { return send(200, 'application/octet-stream', readFileSync('public/models' + p)) } catch { return send(404, 'text/plain', 'x') }
}).listen(8123)

const FILES = [
  '/vehicles/bike.glb', '/vehicles/pickup.glb', '/vehicles/buggy.glb',
]

const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=1500'],
})
const page = await browser.newPage()
await page.goto('http://127.0.0.1:8123/') // страница с importmap отдаётся сервером

// three.js из node_modules через addScriptTag
const result = await page.evaluate(async (files) => {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js')
  const draco = new DRACOLoader()
  draco.setDecoderPath('/draco/gltf/')
  const loader = new GLTFLoader()
  loader.setDRACOLoader(draco)
  const out = []
  for (const f of files) {
    try {
      const buf = await (await fetch(f)).arrayBuffer()
      const gltf = await loader.parseAsync(buf, '')
      let meshes = 0, tris = 0
      gltf.scene.traverse(o => {
        if (o.isMesh) {
          meshes++
          tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3
        }
      })
      let skins = 0, morphs = 0, named = []
      gltf.scene.traverse(o => { if (o.isSkinnedMesh) skins++; if (o.morphTargetInfluences) morphs++; if (o.name && o.isMesh) named.push(o.name) })
      out.push(`${f.split('/').pop()}: OK meshes=${meshes} tris=${Math.round(tris)} skins=${skins} morphs=${morphs} names=${named.slice(0,4).join('|')}`)
    } catch (e) {
      out.push(`${f.split('/').pop()}: FAIL ${String(e).slice(0, 100)}`)
    }
  }
  return { out }
}, FILES)

// esm-файлы подложить: three/GLTFLoader/DRACOLoader через отдельный сервер-роут
console.log(JSON.stringify(result, null, 1))
await browser.close()
server.close()
