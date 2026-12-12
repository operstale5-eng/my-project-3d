// v214_walk_probe.js — ВИЗУАЛЬНЫЙ ПРУФ «ЮЗЕРСКИЙ ВИД» мини-сценой:
// смешанный лес (инстансы pine_lod2 + birch3_sf через АТЛАС-пайплайн),
// камера от игрока (1.7 м, взгляд в поле). Лёгкая сцена (~50МБ) —
// переживёт headless. Это то, что юзер увидит на месте пустых полян.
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
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true })
renderer.setSize(800, 450)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x87b5e0)
scene.fog = new THREE.Fog(0x87b5e0, 60, 260)
const hemi = new THREE.HemisphereLight(0xffffff, 0x334422, 1.15)
const sun = new THREE.DirectionalLight(0xfff2dd, 1.4); sun.position.set(40, 70, 30)
const cam = new THREE.PerspectiveCamera(55, 800/450, 0.1, 600)

// земля-поле (как у Лугового: тёмная травяная плоскость)
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(600, 600),
  new THREE.MeshStandardMaterial({ color: 0x4a6b34, roughness: 1 })
)
ground.rotation.x = -Math.PI / 2
scene.add(ground)
scene.add(hemi); scene.add(sun)

// ==== АТЛАС-ПАЙПЛАЙН (как в nature.ts: packShelf+квантование) ====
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
        for (let k = 3; k < a.length; k += 4) {
          if (a[k] < 128) a[k] = 0; else a[k] = 255
        }
        d.data.set(a); ctx.putImageData(d, x, y)
      } catch {}
    }
    x += w; if (h > shelfH) shelfH = h
  }
  return { canvas, rect }
}

async function buildPacked(file) {
  const g = await loader.loadAsync('/models/nature/' + file)
  const root = g.scene
  root.updateMatrixWorld(true)
  const meshes = []
  root.traverse(o => { const m = o; if (m.isMesh && m.geometry?.attributes?.position) meshes.push(m) })
  const texList = [], cellFor = new Map()
  for (const m of meshes) {
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mat of mats) {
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
  atlasTex.colorSpace = THREE.SRGBColorSpace
  atlasTex.anisotropy = 8
  const geos = []
  let anyCutout = false
  for (const m of meshes) {
    const std = (Array.isArray(m.material) ? m.material[0] : m.material)
    if (std.transparent || std.alphaTest > 0) anyCutout = true
    const geo = m.geometry.clone()
    // v215: конверсия Int16/quantized → Float32 (как packModel) —
    // иначе mergeGeometries даёт null на meshopt-GLB
    for (const an of ['position', 'normal', 'uv']) {
      const at = geo.attributes[an]
      if (at && !(at.array instanceof Float32Array)) {
        const src = at.array
        const scale = (src instanceof Int8Array) ? 1/127 : (src instanceof Uint8Array) ? 1/255 : (src instanceof Uint16Array) ? 1/65535 : 1/32767
        const k = at.normalized ? scale : 1
        const f32 = new Float32Array(at.count * at.itemSize)
        for (let i = 0; i < f32.length; i++) f32[i] = src[i] * k
        geo.setAttribute(an, new THREE.BufferAttribute(f32, at.itemSize))
      }
    }
    geo.applyMatrix4(m.matrixWorld)
    const n = geo.attributes.position.count
    if (!geo.index) geo.setIndex(Array.from({length:n},(_,i)=>i))
    if (!geo.attributes.normal) geo.computeVertexNormals()
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n*2),2))
    const rc = rect_for(cellFor.get(std.map))
    function rect_for(k) { return base.rect[k] }
    const u = geo.attributes.uv.array
    // v215: v206-фикс битой развёртки (как packModel nature.ts):
    // у birch_scan-листьев UV — целые 0..65535 (утеряна дробная
    // часть при экспорте) → листва сэмплится в ОДНУ точку (кора).
    // Детектор: ≥90% целых И широкий диапазон → генерируем
    // процедурную планарную UV по позиции (XZ+Y микс с шумом).
    let lMaxU=-Infinity,lMaxV=-Infinity,lMinU=Infinity,lMinV=Infinity,intU=0,intV=0
    for (let i = 0; i < n; i++) {
      if (u[i*2] > lMaxU) lMaxU = u[i*2]
      if (u[i*2] < lMinU) lMinU = u[i*2]
      if (u[i*2+1] > lMaxV) lMaxV = u[i*2+1]
      if (u[i*2+1] < lMinV) lMinV = u[i*2+1]
    }
    for (let i = 0; i < n; i++) {
      if (Math.abs(u[i*2] - Math.round(u[i*2])) < 0.005) intU++
      if (Math.abs(u[i*2+1] - Math.round(u[i*2+1])) < 0.005) intV++
    }
    const brokenUV = n > 20 && intU >= n*0.9 && intV >= n*0.9 && (lMaxU-lMinU > 50 || lMaxV-lMinV > 50)
    if (brokenUV) {
      const pp = geo.attributes.position.array
      for (let i = 0; i < n; i++) {
        const px = pp[i*3], py = pp[i*3+1], pz = pp[i*3+2]
        const top = Math.abs(py) / (Math.abs(px)+Math.abs(py)+Math.abs(pz)+1e-6)
        const uu = top > 0.5 ? (px*0.31 + pz*0.23 + py*0.02) : (pz*0.29 + py*0.11)
        const vv = top > 0.5 ? (py*0.27 + pz*0.05) : (px*0.33 + py*0.07)
        u[i*2] = (rc.x + 0.5 + (uu - Math.floor(uu)) * (rc.w - 1)) / useSize
        u[i*2+1] = 1 - (rc.y + 0.5 + (1 - (vv - Math.floor(vv))) * (rc.h - 1)) / useSize
      }
    } else for (let i = 0; i < n; i++) {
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
  const mat = new THREE.MeshStandardMaterial({
    map: atlasTex, vertexColors: true, roughness: 0.9, metalness: 0,
    alphaTest: anyCutout ? 0.4 : 0, side: anyCutout ? THREE.DoubleSide : THREE.FrontSide,
  })
  // v214-фикс инстансинга: нормализация ЗАПЕКАЕТСЯ В ГЕОМЕТРИЮ
  // (раньше масштаб стоял на Object3D — InstancedMesh брал сырую
  // геометрию в сантиметрах: дерево на тысячи юнитов за far-плоскостью,
  // кадр «пустой»). Как в игре: packedGeo нормализован высотой 1, низ 0.
  merged.computeBoundingBox()
  const bb = merged.boundingBox
  const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2
  merged.translate(-cx, -bb.min.y, -cz)
  merged.computeBoundingBox()
  const h = merged.boundingBox.max.y || 1
  merged.scale(1 / h, 1 / h, 1 / h)
  merged.computeBoundingBox()
  const mesh = new THREE.Mesh(merged, mat)
  return mesh
}

