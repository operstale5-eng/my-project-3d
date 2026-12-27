// v294_measure.mjs — ЖИВОЙ ЗАМЕР игры в headless-Chromium (SwiftShader WebGL).
// Отвечает на вопрос «кто ест кадр» цифрами, а не на глаз:
//   • renderer.info: вызовы рисования / треугольники / программы / память
//   • перепись сцены: видимые в кадре меши по группам (вызовы, треугольники,
//     инстансы, тени), источники света, прозрачные объекты
//   • время кадра: rAF-FPS, мс на update() (логика) и на render() (подача
//     вызовов) — на SwiftShader это ЦИФРЫ ПРОЦЕССОРНОЙ СТОРОНЫ кадра
// Запуск: node scripts/v294_measure.mjs [quality=high] [mode=free] [tag=before] [settle=25]
import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { mkdirSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'

const ROOT = '/home/z/my-project/desktop-web'
const arg = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, '1'] : [a.slice(0, i), a.slice(i + 1)] }))
const QUALITY = arg.quality ?? 'high'
const MODE = arg.mode ?? 'free'
const TAG = arg.tag ?? 'before'
const SETTLE = Number(arg.settle ?? 8)
const SAMPLE = Number(arg.sample ?? 5)
const W = Number(arg.w ?? 960), H = Number(arg.h ?? 540)
const PORT = 3394
const OUT = `/home/z/my-project/scripts/_v294_${TAG}_${QUALITY}_${MODE}`
mkdirSync(OUT, { recursive: true })

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.fbx': 'application/octet-stream', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.ttf': 'font/ttf', '.woff2': 'font/woff2' }

// three как классический скрипт: последний `export {` → `window.__T = {`
let threeSrc = await readFile('/home/z/my-project/node_modules/three/build/three.module.js', 'utf8')
const cut = threeSrc.lastIndexOf('export {')
if (cut < 0) throw new Error('three: нет финального export')
threeSrc = threeSrc.slice(0, cut) + 'window.__T = {' + threeSrc.slice(cut + 'export {'.length)

const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent((req.url ?? '/').split('?')[0]); if (p === '/') p = '/index.html'
    if (p === '/three_dbg.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(threeSrc); return }
    const file = normalize(join(ROOT, p))
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return }
    const data = await readFile(file)
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' })
    res.end(data)
  } catch { res.writeHead(404); res.end() }
})
await new Promise(r => server.listen(PORT, '127.0.0.1', r))

const { chromium } = await import('/home/z/.npm-global/lib/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ headless: true, args: [
  '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist', '--enable-webgl', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required',
] })
const page = await browser.newPage({ viewport: { width: W, height: H } })
// стабы: необязательные тяжёлые файлы (для песочницы 4 ГБ) — на число
// вызовов рисования статичного мира не влияют
const STUB = arg.stub ? new RegExp(arg.stub) : null
if (STUB) await page.route(STUB, r => r.fulfill({ status: 404, body: '' }))
// песочница 4 ГБ: SwiftShader держит все текстуры в ОЗУ. Для замера
// ЧИСЛА ВЫЗОВОВ достаточно копий не крупнее imgcap (умолчание 256 px):
// геометрия, материалы, число мешей — настоящие. Реальный объём
// текстур считается отдельно по файлам (scripts/v294_texture_audit.py)
const IMGCAP = Number(arg.imgcap ?? 256)
await page.addInitScript((cap) => {
  const orig = window.createImageBitmap
  window.createImageBitmap = async function (src, ...rest) {
    const bm = await orig.call(window, src, ...rest)
    try {
      if (bm.width > cap || bm.height > cap) {
        const k = cap / Math.max(bm.width, bm.height)
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k))
        c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height)
        if (bm.close) bm.close()
        return await orig.call(window, c)
      }
    } catch (e) { /* noop */ }
    return bm
  }
}, IMGCAP)
const reqBytes = {}
page.on('response', async (res) => {
  try {
    const u = new URL(res.url()).pathname
    const len = +(res.headers()['content-length'] ?? 0)
    const key = u.replace(/[0-9a-f]{8,}/g, '*')
    reqBytes[key] = Math.max(reqBytes[key] ?? 0, len)
  } catch { /* noop */ }
})
const logs = []
const consoleAll = arg.console === '1'
page.on('console', m => { const t = m.text(); if (consoleAll && m.type() !== 'warning') console.log(`      · ${t.slice(0, 160)}`); if (m.type() === 'error' || m.type() === 'warning' || /\]|fps|FPS/.test(t)) logs.push(`[${m.type()}] ${t.slice(0, 200)}`) })
page.on('pageerror', e => logs.push(`[pageerror] ${String(e).slice(0, 300)}`))
page.on('crash', () => console.log('!!! СТРАНИЦА УПАЛА (renderer crash — вероятнее всего нехватка памяти в песочнице 4 ГБ)'))
const { execSync } = await import('node:child_process')
let memPeak = 0
const memTimer = setInterval(() => {
  try {
    const used = +execSync("free -m | awk 'NR==2{print $3}'").toString().trim()
    memPeak = Math.max(memPeak, used)
    try {
      const acc = {}
      for (const line of execSync('ps -eo rss,args').toString().split('\n')) {
        if (!/chrome|headless_shell/.test(line) || line.includes('grep')) continue
        const m = line.match(/--type=([a-z-]+)/)
        const k = m ? m[1] : 'browser'
        acc[k] = (acc[k] ?? 0) + parseInt(line.trim().split(/\s+/)[0], 10)
      }
      memTimer.ps = Object.entries(acc).map(([k, v]) => `${k}=${Math.round(v / 1024)}МБ`).join(' ')
    } catch { /* noop */ }
    if (used - (memTimer.last ?? 0) > 150 || used < (memTimer.last ?? 0) - 150) console.log(`   [память] занято ${used} МБ (пик ${memPeak}) | браузер: ${memTimer.ps ?? ''}`)
    memTimer.last = used
  } catch { /* noop */ }
}, 1000)
process.on('exit', () => clearInterval(memTimer))

