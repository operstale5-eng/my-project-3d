// v258_probe_models.mjs — живая проба рассадки 10 моделей (без рендера,
// только лог + сцена-аудит): ждём «v258 10 моделей: поставлено N из 20»,
// проверяем объекты в сцене по именам worldprop:
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2000'],
})
const page = await browser.newPage({ viewport: { width: 120, height: 80 } })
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
const logs = []
page.on('console', m => { const t = m.text(); if (t.includes('props') || t.includes('v25') || t.includes('v258')) logs.push(t.slice(0, 400)) })
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=7', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 150 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => { const g = window.__game; if (g) g.renderOff = true; return !!(g && g.player && (g.phase === 'playing' || g.phase === 'plane')) }).catch(() => false) }
console.log('мир готов:', ready)
// ждать до 5 мин: props грузятся пулами
let placed = -1
for (let i = 0; i < 150 && placed < 20; i++) {
  await new Promise(r => setTimeout(r, 2000))
  placed = await page.evaluate(() => {
    const g = window.__game
    if (!g) return -1
    window.__wr = { swing: (window.__propsMod ? 'есть' : 'нет') }
    let n = 0
    const names = []
    g.scene.traverse(o => { if (o.name && o.name.startsWith('worldprop:')) {
      names.push(o.name.slice(10))
      const k = o.name.slice(10)
      if (['swing_sf','mailbox_sf','towercrane_sf','cattail_sf','buoy_sf','lifering_sf','tanktrap_sf','barbed_sf','rbmstation_sf','guardrail_sf'].includes(k)) n++
    } })
    window.__wpNames = names
    return n
  }).catch(e => { console.log('EVAL ERR:', String(e).slice(0, 120)); return -1 })
  if (i % 15 === 14) {
    const mem = await page.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1).catch(() => -2)
    console.log('ждём props…', i + 1, '| поставлено:', placed, '| JS heap:', mem, 'МБ')
  }
}
console.log('ПОСТАВЛЕНО v258-моделей:', placed, 'из 20')
// диаг: готовность прототипов
const diag = await page.evaluate(() => {
  const g = window.__game
  const names = []
  g.scene.traverse(o => { if (o.name && o.name.startsWith('worldprop:')) names.push(o.name.slice(10)) })
  return { worldprops: names.length, sample: names.slice(0, 10) }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('ДИАГ:', JSON.stringify(diag))
// по каким ключам что стоит (для точности)
const detail = await page.evaluate(() => {
  const g = window.__game
  return (window.__wpNames || []).reduce((a, k) => { a[k] = (a[k] || 0) + 1; return a }, {})
}).catch(e => { console.log('DET ERR:', String(e).slice(0, 120)); return {} })
console.log('ДЕТАЛЬНО:', JSON.stringify(detail))
console.log('ЛОГИ:', JSON.stringify(logs, null, 1).slice(0, 800))
await browser.close()
