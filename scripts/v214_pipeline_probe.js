// v214_pipeline_probe.js — пруф АТЛАС-ПАЙПЛАЙНА для birch3_sf:
// точный путь игры (nature.ts): shelf-упаковка 2 текстур в атлас
// 2048 → [v214: квантование альфы BLEND-листвы] → ремап UV в клетки
// → ОДИН материал (map=атлас, alphaTest 0.4, DoubleSide, vertexColors)
// → рендер ВБЛИЗИ и ВДАЛИ (мип-уровни — где жила «бумага»).
// Контроль: тот же атлас БЕЗ квантования — ожидаем «бумагу» вдали.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const HTML = `<!doctype html><canvas id='c' width='760' height='430'></canvas>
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
renderer.setSize(760, 430)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x87b5e0)
const hemi = new THREE.HemisphereLight(0xffffff, 0x334422, 1.2)
const sun = new THREE.DirectionalLight(0xfff2dd, 1.5); sun.position.set(6, 10, 7)
const cam = new THREE.PerspectiveCamera(50, 760/430, 0.1, 2000)

// ==== АТЛАС-ПАЙПЛАЙН (копия nature.ts packShelf + v214-квантование) ====
function packShelfQuant(texList, atlasSize, quant) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = atlasSize
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.clearRect(0, 0, atlasSize, atlasSize)
  const items = texList.map((tex, i) => {
    const im = tex.image
    let w = Math.min(im?.width ?? 256, atlasSize), h = Math.min(im?.height ?? 256, atlasSize)
    return { tex, i, w, h }
  }).sort((a, b) => b.h - a.h)
  const rect = []
  let x = 0, y = 0, shelfH = 0
  for (const it of items) {
    if (x + it.w > atlasSize) { x = 0; y += shelfH; shelfH = 0 }
    let w = it.w, h = it.h
    if (y + h > atlasSize) { const k = (atlasSize - y) / h; h = atlasSize - y; w = Math.max(8, Math.round(w * k)) }
    if (w < 8 || h < 8) { w = 8; h = 8 }
    rect[it.i] = { x, y, w, h }
    // хост-цвет
    try {
      const mc = document.createElement('canvas'); mc.width = mc.height = 8
      const mg = mc.getContext('2d'); mg.drawImage(it.tex.image, 0, 0, 8, 8)
      const d = mg.getImageData(0, 0, 8, 8).data
      let r=0,g=0,b=0,w2=0
      for (let k=0;k<d.length;k+=4){const a=d[k+3]/255;r+=d[k]*a;g+=d[k+1]*a;b+=d[k+2]*a;w2+=a}
      if (w2>0.5){ctx.fillStyle='rgb('+Math.round(r/w2)+','+Math.round(g/w2)+','+Math.round(b/w2)+')';ctx.fillRect(x,y,w,h)}
    } catch {}
    try { ctx.drawImage(it.tex.image, x, y, w, h) } catch {}
    // v214 КВАНТОВАНИЕ АЛЬФЫ (полупрозрачные текстуры)
    if (quant && it.tex.userData?.blend) {
      try {
        const d = ctx.getImageData(x, y, w, h), a = d.data
        let hits = 0
        for (let k = 3; k < a.length; k += 4) {
          if (a[k] < 128) { if (a[k] !== 0) { a[k] = 0; hits++ } }
          else if (a[k] !== 255) { a[k] = 255; hits++ }
        }
        if (hits > 0) { d.data.set(a); ctx.putImageData(d, x, y) }
        window.__quantHits = (window.__quantHits || 0) + hits
      } catch {}
    }
    x += w; if (h > shelfH) shelfH = h
  }
  return { canvas, rect }
}

async function buildTree(quant) {
  const g = await loader.loadAsync('/models/nature/birch3_sf.glb')
  const root = g.scene
  root.updateMatrixWorld(true)
  const meshes = []
  root.traverse(o => { const m = o; if (m.isMesh && m.geometry?.attributes?.position) meshes.push(m) })
  // текстуры по материалам; blend-признак на userData
  const texList = [], cellFor = new Map(), blendSet = new Set()
  for (const m of meshes) {
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mat of mats) {
      const std = mat
      if (std.map && !cellFor.has(std.map)) {
        cellFor.set(std.map, texList.length)
        texList.push(std.map)
        std.map.userData = std.map.userData || {}
        if (std.transparent) { std.map.userData.blend = true; blendSet.add(std.map) }
      }
    }
  }
  const useSize = 2048
  const base = packShelfQuant(texList, useSize, quant)
  const rect = base.rect
  const atlasTex = new THREE.CanvasTexture(base.canvas)
  atlasTex.colorSpace = THREE.SRGBColorSpace
  atlasTex.anisotropy = 8
  // геометрия: матрицы + UV-ремап в клетки + vertexColors
  const geos = []
  for (const m of meshes) {
    const std = (Array.isArray(m.material) ? m.material[0] : m.material)
    const geo = m.geometry.clone()
    geo.applyMatrix4(m.matrixWorld)
    const n = geo.attributes.position.count
    if (!geo.index) geo.setIndex(Array.from({length:n},(_,i)=>i))
    if (!geo.attributes.normal) geo.computeVertexNormals()
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n*2),2))
    const k = cellFor.get(std.map)
    const rc = rect[k]
    const u = geo.attributes.uv.array
    for (let i = 0; i < n; i++) {
      let uu = u[i*2] % 1; if (uu < 0) uu += 1
      let vv = u[i*2+1] % 1; if (vv < 0) vv += 1
      u[i*2] = (rc.x + 0.5 + uu * (rc.w - 1)) / useSize
      u[i*2+1] = 1 - (rc.y + 0.5 + (1 - vv) * (rc.h - 1)) / useSize
    }
    geo.attributes.uv.needsUpdate = true
    const arr = new Float32Array(n*3)
    for (let i = 0; i < n; i++) { arr[i*3]=1; arr[i*3+1]=1; arr[i*3+2]=1 }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    for (const key of Object.keys(geo.attributes)) {
      if (key!=='position'&&key!=='normal'&&key!=='uv'&&key!=='color') geo.deleteAttribute(key)
    }
    geo.clearGroups()
    geos.push(geo)
  }
  const merged = geos.length === 1 ? geos[0] : (await import('/utils/BufferGeometryUtils.js')).mergeGeometries(geos, false)
  const mat = new THREE.MeshStandardMaterial({
    map: atlasTex, vertexColors: true, roughness: 0.9, metalness: 0,
    alphaTest: 0.4, side: THREE.DoubleSide,
  })
  const grp = new THREE.Group()
  const mesh = new THREE.Mesh(merged, mat)
  grp.add(mesh)
  // v214: нормализация ОДИН раз — 12 м высотой, низ на y=0
  grp.updateMatrixWorld(true)
  let bb = new THREE.Box3().setFromObject(grp)
  const sz = bb.getSize(new THREE.Vector3())
  grp.scale.setScalar(12 / (sz.y || 1))
  grp.updateMatrixWorld(true)
  bb = new THREE.Box3().setFromObject(grp)
  grp.position.y -= bb.min.y
  grp.updateMatrixWorld(true)
  return grp
}

