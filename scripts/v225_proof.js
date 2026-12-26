// v225 PROOF: рендер НОВОЙ круглой высотки «КОЛЬЦО» — код 1:1 из
// world.ts, голый three.js, headless. Кадры: far/mid/interior/top.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

// страница: все константы — числа (никаких ${} интерполяций!)
const HTML = `<!doctype html><canvas id='c' width='1024' height='768'></canvas>
<script type='importmap'>{"imports":{"three":"/three.mjs"}}</script>
<script type='module'>
import * as THREE from 'three'
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true })
renderer.setSize(1024, 768)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.shadowMap.enabled = true
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9db4c8)
scene.add(new THREE.HemisphereLight(0xf5f8ff, 0x5a6a4a, 1.05))
const sun = new THREE.DirectionalLight(0xfff3e0, 1.25)
sun.position.set(60, 120, 40); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048)
scene.add(sun)
const cam = new THREE.PerspectiveCamera(50, 1024 / 768, 0.1, 2000)
window.__cam = cam
window.__render = () => renderer.render(scene, cam)

// ===== константы мира (как в world.ts) =====
const G = 10.5, CX = 478, CZ = 428, R = 7.5
const FLOOR_H = 3, FLOORS = 22
const SEG = 24, SEGANG = Math.PI * 2 / SEG
const SEG_LEN = 2 * Math.PI * R / SEG
const boxGeo = new THREE.BoxGeometry(1, 1, 1)
const lam = (c) => new THREE.MeshLambertMaterial({ color: c })
const concreteM = lam(0x9b958a), concreteDkM = lam(0x7c766c)
const steelM = lam(0x62666c), steelDkM = lam(0x474b52), rustM = lam(0x8a4f2e)
const plankM = lam(0x8a6a42), sackM = lam(0xc2b08a), zincM = lam(0x5e6a5f), crateM = lam(0x9c7c50)
const darkM = new THREE.MeshBasicMaterial({ color: 0x14171b })
const partM = lam(0x8f897d), stepM = lam(0x85807a)
const lampM = new THREE.MeshBasicMaterial({ color: 0xffcf6e })
const staticRoot = new THREE.Group(); scene.add(staticRoot)
const hi = true
const LVL = (k) => G + 3 * (k - 1)

// площадка (флаттен стройки G=10.5)
const ground = new THREE.Mesh(new THREE.CylinderGeometry(46, 46, 1, 48), lam(0x6a8a4a))
ground.position.set(CX, G - 0.5, CZ); ground.receiveShadow = true
scene.add(ground)

// ===== фасад-canvas (код world.ts 1:1) =====
const facadeTex2 = () => {
  const cv = document.createElement('canvas')
  cv.width = 128; cv.height = 256
  const fc = cv.getContext('2d')
  fc.fillStyle = '#9b958a'; fc.fillRect(0, 0, 128, 256)
  for (let i = 0; i < 128; i += 17) { fc.fillStyle = 'rgba(0,0,0,0.05)'; fc.fillRect(i, 0, 8, 256) }
  for (let y = 0; y < 256; y += 128) {
    fc.fillStyle = '#a8a296'; fc.fillRect(0, y + 108, 128, 6)
    fc.fillStyle = '#6f695f'; fc.fillRect(0, y + 116, 128, 12)
    for (const wo of [0.18, 0.5, 0.82]) {
      const wx = wo * 128 - 8, wy = y + 24
      fc.fillStyle = '#181b1f'; fc.fillRect(wx, wy, 16, 68)
      fc.strokeStyle = '#54524c'; fc.lineWidth = 3; fc.strokeRect(wx, wy, 16, 68)
      fc.fillStyle = '#8b8579'; fc.fillRect(wx - 2, wy + 68, 20, 6)
    }
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  return tex
}
// 24 сегмента фасада
for (let s = 0; s < SEG; s++) {
  const a = (s + 0.5) * SEGANG - Math.PI / 2
  const w = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ map: facadeTex2() }))
  w.scale.set(SEG_LEN * 1.24, FLOOR_H * FLOORS, 0.4)
  w.position.set(CX + Math.cos(a) * R, G + (FLOOR_H * FLOORS) / 2, CZ + Math.sin(a) * R)
  w.rotation.y = -a - Math.PI / 2
  w.castShadow = hi; w.receiveShadow = hi
  staticRoot.add(w)
}
// 4 тёмные ленты-шахты
for (const a of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
  const band = new THREE.Mesh(boxGeo, concreteDkM)
  band.scale.set(1.15, FLOOR_H * FLOORS - 1, 0.14)
  band.position.set(CX + Math.cos(a) * (R + 0.28), G + (FLOOR_H * FLOORS - 1) / 2, CZ + Math.sin(a) * (R + 0.28))
  band.rotation.y = -a - Math.PI / 2
  band.castShadow = hi
  staticRoot.add(band)
}
// тёплые стёкла (юг-ЮВ, нижние 2 этажа)
for (const s of [9, 11, 13, 15]) {
  const a = (s + 0.5) * SEGANG - Math.PI / 2
  for (let fy = 0; fy < 2; fy++) {
    const gl = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0xe8c26a }))
    gl.scale.set(0.9, 1.4, 0.06)
    gl.position.set(CX + Math.cos(a) * (R + 0.24), G + 1.1 + fy * 3, CZ + Math.sin(a) * (R + 0.24))
    gl.rotation.y = -a - Math.PI / 2
    staticRoot.add(gl)
  }
}
// стилобат (юг s=12 — вход)
for (let s = 0; s < SEG; s++) {
  if (s === 12) continue
  const a = (s + 0.5) * SEGANG - Math.PI / 2
  const w = new THREE.Mesh(boxGeo, concreteDkM)
  w.scale.set(SEG_LEN * 1.28, 2.0, 1.5)
  w.position.set(CX + Math.cos(a) * (R + 0.85), G + 1, CZ + Math.sin(a) * (R + 0.85))
  w.rotation.y = -a - Math.PI / 2
  w.castShadow = hi
  staticRoot.add(w)
}
// барабан-аттик + щели
{
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.3, R + 0.3, 3, SEG, 1, true), concreteM)
  drum.position.set(CX, G + 67.5, CZ); drum.castShadow = hi
  staticRoot.add(drum)
  for (let s = 0; s < SEG; s += 2) {
    const a = (s + 0.5) * SEGANG - Math.PI / 2
    const slit = new THREE.Mesh(boxGeo, darkM)
    slit.scale.set(0.7, 1.6, 0.06)
    slit.position.set(CX + Math.cos(a) * (R + 0.31), G + 67.5, CZ + Math.sin(a) * (R + 0.31))
    slit.rotation.y = -a - Math.PI / 2
    staticRoot.add(slit)
  }
}
// вход (юг): проём + козырёк
{
  const dr = new THREE.Mesh(boxGeo, darkM)
  dr.scale.set(2.8, 2.6, 0.5)
  dr.position.set(CX, G + 1.4, CZ + R + 0.02)
  staticRoot.add(dr)
  const lint = new THREE.Mesh(boxGeo, steelDkM)
  lint.scale.set(3.6, 0.22, 1.1)
  lint.position.set(CX, G + 2.95, CZ + R + 0.3)
  staticRoot.add(lint)
}
// ===== КРЫША: диск + парапет + будка + вент + мачта =====
{
  const dy = G + 69.02
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.5, R - 0.5, 0.35, SEG), concreteM)
  slab.position.set(CX, dy - 0.195, CZ)
  slab.castShadow = hi; slab.receiveShadow = hi
  staticRoot.add(slab)
  for (let s = 0; s < SEG; s++) {
    if (s === 12) continue
    const a = (s + 0.5) * SEGANG - Math.PI / 2
    const w = new THREE.Mesh(boxGeo, concreteDkM)
    w.scale.set(SEG_LEN * 1.32, 1.1, 0.22)
    w.position.set(CX + Math.cos(a) * (R - 0.15), dy + 0.55, CZ + Math.sin(a) * (R - 0.15))
    w.rotation.y = -a - Math.PI / 2
    staticRoot.add(w)
  }
  const bx = CX + 3.5, bz = CZ - 2.5, bw = 3, bd = 2.4, bh = 2.3
  for (const [px, pz, sx, sz] of [[bx, bz - bd / 2, bw, 0.3], [bx - bw / 2, bz, 0.3, bd], [bx, bz + bd / 2, bw, 0.3]]) {
    const w = new THREE.Mesh(boxGeo, concreteDkM)
    w.scale.set(sx, bh, sz)
    w.position.set(px, dy + bh / 2 + 0.05, pz)
    staticRoot.add(w)
  }
  const doorV = new THREE.Mesh(boxGeo, darkM)
  doorV.scale.set(0.9, 1.9, 0.32)
  doorV.position.set(bx + bw / 2, dy + 1.05, bz)
  staticRoot.add(doorV)
  const cap = new THREE.Mesh(boxGeo, steelM)
  cap.scale.set(bw + 0.4, 0.16, bd + 0.4)
  cap.position.set(bx, dy + bh + 0.12, bz)
  staticRoot.add(cap)
  for (const [vx, vz] of [[CX - 4.5, CZ + 2.5], [CX + 1.5, CZ + 4.3]]) {
    const w = new THREE.Mesh(boxGeo, concreteM)
    w.scale.set(0.9, 0.9, 0.7)
    w.position.set(vx, dy + 0.45, vz)
    staticRoot.add(w)
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.6, 6), steelDkM)
  rod.position.set(CX - 6.05, dy + 2.3, CZ - 6.05)
  staticRoot.add(rod)
}
// ===== ЭТАЖ 8 (типовой): перекрытие/клетка/перегородки + лестница 7→9 =====
{
  const k = 8, L = LVL(k)
  for (const cz of [422.6, 424.2, 429.0, 431.2, 433.0]) {
    const lim = Math.sqrt(Math.max(0.05, 6.3 * 6.3 - (cz - CZ) * (cz - CZ)))
    const f = Math.max(472.0, CX - lim), t = Math.min(484.0, CX + lim)
    if (t - f > 0.5) {
      const w = new THREE.Mesh(boxGeo, concreteM)
      w.scale.set(t - f, 0.2, 1.7)
      w.position.set((f + t) / 2, L - 0.1, cz)
      staticRoot.add(w)
    }
  }
  const shWall = (axis, c, from, to) => {
    const w = new THREE.Mesh(boxGeo, partM)
    if (axis === 'z') { w.scale.set(0.3, 3.0, to - from); w.position.set(c, L + 1.5, (from + to) / 2) }
    else { w.scale.set(to - from, 3.0, 0.3); w.position.set((from + to) / 2, L + 1.5, c) }
    staticRoot.add(w)
  }
  shWall('z', 475.8, 424.0, 427.0)
  shWall('z', 471.6, 424.0, 427.0)
  shWall('x', 424.0, 471.6, 475.8)
  shWall('x', 427.0, 471.6, 473.45); shWall('x', 427.0, 474.55, 475.8)
  const lint2 = new THREE.Mesh(boxGeo, partM)
  lint2.scale.set(1.1, 0.9, 0.3); lint2.position.set(474.0, L + 2.55, 427.0)
  staticRoot.add(lint2)
  shWall('x', 429.0, 472.5, 478.05); shWall('x', 429.0, 479.15, 483.5)
  const lint3 = new THREE.Mesh(boxGeo, partM)
  lint3.scale.set(1.1, 0.9, 0.3); lint3.position.set(478.6, L + 2.55, 429.0)
  staticRoot.add(lint3)
  shWall('z', 479.9, 432.0, 434.3)
  shWall('z', 479.9, 429.3, 431.45); shWall('z', 479.9, 431.9, 434.3)
  shWall('z', 479.9, 422.6, 425.45); shWall('z', 479.9, 426.55, 429.0)
  for (const [lx, lz, ax] of [[475.82, 425.5, 0], [478, 422.6, 1]]) {
    const lm = new THREE.Mesh(boxGeo, lampM)
    lm.scale.set(ax ? 0.7 : 0.12, 0.18, ax ? 0.12 : 0.7)
    lm.position.set(lx, L + 2.42, lz)
    staticRoot.add(lm)
  }
  const pr1 = new THREE.Mesh(boxGeo, plankM); pr1.scale.set(1.2, 0.15, 1.0); pr1.position.set(483.5, L + 0.08, 433.5); staticRoot.add(pr1)
  const pr2 = new THREE.Mesh(boxGeo, zincM); pr2.scale.set(1.1, 0.35, 0.5); pr2.position.set(483.2, L + 0.18, 423.8); staticRoot.add(pr2)
  // ЛЕСТНИЦА (этажи 7/8/9 — зигзаг виден целиком)
  const stepBox = (cx, cz, topY) => {
    const m = new THREE.Mesh(boxGeo, stepM)
    m.scale.set(1.15, 0.3, 0.45)
    m.position.set(cx, topY - 0.15, cz)
    m.castShadow = hi
    staticRoot.add(m)
  }
  const platBox = (cx, cz, topY, sx, sz) => {
    const m = new THREE.Mesh(boxGeo, stepM)
    m.scale.set(sx, 0.3, sz)
    m.position.set(cx, topY - 0.15, cz)
    staticRoot.add(m)
  }
  for (const kk of [7, 8, 9]) {
    const Lk = LVL(kk)
    for (let i = 0; i < 5; i++) stepBox(472.6, 425.7 - 0.45 * i, Lk + 0.3 * (i + 1))
    platBox(473.7, 423.4, Lk + 1.5, 4.6, 2.0)
    for (let i = 0; i < 5; i++) stepBox(474.8, 424.15 + 0.45 * i, Lk + 1.5 + 0.3 * (i + 1))
    platBox(473.7, 426.7, LVL(kk + 1), 4.6, 1.3)
  }
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.6, R - 0.6, 0.2, SEG), concreteM)
  fl.position.set(CX, L - 0.15, CZ); fl.receiveShadow = hi
  staticRoot.add(fl)
}
window.__root = staticRoot
window.__done = true
</script>`

