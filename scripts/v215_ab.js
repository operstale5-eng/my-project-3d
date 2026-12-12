// v215_ab.js — A/B-зонд ВСЕХ деревьев из v178-файла (кроме «этих»
// birch3_sf — юзер просил удалить). Два пути, как в игре:
//  - СТАТИКА (масса/герои/акценты): атлас-пайплайн nature.ts (packShelf
//    + v214-квантование альфы + alphaTest 0.4) — near+far кадры.
//    Отдельный КОНТРОЛЬ birch_scan БЕЗ квантования (та самая «бумага»
//    25 сессий: если фикс спасает — возвращаем её в массу).
//  - АНИМ (ветер): как buildNatureInstance — клон GLB с оригинальными
//    материалами + клип ветра (миксер на 1.2с), без атласа.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

// [ключ, файл, путь: 'atlas' | 'anim', контроль-без-квантования?]
const ROW = [
  ['birch_scan', 'birch_scan.glb', 'atlas', true],   // масса до v213 («бумага»); v214-фикс?
  ['oak_group', 'oak_group.glb', 'atlas', false],    // рощи
  ['tree_scan', 'tree_scan.glb', 'atlas', false],    // герой-великан
  ['birch_twist', 'birch_twist.glb', 'atlas', false], // акцент
  ['oak_wind', 'oak_wind.glb', 'anim', false],       // аним-роща Лугового
  ['blossom_wind', 'blossom_wind.glb', 'anim', false],
  ['node_oak_wind', 'node_oak_wind.glb', 'anim', false], // аним-посёлки
  ['node_tree_wind', 'node_tree_wind.glb', 'anim', false],
]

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
const hemi = new THREE.HemisphereLight(0xffffff, 0x334422, 1.15)
const sun = new THREE.DirectionalLight(0xfff2dd, 1.4); sun.position.set(6, 10, 7)
const cam = new THREE.PerspectiveCamera(50, 760/430, 0.1, 3000)
scene.add(hemi); scene.add(sun)

function packShelfQuant(texList, atlasSize, quant) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = atlasSize
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const items = texList.map((tex, i) => {
    const im = tex.image
    return { tex, i, w: Math.min(im?.width ?? 256, atlasSize), h: Math.min(im?.height ?? 256, atlasSize) }
  }).sort((a, b) => b.h - a.h)
  const rect = []
  let x = 0, y = 0, shelfH = 0
  for (const it of items) {
    if (x + it.w > atlasSize) { x = 0; y += shelfH; shelfH = 0 }
    let w = it.w, h = it.h
    if (y + h > atlasSize) { const k = (atlasSize - y) / h; h = atlasSize - y; w = Math.max(8, Math.round(w * k)) }
    if (w < 8 || h < 8) { w = 8; h = 8 }
    rect[it.i] = { x, y, w, h }
    try {
      const mc = document.createElement('canvas'); mc.width = mc.height = 8
      const mg = mc.getContext('2d'); mg.drawImage(it.tex.image, 0, 0, 8, 8)
      const d = mg.getImageData(0, 0, 8, 8).data
      let r=0,g=0,b=0,w2=0
      for (let k=0;k<d.length;k+=4){const a=d[k+3]/255;r+=d[k]*a;g+=d[k+1]*a;b+=d[k+2]*a;w2+=a}
      if (w2>0.5){ctx.fillStyle='rgb('+Math.round(r/w2)+','+Math.round(g/w2)+','+Math.round(b/w2)+')';ctx.fillRect(x,y,w,h)}
    } catch {}
    try { ctx.drawImage(it.tex.image, x, y, w, h) } catch {}
    if (quant && it.tex.userData?.blend) {
      try {
        const d = ctx.getImageData(x, y, w, h), a = d.data
        let hits = 0
        for (let k = 3; k < a.length; k += 4) {
          const nv = a[k] < 128 ? 0 : 255
          if (a[k] !== nv) { a[k] = nv; hits++ }
        }
        if (hits > 0) { d.data.set(a); ctx.putImageData(d, x, y) }
        window.__quant = (window.__quant||0) + hits
      } catch {}
    }
    x += w; if (h > shelfH) shelfH = h
  }
  return { canvas, rect }
}

