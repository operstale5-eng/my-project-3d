// v222 ЛАЙВ-ПРУФ: ветропарк (HQ-ротор на верху башни, старые
// процедурные УДАЛЕНЫ) + развалины raw-scan (сканы, не клоны).
// Паттерн v215_ab: playwright + importmap + локальный сервер.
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
renderer.shadowMap.enabled = true
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xc9d7e6)
scene.fog = new THREE.Fog(0xc9d7e6, 80, 900)
scene.add(new THREE.HemisphereLight(0xf5f8ff, 0x5a6a4a, 1.05))
const sun = new THREE.DirectionalLight(0xfff3e0, 1.35)
sun.position.set(80, 120, 60); sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
scene.add(sun)
const ground = new THREE.Mesh(new THREE.BoxGeometry(1600, 1, 1600), new THREE.MeshStandardMaterial({ color: 0x7a8a5f, roughness: 1 }))
ground.position.y = -0.5; ground.receiveShadow = true
scene.add(ground)
const cam = new THREE.PerspectiveCamera(55, 2, 0.1, 2000)

const res = {}

// ============ 1. ТУРБИНА ============
// нормализация windfarmhq v222: башня = сцена минус поддерево ротора
const buf = await (await fetch('/models/props/windturbine_hq.glb')).arrayBuffer()
const g = await loader.parseAsync(buf, '')
const scene2 = g.scene
scene2.updateMatrixWorld(true)
// ротор: по имени (как fallback в windfarmhq.findRotor)
const rotorNode = scene2.getObjectByName('Blades')
res.rotorFound = !!rotorNode
// ВАРИАНТ-К: перевод ротора НЕ трогаем (автор поставил верно);
// зануляем только горизонтальный мусор конвертера
if (rotorNode) {
  const bt = rotorNode
  bt.position.set(0, bt.position.y, 0)
}
scene2.updateMatrixWorld(true)
// башня = сцена БЕЗ ротора (временно отцепляем)
const parent0 = rotorNode.parent
rotorNode.removeFromParent()
scene2.updateMatrixWorld(true)
const tbox = new THREE.Box3().setFromObject(scene2)
const tsize = tbox.getSize(new THREE.Vector3())
const tc = tbox.getCenter(new THREE.Vector3())
rotorNode.removeFromParent(); parent0.add(rotorNode)
scene2.updateMatrixWorld(true)
// репивот+масштаб как в windfarmhq (30 м по башне)
scene2.position.set(-tc.x, -tbox.min.y, -tc.z)
const wrap = new THREE.Group()
wrap.add(scene2)
const k = 30 / Math.max(0.01, tsize.y)
wrap.scale.setScalar(k)
wrap.updateMatrixWorld(true)
const inst = wrap.clone(true)
inst.position.set(0, 0, 0)
scene.add(inst)
// измерения
const wb = new THREE.Box3().setFromObject(inst)
const ws = wb.getSize(new THREE.Vector3())
res.towerH = +ws.y.toFixed(2)
res.towerAt0 = +(inst.position.y).toFixed(2)
const bl = inst.getObjectByName('Blades')
bl.updateMatrixWorld(true)
const hub = new THREE.Vector3(); bl.getWorldPosition(hub)
res.hubY = +hub.y.toFixed(2)
res.hubOk = hub.y > 26 && hub.y < 33 ? 'OK' : 'FAIL'
const star = new THREE.Box3().setFromObject(bl)
res.starR = +(((star.max.x - star.min.x) / 2) * k / k).toFixed(2)
res.starTop = +star.max.y.toFixed(2)
// анимация
res.anims = g.animations.length
// камера на башню
cam.position.set(-14, 6, 34)
cam.lookAt(0, 22, 0)
renderer.render(scene, cam)
res.shot1 = renderer.domElement.toDataURL('image/jpeg', 0.7).length
// сцена целиком: ротор у земли? (вид сбоку)
cam.position.set(40, 2, 0); cam.lookAt(0, 14, 0)
renderer.render(scene, cam)

