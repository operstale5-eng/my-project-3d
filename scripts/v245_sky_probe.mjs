// v245_sky_probe.mjs — изолированная проверка неба v245: грузим
// ЛУНУ и КУПОЛ Млечного Пути в ПУСТОЙ странице (без игры — полный
// матч на SwiftShader в 4ГБ песочнице не выживает) и рендерим кадр
// ночного неба: луна NASA крупно + панорама галактики позади.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const PORT = 8093
const OUT = '/tmp/w245/sky'
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', '/home/z/my-project/desktop-web'], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))

const { chromium } = await import('/home/z/.npm-global/lib/node_modules/playwright/index.mjs')
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=1024',
    '--disable-dev-shm-usage', '--disable-audio-output'],
})
const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
page.on('console', m => console.log('[page]', m.text().slice(0, 160)))
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 200)))

const report = {}
try {
  // three.js из бандла: тянем как отдельный модуль нельзя (iife),
  // но three есть в node_modules — отдаём его через тот же сервер?
  // Проще: пустая страница + import из unpkg нельзя (нет сети у стр.).
  // Решение: копия three.module.js уже лежит в desktop-web? Нет.
  // Итог: берём THREE из самого app.js — он выставляет window.THREE?
  // Нет. Тогда рендерим ЧЕРЕЗ игру нельзя... делаем мини-страницу с
  // three из node_modules, поднятую тем же http.server — файл
  // скопируем в desktop-web/_test/ перед запуском.
  await page.goto(`http://127.0.0.1:${PORT}/_test_sky.html`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  // модуль (three + GLTFLoader) грузится асинхронно — ждём window.THREE
  await page.waitForFunction(() => !!(window).THREE && !!(window).THREE.GLTFLoader, { timeout: 30000 })
  const res = await page.evaluate(async () => {
    const THREE = window.THREE
    if (!THREE) return { err: 'THREE не найден' }
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x02040a)
    const cam = new THREE.PerspectiveCamera(60, 640 / 360, 0.1, 5000)
    const renderer = new THREE.WebGLRenderer({ antialias: false })
    renderer.setSize(640, 360)
    document.body.appendChild(renderer.domElement)
    // Draco-декодер
    const draco = new THREE.DRACOLoader()
    draco.setDecoderPath('/models/draco/gltf/')
    const loader = new THREE.GLTFLoader()
    loader.setDRACOLoader(draco)
    const load = url => fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url); return r.arrayBuffer() })
      .then(buf => new Promise((res, rej) => loader.parse(buf, '', res, rej)))
    const out = { moon: null, milky: null }
    try {
      const g = await load('/models/sky/moon.glb')
      let tris = 0
      const root = g.scene
      root.scale.setScalar(9.2)
      root.traverse(o => {
        const m = o
        if (m.isMesh) {
          m.frustumCulled = false
          tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3
          const mat = Array.isArray(m.material) ? m.material[0] : m.material
          const tex = mat.map
          if (tex) { mat.emissiveMap = tex; mat.emissive = new THREE.Color(0xffffff); mat.emissiveIntensity = 1.15 }
          mat.transparent = false
        }
      })
      root.position.set(0, 0, -30)
      scene.add(root)
      out.moon = { tris: Math.round(tris), meshes: root.children.length }
    } catch (e) { out.moon = { err: String(e).slice(0, 150) } }
    try {
      const g = await load('/models/sky/milkyway.glb')
      let mesh = null
      g.scene.traverse(o => { if (!mesh && o.isMesh) mesh = o })
      mesh.scale.setScalar(1380)
      mesh.frustumCulled = false
      const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      mat.side = THREE.BackSide
      mat.transparent = false
      scene.add(mesh)
      out.milky = { ok: true }
    } catch (e) { out.milky = { err: String(e).slice(0, 150) } }
    renderer.render(scene, cam)
    return out
  }).catch(e => ({ err: String(e).slice(0, 300) }))
  console.log('НЕБО v245:', JSON.stringify(res))
  report.sky = res
  await page.screenshot({ path: `${OUT}/night_sky.jpg`, quality: 80, type: 'jpeg' })
  writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2))
} catch (e) {
  console.log('СБОЙ:', String(e).slice(0, 300))
  writeFileSync(`${OUT}/report.json`, JSON.stringify({ ...report, fail: String(e) }, null, 2))
} finally {
  await browser.close()
  server.kill()
  process.exit(0)
}
