// v256_opt_audit.mjs — аудит производительности: где остались лишние
// draw calls / меши / материалы после v179-склейки. Смотрим:
//  1) топ-групп по числу мешей в сцене (кто не склеен/не инстансится)
//  2) материалы: сколько уникальных (каждый = риск лишнего вызова)
//  3) геометрии: клонированные BufferGeometry (память + загрузка)
//  4) тени: сколько объектов с castShadow (×2 вызовов на 60fps)
//  5) видимое НА ДАННЫЙ МОМЕНТ vs всего (frustum culling работает?)
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'

const URL = process.env.URL || 'http://127.0.0.1:8099/index.html#probe?quality=high&bots=30&mode=free'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2700'],
})
const page = await browser.newPage({ viewport: { width: 240, height: 150 } })
const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGNsaGhgIAUwkaR6VMOohiGlAQDJTAGgLgFHggAAAABJRU5ErkJggg==', 'base64')
let imgCount = 0
await page.route(/^[^#]*\.(png|jpe?g|webp|gif|ktx2|basis|avif)(\?.*)?$/i, route => {
  imgCount++
  route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG })
})
await page.addInitScript(() => {
  const orig = window.createImageBitmap
  if (orig) {
    const MAX = 96
    window.createImageBitmap = async function (src, opts) {
      let bm = await orig.call(window, src, opts || {})
      const k = Math.max(bm.width, bm.height)
      if (k > MAX) {
        const sc = MAX / k
        const w = Math.max(1, Math.round(bm.width * sc)), h = Math.max(1, Math.round(bm.height * sc))
        const small = await orig.call(window, bm, { resizeWidth: w, resizeHeight: h, resizeQuality: 'low' })
        bm.close()
        bm = small
      }
      return bm
    }
  }
  // УНИВЕРСАЛЬНЫЙ уровень: сам вызов texImage2D. Любая текстура игры
  // (CanvasTexture, <img>, ImageBitmap, видео) урезается до 96 px при
  // загрузке в GL; большую canvas-подложку пересоздаём маленькой НА МЕСТЕ
  // (three держит ссылку на тот же объект canvas → память освобождается).
  const MAX = 96
  const shrink = src => {
    if (window.__glTiny === false) return src
    try {
      const w = src.width || src.videoWidth || src.naturalWidth
      const h = src.height || src.naturalHeight
      if (!w || !h || Math.max(w, h) <= MAX) return src
      const k = MAX / Math.max(w, h)
      const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k))
      if (typeof HTMLCanvasElement !== 'undefined' && src instanceof HTMLCanvasElement) {
        const tmp = document.createElement('canvas')
        tmp.width = cw; tmp.height = ch
        tmp.getContext('2d').drawImage(src, 0, 0, cw, ch)
        src.width = cw; src.height = ch
        src.getContext('2d').drawImage(tmp, 0, 0)
        return src
      }
      if (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap) return src
      if (typeof HTMLImageElement !== 'undefined' && (src instanceof HTMLImageElement || src instanceof HTMLVideoElement || src instanceof OffscreenCanvas)) {
        const tmp = document.createElement('canvas')
        tmp.width = cw; tmp.height = ch
        tmp.getContext('2d').drawImage(src, 0, 0, cw, ch)
        return tmp
      }
    } catch (e) { /* оставить как есть */ }
    return src
  }
  // САМОЕ ДОРОГОЕ В КУЧЕ — процедурные CanvasTexture 1024-4096 px (подложки
  // под текстуры мира). Без рендера они никогда не попадают в GL (и не
  // урезаются хуком выше). Режем на создании: сеттеры width/height
  // HTMLCanvasElement ограничивают размер 96 px, геттер отдаёт факт —
  // весь код рисования, который сверяется с canvas.width/height, остаётся
  // согласованным (низкое разрешение, верная структура сцены).
  for (const A of [window.AudioContext, window.webkitAudioContext]) {
    if (!A) continue
    A.prototype.decodeAudioData = function (buf, ok, err) {
      const b = this.createBuffer(1, 8, 22050)
      if (ok) ok(b)
      return Promise.resolve(b)
    }
  }
  const dw = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width')
  const dh = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'height')
  window.__unshrinkCanvas = () => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'width', dw)
    Object.defineProperty(HTMLCanvasElement.prototype, 'height', dh)
  }
  Object.defineProperty(HTMLCanvasElement.prototype, 'width', { configurable: true, get() { return dw.get.call(this) }, set(v) { dw.set.call(this, Math.max(1, Math.min(Number(v) || 1, MAX))) } })
  Object.defineProperty(HTMLCanvasElement.prototype, 'height', { configurable: true, get() { return dh.get.call(this) }, set(v) { dh.set.call(this, Math.max(1, Math.min(Number(v) || 1, MAX))) } })
  // ВЕРШИННЫЕ/ИНДЕКСНЫЕ БУФЕРЫ: SwiftShader (программный GL) держит свою
  // копию каждого bufferData в GPU-процессе — при рендере загрузочного
  // экрана туда уезжают сотни МБ геометрии мира, и песочница (4 ГБ)
  // убивает Chrome по OOM. Для аудита состава сцены GPU-копии не нужны:
  // выделяем крошечный буфер, данные не пишем.
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue
    const proto = C.prototype
    const obd = proto.bufferData
    proto.bufferData = function (target, data, usage) {
      if (window.__glTiny === false) return obd.apply(this, arguments)
      const size = typeof data === 'number' ? data : (data ? data.byteLength : 0)
      const small = Math.min(size | 0, 1 << 16)
      try { return obd.call(this, target, small, usage) } catch (e) { return undefined }
    }
    proto.bufferSubData = function () { if (window.__glTiny === false) return this.bufferData.apply(this, arguments) /* данные в GPU не пишутся — аудит по JS-геометрии */ }
  }
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue
    const proto = C.prototype
    const o6 = proto.texImage2D
    proto.texImage2D = function () {
      if (arguments.length === 6) arguments[5] = shrink(arguments[5])
      else if (arguments.length === 9) arguments[8] = shrink(arguments[8])
      return o6.apply(this, arguments)
    }
    if (proto.texStorage2D) {
      const o = proto.texStorage2D
      proto.texStorage2D = function (target, levels, intfmt, w, h) {
        const k = Math.max(w, h) > MAX ? MAX / Math.max(w, h) : 1
        return o.call(this, target, levels, intfmt, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)))
      }
    }
  }
})
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)))
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 200 && !ready; i++) {
  await new Promise(r => setTimeout(r, 2000))
  ready = await page.evaluate(() => { const g = window.__game; return !!(g && g.player && g.renderer && (g.phase === 'playing' || g.phase === 'plane')) }).catch(() => false)
}
console.log('мир готов:', ready)
// дождаться склейки (SF_MERGE)
await new Promise(r => setTimeout(r, 25000))