const t0 = Date.now()
const step = (s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${s}`)

step('открываю меню')
await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=СВОБОДНЫЙ МИР', { timeout: 60000 })
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
// качество — как это делает игрок: кнопкой в меню
const qLabel = { low: 'БЫСТРАЯ', high: 'ВЫСОКАЯ', ultra: 'УЛЬТРА' }[QUALITY]
// меню — контейнер с внутренней прокруткой: кликаем событием (React его видит)
await page.getByRole('button', { name: qLabel, exact: true }).dispatchEvent('click')
const startLabel = MODE === 'free' ? 'СВОБОДНЫЙ МИР' : null
if (!startLabel) throw new Error('режим ' + MODE + ' не поддерживается скриптом')
await page.getByRole('button', { name: new RegExp(startLabel) }).first().dispatchEvent('click')
step('матч запущен — жду мир')

// готовность: движок создан, мир построен, прошёл первый кадр рендера
await page.waitForFunction(() => { const g = window.__gameRef?.current; return !!(g && g.world && g.renderer && g.scene && g.camera) }, null, { timeout: 240000 })
step('мир построен — прогрев ' + SETTLE + ' с')
await page.addScriptTag({ url: `http://127.0.0.1:${PORT}/three_dbg.js` })
if (!arg.early) await page.waitForTimeout(SETTLE * 1000)
// ---- перепись сцены ----
const census = await page.evaluate(() => {
  const T = window.__T, g = window.__gameRef.current, cam = g.camera
  g.scene.updateMatrixWorld(true); cam.updateMatrixWorld(true)
  const fr = new T.Frustum()
  fr.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  const trisOf = (o) => {
    const geo = o.geometry; if (!geo) return 0
    const inst = o.isInstancedMesh ? o.count : 1
    if (geo.index) return geo.index.count / 3 * inst
    return (geo.attributes?.position?.count ?? 0) / 3 * inst
  }
  const walk = (o, acc) => {
    if (!o.visible) return
    const isDraw = o.isMesh || o.isPoints || o.isLine || o.isSprite
    if (isDraw) {
      acc.total += 1
      let vis = o.frustumCulled === false
      if (!vis) { if (o.geometry && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); vis = fr.intersectsObject(o) }
      if (vis) {
        const mats = Array.isArray(o.material) ? o.material : [o.material]
        const units = Array.isArray(o.material) && o.geometry?.groups?.length ? Math.min(o.geometry.groups.length, mats.length) : 1
        acc.units += units; acc.objs += 1; acc.tris += trisOf(o)
        if (o.isInstancedMesh) acc.instUnits += units, acc.inst += o.count
        if (o.castShadow) acc.casterUnits += units
        if (mats.some(m => m && m.transparent)) acc.transpUnits += units
      }
    }
    for (const c of o.children) walk(c, acc)
  }
  const mk = () => ({ total: 0, units: 0, objs: 0, tris: 0, instUnits: 0, inst: 0, casterUnits: 0, transpUnits: 0 })
  const tops = []
  const lights = {}
  let castersAll = 0, meshesAll = 0, mats = new Set(), instMeshes = 0, points = 0, sprites = 0, skinned = 0
  g.scene.traverse(o => {
    if (o.isLight) { const k = o.type + (o.castShadow ? '+shadow' : ''); lights[k] = (lights[k] || 0) + 1 }
    if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { meshesAll++; if (o.castShadow) castersAll++ }
    if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m && mats.add(m.uuid)); if (o.isInstancedMesh) instMeshes++; if (o.isSkinnedMesh) skinned++ }
    if (o.isPoints) points++; if (o.isSprite) sprites++
  })
  g.scene.children.forEach((top, i) => {
    const a = mk(); walk(top, a)
    let sample = ''
    top.traverse(o => { if (!sample && (o.isMesh || o.isPoints) && o.name) sample = o.name })
    tops.push({ name: top.name || `#${i}${sample ? ' ' + sample : ''}`, type: top.type, ...a })
  })
  tops.sort((a, b) => b.units - a.units)
  const sum = (k) => tops.reduce((s, t) => s + t[k], 0)
  const shadowLights = []
  g.scene.traverse(o => { if (o.isLight && o.castShadow) shadowLights.push({ type: o.type, map: [o.shadow.mapSize.x, o.shadow.mapSize.y], cam: o.shadow.camera ? (o.shadow.camera.left + '..' + o.shadow.camera.right + ' / ' + o.shadow.camera.top + '..' + o.shadow.camera.bottom + ' near ' + o.shadow.camera.near + ' far ' + o.shadow.camera.far) : '' }) })
  const sun = g.sunLight ? { intensity: g.sunLight.intensity, color: g.sunLight.color.getHexString(), map: [g.sunLight.shadow.mapSize.x, g.sunLight.shadow.mapSize.y], cam: g.sunLight.shadow.camera ? { l: g.sunLight.shadow.camera.left, r: g.sunLight.shadow.camera.right, t: g.sunLight.shadow.camera.top, b: g.sunLight.shadow.camera.bottom, near: g.sunLight.shadow.camera.near, far: g.sunLight.shadow.camera.far } : null } : null
  return {
    sceneObjects: meshesAll, castersAll, uniqueMaterials: mats.size, instancedMeshes: instMeshes, points, sprites, skinned,
    lights, shadowLights, sun,
    visible: { units: sum('units'), objs: sum('objs'), tris: Math.round(sum('tris')), instUnits: sum('instUnits'), inst: sum('inst'), casterUnits: sum('casterUnits'), transpUnits: sum('transpUnits') },
    tops: tops.filter(t => t.units > 0).slice(0, 40),
  }
})

