// v227_proof.js — пруф «КОЛЬЦА» после апгрейда фасада:
// 1) панельная canvas-текстура 512px (4 варианта, окна/заколочено/
//    глухая), 2) балконы-ленты на кажд. 3-м этаже, 3) вход-витраж
//    с вывеской «КОЛЬЦО», 4) кадры far/mid/entrance/balcony/texture.
// Запуск: node scripts/v227_proof.js (playwright chromium, порт 3000 next dev не нужен)
import { chromium } from 'playwright'

const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>body{margin:0;background:#111}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"./three.module.js"}}</script>
</head><body><canvas id="c"></canvas>
<script type="module">
import * as THREE from 'three'
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true })
renderer.setSize(1024, 768)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.shadowMap.enabled = true
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9db4c8)
scene.add(new THREE.HemisphereLight(0xf5f8ff, 0x5a6a4a, 1.05))
const sun = new THREE.DirectionalLight(0xffe8c0, 1.3)
sun.position.set(70, 110, 55); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048)
sun.shadow.camera.left = -40; sun.shadow.camera.right = 40
sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -40
scene.add(sun)
const cam = new THREE.PerspectiveCamera(50, 1024 / 768, 0.1, 2000)
window.__cam = cam
window.__render = () => renderer.render(scene, cam)

// ===== константы (как в world.ts) =====
const G = 10.5, CX = 478, CZ = 428, R = 7.5
const FLOOR_H = 3, FLOORS = 22
const SEG = 24, SEGANG = Math.PI * 2 / SEG
const SEG_LEN = 2 * Math.PI * R / SEG
const boxGeo = new THREE.BoxGeometry(1, 1, 1)
const lam = (c) => new THREE.MeshLambertMaterial({ color: c })
const concreteM = lam(0x9b958a), concreteDkM = lam(0x7c766c)
const steelM = lam(0x62666c), steelDkM = lam(0x474b52)
const darkM = new THREE.MeshBasicMaterial({ color: 0x14171b })
const staticRoot = new THREE.Group(); scene.add(staticRoot)
const hi = true

const ground = new THREE.Mesh(new THREE.CylinderGeometry(46, 46, 1, 48), lam(0x6a8a4a))
ground.position.set(CX, G - 0.5, CZ); ground.receiveShadow = true
scene.add(ground)

