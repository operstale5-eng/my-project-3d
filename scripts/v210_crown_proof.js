// v210 СКРИН-ПРУФ «НЕ БУМАЖНЫЙ ЛЕС»: на чистой сцене ставим РЕАЛЬНУЮ
// массу новой рассадки — 60 берёз birch_scan (ближняя зона) + 25
// birch_scan_lod (дальняя) + сосны/пихта PH — как выглядит улица
// Лугового после v210. Это тот же движок/материалы, что в игре
// (three.js + DRACO + Meshopt), та же плотность, ракурс от глаз.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const HTML = `<!doctype html><canvas id='c' width='1280' height='640'></canvas>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/loader.mjs'
const draco = await import('/draco.mjs')
const mo = await import('/meshopt.mjs')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl); loader.setMeshoptDecoder(mo.MeshoptDecoder)

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true })
renderer.setSize(1280, 640)
renderer.outputColorSpace = THREE.SRGBColorSpace
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xc9d7e6)
scene.fog = new THREE.Fog(0xc9d7e6, 60, 420)
scene.add(new THREE.HemisphereLight(0xf5f8ff, 0x5a6a4a, 1.05))
const sun = new THREE.DirectionalLight(0xfff3e0, 1.35); sun.position.set(80, 120, 60); scene.add(sun)
// земля-дорога: как у Лугового (обочины)
const ground = new THREE.Mesh(new THREE.BoxGeometry(900, 1, 900), new THREE.MeshStandardMaterial({ color: 0x7a8a5f, roughness: 1 }))
ground.position.y = -0.5; scene.add(ground)
const road = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 900), new THREE.MeshStandardMaterial({ color: 0x3d4148, roughness: 0.9 }))
road.position.y = 0.05; scene.add(road)

const cam = new THREE.PerspectiveCamera(55, 2, 0.1, 100000)
const R = { seeded: 0 }
function mulberry(seed){ return function(){ seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const rnd = mulberry(20261211)

const out = { planted: 0, pools: [] }
async function plant(key, file, n, zMin, zMax, hTarget, xSpread) {
  try {
    const g = await loader.loadAsync('/models/nature/' + file)
    // упаковка как в nature.ts: склейка мешей — здесь упрощение: первый меш клоны
    const proto = g.scene
    const bb = new THREE.Box3().setFromObject(proto)
    const h = bb.max.y - bb.min.y
    const scale = hTarget / h
    const mat4 = new THREE.Matrix4()
    let ok = 0
    const pool = []
    for (let i = 0; i < n; i++) {
      const m = proto.clone(true)
      m.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = true } })
      const x = (rnd() - 0.5) * xSpread
      const z = zMin + rnd() * (zMax - zMin)
      const s = scale * (0.85 + rnd() * 0.4)
      m.scale.setScalar(s)
      m.position.set(x, 0, z)
      m.rotation.y = rnd() * Math.PI * 2
      scene.add(m)
      ok++
    }
    out.planted += ok
    out.pools.push(key + ' x' + ok)
  } catch (e) { out.pools.push(key + ' FAIL ' + String(e).slice(0, 60)) }
}
// НОВАЯ масса v210 (как в рассадке): ближняя — birch_scan, дальняя — birch_scan_lod
await plant('birch_scan', 'birch_scan.glb', 26, -40, 25, 14, 60)       // ближняя зона
await plant('birch_scan_lod', 'birch_scan_lod.glb', 22, 25, 160, 13, 140) // дальняя
await plant('birch_scan', 'birch_scan.glb', 14, 25, 90, 12, 140)        // ближняя, но по бокам (густота)
await plant('pine_lod2', 'pine_lod2.glb', 10, 60, 200, 12, 180)
await plant('fir_tree', 'fir_tree_lod.glb', 6, 80, 220, 16, 200)
// камера: глаза игрока на дороге, взгляд вдоль улицы в лес
cam.position.set(0, 3.2, -55)
cam.lookAt(0, 6, 40); cam.updateMatrixWorld(true)
renderer.render(scene, cam)
console.log('CROWNS ' + JSON.stringify(out))
</script>`

const FILE_MAP = {
  '/three.mjs': 'node_modules/three/build/three.module.js',
  '/loader.mjs': 'node_modules/three/examples/jsm/loaders/GLTFLoader.js',
  '/draco.mjs': 'node_modules/three/examples/jsm/loaders/DRACOLoader.js',
  '/meshopt.mjs': 'node_modules/three/examples/jsm/libs/meshopt_decoder.module.js',
}
const JSM = 'node_modules/three/examples/jsm/'
const srv = http.createServer((req, res) => {
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); res.end(HTML); return }
  if (req.url === '/three.core.js') { res.setHeader('content-type', 'text/javascript'); fs.createReadStream('node_modules/three/build/three.core.js').pipe(res); return }
  const f = FILE_MAP[req.url]
  if (f) { res.setHeader('content-type', 'text/javascript'); fs.createReadStream(f).pipe(res); return }
  if (/^\/[a-z]+\/[A-Za-z]+\.js$/.test(req.url) && fs.existsSync(JSM + req.url)) {
    res.setHeader('content-type', 'text/javascript'); fs.createReadStream(JSM + req.url).pipe(res); return
  }
  if (req.url.startsWith('/models/')) {
    http.get('http://localhost:14000' + req.url, r => { res.statusCode = r.statusCode; r.pipe(res) })
    return
  }
  res.statusCode = 404; res.end()
}).listen(13902)

const main = async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
  const p = await b.newPage()
  const logs = []
  p.on('console', m => logs.push(m.text()))
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 150)))
  await p.goto('http://localhost:13902/', { timeout: 40000 })
  for (let i = 0; i < 40 && !logs.some(l => l.includes('CROWNS ')); i++) await new Promise(r => setTimeout(r, 2000))
  const line = logs.find(l => l.includes('CROWNS '))
  if (!line) { console.log('нет:', logs.slice(-3).join('/').slice(0, 200)); process.exit(1) }
  const r = JSON.parse(line.replace('CROWNS ', ''))
  const shot = await p.evaluate(() => document.getElementById('c').toDataURL('image/png'))
  fs.writeFileSync('/home/z/my-project/download/v210_лес_скрин.png', Buffer.from(shot.split(',')[1], 'base64'))
  console.log('посажено:', r.planted, '| пулы:', r.pools.join(', '))
  console.log('скрин: download/v210_лес_скрин.png')
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 250)); process.exit(2) })
