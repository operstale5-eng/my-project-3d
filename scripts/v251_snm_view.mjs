// v251_snm_view.mjs — изолированный рендер polaris_850.glb: вид сверху
// и сбоку, подтвердить направление носа (+Z = красная стрелка).
// Запуск: node scripts/v251_snm_view.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')

// копируем three и модель в отдельную папку (http-сервер отдаёт только её)
fs.rmSync('/tmp/snmview', { recursive: true, force: true })
fs.mkdirSync('/tmp/snmview/three/examples/jsm/loaders', { recursive: true })
fs.mkdirSync('/tmp/snmview/three/examples/jsm/utils', { recursive: true })
fs.cpSync(P + '/node_modules/three/build/three.module.js', '/tmp/snmview/three/three.module.js')
fs.cpSync(P + '/node_modules/three/examples/jsm/loaders/GLTFLoader.js', '/tmp/snmview/three/examples/jsm/loaders/GLTFLoader.js')
fs.cpSync(P + '/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', '/tmp/snmview/three/examples/jsm/utils/BufferGeometryUtils.js')
fs.cpSync(P + '/node_modules/three/examples/jsm/utils/SkeletonUtils.js', '/tmp/snmview/three/examples/jsm/utils/SkeletonUtils.js')
fs.mkdirSync('/tmp/snmview/model', { recursive: true })
fs.cpSync(P + '/public/models/vehicles/polaris_850.glb', '/tmp/snmview/model/polaris_850.glb')

const HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;background:#222}</style>
<script type="importmap">{ "imports": { "three": "/three/three.module.js", "three/addons/": "/three/examples/jsm/" } }</script>
</head><body>
<canvas id="c"></canvas>
<script type="module">
import * as THREE from '/three/three.module.js'
import { GLTFLoader } from '/three/examples/jsm/loaders/GLTFLoader.js'
const canvas = document.getElementById('c')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setSize(900, 450)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x333840)
const cam = new THREE.PerspectiveCamera(40, 2, 0.1, 200)
scene.add(new THREE.AmbientLight(0xffffff, 1.2))
const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(2, 4, 3); scene.add(dl)
new GLTFLoader().load('/model/polaris_850.glb', g => {
  const m = g.scene
  const box = new THREE.Box3().setFromObject(m)
  const c = box.getCenter(new THREE.Vector3())
  m.position.sub(c)
  scene.add(m)
  window.__ready = true
  window.__bbox = box.getSize(new THREE.Vector3()).toArray().map(v => +v.toFixed(2))
  // красная стрелка вдоль +Z (маркер «куда игра считает вперёд»)
  const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 8), new THREE.MeshBasicMaterial({ color: 0xff2222 }))
  arrow.rotation.x = Math.PI / 2
  arrow.position.z = 0.8
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 10), new THREE.MeshBasicMaterial({ color: 0xff2222 }))
  cone.rotation.x = Math.PI / 2
  cone.position.z = 1.85
  const g2 = new THREE.Group(); g2.add(arrow); g2.add(cone)
  scene.add(g2)
  window.__setView = (mode) => {
    if (mode === 'top') { cam.position.set(0, 8, 0.01); cam.lookAt(0, 0, 0) }
    else if (mode === 'side') { cam.position.set(8, 1.5, 0); cam.lookAt(0, 0, 0) }
    else { cam.position.set(6, 4, 6); cam.lookAt(0, 0, 0) }
    renderer.render(scene, cam)
  }
  window.__setView('top')
}, undefined, e => console.log('load err', String(e)))
</script></body></html>`
fs.writeFileSync('/tmp/snmview/index.html', HTML)

const PORT = 8141
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', '/tmp/snmview'], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 800))
const browser = await chromium.launch({ executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 900, height: 450 } })
page.on('console', m => console.log('[pg]', m.text().slice(0, 120)))
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 150)))
await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded' })
for (let i = 0; i < 40 && !await page.evaluate(() => window.__ready).catch(() => false); i++) await new Promise(r => setTimeout(r, 500))
console.log('ready:', await page.evaluate(() => window.__ready).catch(() => false))
console.log('bbox:', await page.evaluate(() => window.__bbox).catch(() => null))
fs.mkdirSync('/tmp/render', { recursive: true })
await page.evaluate(() => window.__setView('top'))
await new Promise(r => setTimeout(r, 400))
await page.screenshot({ path: '/tmp/render/snm_top.png' })
console.log('top shot ok')
await page.evaluate(() => window.__setView('side'))
await new Promise(r => setTimeout(r, 400))
await page.screenshot({ path: '/tmp/render/snm_side.png' })
console.log('side shot ok')
await browser.close()
server.kill()
console.log('DONE')