console.log(`перепись готова: видимых вызовов ~${census?.visible?.units}`)
await writeFile(`${OUT}/census.json`, JSON.stringify(census, null, 1))
// ---- тайминг: обёртки вокруг update() и render() ----
if (arg.early) console.log('ранняя перепись: тайминг пропущен')
else await page.evaluate(() => {
  const g = window.__gameRef.current
  const acc = window.__acc = { upd: [], ren: [], raf: [] }
  const ou = g.update.bind(g)
  g.update = (dt) => { const t = performance.now(); const r = ou(dt); acc.upd.push(performance.now() - t); return r }
  const or = g.renderer.render.bind(g.renderer)
  g.renderer.render = (s, c) => { const t = performance.now(); or(s, c); acc.ren.push(performance.now() - t) }
  let last = performance.now()
  const loop = (t) => { acc.raf.push(t - last); last = t; if (window.__accOn) requestAnimationFrame(loop) }
  window.__accOn = true; requestAnimationFrame(loop)
})
const timing = arg.early ? { updateMs: null, renderMs: null, frameMs: null, fps: 0 } : await page.evaluate(() => {
  window.__accOn = false
  const st = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const q = (p) => +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2); return { n: a.length, avg: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), p50: q(0.5), p90: q(0.9), max: +s[s.length - 1].toFixed(2) } }
  const raf = window.__acc.raf.slice(1)
  return { updateMs: st(window.__acc.upd), renderMs: st(window.__acc.ren), frameMs: st(raf), fps: raf.length ? +(raf.length / (raf.reduce((x, y) => x + y, 0) / 1000)).toFixed(1) : 0 }
})

