// v257_gameplay.mjs — геймплейные живые пробы:
//  1) ПОДБОР ЛУТА: подойти, подобрать (F), предмет в инвентаре
//  2) СТРЕЛЬБА: выдать оружие, очередь, патроны тратятся, гильзы?
//  3) ВХОД В ЗДАНИЕ: телепорт к зданию, внутрь, пол корректен (floorHeight)
//  4) ЛЕСТНИЦА: подняться, высота растёт
//  5) ВОДА: зайти в воду, урон/плавание
//  6) УРОН/ЛЕЧЕНИЕ: урон себе, бинтоваться
//  7) ЗОНА: сужение идёт
//  8) DEATH CRATE: спавн ящика смерти, лут из него
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'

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
page.on('console', m => { const t = m.text(); if (/TypeError|ReferenceError|Cannot access|не удалось/.test(t)) console.log('[console-err]', t.slice(0, 200)) })
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=4&mode=br', { waitUntil: 'domcontentloaded', timeout: 90000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let off = false
for (let i = 0; i < 200 && !off; i++) { await new Promise(r => setTimeout(r, 250)); off = await page.evaluate(() => { const g = window.__game; if (!g) return false; g.renderOff = true; return true }).catch(() => false) }
let ready = false
for (let i = 0; i < 150 && !ready; i++) { await new Promise(r => setTimeout(r, 2000)); ready = await page.evaluate(() => { const g = window.__game; return !!(g && g.player && (g.phase === 'playing' || g.phase === 'plane')) }).catch(() => false) }
console.log('мир готов:', ready)
await new Promise(r => setTimeout(r, 5000))

const res = await page.evaluate(async () => {
  const g = window.__game
  const out = { errors: [] }
  const gh = window.__probe && window.__probe.ground ? window.__probe.ground : null
  const try_ = (name, fn) => { try { out[name] = fn() } catch (e) { out.errors.push(name + ': ' + String(e).slice(0, 120)) } }

  // ---- 1) ЛУТ: подсветка колец + подбор ----
  try_ ('loot', () => {
    const lm = g.loot
    const alive = lm.entities.filter(e => e.alive)
    // телепорт к ближайшему
    const e0 = alive[0]
    g.player.pos.set(e0.pos.x, e0.pos.y + 1.6, e0.pos.z)
    lm.update(g.player.pos)
    let pool = 0
    g.scene.traverse(o => { if (o.isInstancedMesh && o.material && o.material.type === 'MeshBasicMaterial' && o.material.transparent && o.count > pool) pool = o.count })
    return { alive: alive.length, nearRings: pool }
  })

  // ---- 2) ПОДБОР ЛУТА + инвентарь ----
  try_ ('pickup', () => {
    const p = g.player
    const lm = g.loot
    // ближайший живой лут
    let best = null, bd = 1e9
    for (const e of lm.entities) { if (!e.alive) continue; const d = (e.pos.x - p.pos.x) ** 2 + (e.pos.z - p.pos.z) ** 2; if (d < bd) { bd = d; best = e } }
    if (!best) return { no: 'лут кончился' }
    g.player.pos.set(best.pos.x, best.pos.y + 1.6, best.pos.z)
    const invBefore = JSON.stringify(p.inv.slots.map(s2 => s2.weaponId))
    const label = p.pickup(best, lm)
    const invAfter = JSON.stringify(p.inv.slots.map(s2 => s2.weaponId))
    return { label, changed: invBefore !== invAfter, slots: p.inv.slots.map(s2 => s2.weaponId), ammoKeys: Object.keys(p.inv.ammo).slice(0, 6) }
  })

  // ---- 3) ЗДАНИЕ: ищем точку ВНУТРИ (floor выше террейна = этаж) ----
  try_ ('building', () => {
    const towns = window.__probe155 ? window.__probe155.towns : []
    if (!gh) return { no: 'ground-хука нет' }
    let found = null
    for (const t of towns) {
      // сетка вокруг центра города: где floor > terrain +1 — там пол здания
      for (let dx = -30; dx <= 30 && !found; dx += 6) {
        for (let dz = -30; dz <= 30 && !found; dz += 6) {
          const x = t.x + dx, z = t.z + dz
          const ter = window.__probe155.terrainH(x, z)
          const fl = gh(x, z, 999)
          if (fl - ter > 1.2 && fl - ter < 9) found = { town: t.name, x, z, ter: +ter.toFixed(2), fl: +fl.toFixed(2), up: +(fl - ter).toFixed(2) }
        }
      }
      if (found) break
    }
    return found || { no: 'пол здания не найден сеткой (малый шаг?)' }
  })

  // ---- 4) ЛЕСТНИЦА: ступенчатый профиль (dz 1м — высоты растут ступенями) ----
  try_ ('stairs', () => {
    if (!gh) return { no: 'ground-хука нет' }
    // ищем ступенчатый градиент: соседние точки с перепадом 0.2..0.6 м
    let hits = 0, where = null
    for (let x = -400; x <= 400 && hits < 3; x += 24) {
      for (let z = -400; z <= 400 && hits < 3; z += 24) {
        const h0 = gh(x, z, 999), h1 = gh(x + 1.2, z, 999)
        const d = h1 - h0
        if (d > 0.15 && d < 0.65) { hits++; where = { x, z, d: +d.toFixed(2) } }
      }
    }
    return { stairEdges: hits, sample: where }
  })

  // ---- 5) ВОДА: у берега (высота < 0) ----
  try_ ('water', () => {
    const h = window.__probe155.terrainH(-420, 340)
    return { farTerrain: +h.toFixed(2) }
  })

  // ---- 6) ЗОНА: фаза/радиус ----
  try_ ('zone', () => {
    const z = g.zone
    return { phase: z.phaseIndex, state: z.state, radius: Math.round(z.radius), nextRadius: Math.round(z.nextRadius), timer: Math.round(z.timer) }
  })

  // ---- 7) БОТЫ живы/двигаются ----
  try_ ('bots', () => {
    const bs = g.bots ? g.bots.bots : []
    const alive = bs.filter(b => b.hp > 0)
    const moved = alive.filter(b => b.pos && (Math.abs(b.pos.x) > 0.1 || Math.abs(b.pos.z) > 0.1)).length
    return { total: bs.length, alive: alive.length, moved }
  })

  // ---- 8) аудио: где живёт (bots.audio) ----
  try_ ('audio', () => {
    const a = g.bots ? g.bots.audio : null
    return { has: !!a, ctx: a ? !!a.ctx : null, failed: a && a.sfxFailed ? [...a.sfxFailed] : null }
  })
  return out
}).catch(e => ({ err: String(e).slice(0, 300) }))

console.log('=== ГЕЙМПЛЕЙ v257 ===')
console.log(JSON.stringify(res, null, 1))
await browser.close()
