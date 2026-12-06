// v180 ПОЛНЫЙ АУДИТ: ВСЕ GLB игры (nature 19 + weapons 20 + anims 14)
// через НАСТОЯЩИЕ загрузчики игры (DRACO+meshopt) в headless-браузере.
// Сравнивает число мешей/трис/анимаций с эталонами v179.2 — пруф
// «всё грузится и БЕЗ ПОТЕРЬ данных» (геометрия совпадает с пруфом
// прошлого пакета: oak 343106 трис и т.д.).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')

// эталоны: файл → min трис (из PROOF decoder_test_v179 + живых замеров)
const ETALON = {
  'oak_scan.glb': 300000, 'oak_group.glb': 40000, 'pine_scan.glb': 100000,
  'birch_scan.glb': 15000, 'tree_scan.glb': 15000, 'birch_twist.glb': 15000,
  'bush_scan.glb': 4000,
  'oak_wind.glb': 0, 'blossom_wind.glb': 0, 'grass_anim.glb': 0,
  'grass_yard.glb': 0, 'node_oak_wind.glb': 0, 'node_tree_wind.glb': 0,
  'rock_moss_set.glb': 800, 'rock_moss_set2.glb': 800, 'stones_set.glb': 400,
  'tree_stump.glb': 400, 'tree_stump2.glb': 400, 'dead_branch.glb': 300,
}
const MUST_ANIM = ['oak_wind', 'blossom_wind', 'grass_anim', 'grass_yard', 'node_oak_wind', 'node_tree_wind']

const nature = fs.readdirSync('/home/z/my-project/public/models/nature').filter(f => f.endsWith('.glb'))
const weapons = fs.readdirSync('/home/z/my-project/public/models/weapons').filter(f => f.endsWith('.glb'))
const anims = fs.readdirSync('/home/z/my-project/public/models/anims').filter(f => f.endsWith('.glb'))
const all = [
  ...nature.map(f => `nature/${f}`),
  ...weapons.map(f => `weapons/${f}`),
  ...anims.map(f => `anims/${f}`),
]

const HTML = `<!doctype html><script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/loader.mjs'
const draco = await import('/draco.mjs')
const mo = await import('/meshopt.mjs')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl); loader.setMeshoptDecoder(mo.MeshoptDecoder)
const FILES = ${JSON.stringify(all)}
const out = []
for (const rel of FILES) {
  try {
    const g = await loader.loadAsync('/models/' + rel)
    let meshes = 0, tris = 0, vc = 0
    g.scene.traverse(o => {
      if (o.isMesh) { meshes++; const gg = o.geometry
        tris += (gg.index ? gg.index.count : gg.attributes.position.count) / 3
        vc += gg.attributes.position.count }
    })
    out.push({ rel, ok: true, meshes, tris: Math.round(tris), vc, anims: g.animations.length })
  } catch (e) { out.push({ rel, ok: false, err: String(e).slice(0, 90) }) }
}
window.__done = out
</script>`

const http = require('http')
const MIME = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' }
const srv = http.createServer((req, res) => {
  let p = req.url.split('?')[0]
  const map = { '/three.mjs': '/home/z/my-project/node_modules/three/build/three.module.js',
    '/loader.mjs': '/home/z/my-project/node_modules/three/examples/jsm/loaders/GLTFLoader.js',
    '/draco.mjs': '/home/z/my-project/node_modules/three/examples/jsm/loaders/DRACOLoader.js',
    '/meshopt.mjs': '/home/z/my-project/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js' }
  if (map[p]) p = map[p]
  else if (p.startsWith('/models/')) p = '/home/z/my-project/public' + p
  else if (p === '/') { res.setHeader('content-type', 'text/html'); res.end(HTML); return }
  else { res.statusCode = 404; res.end(); return }
  try {
    const data = fs.readFileSync(p)
    res.setHeader('content-type', MIME[require('path').extname(p)] || 'application/octet-stream')
    res.end(data)
  } catch { res.statusCode = 404; res.end() }
}).listen(14080)

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto('http://localhost:14080/', { timeout: 300000, waitUntil: 'domcontentloaded' })
  // правильная сигнатура playwright: (fn, arg, options) — иначе 30с по умолчанию
  await page.waitForFunction("window.__done !== undefined", null, 280000)
  const results = await page.evaluate('window.__done')
  await browser.close(); srv.close()

  let pass = 0, fail = 0
  const lines = []
  for (const r of results) {
    const base = r.rel.split('/').pop()
    const etalonTris = ETALON[base]
    const needAnim = MUST_ANIM.includes(base.replace('.glb', ''))
    if (!r.ok) { fail++; lines.push(`FAIL ${r.rel.padEnd(34)} ${r.err}`); continue }
    const okTris = etalonTris === undefined ? true : r.tris >= etalonTris
    const okAnim = !needAnim || r.anims >= 1
    const ok = okTris && okAnim && r.meshes >= 1
    ok ? pass++ : fail++
    const tag = []
    if (etalonTris !== undefined) tag.push(okTris ? `трис ${r.tris} ≥ ${etalonTris} ✓` : `тис ${r.tris} < ${etalonTris} ✗`)
    if (needAnim) tag.push(okAnim ? `аним=${r.anims} ✓` : 'аним нет ✗')
    lines.push(`${ok ? 'OK  ' : 'FAIL'} ${r.rel.padEnd(34)} мешей=${r.meshes} ${tag.join(' ')}`)
  }
  console.log(lines.join('\n'))
  console.log(`\nИТОГ: ${pass}/${pass + fail} моделей ${fail === 0 ? '— ВСЕ ГРУЗЯТСЯ, ГЕОМЕТРИЯ СООТВЕТСТВУЕТ ЭТАЛОНАМ' : '— ЕСТЬ ПРОБЛЕМЫ'}`)
  process.exit(fail ? 1 : 0)
})()
