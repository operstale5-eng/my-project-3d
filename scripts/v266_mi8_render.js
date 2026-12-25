// v266_mi8_render.js — RENDER-ПРУФ: как выглядит Ми-8 в игре (вид
// сверху/сбоку), звезда ротора с ОПАЧНЫМ материалом, и вращение
// вокруг ПРАВИЛЬНОЙ оси (локальная Z ноды → мир +Y). 4 кадра.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const HTML = `<!doctype html><canvas id='c' width='640' height='480'></canvas>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/loader.mjs'
const draco = await import('/draco.mjs')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl)
const g = await loader.loadAsync('/models/vehicles/mi8_heli.glb')
const group = new THREE.Group()
const holder = new THREE.Group(); holder.rotation.y = -Math.PI / 2
const root = new THREE.Group()
const bb = new THREE.Box3().setFromObject(g.scene)
const sz = bb.getSize(new THREE.Vector3())
root.scale.setScalar(18.2 / Math.max(sz.x, sz.z))
root.add(g.scene); holder.add(root); group.add(holder)
group.updateMatrixWorld(true)
let rotor = null, tail = null
group.traverse(o => { if (!rotor && /hind_blad/i.test(o.name)) rotor = o; if (!tail && /huey_prop/i.test(o.name)) tail = o })
const out = {}
out.rotorPos = rotor.getWorldPosition(new THREE.Vector3()).toArray().map(v => Math.round(v * 10) / 10)
out.tailPos = tail.getWorldPosition(new THREE.Vector3()).toArray().map(v => Math.round(v * 10) / 10)
// плоскость звезды: нормаль локальной Z ноды в мире
out.rotorAxisZ = new THREE.Vector3(0, 0, 1).transformDirection(rotor.matrixWorld).toArray().map(v => Math.round(v * 100) / 100)
out.tailAxisX = new THREE.Vector3(1, 0, 0).transformDirection(tail.matrixWorld).toArray().map(v => Math.round(v * 100) / 100)
// материалы → opaque тёмные (звезда ротора и хвост)
const solid = new THREE.MeshLambertMaterial({ color: 0x2a2d33 })
const om = (rotor.material = solid), om2 = (tail.material = solid)
void om; void om2
// сцена
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true })
renderer.setSize(640, 480)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9db8d2)
const hemi = new THREE.HemisphereLight(0xffffff, 0x334422, 1.2); scene.add(hemi)
const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(20, 40, 10); scene.add(sun)
scene.add(group)
const cam = new THREE.PerspectiveCamera(50, 640 / 480, 0.1, 500)
const c = group.getWorldPosition(new THREE.Vector3())
// позиция ротора — центр кадра
const rc = out.rotorPos
const shot = (name, px, py, pz, lx, ly, lz) => {
  cam.position.set(px, py, pz); cam.lookAt(lx, ly, lz)
  renderer.render(scene, cam)
  window[name] = renderer.domElement.toDataURL('image/png')
}
// 1: сверху, оригинал (до opaque — уже поменяли... снимем как есть: звезда тёмная)
group.updateMatrixWorld(true)
shot('top0', rc[0] + 0.01, rc[1] + 26, rc[2] + 0.01, rc[0], rc[1] - 2, rc[2])
// 2: сверху после спина 36° вокруг локальной Z (правильная ось)
const q0 = rotor.quaternion.clone(), tq = tail.quaternion.clone()
const qs = new THREE.Quaternion()
rotor.quaternion.copy(q0).multiply(qs.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 5))
group.updateMatrixWorld(true)
shot('top1', rc[0] + 0.01, rc[1] + 26, rc[2] + 0.01, rc[0], rc[1] - 2, rc[2])
rotor.quaternion.copy(q0)
tail.quaternion.copy(tq).multiply(qs.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 4))
group.updateMatrixWorld(true)
shot('top2', rc[0] + 0.01, rc[1] + 26, rc[2] + 0.01, rc[0], rc[1] - 2, rc[2])
tail.quaternion.copy(tq)
// 3: сбоку
group.updateMatrixWorld(true)
shot('side', c.x + 24, c.y + 6, c.z, c.x, c.y + 2, c.z)
console.log('MI8R ' + JSON.stringify(out))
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
}).listen(13902)

const main = async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const p = await b.newPage()
  const logs = []
  p.on('console', m => logs.push(m.text()))
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 200)))
  await p.goto('http://localhost:13902/', { timeout: 40000 })
  for (let i = 0; i < 20 && !logs.some(l => l.startsWith('MI8R ')); i++) {
    await new Promise(r => setTimeout(r, 2000))
  }
  const line = logs.find(l => l.startsWith('MI8R '))
  if (!line) { console.log('нет результата:', logs.slice(-3).join(' / ').slice(0, 300)); process.exit(1) }
  const out = JSON.parse(line.slice(5))
  console.log('ротор в мире:', out.rotorPos, '| хвост в мире:', out.tailPos)
  console.log('локальная Z ротора в мире (нормаль звезды):', out.rotorAxisZ)
  console.log('локальная X хвоста в мире:', out.tailAxisX)
  fs.mkdirSync('/home/z/my-project/download/mi8_shots', { recursive: true })
  for (const [nm, label] of [['top0', '1_оригинал_сверху'], ['top1', '2_спин36°_локZ'], ['top2', '3_хвост45°_локX'], ['side', '4_сбоку']]) {
    const data = await p.evaluate(n => window[n], nm)
    if (data) fs.writeFileSync(`/home/z/my-project/download/mi8_shots/${label}.png`, Buffer.from(data.split(',')[1], 'base64'))
  }
  console.log('4 кадра → download/mi8_shots/')
  await b.close(); srv.close()
  process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