// сборка СТАТИКИ через атлас (путь nature.ts: packedGeo) — высота 12м, низ 0
async function buildAtlas(file) {
  const g = await loader.loadAsync('/models/nature/' + file)
  const root = g.scene
  root.updateMatrixWorld(true)
  const meshes = []
  root.traverse(o => { const m = o; if (m.isMesh && m.geometry?.attributes?.position) meshes.push(m) })
  const texList = [], cellFor = new Map()
  for (const m of meshes) {
    for (const mat of (Array.isArray(m.material) ? m.material : [m.material])) {
      const std = mat
      if (std.map && !cellFor.has(std.map)) {
        cellFor.set(std.map, texList.length)
        texList.push(std.map)
        std.map.userData = std.map.userData || {}
        if (std.transparent) std.map.userData.blend = true
      }
    }
  }
  const useSize = texList.length > 2 ? 2048 : 1024
  const base = packShelfQuant(texList, useSize, true)
  const atlasTex = new THREE.CanvasTexture(base.canvas)
  atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.anisotropy = 8
  const geos = []; let anyCutout = false
  for (const m of meshes) {
    const std = (Array.isArray(m.material) ? m.material[0] : m.material)
    if (std.transparent || std.alphaTest > 0) anyCutout = true
    const geo = m.geometry.clone()
    geo.applyMatrix4(m.matrixWorld)
    const n = geo.attributes.position.count
    if (!geo.index) geo.setIndex(Array.from({length:n},(_,i)=>i))
    if (!geo.attributes.normal) geo.computeVertexNormals()
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n*2),2))
    const rc = base.rect[cellFor.get(std.map)]
    const u = geo.attributes.uv.array
    for (let i = 0; i < n; i++) {
      let uu = u[i*2] % 1; if (uu < 0) uu += 1
      let vv = u[i*2+1] % 1; if (vv < 0) vv += 1
      u[i*2] = (rc.x + 0.5 + uu * (rc.w - 1)) / useSize
      u[i*2+1] = 1 - (rc.y + 0.5 + (1 - vv) * (rc.h - 1)) / useSize
    }
    geo.attributes.uv.needsUpdate = true
    const arr = new Float32Array(n*3)
    for (let i = 0; i < n; i++) { arr[i*3]=1;arr[i*3+1]=1;arr[i*3+2]=1 }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    for (const key of Object.keys(geo.attributes)) {
      if (key!=='position'&&key!=='normal'&&key!=='uv'&&key!=='color') geo.deleteAttribute(key)
    }
    geo.clearGroups()
    geos.push(geo)
  }
  const { mergeGeometries } = await import('/utils/BufferGeometryUtils.js')
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
  merged.computeBoundingBox()
  const bb = merged.boundingBox
  merged.translate(-(bb.min.x+bb.max.x)/2, -bb.min.y, -(bb.min.z+bb.max.z)/2)
  merged.computeBoundingBox()
  const h = merged.boundingBox.max.y || 1
  merged.scale(12/h, 12/h, 12/h)   // высота 12 м
  return new THREE.Mesh(merged, new THREE.MeshStandardMaterial({
    map: atlasTex, vertexColors: true, roughness: 0.9, metalness: 0,
    alphaTest: anyCutout ? 0.4 : 0, side: anyCutout ? THREE.DoubleSide : THREE.FrontSide,
  }))
}

// сборка АНИМ как в игре: клон g.scene (оригинал. материалы) + клип 1.2с
async function buildAnim(file) {
  const g = await loader.loadAsync('/models/nature/' + file)
  const root = g.scene
  if (g.animations?.length) {
    const mixer = new THREE.AnimationMixer(root)
    mixer.clipAction(g.animations[0]).play()
    mixer.update(1.2)
  }
  root.updateMatrixWorld(true)
  // нормализация в геометрию не нужна — рендерим группу как есть
  const grp = new THREE.Group(); grp.add(root)
  let bb = new THREE.Box3().setFromObject(grp)
  const h = bb.getSize(new THREE.Vector3()).y || 1
  grp.scale.setScalar(12 / h)
  grp.updateMatrixWorld(true)
  bb = new THREE.Box3().setFromObject(grp)
  grp.position.y -= bb.min.y
  return grp
}

// кадр: fill = доля вертикального FOV деревом (0.55 близко / 0.09 даль)
function shot(obj, fill, name) {
  scene.clear(); scene.add(hemi); scene.add(sun)
  const holder = new THREE.Group(); holder.add(obj)
  scene.add(holder)
  const bb = new THREE.Box3().setFromObject(obj)
  const cc = bb.getCenter(new THREE.Vector3())
  const sphR = bb.getSize(new THREE.Vector3()).length() / 2
  const D = sphR / Math.sin(50 * Math.PI/180 / 2 * fill)
  const dir = new THREE.Vector3(1, 0.32, 0.85).normalize()
  cam.position.copy(cc).addScaledVector(dir, D)
  cam.lookAt(cc)
  renderer.render(scene, cam)
  window[name] = renderer.domElement.toDataURL('image/png')
}

