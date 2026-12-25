// v267_ikar_seat.js — где сиденье в HM Airplane (GLB, 8 м) и где
// сейчас ставится игрок (TRIKE.seatZ=0.55)? Маркер-куб на месте
// игрока, 4 ракурса — видно, за сиденьем он или на нём.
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
const g = await loader.loadAsync('/models/vehicles/hm_airplane.glb')
const bb = new THREE.Box3().setFromObject(g.scene)
const sz = bb.getSize(new THREE.Vector3())
const s = 8 / sz.x
const root = new THREE.Group()
root.add(g.scene)
root.scale.setScalar(s)
const bb2 = new THREE.Box3().setFromObject(root)
const c = bb2.getCenter(new THREE.Vector3())
root.position.set(-c.x, -bb2.min.y, -c.z)
const wrap = new THREE.Group(); wrap.add(root)
// ИЩЕМ сиденье: меш с bbox ~сиденье (0.5×0.4×0.6 м) на высоте 0.4-0.9
const out = { s: Math.round(s * 1000) / 1000, size8: [Math.round(sz.x), Math.round(sz.y), Math.round(sz.z)], seats: [] }
let zMin = 1e9, zMax = -1e9
root.traverse(o => {
  const m = o
  if (!m.isMesh) return
  const wb = new THREE.Box3().setFromObject(m)
  const ws = wb.getSize(new THREE.Vector3())
  const name = m.name.toLowerCase()
  const seatLike = (name.includes('seat') || name.includes('сид') || name.includes('pilot'))
    || (ws.x < 1.2 && ws.y < 1.0 && ws.z < 1.2 && wb.min.y > 0.2 && wb.min.y < 1.1 && ws.y > 0.1)
  if (seatLike) {
    out.seats.push({ name: m.name, tris: (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, center: [Math.round(wb.min.x * 100) / 100 + Math.round(ws.x * 100) / 200, Math.round(wb.min.y * 100) / 100 + Math.round(ws.y * 100) / 200, (Math.round(wb.min.z * 100) / 100 + Math.round(ws.z * 100) / 200)] , size: [Math.round(ws.x * 100) / 100, Math.round(ws.y * 100) / 100, Math.round(ws.z * 100) / 100] })
  }
})
// bbox модели после пивота
const wb3 = new THREE.Box3().setFromObject(wrap)
out.wrappedBBox = [Math.round(wb3.min.x*100)/100, Math.round(wb3.min.z*100)/100, Math.round(wb3.max.x*100)/100, Math.round(wb3.max.z*100)/100]
// маркер игрока: seatZ=0.55 (красный куб 0.5)
const mk = (z, col, y = 0.62) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.35), new THREE.MeshLambertMaterial({ color: col })); b.position.set(0, y, z); return b }
const pOld = mk(0.55, 0xff2222)   // сейчас (за сиденьем — репорт)
const pNew = mk(1.15, 0x22ccff)  // кандидат вперёд
wrap.add(pOld); wrap.add(pNew)
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true })
renderer.setSize(800, 520)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xb9cbd9)
scene.add(new THREE.HemisphereLight(0xffffff, 0x334422, 1.25))
const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(6, 12, 8); scene.add(sun)
scene.add(wrap)
const cam = new THREE.PerspectiveCamera(50, 800 / 520, 0.1, 200)
const shot = (nm, px, py, pz, lx = 0, ly = 0.6, lz = 0) => { cam.position.set(px, py, pz); cam.lookAt(lx, ly, lz); renderer.render(scene, cam); window[nm] = renderer.domElement.toDataURL('image/png') }
shot('side', 9, 1.6, 0)
shot('front', 0, 1.5, 8.5)
shot('vtop', 0.01, 11, 0.01)
shot('threeq', 7, 3, 7)
console.log('IKAR ' + JSON.stringify(out))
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
  res.statusCode = 404; res.end()
}).listen(13904)

const main = async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
  const p = await b.newPage()
  const logs = []
  p.on('console', m => logs.push(m.text()))
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 200)))
  await p.goto('http://localhost:13904/', { timeout: 40000 })
  for (let i = 0; i < 60 && !logs.some(l => l.startsWith('IKAR ')); i++) await new Promise(r => setTimeout(r, 2000))
  const line = logs.find(l => l.startsWith('IKAR '))
  if (!line) { console.log('нет результата'); for (const l of logs) console.log('LOG:', l.slice(0, 160)); process.exit(1) }
  const out = JSON.parse(line.slice(5))
  console.log('масштаб:', out.s, 'размер оригинала:', out.size8, '(длина 8 м)')
  console.log('bbox после пивота [x-,z-,x+,z+]:', out.wrappedBBox)
  for (const s of out.seats) console.log('СИДЕЛЬНЫЙ МЕШ:', s.name, s.tris, 'трис, центр', s.center, 'размер', s.size)
  fs.mkdirSync('/home/z/my-project/download/ikar_shots', { recursive: true })
  for (const [nm, label] of [['side', '1_бок_маркеры'], ['front', '2_фронт'], ['vtop', '3_сверху'], ['threeq', '4_ракурс']]) {
    const data = await p.evaluate(n => window[n], nm)
    if (data) fs.writeFileSync(`/home/z/my-project/download/ikar_shots/${label}.png`, Buffer.from(data.split(',')[1], 'base64'))
  }
  console.log('кадры → download/ikar_shots/ (красный куб = сейчас z0.55, синий = кандидат z1.15)')
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
