// v252_view.mjs — контакт-лист 4 новых моделей (top+side+3/4) для
// определения ориентации (нос/винт/колёса). node scripts/v252_view.mjs [model]
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')

const MODELS = {
  mi8: 'public/models/vehicles/mi8_heli.glb',
  hm: 'public/models/vehicles/hm_airplane.glb',
  btr: 'public/models/vehicles/btr80.glb',
  tuas: 'public/models/buildings/tuas_lighthouse.glb',
  house: 'public/models/buildings/rural_house.glb',
}
const which = process.argv[2] ?? 'all'
const keys = which === 'all' ? Object.keys(MODELS) : [which]

fs.rmSync('/tmp/objview', { recursive: true, force: true })
fs.mkdirSync('/tmp/objview/three/examples/jsm/loaders', { recursive: true })
fs.mkdirSync('/tmp/objview/three/examples/jsm/utils', { recursive: true })
fs.cpSync(P + '/node_modules/three/build/three.module.js', '/tmp/objview/three/three.module.js')
fs.cpSync(P + '/node_modules/three/examples/jsm/loaders/GLTFLoader.js', '/tmp/objview/three/examples/jsm/loaders/GLTFLoader.js')
fs.cpSync(P + '/node_modules/three/examples/jsm/loaders/DRACOLoader.js', '/tmp/objview/three/examples/jsm/loaders/DRACOLoader.js')
fs.cpSync(P + '/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', '/tmp/objview/three/examples/jsm/utils/BufferGeometryUtils.js')
fs.cpSync(P + '/node_modules/three/examples/jsm/utils/SkeletonUtils.js', '/tmp/objview/three/examples/jsm/utils/SkeletonUtils.js')
fs.cpSync(P + '/public/models/draco/gltf', '/tmp/objview/draco', { recursive: true })
fs.mkdirSync('/tmp/objview/model', { recursive: true })
for (const k of keys) fs.cpSync(P + '/' + MODELS[k], `/tmp/objview/model/${k}.glb`)

const entry = `
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
const canvas = document.getElementById('c')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setSize(1000, 700)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x3a4048)
const cam = new THREE.PerspectiveCamera(40, 10 / 7, 0.1, 500)
scene.add(new THREE.AmbientLight(0xffffff, 1.1))
const dl = new THREE.DirectionalLight(0xffffff, 2.4); dl.position.set(3, 6, 4); scene.add(dl)
const draco = new DRACOLoader()
draco.setDecoderPath('/draco/')
const loader = new GLTFLoader()
loader.setDRACOLoader(draco)
// сетка-пол для масштаба
const grid = new THREE.GridHelper(20, 20, 0x224466, 0x2a2f36)
scene.add(grid)
// ось +Z: красная стрелка
const gA = new THREE.Group()
const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), new THREE.MeshBasicMaterial({ color: 0xff2222 }))
rod.rotation.x = Math.PI / 2; rod.position.z = 1.1
const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 10), new THREE.MeshBasicMaterial({ color: 0xff2222 }))
tip.rotation.x = Math.PI / 2; tip.position.z = 2.5
gA.add(rod, tip); scene.add(gA)
let cur = null, scale = 1
window.__load = (name) => {
  loader.load('/model/' + name + '.glb', g => {
    if (cur) scene.remove(cur)
    const m = g.scene
    const box = new THREE.Box3().setFromObject(m)
    const sz = box.getSize(new THREE.Vector3())
    const c = box.getCenter(new THREE.Vector3())
    m.position.sub(c)
    scene.add(m)
    cur = m
    scale = Math.max(sz.x, sz.y, sz.z)
    const gs = Math.ceil(scale * 1.2)
    grid.scale.setScalar(gs / 10)
    gA.position.y = -sz.y / 2 - 0.1
    gA.scale.setScalar(Math.max(0.5, scale / 8))
    window.__info = {
      name,
      size: sz.toArray().map(v => +v.toFixed(2)),
      meshes: (function () { let n = 0; m.traverse(o => { if (o.isMesh) n++ }); return n })(),
      meshNames: (function () { const a = []; m.traverse(o => { if (o.isMesh) a.push(o.name.slice(0, 44)) }); return a })(),
    }
    window.__ready = true
  }, undefined, e => console.log('load err', String(e).slice(0, 100)))
}
window.__view = (mode) => {
  const d = scale * 1.9
  if (mode === 'top') { cam.position.set(0, d, 0.01); cam.lookAt(0, 0, 0) }
  else if (mode === 'side') { cam.position.set(d, scale * 0.4, 0); cam.lookAt(0, 0, 0) }
  else { cam.position.set(d * 0.7, d * 0.5, d * 0.7); cam.lookAt(0, 0, 0) }
  renderer.render(scene, cam)
}
`
fs.writeFileSync('/tmp/objview/entry.js', entry)
const { build } = await import(P + '/node_modules/esbuild/lib/main.js')
await build({ entryPoints: ['/tmp/objview/entry.js'], bundle: true, format: 'iife', outfile: '/tmp/objview/app.js', absWorkingDir: P, nodePaths: [P + '/node_modules'] })
{
  let s = fs.readFileSync('/tmp/objview/app.js', 'utf8')
  s = s.replace(/import_meta\.url|import\.meta\.url/g, 'location.href')
  fs.writeFileSync('/tmp/objview/app.js', s)
}
fs.writeFileSync('/tmp/objview/index.html', `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0}</style></head><body>
<canvas id="c"></canvas><script src="app.js"></script></body></html>`)

const PORT = 8143
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', '/tmp/objview'], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 800))
const browser = await chromium.launch({ executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
page.on('console', m => console.log('[pg]', m.text().slice(0, 130)))
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 160)))
await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded' })
fs.mkdirSync('/tmp/render', { recursive: true })
for (const k of keys) {
  await page.evaluate(n => { window.__ready = false; window.__load(n) }, k)
  for (let i = 0; i < 40 && !await page.evaluate(() => window.__ready).catch(() => false); i++) await new Promise(r => setTimeout(r, 400))
  const info = await page.evaluate(() => window.__info).catch(() => null)
  console.log('===', k, JSON.stringify(info))
  for (const v of ['top', 'side', 'iso']) {
    await page.evaluate(m => window.__view(m), v)
    await new Promise(r => setTimeout(r, 250))
    await page.screenshot({ path: `/tmp/render/v252_${k}_${v}.png` })
  }
}
await browser.close()
server.kill()
console.log('DONE')
