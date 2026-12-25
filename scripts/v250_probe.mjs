// v250_probe.mjs — контакт-листы трёх новых транспортных моделей
// (c17 / hm_airplane / polaris_850) в 4 ракурсах × повороты-кандидаты.
// Кадры → download/.orient250/<ключ>_<rot>_<вид>.jpg; итог — JPEG-листы.
// Запуск: node scripts/v250_probe.mjs
import { build } from 'esbuild'
import { writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const ROOT = '/home/z/my-project'
const WEB = path.join(ROOT, 'desktop-web')
const OUT = path.join(ROOT, 'download', '.orient250') + '/'
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

// повороты-кандидаты (градусы, XYZ эйлеры): у каждой модели своя исходная
// ориентация — C-17: фюзеляж по X (нос в минус X); HM: по X, нос -X,
// Y вниз головой (min.y=-2.57 при центре 0); Polaris: длинная ось Z,
// нос в +Z? (высота 169 у.е. — лежит на боку или Z-up конверсия)
const JOBS = JSON.parse(process.env.JOBS || '{}')
const VIEWS = ['eye', 'side', 'top', 'front']

const entry = `
import * as THREE from 'three'
import { getGLTFLoader } from '../src/lib/game/gltfLoaders'

const q = new URLSearchParams(location.search)
const key = q.get('key')!
const [x, y, z] = (q.get('rot') || '0,0,0').split(',').map(Number)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x8fb3d9)
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 8000)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(1)
document.body.appendChild(renderer.domElement)
scene.add(new THREE.HemisphereLight(0xd6e8ff, 0x5f7048, 1.4))
const sun = new THREE.DirectionalLight(0xfff1d6, 2.0); sun.position.set(3, 6, 2); scene.add(sun)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x5b7740 }))
ground.rotation.x = -Math.PI / 2; scene.add(ground)

const holder = new THREE.Group(); scene.add(holder)
holder.rotation.set(x * Math.PI / 180, y * Math.PI / 180, z * Math.PI / 180)
const loader = getGLTFLoader()
loader.load('/models/vehicles/' + key + '.glb', g => {
  const root = new THREE.Group(); root.add(g.scene)
  holder.add(root)
  // НОРМАЛИЗАЦИЯ как в game.ts/vehicles3d: масштаб к targetL, низ на 0
  const bb = new THREE.Box3().setFromObject(root)
  const sz = bb.getSize(new THREE.Vector3())
  const target = key === 'c17' ? 53 : (key === 'hm_airplane' ? 8 : 3)
  const s = target / Math.max(sz.x, sz.z)
  root.scale.setScalar(s)
  const bb2 = new THREE.Box3().setFromObject(root)
  const c = bb2.getCenter(new THREE.Vector3())
  root.position.set(-c.x, -bb2.min.y, -c.z)
  ;(window as any).__ready = true
  ;(window as any).__bbox = bb2.getSize(new THREE.Vector3()).toArray().map(v => +v.toFixed(2))
}, undefined, e => { (window as any).__err = String(e) })

;(window as any).__shot = () => (renderer as any).domElement.toDataURL('image/jpeg', 0.82)
;(window as any).__view = (name: string) => {
  const b = (window as any).__bbox || [10, 5, 10]
  const L = Math.max(b[0], b[1], b[2])
  const d = L * 1.35
  if (name === 'eye') camera.position.set(d * 0.5, L * 0.35, d * 0.8)
  if (name === 'side') camera.position.set(d, L * 0.3, 0)
  if (name === 'top') camera.position.set(0.01, d * 1.4, 0.01)
  if (name === 'front') camera.position.set(0, L * 0.3, d)
  camera.lookAt(0, b[1] * 0.35, 0)
}
function tick() { requestAnimationFrame(tick); renderer.render(scene, camera) }
tick()
`
writeFileSync(path.join(ROOT, 'scripts', 'v250_probe_entry.ts'), entry)
await build({
  entryPoints: [path.join(ROOT, 'scripts', 'v250_probe_entry.ts')],
  bundle: true, format: 'esm', target: 'es2022', outfile: path.join(WEB, '_probe250.js'), logLevel: 'error',
})
writeFileSync(path.join(WEB, '_probe250.html'),
  '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0"><script type="module" src="_probe250.js"></script></body></html>')
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
for (const [key, rots] of Object.entries(JOBS)) {
  for (const rot of rots) {
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } })
    await page.goto(`http://127.0.0.1:8090/_probe250.html?key=${key}&rot=${rot}`, { waitUntil: 'domcontentloaded' })
    let ok = false, err = ''
    for (let i = 0; i < 90 && !ok; i++) {
      const st = await page.evaluate(() => ({ r: window.__ready, e: window.__err })).catch(() => null)
      if (st?.e) { err = st.e; break }
      if (st?.r) ok = true
      else await sleep(500)
    }
    if (!ok) { console.log(`${key} ${rot}: НЕ ЗАГРУЗИЛСЯ ${err.slice(0, 80)}`); await page.close().catch(() => {}); continue }
    for (const v of VIEWS) {
      await page.evaluate(vv => window.__view(vv), v)
      await sleep(350)
      const data = await page.evaluate(() => window.__shot())
      writeFileSync(`${OUT}${key}_${rot.replace(/,/g, '_')}_${v}.jpg`, Buffer.from(data.split(',')[1], 'base64'))
    }
    const bbox = await page.evaluate(() => window.__bbox)
    console.log(`${key} ${rot}: bbox ${JSON.stringify(bbox)}`)
    await page.close().catch(() => {})
  }
}
await browser.close()
console.log('КАДРЫ ГОТОВЫ:', OUT)
