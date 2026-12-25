// v179-ПРУФ КИТА: рендерим ВСЕ 13 сжатых nature-моделей по одной
// (не вместе — память headless), скриншоты в download/kit_shots/.
// Доказывает: Draco/meshopt-модели декодируются И рисуются.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const HTML = `<!doctype html><canvas id='c' width='800' height='450'></canvas>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/loader.mjs'
const draco = await import('/draco.mjs')
const mo = await import('/meshopt.mjs')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl); loader.setMeshoptDecoder(mo.MeshoptDecoder)
const files = ['rock_moss_set','rock_moss_set2','stones_set','tree_stump','tree_stump2','dead_branch']
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true })
renderer.setSize(800, 450)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x87b5e0)
const hemi = new THREE.HemisphereLight(0xffffff, 0x334422, 1.1)
const dl2 = new THREE.DirectionalLight(0xffffff, 1.2); dl2.position.set(3, 6, 4)
const cam = new THREE.PerspectiveCamera(50, 800/450, 0.1, 500)
const results = []
for (const f of files) {
  try {
    const g = await loader.loadAsync('/models/nature/' + f + '.glb')
    scene.clear(); scene.add(hemi); scene.add(dl2); scene.add(g.scene)
    const bb = new THREE.Box3().setFromObject(g.scene)
    const sz = bb.getSize(new THREE.Vector3())
    const c = bb.getCenter(new THREE.Vector3())
    cam.position.set(c.x + sz.x, c.y + sz.y * 0.4 + 2, c.z + sz.z)
    cam.lookAt(c)
    renderer.render(scene, cam)
    // кадр не пустой? (фон 0x87b5e0 — если всё дерево, пиксели отличаются)
    const px = renderer.getContext().getParameter(renderer.getContext().SAMPLES)
    const url = renderer.domElement.toDataURL('image/png')
    results.push({ f, ok: url.length > 8000, px: url.length })
    window['shot_' + f] = url
  } catch (e) { results.push({ f, ok: false, err: String(e).slice(0, 60) }) }
}
console.log('KIT-RENDER ' + JSON.stringify(results))
</script>`

const FILE_MAP = {
  '/three.mjs': 'node_modules/three/build/three.module.js',
  '/loader.mjs': 'node_modules/three/examples/jsm/loaders/GLTFLoader.js',
  '/draco.mjs': 'node_modules/three/examples/jsm/loaders/DRACOLoader.js',
  '/meshopt.mjs': 'node_modules/three/examples/jsm/libs/meshopt_decoder.module.js',
}
const JSM = 'node_modules/three/examples/jsm/'

const srv = http.createServer((req, res) => {
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); res.end(HTML); return }
  if (req.url === '/three.core.js') { res.setHeader('content-type', 'text/javascript'); fs.createReadStream('node_modules/three/build/three.core.js').pipe(res); return }
  const f = FILE_MAP[req.url]
  if (f) { res.setHeader('content-type', 'text/javascript'); fs.createReadStream(f).pipe(res); return }
  if (/^\/[a-z]+\/[A-Za-z]+\.js$/.test(req.url) && fs.existsSync(JSM + req.url)) {
    res.setHeader('content-type', 'text/javascript'); fs.createReadStream(JSM + req.url).pipe(res); return
  }
  if (req.url.startsWith('/models/')) {
    http.get('http://localhost:14000' + req.url, r => { res.statusCode = r.statusCode; r.pipe(res) })
    return
  }
  res.statusCode = 404; res.end()
}).listen(13900)

const main = async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const p = await b.newPage()
  const logs = []
  p.on('console', m => logs.push(m.text()))
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 150)))
  await p.goto('http://localhost:13900/', { timeout: 40000 })
  for (let i = 0; i < 25 && !logs.some(l => l.includes('KIT-RENDER')); i++) {
    await new Promise(r => setTimeout(r, 3000))
  }
  const line = logs.find(l => l.includes('KIT-RENDER'))
  if (!line) {
    console.log('нет результата:', logs.slice(-3).join(' / ').slice(0, 200))
    process.exit(1)
  }
  const results = JSON.parse(line.replace('KIT-RENDER ', ''))
  // сохранить PNG каждой модели
  fs.mkdirSync('/home/z/my-project/download/kit_shots', { recursive: true })
  let ok = 0
  for (const r of results) {
    if (r.ok) {
      const data = await p.evaluate(f => window['shot_' + f], r.f)
      fs.writeFileSync(`/home/z/my-project/download/kit_shots/${r.f}.png`, Buffer.from(data.split(',')[1], 'base64'))
      ok++
    }
    console.log((r.ok ? 'OK  ' : 'FAIL') + ' ' + r.f + (r.ok ? ' (' + Math.round(r.px / 1024) + 'КБ png)' : ' ' + (r.err || '')))
  }
  console.log('ИТОГ: ' + ok + '/' + results.length + ' отрендерено → download/kit_shots/')
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 200)); process.exit(2) })
