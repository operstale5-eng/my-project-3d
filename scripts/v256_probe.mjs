// v256_probe.mjs — live-проба новых фич v256 за рулём:
//  1) ФАРЫ: toggleHeadlights() → hlMats светятся, SpotLight создан
//  2) АВАРИЙКИ: удар (v.hazardT=6) → hazardActive>0, мигание
//  3) ДРИФТ: газ+руль на скорости → driftYaw ≠ 0, wheelSpinK > 0
//  4) ФОНАРИ: lampPoolMat.opacity ночью > 0.4
// Использование: MODE=veh URL=... node scripts/v256_probe.mjs
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'

const MODE = process.env.MODE || 'all'
const URL = process.env.URL || 'http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&mode=winter&lite=4'

const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
})
const page = await browser.newPage({ viewport: { width: 480, height: 300 } })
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
page.on('console', m => { const t = m.text(); if (/\[pg|v256|TypeError|ReferenceError|не удалось/.test(t)) console.log(t.slice(0, 300)) })
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
// renderOff ASAP + ждём мир
let off = false
for (let i = 0; i < 200 && !off; i++) {
  await new Promise(r => setTimeout(r, 250))
  off = await page.evaluate(() => { const g = window.__game; if (!g) return false; g.renderOff = true; return true }).catch(() => false)
}
let ready = false
for (let i = 0; i < 150 && !ready; i++) {
  await new Promise(r => setTimeout(r, 2000))
  ready = await page.evaluate(() => { const g = window.__game; return !!(g && g.cable && g.player && g.renderer && (g.phase === 'playing' || g.phase === 'plane')) }).catch(() => false)
}
console.log('мир готов:', ready, '| renderOff:', off)
await page.evaluate(() => { window.__game.renderOff = true }).catch(() => {})
await page.waitForTimeout(2000)

const res = await page.evaluate(async () => {
  const g = window.__game
  const T = window.__THREE
  const out = {}
  const p0 = { x: g.player.pos.x, z: g.player.pos.z }
  const gh = (x, z, y) => (window.__probe && window.__probe.ground ? window.__probe.ground(x, z, y) : 0)
  // v256-ночь: сутки кольцом 480 с (freeMode: dayP=(0.05+t/480)%1),
  // ночь при p∈[0.66..0.74] — крутанём matchTime в ночь и ждём кадры
  const NIGHT_AT = 0.70
  if (g.freeMode) g.matchTime = (NIGHT_AT - 0.05) * 480
  else g.matchTime = NIGHT_AT * 630
  await new Promise(r => setTimeout(r, 2600))
  out.dayP = +(g._dayP ?? -1).toFixed(3)
  out.nightK = +(g._dayState.nightK ?? -1).toFixed(3)
  // свежий джип на чистой площадке перед игроком
  const spot = { x: p0.x + 14, z: p0.z + 14 }
  const v = g.vehicles.spawnAt('jeep', spot.x, spot.z, 0, g.rand)
  v.pos.set(spot.x, gh(spot.x, spot.z, 999), spot.z)
  v.yaw = 0; v.speed = 0
  await new Promise(r => setTimeout(r, 400))

  // --- 1) чехлы на месте? ---
  const mats = v.mesh.userData && v.mesh.userData.hlMats
  out.chehly = mats ? { head: mats.head.length, haz: mats.haz.length } : null

  // --- 2) сесть за руль (как F) ---
  try {
    g.player.driving = true
    g.player.state = 'ground'
    v.occupied = true
    out.seated = true
  } catch (e) { out.seatErr = String(e).slice(0, 120) }

  // --- 3) ФАРЫ: тумблер ---
  const msg = g.toggleHeadlights()
  out.toggle1 = msg
  out.toggled = g.headlightToggled
  out.headlOn = g.headlOn
  out.vHeadlights = !!v.headlights
  await new Promise(r => setTimeout(r, 300))
  // свет фар создаётся в кадре — подождём пару кадров
  await new Promise(r => setTimeout(r, 200))
  out.emissiveHead = mats ? mats.head.map(m => m.emissive.getHexString()) : null
  out.spotCreated = !!(g.hlSpotL || null) // private — может не читаться
  try {
    // доступ к сцене: ищем SpotLight фар по дистанции 26
    let found = 0
    g.scene.traverse(o => { if (o.isSpotLight && o.distance === 26) found++ })
    out.spotLights26 = found
  } catch (e) { out.spotErr = String(e).slice(0, 120) }

  // v256-ночь: фары при nk>0.18 → свет + яркие чехлы fff0c0
  out.emissiveHeadNight = mats ? mats.head[0].emissive.getHexString() : null
  {
    let found = 0, ints = []
    g.scene.traverse(o => { if (o.isSpotLight && o.distance === 26) { found++; ints.push(o.intensity) } })
    out.spotLights26 = { count: found, intensity: ints }
  }

  // --- 4) АВАРИЙКИ: удар имитируем напрямую (лобовой тест хрупкий) ---
  v.hazardT = 6
  await new Promise(r => setTimeout(r, 700))
  out.hazardActiveAfterHit = g.hazardActive
  const blink = []
  for (let i = 0; i < 4; i++) { await new Promise(r => setTimeout(r, 350)); blink.push(mats ? mats.haz[0].emissive.getHexString() : '?') }
  out.hazBlink = blink  // должны чередоваться ffa020 / 4a2c08

  // --- 5) ДРИФТ: газ+руль на скорости ---
  v.speed = 14
  const dy = []
  for (let t = 0; t < 14; t++) {
    g.player.keys['KeyW'] = true
    g.player.keys['KeyA'] = true
    await new Promise(r => setTimeout(r, 100))
    dy.push({ d: +(v.driftYaw ?? 0).toFixed(3), s: +v.speed.toFixed(1), w: +(v.wheelSpinK ?? 0).toFixed(2) })
  }
  g.player.keys['KeyW'] = false; g.player.keys['KeyA'] = false
  out.drift = { max: Math.max(...dy.map(o => Math.abs(o.d))), tail: dy.slice(-3) }

  // --- 6) ФОНАРИ ЯРЧЕ: ночь ---
  const w = g.world
  out.lampPoolOpacity = +(w.lampPoolMat.opacity).toFixed(3)
  out.lampGlow = w.lampGlowMats.length ? w.lampGlowMats[0].emissive.getHexString() : null

  // --- 7) урон <35% → аварийки сами ---
  v.hp = v.maxHp * 0.3
  await new Promise(r => setTimeout(r, 600))
  out.hazardLowHp = g.hazardActive > 0

  // выйти/убрать
  g.player.keys['KeyW'] = false; g.player.keys['KeyA'] = false
  try { v.occupied = false; g.player.driving = false } catch (e) {}
  v.pos.z += 200
  return out
}).catch(e => ({ err: String(e).slice(0, 400) }))

console.log('=== V256 LIVE ===')
console.log(JSON.stringify(res, null, 1))
await browser.close()