const res = {}
for (const [key, file, path, ctrl] of ${JSON.stringify(ROW)}) {
  console.log('PROGRESS ' + key + ' start')
  try {
    if (path === 'atlas') {
      const t = await buildAtlas(file)
      shot(t, 0.55, key + '_near'); shot(t, 0.09, key + '_far')
      if (ctrl) {
        // КОНТРОЛЬ: тот же атлас БЕЗ квантования (как до v214-фикса)
        const t2 = await buildAtlasNoQuant(file)
        shot(t2, 0.09, key + '_ctrl_far')
      }
    } else {
      const t = await buildAnim(file)
      shot(t, 0.55, key + '_near'); shot(t, 0.09, key + '_far')
    }
    res[key] = 'ok'; console.log('PROGRESS ' + key + ' done')
  } catch (e) { res[key] = 'ERR ' + String(e).slice(0, 50) }
}
async function buildAtlasNoQuant(file) {
  // как buildAtlas, но quant=false (квантование выключено)
  const g = await loader.loadAsync('/models/nature/' + file)
  const root = g.scene
  root.updateMatrixWorld(true)
  const meshes = []
  root.traverse(o => { const m = o; if (m.isMesh && m.geometry?.attributes?.position) meshes.push(m) })
  const texList = [], cellFor = new Map()
  for (const m of meshes) {
    for (const mat of (Array.isArray(m.material) ? m.material : [m.material])) {
      const std = mat
      if (std.map && !cellFor.has(std.map)) { cellFor.set(std.map, texList.length); texList.push(std.map); std.map.userData = std.map.userData || {}; if (std.transparent) std.map.userData.blend = true }
    }
  }
  const useSize = texList.length > 2 ? 2048 : 1024
  const base = packShelfQuant(texList, useSize, false)   // ← БЕЗ квантования
  const atlasTex = new THREE.CanvasTexture(base.canvas)
  atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.anisotropy = 8
  const geos = []; let anyCutout = false
  for (const m of meshes) {
    const std = (Array.isArray(m.material) ? m.material[0] : m.material)
    if (std.transparent || std.alphaTest > 0) anyCutout = true
    const geo = m.geometry.clone()
    geo.applyMatrix4(m.matrixWorld)
    const n = geo.attributes.position.count
    if (!geo.index) geo.setIndex(Array.from({length:n},(_,i)=>i))
    if (!geo.attributes.normal) geo.computeVertexNormals()
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n*2),2))
    const rc = base.rect[cellFor.get(std.map)]
    const u = geo.attributes.uv.array
    for (let i = 0; i < n; i++) {
      let uu = u[i*2] % 1; if (uu < 0) uu += 1
      let vv = u[i*2+1] % 1; if (vv < 0) vv += 1
      u[i*2] = (rc.x + 0.5 + uu * (rc.w - 1)) / useSize
      u[i*2+1] = 1 - (rc.y + 0.5 + (1 - vv) * (rc.h - 1)) / useSize
    }
    geo.attributes.uv.needsUpdate = true
    const arr = new Float32Array(n*3)
    for (let i = 0; i < n; i++) { arr[i*3]=1;arr[i*3+1]=1;arr[i*3+2]=1 }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    for (const key of Object.keys(geo.attributes)) {
      if (key!=='position'&&key!=='normal'&&key!=='uv'&&key!=='color') geo.deleteAttribute(key)
    }
    geo.clearGroups()
    geos.push(geo)
  }
  const { mergeGeometries } = await import('/utils/BufferGeometryUtils.js')
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
  merged.computeBoundingBox()
  const bb = merged.boundingBox
  merged.translate(-(bb.min.x+bb.max.x)/2, -bb.min.y, -(bb.min.z+bb.max.z)/2)
  merged.computeBoundingBox()
  const h = merged.boundingBox.max.y || 1
  merged.scale(12/h, 12/h, 12/h)
  return new THREE.Mesh(merged, new THREE.MeshStandardMaterial({
    map: atlasTex, vertexColors: true, roughness: 0.9, metalness: 0,
    alphaTest: anyCutout ? 0.4 : 0, side: anyCutout ? THREE.DoubleSide : THREE.FrontSide,
  }))
}
console.log('V215AB ' + JSON.stringify(res) + ' quant=' + (window.__quant||0))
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

srv.listen(3781, async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 760, height: 430 } })
  page.on('console', m => { console.log('[pg]', m.text().slice(0, 260)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 250)))
  await page.goto('http://localhost:3781/', { waitUntil: 'domcontentloaded' })
  await new Promise(r => setTimeout(r, 300000))
  const keys = await page.evaluate(() => Object.keys(window).filter(k => k.includes('_near') || k.includes('_far') || k.includes('_ctrl')))
  const out = 'download/v215_ab'
  fs.mkdirSync(out, { recursive: true })
  let n = 0
  for (const k of keys) {
    const url = await page.evaluate(k => window[k] || null, k).catch(() => null)
    if (url) { fs.writeFileSync(`${out}/${k}.png`, Buffer.from(url.split(',')[1], 'base64')); n++ }
  }
  console.log('СОХРАНЕНО:', n, '->', out)
  await browser.close(); srv.close(); process.exit(0)
})