// ---- renderer.info + HUD движка ----
const info = await page.evaluate(() => {
  const g = window.__gameRef.current, r = g.renderer, i = r.info
  const sz = r.getSize(new window.__T.Vector2())
  return {
    calls: i.render.calls, tris: i.render.triangles, points: i.render.points, lines: i.render.lines,
    programs: i.programs?.length ?? -1, geometries: i.memory.geometries, textures: i.memory.textures,
    pixelRatio: r.getPixelRatio(), renderScale: g.renderScale, size: [sz.x, sz.y],
    shadowMap: { enabled: r.shadowMap.enabled, type: r.shadowMap.type, autoUpdate: r.shadowMap.autoUpdate },
    toneMapping: r.toneMapping, hud: g.hudState(), gpu: window.__SR_GPU_INFO ?? null,
  }
})

const reqTop = Object.entries(reqBytes).sort((x, y) => y[1] - x[1]).slice(0, 25)
const res = { quality: QUALITY, mode: MODE, tag: TAG, stub: arg.stub ?? null, memPeak, viewport: [W, H], timing, info, census, reqCount: Object.keys(reqBytes).length, reqBytes, logs: logs.slice(-40) }
await writeFile(`${OUT}/result.json`, JSON.stringify(res, null, 1))

const f = (x) => x == null ? '—' : `${x.avg} avg / ${x.p50} p50 / ${x.p90} p90 / ${x.max} max (n=${x.n})`
console.log(`\n=== v294 ЗАМЕР [${TAG}] качество=${QUALITY} режим=${MODE} (${W}×${H}, SwiftShader) ===`)
console.log(`FPS (rAF): ${timing.fps}   кадр мс: ${f(timing.frameMs)}`)
console.log(`update() логика, мс: ${f(timing.updateMs)}`)
console.log(`render() подача, мс: ${f(timing.renderMs)}`)
console.log(`renderer.info: вызовов ${info.calls}, треугольников ${info.tris}, точек ${info.points}, линий ${info.lines}, программ ${info.programs}, геометрий ${info.geometries}, текстур ${info.textures}`)
console.log(`pixelRatio ${info.pixelRatio}, renderScale ${info.renderScale}, размер ${info.size.join('×')}, тени ${JSON.stringify(info.shadowMap)}, toneMapping ${info.toneMapping}`)
console.log(`GPU: ${JSON.stringify(info.gpu)}`)
console.log(`HUD: ${JSON.stringify({ fps: info.hud.fps, renderPct: info.hud.renderPct, drawCalls: info.hud.drawCalls, tris: info.hud.tris, programs: info.hud.programs, liveMeshes: info.hud.liveMeshes, heapMb: info.hud.heapMb, gpuInfo: info.hud.gpuInfo })}`)
console.log(`\nПЕРЕПИСЬ: объектов ${census.sceneObjects} (инстансных ${census.instancedMeshes}, скиновых ${census.skinned}, точек ${census.points}, спрайтов ${census.sprites}), материалов ${census.uniqueMaterials}, отбрасывают тень ${census.castersAll}`)
console.log(`ВИДИМЫЕ В КАДРЕ: вызовов ~${census.visible.units}, объектов ${census.visible.objs}, треугольников ${census.visible.tris}, из них инстансных ${census.visible.instUnits} (экземпляров ${census.visible.inst}), с тенью ${census.visible.casterUnits}, прозрачных ${census.visible.transpUnits}`)
console.log(`СВЕТ: ${JSON.stringify(census.lights)}`)
console.log(`СВЕТ С ТЕНЯМИ: ${JSON.stringify(census.shadowLights)}`)
console.log(`СОЛНЦЕ: ${JSON.stringify(census.sun)}`)
console.log(`HUD drawBy: ${JSON.stringify(info.hud.drawBy)}`)
console.log(`\nТОП ГРУППЫ (вызовов в кадре):\n${census.tops.slice(0, 25).map(t => `  ${String(t.units).padStart(5)}  tris ${String(Math.round(t.tris)).padStart(9)}  объектов ${String(t.objs).padStart(5)}  тень ${String(t.casterUnits).padStart(5)}  прозр ${String(t.transpUnits).padStart(4)}  ${t.name.slice(0, 60)} [${t.type}]`).join('\n')}`)
console.log(`\nПАМЯТЬ песочницы: пик ${memPeak} МБ; запросов ${Object.keys(reqBytes).length}; крупнейшие ответы: ${reqTop.slice(0, 8).map(([k, v]) => `${k} ${(v / 1048576).toFixed(1)}МБ`).join(', ')}`)
console.log(`\nлоги: ${logs.length} записей; результат: ${OUT}/result.json`)
process.exit(0)
