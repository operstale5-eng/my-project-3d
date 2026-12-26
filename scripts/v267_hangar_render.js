// v267_hangar_render.js — что ВНУТРИ hangar.glb (ангар аэродрома
// «БЕРЁЗА», 73К трис — подозрительно много для пустого склада)?
// Рендерим 4 ракурса + сверху, ищем «большой объект» в проёме.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const HTML = `<!doctype html><canvas id='c' width='800' height='520'></canvas>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/loader.mjs'
const draco = await import('/draco.mjs')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl)
const g = await loader.loadAsync('/models/buildings/hangar.glb')
g.scene.updateMatrixWorld(true)
// РЕПИВОТ: bbox-центр в 0, низ на 0 (как putW)
const bb = new THREE.Box3().setFromObject(g.scene)
const c = bb.getCenter(new THREE.Vector3())
g.scene.position.set(-c.x, -bb.min.y, -c.z)
const wrap = new THREE.Group(); wrap.add(g.scene)
// размер оригинала (putW нормирует к height=12)
const sz = bb.getSize(new THREE.Vector3())
const out = { bbox: sz.toArray().map(v => Math.round(v * 100) / 100), meshes: [] }
g.scene.traverse(o => {
  const m = o
  if (m.isMesh) {
    const gb = new THREE.Box3().setFromObject(m)
    out.meshes.push({ name: m.name, tris: (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, bbox: gb.getSize(new THREE.Vector3()).toArray().map(v => Math.round(v * 100) / 100), y: [Math.round(gb.min.y * 100) / 100, Math.round(gb.max.y * 100) / 100] })
  }
})
// сцена
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true })
renderer.setSize(800, 520)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9db8d2)
scene.add(new THREE.HemisphereLight(0xffffff, 0x334422, 1.2))
const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(20, 40, 10); scene.add(sun)
scene.add(wrap)
const cam = new THREE.PerspectiveCamera(50, 800 / 520, 0.1, 900)
const W = sz.x, H = sz.y, D = sz.z
const shot = (nm, px, py, pz, lx = 0, ly = H * 0.3, lz = 0) => {
  cam.position.set(px, py, pz); cam.lookAt(lx, ly, lz)
  renderer.render(scene, cam)
  window[nm] = renderer.domElement.toDataURL('image/png')
}
shot('front', 0, H * 0.45, D * 0.75 + W * 0.3)          // фронт (ворота?)
shot('vtop', 0.01, H * 2.2, 0.01)                       // сверху
shot('inner', 0, H * 0.5, D * 0.1, 0, H * 0.35, -D)     // изнутри к торцу
shot('threeq', W * 0.7, H * 0.6, D * 0.8, 0, H * 0.25, 0)
console.log('HGR ' + JSON.stringify(out))
</script>`

const FILE_MAP = {
  '/three.mjs': 'node_modules/three/build/three.module.js',
  '/loader.mjs': 'node_modules/three/examples/jsm/loaders/GLTFLoader.js',
  '/draco.mjs': 'node_modules/three/examples/jsm/loaders/DRACOLoader.js',
}
const srv = http.createServer((req, res) => {
  const u = req.url.split('?')[0]
  if (u === '/') { res.setHeader('content-type', 'text/html'); res.end(HTML); return }
  const serve = (p, ct) => { res.setHeader('content-type', ct); fs.createReadStream(p).pipe(res) }
  if (u === '/three.mjs') return serve('node_modules/three/build/three.module.js', 'text/javascript')
  if (u === '/three.core.js') return serve('node_modules/three/build/three.core.js', 'text/javascript')
  const fm = FILE_MAP[u]
  if (fm) return serve(fm, 'text/javascript')
  const JSM = 'node_modules/three/examples/jsm/'
  const rel = u.startsWith('/examples/jsm/') ? u.slice('/examples/jsm/'.length) : u.replace(/^\//, '')
  if (fs.existsSync(JSM + rel) && !rel.includes('..')) return serve(JSM + rel, 'text/javascript')
  if (fs.existsSync('public' + u)) return fs.createReadStream('public' + u).pipe(res)
  console.log('404:', req.url)
  res.statusCode = 404; res.end()
}).listen(13903)

const main = async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const p = await b.newPage()
  const logs = []
  p.on('console', m => logs.push(m.text()))
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 200)))
  await p.goto('http://localhost:13903/', { timeout: 40000 })
  for (let i = 0; i < 60 && !logs.some(l => l.startsWith('HGR ')); i++) await new Promise(r => setTimeout(r, 2000))
  const line = logs.find(l => l.startsWith('HGR '))
  if (!line) { console.log('нет результата; ВСЕ логи:'); for (const l of logs) console.log('LOG:', l.slice(0, 200)); process.exit(1) }
  const out = JSON.parse(line.slice(4))
  console.log('bbox ангара (X,Y,Z):', out.bbox, '— putW нормирует к h=12 м')
  // сортировка мешей по трис — что тяжелее всего
  const byTris = [...out.meshes].sort((a, b) => b.tris - a.tris).slice(0, 6)
  for (const m of byTris) console.log(`меш ${m.name}: ${m.tris} трис, bbox=${m.bbox}, y=[${m.y}]`)
  fs.mkdirSync('/home/z/my-project/download/hangar_shots', { recursive: true })
  for (const [nm, label] of [['front', '1_фронт_ворота'], ['vtop', '2_сверху'], ['inner', '3_изнутри'], ['threeq', '4_3-4_ракурс']]) {
    const data = await p.evaluate(n => window[n], nm)
    if (data) fs.writeFileSync(`/home/z/my-project/download/hangar_shots/${label}.png`, Buffer.from(data.split(',')[1], 'base64'))
  }
  console.log('4 кадра → download/hangar_shots/')
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
