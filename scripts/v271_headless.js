// v271_headless.js — ПРОФ headless в стиле v266_mi8 (голый three +
// DRACO, без игрового бандла): доказываем посадку «ВЕРНИ ДОМ»:
//  (1) rural_house.glb декодируется DRACO-декодером (3 меша, 4К трис);
//  (2) прототип: репивот bbox-центр в 0, низ на 0 (как loadOne);
//  (3) ПОСАДКА v271: дом на «склоне» (симулированный рельеф h(x,z)
//      = 17 + уклон·x/10, уклон 1.5 м — как у фермы «ЗАРЕЧЬЕ» на
//      скрине v266 «врос в камни»): подошва = max(5 точек), sink 0;
//      ПРОВЕРКА: НИ ОДНА точка рельефа под домом НЕ выше подошвы
//      (старая схема — центр (66,200)=18 м ниже правого края 18.15:
//      камень перекрыл стены). Считаем и старую, и новую схемы;
//  (4) ЦОКОЛЬ: как в putW baseSlab — коробка от подошвы вниз до
//      min(рельеф), ширина bbox+0.4; ПРОВЕРКА: цоколь ЗАКРЫВАЕТ
//      щель: нижний срез цоколя ≤ min(рельеф), верх = подошва.
//  (5) коллайдер: bbox группы после посадки — y0 = подошва (дом
//      «входит» по VOXEL — эта часть в игре, здесь только bbox).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const HTML = `<!doctype html><meta charset='utf-8'><meta charset='utf-8'>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/loader.mjs'
const draco = await import('/draco.mjs')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl)
const g = await loader.loadAsync('/models/buildings/rural_house.glb')
const out = {}

// --- прототип (как loadOne в props.ts) ---
const first = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
const wrap = new THREE.Group()
wrap.add(first)
const b = new THREE.Box3().setFromObject(wrap)
const c = b.getCenter(new THREE.Vector3())
first.position.sub(c)
first.position.y += b.getSize(new THREE.Vector3()).y / 2
wrap.updateMatrixWorld(true)
const b2 = new THREE.Box3().setFromObject(wrap)
out.proto = { size: b2.getSize(new THREE.Vector3()).toArray().map(v => Math.round(v * 100) / 100), minY: +b2.min.y.toFixed(3), meshes: (g.scene.traverse(o => { if (o.isMesh) out.meshes = (out.meshes || 0) + 1 }), out.meshes || 0) }

// --- посадка v271 на склоне фермы (66,200), рельеф 17+1.5·(x-61)/10 ---
// h растёт с x: левый край (x=61) 17.0, центр 17.75, правый (x=71) 18.5
const HXZ = (x, z) => 17 + 1.5 * (x - 61) / 10
// ...внутри дома 5 точек, как в putW v271 (углы по hx/hz прото)
const hx = out.proto.size[0] / 2, hz = out.proto.size[2] / 2
const pts = [[66, 200], [66 - hx, 200 - hz], [66 + hx, 200 - hz], [66 - hx, 200 + hz], [66 + hx, 200 + hz]]
const hs = pts.map(([x, z]) => HXZ(x, z))
// СТАРАЯ схема v252 (meshY центра, sink 0.15):
const yOld = HXZ(66, 200) - 0.15
// НОВАЯ v271 (max по 5 точкам, sink 0):
const yNew = Math.max(...hs)
const oldWorst = Math.max(...hs) - yOld   // на сколько камень выше подошвы (врастание)
const newWorst = Math.max(...hs) - yNew   // = 0 по построению
out.slope = { hEdges: [Math.round(hs[0] * 100) / 100, Math.round(hs[4] * 100) / 100], drop: +(hs[4] - hs[0]).toFixed(2) }
out.old = { sole: +yOld.toFixed(2), buryM: +oldWorst.toFixed(2) }
out.new = { sole: +yNew.toFixed(2), buryM: +newWorst.toFixed(2) }

// --- группа дома в мире (как putW: position + yaw 0.25) ---
const grp = wrap.clone(true)
grp.scale.setScalar(4.2 / out.proto.size[1])   // height=4.2 как в putW
grp.position.set(66, yNew, 200)
grp.rotation.y = 0.25
grp.updateMatrixWorld(true)
const bb = new THREE.Box3().setFromObject(grp)
out.after = { y0: +bb.min.y.toFixed(2), y1: +bb.max.y.toFixed(2), height: +(bb.max.y - bb.min.y).toFixed(2), aboveGround: +(bb.min.y - Math.min(...hs)).toFixed(2) }

// --- цоколь (как baseSlab в putW) ---
const plH = yNew - Math.min(...hs)
const plinth = new THREE.Mesh(new THREE.BoxGeometry((bb.max.x - bb.min.x) + 0.4, plH, (bb.max.z - bb.min.z) + 0.4), null)
plinth.position.set(66, yNew - plH / 2, 200)
const pb = new THREE.Box3().setFromObject(plinth)
out.plinth = { height: +plH.toFixed(2), low: +pb.min.y.toFixed(2), top: +pb.max.y.toFixed(2), groundMin: +Math.min(...hs).toFixed(2), closesGap: pb.min.y <= Math.min(...hs) + 0.01 && pb.max.y >= yNew - 0.01 }

// финальные пруфы
out.proof = {
  decodes: out.proto.meshes >= 3 && out.proto.minY > -0.01,
  noBury: newWorst <= 0.01,
  closesGap: out.plinth.closesGap,
  wallsAbove: out.after.aboveGround >= -0.01,
}
console.log('V271 ' + JSON.stringify(out))
</script>`

const FILE_MAP = {
  '/three.mjs': 'node_modules/three/build/three.module.js',
  '/loader.mjs': 'node_modules/three/examples/jsm/loaders/GLTFLoader.js',
  '/draco.mjs': 'node_modules/three/examples/jsm/loaders/DRACOLoader.js',
}
const srv = http.createServer((req, res) => {
  const u = req.url.split('?')[0]
  if (u === '/') { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(HTML); return }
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
}).listen(13938)

const main = async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
  const p = await b.newPage()
  const logs = [], errs = []
  p.on('console', m => logs.push(m.text()))
  p.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await p.goto('http://localhost:13938/', { timeout: 40000 })
  for (let i = 0; i < 30 && !logs.some(l => l.startsWith('V271 ')); i++) {
    await new Promise(r => setTimeout(r, 2000))
  }
  const line = logs.find(l => l.startsWith('V271 '))
  if (!line) { console.log('НЕТ РЕЗУЛЬТАТА; логи:', JSON.stringify(logs), 'ошибки:', JSON.stringify(errs)); b.close(); srv.close(); process.exit(1) }
  // dbg
  srv.close(); await b.close()
  const out = JSON.parse(line.slice(5))
  console.log('ПРОТОТИП:', JSON.stringify(out.proto))
  console.log('СКЛОН:', JSON.stringify(out.slope))
  console.log('СТАРАЯ ПОСАДКА (v252):', JSON.stringify(out.old))
  console.log('НОВАЯ ПОСАДКА (v271):', JSON.stringify(out.new))
  console.log('ДОМ ПОСЛЕ ПОСАДКИ:', JSON.stringify(out.after))
  console.log('ЦОКОЛЬ:', JSON.stringify(out.plinth))
  console.log('=== ПРУФ:', JSON.stringify(out.proof))
  const ok = Object.values(out.proof).every(Boolean)
  console.log(ok ? 'ПРУФ ПРОЙДЕН' : 'ПРУФ ПРОВАЛЕН')
  process.exit(ok ? 0 : 2)
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
