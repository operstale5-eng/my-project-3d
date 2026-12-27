// v253_probe.mjs — headless-зонд сцены БЕЗ рендера мира (renderOff):
//  • состав кадра по категориям (кто даёт draw calls и треугольники)
//    для трёх точек: метео «ВЕЕР», карьер «КЛУБНИКА», бунгало;
//  • аномалии размера (меши шире 250 м — «белые обломки» v252);
//  • мини-рендер ИКАРА (клон живой группы в отдельной маленькой сцене).
// Память: createImageBitmap урезается до 96 px (текстуры — только для
// состава сцены, рендер мира выключен). node scripts/v253_probe.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const URL0 = process.env.URL || 'http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter'
const MODE = process.env.MODE || 'audit'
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
console.log('goto', URL0)
await page.goto(URL0, { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
// как только __game появился — сразу выключить рендер мира
let off = false
for (let i = 0; i < 200 && !off; i++) {
  await new Promise(r => setTimeout(r, 250))
  off = await page.evaluate(() => { const g = window.__game; if (!g) return false; g.renderOff = true; return true }).catch(() => false)
}
console.log('renderOff установлен:', off)
let ready = false
for (let i = 0; i < 120 && !ready; i++) {
  await new Promise(r => setTimeout(r, 2000))
  ready = await page.evaluate(() => { const g = window.__game; return !!(g && g.cable && g.player && g.renderer && (g.phase === 'playing' || g.phase === 'plane')) }).catch(() => false)
}
console.log('мир готов:', ready)
await page.evaluate(() => { window.__game.renderOff = true }).catch(() => { })
let merged = false
for (let i = 0; i < 150 && !merged; i++) {
  await new Promise(r => setTimeout(r, 1000))
  merged = logs.some(t => t.includes('СКЛЕЙКА') || t.includes('склейка не удалась'))
  const hp = await page.evaluate(() => {
    const g = window.__game
    let n = 0, inst = 0
    g.scene.traverse(o => { if (o.isInstancedMesh) inst++; else if (o.isMesh) n++ })
    return `куча ${Math.round(performance.memory.usedJSHeapSize / 1048576)}/${Math.round(performance.memory.totalJSHeapSize / 1048576)} МБ, meshes=${n} inst=${inst}, phase=${g.phase}`
  }).catch(e => 'нет страницы: ' + String(e).slice(0, 60))
  console.log(`  [+${i + 1} c] ${hp}`)
  if (String(hp).startsWith('нет страницы')) break
}
console.log('склейка выполнена:', merged)
const heap0 = await page.evaluate(() => ({ used: Math.round(performance.memory.usedJSHeapSize / 1048576), total: Math.round(performance.memory.totalJSHeapSize / 1048576) })).catch(e => ({ err: String(e).slice(0, 80) }))
console.log('JS-куча до аудита (МБ):', JSON.stringify(heap0))

let audit = {}
if (MODE !== 'veh') {
const auditViews = await page.evaluate(() => {
  const g = window.__game
  const T = window.__THREE
  const scene = g.scene
  const cam = g.camera
  const fr = new T.Frustum()
  const pv = new T.Matrix4()
  const sph = new T.Sphere()
  const trisOf = geo => (!geo?.attributes?.position ? 0 : (geo.index ? geo.index.count : geo.attributes.position.count) / 3)
  const gY = (x, z) => (g.world.meshHeight ? g.world.meshHeight(x, z) : 0)
  // владелец: верхний предок под сценой + имя
  const ownerOf = o => {
    let a = o
    while (a.parent && a.parent !== scene) a = a.parent
    let n = a.name || a.type
    if (o !== a && o.name) n += '/' + o.name.slice(0, 24)
    return n
  }
  const matKey = m => {
    const a = Array.isArray(m) ? m[0] : m
    if (!a) return 'nomat'
    return a.type.replace('Mesh', '') + (a.map ? '+map' : '') + (a.vertexColors ? '+vc' : '') + (a.emissive && a.emissive.getHex() ? '+em' : '')
  }
  const visible = o => { let a = o; while (a) { if (a.visible === false) return false; a = a.parent } return true }
  function shot(x, z, lookX, lookZ, pitchDown = 0.12) {
    const y = gY(x, z) + 1.7
    cam.position.set(x, y, z)
    cam.lookAt(lookX, y - Math.hypot(lookX - x, lookZ - z) * pitchDown, lookZ)
    cam.updateMatrixWorld(true)
    cam.updateProjectionMatrix()
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    fr.setFromProjectionMatrix(pv)
    const cats = new Map()
    let calls = 0, tris = 0, meshes = 0
    scene.traverse(o => {
      if (!(o.isMesh || o.isPoints || o.isLine)) return
      if (!visible(o)) return
      meshes++
      const im = o.isInstancedMesh
      if (o.isMesh) {
        let s
        if (im) { if (!o.boundingSphere) o.computeBoundingSphere(); s = sph.copy(o.boundingSphere).applyMatrix4(o.matrixWorld) }
        else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); s = sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld) }
        if (!fr.intersectsSphere(s)) return
      }
      const n = Array.isArray(o.material) ? o.geometry.groups.length || 1 : 1
      calls += n
      const t = o.isMesh ? trisOf(o.geometry) * (im ? o.count : 1) : 0
      tris += t
      const own = ownerOf(o)
      const k = own.slice(0, 46)
      let c = cats.get(k)
      if (!c) { c = { calls: 0, tris: 0, n: 0, mk: new Map() }; cats.set(k, c) }
      c.calls += n; c.tris += t; c.n++
      const mk = matKey(o.material)
      c.mk.set(mk, (c.mk.get(mk) || 0) + n)
    })
    const top = [...cats.entries()].map(([k, c]) => ({ cat: k, calls: c.calls, tris: Math.round(c.tris), meshes: c.n, mats: [...c.mk.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0] + '×' + e[1]).join(',') }))
    return { pos: [x, Math.round(y), z], calls, tris: Math.round(tris), meshesInScene: meshes, byCalls: top.sort((a, b) => b.calls - a.calls).slice(0, 28), byTris: [...top].sort((a, b) => b.tris - a.tris).slice(0, 16) }
  }
  const views = [
    shot(-262, -292, 60, 60),       // метео «ВЕЕР» → на центр острова
    shot(-445, -40, -300, 150),     // карьер «КЛУБНИКА»
    shot(150, 190, 0, 0),           // бунгало/пляж
  ]
  // аномалии размера
  const big = []
  const bb = new T.Box3()
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    bb.setFromObject(o)
    if (bb.isEmpty()) return
    const s = bb.getSize(new T.Vector3())
    if (Math.max(s.x, s.y, s.z) > 250) big.push({ o: ownerOf(o), size: [Math.round(s.x), Math.round(s.y), Math.round(s.z)], y0: Math.round(bb.min.y), mat: matKey(o.material), tris: Math.round(trisOf(o.geometry)) })
  })
  big.sort((a, b) => Math.max(...b.size) - Math.max(...a.size))
  let total = 0, inst = 0
  scene.traverse(o => { if (o.isMesh) { total++; if (o.isInstancedMesh) inst++ } })
  return { views, meshesInScene: total, instancedMeshes: inst }
}).catch(e => ({ err: String(e).slice(0, 300) }))
console.log('=== ТОЧКИ ОБЗОРА ===')
console.log(JSON.stringify(auditViews, null, 1).slice(0, 14000))
const auditBig = await page.evaluate(() => {
  const g = window.__game
  const T = window.__THREE
  const scene = g.scene
  const ownerOf = o => { let a = o; while (a.parent && a.parent !== scene) a = a.parent; let n = a.name || a.type; if (o !== a && o.name) n += '/' + o.name.slice(0, 24); return n }
  const matKey = m => { const a = Array.isArray(m) ? m[0] : m; if (!a) return 'nomat'; return a.type.replace('Mesh', '') + (a.map ? '+map' : '') + (a.vertexColors ? '+vc' : '') }
  const big = []
  const bb = new T.Box3()
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    const gb = o.geometry.boundingBox
    const m = new T.Matrix4().copy(o.matrixWorld)
    const w = new T.Vector3(gb.max.x - gb.min.x, gb.max.y - gb.min.y, gb.max.z - gb.min.z)
    let sx = Math.abs(m.elements[0]) * w.x + Math.abs(m.elements[4]) * w.y + Math.abs(m.elements[8]) * w.z
    let sy = Math.abs(m.elements[1]) * w.x + Math.abs(m.elements[5]) * w.y + Math.abs(m.elements[9]) * w.z
    let sz = Math.abs(m.elements[2]) * w.x + Math.abs(m.elements[6]) * w.y + Math.abs(m.elements[10]) * w.z
    if (o.isInstancedMesh) { sx *= 4; sy *= 4; sz *= 4 }
    const mx = Math.max(sx, sy, sz)
    if (mx > 250) big.push({ o: ownerOf(o), size: [Math.round(sx), Math.round(sy), Math.round(sz)], y0: Math.round(gb.min.y), mat: matKey(o.material), tris: Math.round((o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3), inst: o.isInstancedMesh ? o.count : 0 })
  })
  big.sort((a, b) => Math.max(...b.size) - Math.max(...a.size))
  return big.slice(0, 30)
}).catch(e => ({ err: String(e).slice(0, 300) }))
console.log('=== КРУПНЫЕ МЕШИ (>250 м) ===')
console.log(JSON.stringify(auditBig, null, 1).slice(0, 5000))
// v253: мелкий разбор «безымянных» Group/Matrix-мешей сцены для вида «метео»
const fine = await page.evaluate(() => {
  const g = window.__game
  const T = window.__THREE
  const scene = g.scene
  const cam = g.camera
  const fr = new T.Frustum()
  cam.position.set(-262, (g.world.meshHeight ? g.world.meshHeight(-262, -292) : 0) + 1.7, -292)
  cam.lookAt(60, cam.position.y - Math.hypot(60 + 262, 60 + 292) * 0.12, 60)
  cam.updateMatrixWorld(true); cam.updateProjectionMatrix()
  fr.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  const visible = o => { let a = o; while (a) { if (a.visible === false) return false; a = a.parent } return true }
  const trisOf = geo => (!geo?.attributes?.position ? 0 : (geo.index ? geo.index.count : geo.attributes.position.count) / 3)
  const sph = new T.Sphere()
  const tags = new Map()
  const top = []
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return
    if (!visible(o)) return
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
    if (!fr.intersectsSphere(sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld))) return
    const t = trisOf(o.geometry)
    // хозяин: первый поименованный предок (не «Group»/«Mesh»/«Scene»)
    let a = o, host = ''
    while (a) { if (a.name && !/^(Group|Mesh|Scene|Object_?\d*)$/.test(a.name) && !/\.geom$/.test(a.name)) { host = a.name; break } a = a.parent }
    if (!host) { a = o.parent; host = a && a.parent === scene ? '@scene-child' : '@nested' }
    const m = Array.isArray(o.material) ? o.material[0] : o.material
    const col = m && m.color ? '#' + m.color.getHexString() : ''
    const ud = Object.keys(o.userData || {}).slice(0, 2).join(',')
    const pud = o.parent && o.parent !== scene ? Object.keys(o.parent.userData || {}).slice(0, 2).join(',') : ''
    const k = `${host.slice(0, 40)} | ${(m ? m.type.replace('Mesh', '').replace('Material', '') : '?')}${m && m.map ? '+map' : ''}${col}${m && m.transparent ? ' TR' : ''} | ud:${ud} ${pud} | ${o.geometry.type || (o.geometry.attributes.position.count + 'v')}`
    let c = tags.get(k)
    if (!c) { c = { n: 0, tris: 0 }; tags.set(k, c) }
    c.n++; c.tris += t
    top.push({ host: host.slice(0, 44), mesh: (o.name || '').slice(0, 26), tris: Math.round(t), mat: (m ? m.type.replace('Mesh', '').replace('Material', '') + (m.map ? '+map' : '') + col : '?'), cast: o.castShadow, geo: o.geometry.type || (o.geometry.attributes.position.count + 'v'), ud, pud })
  })
  const byTag = [...tags.entries()].map(([k, c]) => ({ tag: k, n: c.n, tris: Math.round(c.tris) })).sort((x, y) => y.n - x.n).slice(0, 60)
  top.sort((x, y) => y.tris - x.tris)
  return { byTag, topTris: top.slice(0, 30), total: top.length }
}).catch(e => ({ err: String(e).slice(0, 300) }))
console.log('=== МЕЛКИЙ РАЗБОР (метео) ===')
console.log(JSON.stringify(fine, null, 1))
// v253: глубокий разбор — цепочка предков + позиция для самых тяжёлых мешей
const deep = await page.evaluate(() => {
  const g = window.__game
  const T = window.__THREE
  const scene = g.scene
  const cam = g.camera
  const fr = new T.Frustum()
  cam.position.set(-262, (g.world.meshHeight ? g.world.meshHeight(-262, -292) : 0) + 1.7, -292)
  cam.lookAt(60, cam.position.y - Math.hypot(60 + 262, 60 + 292) * 0.12, 60)
  cam.updateMatrixWorld(true); cam.updateProjectionMatrix()
  fr.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  const visible = o => { let a = o; while (a) { if (a.visible === false) return false; a = a.parent } return true }
  const trisOf = geo => (!geo?.attributes?.position ? 0 : (geo.index ? geo.index.count : geo.attributes.position.count) / 3)
  const sph = new T.Sphere()
  const chainOf = o => {
    const a = []; let p = o
    while (p && p !== scene) {
      const k = Object.keys(p.userData || {})
      a.push((p.name || p.type).slice(0, 22) + (k.length ? '{' + k.slice(0, 3).join(',') + '}' : ''))
      p = p.parent
    }
    return a.reverse().join('>')
  }
  const chains = new Map()
  const heavy = []
  const inst = []
  scene.traverse(o => {
    if (o.isInstancedMesh) {
      if (!o.boundingSphere) o.computeBoundingSphere()
      inst.push({ name: o.name || '(без имени)', chain: chainOf(o).slice(-60), count: o.count, trisInst: Math.round(trisOf(o.geometry)), r: Math.round(o.boundingSphere.radius), cast: o.castShadow, mat: o.material.type, visible: visible(o) })
      return
    }
    if (!o.isMesh) return
    if (!visible(o)) return
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
    if (!fr.intersectsSphere(sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld))) return
    const t = trisOf(o.geometry)
    const ch = chainOf(o)
    let c = chains.get(ch)
    if (!c) { c = { n: 0, tris: 0 }; chains.set(ch, c) }
    c.n++; c.tris += t
    if (t > 60000) {
      const m = Array.isArray(o.material) ? o.material[0] : o.material
      const img = m && m.map && m.map.image
      heavy.push({ tris: Math.round(t), chain: ch.slice(-110), pos: [Math.round(o.matrixWorld.elements[12]), Math.round(o.matrixWorld.elements[13]), Math.round(o.matrixWorld.elements[14])], mat: m ? m.type + '#' + (m.color ? m.color.getHexString() : '') : '?', tex: img ? (img.width + 'x' + img.height) : '-', cast: o.castShadow, attrs: Object.keys(o.geometry.attributes).join('+'), idx: o.geometry.index ? o.geometry.index.count : 0, verts: o.geometry.attributes.position.count })
    }
  })
  // образцы для «безымянных» цепочек: геометрия/материал/размер/позиция
  const samples = new Map()
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !visible(o)) return
    const ch = chainOf(o)
    if (!/^(Group>Mesh|Group>Group>Mesh|Group>Group>Group>Mesh|Mesh)$/.test(ch)) return
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
    if (!fr.intersectsSphere(sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld))) return
    const m = Array.isArray(o.material) ? o.material[0] : o.material
    o.geometry.computeBoundingBox()
    const bb = o.geometry.boundingBox
    const sz = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z].map(v => v < 1 ? v.toFixed(2) : Math.round(v)).join('x')
    const key = `${ch} | ${o.geometry.type || 'BufferGeometry(' + Object.keys(o.geometry.attributes).join('+') + ')'} | ${m.type.replace('Mesh', '').replace('Material', '')}#${m.color ? m.color.getHexString() : ''}${m.map ? '+map' : ''}${m.transparent ? ' TR' : ''} | ${sz} | cast=${o.castShadow ? 1 : 0}`
    let c = samples.get(key)
    if (!c) { c = { n: 0, tris: 0, ex: [] }; samples.set(key, c) }
    c.n++; c.tris += trisOf(o.geometry)
    if (c.ex.length < 2) c.ex.push([Math.round(o.matrixWorld.elements[12]), Math.round(o.matrixWorld.elements[14])])
  })
  const towns = g.world.towns ? g.world.towns.length : -1
  const byChain = [...chains.entries()].map(([k, c]) => ({ chain: k, n: c.n, tris: Math.round(c.tris) })).sort((x, y) => y.n - x.n).slice(0, 45)
  return { byChain, heavy, inst, samples: [...samples.entries()].map(([k, c]) => ({ key: k, n: c.n, tris: Math.round(c.tris), ex: c.ex })).sort((x, y) => y.n - x.n).slice(0, 70), towns }
}).catch(e => ({ err: String(e).slice(0, 300) }))
console.log('=== ГЛУБОКИЙ РАЗБОР (метео) ===')
console.log(JSON.stringify(deep, null, 1))
// v253: локация тяжёлых мешей — мировой bbox + ближайший город/локация
const locate = await page.evaluate(() => {
  const g = window.__game
  const T = window.__THREE
  const scene = g.scene
  const out = []
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return
    const geo = o.geometry
    if (!geo?.attributes?.position) return
    const t = (geo.index ? geo.index.count : geo.attributes.position.count) / 3
    if (t < 60000) return
    if (!geo.boundingBox) geo.computeBoundingBox()
    const bb = geo.boundingBox
    const c = bb.getCenter(new T.Vector3())
    const sz = bb.getSize(new T.Vector3())
    const m = Array.isArray(o.material) ? o.material[0] : o.material
    // ближайший город из world.towns
    let town = '', best = 1e9
    for (const tw of (g.world.towns || [])) {
      const d = (tw.x - c.x) ** 2 + (tw.z - c.z) ** 2
      if (d < best) { best = d; town = `${tw.name || tw.kind}@${Math.round(Math.sqrt(d))}м` }
    }
    out.push({ tris: Math.round(t), pos: [Math.round(c.x), Math.round(c.y), Math.round(c.z)], size: [Math.round(sz.x), Math.round(sz.y), Math.round(sz.z)], mat: m.type.replace('Mesh', '').replace('Material', '') + (m.vertexColors ? '+vc' : '') + (m.map ? '+map' : ''), town, name: (o.name || '').slice(0, 30) })
  })
  out.sort((a, b) => b.tris - a.tris)
  // группировка одинаковых
  const gr = new Map()
  for (const o of out) {
    const k = `${o.tris}|${o.mat}`
    if (!gr.has(k)) gr.set(k, { tris: o.tris, mat: o.mat, items: [] })
    gr.get(k).items.push(o)
  }
  return { total: out.length, groups: [...gr.values()].map(x => ({ tris: x.tris, mat: x.mat, n: x.items.length, poses: x.items.slice(0, 8).map(i => i.pos + '@' + i.size + ' ' + i.town) })) }
}).catch(e => ({ err: String(e).slice(0, 300) }))
console.log('=== ЛОКАЦИЯ ТЯЖЁЛЫХ МЕШЕЙ ===')
console.log(JSON.stringify(locate, null, 1))
audit = { views: auditViews, big: auditBig, fine, deep, locate }
}

