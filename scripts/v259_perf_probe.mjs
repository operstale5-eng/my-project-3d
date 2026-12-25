// v259_perf_probe.mjs — замер рендера на high: renderer.info (calls/tris),
// теневые кастеры, InstancedMesh-объёмы, адаптивный масштаб. Маленький вьюпорт
// (числа calls/tris НЕ зависят от размера окна) + memhack из v253.
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
// v259: обвязка из v253_probe (angle+swiftshader, битмап-уменьшение)
const browser = await chromium.launch({
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2700', '--disable-gpu-vsync'],
})
const page = await browser.newPage({ viewport: { width: 480, height: 300 } })
// Картинки по сети (TextureLoader → <img>): декодированный битмап живёт в
// памяти рендерера (2048² RGBA = 16 МБ × сотни файлов ≈ гигабайты). Для
// аудита состава сцены всем картинкам отдаём серый 16×16 PNG — состав
// сцены (число мешей/материалов/треугольников) не меняется.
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
const logs = []
const T0 = Date.now()
page.on('console', m => { const t = m.text(); logs.push(t); { const d = Date.now() - T0; console.log(`[pg +${(d / 1000).toFixed(1)}s]`, t.slice(0, 130)) } })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 200)))
page.on('response', r => { if (r.status() >= 400) console.log('[http]', r.status(), r.url().slice(-70)) })
page.on('crash', () => console.log('[CRASH] страница упала'))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=4', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
// мир готов?
let ready = false
for (let i = 0; i < 120 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => { const g = window.__game; if (g) g.renderOff = true; return !!(g && g.player && g.phase === 'playing') }).catch(() => false) }
console.log('мир готов:', ready)
// props догрузить — 45 с (потом страница может умереть по OOM)
await new Promise(r => setTimeout(r, 45000))
// замер: АУДИТ БЕЗ ручного рендера (игровой цикл сам рисует кадры —
// renderer.info копится за кадр, читаем его как есть)
const stats = await page.evaluate(async () => {
  const g = window.__game
  if (!g) return { err: 'нет __game' }
  const r = g.renderer
  const info = r.info.render
  // аудит сцены
  let meshes = 0, casters = 0, instanced = 0, instTris = 0, totalTris = 0
  const imTop = []
  const byParent = {}
  const byParentCast = {}
  const anonStats = {}, anonCast = {}
  g.scene.traverse(o => {
    if (o.isMesh || o.isSkinnedMesh) {
      meshes++
      if (o.castShadow) casters++
      if (o.isInstancedMesh) {
        instanced++
        const t = o.geometry?.index ? o.geometry.index.count / 3 : (o.geometry?.attributes?.position?.count || 0) / 3
        instTris += t * o.count
        imTop.push({ name: o.name || '(аноним)', count: o.count, trisK: Math.round(t / 1000), cast: !!o.castShadow, cull: o.frustumCulled })
      } else {
        const tt = o.geometry?.index ? o.geometry.index.count / 3 : (o.geometry?.attributes?.position?.count || 0) / 3
        totalTris += tt
        // кто родитель (статик-группы называются, вьюмодель — нет)
        let p = o.parent, pn = '?'
        for (let k = 0; k < 4 && p; k++) { if (p.name) { pn = p.name; break } p = p.parent }
        byParent[pn] = (byParent[pn] || 0) + tt
        if (o.castShadow) byParentCast[pn] = (byParentCast[pn] || 0) + 1
        // безымянные: классифицирую по материалу и дистанции до игрока
        if (pn === '?') {
          const mat = Array.isArray(o.material) ? o.material[0] : o.material
          const mk = mat ? ((mat.name || 'noname').slice(0, 24)) : 'nomat'
          const dist = g.player?.pos ? Math.hypot(o.matrixWorld.elements[12] - g.player.pos.x, o.matrixWorld.elements[14] - g.player.pos.z) : -1
          const band = dist < 0 ? '?' : dist < 100 ? '<100' : dist < 300 ? '100-300' : dist < 700 ? '300-700' : '>700'
          const k = mk + ' ' + band
          anonStats[k] = (anonStats[k] || 0) + tt
          anonCast[k] = (anonCast[k] || 0) + (o.castShadow ? 1 : 0)
        }
      }
    }
  })
  imTop.sort((a, b) => b.count * b.trisK - a.count * a.trisK)
  return {
    drawCalls: info.calls, triangles: info.triangles, points: info.points,
    meshes, casters, instanced, instTrisM: Math.round(instTris / 1e6 * 10) / 10, plainTrisM: Math.round(totalTris / 1e6 * 10) / 10,
    renderScale: g.renderScale, shadowSize: g.sunLight?.shadow?.mapSize?.x,
    fpsAvg: g.fpsAvg, top10: imTop.slice(0, 10),
    byParentM: Object.fromEntries(Object.entries(byParent).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([k,v])=>[k, Math.round(v/1e6*100)/100])),
    byParentCast: byParentCast,
    anonTop: Object.fromEntries(Object.entries(anonStats).sort((a,b)=>b[1]-a[1]).slice(0,14).map(([k,v])=>[k, Math.round(v/1e3)])),
    bots: g.bots ? g.bots.bots.length : -1, lambertGroups: (() => {
      // кластеры lambert-кастеров: центры масс
      const cl = {}
      g.scene.traverse(o => {
        if (!o.isMesh || !o.castShadow) return
        const mat = Array.isArray(o.material) ? o.material[0] : o.material
        if (!mat || !/lambert/i.test(mat.name || '')) return
        const x = o.matrixWorld.elements[12], z = o.matrixWorld.elements[14]
        const ck = (Math.round(x/100)) + ',' + (Math.round(z/100))
        cl[ck] = (cl[ck] || 0) + 1
      })
      // взять ОДИН lambert-кастер и показать егоuserData + цепочку родителей + материал
      let sample = null
      g.scene.traverse(o => {
        if (sample || !o.isMesh || !o.castShadow) return
        const mat = Array.isArray(o.material) ? o.material[0] : o.material
        if (!mat || !/lambert/i.test(mat.name || '')) return
        const chain = []
        let p = o
        for (let k = 0; k < 6 && p; k++) { chain.push(p.name || p.type); p = p.parent }
        sample = { name: o.name || '(mesh)', mat: mat.name, matType: mat.type, chain, ud: JSON.stringify(o.userData).slice(0, 120), rootUd: JSON.stringify((chain.length ? o : o).userData).slice(0, 80) }
      })
      // топ-группы сцены: имя + children + lambert-кастеры внутри
      const topGroups = []
      for (const c of g.scene.children) {
        let meshes = 0, lcast = 0, tris = 0
        c.traverse(o => {
          if (!o.isMesh) return
          meshes++
          tris += o.geometry?.index ? o.geometry.index.count / 3 : (o.geometry?.attributes?.position?.count || 0) / 3
          const mat = Array.isArray(o.material) ? o.material[0] : o.material
          if (o.castShadow && mat && /lambert/i.test(mat.name || '')) lcast++
        })
        if (lcast > 20) topGroups.push({ name: c.name || c.type, type: c.type, children: c.children.length, meshes, lcast, trisK: Math.round(tris / 1000), pos: [Math.round(c.position.x), Math.round(c.position.y), Math.round(c.position.z)], ud: JSON.stringify(c.userData).slice(0, 150), matSample: (() => { let s = ''; c.traverse(o => { if (s || !o.isMesh) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && /lambert/i.test(m.name || '')) s = m.name; }); return s })() })
      }
      topGroups.sort((a, b) => b.lcast - a.lcast)
      return { sample, topGroups: topGroups.slice(0, 10) }
    })(),
    anonCastTop: Object.fromEntries(Object.entries(anonCast).sort((a,b)=>b[1]-a[1]).slice(0,10)),
  }
}).catch(e => ({ err: String(e).slice(0, 200) }))
// 10 кадров рендера → draw calls (рендер вручную, страница жива)
const draw = await page.evaluate(() => {
  const g = window.__game
  const r = g.renderer
  r.info.reset()
  for (let i = 0; i < 3; i++) r.render(g.scene, g.camera)
  return { calls: r.info.render.calls / 3 | 0, tris: r.info.render.triangles / 3 | 0 }
}).catch(e => ({ err: String(e).slice(0, 100) }))
console.log('DRAW:', JSON.stringify(draw))
console.log('СТАТЫ:', JSON.stringify(stats, null, 1))
await browser.close()
