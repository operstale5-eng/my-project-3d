// v228_proof.js — пруф «КОЛЬЦО»: сплошные полы-диски с вырезом
// лестничной клетки (код world.ts 1:1). 3 кадра:
// 1) interior mid-floor: стоя на 5-м этаже, вид на пол+потолок
// 2) hole view: вид вверх через дыру лестничной клетки
// 3) hole grid: численный тест — сетка лучей «заполнено/пусто»
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'

const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"./three.module.js"}}</script>
<style>body{margin:0}canvas{display:block}</style></head><body><canvas id="c"></canvas>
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
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30
scene.add(sun)
const cam = new THREE.PerspectiveCamera(60, 1024 / 768, 0.1, 500)
window.__cam = cam
window.__render = () => renderer.render(scene, cam)

// ===== константы (как в world.ts) =====
const G = 10.5, CX = 478, CZ = 428, R = 7.5
const FLOOR_H = 3, FLOORS = 22
const SEG = 24
const concreteM = new THREE.MeshLambertMaterial({ color: 0x9b958a })
const hi = true
const staticRoot = new THREE.Group(); scene.add(staticRoot)
const LVL = (k) => G + 3 * (k - 1)

const ground = new THREE.Mesh(new THREE.CylinderGeometry(46, 46, 1, 48), new THREE.MeshLambertMaterial({ color: 0x6a8a4a }))
ground.position.set(CX, G - 0.5, CZ); ground.receiveShadow = true
scene.add(ground)

// ==== СПЛОШНЫЕ ПОЛЫ v228: строки-плиты (код world.ts 1:1) ====
const rr = R - 0.45
const slabs = []
const hx0 = 471.0, hx1 = 476.5
const hz0 = 422.5, hz1 = 427.5
for (let k = 2; k <= 22; k++) {
  const L = LVL(k)
  for (let zs = 420.5; zs < 435.5; zs += 0.5) {
    const zMid = zs + 0.25
    const dz = zMid - CZ
    if (Math.abs(dz) > rr - 0.2) continue
    const lim = Math.sqrt(Math.max(0, rr * rr - dz * dz)) + 0.3
    const inHole = (zs + 0.5 > hz0 + 1e-9 && zs < hz1 - 1e-9)
    const ranges = inHole
      ? [[CX - lim, Math.min(hx0, CX + lim)], [Math.max(hx1, CX - lim), CX + lim]]
      : [[CX - lim, CX + lim]]
    for (const [x0, x1] of ranges) {
      if (x1 - x0 < 0.05) continue
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.2, 0.5), concreteM)
      m.position.set((x0 + x1) / 2, L - 0.1, zMid)
      m.castShadow = true; m.receiveShadow = true
      staticRoot.add(m)
      if (k === 5) slabs.push(m)
    }
  }
}
// slabs — только 5-й этаж для теста лучей
// стены клетки (визуально — чтобы дыра читалась как «комната»)
const wallM = new THREE.MeshLambertMaterial({ color: 0x8f897d })
const SHX0 = 471.6, SHX1 = 475.8
const SHZ0 = 424.0, SHZ1 = 427.0
for (let k = 1; k <= 22; k++) {
  const L = LVL(k)
  for (const [wx, wz, ww, wd] of [
    [SHX0, (SHZ0+SHZ1)/2, 0.3, SHZ1-SHZ0],
    [SHX1, (SHZ0+SHZ1)/2, 0.3, SHZ1-SHZ0],
    [(SHX0+SHX1)/2, SHZ0, SHX1-SHX0, 0.3],
  ]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(ww, 3.0, wd), wallM)
    w.position.set(wx, L + 1.5, wz)
    w.castShadow = hi
    staticRoot.add(w)
  }
}
// внешние стены башни (полупрозрачные изнутри не нужно — просто
// цилиндр-оболочка с вырезом, чтобы видеть интерьер)
const shell = new THREE.Mesh(
  new THREE.CylinderGeometry(R, R, FLOOR_H * FLOORS, SEG, 1, true),
  new THREE.MeshLambertMaterial({ color: 0xa39a86, side: THREE.BackSide })
)
shell.position.set(CX, G + (FLOOR_H * FLOORS) / 2, CZ)
staticRoot.add(shell)

// ===== ЧИСЛЕННЫЙ ТЕСТ: сетка лучей на 5-м этаже (L=22.5) =====
{
  staticRoot.updateMatrixWorld(true)   // Raycaster использует matrixWorld
  const L5 = LVL(5)
  const ray = new THREE.Raycaster()
  let filled = 0, emptyInHole = 0, emptyTotal = 0
  for (let xi = CX - rr; xi <= CX + rr; xi += 0.35) {
    for (let zi = CZ - rr; zi <= CZ + rr; zi += 0.35) {
      const d = Math.hypot(xi - CX, zi - CZ)
      if (d > rr - 0.05) continue
      ray.set(new THREE.Vector3(xi, L5 + 2, zi), new THREE.Vector3(0, -1, 0))
      const hit = ray.intersectObjects(slabs, false)
      const inHole = (xi >= 471.0 && xi <= 476.4 && zi >= 422.4 && zi <= 427.5)
      if (hit.length) { filled++ }
      else { emptyTotal++; if (inHole) emptyInHole++ }
    }
  }
  window.__grid = { filled, emptyTotal, emptyInHole }
  console.log('[grid] filled=' + filled + ' empty=' + emptyTotal + ' emptyInHole=' + emptyInHole)
}
window.__ready = true
</script></body></html>`

writeFileSync('/home/z/my-project/public/debug/v228_proof.html', html)

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1024, height: 768 } })
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 250)))
page.on('console', m => { if (m.type() === 'error') console.log('[console-err]', m.text().slice(0, 250)) })
await page.goto('http://localhost:8123/debug/v228_proof.html')
await page.waitForFunction('window.__ready === true', { timeout: 30000 })

const shots = [
  // интерьер 5-го этажа (L=22.5): пол + потолок + дыра-клетка у СЗ
  { name: 'v228_interior_floor', cam: [480, 24.2, 431], look: [475, 23.5, 425] },
  // вид вверх с 3-го через дыру (лестница)
  { name: 'v228_hole_up', cam: [474, 18.2, 424], look: [474, 40, 424] },
  // вид вниз с 10-го на пол 5-го (ровный диск)
  { name: 'v228_floor_down', cam: [483, 39.2, 433], look: [478, 25, 428] },
]
for (const sh of shots) {
  await page.evaluate(([cam, look]) => {
    window.__cam.position.set(...cam)
    window.__cam.lookAt(...look)
    window.__render()
  }, [sh.cam, sh.look])
  await page.screenshot({ path: `/home/z/my-project/download/${sh.name}.jpg`, type: 'jpeg', quality: 82 })
  console.log('кадр:', sh.name)
}
const grid = await page.evaluate(() => window.__grid)
console.log('GRID:', JSON.stringify(grid))
await browser.close()
console.log('OK')
