// v223 ЛАЙВ-ПРУФ «голый three.js» (паттерн v222_proof):
// 1) ТУРБИНА: код v223 — зануляем только x ротора, z (вынос вперёд)
//    РОДНОЙ → замер выноса ступицы от оси башни в метрах.
// 2) РАЗВАЛИНЫ: нормализация wrecks3d (targetL по max(x,z)) →
//    live-размеры каждого из 5 сканов: НЕ МАЛЕНЬКИЕ ЛИ?
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')
const path = require('path')

const HTML = `<!doctype html><canvas id='c' width='1280' height='640'></canvas>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
import { GLTFLoader } from '/loader.mjs'
const draco = await import('/draco.mjs')
const mo = await import('/meshopt.mjs')
const loader = new GLTFLoader()
const dl = new draco.DRACOLoader(); dl.setDecoderPath('/models/draco/gltf/')
loader.setDRACOLoader(dl); loader.setMeshoptDecoder(mo.MeshoptDecoder)

const res = {}
try {

// ============ 1. ТУРБИНА (код v223 из windfarmhq) ============
{
  const g = await loader.parseAsync(await (await fetch('/models/props/windturbine_hq.glb')).arrayBuffer(), '')
  const scene2 = g.scene
  scene2.updateMatrixWorld(true)
  // ротор по анимационному каналу (как findRotor)
  let rotor = null
  for (const clip of g.animations) {
    const chans = clip.channels ?? []
    for (const ch of chans) {
      const nodeId = ch?.target?.node
      if (nodeId) { const o = scene2.getObjectByProperty('uuid', nodeId); if (o) { rotor = o; break } }
    }
    if (rotor) break
  }
  if (!rotor) rotor = scene2.getObjectByName('Blades')
  res.rotorFound = !!rotor
  res.rotorRawLocal = rotor ? [rotor.position.x, rotor.position.y, rotor.position.z].map(v => +v.toFixed(1)) : null
  // v223-код: зануляем ТОЛЬКО x; y и z — РОДНЫЕ
  if (rotor) rotor.position.set(0, rotor.position.y, rotor.position.z)
  scene2.updateMatrixWorld(true)
  // башня = сцена минус ротор (как v222)
  const p0 = rotor.parent
  rotor.removeFromParent()
  scene2.updateMatrixWorld(true)
  const tbox = new THREE.Box3().setFromObject(scene2)
  const tsize = tbox.getSize(new THREE.Vector3())
  const tc = tbox.getCenter(new THREE.Vector3())
  scene2.position.set(-tc.x, -tbox.min.y, -tc.z)
  const wrap = new THREE.Group()
  wrap.add(scene2)
  const k = 30 / Math.max(0.01, tsize.y)
  wrap.scale.setScalar(k)
  if (p0) { p0.add(rotor); scene2.position.set(-tc.x, -tbox.min.y, -tc.z) }
  wrap.updateMatrixWorld(true)
  scene2.updateMatrixWorld(true)
  // замер: мировая позиция ротора против оси башни
  const wp = new THREE.Vector3()
  rotor.getWorldPosition(wp)
  res.hubWorld = [wp.x, wp.y, wp.z].map(v => +v.toFixed(2))
  res.hubHeightM = +wp.y.toFixed(2)
  res.hubOffsetXZ = +Math.hypot(wp.x, wp.z).toFixed(2)  // вынос от ОСИ башни
  res.bashnya = 30
  res.hubPct = +(wp.y / 30 * 100).toFixed(1)
}

// ============ 2. РАЗВАЛИНЫ (нормализация wrecks3d) ============
{
  const TARGET = {
    wreck_sedan_burnt: 4.4, wreck_hatch_rusted: 4.1, wreck_sedan_flat: 4.2,
    wreck_pair_stack: 6.0, wreck_sedan_crushed: 4.3,
  }
  res.wrecks = {}
  for (const key of Object.keys(TARGET)) {
    const g = await loader.parseAsync(await (await fetch('/models/wrecks/' + key + '.glb')).arrayBuffer(), '')
    g.scene.updateMatrixWorld(true)
    const parts = []
    g.scene.traverse(o => {
      if (!o.isMesh) return
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld)
      if (!geo.attributes.position || geo.attributes.position.count < 50) return
      parts.push(geo)
    })
    const bb = new THREE.Box3()
    for (const p of parts) { p.computeBoundingBox(); bb.union(p.boundingBox) }
    const rawSize = bb.getSize(new THREE.Vector3())
    // v223-код из wrecks3d: две опоры (длина + ЧЕСТНАЯ высота), max, огр. 1.3·L
    const HTARGET = {
      wreck_sedan_burnt: 1.90, wreck_hatch_rusted: 1.50, wreck_sedan_flat: 1.25,
      wreck_pair_stack: 1.05, wreck_sedan_crushed: 1.35,
    }
    const rawL = Math.max(rawSize.x, rawSize.z)
    const kByL = TARGET[key] / Math.max(0.01, rawL)
    const kByH = (HTARGET[key] || 1.4) / Math.max(0.01, rawSize.y)
    let k2 = Math.max(kByL, kByH)
    const Lmax = TARGET[key] * 1.3
    if (rawL * k2 > Lmax) k2 = Lmax / Math.max(0.01, rawL)
    res.wrecks[key] = { raw: [rawSize.x, rawSize.y, rawSize.z].map(v => +v.toFixed(0)), kL: +kByL.toFixed(3), kH: +kByH.toFixed(3) }
    const ctr = bb.getCenter(new THREE.Vector3())
    const fix2 = new THREE.Matrix4().makeScale(k2, k2, k2).multiply(new THREE.Matrix4().makeTranslation(-ctr.x, -bb.min.y, -ctr.z))
    for (const p of parts) p.applyMatrix4(fix2)
    const bb2 = new THREE.Box3()
    for (const p of parts) { p.computeBoundingBox(); bb2.union(p.boundingBox) }
    const s2 = bb2.getSize(new THREE.Vector3())
    res.wrecks[key].final = {
      L: +s2.x.toFixed(2), H: +s2.y.toFixed(2), W: +s2.z.toFixed(2),
    }
  }
}
} catch (e) { res.fatal = String(e && e.message || e) }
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
    if (req.url === '/') {
      res.setHeader('content-type', 'text/html; charset=utf-8')
      res.end(HTML)
      return
    }
    const f = MAP[req.url.split('?')[0]]
    if (f && fs.existsSync(f)) {
      res.setHeader('content-type', 'text/javascript')
      res.end(fs.readFileSync(f))
      return
    }
    // модели/декодеры — из public
    const p = path.join('public', req.url.split('?')[0])
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      const ext = path.extname(p).toLowerCase()
      res.setHeader('content-type',
        ext === '.wasm' ? 'application/wasm' : ext === '.js' ? 'text/javascript'
        : ext === '.glb' ? 'model/gltf-binary' : 'application/octet-stream')
      res.end(fs.readFileSync(p))
      return
    }
    res.statusCode = 404; res.end('no')
  } catch (e) { res.statusCode = 500; res.end(String(e)) }
}).listen(0, async () => {
  const port = srv.address().port
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage()
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  page.on('requestfailed', req => errs.push('REQFAIL: ' + req.url().slice(-60) + ' ' + (req.failure()?.errorText || '')))
  page.on('response', resp => { if (resp.status() >= 400) errs.push('HTTP' + resp.status() + ': ' + resp.url().slice(-60)) })
  await page.goto('http://localhost:' + port)
  // ждать window.__RES
  for (let i = 0; i < 120; i++) {
    const done = await page.evaluate(() => !!window.__RES)
    if (done) break
    await page.waitForTimeout(1000)
  }
  const res = await page.evaluate(() => window.__RES)
  console.log(JSON.stringify(res, null, 1))
  console.log('pageerrors:', errs.length ? errs.slice(0, 3) : 'нет')
  await browser.close(); srv.close()
})
