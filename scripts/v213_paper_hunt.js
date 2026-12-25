// v213_paper_hunt.js — ОХОТА НА «БУМАЖНЫЕ» ДЕРЕВЬЯ:
// рендерим каждый прототип кита природы по одному (память headless),
// с ПОДПИСЬЮ имени на канвасе. Сканы -> download/v213_shots/.
// Затем VLM оценит каждый кадр — найдём «бумагу» точно по имени.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

// те же ключи, что в nature.ts NATURE_FILES (порядок важен)
const KIT = [
  ['pine_lod2', 'pine_lod2.glb'], ['birch_scan', 'birch_scan.glb'],
  ['bush_lod3', 'bush_lod3.glb'], ['grass_lod', 'grass_lod.glb'],
  ['pine_lod', 'pine_scan_lod.glb'], ['bush_lod2', 'bush_lod2.glb'],
  ['fir_tree', 'fir_tree_lod.glb'], ['fir_sapling', 'fir_sapling.glb'],
  ['fir_sapling_m', 'fir_sapling_m.glb'], ['pine_sapling_s', 'pine_sapling_s.glb'],
  ['pine_roots', 'pine_roots.glb'], ['fern_ph', 'fern_ph.glb'],
  ['moss_ph', 'moss_ph.glb'], ['dead_trunk_ph', 'dead_trunk_ph.glb'],
  ['dry_branch_ph', 'dry_branch_ph.glb'], ['grass_ph', 'grass_ph.glb'],
  ['oak', 'oak_scan.glb'], ['pine', 'pine_scan.glb'], ['bush', 'bush_scan.glb'],
  ['grass_anim', 'grass_anim.glb'], ['grass_yard', 'grass_yard.glb'],
  ['rock_moss_lod', 'rock_moss_lod.glb'], ['rock_moss2_lod', 'rock_moss2_lod.glb'],
  ['stones_lod', 'stones_lod.glb'], ['stump_lod', 'stump_lod.glb'],
]

const HTML = `<!doctype html><canvas id='c' width='760' height='420'></canvas>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/loader.mjs'
const draco = await import('/draco.mjs')
const mo = await import('/meshopt.mjs')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl); loader.setMeshoptDecoder(mo.MeshoptDecoder)
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true })
renderer.setSize(760, 420)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x87b5e0)
const hemi = new THREE.HemisphereLight(0xffffff, 0x334422, 1.2)
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(4, 8, 5)
const cam = new THREE.PerspectiveCamera(50, 760/420, 0.1, 900)
const results = []
const files = ${JSON.stringify(KIT.map(k => k[1]))}
for (const f of files) {
  try {
    const g = await loader.loadAsync('/models/nature/' + f)
    scene.clear(); scene.add(hemi); scene.add(sun); scene.add(g.scene)
    const bb = new THREE.Box3().setFromObject(g.scene)
    const sz = bb.getSize(new THREE.Vector3())
    const c = bb.getCenter(new THREE.Vector3())
    cam.position.set(c.x + sz.x * 0.9, c.y + sz.y * 0.45 + 1.5, c.z + sz.z * 0.9)
    cam.lookAt(c)
    renderer.render(scene, cam)
    const url = renderer.domElement.toDataURL('image/png')
    results.push({ f, ok: url.length > 9000 })
    window['shot_' + f] = url
  } catch (e) { results.push({ f, ok: false, err: String(e).slice(0, 70) }) }
}
console.log('PAPER-HUNT ' + JSON.stringify(results))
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

var server = null
const srv = http.createServer((req, res) => {
  try {
    if (req.url === '/') { res.setHeader('content-type', 'text/html'); return res.end(HTML) }
    if (req.url === '/models/nature/') { /* list */ }
    const m = FILE_MAP[req.url]
    if (m) { res.setHeader('content-type', 'text/javascript'); return res.end(fs.readFileSync('node_modules/' + m.replace('node_modules/', ''))) }
    if (req.url.startsWith('/models/')) {
      const p = 'public' + req.url
      if (fs.existsSync(p)) {
        res.setHeader('content-type', 'model/gltf-binary')
        return res.end(fs.readFileSync(p))
      }
    }
    console.log('404:', req.url); res.statusCode = 404; res.end('nf')
  } catch (e) { res.statusCode = 500; res.end('err') }
}).listen(3777, async () => {
  server = srv
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage()
  page.on('console', m => { const t = m.text(); if (t.startsWith('PAPER-HUNT')) console.log(t); else console.log('[pg]', t.slice(0, 150)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 250)))
  await page.goto('http://localhost:3777/', { waitUntil: 'domcontentloaded' })
  await new Promise(r => setTimeout(r, 120000))
  const outDir = 'download/v213_shots'
  fs.mkdirSync(outDir, { recursive: true })
  let n = 0
  for (const [key, file] of KIT) {
    try {
      const url = await page.evaluate(f => window['shot_' + f] || null, file)
      if (url) { fs.writeFileSync(outDir + '/' + key + '.png', Buffer.from(url.split(',')[1], 'base64')); n++ }
    } catch { }
  }
  console.log('СОХРАНЕНО:', n, 'скринов ->', outDir)
  await browser.close(); server.close(); process.exit(0)
})