const srv = http.createServer((q, s) => {
  const p = (q.url || '/').split('?')[0]
  if (p === '/') { s.writeHead(200, ['Content-Type', 'text/html']); s.end(HTML); return }
  if (p === '/three.mjs') { s.writeHead(200, ['Content-Type', 'text/javascript']); s.end(fs.readFileSync('/home/z/my-project/node_modules/three/build/three.module.js')); return }
  if (p === '/three.core.js') { s.writeHead(200, ['Content-Type', 'text/javascript']); s.end(fs.readFileSync('/home/z/my-project/node_modules/three/build/three.core.js')); return }
  s.writeHead(404); s.end('no')
}).listen(0, async () => {
  const port = srv.address().port
  const br = await chromium.launch()
  const pg = await br.newPage({ viewport: { width: 1024, height: 768 } })
  pg.on('pageerror', e => { console.log('PAGEERROR:', String(e).slice(0, 300)); process.exit(1) })
  pg.on('console', m => { const t = m.text(); if (!t.includes('Slow')) console.log('CONSOLE:', t.slice(0, 200)) })
  await pg.goto('http://localhost:' + port + '/')
  await pg.waitForFunction('window.__done === true', null, { timeout: 30000 })
  const set = (x, y, z, tx, ty, tz) => pg.evaluate(([x, y, z, tx, ty, tz]) => {
    window.__cam.position.set(x, y, z)
    window.__cam.lookAt(tx, ty, tz)
    window.__render()
    return true
  }, [x, y, z, tx, ty, tz])
  // 1. far — общий вид (юго-восток сверху, как скрин юзера)
  await set(538, G0 + 42, 496, 478, G0 + 33, 428)
  await pg.waitForTimeout(400)
  await pg.screenshot({ path: '/home/z/my-project/download/v225_proof_far.png' })
  // 2. mid — фасад с юга (окна/ленты/стилобат/вход)
  await set(474, G0 + 6, 470, 478, G0 + 20, 428)
  await pg.waitForTimeout(400)
  await pg.screenshot({ path: '/home/z/my-project/download/v225_proof_mid.png' })
  // 3. interior — РАЗРЕЗ: скрыть южную полуоболочку (сегменты фасада
  //    юга + стилобат юга), камера с юга на уровне глаз 8-го (33.1)
  await pg.evaluate(() => {
    window.__root.traverse(o => {
      if (!o.isMesh) return
      const p = o.position
      if (p.z > 434.5 && p.y < 60) o.visible = false
    })
    return true
  })
  await set(478, 33.1, 446, 474, 31.9, 425.5)
  await pg.waitForTimeout(400)
  await pg.screenshot({ path: '/home/z/my-project/download/v225_proof_interior.png' })
  // 4. top — крыша-диск (парапет/будка/вент)
  await set(496, G0 + 92, 458, 478, G0 + 69, 428)
  await pg.waitForTimeout(400)
  await pg.screenshot({ path: '/home/z/my-project/download/v225_proof_top.png' })
  console.log('SHOTS OK')
  await br.close(); srv.close(); process.exit(0)
})
const G0 = 10.5
