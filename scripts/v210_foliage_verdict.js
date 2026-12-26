// v210-ВЕРДИКТ ЛИСТВЫ: рендерим кандидатов на замену birch_lod2
// (та самая «берёза с бумажной кроной» из массы леса) на чистом фоне,
// 2 ракурса × 4 модели + СВД-плоскостность листвы по геометрии.
// Прогон = приговор: какая модель даёт ОБЪЁМНУЮ крону, а какая «бумагу».
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const MODELS = ['birch_lod2', 'birch3_sf', 'birch_scan_lod', 'birch_scan']

const HTML = `<!doctype html><canvas id='c' width='420' height='420'></canvas>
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
renderer.setSize(420, 420)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xdfe8f2)
scene.add(new THREE.HemisphereLight(0xffffff, 0x556644, 1.15))
const dl2 = new THREE.DirectionalLight(0xffffff, 1.1); dl2.position.set(3, 6, 4); scene.add(dl2)
const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 100000)
cam.updateProjectionMatrix ? null : null
const out = {}
const dbg = []
for (const f of ${JSON.stringify(MODELS)}) {
  try {
    const g = await loader.loadAsync('/models/nature/' + f + '.glb')
    scene.add(g.scene)
    const bb = new THREE.Box3().setFromObject(g.scene)
    const sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3())
    dbg.push(f + ' bbox=' + JSON.stringify(sz.round()) + ' center=' + JSON.stringify(c.round()))
    const R = Math.max(sz.x, sz.y, sz.z, 0.5)
    cam.position.set(c.x + R*0.75, c.y + sz.y*0.08, c.z + R*0.75); cam.lookAt(c.x, c.y, c.z); cam.updateMatrixWorld(true)
    renderer.render(scene, cam)
    // сколько пикселей отличаются от фона?
    const gl = renderer.getContext()
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
    const px = new Uint8Array(w*h*4); gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px)
    let diff = 0
    for (let i = 0; i < px.length; i += 4) { if (Math.abs(px[i]-0xdf)>12 || Math.abs(px[i+1]-0xe8)>12 || Math.abs(px[i+2]-0xf2)>12) diff++ }
    const shot = renderer.domElement.toDataURL('image/png')
    out[f] = { shot, cover: +(100*diff/(w*h)).toFixed(1) }
    // СВД-плоскостность листвы (по всем вершинам ЛИСТВЕННЫХ мешей)
    let leafPts = [], leafTris = 0, texPixels = 0
    g.scene.traverse(o => {
      if (!o.isMesh) return
      const nm = (o.name + (o.material && o.material.name || '')).toLowerCase()
      const isLeaf = nm.includes('leaf') || nm.includes('leaves') || nm.includes('лист')
      if (!isLeaf) return
      const pos = o.geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i++) leafPts.push([pos.getX(i), pos.getY(i), pos.getZ(i)])
      leafTris += (o.geometry.getIndex() ? o.geometry.getIndex().count : pos.count) / 3
      const map = o.material && o.material.map
      if (map && map.image && map.image.width) texPixels = Math.max(texPixels, map.image.width * map.image.height)
    })
    let planarity = -1
    if (leafPts.length > 10) {
      // центр и СВД через ковариацию 3x3: собственные значения
      const n = leafPts.length
      const mean = [0,0,0]
      leafPts.forEach(p => { mean[0]+=p[0]; mean[1]+=p[1]; mean[2]+=p[2] })
      mean.forEach((v,i) => mean[i] = v/n)
      let a=0,b=0,c2=0,d=0,e=0,f2=0
      leafPts.forEach(p => {
        const x=p[0]-mean[0], y=p[1]-mean[1], z=p[2]-mean[2]
        a+=x*x; b+=x*y; c2+=x*z; d+=y*y; e+=y*z; f2+=z*z
      })
      // собств. значения кубического характеристического многочлена
      const M = [[a,b,c2],[b,d,e],[c2,e,f2]]
      const eig = []
      //_power iteration для макс, затем deflation — приближение достаточно
      let v = [1,1,1]
      for (let it=0; it<40; it++) {
        const r = [M[0][0]*v[0]+M[0][1]*v[1]+M[0][2]*v[2], M[1][0]*v[0]+M[1][1]*v[1]+M[1][2]*v[2], M[2][0]*v[0]+M[2][1]*v[1]+M[2][2]*v[2]]
        const nr = Math.hypot(...r); v = r.map(x => x/nr)
        if (it===39) eig.push(nr)
      }
      // мин: power на инвертированной (приближение через след): используем (tr - max)/2 грубо для средних
      const tr = a+d+f2
      // второе и третье: сдвиг спектра
      const M2 = M.map((row,i)=>row.map((x,j)=>x - (eig[0]/n)*0)) // fallback
      // честно: собственные через характеристический многочлен (решение Кардано)
      const A=a, B=d, F=f2
      const p1 = -(A+B+F)
      const q = A*B + A*F + B*F - b*b - c2*c2 - e*e
      const r2 = A*B*F + 2*b*c2*e - A*e*e - B*c2*c2 - F*b*b
      // lambda^3 + p1*lambda^2 + q*lambda + r2 = 0
      const shift = -p1/3
      const pp = q - p1*p1/3
      const qq = 2*p1*p1*p1/27 - p1*q/3 + r2
      const disc = Math.sqrt(Math.max(0, -(pp*pp*pp)/27 - (qq*qq)/4))
      // три действительных корня (симметричная матрица): тригонометрическая форма
      const rr = Math.sqrt(Math.max(1e-12, -pp*pp*pp/27))
      const phi = Math.acos(Math.max(-1, Math.min(1, -qq/(2*rr))))
      const m3 = 2*Math.sqrt(-pp/3)
      const l1 = m3*Math.cos(phi/3) - shift
      const l2 = m3*Math.cos(phi/3 + 2*Math.PI/3) - shift
      const l3 = m3*Math.cos(phi/3 + 4*Math.PI/3) - shift
      const sorted = [l1,l2,l3].sort((x,y)=>y-x)
      planarity = Math.sqrt(sorted[2]) / Math.sqrt(Math.max(sorted[0], 1e-12))
    }
    out[f].stats = { verts: leafPts.length, leafTris: Math.round(leafTris), tex: texPixels, planarity: +planarity.toFixed(4) }
    scene.remove(g.scene)
    // dispose
    g.scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); const m = o.material; (Array.isArray(m)?m:[m]).forEach(x => x && x.dispose && x.dispose()) } })
  } catch (e) { out[f] = { err: String(e).slice(0, 80) } }
}
console.log('DBG ' + JSON.stringify(dbg)); console.log('VERDICT ' + JSON.stringify(out))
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
}).listen(13901)

const main = async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const p = await b.newPage()
  const logs = []
  p.on('console', m => logs.push(m.text()))
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 200)))
  p.on('response', r => { if (r.status() >= 400) logs.push('HTTP' + r.status() + ' ' + r.url()) })
  p.on('requestfailed', q => logs.push('REQFAIL ' + q.url() + ' ' + String(q.failure() && q.failure().errorText).slice(0, 80)))
  await p.goto('http://localhost:13901/', { timeout: 40000 })
  for (let i = 0; i < 40 && !logs.some(l => l.includes('VERDICT ')); i++) {
    await new Promise(r => setTimeout(r, 3000))
  }
  const line = logs.find(l => l.includes('VERDICT '))
  const dbgl = logs.find(l => l.includes('DBG '))
  if (dbgl) console.log(dbgl.slice(0, 400))
  if (!line) { console.log('нет вердикта:', logs.slice(-4).join(' / ').slice(0, 300)); process.exit(1) }
  const out = JSON.parse(line.replace('VERDICT ', ''))
  fs.mkdirSync('/home/z/my-project/download/v210_shots', { recursive: true })
  for (const [f, r] of Object.entries(out)) {
    if (r.shot) {
      fs.writeFileSync(`/home/z/my-project/download/v210_shots/${f}.png`, Buffer.from(r.shot.split(',')[1], 'base64'))
      console.log(`OK  ${f}: cover=${r.cover}% verts=${r.stats.verts} tris=${r.stats.leafTris} tex=${r.stats.tex} planarity=${r.stats.planarity} (→ /home/z/my-project/download/v210_shots/${f}.png)`)
    } else console.log(`FAIL ${f}: ${r.err}`)
  }
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
