// v266_mi8_headless.js — ПРОФ headless (как PROOF v179): декодируем
// mi8_heli.glb в браузере (нативный Worker+wasm), анализируем
// геометрию ротора: ДИСК-блюр или ЗВЕЗДА лопастей? Проверяем радиусы
// и угловую гистограмму вершин, ось спина в мире, и вращение
// кватернионом как в helicopter.ts update().
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const HTML = `<!doctype html><canvas id='c' width='320' height='200'></canvas>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/loader.mjs'
const draco = await import('/draco.mjs')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl)
const g = await loader.loadAsync('/models/vehicles/mi8_heli.glb')
// иерархия как в helicopter.ts
const group = new THREE.Group()
const holder = new THREE.Group(); holder.rotation.y = -Math.PI / 2
const root = new THREE.Group()
const bb = new THREE.Box3().setFromObject(g.scene)
const sz = bb.getSize(new THREE.Vector3())
const s = 18.2 / Math.max(sz.x, sz.z)
root.scale.setScalar(s); root.add(g.scene); holder.add(root); group.add(holder)
group.updateMatrixWorld(true)
let rotor = null, tail = null
group.traverse(o => { if (!rotor && /hind_blad/i.test(o.name)) rotor = o; if (!tail && /huey_prop/i.test(o.name)) tail = o })
const out = { rotor: rotor?.name ?? null, tail: tail?.name ?? null }
if (rotor) {
  const pos = rotor.geometry.attributes.position
  const n = pos.count
  let maxR = 0, minR = 1e9; const hist = new Array(12).fill(0)
  let yMin = 1e9, yMax = -1e9
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const r = Math.hypot(x, z)
    maxR = Math.max(maxR, r); minR = Math.min(minR, r)
    yMin = Math.min(yMin, y); yMax = Math.max(yMax, y)
    hist[Math.floor((((Math.atan2(z, x) * 180 / Math.PI) % 360) + 360) % 360 / 30) % 12]++
  }
  out.verts = n
  out.radius = [Math.round(minR * 100) / 100, Math.round(maxR * 100) / 100]
  out.y = [Math.round(yMin * 100) / 100, Math.round(yMax * 100) / 100]
  out.hist = hist
  // равномерность гистограммы: диск = все секторы ~равны, лопасти = провалы
  out.flat = Math.max(...hist) / Math.max(1, Math.min(...hist))
  // локальный масштаб ноды в мире (наш s≈0.07)
  const ws = new THREE.Vector3(); rotor.getWorldScale(ws)
  out.worldScale = [Math.round(ws.x * 1000) / 1000, Math.round(ws.y * 1000) / 1000, Math.round(ws.z * 1000) / 1000]
  out.maxRworld = Math.round(maxR * Math.max(ws.x, ws.y, ws.z) * 100) / 100
  // ось Y ноды в мире
  const ax = new THREE.Vector3(0, 1, 0).transformDirection(rotor.matrixWorld)
  out.axisYworld = [Math.round(ax.x * 100) / 100, Math.round(ax.y * 100) / 100, Math.round(ax.z * 100) / 100]
  // ВРАЩЕНИЕ: кватернион v252 — крутится ли РОДНОЙ меш по кругу
  const nodeW = rotor.getWorldPosition(new THREE.Vector3())
  const tipV = new THREE.Vector3(pos.getX(1), pos.getY(1), pos.getZ(1))
  const tipOf = () => { group.updateMatrixWorld(true); return tipV.clone().applyMatrix4(rotor.matrixWorld).sub(nodeW) }
  const t0 = tipOf()
  const q0 = rotor.quaternion.clone()
  const qs = new THREE.Quaternion(); const axY = new THREE.Vector3(0, 1, 0)
  let T = 0
  for (let i = 0; i < 90; i++) { T += (1 / 30) * (14 + 48 * 0.5); rotor.quaternion.copy(q0).multiply(qs.setFromAxisAngle(new THREE.Vector3(0,0,1), T)); group.updateMatrixWorld(true) }
  const t1 = tipOf()
  let dA = Math.abs(Math.atan2(t1.x, t1.z) - Math.atan2(t0.x, t0.z)); if (dA > Math.PI) dA = 2 * Math.PI - dA
  out.spinDeg3s = Math.round(dA * 180 / Math.PI)
  out.tipR = [Math.round(Math.hypot(t0.x, t0.z) * 100) / 100, Math.round(Math.hypot(t1.x, t1.z) * 100) / 100]
}
// bbox всей модели в мире + фюзеляж: до/после holder
const wb = new THREE.Box3().setFromObject(group)
const wsz = wb.getSize(new THREE.Vector3())
out.groupBBox = wsz.toArray().map(v => Math.round(v * 100) / 100)
// scale нод по цепочке
const chain = []
let o = rotor
while (o && o !== group) { chain.push({ n: o.name || o.type, s: o.scale.toArray().map(v => Math.round(v * 1000) / 1000) }); o = o.parent }
out.chain = chain
// хвост: extents геометрии (нормаль = ось с мин. размахом)
if (tail) {
  const tp = tail.geometry.attributes.position
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,z0=1e9,z1=-1e9
  for (let i=0;i<tp.count;i++){
    x0=Math.min(x0,tp.getX(i));x1=Math.max(x1,tp.getX(i))
    y0=Math.min(y0,tp.getY(i));y1=Math.max(y1,tp.getY(i))
    z0=Math.min(z0,tp.getZ(i));z1=Math.max(z1,tp.getZ(i))
  }
  out.tailExt=[Math.round(x1-x0),Math.round(y1-y0),Math.round(z1-z0)]
  out.tailMat={color:(tail.material.color?.getHex?.()??null),opacity:tail.material.opacity,transparent:tail.material.transparent}
  out.rotorMat={color:(rotor.material.color?.getHex?.()??null),opacity:rotor.material.opacity,transparent:rotor.material.transparent}
}
console.log('MI8 ' + JSON.stringify(out))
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
  // прямые и ОТНОСИТЕЛЬНЫЕ импорты jsm: /loader.mjs → его import '../utils/X.js'
  if (u === '/three.mjs') return serve('node_modules/three/build/three.module.js', 'text/javascript')
  if (u === '/three.core.js') return serve('node_modules/three/build/three.core.js', 'text/javascript')
  const fm = FILE_MAP[u]
  if (fm) return serve(fm, 'text/javascript')
  const JSM = 'node_modules/three/examples/jsm/'
  // /loader.mjs тянет относительные './..' → приходят как /../... или /utils/...
  const rel = u.startsWith('/examples/jsm/') ? u.slice('/examples/jsm/'.length) : u.replace(/^\//, '')
  if (fs.existsSync(JSM + rel) && !rel.includes('..')) return serve(JSM + rel, 'text/javascript')
  // three.module импортирует './three.core.js' → '/three.core.js' (выше)
  if (fs.existsSync('public' + u)) {
    return fs.createReadStream('public' + u).pipe(res)
  }
  console.log('404:', req.url)
  res.statusCode = 404; res.end()
}).listen(13901)

const main = async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const p = await b.newPage()
  const logs = []
  p.on('console', m => logs.push(m.text()))
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 200)))
  await p.goto('http://localhost:13901/', { timeout: 40000 })
  for (let i = 0; i < 20 && !logs.some(l => l.startsWith('MI8 ')); i++) {
    await new Promise(r => setTimeout(r, 2000))
  }
  const line = logs.find(l => l.startsWith('MI8 '))
  if (!line) { console.log('нет результата:', logs.slice(-3).join(' / ').slice(0, 300)); process.exit(1) }
  const out = JSON.parse(line.slice(4))
  console.log('ротор:', out.rotor, '| хвост:', out.tail)
  console.log('вершин:', out.verts, '| локальный радиус:', out.radius, '| Y:', out.y)
  console.log('гистограмма 30°-секторов:', out.hist)
  console.log('плоскость (max/min секторов):', out.flat, out.flat && out.flat < 3 ? '→ РАВНОМЕРНО: ДИСК-блюр' : '→ НЕРАВНОМЕРНО: ЛОПАСТИ')
  console.log('масштаб ноды в мире:', out.worldScale, '| макс радиус в мире:', out.maxRworld, 'м')
  console.log('ось Y ротора в мире:', out.axisYworld)
  console.log('спин родного меша за 3 с:', out.spinDeg3s + '°', '| радиус кончика до/после:', out.tipR)
  console.log('bbox группы (мир):', out.groupBBox, 'м — длина/высота/ширина')
  console.log('цепочка scale от ротора к корню:', JSON.stringify(out.chain))
  console.log('tailExt [X,Y,Z]:', out.tailExt, '→ звезда в плоскости, нормаль = ось с МИНИМ. размахом')
  console.log('tailMat:', JSON.stringify(out.tailMat), '| rotorMat:', JSON.stringify(out.rotorMat))
  console.log('tail: локальная Y в мире:', out.tailAxisY ?? '—', '| локальная Z:', out.tailAxisZ ?? '—')
  await b.close(); srv.close()
  process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