// v254 «ЧЕСТНЫЕ КОЛЁСА»: живой аудит транспорта в игре — радиусы, число
// групп, низ каждого колеса относительно земли под машиной, обороты
if (MODE === 'veh' || MODE === 'all') {
  const veh = await page.evaluate(async () => {
    const g = window.__game
    const T = window.__THREE
    const out = []
    const p0 = g.player?.pos ?? { x: 0, z: 0 }
    const gh = (x, z, y) => (window.__probe && window.__probe.ground ? window.__probe.ground(x, z, y) : NaN)
    // честные экземпляры каждого «колёсного» вида в ряд перед игроком
    // (стоящие в мире машины могут упираться в стену — тогда скорость
    // гасится коллизией каждые кадр и колёса честно стоят)
    const WANT = ['jeep', 'buggy', 'pickup', 'truck', 'moto', 'bike', 'apc']
    const fresh = []
    let k = 0
    for (const kind of WANT) {
      try { fresh.push(g.vehicles.spawnAt(kind, p0.x + 12 + 5 * k++, p0.z + 12, 0, g.rand)) } catch (e) { out.push({ kind, err: String(e).slice(0, 200) }) }
    }
    // каждый вид ставим на ОДНУ проверенную свободную площадку
    // (там же, где первый), замеряем и убираем в сторону — иначе
    // машина упирается в забор/сугроб, коллизия гасит скорость и
    // колёса честно стоят (в прошлом прогоне так «не крутились»
    // пикап/мото/велик/БТР, стоявшие дальше по ряду)
    const spot = { x: p0.x + 12, z: p0.z + 12 }
    for (const v of fresh) {
      v.pos.set(spot.x, gh(spot.x, spot.z, 999), spot.z)
      v.yaw = 0
      v.speed = 0
      await new Promise(r => setTimeout(r, 500))
      const before = v.wheels.map(w => w.rotation.x)
      const spd = []
      for (let t = 0; t < 12; t++) { v.speed = 6; await new Promise(r => setTimeout(r, 100)); spd.push(+v.speed.toFixed(1)) }
      v.speed = 0
      v.mesh.updateMatrixWorld(true)
      const rows = v.wheels.map((w, i) => {
        const r = w.userData.wheelR ?? v.wheelR
        const wp = w.getWorldPosition(new T.Vector3())
        const gr = gh(wp.x, wp.z, wp.y + 1.2)
        return {
          i, r: +r.toFixed(3), d: +(w.rotation.x - before[i]).toFixed(2),
          // зазор: низ шины (центр − радиус) минус земля под колесом
          gap: Number.isFinite(gr) ? +(wp.y - r - gr).toFixed(3) : null,
          susp: v.susp && v.susp[i] ? +v.susp[i].y.toFixed(3) : null,
        }
      })
      out.push({ kind: v.kind, wheelR: +v.wheelR.toFixed(3), groups: v.wheels.length, steer: v.frontSteer.length, spd: spd[0] + '..' + spd[11], rot: [v.mesh.rotation.x, v.mesh.rotation.z].map(a => +a.toFixed(3)), rows })
      v.pos.z += 80
      v.speed = 0
    }
    return out
  }).catch(e => ({ err: String(e).slice(0, 300) }))
  audit.veh = veh
  console.log('=== ТРАНСПОРТ ===')
  if (veh.err) console.log(veh.err)
  else {
    for (const r of veh) {
      if (r.err) { console.log(`${r.kind}: ОШИБКА ${r.err}`); continue }
      console.log(`${r.kind}: wheelR=${r.wheelR} групп=${r.groups} рулевых=${r.steer} скорость=${r.spd} наклон(x,z)=${r.rot} | ` + r.rows.map(w => `#${w.i} r=${w.r} dX=${w.d} зазор=${w.gap} подв=${w.susp}`).join(' ; '))
    }
  }
}