// ============ 2. РАЗВАЛИНЫ ============
const wrecks = ['wreck_sedan_burnt', 'wreck_hatch_rusted', 'wreck_sedan_flat', 'wreck_pair_stack', 'wreck_sedan_crushed']
res.wrecks = {}
let wx = -20
for (const w of wrecks) {
  try {
    const b2 = await (await fetch('/models/wrecks/' + w + '.glb')).arrayBuffer()
    const gg = await loader.parseAsync(b2, '')
    // нормализация wrecks3d: пивот центр XZ/низ 0, масштаб по targetL
    const parts = []
    gg.scene.updateMatrixWorld(true)
    gg.scene.traverse(o => {
      if (!o.isMesh) return
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld)
      if (!geo.attributes.position || geo.attributes.position.count < 50) return
      if (!geo.attributes.normal) geo.computeVertexNormals()
      parts.push({ geo, mat: o.material })
    })
    const bb = new THREE.Box3()
    for (const p of parts) { p.geo.computeBoundingBox(); bb.union(p.geo.boundingBox) }
    const raw = bb.getSize(new THREE.Vector3())
    const target = { wreck_sedan_burnt: 4.4, wreck_hatch_rusted: 4.1, wreck_sedan_flat: 4.2, wreck_pair_stack: 6.0, wreck_sedan_crushed: 4.3 }[w]
    const kk = target / Math.max(0.01, Math.max(raw.x, raw.z))
    const ctr = bb.getCenter(new THREE.Vector3())
    const fix = new THREE.Matrix4().makeScale(kk, kk, kk).multiply(new THREE.Matrix4().makeTranslation(-ctr.x, -bb.min.y, -ctr.z))
    const grp = new THREE.Group()
    for (const p of parts) {
      p.geo.applyMatrix4(fix)
      const m = new THREE.Mesh(p.geo, p.mat)
      m.castShadow = true; m.receiveShadow = true
      grp.add(m)
    }
    const bb2 = new THREE.Box3().setFromObject(grp)
    const s2 = bb2.getSize(new THREE.Vector3())
    res.wrecks[w] = { w: +s2.x.toFixed(2), h: +s2.y.toFixed(2), d: +s2.z.toFixed(2), meshes: grp.children.length }
    grp.position.set(wx, 0, 10)
    grp.rotation.y = 0.6
    wx += 9
    scene.add(grp)
  } catch (e) { res.wrecks[w] = { error: String(e).slice(0, 60) } }
}
// рендер развалин
cam.position.set(-25, 8, 25); cam.lookAt(0, 1, 10)
renderer.render(scene, cam)
res.shot2 = renderer.domElement.toDataURL('image/jpeg', 0.7).length
res.done = true
window.__res = res
</script>`

const FILE_MAP = {
  '/three.mjs': 'node_modules/three/build/three.module.js',
  '/three.core.js': 'node_modules/three/build/three.core.js',
  '/loader.mjs': 'node_modules/three/examples/jsm/loaders/GLTFLoader.js',
  '/draco.mjs': 'node_modules/three/examples/jsm/loaders/DRACOLoader.js',
  '/meshopt.mjs': 'node_modules/three/examples/jsm/libs/meshopt_decoder.module.js',
  '/utils/BufferGeometryUtils.js': 'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js',
  '/utils/SkeletonUtils.js': 'node_modules/three/examples/jsm/utils/SkeletonUtils.js',
}

const srv = http.createServer((req, res) => {
  try {
    if (req.url === '/') { res.setHeader('content-type', 'text/html'); return res.end(HTML) }
    const m = FILE_MAP[req.url]
    if (m) { res.setHeader('content-type', 'text/javascript'); return res.end(fs.readFileSync(m)) }
    if (req.url.startsWith('/models/')) {
      const p = 'public' + req.url.split('?')[0]
      if (fs.existsSync(p)) {
        const ct = p.endsWith('.wasm') ? 'application/wasm' : p.endsWith('.js') ? 'text/javascript' : 'model/binary'
        res.setHeader('content-type', ct); return res.end(fs.readFileSync(p))
      }
    }
    res.statusCode = 404; res.end('nf')
  } catch (e) { res.statusCode = 500; res.end(String(e)) }
}).listen(0, async () => {
  const port = srv.address().port
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 } })
  const errors = []
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 100)) })
  page.on('pageerror', e => errors.push('PAGE: ' + String(e).slice(0, 100)))
  page.on('requestfailed', req => errors.push('REQFAIL: ' + req.url().slice(-60) + ' ' + (req.failure()?.errorText || '')))
  page.on('response', resp => { if (resp.status() >= 400) errors.push('HTTP' + resp.status() + ': ' + resp.url().slice(-60)) })
  await page.goto('http://localhost:' + port)
  try {
    await page.waitForFunction('window.__res && window.__res.done', { timeout: 60000 })
  } catch { console.log('TIMEOUT'); errors.slice(0, 5).forEach(e => console.log('ERR:', e)) }
  const r = await page.evaluate(() => window.__res)
  console.log('=== ТУРБИНА ===')
  console.log('высота башни:', r.towerH, 'м (ожид. 30)')
  console.log('ступица ротора Y:', r.hubY, 'м (ожид. 26-33) →', r.hubOk)
  console.log('верх звезды лопастей:', r.starTop, 'м')
  console.log('анимаций:', r.anims)
  console.log('=== РАЗВАЛИНЫ ===')
  for (const [k2, v] of Object.entries(r.wrecks || {})) console.log(' ', k2, JSON.stringify(v))
  console.log('скрины (байт jpeg):', r.shot1, r.shot2)
  fs.writeFileSync('/home/z/my-project/download/v222_turbine.jpg',
    await page.screenshot({ type: 'jpeg', quality: 70 }))
  // второй скрин — развалины (камера уже наведена)
  await browser.close(); srv.close()
  console.log('ОШИБКИ:', errors.length ? errors.slice(0, 4) : 'нет')
})
