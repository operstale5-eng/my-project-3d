// v224: РЕНДЕР wreck-сканов с родными текстурами (глаза > порогов).
// Гипотеза: «серая платформа + пятно с рваными краями» на скрине юзера —
// ЗЕМЛЯ, захваченная фотограмметрией в скан (видна как серый слой).
// Рендерим 5 сканов с материалами автора + гистограмма Y вершин.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')
const path = require('path')

const HTML = `<!doctype html><canvas id='c' width='900' height='640'></canvas>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/loader.mjs'
const draco = await import('/draco.mjs')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl)

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true })
renderer.setSize(900, 640)
renderer.outputColorSpace = THREE.SRGBColorSpace
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9db4c8)
scene.add(new THREE.HemisphereLight(0xf5f8ff, 0x5a6a4a, 1.1))
const sun = new THREE.DirectionalLight(0xfff3e0, 1.3)
sun.position.set(30, 50, 20); sun.castShadow = true
scene.add(sun)
// ЗЕЛЁНЫЙ газон — как в игре: если скан несёт «землю», она будет
// видна КАК СЕРОЕ ПЯТНО НА ЗЕЛЁНОМ (ровно как на скрине юзера!)
const lawn = new THREE.Mesh(new THREE.BoxGeometry(80, 1, 80), new THREE.MeshStandardMaterial({ color: 0x7a8a5f, roughness: 1 }))
lawn.position.y = -0.5; lawn.receiveShadow = true
scene.add(lawn)
const cam = new THREE.PerspectiveCamera(50, 900/640, 0.1, 500)

const res = { shots: {} }
const FILES = ['wreck_pair_stack', 'wreck_sedan_flat', 'wreck_hatch_rusted', 'wreck_sedan_burnt', 'wreck_sedan_crushed']
try {
  for (const key of FILES) {
    const g = await loader.parseAsync(await (await fetch('/models/wrecks/'+key+'.glb')).arrayBuffer(), '')
    const root = g.scene
    root.updateMatrixWorld(true)
    // v224: ВЫРЕЗ ЗЕМЛИ (код из wrecks3d) — до нормализации
    {
      const bb0 = new THREE.Box3().setFromObject(root)
      const H0 = Math.max(0.01, bb0.max.y - bb0.min.y)
      const yCut = bb0.min.y + 0.18 * H0
      root.traverse(o => {
        if (!o.isMesh) return
        const geo = o.geometry
        const pos = geo.attributes.position
        if (!geo.attributes.normal) geo.computeVertexNormals()
        const nor = geo.attributes.normal
        const idx = geo.index
        const triCount = idx ? idx.count / 3 : pos.count / 3
        if (triCount < 10) return
        const keep = []
        let cut = 0
        for (let t = 0; t < triCount; t++) {
          const i0 = idx ? idx.getX(t*3) : t*3
          const i1 = idx ? idx.getX(t*3+1) : t*3+1
          const i2 = idx ? idx.getX(t*3+2) : t*3+2
          const cy = (pos.getY(i0)+pos.getY(i1)+pos.getY(i2))/3
          const ny = (nor.getY(i0)+nor.getY(i1)+nor.getY(i2))/3
          if (cy < yCut && Math.abs(ny) > 0.75) cut++
          else keep.push(i0, i1, i2)
        }
        if (cut > 0 && keep.length >= 30) {
          geo.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1))
          res[key] = res[key] || {}
          res[key].earthCut = (100*cut/triCount).toFixed(1) + '% трис'
        }
      })
    }
    // нормализация как в игре (v223: по длине 4.2-6м)
    const bb = new THREE.Box3().setFromObject(root)
    const s = bb.getSize(new THREE.Vector3())
    const k = 5.0 / Math.max(s.x, s.z)
    const c = bb.getCenter(new THREE.Vector3())
    root.scale.setScalar(k)
    root.position.set(-c.x * k, -bb.min.y * k, -c.z * k)
    root.updateMatrixWorld(true)
    scene.add(root)
    // гистограмма Y мировых вершин: земля = всплеск у 0
    let hist = new Array(20).fill(0)
    let total = 0
    root.traverse(o => {
      if (!o.isMesh || !o.geometry.attributes.position) return
      const pos = o.geometry.attributes.position
      const v = new THREE.Vector3()
      const mw = o.matrixWorld
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mw)
        const bin = Math.min(19, Math.max(0, Math.floor(v.y / 2.5 * 20)))
        hist[bin]++; total++
      }
    })
    // камера: сбоку-сверху
    const bb2 = new THREE.Box3().setFromObject(root)
    const sz = bb2.getSize(new THREE.Vector3())
    const ctr = bb2.getCenter(new THREE.Vector3())
    cam.position.set(ctr.x + sz.x * 1.4, sz.y * 1.6 + 2, ctr.z + sz.z * 1.4)
    cam.lookAt(ctr.x, sz.y * 0.3, ctr.z)
    renderer.render(scene, cam)
    // v224: каждый рендер — ОТДЕЛЬНЫЙ файл (dataURL наружу, node пишет)
    res.shots[key] = renderer.domElement.toDataURL('image/jpeg', 0.72)
    // доля вершин в нижних 25 см (потенциальная «земля»)
    res[key] = {
      histBottom5: (100 * (hist[0]+hist[1]) / Math.max(1,total)).toFixed(1) + '%',
      hist: hist.map(h => Math.round(100*h/Math.max(1,total))),
    }
    scene.remove(root)
  }
} catch (e) { res.fatal = String(e && e.message || e) }
res.done = true
window.__RES = res
</script>`

const MAP = {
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
    const f = MAP[req.url.split('?')[0]]
    if (f) { res.setHeader('content-type', 'text/javascript'); return res.end(fs.readFileSync(f)) }
    const p = path.join('public', req.url.split('?')[0])
    if (fs.existsSync(p)) {
      const ext = path.extname(p).toLowerCase()
      res.setHeader('content-type', ext==='.wasm'?'application/wasm':ext==='.js'?'text/javascript':'model/gltf-binary')
      return res.end(fs.readFileSync(p))
    }
    res.statusCode = 404; res.end('nf')
  } catch (e) { res.statusCode=500; res.end(String(e)) }
}).listen(0, async () => {
  const port = srv.address().port
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 900, height: 640 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0,150)))
  page.on('requestfailed', req => errs.push('REQFAIL: ' + req.url().slice(-50)))
  await page.goto('http://localhost:' + port)
  for (let i = 0; i < 120; i++) {
    if (await page.evaluate(() => window.__RES?.done)) break
    await page.waitForTimeout(1000)
  }
  const r = await page.evaluate(() => window.__RES)
  // v224: сохранить каждый рендер отдельным JPEG в /tmp
  for (const [k, data] of Object.entries(r.shots || {})) {
    if (typeof data === 'string' && data.startsWith('data:image')) {
      fs.writeFileSync('/tmp/v224_' + k + '.jpg', Buffer.from(data.slice(23), 'base64'))
      console.log('saved /tmp/v224_' + k + '.jpg', fs.statSync('/tmp/v224_' + k + '.jpg').size, 'bytes')
      r.shots[k] = 'jpg'
    }
  }
  console.log(JSON.stringify({ ...r, shots: undefined }, null, 1))
  // скрин страницы целиком = все 5 рендеров
  await page.screenshot({ path: '/tmp/v224_renders.jpg', type: 'jpeg', quality: 70 })
  console.log('errors:', errs.length ? errs.slice(0,3) : 'нет')
  await browser.close(); srv.close()
})
