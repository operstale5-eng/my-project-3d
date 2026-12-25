// v215_mini.js — ПО ОДНОЙ модели за прогон (анти-OOM): берёт модель
// из argv, рендерит по пути игры (атлас+квантование / аним-клон),
// кадры near/far + (для статики) контроль БЕЗ квантования.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const key = process.argv[2]
const file = process.argv[3]
const path = process.argv[4] || 'atlas'   // atlas | anim
const ctrl = process.argv[5] === 'ctrl'   // для atlas: + контроль без квантования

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

function buildAtlas(file, quant) {
  return loader.loadAsync('/models/nature/' + file).then(g => {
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
    const base = packShelfQuant(texList, useSize, quant)
    const atlasTex = new THREE.CanvasTexture(base.canvas)
    atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.anisotropy = 8
    const geos = []; let anyCutout = false
    for (const m of meshes) {
      const std = (Array.isArray(m.material) ? m.material[0] : m.material)
      if (std.transparent || std.alphaTest > 0) anyCutout = true
      const geo = m.geometry.clone()
      // v215-фикс конверсии (как packModel nature.ts): meshopt-GLB
      // несёт POSITION Int16 БЕЗ normalized — merge падает на null.
      // Конвертим position/normal/uv в Float32 ДО merge.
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
      for (const k of Object.keys(geo.attributes)) {
        if (k!=='position'&&k!=='normal'&&k!=='uv'&&k!=='color') geo.deleteAttribute(k)
      }
      geo.clearGroups()
      geos.push(geo)
    }
    const res = { anyCutout }
    console.log('GEO-ATTRS ' + geos.map(g => Object.keys(g.attributes).join('+') + (g.morphAttributes && Object.keys(g.morphAttributes).length ? ' MORPH:' + Object.keys(g.morphAttributes).join(',') : '')).join(' | '))
    return import('/utils/BufferGeometryUtils.js').then(({ mergeGeometries }) => {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
      if (!merged) {
        console.log('MERGE-NULL meshes=' + geos.length + ' attrs=' + geos.map(g => Object.keys(g.attributes).join('+')).join(' | '))
        throw new Error('merge null; ' + geos.map(g => Object.keys(g.attributes).join('+') + (Object.keys(g.morphAttributes||{}).length ? ' MORPH:' + Object.keys(g.morphAttributes).join(',') : '') + ' idx=' + (g.index ? g.index.count : -1)).join(' | '))
      }
      console.log('GEO-ATTRS OK meshes=' + geos.length)
      merged.computeBoundingBox()
      const bb = merged.boundingBox
      merged.translate(-(bb.min.x+bb.max.x)/2, -bb.min.y, -(bb.min.z+bb.max.z)/2)
      merged.computeBoundingBox()
      const h = merged.boundingBox.max.y || 1
      merged.scale(12/h, 12/h, 12/h)
      res.mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({
        map: atlasTex, vertexColors: true, roughness: 0.9, metalness: 0,
        alphaTest: res.anyCutout ? 0.4 : 0, side: res.anyCutout ? THREE.DoubleSide : THREE.FrontSide,
      }))
      return res
    })
  })
}

function buildAnim(file) {
  return loader.loadAsync('/models/nature/' + file).then(g => {
    if (g.animations?.length) {
      const mixer = new THREE.AnimationMixer(g.scene)
      mixer.clipAction(g.animations[0]).play()
      mixer.update(1.2)
    }
    const grp = new THREE.Group(); grp.add(g.scene)
    let bb = new THREE.Box3().setFromObject(grp)
    const h = bb.getSize(new THREE.Vector3()).y || 1
    grp.scale.setScalar(12 / h)
    grp.updateMatrixWorld(true)
    bb = new THREE.Box3().setFromObject(grp)
    grp.position.y -= bb.min.y
    return { mesh: grp }
  })
}

function shot(obj, fill, name) {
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
  scene.remove(holder)
}

(async () => {
  const out = {}
  const MODE = '${path}'
  if (MODE === 'atlas') {
    const t = await buildAtlas('${file}', true)
    shot(t.mesh, 0.55, 'fix_near'); shot(t.mesh, 0.09, 'fix_far')
    out.fix = 'ok'
    ${ctrl ? `const t2 = await buildAtlas('${file}', false)
    shot(t2.mesh, 0.55, 'ctrl_near'); shot(t2.mesh, 0.09, 'ctrl_far')
    out.ctrl = 'ok'` : ''}
  } else {
    const t = await buildAnim('${file}')
    shot(t.mesh, 0.55, 'near'); shot(t.mesh, 0.09, 'far')
    out.anim = 'ok'
  }
  console.log('MINI-DONE ' + JSON.stringify(out) + ' quant=' + (window.__quant||0))
})().catch(e => console.log('MINI-ERR ' + String(e).slice(0, 120)))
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
    res.statusCode = 404; res.end('nf')
  } catch (e) { res.statusCode = 500; res.end('err') }
})

srv.listen(3782, async () => {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 760, height: 430 } })
  page.on('console', m => { const t = m.text(); if (t.includes('MINI-') || t.includes('404:')) console.log('[pg]', t.slice(0, 200)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3782/', { waitUntil: 'domcontentloaded' })
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 3000))
    const done = await page.evaluate(() => window.__done || !!window.fix_far || !!window.far).catch(() => false)
    const hasShot = await page.evaluate(() => ({ fix_far: !!window.fix_far, far: !!window.far })).catch(() => null)
    if (hasShot && (hasShot.fix_far || hasShot.far)) break
  }
  const names = await page.evaluate(() => Object.keys(window).filter(k => /^(fix_|ctrl_|near_|far$)/.test(k))).catch(() => [])
  const out = 'download/v215_ab'
  fs.mkdirSync(out, { recursive: true })
  let n = 0
  for (const k of names) {
    const url = await page.evaluate(k => window[k] || null, k).catch(() => null)
    if (url) { fs.writeFileSync(`${out}/${key}_${k}.png`, Buffer.from(url.split(',')[1], 'base64')); n++ }
  }
  console.log('СОХРАНЕНО:', n)
  await browser.close(); srv.close(); process.exit(0)
})