let ikarImgs = []
if (MODE === 'ikar' || MODE === 'all') {
  ikarImgs = await page.evaluate(() => {
    const g = window.__game
    const T = window.__THREE
    if (window.__unshrinkCanvas) window.__unshrinkCanvas()
    window.__glTiny = false
    const r = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
    r.setSize(560, 380)
    r.outputColorSpace = T.SRGBColorSpace
    const sc = new T.Scene()
    sc.background = new T.Color(0x9db7cc)
    sc.add(new T.HemisphereLight(0xffffff, 0x556677, 1.5))
    const d = new T.DirectionalLight(0xffffff, 2.2); d.position.set(4, 7, 5); sc.add(d)
    const src = g.trike.group
    const clone = src.clone(true)
    sc.add(clone)
    const bb = new T.Box3().setFromObject(clone)
    const c = bb.getCenter(new T.Vector3()), s = bb.getSize(new T.Vector3())
    const cam = new T.PerspectiveCamera(45, 560 / 380, 0.1, 500)
    const R = Math.max(s.x, s.y, s.z)
    const views = [[1, 0.45, 1.1], [-1, 0.35, -0.9], [0, 0.08, 1.3]]
    const out = []
    for (const [vx, vy, vz] of views) {
      cam.position.set(c.x + vx * R * 1.25, c.y + vy * R * 1.25, c.z + vz * R * 1.25)
      cam.lookAt(c)
      r.render(sc, cam)
      out.push(r.domElement.toDataURL('image/jpeg', 0.82))
    }
    r.dispose()
    window.__glTiny = true
    return { imgs: out, size: [s.x, s.y, s.z].map(v => +v.toFixed(2)), children: src.children.map(ch => ch.type + ':' + ch.children.length), meshes: (() => { let n = 0; src.traverse(o => { if (o.isMesh) n++ }); return n })() }
  }).catch(e => ({ err: String(e).slice(0, 300) }))
  if (ikarImgs.imgs) {
    ikarImgs.imgs.forEach((d, i) => fs.writeFileSync(`/tmp/render/v253_ikar_${i}.jpg`, Buffer.from(d.split(',')[1], 'base64')))
    delete ikarImgs.imgs
  }
  console.log('=== ИКАР мини-рендер ===', JSON.stringify(ikarImgs))
}
fs.writeFileSync('/tmp/render/v253_probe.json', JSON.stringify({ audit, ikarImgs, logs: logs.filter(t => /СКЛЕЙКА|склейка|\[ikar\]|\[mi8\]|мировые здания|v249 .*fail/.test(t)) }, null, 1))
console.log('DONE')
await browser.close()