// ===== фасад-canvas v227 (код world.ts 1:1) =====
const facadeTex2 = (variant) => {
  const cv = document.createElement('canvas')
  cv.width = 512; cv.height = 512
  const fc = cv.getContext('2d')
  const base = ['#a39a86', '#b5ab93', '#968d7c', '#aca08a'][variant % 4]
  const joint = ['#847c6c', '#7a7264'][variant % 2]
  fc.fillStyle = base; fc.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 2600; i++) {
    fc.fillStyle = \`rgba(\${60 + (i * 7) % 40},\${55 + (i * 5) % 35},\${48 + (i * 3) % 28},0.07)\`
    fc.fillRect((i * 173) % 512, (i * 311) % 512, 3, 3)
  }
  for (let y = 0; y < 512; y += 256) {
    const beltY = y + 232
    fc.fillStyle = joint; fc.fillRect(0, beltY, 512, 22)
    fc.fillStyle = 'rgba(0,0,0,0.13)'; fc.fillRect(0, beltY + 22, 512, 5)
    fc.fillStyle = 'rgba(255,244,220,0.16)'; fc.fillRect(0, beltY - 4, 512, 4)
    for (const wo of [0.155, 0.5, 0.845]) {
      const wx = wo * 512 - 34, wy = y + 52
      fc.fillStyle = joint; fc.fillRect(wx - 10, wy + 128, 88, 12)
      fc.fillStyle = 'rgba(0,0,0,0.22)'; fc.fillRect(wx - 10, wy + 140, 88, 4)
      const roll = (wx * 31 + y * 17 + variant * 53) % 20
      if (roll < 4) {
        fc.fillStyle = '#20242a'; fc.fillRect(wx, wy, 68, 128)
        fc.save(); fc.translate(wx + 34, wy + 64); fc.rotate(0.5)
        fc.fillStyle = '#6e5a3c'; fc.fillRect(-58, -7, 116, 14)
        fc.restore()
        fc.save(); fc.translate(wx + 34, wy + 64); fc.rotate(-0.55)
        fc.fillStyle = '#7a6544'; fc.fillRect(-58, -6, 116, 12)
        fc.restore()
        fc.fillStyle = '#5c4a30'; fc.fillRect(wx - 2, wy - 4, 72, 8)
      } else if (roll < 7) {
        fc.fillStyle = 'rgba(0,0,0,0.10)'; fc.fillRect(wx - 6, wy - 6, 80, 140)
        fc.strokeStyle = 'rgba(70,64,54,0.5)'; fc.lineWidth = 3
        fc.strokeRect(wx - 6, wy - 6, 80, 140)
      } else {
        const grd = fc.createLinearGradient(0, wy, 0, wy + 128)
        grd.addColorStop(0, '#2e3b46'); grd.addColorStop(0.55, '#1d2530'); grd.addColorStop(1, '#141a22')
        fc.fillStyle = grd; fc.fillRect(wx, wy, 68, 128)
        fc.fillStyle = 'rgba(190,215,235,0.20)'; fc.fillRect(wx + 4, wy + 4, 26, 44)
        fc.fillStyle = 'rgba(190,215,235,0.10)'; fc.fillRect(wx + 36, wy + 8, 22, 30)
        fc.strokeStyle = '#4c4a44'; fc.lineWidth = 4; fc.strokeRect(wx, wy, 68, 128)
        fc.fillStyle = '#6a6458'; fc.fillRect(wx + 32, wy, 4, 128)
        fc.fillRect(wx, wy + 62, 68, 3)
      }
    }
    for (const jx of [0.325, 0.675]) {
      fc.fillStyle = 'rgba(0,0,0,0.10)'; fc.fillRect(jx * 512 - 3, y, 6, 232)
      fc.fillStyle = 'rgba(255,244,220,0.10)'; fc.fillRect(jx * 512 + 3, y, 3, 232)
    }
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  return tex
}
// 24 сегмента v227 (4 варианта + repeat 11)
for (let s = 0; s < SEG; s++) {
  const a = (s + 0.5) * SEGANG - Math.PI / 2
  const ftex = facadeTex2(s)
  ftex.repeat.set(1, FLOORS / 2)
  const w = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ map: ftex }))
  w.scale.set(SEG_LEN * 1.24, FLOOR_H * FLOORS, 0.4)
  w.position.set(CX + Math.cos(a) * R, G + (FLOOR_H * FLOORS) / 2, CZ + Math.sin(a) * R)
  w.rotation.y = -a - Math.PI / 2
  w.castShadow = hi; w.receiveShadow = hi
  staticRoot.add(w)
}
// 4 ленты-шахты
for (const a of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
  const band = new THREE.Mesh(boxGeo, concreteDkM)
  band.scale.set(1.15, FLOOR_H * FLOORS - 1, 0.14)
  band.position.set(CX + Math.cos(a) * (R + 0.28), G + (FLOOR_H * FLOORS - 1) / 2, CZ + Math.sin(a) * (R + 0.28))
  band.rotation.y = -a - Math.PI / 2
  band.castShadow = hi
  staticRoot.add(band)
}
// v227: БАЛКОНЫ-ЛЕНТЫ (каждый 3-й этаж, кроме юга на нижних)
{
  const balcM = new THREE.MeshLambertMaterial({ color: 0x8f887a })
  for (let k = 3; k <= 21; k += 3) {
    const ly = G + 3 * (k - 1) - 0.02
    for (let s = 0; s < SEG; s++) {
      if (k <= 6 && s >= 11 && s <= 13) continue
      const a = (s + 0.5) * SEGANG - Math.PI / 2
      const bf = new THREE.Mesh(boxGeo, balcM)
      bf.scale.set(SEG_LEN * 1.14, 0.16, 1.1)
      bf.position.set(CX + Math.cos(a) * (R + 0.55), ly, CZ + Math.sin(a) * (R + 0.55))
      bf.rotation.y = -a - Math.PI / 2
      bf.castShadow = hi; bf.receiveShadow = hi
      staticRoot.add(bf)
      for (const rp of [0.28, 0.55, 0.82]) {
        const bar = new THREE.Mesh(boxGeo, steelM)
        bar.scale.set(SEG_LEN * 1.06, 0.045, 0.045)
        bar.position.set(CX + Math.cos(a) * (R + 1.05), ly + rp, CZ + Math.sin(a) * (R + 1.05))
        bar.rotation.y = -a - Math.PI / 2
        staticRoot.add(bar)
      }
      const rail = new THREE.Mesh(boxGeo, steelDkM)
      rail.scale.set(SEG_LEN * 1.1, 0.07, 0.09)
      rail.position.set(CX + Math.cos(a) * (R + 1.05), ly + 0.92, CZ + Math.sin(a) * (R + 1.05))
      rail.rotation.y = -a - Math.PI / 2
      rail.castShadow = hi
      staticRoot.add(rail)
      const apr = new THREE.Mesh(boxGeo, balcM)
      apr.scale.set(SEG_LEN * 1.14, 0.5, 0.08)
      apr.position.set(CX + Math.cos(a) * (R + 1.05), ly - 0.3, CZ + Math.sin(a) * (R + 1.05))
      apr.rotation.y = -a - Math.PI / 2
      staticRoot.add(apr)
    }
  }
}
// стилобат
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
// барабан
{
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.3, R + 0.3, 3, SEG, 1, true), concreteM)
  drum.position.set(CX, G + 67.5, CZ); drum.castShadow = hi
  staticRoot.add(drum)
}
// КРЫША-диск
{
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.5, R - 0.5, 0.35, SEG), concreteM)
  slab.position.set(CX, G + 68.83, CZ); slab.castShadow = hi; slab.receiveShadow = hi
  staticRoot.add(slab)
  for (let s = 0; s < SEG; s++) {
    if (s === 12) continue
    const a = (s + 0.5) * SEGANG - Math.PI / 2
    const pw = new THREE.Mesh(boxGeo, concreteDkM)
    pw.scale.set(SEG_LEN * 1.32, 1.1, 0.22)
    pw.position.set(CX + Math.cos(a) * (R - 0.15), G + 69.6, CZ + Math.sin(a) * (R - 0.15))
    pw.rotation.y = -a - Math.PI / 2
    staticRoot.add(pw)
  }
}
// v227: ВХОД-ВИТРАЖ + крыльцо + вывеска «КОЛЬЦО»
{
  const dr = new THREE.Mesh(boxGeo, darkM)
  dr.scale.set(2.8, 2.6, 0.5)
  dr.position.set(CX, G + 1.4, CZ + R + 0.02)
  staticRoot.add(dr)
  for (let gi = 0; gi < 4; gi++) {
    const gl = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({
      color: gi === 1 || gi === 2 ? 0xf3d598 : 0xe8c26a,
    }))
    gl.scale.set(1.1, 0.98, 0.08)
    gl.position.set(CX + (gi % 2 === 0 ? -0.58 : 0.58), G + 0.62 + Math.floor(gi / 2) * 1.04, CZ + R + 0.05)
    staticRoot.add(gl)
  }
  for (const s of [-1, 1]) {
    const jamb = new THREE.Mesh(boxGeo, steelDkM)
    jamb.scale.set(0.16, 2.8, 0.5)
    jamb.position.set(CX + s * 1.55, G + 1.4, CZ + R + 0.06)
    staticRoot.add(jamb)
  }
  const mull = new THREE.Mesh(boxGeo, steelDkM)
  mull.scale.set(0.08, 2.2, 0.42)
  mull.position.set(CX, G + 1.3, CZ + R + 0.05)
  staticRoot.add(mull)
  for (let si = 0; si < 2; si++) {
    const st = new THREE.Mesh(boxGeo, concreteM)
    st.scale.set(4.4 - si * 0.5, 0.18, 1.5 - si * 0.45)
    st.position.set(CX, G + 0.09 - si * 0.17, CZ + R + 1.05 + si * 0.4)
    st.receiveShadow = hi
    staticRoot.add(st)
  }
  const lint = new THREE.Mesh(boxGeo, steelDkM)
  lint.scale.set(4.0, 0.2, 1.3)
  lint.position.set(CX, G + 3.0, CZ + R + 0.35)
  lint.castShadow = hi
  staticRoot.add(lint)
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(boxGeo, steelM)
    pole.scale.set(0.1, 2.9, 0.1)
    pole.position.set(CX + s * 1.8, G + 1.45, CZ + R + 0.9)
    pole.castShadow = hi
    staticRoot.add(pole)
  }
  const cv2 = document.createElement('canvas')
  cv2.width = 640; cv2.height = 124
  const gc2 = cv2.getContext('2d')
  gc2.fillStyle = '#1c2128'; gc2.fillRect(0, 0, 640, 124)
  gc2.fillStyle = '#f3d598'
  gc2.font = 'bold 44px Arial'; gc2.textAlign = 'center'; gc2.textBaseline = 'middle'
  gc2.fillText('ЖИЛОЙ КОМПЛЕКС «КОЛЬЦО»', 320, 62)
  const signTex = new THREE.CanvasTexture(cv2); signTex.colorSpace = THREE.SRGBColorSpace
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.62), new THREE.MeshBasicMaterial({ map: signTex }))
  sign.position.set(CX, G + 3.45, CZ + R + 0.5)
  staticRoot.add(sign)
}
window.__ready = true
</script></body></html>`

import { writeFileSync, mkdirSync } from 'node:fs'
mkdirSync('/home/z/my-project/public/debug', { recursive: true })
writeFileSync('/home/z/my-project/public/debug/v227_proof.html', html)

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--no-sandbox', '--allow-file-access-from-files'] })
const page = await browser.newPage({ viewport: { width: 1024, height: 768 } })
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
await page.goto('file:///home/z/my-project/public/debug/v227_proof.html')
await page.waitForFunction('window.__ready === true', { timeout: 30000 })

const shots = [
  // far: вся башня
  { name: 'v227_koltso_far', cam: [538, 55.5, 513], look: [478, 40.5, 428] },
  // mid-юг: фасад с балконами и входом
  { name: 'v227_koltso_entrance', cam: [478, 16.5, 462], look: [478, 18.5, 428] },
  // low-angle: балконы-ленты крупно (северо-запад)
  { name: 'v227_koltso_balconies', cam: [456, 32.5, 402], look: [478, 40.5, 428] },
  // верх: барабан/крыша/парапет
  { name: 'v227_koltso_top', cam: [508, 92.5, 468], look: [478, 76.5, 428] },
]
for (const sh of shots) {
  await page.evaluate(([cam, look]) => {
    window.__cam.position.set(...cam)
    window.__cam.lookAt(...look)
    window.__render()
  }, [sh.cam, sh.look])
  await page.screenshot({ path: `/home/z/my-project/download/${sh.name}.jpg`, type: 'jpeg', quality: 80 })
  console.log('кадр:', sh.name)
}
await browser.close()
console.log('OK: 4 кадра в download/')