// лес-прогулка: 90 деревьев (60% сосна, 40% берёза), 8-16 м, случайно
const pine = await buildPacked('pine_lod2.glb')
const birch = await buildPacked('birch_scan.glb')
const spots = []
let seed = 42
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const pick = []
for (let i = 0; i < 90; i++) {
  const ang = rnd() * Math.PI * 2
  const dist = 6 + rnd() * 120
  const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist
  const isPine = rnd() < 0.6
  const proto = isPine ? pine : birch
  const h = (isPine ? 8 + rnd() * 8 : 9 + rnd() * 7)
  pick.push({ proto, x, z, h, rot: rnd() * Math.PI * 2 })
}
// InstancedMesh на вид (как игра): 2 draw call
function instanced(proto, list, targetH) {
  const im = new THREE.InstancedMesh(proto.geometry, proto.material, list.length)
  const mtx = new THREE.Matrix4()
  list.forEach((it, i) => {
    const bb2 = new THREE.Box3().setFromObject(proto)
    mtx.makeRotationY(it.rot)
    mtx.setPosition(it.x, 0, it.z)
    const m2 = new THREE.Matrix4().makeScale(targetH / 1, targetH / 1, targetH / 1) // proto уже 1м
    mtx.multiply(m2)
    im.setMatrixAt(i, mtx)
  })
  im.instanceMatrix.needsUpdate = true
  return im
}
scene.add(instanced(pine, pick.filter(p => p.proto === pine), 1))
scene.add(instanced(birch, pick.filter(p => p.proto === birch), 1))
// масштаб через высоту: пересобираем честно
scene.clear(); scene.add(ground); scene.add(hemi); scene.add(sun)
{
  const pines = pick.filter(p => p.proto === pine)
  const birches = pick.filter(p => p.proto === birch)
  const mk = (proto, list) => {
    const im = new THREE.InstancedMesh(proto.geometry, proto.material, list.length)
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1,1,1), pos = new THREE.Vector3()
    list.forEach((it, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0,1,0), it.rot)
      pos.set(it.x, 0, it.z)
      const s = it.h
      mtx.compose(pos, q, new THREE.Vector3(s, s, s))
      im.setMatrixAt(i, mtx)
    })
    im.instanceMatrix.needsUpdate = true
    return im
  }
  scene.add(mk(pine, pines))
  scene.add(mk(birch, birches))
}

// 3 вида: у кромки (8 м), поле (40 м), опушка-панорама (высота)
const views = {}
function shot(name, px, py, pz, tx, ty, tz) {
  cam.position.set(px, py, pz)
  cam.lookAt(tx, ty, tz)
  renderer.render(scene, cam)
  views[name] = renderer.domElement.toDataURL('image/jpeg', 0.7)
}
shot('edge', 12, 1.7, 14, 0, 6, -30)        // у кромки: взгляд сквозь чащу
shot('field', 60, 1.7, 55, -20, 7, -60)     // поле: стена леса вдали
shot('pano', 0, 30, 90, 0, 8, 0)            // панорама сверху
window.__views = views
console.log('WALK-DONE trees=90')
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

srv.listen(3780, async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  page.on('console', m => { const t = m.text(); if (t.includes('WALK-DONE') || t.includes('PAGEERROR') || t.includes('404:')) console.log('[pg]', t.slice(0, 180)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 250)))
  await page.goto('http://localhost:3780/', { waitUntil: 'domcontentloaded' })
  await new Promise(r => setTimeout(r, 45000))
  const views = await page.evaluate(() => window.__views || {}).catch(() => ({}))
  const out = 'download/v214_walk'
  fs.mkdirSync(out, { recursive: true })
  let n = 0
  for (const k of ['edge', 'field', 'pano']) {
    if (views[k]) { fs.writeFileSync(`${out}/${k}.jpg`, Buffer.from(views[k].split(',')[1], 'base64')); n++ }
  }
  console.log('СОХРАНЕНО:', n, '->', out)
  await browser.close(); srv.close(); process.exit(0)
})