await page.evaluate(() => {
  const g = window.__game
  // фиксируем точку наблюдения (старт рандомен!): Луговое, пригорок
  const X = -105, Z = -385
  g.player.pos.set(X, (window.__probe && window.__probe.ground ? window.__probe.ground(X, Z, 999) : 20) + 1.7, Z)
  if (g.player.driving) { g.player.driving = false }
  g.camera.position.set(X, g.player.pos.y + 1.6, Z)
}).catch(e => console.log('teleport err', String(e).slice(0, 100)))
const audit = await page.evaluate(() => {
  const g = window.__game
  const scene = g.scene
  const out = { renderer: {} }
  // 1) всего/видимые меши
  let total = 0, visible = 0, instanced = 0, instVisible = 0
  const byRoot = new Map() // родитель-группа верхнего уровня → счёт
  const matSet = new Set()
  const geoSet = new Set()
  let castShadow = 0, receiveShadow = 0
  scene.traverse(o => {
    if (o.isInstancedMesh) { instanced++; if (o.visible) instVisible++ }
    if (!o.isMesh || o.isInstancedMesh) return
    if (o.visible) visible++
    total++
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) if (m) matSet.add(m)
    if (o.geometry) geoSet.add(o.geometry)
    if (o.castShadow) castShadow++
    if (o.receiveShadow) receiveShadow++
    // корневая группа
    let root = o.parent, prev = o
    while (root && root !== scene && root.parent && root.parent !== scene) { prev = root; root = root.parent }
    const key = (root && root !== scene ? (root.name || 'anon') : 'scene-root') + '|' + (prev ? (prev.name || '').slice(0, 24) : '')
    byRoot.set(key, (byRoot.get(key) ?? 0) + 1)
  })
  out.renderer = { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures }
  out.meshes = { total, visible, instanced, instVisible, castShadow, receiveShadow }
  out.materials = matSet.size
  out.geometries = geoSet.size
  // 2) топ-20 групп по мешам
  out.topGroups = [...byRoot.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, n]) => `${k}: ${n}`)
  // 3) FPS (короткий замер)
  const t0 = performance.now()
  let frames = 0
  return new Promise(resolve => {
    const cnt = () => { frames++; if (performance.now() - t0 < 3000) requestAnimationFrame(cnt); else { out.fps = Math.round(frames / 3); resolve(out) } }
    requestAnimationFrame(cnt)
  })
}).catch(e => ({ err: String(e).slice(0, 300) }))

console.log('=== АУДИТ v256 ===')
console.log(JSON.stringify(audit, null, 1))
await browser.close()
