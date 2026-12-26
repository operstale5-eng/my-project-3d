import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2700'],
})
const page = await browser.newPage({ viewport: { width: 640, height: 400 } })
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
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 150)))
page.on('console', m => { const t = m.text(); if (t.includes('забор') || t.includes('v258') || t.includes('v254')) console.log('[console]', t.slice(0, 200)) })
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=4', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 150 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => { const g = window.__game; return !!(g && g.player && (g.phase === 'playing' || g.phase === 'plane')) }).catch(() => false) }
console.log('мир готов:', ready)
// ждать до 4 мин пока не появится worldprop fence или забор-IM с >1000 tris
let fenceReady = false
for (let i = 0; i < 120 && !fenceReady; i++) {
  await new Promise(r => setTimeout(r, 2000))
  fenceReady = await page.evaluate(() => {
    const g = window.__game
    let found = false
    g.scene.traverse(o => { if (o.isInstancedMesh && o.count > 50) { const tris = o.geometry.index ? o.geometry.index.count / 3 : 0; if (tris > 1000) found = true } })
    return found
  }).catch(() => false)
  if (i % 15 === 14) console.log('ждём props…', i + 1)
}
console.log('забор-геометрия:', fenceReady)
// телепорт к забору базы ЩИТ (внешняя сторона, смотрим вдоль забора)
const res = await page.evaluate(() => {
  const g = window.__game
  // забор: R=95 вокруг (60,-140). Встанем в 10 м от плиты, взгляд вдоль
  const cx = 60, cz = -140, R = 95
  const px = cx + R + 8, pz = cz
  const h = window.__probe155.terrainH(px, pz)
  g.player.pos.set(px, h + 1.7, pz)
  g.player.yaw = -Math.PI / 2   // смотрим НА забор (в -X, к центру базы)
  // найдём InstancedMesh забора: самый большой count с материалом из fence
  const ims = []
  g.scene.traverse(o => {
    if (o.isInstancedMesh && o.count > 50) {
      const tris = o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3
      const m = o.material
      ims.push({ count: o.count, tris, mat: m && m.type, tex: !!(m && m.map), color: m && m.color ? '#' + m.color.getHexString() : null, normalMap: !!(m && m.normalMap), rough: m && m.roughness })
    }
  })
    // готов ли fence_sf?
  const ready = g.propsReady ? g.propsReady('fence_sf') : 'нет хука'
  // найдём по имени
  let byName = []
  g.scene.traverse(o => { if (o.name && o.name.includes('worldprop')) byName.push(o.name) })
  return { ready, worldProps: byName.length, ims: ims.sort((a, b) => b.count - a.count).slice(0, 4) }
}).catch(e => ({ err: String(e).slice(0, 150) }))
console.log('ЗАБОР v258:', JSON.stringify(res))
// v258: телепорт к качелям (двор школы Центрального: 14,26) и скрин
await page.evaluate(() => {
  const g = window.__game
  const h = window.__probe155.terrainH(24, 18)
  g.player.pos.set(24, h + 1.7, 18)
  g.player.yaw = Math.PI * 0.75   // смотрим на двор школы (в -X-Z)
}).catch(() => {})
// скриншот с рендером (включим рендер на 3с)
await page.evaluate(() => { window.__game.renderOff = false }).catch(() => {})
await new Promise(r => setTimeout(r, 3000))
await page.screenshot({ path: '/home/z/my-project/download/v258_fence.jpg', type: 'jpeg', quality: 80 })
console.log('скрин снят')
await browser.close()