// v214-детерминалка: fill = доля вертикального FOV, занятая деревом
// (0.6 = близко; 0.08 = дальний план, высокие мипы — там жила «бумага»).
// Нормализация (12 м, низ на y0) — ОДНОРАЗОВО в buildTree (v214-фикс:
// раньше frame() мутировал группу на каждом вызове — дерево улетало).
function frame(grp, fill) {
  scene.clear(); scene.add(hemi); scene.add(sun); scene.add(grp)
  const bb = new THREE.Box3().setFromObject(grp)
  const cc = bb.getCenter(new THREE.Vector3())
  const sphR = bb.getSize(new THREE.Vector3()).length() / 2
  const vFov = 50 * Math.PI / 180
  const D = sphR / Math.sin(vFov / 2 * fill)
  const dir = new THREE.Vector3(1, 0.3, 0.85).normalize()
  cam.position.copy(cc).addScaledVector(dir, D)
  cam.lookAt(cc)
  renderer.render(scene, cam)
  // v214-диагностика кадра: сколько пикселей НЕ фона
  const gl = renderer.getContext()
  const px = new Uint8Array(760 * 430 * 4)
  gl.readPixels(0, 0, 760, 430, gl.RGBA, gl.UNSIGNED_BYTE, px)
  let ink = 0
  for (let i = 0; i < px.length; i += 4) { if (Math.abs(px[i] - 135) + Math.abs(px[i+1] - 181) + Math.abs(px[i+2] - 224) > 60) ink++ }
  window.__lastInk = ink / (760 * 430)
  console.log('FRAME ink=' + (ink / (760 * 430)).toFixed(3) + ' dist=' + D.toFixed(1) + ' camY=' + cam.position.y.toFixed(1) + ' treeC=' + cc.x.toFixed(1) + ',' + cc.y.toFixed(1) + ',' + cc.z.toFixed(1))
  return renderer.domElement.toDataURL('image/png')
}

const out = {}
// 1) БЕЗ квантования (контроль — ожидаем «бумагу» вдали)
const t0 = await buildTree(false)
out.control_near = frame(t0, 0.6)
out.control_far = frame(t0, 0.08)
// 2) С квантованием (v214-фикс)
const t1 = await buildTree(true)
out.fix_near = frame(t1, 0.6)
out.fix_far = frame(t1, 0.08)
window.__shots = out
console.log('PIPELINE-DONE quantHits=' + (window.__quantHits || 0) + ' blendTex=' + (window.__shots ? 1 : 0))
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
      const p = 'public' + req.url
      if (fs.existsSync(p)) { res.setHeader('content-type', 'model/gltf-binary'); return res.end(fs.readFileSync(p)) }
    }
    console.log('404:', req.url); res.statusCode = 404; res.end('nf')
  } catch (e) { res.statusCode = 500; res.end('err') }
})

srv.listen(3779, async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage()
  page.on('console', m => { const t = m.text(); console.log('[pg]', t.slice(0, 220)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 250)))
  await page.goto('http://localhost:3779/', { waitUntil: 'domcontentloaded' })
  await new Promise(r => setTimeout(r, 60000))
  const shots = await page.evaluate(() => window.__shots || {}).catch(() => ({}))
  const out = 'download/v214_pipeline'
  fs.mkdirSync(out, { recursive: true })
  let n = 0
  for (const k of ['control_near', 'control_far', 'fix_near', 'fix_far']) {
    if (shots[k]) { fs.writeFileSync(`${out}/${k}.png`, Buffer.from(shots[k].split(',')[1], 'base64')); n++ }
  }
  console.log('СОХРАНЕНО:', n, '->', out)
  await browser.close(); srv.close(); process.exit(0)
})
