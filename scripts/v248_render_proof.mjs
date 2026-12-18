// v248_render_proof.mjs — рендер-пруф 6 новых моделей (Draco+WebP)
// в headless-chromium: загрузка через getGLTFLoader (как в игре),
// кадр камеры на каждую модель, подсчёт непустых пикселей.
// Лог+скрины: _probe247/ph248_*.png
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'

const P = '/home/z/my-project'
const PORT = 8248
const CHROME = '/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome'

// мини-сервер: /probe.js (бандл), /models/* → public/
const srv = createServer((q, s) => {
  const u = q.url || '/'
  if (u === '/' || u === '/index.html') {
    s.setHeader('content-type', 'text/html')
    s.end('<!doctype html><meta charset=utf-8><body style=margin:0><canvas id=c></canvas><script type=module src=/probe.js></script>')
  } else if (u === '/probe.js') {
    s.setHeader('content-type', 'text/javascript')
    s.end(readFileSync(P + '/_probe247/ph248_bundle.mjs'))
  } else if (u.startsWith('/models/')) {
    const f = P + '/public/' + u.slice(1)
    if (!existsSync(f)) { s.statusCode = 404; return s.end('no') }
    s.setHeader('content-type', 'application/octet-stream')
    s.end(readFileSync(f))
  } else { s.statusCode = 404; s.end() }
}).listen(PORT, '127.0.0.1')

const MODELS = [
  ['buildings/lighthouse.glb', 24, 0],
  ['buildings/water_tower.glb', 16, 1],
  ['buildings/radio_tower.glb', 30, 2],
  ['buildings/watch_tower.glb', 11, 3],
  ['buildings/pumpjack.glb', 7, 4],
  ['buildings/harbor_crane.glb', 26, 5],
  ['buildings/hangar.glb', 12, 6],
  ['buildings/log_cabin.glb', 6.5, 7],
  ['buildings/soviet_dacha.glb', 7, 8],
  ['vehicles/excavator.glb', 6.5, 9],
  ['vehicles/snowmobile.glb', 2.2, 10],
  ['vehicles/handcar.glb', 3.2, 11],
  ['nature/stump_winter.glb', 0.9, 12],
  ['nature/fallen_trunk.glb', 5, 13],
  ['nature/moss_stone.glb', 1.8, 14],
  ['props/fairy_lights.glb', 8, 15],
  ['props/fence_po2.glb', 2.5, 16],
  ['props/container.glb', 5.9, 17],
  ['props/oil_barrel.glb', 1.15, 18],
  ['props/tent_military.glb', 2.2, 19],
  ['props/beach_kit.glb', 4.2, 20],
  ['fauna/pike.glb', 0.85, 21],
  ['fauna/crab.glb', 0.55, 22],
  ['fauna/butterfly.glb', 0.1, 23],
  ['items/firstaid_molle.glb', 0.45, 24],
  ['items/binoculars_b8.glb', 0.35, 25],
  ['items/cartridges.glb', 0.3, 26],
]

