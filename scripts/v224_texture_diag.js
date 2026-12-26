// v224 ДИАГНОСТИКА «СЕРОЕ ПЯТНО»: гипотеза — фотограмметрия wreck-сканов
// захватила ЗЕМЛЮ под машинами (плоский серый слой внизу bbox).
// На скрине юзера: куча кузовов на «бетонной платформе» + серое пятно
// с рваными краями слева = этот слой на нашем газоне.
// Замер по каждому скану: доля треугольников в нижних 15% высоты,
// из них горизонтальных (|ny|>0.7) — «земля» против «колёс/кузова».
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')
const path = require('path')

const HTML = `<!doctype html><canvas id='c' width='640' height='480'></canvas>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
console.log('MOD: start')
import * as THREE from 'three'
console.log('MOD: three ok')
import { GLTFLoader } from '/loader.mjs'
console.log('MOD: loader ok')
const draco = await import('/draco.mjs')
console.log('MOD: draco ok')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl)
const res = { log: [] }
const FILES = ['wreck_sedan_burnt','wreck_hatch_rusted','wreck_sedan_flat','wreck_pair_stack','wreck_sedan_crushed']
try {
for (const key of FILES) {
  res.log.push('start ' + key)
  const g = await loader.parseAsync(await (await fetch('/models/wrecks/'+key+'.glb')).arrayBuffer(), '')
  g.scene.updateMatrixWorld(true)
  const geos = []
  g.scene.traverse(o => {
    if (!o.isMesh) return
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld)
    if (geo.attributes.position && geo.attributes.position.count > 50) geos.push(geo)
  })
  const bb = new THREE.Box3()
  for (const gg of geos) { gg.computeBoundingBox(); bb.union(gg.boundingBox) }
  const H = bb.max.y - bb.min.y
  const yCut = bb.min.y + 0.15 * H
  let triTotal = 0, triBottom = 0, triBottomHoriz = 0
  for (const gg of geos) {
    if (!gg.attributes.normal) gg.computeVertexNormals()
    const pos = gg.attributes.position, nor = gg.attributes.normal
    const idx = gg.index
    const n = idx ? idx.count / 3 : pos.count / 3
    for (let t = 0; t < n; t++) {
      const i0 = idx ? idx.getX(t*3) : t*3
      const i1 = idx ? idx.getX(t*3+1) : t*3+1
      const i2 = idx ? idx.getX(t*3+2) : t*3+2
      const cy = (pos.getY(i0)+pos.getY(i1)+pos.getY(i2))/3
      const ny = (nor.getY(i0)+nor.getY(i1)+nor.getY(i2))/3
      triTotal++
      if (cy < yCut) {
        triBottom++
        if (Math.abs(ny) > 0.7) triBottomHoriz++
      }
    }
  }
  res[key] = {
    H: +H.toFixed(1),
    triTotal,
    bottom15: +(100*triBottom/Math.max(1,triTotal)).toFixed(1) + '%',
    bottomHoriz: +(100*triBottomHoriz/Math.max(1,triBottom)).toFixed(1) + '% от нижних',
    verdict: (triBottomHoriz / Math.max(1,triBottom)) > 0.5 ? 'ЕСТЬ ЗЕМЛЯ-СЛОЙ' : 'чисто',
  }
}
} catch (e) { res.fatal = String(e && e.message || e); res.logS = res.log.join('|') }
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
  const browser = await chromium.launch({ args: ['--no-sandbox'] })
  const page = await browser.newPage()
  const errs = []
  const cons = []
  page.on('pageerror', e => errs.push(String(e).slice(0,150)))
  page.on('console', m => cons.push(m.text().slice(0,120)))
  page.on('requestfailed', req => errs.push('REQFAIL: ' + req.url().slice(-50)))
  await page.goto('http://localhost:' + port)
  for (let i = 0; i < 90; i++) {
    if (await page.evaluate(() => !!window.__RES)) break
    await page.waitForTimeout(1000)
  }
  console.log('CONSOLE:', cons.slice(0, 10))
  console.log(JSON.stringify(await page.evaluate(() => window.__RES), null, 1))
  console.log('errors:', errs.length ? errs.slice(0,3) : 'нет')
  await browser.close(); srv.close()
})
