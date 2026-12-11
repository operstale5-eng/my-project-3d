// v211_suspect_render.js — офлайн-рендер всех лиственных кандидатов кита
// по 2 ракурса каждый + склейка в один контакт-лист.
// Вопрос к VLM потом: какие из них выглядят «как на скрине юзера»
// (плоские зелёно-белые кроны-лопухи без стволов).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')
const path = require('path')

const ROOT = '/home/z/my-project'
const MODELS = process.argv[2] ? process.argv[2].split(',') : [
  'birch_scan', 'birch_scan_lod', 'birch3_sf', 'birch_sf',
  'oak_wind', 'blossom_wind', 'node_oak_wind', 'node_tree_wind',
  'bush_lod3', 'bush_scan_lod', 'grass_lod',
]
const OUT = 'public/models/nature'
const FILE_MAP = {
  '/three.mjs': 'node_modules/three/build/three.module.js',
  '/three.core.js': 'node_modules/three/build/three.core.js',
  '/loader.mjs': 'node_modules/three/examples/jsm/loaders/GLTFLoader.js',
  '/draco.mjs': 'node_modules/three/examples/jsm/loaders/DRACOLoader.js',
  '/meshopt.mjs': 'node_modules/three/examples/jsm/libs/meshopt_decoder.module.js',
}
const JSM = 'node_modules/three/examples/jsm/'

// HTML страницы-рендера (заполняется в listen-коллбэке до первого запроса)
const htmlPage = () => `<!doctype html><canvas id='c' width='300' height='360'></canvas>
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
renderer.setSize(300, 360)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xdfe8f2)
scene.add(new THREE.HemisphereLight(0xffffff, 0x556644, 1.2))
const dl2 = new THREE.DirectionalLight(0xffffff, 1.1); dl2.position.set(3, 6, 4); scene.add(dl2)
const cam = new THREE.PerspectiveCamera(42, 300/360, 0.1, 100000)
const out = {}; const dbg = []
for (const f of ${JSON.stringify(MODELS)}) {
  try {
    const g = await loader.loadAsync('/models/nature/' + f + '.glb')
    scene.add(g.scene)
    const bb = new THREE.Box3().setFromObject(g.scene)
    const sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3())
    const R = Math.max(sz.x, sz.y, sz.z, 0.5)
    const views = []
    for (const [dx, dz] of [[0.8, 0.8], [0.05, 1]]) {
      cam.position.set(c.x + R*dx, c.y + sz.y*0.05, c.z + R*dz); cam.lookAt(c.x, c.y - sz.y*0.05, c.z); cam.updateMatrixWorld(true)
      renderer.render(scene, cam)
      views.push(renderer.domElement.toDataURL('image/png'))
    }
    out[f] = { views, bbox: [Math.round(sz.x), Math.round(sz.y), Math.round(sz.z)] }
    scene.remove(g.scene)
    g.scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); const m = o.material; (Array.isArray(m)?m:[m]).forEach(x => x && x.dispose && x.dispose()) } })
  } catch (e) { out[f] = { err: String(e).slice(0, 100) } }
}
console.log('DBG ' + JSON.stringify(dbg))
window.__OUT = out
</script>`

const srv = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/index.html') { res.setHeader('Content-Type', 'text/html'); return res.end(htmlPage()) }
  const f = FILE_MAP[req.url.split('?')[0]]
  if (f) { res.setHeader('Content-Type', 'text/javascript'); return fs.createReadStream(path.join(ROOT, f)).pipe(res) }
  if (/^\/[a-z]+\/[A-Za-z0-9_]+\.js$/.test(req.url) && fs.existsSync(JSM + req.url)) {
    res.setHeader('Content-Type', 'text/javascript'); return fs.createReadStream(JSM + req.url).pipe(res)
  }
  if (req.url.startsWith('/models/')) {
    const p = path.join(ROOT, 'public', req.url.split('?')[0])
    if (fs.existsSync(p)) { res.setHeader('Content-Type', 'application/octet-stream'); return fs.createReadStream(p).pipe(res) }
  }
  res.writeHead(404); res.end('nf')
}).listen(13902, async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage()
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || t.startsWith('DBG') || t.startsWith('ERR')) console.log('[pg]', t.slice(0, 300)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  page.on('response', r => { if (r.status() >= 400) console.log('[pg] HTTP' + r.status(), r.url()) })
  await page.goto('http://127.0.0.1:13902/', { waitUntil: 'networkidle' })
  await page.waitForFunction('window.__OUT && Object.keys(window.__OUT).length >= ' + MODELS.length, undefined, { timeout: 240000 })
  const out = await page.evaluate(() => window.__OUT)
  // склейка контакт-листа: каждая модель — подпись + 2 вида
  const parts = []
  const cells = []
  for (const f of MODELS) {
    const o = out[f] || {}
    if (o.err) { console.log('ERR', f, o.err); continue }
    for (const v of o.views) cells.push({ name: f, img: v })
  }
  fs.mkdirSync(ROOT + '/download', { recursive: true })
  const sheet = await page.evaluate(async (cells) => {
    const W = 300, H = 360 + 26, COLS = 6
    const c = document.createElement('canvas')
    c.width = W * COLS; c.height = H * Math.ceil(cells.length / COLS)
    const x = c.getContext('2d')
    x.fillStyle = '#20242c'; x.fillRect(0, 0, c.width, c.height)
    for (let i = 0; i < cells.length; i++) {
      const img = new Image(); img.src = cells[i].img; await img.decode()
      const cx = (i % COLS) * W, cy = Math.floor(i / COLS) * H
      x.fillStyle = '#e8e8e8'; x.font = '14px monospace'; x.fillText(cells[i].name + (i % 2 ? ' (front)' : ' (3/4)'), cx + 8, cy + 18)
      x.drawImage(img, cx, cy + 26)
    }
    return c.toDataURL('image/jpeg', 0.85)
  }, cells)
  fs.writeFileSync(ROOT + '/download/v211_suspects.jpg', Buffer.from(sheet.split(',')[1], 'base64'))
  console.log('ГОТОВО: download/v211_suspects.jpg | моделей:', cells.length / 2, '| ббоксы:', JSON.stringify(Object.fromEntries(MODELS.filter(f => out[f] && out[f].bbox).map(f => [f, out[f].bbox]))))
  await browser.close(); srv.close(); process.exit(0)
})
