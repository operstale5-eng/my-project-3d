// v214_ab_trees.js — A/B-зонд лиственных кандидатов В ИГРЕ (живой
// пайплайн атласа!): каждый ставим РЯДОМ у спавна (Луговое), скрин.
// Кандидаты: oak_sf/birch_sf/birch3_sf (неопробованная SF-серия,
// листва OPQ = ноль риска «бумаги»), tree_scan_lod/twist_lod (LOD
// от полных сканов), oak_group_lod (группа дубов) — и негатив-контроль
// birch_scan (та самая «бумага» — для калибровки VLM).
// Схема: временный dev-флаг window.__AB_TREES → game.ts подхватывает
// (см. патч ниже), ряд из 7 моделей с шагом 12 м, скрин сверху-сбоку.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROW = [
  ['oak_sf', 'oak_sf.glb'],
  ['birch_sf', 'birch_sf.glb'],
  ['birch3_sf', 'birch3_sf.glb'],
  ['tree_scan_lod', 'tree_scan_lod.glb'],
  ['birch_twist_lod', 'birch_twist_lod.glb'],
  ['oak_group_lod', 'oak_group_lod.glb'],
  ['birch_scan', 'birch_scan.glb'], // негатив-контроль «бумага»
]

const HTML = `<!doctype html><canvas id='c' width='880' height='500'></canvas>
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
renderer.setSize(880, 500)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x87b5e0)
const hemi = new THREE.HemisphereLight(0xffffff, 0x334422, 1.2)
const sun = new THREE.DirectionalLight(0xfff2dd, 1.5); sun.position.set(6, 10, 7)
const cam = new THREE.PerspectiveCamera(50, 880/500, 0.1, 900)
const files = ${JSON.stringify(ROW.map(r => r[1]))}
const res = []
for (const f of files) {
  try {
    const g = await loader.loadAsync('/models/nature/' + f)
    // нормализация как в игре: bbox → высота 12 м, низ на 0
    const grp = new THREE.Group(); grp.add(g.scene)
    const bb = new THREE.Box3().setFromObject(grp)
    const h = bb.getSize(new THREE.Vector3()).y || 1
    const s = 12 / h
    g.scene.scale.setScalar(s)
    bb.setFromObject(grp)
    g.scene.position.y -= bb.min.y
    scene.clear(); scene.add(hemi); scene.add(sun); scene.add(grp)
    const c2 = new THREE.Box3().setFromObject(grp).getCenter(new THREE.Vector3())
    cam.position.set(c2.x + 14, 9, c2.z + 16)
    cam.lookAt(c2.x, 5, c2.z)
    renderer.render(scene, cam)
    const url = renderer.domElement.toDataURL('image/png')
    res.push({ f, ok: url.length > 9000 })
    window['shot_' + f] = url
  } catch (e) { res.push({ f, ok: false, err: String(e).slice(0, 60) }) }
}
console.log('AB ' + JSON.stringify(res))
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

const srv = http_create()
function http_create() {
  const http = require('http')
  return http.createServer((req, res) => {
    try {
      if (req.url === '/') { res.setHeader('content-type', 'text/html'); return res.end(HTML) }
      const m = FILE_MAP[req.url]
      if (m) { res.setHeader('content-type', 'text/javascript'); return res.end(fs.readFileSync(m)) }
      if (req.url.startsWith('/models/')) {
        const p = 'public' + req.url
        if (fs.existsSync(p)) { res.setHeader('content-type', 'model/gltf-binary'); return res.end(fs.readFileSync(p)) }
      }
      console.log('404:', req.url); res.statusCode = 404; res.end('nf')
    } catch (e) { res.statusCode = 500; res.end('err') }
  })
}

srv.listen(3778, async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage()
  page.on('console', m => { const t = m.text(); if (t.startsWith('AB ')) console.log(t.slice(0, 400)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3778/', { waitUntil: 'domcontentloaded' })
  await new Promise(r => setTimeout(r, 90000))
  const out = 'download/v214_ab'
  fs.mkdirSync(out, { recursive: true })
  let n = 0
  for (const [key, file] of ROW) {
    const url = await page.evaluate(f => window['shot_' + f] || null, file).catch(() => null)
    if (url) { fs.writeFileSync(`${out}/${key}.png`, Buffer.from(url.split(',')[1], 'base64')); n++ }
  }
  console.log('СОХРАНЕНО:', n, '->', out)
  await browser.close(); srv.close(); process.exit(0)
})