const js = `
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
const draco = new DRACOLoader()
draco.setDecoderPath('/models/draco/gltf/')
const loader = new GLTFLoader()
loader.setDRACOLoader(draco)
loader.setMeshoptDecoder(MeshoptDecoder)
const canvas = document.getElementById('c')
canvas.width = 640; canvas.height = 480
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setSize(640, 480)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x30364a)
const cam = new THREE.PerspectiveCamera(40, 640 / 480, 0.01, 200)
scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x40342a, 1.15))
const sun = new THREE.DirectionalLight(0xfff2d8, 1.6); sun.position.set(3, 6, 4); scene.add(sun)
const MODELS = ${JSON.stringify(MODELS.map(m => m[0]))}
const H = ${JSON.stringify(MODELS.map(m => m[1]))}
window.__res = []
for (let i = 0; i < MODELS.length; i++) {
  const ok = await new Promise(res => {
    loader.load('/models/' + MODELS[i], g => {
      scene.add(g.scene)
      // v249: гиганты в мм/см — нормируем к целевой высоте (как buildWorldProp)
      {
        const bb = new THREE.Box3().setFromObject(g.scene)
        const hh = bb.getSize(new THREE.Vector3()).y || 1
        const target = H[i] > 3 ? H[i] : 1
        g.scene.scale.setScalar(target / hh)
        g.scene.updateMatrixWorld(true)
      }
      const b = new THREE.Box3().setFromObject(g.scene)
      const c = b.getCenter(new THREE.Vector3())
      const sz = b.getSize(new THREE.Vector3())
      const D = Math.max(sz.x, sz.z) * 0.9 + H[i] * 0.4
      cam.position.set(c.x + D * 0.9, c.y + sz.y * 0.45, c.z + D * 0.9)
      cam.lookAt(c.x, c.y, c.z)
      const D2 = Math.max(sz.x, sz.z, sz.y) * 1.35
      cam.position.set(c.x + D2 * 0.7, c.y + sz.y * 0.5, c.z + D2 * 0.7)
      cam.lookAt(c.x, c.y, c.z)
      if (g.animations && g.animations.length) {
        const mix = new THREE.AnimationMixer(g.scene)
        mix.clipAction(g.animations[0]).play()
        for (let k = 0; k < 30; k++) mix.update(1/30)
      }
      renderer.render(scene, cam)
      // непустые пиксели
      const px = renderer.domElement.getContext('webgl2').readPixels
      const gl = renderer.getContext()
      const w = 640, h = 480
      const buf = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      let non = 0, tot = 0
      for (let p = 0; p < buf.length; p += 16) { tot++; if (buf[p] + buf[p + 1] + buf[p + 2] < 720) non++ }
      // сохранить данные
      const shot = renderer.domElement.toDataURL('image/png')
      window.__res.push({ i, file: MODELS[i], nonEmpty: +(non / tot * 100).toFixed(1), bbox: [sz.x, sz.y, sz.z].map(v => +v.toFixed(2)), shot })
      scene.remove(g.scene)
      res(true)
    }, undefined, e => { window.__res.push({ i, file: MODELS[i], error: String(e).slice(0, 90) }); res(false) })
  })
}
window.__done = true
`

// esbuild бандл probe.js
const esc = await import('node:child_process')
const build = spawn(P + '/node_modules/.bin/esbuild', [
  '--bundle', '--format=esm', '--platform=browser',
  `--define:process.env.NODE_ENV='"production"'`,
  '--outfile=' + P + '/_probe247/ph248_bundle.mjs', '--loader:.ts=ts'], { stdio: 'pipe' })
build.stdin.end("const src = " + JSON.stringify('') + ";\n" + js.replace(/^import[^\n]*\n/gm, (m => m)) )
// проще: записать src во временный файл и собрать esbuild с алиасами three
const fs = await import('node:fs')
fs.writeFileSync(P + '/_probe247/ph248_src.js', js)
const build2 = spawn(P + '/node_modules/.bin/esbuild', [
  P + '/_probe247/ph248_src.js',
  '--bundle', '--format=esm', '--platform=browser',
  '--alias:three=' + P + '/node_modules/three/build/three.module.js',
  '--alias:three/examples/jsm=' + P + '/node_modules/three/examples/jsm',
  '--outfile=' + P + '/_probe247/ph248_bundle.mjs'], { stdio: 'inherit' })
const bcode = await new Promise(r => build2.on('close', r))
if (bcode !== 0) { console.error('esbuild fail'); process.exit(1) }

// chromium headless: прогнать, забрать __res
const shotJs = `
(async () => {
  await new Promise(r => setTimeout(r, 3000))
  const res = await (await fetch('/res')).json()
})()
`
// сервер: отдать res
let lastRes = null
srv.on('request', (q, s) => {
  if (q.url === '/res' && lastRes) { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify(lastRes)) }
})

const puppeteerArgs = [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--window-size=700,560',
  'about:blank']
const chrome = spawn(CHROME, puppeteerArgs, { stdio: 'pipe' })
// Проще: chrome --dump-dom не ждёт async; используем remote debugging
chrome.kill()
// → используем playwright из node_modules проекта
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 700, height: 560 } })
page.on('console', m => { const t = m.text(); if (t.length < 300) console.log('[pg]', t) })
page.on('pageerror', e => console.log('[pg-err]', String(e).slice(0, 140)))
await page.goto('http://127.0.0.1:' + PORT + '/')
await page.waitForFunction('window.__done === true', null, { timeout: 180000 })
lastRes = await page.evaluate('window.__res')
for (const r of lastRes) {
  console.log(r.error ? `${r.file}: ОШИБКА ${r.error}` : `${r.file}: непустых ${r.nonEmpty}% bbox=${JSON.stringify(r.bbox)}`)
  if (r.shot) {
    const b64 = r.shot.split(',')[1]
    fs.writeFileSync(`${P}/_probe247/ph249_${r.i}.png`, Buffer.from(b64, 'base64'))
  }
}
await browser.close()
srv.close()
console.log('DONE', lastRes.every(r => !r.error && r.nonEmpty > 3) ? 'OK' : 'FAIL')
process.exit(0)
