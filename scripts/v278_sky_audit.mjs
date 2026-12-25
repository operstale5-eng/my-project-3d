// v278_sky_audit.mjs — аудит «летающих объектов в небе»:
// 1) сервер на desktop-web (собранный бандл v277)
// 2) запуск ЗИМНЕГО мира (как на скринах юзера)
// 3) после спавна: облёт камеры вверх + скрин неба
// 4) ИНВЕНТАРИЗАЦИЯ: все объекты сцены выше 30 м над землёй —
//    имя, позиция, размер, материал (что это за «плиты» и «глыба»)
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const ROOT = '/home/z/my-project/desktop-web'
const PORT = 3379
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.txt': 'text/plain', '.ktx2': 'application/octet-stream', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ttf': 'font/ttf' }

const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent((req.url ?? '/').split('?')[0]); if (p === '/') p = '/index.html'
    const file = normalize(join(ROOT, p))
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return }
    const data = await readFile(file)
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' })
    res.end(data)
  } catch { res.writeHead(404); res.end('nf') }
})
await new Promise(r => server.listen(PORT, '127.0.0.1', r))

const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--no-sandbox', '--js-flags=--max-old-space-size=3000'] })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
page.on('pageerror', e => errors.push('PAGEERROR: ' + String(e?.message ?? e).slice(0, 150)))
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text().slice(0, 150)) })

console.log('[1] открываю')
await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded', timeout: 30000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 30000 })
console.log('[2] меню ок — жму ЗИМУ')
await page.click('text=ЗИМНИЙ МИР')
// ждём загрузку/вход в матч: ждём канвас + отсутствие экрана загрузки
try {
  await page.waitForSelector('canvas', { timeout: 60000 })
  console.log('[3] канвас есть, ждём мир...')
} catch { console.log('[3] канвас НЕ появился') }
// экран загрузки «ИГРАТЬ СЕЙЧАС» — жмём если есть
try {
  await page.click('text=ИГРАТЬ СЕЙЧАС', { timeout: 8000 })
  console.log('[4] нажал ИГРАТЬ СЕЙЧАС')
} catch { console.log('[4] кнопки ИГРАТЬ СЕЙЧАС не было (автовход)') }
// даём миру собраться
for (let i = 0; i < 24; i++) {
  await page.waitForTimeout(5000)
  const state = await page.evaluate(() => ({
    hasCanvas: !!document.querySelector('canvas'),
    bodyText: (document.body.innerText || '').slice(0, 200).replace(/\n/g, ' | '),
  }))
  if (i % 4 === 0) console.log(`  t=${(i + 1) * 5}s:`, state.bodyText.slice(0, 120))
  if (state.hasCanvas && !/ЗАГРУЗКА|СОВЕТ|высадка леса|подготовка острова/i.test(state.bodyText) && i > 4) {
    console.log(`  мир готов на ${(i + 1) * 5}s`)
    break
  }
}

console.log('[5] инвентаризация неба...')
const sky = await page.evaluate(() => {
  // THREE попадает в window? Ищем через канвас __r3f или глобально
  const out = []
  function findScenes() {
    const scenes = []
    // React Three не экспортирует сцену глобально; но бандл кладёт THREE в window
    const T = window.THREE
    if (!T) return scenes
    // обходим все Object3D через renderer? Проще: поиск сцены в кэше WebGL
    // three.js хранит scene в renderer.info? Нет. Пробуем через render-стек:
    // WebGLRenderer держит ссылки на сцены в _isContextLost... другой путь:
    // Object3D.prototype — не даёт корней. Возьмём через канвас: rAF рендерит
    // scene.render(scene, camera) — перехватим один раз:
    return scenes
  }
  const T = window.THREE
  if (!T) return { error: 'THREE нет в window' }
  // перехват рендера
  return new Promise(resolve => {
    let done = false
    const origRender = T.WebGLRenderer.prototype.render
    T.WebGLRenderer.prototype.render = function (scene, camera) {
      if (!done) {
        done = true
        T.WebGLRenderer.prototype.render = origRender
        try {
          scene.updateMatrixWorld(true)
          const camPos = camera.position.clone()
          const items = []
          scene.traverse(o => {
            if (!o.visible) return
            const wp = new T.Vector3(); o.getWorldPosition(wp)
            const dy = wp.y - camPos.y
            // всё, что выше камеры на 20+ м И в радиусе 400 м — кандидат «в небе»
            if (dy > 20 && wp.distanceTo(camPos) < 500) {
              const bb = new T.Box3().setFromObject(o)
              const sz = bb.getSize(new T.Vector3())
              if (sz.x < 0.01 && sz.y < 0.01) return // пустые группы
              let mat = ''
              const m = o
              if (m.isMesh || m.isPoints || m.isSprite) {
                const mm = Array.isArray(m.material) ? m.material[0] : m.material
                mat = mm ? `${mm.type} ${mm.color ? '#' + mm.color.getHexString() : ''} op=${mm.opacity ?? 1} map=${!!(mm.map)}` : ''
              }
              items.push({
                name: o.name || o.type, type: o.type,
                x: +wp.x.toFixed(1), y: +wp.y.toFixed(1), z: +wp.z.toFixed(1),
                dyCam: +dy.toFixed(1), dist: +wp.distanceTo(camPos).toFixed(1),
                size: [+sz.x.toFixed(1), +sz.y.toFixed(1), +sz.z.toFixed(1)],
                mat, inst: !!o.isInstancedMesh, count: o.count ?? 0,
              })
            }
          })
          resolve({ camPos: { x: +camPos.x.toFixed(1), y: +camPos.y.toFixed(1), z: +camPos.z.toFixed(1) }, items })
        } catch (e) { resolve({ error: String(e) }) }
        // продолжить рендер оригиналом
        return origRender.call(this, scene, camera)
      }
      return origRender.call(this, scene, camera)
    }
    // если рендер не вызовётся сам (например, матчем управляет HUD) — таймаут
    setTimeout(() => resolve({ error: 'render не перехвачен за 15с' }), 15000)
  })
})
console.log('камера:', sky.camPos ?? '-', '| ошибка:', sky.error ?? '-')
if (sky.items) {
  // группировка по имени
  const byName = {}
  for (const it of sky.items) {
    const k = `${it.name} [${it.mat}]`
    if (!byName[k]) byName[k] = { n: 0, samples: [] }
    byName[k].n++
    if (byName[k].samples.length < 3) byName[k].samples.push(`${it.x},${it.y},${it.z} sz=${it.size} dy=${it.dyCam}`)
  }
  console.log(`\n=== ОБЪЕКТЫ ВЫШЕ КАМЕРЫ НА 20+м (радиус 500м): ${sky.items.length} шт ===`)
  for (const [k, v] of Object.entries(byName)) {
    console.log(`\n${k} × ${v.n}`)
    for (const s of v.samples) console.log('   ', s)
  }
}

console.log('[6] скрин неба: камера вверх')
await page.evaluate(() => {
  const T = window.THREE; if (!T) return
  let done = false
  const orig = T.WebGLRenderer.prototype.render
  T.WebGLRenderer.prototype.render = function (scene, camera) {
    if (!done) { done = true; camera.rotation.set(-Math.PI / 2.2, 0, 0); camera.updateProjectionMatrix?.() }
    return orig.call(this, scene, camera)
  }
})
await page.waitForTimeout(1500)
await page.screenshot({ path: '/home/z/my-project/download/v278_небо_аудит.jpg' })
console.log('скрин сохранён')

console.log('\n[ошибки]', errors.length ? errors.slice(0, 10) : 'нет')
await browser.close(); server.close()
console.log('DONE')
